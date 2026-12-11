// Every browser tab is its own workspace session. The id lives in sessionStorage, so it survives a
// reload / Ctrl+F5 but a new tab (or a duplicated one) gets a fresh id. While a tab is open it holds a
// Web Lock named after its id; that is how other tabs tell live sessions from abandoned ones.

export const SESSION_KEY = 'kubiro_session_id';
export const LOCK_PREFIX = 'kubiro-session:';

/** A session that lost its tab: no live lock and not touched for `graceMs` (a reloading tab is briefly lock-less). */
export const ORPHAN_GRACE_MS = 60_000;
/** Without the Web Locks API only age can tell: not touched for this long. */
export const ORPHAN_MAX_AGE_NO_LOCKS_MS = 10 * 60_000;

export interface SessionRecord {
  sessionId: string;
  lastSeen: number;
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

/** Takes the lock for `id` and holds it until the tab closes. Resolves false if another tab already holds it. */
function holdLock(id: string): Promise<boolean> {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (!locks?.request) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    locks
      .request(LOCK_PREFIX + id, { mode: 'exclusive', ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        return lock ? new Promise<void>(() => {}) : undefined; // never settles: held for the tab's lifetime
      })
      .catch(() => resolve(true));
  });
}

let sessionPromise: Promise<string> | null = null;
let currentId = '';

export function getSessionIdSync(): string {
  return currentId;
}

export function ensureSession(): Promise<string> {
  sessionPromise ??= (async () => {
    let id = '';
    try {
      id = sessionStorage.getItem(SESSION_KEY) ?? '';
    } catch {
      // sessionStorage blocked: session lives for this page load only
    }
    if (!id || !(await holdLock(id))) {
      // new tab, or a duplicated tab that inherited another tab's id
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
  return sessionPromise;
}
