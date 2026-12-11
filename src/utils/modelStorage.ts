import { migrateLegacyDb } from './legacyMigration';
import { ensureSession, liveSessionIds, pickOrphans, type SessionRecord } from './session';

export type WorkspaceMode = 'demo' | 'custom' | 'empty';

export interface SavedWorkspaceModel {
  id: string;
  fileName: string;
  buffer: Uint8Array;
  addedAt: number;
}

// The workspace mode is per tab (sessionStorage). Until the pre-session data is claimed, the old
// shared localStorage value is used as a fallback so the first tab after the update restores its models.
const MODE_SESSION_KEY = 'kubiro_workspace_mode_s';
const MODE_LEGACY_KEY = 'kubiro_workspace_mode';
const DB_NAME = 'kubiro_workspace_db';
const DB_VERSION = 3;
// v2 stores: shared by all tabs, kept only so old data can be moved into the first tab's session
const LEGACY_MODELS = 'user_models';
export const LEGACY_VIEWPOINTS = 'viewpoints';
// v3 stores: keyed by [sessionId, id]
export const MODEL_STORE = 'models_s';
export const VIEWPOINT_STORE = 'viewpoints_s';
export const SESSION_STORE = 'sessions';
export const VIEWPOINT_STORE_NAME = VIEWPOINT_STORE;

const HEARTBEAT_MS = 20_000;
const CLEANUP_MS = 2 * 60_000;

function parseMode(val: string | null): WorkspaceMode | null {
  return val === 'custom' || val === 'empty' || val === 'demo' ? val : null;
}

export function getWorkspaceMode(): WorkspaceMode {
  try {
    const own = parseMode(sessionStorage.getItem(MODE_SESSION_KEY));
    if (own) return own;
    const legacy = parseMode(localStorage.getItem(MODE_LEGACY_KEY));
    if (legacy) return legacy;
  } catch {
    // ignore storage errors
  }
  return 'demo';
}

export function setWorkspaceMode(mode: WorkspaceMode): void {
  try {
    sessionStorage.setItem(MODE_SESSION_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

const sessionRange = (sid: string) => IDBKeyRange.bound([sid, ''], [sid, '\uffff']);

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

function reqResult<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

let initPromise: Promise<void> | null = null;

/** Opens the DB for the current tab's session; first call per page also migrates old data and cleans up. */
export function openWorkspaceDb(): Promise<IDBDatabase> {
  return openWorkspaceDbRaw().then(async (db) => {
    initPromise ??= initSessionData(db);
    await initPromise;
    return db;
  });
}

async function initSessionData(db: IDBDatabase): Promise<void> {
  const sid = await ensureSession();
  // One-time copy of data saved under the old app name (BIMScope) into the legacy stores
  await migrateLegacyDb(db);
  await claimLegacyData(db, sid);
  await touchSession(db, sid);
  await cleanupOrphans(db, sid);
  window.setInterval(() => void withDb((d) => touchSession(d, sid)), HEARTBEAT_MS);
  window.setInterval(() => void withDb((d) => cleanupOrphans(d, sid)), CLEANUP_MS);
}

async function withDb(fn: (db: IDBDatabase) => Promise<unknown>): Promise<void> {
  try {
    const db = await openWorkspaceDbRaw();
    try {
      await fn(db);
    } finally {
      db.close();
    }
  } catch {
    // maintenance is best effort
  }
}

/** Data written before sessions existed moves, once, into the session of the first tab that opens. */
async function claimLegacyData(db: IDBDatabase, sid: string): Promise<void> {
  try {
    const tx = db.transaction([LEGACY_MODELS, LEGACY_VIEWPOINTS, MODEL_STORE, VIEWPOINT_STORE], 'readwrite');
    const [models, vps] = await Promise.all([
      reqResult(tx.objectStore(LEGACY_MODELS).getAll()),
      reqResult(tx.objectStore(LEGACY_VIEWPOINTS).getAll()),
    ]);
    for (const m of models) tx.objectStore(MODEL_STORE).put({ ...m, sessionId: sid });
    for (const v of vps) tx.objectStore(VIEWPOINT_STORE).put({ ...v, sessionId: sid });
    tx.objectStore(LEGACY_MODELS).clear();
    tx.objectStore(LEGACY_VIEWPOINTS).clear();
    await done(tx);
    if (models.length > 0 || vps.length > 0) {
      // this tab inherits the old workspace mode too
      const legacyMode = parseMode(localStorage.getItem(MODE_LEGACY_KEY));
      if (legacyMode && !sessionStorage.getItem(MODE_SESSION_KEY)) setWorkspaceMode(legacyMode);
    }
    localStorage.removeItem(MODE_LEGACY_KEY);
  } catch {
    // retried on next start
  }
}

async function touchSession(db: IDBDatabase, sid: string): Promise<void> {
  const tx = db.transaction(SESSION_STORE, 'readwrite');
  tx.objectStore(SESSION_STORE).put({ sessionId: sid, lastSeen: Date.now() } satisfies SessionRecord);
  await done(tx);
}

async function deleteSessions(db: IDBDatabase, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const tx = db.transaction([MODEL_STORE, VIEWPOINT_STORE, SESSION_STORE], 'readwrite');
  for (const id of ids) {
    tx.objectStore(MODEL_STORE).delete(sessionRange(id));
    tx.objectStore(VIEWPOINT_STORE).delete(sessionRange(id));
    tx.objectStore(SESSION_STORE).delete(id);
  }
  await done(tx);
}

/** Removes the stored data of sessions whose tab is gone. Returns how many sessions were removed. */
async function cleanupOrphans(db: IDBDatabase, sid: string, graceMs?: number): Promise<number> {
  const sessions = await reqResult(db.transaction(SESSION_STORE, 'readonly').objectStore(SESSION_STORE).getAll());
  const live = await liveSessionIds();
  const orphans = pickOrphans(sessions as SessionRecord[], live, Date.now(), sid, graceMs);
  await deleteSessions(db, orphans);
  return orphans.length;
}

function openWorkspaceDbRaw(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LEGACY_MODELS)) db.createObjectStore(LEGACY_MODELS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(LEGACY_VIEWPOINTS)) db.createObjectStore(LEGACY_VIEWPOINTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(MODEL_STORE)) db.createObjectStore(MODEL_STORE, { keyPath: ['sessionId', 'id'] });
      if (!db.objectStoreNames.contains(VIEWPOINT_STORE)) db.createObjectStore(VIEWPOINT_STORE, { keyPath: ['sessionId', 'id'] });
      if (!db.objectStoreNames.contains(SESSION_STORE)) db.createObjectStore(SESSION_STORE, { keyPath: 'sessionId' });
    };
    req.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another open tab'));
    req.onsuccess = () => {
      const db = req.result;
      // Let a newer app version (other tab / updated PWA) upgrade the database.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function saveWorkspaceModels(
  entries: SavedWorkspaceModel[],
  replaceExisting: boolean
): Promise<boolean> {
  if (entries.length === 0 && !replaceExisting) return true;
  try {
    const sid = await ensureSession();
    const db = await openWorkspaceDb();
    const tx = db.transaction(MODEL_STORE, 'readwrite');
    const store = tx.objectStore(MODEL_STORE);
    if (replaceExisting) store.delete(sessionRange(sid));
    for (const entry of entries) {
      store.put({ sessionId: sid, id: entry.id, fileName: entry.fileName, buffer: entry.buffer, addedAt: entry.addedAt });
    }
    await done(tx);
    db.close();
    return true;
  } catch {
    // Ignore quota / private-browsing IndexedDB restrictions gracefully
    return false;
  }
}

export async function loadSavedWorkspaceModels(): Promise<SavedWorkspaceModel[]> {
  try {
    const sid = await ensureSession();
    const db = await openWorkspaceDb();
    const raw = (await reqResult(
      db.transaction(MODEL_STORE, 'readonly').objectStore(MODEL_STORE).getAll(sessionRange(sid))
    )) as Array<{ id: string; fileName: string; buffer: Uint8Array | ArrayBuffer; addedAt: number }>;
    db.close();
    return raw
      .map((item) => ({
        id: item.id,
        fileName: item.fileName,
        buffer: item.buffer instanceof Uint8Array ? item.buffer : new Uint8Array(item.buffer),
        addedAt: item.addedAt || 0,
      }))
      .sort((a, b) => a.addedAt - b.addedAt);
  } catch {
    return [];
  }
}

export async function removeSavedWorkspaceModel(id: string): Promise<void> {
  try {
    const sid = await ensureSession();
    const db = await openWorkspaceDb();
    const tx = db.transaction(MODEL_STORE, 'readwrite');
    tx.objectStore(MODEL_STORE).delete([sid, id]);
    await done(tx);
    db.close();
  } catch {
    // ignore
  }
}

export async function clearSavedWorkspaceModels(): Promise<void> {
  try {
    const sid = await ensureSession();
    const db = await openWorkspaceDb();
    const tx = db.transaction(MODEL_STORE, 'readwrite');
    tx.objectStore(MODEL_STORE).delete(sessionRange(sid));
    await done(tx);
    db.close();
  } catch {
    // ignore
  }
}

export interface StorageInfo {
  /** Browser-wide usage / quota for this origin (null if the browser cannot tell). */
  usage: number | null;
  quota: number | null;
  /** Bytes of models saved by this tab, and how many models. */
  ownBytes: number;
  ownModels: number;
  /** Sessions of other tabs that are still open / abandoned ones waiting for cleanup. */
  otherLive: number;
  orphaned: number;
}

export async function getStorageInfo(): Promise<StorageInfo> {
  const info: StorageInfo = { usage: null, quota: null, ownBytes: 0, ownModels: 0, otherLive: 0, orphaned: 0 };
  try {
    const est = await navigator.storage?.estimate?.();
    if (est) {
      info.usage = est.usage ?? null;
      info.quota = est.quota ?? null;
    }
  } catch {
    // ignore
  }
  try {
    const sid = await ensureSession();
    const models = await loadSavedWorkspaceModels();
    info.ownModels = models.length;
    info.ownBytes = models.reduce((n, m) => n + m.buffer.byteLength, 0);
    const db = await openWorkspaceDb();
    const sessions = (await reqResult(
      db.transaction(SESSION_STORE, 'readonly').objectStore(SESSION_STORE).getAll()
    )) as SessionRecord[];
    db.close();
    const orphans = pickOrphans(sessions, await liveSessionIds(), Date.now(), sid, 0);
    info.orphaned = orphans.length;
    info.otherLive = sessions.filter((s) => s.sessionId !== sid).length - orphans.length;
  } catch {
    // ignore
  }
  return info;
}

/** Deletes this tab's saved models and viewpoints plus everything left by closed tabs. Other open tabs are untouched. */
export async function clearStoredData(): Promise<void> {
  try {
    const sid = await ensureSession();
    const db = await openWorkspaceDb();
    await cleanupOrphans(db, sid, 0);
    const tx = db.transaction([MODEL_STORE, VIEWPOINT_STORE], 'readwrite');
    tx.objectStore(MODEL_STORE).delete(sessionRange(sid));
    tx.objectStore(VIEWPOINT_STORE).delete(sessionRange(sid));
    await done(tx);
    db.close();
    setWorkspaceMode('empty');
  } catch {
    // ignore
  }
}
