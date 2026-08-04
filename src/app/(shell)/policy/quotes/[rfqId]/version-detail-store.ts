// Module-level session store for version detail state.
// Survives React unmount, cleared on page reload.
// Shared between version detail page and version cards on the quote page.

export interface VersionDetailState {
  localGroups: { key: string; name: string; lives: number; avgSA: number }[];
  // Groups remembered per grouping mode ('flat' | 'age' | 'grade' | 'custom:<column>') so
  // switching tabs restores what the user had — including hand-added groups and manual
  // edits — instead of recomputing from census and discarding them.
  groupsByMode: Record<string, { key: string; name: string; lives: number; avgSA: number }[]>;
  groupingMode: string | null;
  gradeSourceColumn: string;
  // Last column used in Custom mode, so returning to the tab restores that choice.
  customColumn: string;
  // Version name / note edits. Each page mounts its own RfqBundleProvider and refetches
  // from the mock API, so edits held only in bundle state are lost on navigation.
  // `undefined` means "not edited"; an empty versionNote means "cleared by the user".
  versionName?: string;
  versionNote?: string;
  ageBands: string[];
  selectedGrades: string[];
  selectedColumns: string[];
  // Census mode the cached groups were derived under. When the quote switches between
  // headcount declaration and census upload, cached groups are stale and get recomputed.
  censusSource: 'headcount' | 'upload' | null;
}

const _cache = new Map<string, VersionDetailState>();

const DEFAULT_STATE: VersionDetailState = {
  localGroups: [],
  groupsByMode: {},
  groupingMode: 'age',
  gradeSourceColumn: 'grade',
  customColumn: 'location',
  ageBands: ['18-25', '26-35', '36-45', '46-55', '56-65', '65+'],
  selectedGrades: [],
  selectedColumns: [],
  censusSource: null,
};

export function getVersionCache(key: string): VersionDetailState | undefined {
  return _cache.get(key);
}

export function setVersionCache(key: string, state: Partial<VersionDetailState>) {
  const prev = _cache.get(key) ?? { ...DEFAULT_STATE };
  _cache.set(key, { ...prev, ...state });
}

/** Copy a version's cached state onto another version's key (used when duplicating). */
export function cloneVersionCache(
  fromKey: string,
  toKey: string,
  overrides: Partial<VersionDetailState> = {},
) {
  const src = _cache.get(fromKey);
  if (!src) {
    _cache.set(toKey, { ...DEFAULT_STATE, ...overrides });
    return;
  }
  _cache.set(toKey, {
    ...src,
    localGroups: src.localGroups.map((g) => ({ ...g })),
    groupsByMode: Object.fromEntries(
      Object.entries(src.groupsByMode).map(([k, v]) => [k, v.map((g) => ({ ...g }))]),
    ),
    ageBands: [...src.ageBands],
    selectedGrades: [...src.selectedGrades],
    selectedColumns: [...src.selectedColumns],
    ...overrides,
  });
}

/** Drop a version's cached state (used when deleting). */
export function clearVersionCache(key: string) {
  _cache.delete(key);
}

/**
 * Version name/note with any session edit applied over the bundle's copy. Every page
 * mounts its own RfqBundleProvider and refetches, so the bundle can be stale; the cache
 * is the source of truth for edits until a full app reload.
 */
export function resolveVersionMeta(
  rfqId: string,
  versionId: string,
  name: string,
  note?: string,
): { name: string; note?: string } {
  const cached = _cache.get(`${rfqId}-${versionId}`);
  return {
    name: cached?.versionName ?? name,
    note: cached?.versionNote !== undefined ? (cached.versionNote || undefined) : note,
  };
}
