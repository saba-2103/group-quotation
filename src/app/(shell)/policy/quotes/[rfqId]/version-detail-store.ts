// Module-level session store for version detail state.
// Survives React unmount, cleared on page reload.
// Shared between version detail page and version cards on the quote page.

'use client';

import { useEffect, useReducer } from 'react';

export interface VersionDetailState {
  localGroups: { key: string; name: string; lives: number; avgSA: number; avgSalary?: number }[];
  // Groups remembered per grouping mode ('flat' | 'age' | 'grade' | 'custom:<column>') so
  // switching tabs restores what the user had — including hand-added groups and manual
  // edits — instead of recomputing from census and discarding them.
  groupsByMode: Record<string, { key: string; name: string; lives: number; avgSA: number; avgSalary?: number }[]>;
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

// Readers that must re-render when any version's cached state changes. Without this the
// cache is a bare Map read at render time only, so a value edited on the version detail
// page stays stale in anything already mounted (compare table, version cards).
const _listeners = new Set<() => void>();

function _notify() {
  _listeners.forEach((fn) => fn());
}

export function subscribeVersionCache(fn: () => void): () => void {
  _listeners.add(fn);
  return () => { _listeners.delete(fn); };
}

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
  const existing = _cache.get(key);
  const prev = existing ?? { ...DEFAULT_STATE };
  _cache.set(key, { ...prev, ...state });
  // The detail page mirrors state into the cache from effects that fire on every render
  // pass; only wake subscribers when a value actually moved, or those effects would drive
  // an unbounded re-render loop through the listeners.
  const changed =
    !existing ||
    (Object.keys(state) as (keyof VersionDetailState)[]).some((k) => prev[k] !== state[k]);
  if (changed) _notify();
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
    _notify();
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
  _notify();
}

/** Drop a version's cached state (used when deleting). */
export function clearVersionCache(key: string) {
  if (_cache.delete(key)) _notify();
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

/**
 * Re-render the caller whenever any version's cached state changes. Read the cache with
 * `getVersionCache` / `resolveVersionMeta` as usual — this hook only supplies the
 * invalidation, so edits made on a version detail page show up live everywhere.
 */
export function useVersionCacheSync(): void {
  const [, forceUpdate] = useReducer((x: number) => x + 1, 0);
  useEffect(() => subscribeVersionCache(forceUpdate), []);
}

/** The member groups the version detail page is working with, or [] if untouched. */
export function versionGroups(rfqId: string, versionId: string) {
  return _cache.get(`${rfqId}-${versionId}`)?.localGroups ?? [];
}

/**
 * The census inputs the version detail page seeds its groups from, so a version never
 * visited this session still reports the figures that page would show.
 */
export interface VersionCensusFallback {
  members?: { sumAssured: number; salary?: number; grade?: string; dateOfBirth?: string }[];
  grades?: { grade?: string; lives: number; avgSumAssured: number; avgSalary?: number }[];
  totalLives?: number;
  /**
   * The version's group→plan allocation. Its keys name the split the version was built on
   * (`age-26-35`, `grade-STAFF`, `all`), so they are reconstructed from the census rather
   * than guessing a default grouping mode — that keeps every premium surface on the same
   * split as the version detail page for a version nobody has opened yet.
   */
  allocationKeys?: string[];
}

function ageFrom(dob: string): number {
  return Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000));
}

function inBand(age: number, band: string): boolean {
  const plus = band.match(/^(\d+)\+$/);
  if (plus) return age >= parseInt(plus[1]);
  const range = band.match(/^(\d+)\s*[-–]\s*(\d+)$/);
  return !!range && age >= parseInt(range[1]) && age <= parseInt(range[2]);
}

export interface ResolvedGroup {
  key: string;
  name: string;
  lives: number;
  avgSA: number;
  avgSalary?: number;
}

/**
 * The rated member groups for a version: the detail page's own groups when it has them,
 * otherwise the headcount grades (or a single all-employees row) the detail page would seed
 * from. Every premium surface resolves groups through here so they price the same split.
 */
export function resolveVersionGroups(
  rfqId: string,
  versionId: string,
  fallback: VersionCensusFallback = {},
): ResolvedGroup[] {
  const cached = versionGroups(rfqId, versionId);
  if (cached.length > 0) return cached;

  const { grades = [], members = [], totalLives, allocationKeys = [] } = fallback;

  // Rebuild the version's own split from its allocation keys.
  if (allocationKeys.length > 0 && members.length > 0) {
    const rebuilt = allocationKeys.map((key) => {
      const band = key.startsWith('age-') ? key.slice(4) : null;
      const grade = key.startsWith('grade-') ? key.slice(6) : null;
      const rows = key === 'all'
        ? members
        : band
          ? members.filter((m) => m.dateOfBirth && inBand(ageFrom(m.dateOfBirth), band))
          : grade
            ? members.filter((m) => m.grade === grade)
            : members.filter((m) => m.grade === key);
      const lives = rows.length;
      return {
        key,
        name: band ?? grade ?? (key === 'all' ? 'All employees' : key),
        lives,
        avgSA: lives > 0 ? rows.reduce((s, m) => s + (m.sumAssured ?? 0), 0) / lives : 0,
        avgSalary: lives > 0 ? rows.reduce((s, m) => s + (m.salary ?? 0), 0) / lives : undefined,
      };
    }).filter((g) => g.lives > 0);
    if (rebuilt.length > 0) return rebuilt;
  }

  if (grades.length > 0) {
    return grades.map((g) => ({
      key: `grade-${g.grade ?? ''}`,
      name: g.grade ?? '—',
      lives: g.lives ?? 0,
      avgSA: g.avgSumAssured ?? 0,
      avgSalary: g.avgSalary,
    }));
  }

  const lives = totalLives ?? members.length;
  if (lives <= 0) return [];
  const avgSA = members.length > 0 ? members.reduce((s, m) => s + (m.sumAssured ?? 0), 0) / members.length : 0;
  const avgSalary = members.length > 0 ? members.reduce((s, m) => s + (m.salary ?? 0), 0) / members.length : undefined;
  return [{ key: 'all', name: 'All employees', lives, avgSA, avgSalary }];
}

/** Lives-weighted Avg SI and Avg salary across a version's resolved groups. */
export function blendedGroupAverages(groups: ResolvedGroup[]): { avgSA: number; avgSalary: number } {
  const lives = groups.reduce((s, g) => s + g.lives, 0);
  if (lives <= 0) return { avgSA: 0, avgSalary: 0 };
  return {
    avgSA: groups.reduce((s, g) => s + g.lives * (g.avgSA ?? 0), 0) / lives,
    avgSalary: groups.reduce((s, g) => s + g.lives * (g.avgSalary ?? 0), 0) / lives,
  };
}

/**
 * Lives and total sum assured for a version.
 *
 * The detail page's cached groups win — they are the user's own work, including hand-added
 * groups and manual edits. Absent those, this derives from the same bundle census the
 * detail page seeds from. Regrouping only re-partitions members, so the totals hold across
 * every grouping mode. `totalSA` is null when nothing is known, so callers show a dash
 * rather than a misleading zero.
 */
export function resolveVersionCensus(
  rfqId: string,
  versionId: string,
  fallback: VersionCensusFallback = {},
): { lives: number; totalSA: number | null; fromGroups: boolean } {
  const groups = versionGroups(rfqId, versionId);
  if (groups.length > 0) {
    const lives = groups.reduce((s, g) => s + g.lives, 0);
    const total = groups.reduce((s, g) => s + g.lives * g.avgSA, 0);
    return { lives, totalSA: total > 0 ? total : null, fromGroups: true };
  }

  const { members = [], grades = [], totalLives } = fallback;
  if (members.length > 0) {
    const total = members.reduce((s, m) => s + (m.sumAssured ?? 0), 0);
    return { lives: members.length, totalSA: total > 0 ? total : null, fromGroups: false };
  }
  if (grades.length > 0) {
    const lives = grades.reduce((s, g) => s + (g.lives ?? 0), 0);
    const total = grades.reduce((s, g) => s + (g.lives ?? 0) * (g.avgSumAssured ?? 0), 0);
    return { lives, totalSA: total > 0 ? total : null, fromGroups: false };
  }
  return { lives: totalLives ?? 0, totalSA: null, fromGroups: false };
}
