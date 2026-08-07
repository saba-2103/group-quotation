// Canonical GTL premium arithmetic.
//
// One formula, one place. Every surface that shows a premium — the version detail groups
// table, the versions list card, the compare table, the negotiation tab's quote total —
// derives from these helpers, so the same version can never quote two different numbers.
//
//   plan premium = (Avg SI × Lives × blended rate ‰) / 1000
//   version base = Σ plan premiums
//   version total = base + GST
//
// The rate is a *permille* (per-mille, ‰) figure — the industry convention for GTL rating —
// so the divisor is 1000, not 100. Rates expressed as a percentage are 10× a permille;
// convert with `permilleFromPct` rather than reworking the formula at the call site.

import { SumAssuredBasis, type Plan, type RateCardResult } from '@/lib/types';

/** A permille rate is per 1,000 of sum assured. */
export const PERMILLE_DIVISOR = 1000;

/** GST on life premium. */
export const GST_RATE = 0.18;

/** Fallback blended rate (‰) when no rate card has been allocated to a plan yet. */
export const DEFAULT_BLENDED_PERMILLE = 0.953;

export function permilleFromPct(pct: number): number {
  return pct * 10;
}

export function pctFromPermille(permille: number): number {
  return permille / 10;
}

/** Premium = (Avg SI × Lives × blended rate ‰) / 1000. */
export function planPremium(avgSI: number, lives: number, blendedPermille: number): number {
  if (!avgSI || !lives || !blendedPermille) return 0;
  return (avgSI * lives * blendedPermille) / PERMILLE_DIVISOR;
}

/**
 * The Avg SI actually rated for a group, in rupees per member.
 *
 * A plan can fix the sum assured (flat SI) or derive it from pay (salary multiple); only
 * when it does neither does the group's own Avg SI stand on its own. Resolving this in one
 * place keeps the rated figure identical to the one shown in the Avg SI column.
 */
export function resolveAvgSI(
  plan: Plan | null | undefined,
  group: { avgSA?: number; avgSalary?: number } | null | undefined,
): number {
  if (plan?.sumAssuredBasis === SumAssuredBasis.FLAT && plan.flatSi) return plan.flatSi;
  if (plan?.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE && plan.salaryMultiple) {
    // Prefer the group's declared pay; fall back to its Avg SI so a census-derived group
    // that carries no salary column still rates at a sensible figure.
    const salary = group?.avgSalary ?? 0;
    if (salary > 0) return salary * plan.salaryMultiple;
  }
  return group?.avgSA ?? 0;
}

/** Whether the plan pins Avg SI, so the column should show it read-only. */
export function avgSIIsDerived(plan: Plan | null | undefined): boolean {
  if (!plan) return false;
  if (plan.sumAssuredBasis === SumAssuredBasis.FLAT && plan.flatSi) return true;
  return plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE && !!plan.salaryMultiple;
}

/** A short note on where a derived Avg SI came from, for display next to the field. */
export function avgSIBasisLabel(plan: Plan | null | undefined): string | null {
  if (!plan) return null;
  if (plan.sumAssuredBasis === SumAssuredBasis.FLAT && plan.flatSi) return 'flat SI';
  if (plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE && plan.salaryMultiple) {
    return `${plan.salaryMultiple}× salary`;
  }
  return null;
}

/**
 * Blended rate (‰) for a plan: the allocated rate card's figure, else a deterministic
 * per-plan default so an unrated plan still prices consistently everywhere rather than
 * showing a dash on one screen and a number on another.
 */
export function blendedPermilleFor(
  planId: string,
  rateCards?: Record<string, RateCardResult> | null,
): number {
  const carded = rateCards?.[planId]?.card?.mphBlendedPermille;
  if (carded != null && carded > 0) return carded;
  return DEFAULT_BLENDED_PERMILLE;
}

/** True when the plan's rate came from an allocated card rather than the fallback. */
export function hasAllocatedRate(
  planId: string,
  rateCards?: Record<string, RateCardResult> | null,
): boolean {
  const carded = rateCards?.[planId]?.card?.mphBlendedPermille;
  return carded != null && carded > 0;
}

export interface PricedPlanRow {
  planId: string;
  planName: string;
  /** Group whose lives this plan rates, when the version allocates per group. */
  groupKey?: string;
  groupName?: string;
  lives: number;
  avgSI: number;
  blendedPermille: number;
  /** Σ over the plan's rated lives. */
  premium: number;
  totalSI: number;
  rateFromCard: boolean;
}

export interface VersionPricing {
  rows: PricedPlanRow[];
  /** Σ plan premiums, before discount and before GST. */
  base: number;
  gst: number;
  /** base + GST. */
  total: number;
  lives: number;
  totalSI: number;
  perLife: number;
  /** Blended rate across the version, weighted by total SI. */
  blendedPermille: number;
}

/**
 * Price a version from its group→plan allocation.
 *
 * Each group contributes its own lives at its own Avg SI, so a version that maps several
 * grades onto one plan sums those grades rather than rating the plan once. Groups with no
 * plan allocated are skipped — they carry no premium until a plan is attached.
 */
export function priceVersion(
  groups: {
    key: string;
    name: string;
    lives: number;
    avgSA?: number;
    avgSalary?: number;
    plan: Plan | null;
  }[],
  rateCards?: Record<string, RateCardResult> | null,
): VersionPricing {
  const rows: PricedPlanRow[] = [];

  for (const g of groups) {
    if (!g.plan) continue;
    const avgSI = resolveAvgSI(g.plan, g);
    const blended = blendedPermilleFor(g.plan.planId, rateCards);
    rows.push({
      planId: g.plan.planId,
      planName: g.plan.name,
      groupKey: g.key,
      groupName: g.name,
      lives: g.lives,
      avgSI,
      blendedPermille: blended,
      premium: planPremium(avgSI, g.lives, blended),
      totalSI: avgSI * g.lives,
      rateFromCard: hasAllocatedRate(g.plan.planId, rateCards),
    });
  }

  return summarize(rows);
}

/**
 * Price a version straight off its plans, one row per plan at the plan's own headcount.
 *
 * Used when the group→plan allocation can't be resolved — a version whose allocation keys
 * were written against a different grouping mode, or one nobody has opened yet. Rating the
 * plans directly keeps the quote total truthful instead of collapsing it to zero.
 */
export function pricePlans(
  plans: Plan[],
  blended: { avgSA?: number; avgSalary?: number },
  rateCards?: Record<string, RateCardResult> | null,
): VersionPricing {
  const rows: PricedPlanRow[] = plans.map((plan) => {
    const avgSI = resolveAvgSI(plan, blended);
    const permille = blendedPermilleFor(plan.planId, rateCards);
    const lives = plan.lives ?? 0;
    return {
      planId: plan.planId,
      planName: plan.name,
      lives,
      avgSI,
      blendedPermille: permille,
      premium: planPremium(avgSI, lives, permille),
      totalSI: avgSI * lives,
      rateFromCard: hasAllocatedRate(plan.planId, rateCards),
    };
  });
  return summarize(rows);
}

/** Roll priced rows up into version totals. */
export function summarize(rows: PricedPlanRow[]): VersionPricing {
  const base = rows.reduce((s, r) => s + r.premium, 0);
  const lives = rows.reduce((s, r) => s + r.lives, 0);
  const totalSI = rows.reduce((s, r) => s + r.totalSI, 0);
  const gst = base * GST_RATE;
  return {
    rows,
    base,
    gst,
    total: base + gst,
    lives,
    totalSI,
    perLife: lives > 0 ? base / lives : 0,
    // Back out the effective rate the version is quoting, so it reconciles with the total
    // even when plans sit on different cards.
    blendedPermille: totalSI > 0 ? (base * PERMILLE_DIVISOR) / totalSI : 0,
  };
}

/** Collapse per-group rows to one row per plan, for surfaces that list plans not groups. */
export function rowsByPlan(rows: PricedPlanRow[]): PricedPlanRow[] {
  const byPlan = new Map<string, PricedPlanRow>();
  for (const r of rows) {
    const prev = byPlan.get(r.planId);
    if (!prev) {
      byPlan.set(r.planId, { ...r, groupKey: undefined, groupName: undefined });
      continue;
    }
    const lives = prev.lives + r.lives;
    const totalSI = prev.totalSI + r.totalSI;
    byPlan.set(r.planId, {
      ...prev,
      lives,
      totalSI,
      // Lives-weighted, so the row's own Avg SI × Lives still reproduces its total SI.
      avgSI: lives > 0 ? totalSI / lives : 0,
      premium: prev.premium + r.premium,
    });
  }
  return [...byPlan.values()];
}
