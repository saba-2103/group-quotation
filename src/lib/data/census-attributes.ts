// ─── Census attribute catalog ────────────────────────────────────────────────
// The member attributes a rule may read. Backs the SI rule builder's column,
// variable and grid-input pickers, so every picker offers the same vocabulary
// and the same types.
//
// Enum values mirror the bands used elsewhere in the app (age bands and salary
// bands match the version detail grouping modes; employment types match the plan
// wizard) so a rule authored here keys on values the census actually produces.

export type CensusAttrType = 'date' | 'enum' | 'decimal' | 'int' | 'string';

export type CensusAttrGroup = 'Identity' | 'Employment' | 'Cover' | 'Derived';

export interface CensusAttribute {
  key: string;
  type: CensusAttrType;
  group: CensusAttrGroup;
  /** Allowed values — enum attributes only. */
  values?: string[];
}

export const CENSUS_ATTRIBUTES: CensusAttribute[] = [
  // ── Identity ──
  { key: 'dob',             type: 'date',    group: 'Identity' },
  { key: 'gender',          type: 'enum',    group: 'Identity',   values: ['M', 'F'] },
  // ── Employment ──
  { key: 'annual_salary',   type: 'decimal', group: 'Employment' },
  { key: 'designation',     type: 'string',  group: 'Employment' },
  { key: 'job_band',        type: 'enum',    group: 'Employment', values: ['STAFF', 'SENIOR', 'MANAGER', 'DIRECTOR'] },
  { key: 'employment_type', type: 'enum',    group: 'Employment', values: ['PERMANENT', 'CONTRACT', 'PROBATION', 'PART_TIME'] },
  // ── Cover ──
  { key: 'declared_si',     type: 'decimal', group: 'Cover' },
  { key: 'assigned_plan',   type: 'string',  group: 'Cover' },
  // ── Derived ──
  { key: 'age',             type: 'int',     group: 'Derived' },
  { key: 'age_band',        type: 'enum',    group: 'Derived',    values: ['18-25', '26-35', '36-45', '46-55', '56-65', '65+'] },
  { key: 'salary_band',     type: 'enum',    group: 'Derived',    values: ['< 5L', '5L – 10L', '10L – 20L', '20L – 50L', '50L+'] },
  { key: 'city_tier',       type: 'enum',    group: 'Derived',    values: ['TIER_1', 'TIER_2', 'TIER_3'] },
];

/** Group order for the pickers — keeps the dropdowns in a stable, readable order. */
export const CENSUS_ATTR_GROUPS: CensusAttrGroup[] = ['Identity', 'Employment', 'Cover', 'Derived'];

export function censusAttr(key: string): CensusAttribute | undefined {
  return CENSUS_ATTRIBUTES.find((a) => a.key === key);
}

/** Attributes that can stand in an arithmetic position (lookup target, formula variable). */
export function numericCensusAttrs(): CensusAttribute[] {
  return CENSUS_ATTRIBUTES.filter((a) => a.type === 'decimal' || a.type === 'int');
}

/** `annual_salary · decimal` — the label form used across the pickers. */
export function attrLabel(attr: CensusAttribute): string {
  return `${attr.key} · ${attr.type}`;
}

/** Bucket attributes by group, preserving CENSUS_ATTR_GROUPS order and dropping empties. */
export function groupAttrs(attrs: CensusAttribute[]): { group: CensusAttrGroup; attrs: CensusAttribute[] }[] {
  return CENSUS_ATTR_GROUPS
    .map((group) => ({ group, attrs: attrs.filter((a) => a.group === group) }))
    .filter((g) => g.attrs.length > 0);
}
