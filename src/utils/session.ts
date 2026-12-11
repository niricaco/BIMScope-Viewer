// Every browser tab is its own workspace session. The id lives in sessionStorage, so it survives a
// reload / Ctrl+F5 but a new tab (or a duplicated one) gets a fresh id. While a tab is open it holds a
// Web Lock named after its id; that is how other tabs tell live sessions from abandoned ones.

export const SESSION_KEY = 'kubiro_session_id';
export const LOCK_PREFIX = 'kubiro-session:';

/**
 * A session whose tab is gone is kept for this long before it is deleted automatically, so closing a tab
 * (or the browser discarding it) never loses work. The user can delete closed sessions earlier by hand.
 */
export const ORPHAN_GRACE_MS = 30 * 24 * 3600_000;
/** Without the Web Locks API only age can tell. */
export const ORPHAN_MAX_AGE_NO_LOCKS_MS = ORPHAN_GRACE_MS;
/** A reloading tab may find its lock still held by the old document for a moment. */
export const LOCK_WAIT_MS = 2000;

export interface SessionRecord {
  sessionId: string;
  lastSeen: number;
  /** Copies of the tab's sessionStorage entries so a later tab can take over the workspace. */
  mode?: string | null;
  state?: string | null;
}

export function newSessionId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  return c?.randomUUID ? c.randomUUID() : `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** Pure decision: which stored sessions are abandoned. `live` is null when the Web Locks API is unavailable. */
export function pickOrphans(
  sessions: SessionRecord[],
  live: ReadonlySet<string> | null,
  now: number,
  currentId: string,
  graceMs: number = ORPHAN_GRACE_MS,
  noLocksMaxAgeMs: number = ORPHAN_MAX_AGE_NO_LOCKS_MS
): string[] {
  return sessions
    .filter((s) => {
      if (s.sessionId === currentId) return false;
      if (live) return !live.has(s.sessionId) && now - s.lastSeen > graceMs;
      return now - s.lastSeen > noLocksMaxAgeMs;
    })
    .map((s) => s.sessionId);
}

/** Ids of all sessions whose tab currently holds its lock; null if the Web Locks API is missing. */
export async function liveSessionIds(): Promise<Set<string> | null> {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (!locks?.query) return null;
  try {
    const state = await locks.query();
    const ids = new Set<string>();
    for (const l of state.held ?? []) {
      if (l.name?.startsWith(LOCK_PREFIX)) ids.add(l.name.slice(LOCK_PREFIX.length));
    }
    return ids;
  } catch {
    return null;
  }
}

/**
 * Takes the lock for `id` and holds it until the tab closes. Resolves false if another tab holds it.
 * A busy lock is waited for briefly: on reload the old document may release it a moment late.
 */
export function holdLock(id: string, waitMs: number = LOCK_WAIT_MS): Promise<boolean> {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (!locks?.request) return Promise.resolve(true);
  const hold = (lock: Lock | null) => (lock ? new Promise<void>(() => {}) : undefined); // never settles: held for the tab's lifetime
  return new Promise<boolean>((resolve) => {
    locks
      .request(LOCK_PREFIX + id, { mode: 'exclusive', ifAvailable: true }, (lock) => {
        if (lock) {
          resolve(true);
          return hold(lock);
        }
        if (waitMs <= 0) {
          resolve(false);
          return undefined;
        }
        // busy: queue for it, give up after waitMs
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), waitMs);
        locks
          .request(LOCK_PREFIX + id, { mode: 'exclusive', signal: ctl.signal }, (l) => {
            clearTimeout(timer);
            resolve(true);
            return hold(l);
          })
          .catch(() => resolve(false));
        return undefined;
      })
      .catch(() => resolve(true));
  });
}

let duplicatedFrom = '';
let freshTab = false;
/** True when this tab started without an inherited session id (a genuinely new tab). */
export function isFreshTab(): boolean {
  return freshTab;
}
/** Set when this tab is a duplicate of another open tab: the id it inherited (the source session). */
export function getDuplicatedFrom(): string {
  return duplicatedFrom;
}

let sessionPromise: Promise<string> | null = null;
let currentId = '';

export function getSessionIdSync(): string {
  return currentId;
}

/** Switches this tab to an abandoned session (its lock must be free). Returns false if somebody else holds it. */
export async function adoptSession(id: string): Promise<boolean> {
  if (!(await holdLock(id, 0))) return false;
  currentId = id;
  try {
    sessionStorage.setItem(SESSION_KEY, id);
  } catch {
    // ignore
  }
  return true;
}

export function ensureSession(): Promise<string> {
  sessionPromise ??= (async () => {
    let id = '';
    try {
      id = sessionStorage.getItem(SESSION_KEY) ?? '';
    } catch {
      // sessionStorage blocked: session lives for this page load only
    }
    freshTab = !id;
    if (!id || !(await holdLock(id))) {
      // new tab, or a duplicated tab that inherited another tab's id (its content is copied later)
      if (id) duplicatedFrom = id;
      id = newSessionId();
      await holdLock(id);
    }
    try {
      sessionStorage.setItem(SESSION_KEY, id);
    } catch {
      // ignore
    }
    currentId = id;
    return id;
  })();
  return sessionPromise.then(() => currentId); // currentId may change once, when an abandoned session is adopted
}
