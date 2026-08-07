// ─── Filed GTL products and their variants ───────────────────────────────────
// Shared so Quote Setup (which picks the product) and the Plan Wizard (which
// shows it read-only and picks a variant) cannot drift apart.

export interface GtlProduct {
  code: string;
  name: string;
}

export const GTL_PRODUCTS: GtlProduct[] = [
  { code: 'GTL_MICRO', name: 'Bharti AXA Life Group Term Micro Insurance Plan' },
  { code: 'GTL_PMJJBY', name: 'Bharti AXA Life Pradhan Mantri Jeevan Jyoti Bima Yojana' },
  { code: 'GTL_STANDARD', name: 'Bharti AXA Life Group Term Insurance Plan' },
  { code: 'GTL_EE', name: 'Bharti AXA Life Group Term Life Employer-Employee' },
];

/** Product code → filed product name. Falls back to the raw code when unknown. */
export function productNameFor(code: string | undefined | null): string {
  if (!code) return '';
  return GTL_PRODUCTS.find((p) => p.code === code)?.name ?? code;
}

export interface PlanVariant {
  id: string;
  label: string;
  /** Shown as secondary text so the variants are distinguishable at a glance. */
  description: string;
}

/**
 * Filed variants of a product. The rate card and rider set a plan may use are
 * scoped to the chosen variant, so it must be picked before riders are offered.
 */
export const PLAN_VARIANTS: PlanVariant[] = [
  { id: 'VARIANT_1', label: 'Variant 1', description: 'Base cover — death benefit only' },
  { id: 'VARIANT_2', label: 'Variant 2', description: 'Base cover with accelerated benefits' },
  { id: 'VARIANT_3', label: 'Variant 3', description: 'Enhanced cover — full rider set' },
];

export function variantLabelFor(id: string | undefined | null): string {
  if (!id) return '';
  return PLAN_VARIANTS.find((v) => v.id === id)?.label ?? id;
}

export interface RiderDef {
  code: string;
  label: string;
  /** Default per-mille rate; a rate card may override it. */
  rate: number;
  trigger: string;
}

/**
 * Optional add-ons a plan may carry. Shared between the wizard's rider picker
 * and the pricing step's rate table so the rates shown can never disagree.
 */
export const PLAN_RIDERS: RiderDef[] = [
  { code: 'ADR', label: 'Accidental Death Rider', rate: 0.15, trigger: 'Accidental death' },
  { code: 'ADPTD', label: 'Accidental Death & PTD', rate: 0.22, trigger: 'Accidental death or permanent total disability' },
  { code: 'CI', label: 'Critical Illness (Accelerated)', rate: 0.45, trigger: 'Diagnosis of a listed critical illness' },
  { code: 'TPD', label: 'Total & Permanent Disability', rate: 0.18, trigger: 'Total and permanent disability' },
  { code: 'WP', label: 'Waiver of Premium', rate: 0.08, trigger: 'Disability preventing premium payment' },
];

export function riderDef(code: string): RiderDef | undefined {
  return PLAN_RIDERS.find((r) => r.code === code);
}
