// Storage for the Edges toggle. Versioned key: values saved by earlier builds (or copied by the
// BIMScope → Kubiro migration) are never read, so Edges start on for everyone.
export const EDGES_STORAGE_KEY = 'kubiro_show_edges_v3';

/** Edges are on unless the user switched them off under the current key. */
export function readEdgesSetting(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): boolean {
  try {
    const v = storage?.getItem(EDGES_STORAGE_KEY);
    return v === null || v === undefined ? true : v !== '0';
  } catch {
    return true;
  }
}

export function writeEdgesSetting(on: boolean, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(EDGES_STORAGE_KEY, on ? '1' : '0');
  } catch {
    // storage restrictions: the setting simply is not remembered
  }
}
