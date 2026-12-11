// Group-based clash rules: elements are sorted into named groups (by model file or IFC type / layer).
// Nothing is tested inside one group; the pairs between groups can be switched on/off individually.
// Elements that are in no group are "ungrouped" and test freely against everything (unless switched off).

export type GroupMember =
  | { kind: 'model'; fileName: string }
  | { kind: 'type'; ifcType: string };

export interface ClashGroup {
  id: string;
  name: string;
  members: GroupMember[];
}

export interface ClashGroupConfig {
  groups: ClashGroup[];
  /** Switched-off pairs, as `pairKey(a, b)` of group ids (`UNGROUPED` stands for the not-grouped elements). */
  disabledPairs: string[];
}

export const UNGROUPED = '*';

export const emptyGroupConfig = (): ClashGroupConfig => ({ groups: [], disabledPairs: [] });

/** Order-independent key of a pair of group ids. */
export function pairKey(a: string, b: string): string {
  return a <= b ? `${a}|${b}` : `${b}|${a}`;
}

export function isPairEnabled(cfg: ClashGroupConfig, a: string, b: string): boolean {
  if (a === b && a !== UNGROUPED) return false; // never inside one group
  return !cfg.disabledPairs.includes(pairKey(a, b));
}

export function setPairEnabled(cfg: ClashGroupConfig, a: string, b: string, enabled: boolean): ClashGroupConfig {
  const key = pairKey(a, b);
  const rest = cfg.disabledPairs.filter((k) => k !== key);
  return { ...cfg, disabledPairs: enabled ? rest : [...rest, key] };
}

/** Ids of every group an element belongs to (empty = ungrouped). */
export function groupIdsOf(fileName: string, ifcType: string, groups: ClashGroup[]): string[] {
  const out: string[] = [];
  for (const g of groups) {
    if (g.members.some((m) => (m.kind === 'model' ? m.fileName === fileName : m.ifcType === ifcType))) {
      out.push(g.id);
    }
  }
  return out;
}

/**
 * Should a pair of elements be tested?
 * - Elements sharing a real group are never tested against each other.
 * - Otherwise the pair is tested when at least one combination of their groups is switched on.
 */
export function shouldTestPair(idsA: string[], idsB: string[], cfg: ClashGroupConfig): boolean {
  const A = idsA.length ? idsA : [UNGROUPED];
  const B = idsB.length ? idsB : [UNGROUPED];
  if (A.some((x) => x !== UNGROUPED && B.includes(x))) return false;
  return A.some((x) => B.some((y) => isPairEnabled(cfg, x, y)));
}

export function groupLabel(ids: string[], cfg: ClashGroupConfig, ungroupedLabel = '—'): string {
  if (ids.length === 0) return ungroupedLabel;
  return ids.map((id) => cfg.groups.find((g) => g.id === id)?.name ?? id).join(', ');
}

let counter = 0;
export function newGroupId(): string {
  counter += 1;
  return `g_${Date.now().toString(36)}_${counter}`;
}

/** Quick mode: one group per model file, so models are tested against each other 1-to-1. */
export function groupsPerModel(fileNames: string[]): ClashGroupConfig {
  const unique = Array.from(new Set(fileNames));
  return {
    groups: unique.map((fileName) => ({ id: newGroupId(), name: fileName, members: [{ kind: 'model', fileName }] })),
    disabledPairs: [],
  };
}

export function serializeGroupConfig(cfg: ClashGroupConfig): string {
  return JSON.stringify({ app: 'Kubiro', kind: 'clash-rules', version: 1, ...cfg }, null, 2);
}

/** Validates an imported rules file; invalid parts are dropped. Throws on invalid JSON. */
export function parseGroupConfig(text: string): ClashGroupConfig {
  const data = JSON.parse(text) as { groups?: unknown; disabledPairs?: unknown };
  const groups: ClashGroup[] = [];
  const seen = new Set<string>();
  for (const raw of Array.isArray(data.groups) ? (data.groups as Partial<ClashGroup>[]) : []) {
    if (!raw || typeof raw.id !== 'string' || typeof raw.name !== 'string' || seen.has(raw.id) || raw.id === UNGROUPED) continue;
    const members: GroupMember[] = [];
    for (const m of Array.isArray(raw.members) ? (raw.members as Partial<GroupMember>[]) : []) {
      if (m && m.kind === 'model' && typeof (m as { fileName?: unknown }).fileName === 'string') {
        members.push({ kind: 'model', fileName: (m as { fileName: string }).fileName });
      } else if (m && m.kind === 'type' && typeof (m as { ifcType?: unknown }).ifcType === 'string') {
        members.push({ kind: 'type', ifcType: (m as { ifcType: string }).ifcType });
      }
    }
    seen.add(raw.id);
    groups.push({ id: raw.id, name: raw.name.slice(0, 80), members });
  }
  const ids = new Set([...seen, UNGROUPED]);
  const disabledPairs = (Array.isArray(data.disabledPairs) ? data.disabledPairs : []).filter(
    (k): k is string => {
      if (typeof k !== 'string') return false;
      const [a, b] = k.split('|');
      return ids.has(a) && ids.has(b);
    }
  );
  return { groups, disabledPairs };
}
