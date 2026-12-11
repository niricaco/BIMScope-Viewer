import { migrateLegacyDb } from './legacyMigration';

export type WorkspaceMode = 'demo' | 'custom' | 'empty';

export interface SavedWorkspaceModel {
  id: string;
  fileName: string;
  buffer: Uint8Array;
  addedAt: number;
}

const MODE_STORAGE_KEY = 'kubiro_workspace_mode';
const DB_NAME = 'kubiro_workspace_db';
const DB_VERSION = 2;
const STORE_NAME = 'user_models';
export const VIEWPOINT_STORE_NAME = 'viewpoints';

export function getWorkspaceMode(): WorkspaceMode {
  try {
    const val = localStorage.getItem(MODE_STORAGE_KEY);
    if (val === 'custom' || val === 'empty' || val === 'demo') {
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return 'demo';
}

export function setWorkspaceMode(mode: WorkspaceMode): void {
  try {
    localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

let legacyDbMigration: Promise<void> | null = null;

export function openWorkspaceDb(): Promise<IDBDatabase> {
  return openWorkspaceDbRaw().then(async (db) => {
    // One-time copy of data saved under the old app name (BIMScope)
    legacyDbMigration ??= migrateLegacyDb(db);
    await legacyDbMigration;
    return db;
  });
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
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(VIEWPOINT_STORE_NAME)) {
        db.createObjectStore(VIEWPOINT_STORE_NAME, { keyPath: 'id' });
      }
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
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (replaceExisting) {
        store.clear();
      }
      for (const entry of entries) {
        store.put({
          id: entry.id,
          fileName: entry.fileName,
          buffer: entry.buffer,
          addedAt: entry.addedAt,
        });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to write IndexedDB'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
    });
    db.close();
    return true;
  } catch {
    // Ignore quota / private-browsing IndexedDB restrictions gracefully
    return false;
  }
}

export async function loadSavedWorkspaceModels(): Promise<SavedWorkspaceModel[]> {
  try {
    const db = await openWorkspaceDb();
    const records = await new Promise<SavedWorkspaceModel[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const raw = (req.result || []) as Array<{
          id: string;
          fileName: string;
          buffer: Uint8Array | ArrayBuffer;
          addedAt: number;
        }>;
        const normalized: SavedWorkspaceModel[] = raw
          .map((item) => ({
            id: item.id,
            fileName: item.fileName,
            buffer:
              item.buffer instanceof Uint8Array
                ? item.buffer
                : new Uint8Array(item.buffer),
            addedAt: item.addedAt || 0,
          }))
          .sort((a, b) => a.addedAt - b.addedAt);
        resolve(normalized);
      };
      req.onerror = () => reject(req.error || new Error('Failed to read IndexedDB'));
    });
    db.close();
    return records;
  } catch {
    return [];
  }
}

export async function removeSavedWorkspaceModel(id: string): Promise<void> {
  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function clearSavedWorkspaceModels(): Promise<void> {
  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
