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
