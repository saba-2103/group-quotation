'use client';

import React from 'react';
import {
  Save, CheckCircle2, Plus, X, Send, Play, ArrowRight,
  MessageSquare, Clock, ShieldCheck, RotateCcw, Ban, Check, Edit3,
  TrendingUp, TrendingDown,
  PanelRightClose, PanelRightOpen, SendHorizonal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useRfqBundle } from '@/context/RfqBundleContext';
import { VersionStatus } from '@/lib/types';
import type { Plan, QuoteVersion } from '@/lib/types';

// ─── Types ────────────────────────────────────────────────────────────────────

function now() { return new Date().toISOString(); }

const VERSION_STATUS_META: Record<VersionStatus, { label: string; className: string }> = {
  [VersionStatus.DRAFT]:             { label: 'Draft',             className: 'bg-slate-100 text-slate-700 border-slate-200' },
  [VersionStatus.UW_REFERRED]:       { label: 'UW Referred',       className: 'bg-amber-50 text-amber-700 border-amber-200' },
  [VersionStatus.EVALUATED]:         { label: 'Evaluated',         className: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.PRICING_REQUESTED]: { label: 'Pricing Requested', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  [VersionStatus.RATED]:             { label: 'Rated',             className: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.SUBMITTED]:         { label: 'Submitted',         className: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.SHARED]:            { label: 'Sent to Client',    className: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.SENT_TO_CLIENT]:    { label: 'Sent to Client',    className: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.SELECTED]:          { label: 'Selected',          className: 'bg-amber-50 text-amber-700 border-amber-200' },
  [VersionStatus.FROZEN]:            { label: 'Frozen',            className: 'bg-green-50 text-green-700 border-green-200' },
  [VersionStatus.ARCHIVED]:          { label: 'Archived',          className: 'bg-gray-100 text-gray-500 border-gray-200' },
  [VersionStatus.WITHDRAWN]:         { label: 'Withdrawn',         className: 'bg-rose-50 text-rose-700 border-rose-200' },
};

// ─── Plan Pricing ─────────────────────────────────────────────────────────────

type Strategy = 'UNIFORM' | 'SELECTIVE' | 'TIERED' | 'FLOOR_CLAMP';

interface PlanPricingRow {
  planId: string;
  name: string;
  rateCardRef: string;
  heads: number;
  avgSI: number;
  baseRatePct: number;
  discountPct: number;
  discountCap: number;
  strategy: Strategy;
  availableStrategies: Strategy[];
  pinned: boolean;
  applied: boolean;
  markedForReview: boolean;
  sentToActuary: boolean;
}

const PLAN_DISCOUNT_CAPS = [8, 15, 9, 12, 7, 10, 14, 6];

/** Rate card cell for expanded plan view */
import { blendedGroupAverages, getVersionCache, resolveVersionGroups, useVersionCacheSync } from './version-detail-store';
import {
  DEFAULT_BLENDED_PERMILLE,
  pctFromPermille,
  priceVersion,
  pricePlans,
  rowsByPlan,
  type PricedPlanRow,
} from '@/lib/pricing/premium';

interface RateCardCell {
  group: string;
  floorRate: number;
  flex: 'FLEXED' | 'FROZEN';
  weight: number;
  heads: number;
}

const GRADE_FLOOR_RATES: Record<string, number> = { STAFF: 0.703, SENIOR: 0.791, MANAGER: 0.879, DIRECTOR: 0.967, EXEC: 1.055, VP: 0.967, CXO: 1.143 };
const GRADE_WEIGHTS: Record<string, number> = { STAFF: 1.5, SENIOR: 1.2, MANAGER: 1.0, DIRECTOR: 0.8, EXEC: 0.6, VP: 0.8, CXO: 0.5 };
const AGE_FLOOR_RATES: Record<string, number> = { '18-25': 0.703, '26-35': 0.791, '36-45': 0.879, '46-55': 0.967, '56-65': 1.055, '65+': 1.143 };
const AGE_WEIGHTS: Record<string, number> = { '18-25': 1.5, '26-35': 1.2, '36-45': 1.0, '46-55': 0.8, '56-65': 0.6, '65+': 0.5 };

/** Generate rate card cells from version detail's member groups */
function generateRateCardCells(rfqId: string, versionId: string, totalHeads: number): RateCardCell[] {
  const vCache = getVersionCache(`${rfqId}-${versionId}`);
  const groups = vCache?.localGroups ?? [];
  const mode = vCache?.groupingMode ?? 'age';

  if (groups.length > 0) {
    return groups.map((g, i) => {
      let floorRate = 0.879;
      let weight = 1.0;
      if (mode === 'age') {
        floorRate = AGE_FLOOR_RATES[g.name] ?? (0.703 + i * 0.05);
        weight = AGE_WEIGHTS[g.name] ?? (1.5 - i * 0.2);
      } else if (mode === 'grade') {
        floorRate = GRADE_FLOOR_RATES[g.name] ?? (0.703 + i * 0.08);
        weight = GRADE_WEIGHTS[g.name] ?? (1.5 - i * 0.25);
      } else if (mode === 'flat') {
        floorRate = 0.850;
        weight = 1.0;
      } else {
        // custom
        floorRate = 0.750 + i * 0.06;
        weight = 1.2 - i * 0.1;
      }
      const flexThreshold = mode === 'flat' ? 0 : Math.ceil(groups.length * 0.7);
      return {
        group: g.name,
        floorRate: Math.round(floorRate * 1000) / 1000,
        flex: i < flexThreshold ? 'FLEXED' as const : 'FROZEN' as const,
        weight: Math.round(Math.max(weight, 0.3) * 10) / 10,
        heads: g.lives,
      };
    }).filter(c => c.heads > 0);
  }

  // Fallback: single flat group
  return [{ group: 'All employees', floorRate: 0.850, flex: 'FLEXED', weight: 1.0, heads: totalHeads }];
}

/** Compute new rate for a cell after applying strategy + discount */
function computeNewRate(cell: RateCardCell, discountPct: number, strategy: Strategy): number {
  const baseRate = cell.floorRate * cell.weight;
  if (strategy === 'UNIFORM') {
    return cell.flex === 'FROZEN' ? baseRate : baseRate * (1 - discountPct / 100);
  }
  if (strategy === 'SELECTIVE') {
    return cell.flex === 'FLEXED' ? baseRate * (1 - discountPct / 100 * 1.2) : baseRate;
  }
  if (strategy === 'TIERED') {
    const tierFactor = cell.weight >= 1.2 ? 1.3 : cell.weight >= 0.8 ? 1.0 : 0.7;
    return cell.flex === 'FROZEN' ? baseRate : baseRate * (1 - discountPct / 100 * tierFactor);
  }
  // FLOOR_CLAMP: cut from above floor, clamp at floor
  return Math.max(cell.floorRate, baseRate * (1 - discountPct / 100));
}

// ─── Negotiation Rounds ────────────────────────────────────────────────────────

type ActuaryRoundStatus = 'draft' | 'sent' | 'approved' | 'modified' | 'rejected';

interface RoundRateCell {
  group: string;
  heads: number;
  baseRate: number;
  newRate: number;
}

interface RoundPlanSnapshot {
  planId: string;
  name: string;
  rateCardRef: string;
  heads: number;
  avgSI: number;
  baseRatePct: number;
  discountPct: number;
  discountCap: number;
  strategy: Strategy;
  cells: RoundRateCell[];
}

interface NegRound {
  roundNo: number;
  status: ActuaryRoundStatus;
  sentAt?: string;
  respondedAt?: string;
  actuaryNote?: string;
  plans: RoundPlanSnapshot[];
  /** Actuary's countered rate card, kept separate from `plans` so the originally-sent figures stay intact for comparison. */
  modifiedPlans?: RoundPlanSnapshot[];
}

const ROUND_STATUS_META: Record<ActuaryRoundStatus, { label: string; className: string }> = {
  draft:    { label: 'Draft',    className: 'bg-slate-100 text-slate-600 border-slate-200' },
  sent:     { label: 'Sent',     className: 'bg-blue-50 text-blue-700 border-blue-200' },
  approved: { label: 'Approved', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  modified: { label: 'Modified', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  rejected: { label: 'Rejected', className: 'bg-rose-50 text-rose-700 border-rose-200' },
};

/**
 * Seed the pricing rows from the version's own rated groups and allocated rate cards, so the
 * quote total here reconciles with the version detail page instead of standing on placeholder
 * constants. `priced` carries one entry per plan (groups already rolled up).
 */
function initPlanRows(plans: Plan[], priced: PricedPlanRow[]): PlanPricingRow[] {
  if (plans.length === 0) return [];
  const byPlan = new Map(priced.map((r) => [r.planId, r]));
  return plans.map((p, i) => {
    const row = byPlan.get(p.planId);
    return {
    planId: p.planId,
    name: p.name,
    rateCardRef: p.rateCardRef ? `R${i + 1} \u00b7 ${p.rateCardRef}` : `R${i + 1} \u00b7 rate-card ref`,
    heads: row?.lives ?? p.lives ?? 0,
    avgSI: Math.round(row?.avgSI ?? 0),
    // This table works in percent; the canonical rate is a permille.
    baseRatePct: pctFromPermille(row?.blendedPermille ?? DEFAULT_BLENDED_PERMILLE),
    discountPct: 0,
    discountCap: PLAN_DISCOUNT_CAPS[i % PLAN_DISCOUNT_CAPS.length],
    strategy: 'UNIFORM' as Strategy,
    availableStrategies: ['UNIFORM', 'SELECTIVE', 'TIERED', 'FLOOR_CLAMP'] as Strategy[],
    pinned: false,
    applied: false,
    markedForReview: false,
    sentToActuary: false,
    };
  });
}

function inr(n: number): string {
  return '\u20b9' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// Weighted new-rate/base-rate ratio across a plan's rate-card cells. Rate-card cells live on
// a different scale than baseRatePct, so an actuary's per-band edits must be translated into
// this dimensionless ratio and applied to the authoritative baseRatePct-derived premium —
// never compared or summed against baseRatePct figures directly.
function cellRatio(cells: RoundRateCell[]): number {
  const baseSum = cells.reduce((s, c) => s + c.baseRate * c.heads, 0);
  const newSum = cells.reduce((s, c) => s + c.newRate * c.heads, 0);
  return baseSum > 0 ? newSum / baseSum : 1;
}

// ─── Module-level session cache (survives unmount, cleared on page reload) ────

interface NegCache {
  activeVersionId?: string;
  planRowsByVersion: Record<string, PlanPricingRow[]>;
  targetByVersion: Record<string, number | null>;
  rateCardCells: Record<string, RateCardCell[]>;
  actuaryPanelOpen: boolean;
  expandedPlanIds: string[];
  roundsByVersion: Record<string, NegRound[]>;
  viewRoundByVersion: Record<string, number>;
}

const _negCache: Record<string, NegCache> = {};

function getNegCache(rfqId: string): NegCache | undefined {
  return _negCache[rfqId];
}

function setNegCache(rfqId: string, patch: Partial<NegCache>) {
  _negCache[rfqId] = { ...(_negCache[rfqId] ?? { planRowsByVersion: {}, targetByVersion: {}, rateCardCells: {}, actuaryPanelOpen: true, expandedPlanIds: [], roundsByVersion: {}, viewRoundByVersion: {} }), ...patch };
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function NegotiationTabContent({ rfqId, versionId: initialVersionId }: { rfqId: string; versionId: string }) {
  const { bundle, updateBundle } = useRfqBundle();
  // Group edits made on a version detail page must move the quote total here live.
  useVersionCacheSync();
  const cached = getNegCache(rfqId);
  const [activeVersionId, setActiveVersionId] = React.useState(cached?.activeVersionId ?? initialVersionId);
  const [sendNote, setSendNote] = React.useState('');
  const [sent, setSent] = React.useState(false);
  const [roundPopupOpen, setRoundPopupOpen] = React.useState(false);
  const [planRowsByVersion, setPlanRowsByVersion] = React.useState<Record<string, PlanPricingRow[]>>(cached?.planRowsByVersion ?? {});
  const [targetByVersion, setTargetByVersion] = React.useState<Record<string, number | null>>(cached?.targetByVersion ?? {});
  const [expandedPlanIds, setExpandedPlanIds] = React.useState<Set<string>>(new Set(cached?.expandedPlanIds ?? []));
  const [actuaryPanelOpen, setActuaryPanelOpen] = React.useState(cached?.actuaryPanelOpen ?? true);
  const [rateCardCells, setRateCardCells] = React.useState<Record<string, RateCardCell[]>>(cached?.rateCardCells ?? {});
  const [roundsByVersion, setRoundsByVersion] = React.useState<Record<string, NegRound[]>>(cached?.roundsByVersion ?? {});
  const [viewRoundByVersion, setViewRoundByVersion] = React.useState<Record<string, number>>(cached?.viewRoundByVersion ?? {});

  // Persist to module-level cache on changes
  React.useEffect(() => { setNegCache(rfqId, { activeVersionId }); }, [rfqId, activeVersionId]);
  React.useEffect(() => { setNegCache(rfqId, { planRowsByVersion }); }, [rfqId, planRowsByVersion]);
  React.useEffect(() => { setNegCache(rfqId, { targetByVersion }); }, [rfqId, targetByVersion]);
  React.useEffect(() => { setNegCache(rfqId, { rateCardCells }); }, [rfqId, rateCardCells]);
  React.useEffect(() => { setNegCache(rfqId, { actuaryPanelOpen }); }, [rfqId, actuaryPanelOpen]);
  React.useEffect(() => { setNegCache(rfqId, { expandedPlanIds: [...expandedPlanIds] }); }, [rfqId, expandedPlanIds]);
  React.useEffect(() => { setNegCache(rfqId, { roundsByVersion }); }, [rfqId, roundsByVersion]);
  React.useEffect(() => { setNegCache(rfqId, { viewRoundByVersion }); }, [rfqId, viewRoundByVersion]);

  const versions = React.useMemo(
    () => [...(bundle?.quoteVersions ?? [])].sort((a, b) => b.versionNo - a.versionNo),
    [bundle?.quoteVersions],
  );

  React.useEffect(() => {
    if (!versions.some((v) => v.id === activeVersionId)) {
      setActiveVersionId(versions[0]?.id ?? '');
    }
  }, [versions, activeVersionId]);

  if (!bundle) return null;

  const activeVersion = versions.find((v) => v.id === activeVersionId) ?? null;
  const activePlans = (bundle.plans ?? []).filter((p) => p.quoteVersionId === activeVersionId);

  // ── Plan pricing derived values ──

  // Rate the active version the same way the version detail page does: its own member groups
  // (or the headcount declaration), each at its own Avg SI, against the allocated rate cards.
  const activeRateCards = bundle.actuaryPricing?.rateCards?.[activeVersionId] ?? null;
  const activeAlloc: Record<string, string> = bundle.gradeAllocations?.[activeVersionId] ?? {};
  const activeGroups = resolveVersionGroups(rfqId, activeVersionId, {
    members: bundle.members,
    grades: bundle.headcountData?.grades,
    totalLives: bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives,
    allocationKeys: Object.keys(activeAlloc),
  }).map((g) => {
    const planId = activeAlloc[g.key];
    // With no explicit allocation a single-plan version still rates against that plan,
    // otherwise the quote total would read zero for a version that clearly has a price.
    const plan = planId
      ? (activePlans.find((p) => p.planId === planId) ?? null)
      : (activePlans.length === 1 ? activePlans[0] : null);
    return { ...g, plan };
  });
  const allocated = priceVersion(activeGroups, activeRateCards);
  // No group carried a plan — the version's allocation was written against a different
  // grouping mode, or nobody has opened it yet. Rate the plans on their own headcount.
  const pricedRows = allocated.rows.length > 0
    ? rowsByPlan(allocated.rows)
    : pricePlans(activePlans, blendedGroupAverages(activeGroups), activeRateCards).rows;

  const planRows = planRowsByVersion[activeVersionId] ?? initPlanRows(activePlans, pricedRows);
  const targetPremium = targetByVersion[activeVersionId] ?? null;
  const totalBase = planRows.reduce((s, r) => s + r.heads * r.avgSI * r.baseRatePct / 100, 0);
  const totalDiscounted = planRows.reduce((s, r) => s + (r.heads * r.avgSI * r.baseRatePct / 100) * (1 - r.discountPct / 100), 0);
  const overallDiscountPct = totalBase > 0 ? ((totalBase - totalDiscounted) / totalBase) * 100 : 0;
  const effectiveTarget = targetPremium ?? totalBase;
  const totalMaxDiscounted = planRows.reduce((s, r) => s + (r.heads * r.avgSI * r.baseRatePct / 100) * (1 - r.discountCap / 100), 0);
  const hasFeasIssue = targetPremium !== null && effectiveTarget < totalMaxDiscounted;
  const feasMsg = hasFeasIssue ? `Target ${inr(effectiveTarget)} is below the max achievable ${inr(totalMaxDiscounted)} given plan caps` : '';

  // ── Negotiation rounds derived values ──
  // The round dropdown only ever lists rounds that actually exist. A fresh version (nothing
  // sent yet) still needs one selectable "Round 1" entry — that one is virtual (never stored)
  // until the first send.
  const versionRounds = roundsByVersion[activeVersionId] ?? [];
  const roundOptions = versionRounds.length > 0 ? versionRounds.map(r => r.roundNo) : [1];
  const viewRoundNo = viewRoundByVersion[activeVersionId] ?? roundOptions[roundOptions.length - 1];
  const viewedRound = versionRounds.find(r => r.roundNo === viewRoundNo) ?? null;
  const isViewingDraft = !viewedRound || viewedRound.status === 'draft';

  function getRoundStatus(roundNo: number): ActuaryRoundStatus {
    return versionRounds.find(r => r.roundNo === roundNo)?.status ?? 'draft';
  }

  // ── Marked-for-review derived values (used by both the collapsed toggle badge and the panel) ──
  const markedByVersion = versions
    .map(v => ({ version: v, plans: (planRowsByVersion[v.id] ?? []).filter(r => r.markedForReview) }))
    .filter(v => v.plans.length > 0);
  const totalMarked = markedByVersion.reduce((s, v) => s + v.plans.length, 0);

  function setPlanRowsForVersion(rows: PlanPricingRow[] | ((prev: PlanPricingRow[]) => PlanPricingRow[])) {
    setPlanRowsByVersion(prev => {
      const current = prev[activeVersionId] ?? initPlanRows(activePlans, pricedRows);
      const next = typeof rows === 'function' ? rows(current) : rows;
      return { ...prev, [activeVersionId]: next };
    });
  }

  function updatePlanRow(index: number, patch: Partial<PlanPricingRow>) {
    setPlanRowsForVersion(prev => prev.map((r, i) => i === index ? { ...r, ...patch } : r));
  }

  function handleSetTarget(val: number) {
    setTargetByVersion(prev => ({ ...prev, [activeVersionId]: val }));
    // Spread the equivalent discount across all plans, mirroring handleOverallDiscountChange.
    const spread = totalBase > 0 ? ((totalBase - val) / totalBase) * 100 : 0;
    setPlanRowsForVersion(prev => prev.map(r => ({
      ...r,
      discountPct: round2(Math.min(Math.max(spread, 0), r.discountCap)),
    })));
  }

  function handleOverallDiscountChange(pct: number) {
    const newTarget = totalBase * (1 - pct / 100);
    setTargetByVersion(prev => ({ ...prev, [activeVersionId]: newTarget }));
    // Apply discount to all plans immediately
    setPlanRowsForVersion(prev => prev.map(r => ({
      ...r,
      discountPct: round2(Math.min(Math.max(pct, 0), r.discountCap)),
    })));
  }

  function handleAutoSpread() {
    const spread = totalBase > 0 ? ((totalBase - effectiveTarget) / totalBase) * 100 : 0;
    setPlanRowsForVersion(prev => prev.map(r => ({
      ...r,
      pinned: false,
      applied: false,
      discountPct: round2(Math.min(Math.max(spread, 0), r.discountCap)),
    })));
  }

  function handleResetPricing() {
    setPlanRowsByVersion(prev => ({ ...prev, [activeVersionId]: initPlanRows(activePlans, pricedRows) }));
    setTargetByVersion(prev => ({ ...prev, [activeVersionId]: null }));
  }

  function handleResetPlanRow(index: number) {
    const fresh = initPlanRows(activePlans, pricedRows)[index];
    if (fresh) setPlanRowsForVersion(prev => prev.map((r, i) => i === index ? fresh : r));
  }

  // ── Send panel ──

  function handleSend() {
    const timestamp = now();
    // Freeze marked plans (across all versions with marked plans)
    setPlanRowsByVersion(prev => {
      const updated = { ...prev };
      for (const v of versions) {
        const vRows = updated[v.id];
        if (vRows) {
          updated[v.id] = vRows.map(r => r.markedForReview ? { ...r, sentToActuary: true } : r);
        }
      }
      return updated;
    });

    // Snapshot marked plans into a negotiation round, per version — reusing the trailing
    // draft round's number if one exists (e.g. re-sending after a Modify), else the next number.
    setRoundsByVersion(prev => {
      const updated = { ...prev };
      for (const v of versions) {
        const vRows = planRowsByVersion[v.id] ?? [];
        const marked = vRows.filter(r => r.markedForReview);
        if (marked.length === 0) continue;
        const existing = updated[v.id] ?? [];
        const last = existing[existing.length - 1];
        const roundNo = last?.status === 'draft' ? last.roundNo : existing.length + 1;
        const base = last?.status === 'draft' ? existing.slice(0, -1) : existing;
        const plans: RoundPlanSnapshot[] = marked.map(r => {
          const rcCells = rateCardCells[r.planId] ?? generateRateCardCells(rfqId, v.id, r.heads);
          const cells: RoundRateCell[] = rcCells.map(c => ({
            group: c.group,
            heads: c.heads,
            baseRate: round2(c.floorRate * c.weight),
            newRate: round2(computeNewRate(c, r.discountPct, r.strategy)),
          }));
          return {
            planId: r.planId, name: r.name, rateCardRef: r.rateCardRef, heads: r.heads, avgSI: r.avgSI,
            baseRatePct: r.baseRatePct, discountPct: r.discountPct, discountCap: r.discountCap, strategy: r.strategy, cells,
          };
        });
        updated[v.id] = [...base, { roundNo, status: 'sent' as const, sentAt: timestamp, plans }];
      }
      return updated;
    });

    setViewRoundByVersion(prev => {
      const updated = { ...prev };
      for (const v of versions) {
        const vRows = planRowsByVersion[v.id] ?? [];
        const marked = vRows.filter(r => r.markedForReview);
        if (marked.length === 0) continue;
        const existing = roundsByVersion[v.id] ?? [];
        const last = existing[existing.length - 1];
        updated[v.id] = last?.status === 'draft' ? last.roundNo : existing.length + 1;
      }
      return updated;
    });

    setSent(true);
    setTimeout(() => { setSent(false); setSendNote(''); }, 2500);
  }

  // ── Actuary round-response actions ──

  function updateRound(versionId: string, roundNo: number, patch: Partial<NegRound>) {
    setRoundsByVersion(prev => ({
      ...prev,
      [versionId]: (prev[versionId] ?? []).map(r => r.roundNo === roundNo ? { ...r, ...patch } : r),
    }));
  }

  // Simulate the actuary's response to the currently-viewed (sent) round.
  function handleActuaryApprove(note: string) {
    updateRound(activeVersionId, viewRoundNo, { status: 'approved', actuaryNote: note || undefined, respondedAt: now() });
    setRoundPopupOpen(false);
  }

  function handleActuaryModify(updatedPlans: RoundPlanSnapshot[], note: string) {
    updateRound(activeVersionId, viewRoundNo, { status: 'modified', modifiedPlans: updatedPlans, actuaryNote: note || undefined, respondedAt: now() });
    setRoundPopupOpen(false);
  }

  function handleActuaryReject(note: string) {
    updateRound(activeVersionId, viewRoundNo, { status: 'rejected', actuaryNote: note || undefined, respondedAt: now() });
    setRoundPopupOpen(false);
  }

  // Sales-side reaction to the actuary's response.
  function handleRoundAccept(roundNo: number) {
    updateRound(activeVersionId, roundNo, { status: 'approved' });
  }

  // Sales wants to negotiate further — open a fresh, editable round.
  function handleRoundModify() {
    const nextNo = versionRounds.length + 1;
    setRoundsByVersion(prev => ({
      ...prev,
      [activeVersionId]: [...(prev[activeVersionId] ?? []), { roundNo: nextNo, status: 'draft' as const, plans: [] }],
    }));
    setPlanRowsForVersion(prev => prev.map(r => ({ ...r, sentToActuary: false, markedForReview: false })));
    setViewRoundByVersion(prev => ({ ...prev, [activeVersionId]: nextNo }));
  }

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">

      {/* ── Middle: negotiation workspace ── */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header — version tabs */}
        <div className="h-11 shrink-0 px-4 border-b border-border/40 flex items-center justify-between gap-2">
          <div className="flex items-center bg-muted rounded-xl p-0.5 w-fit">
            {versions.map((version) => {
              const isActive = version.id === activeVersionId;
              return (
                <button
                  key={version.id}
                  onClick={() => setActiveVersionId(version.id)}
                  className={cn(
                    'px-2.5 py-1 rounded-[10px] text-[12px] font-medium transition-all whitespace-nowrap',
                    isActive ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Version {version.versionNo}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Select
              value={String(viewRoundNo)}
              onValueChange={(val) => setViewRoundByVersion(prev => ({ ...prev, [activeVersionId]: Number(val) }))}
            >
              <SelectTrigger className="h-7 px-2.5 text-[11px] font-medium rounded-md border-border/60 w-auto gap-1.5">
                <SelectValue>
                  <span className="flex items-center gap-1.5">
                    Round {viewRoundNo}
                    <span className={cn(
                      'inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold border whitespace-nowrap',
                      ROUND_STATUS_META[getRoundStatus(viewRoundNo)].className,
                    )}>
                      {ROUND_STATUS_META[getRoundStatus(viewRoundNo)].label}
                    </span>
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {roundOptions.map((n) => (
                  <SelectItem key={n} value={String(n)} className="text-[11px]">
                    <span className="flex items-center gap-1.5">
                      Round {n}
                      <span className={cn(
                        'inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold border whitespace-nowrap',
                        ROUND_STATUS_META[getRoundStatus(n)].className,
                      )}>
                        {ROUND_STATUS_META[getRoundStatus(n)].label}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {viewedRound?.status === 'sent' && (
              <Button
                size="xs"
                variant="ghost"
                className="h-7 text-[11px] gap-1"
                onClick={() => setRoundPopupOpen(true)}
              >
                <Play className="size-3" /> Simulate response
              </Button>
            )}
            {activeVersion && (() => {
              const STATUS_SELECT_CLS: Partial<Record<VersionStatus, string>> = {
                [VersionStatus.DRAFT]:     'border-slate-300/60 bg-slate-100 text-slate-700',
                [VersionStatus.SUBMITTED]: 'border-blue-300/60 bg-blue-50 text-blue-700',
                [VersionStatus.SHARED]:    'border-emerald-400/60 bg-emerald-50/80 text-emerald-700',
                [VersionStatus.SENT_TO_CLIENT]: 'border-blue-300/60 bg-blue-50 text-blue-700',
                [VersionStatus.SELECTED]:  'border-amber-300/60 bg-amber-50 text-amber-700',
                [VersionStatus.FROZEN]:    'border-emerald-400/60 bg-emerald-50/80 text-emerald-700',
                [VersionStatus.ARCHIVED]:  'border-gray-300/60 bg-gray-50 text-gray-500',
              };
              const isFrozen = activeVersion.status === VersionStatus.FROZEN;
              return (
              <Select
                value={activeVersion.status}
                disabled={isFrozen}
                onValueChange={(val) => {
                  if (!bundle) return;
                  updateBundle({
                    quoteVersions: bundle.quoteVersions.map(v =>
                      v.id === activeVersionId ? { ...v, status: val as VersionStatus } : v
                    ),
                  });
                }}
              >
                <SelectTrigger
                  className={cn(
                    'h-7 px-2.5 text-[10px] font-bold uppercase tracking-wider rounded-md border focus:outline-none cursor-pointer w-auto gap-1',
                    STATUS_SELECT_CLS[activeVersion.status] ?? 'border-slate-300/60 bg-slate-100 text-slate-700',
                    isFrozen && 'cursor-not-allowed opacity-90',
                  )}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={VersionStatus.DRAFT}>DRAFT</SelectItem>
                  <SelectItem value={VersionStatus.SENT_TO_CLIENT}>SENT</SelectItem>
                  <SelectItem value={VersionStatus.SELECTED}>ACCEPTED</SelectItem>
                  <SelectItem value={VersionStatus.FROZEN}>FINALIZED</SelectItem>
                  <SelectItem value={VersionStatus.ARCHIVED}>ARCHIVED</SelectItem>
                </SelectContent>
              </Select>
              );
            })()}
            {!actuaryPanelOpen && (
              <button
                type="button"
                onClick={() => setActuaryPanelOpen(true)}
                className="relative size-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                title="Open Actuary panel"
              >
                <PanelRightOpen className="size-4" />
                {totalMarked > 0 && (
                  <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[1rem] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold">
                    {totalMarked}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {!isViewingDraft && viewedRound ? (
            <RoundSnapshotView
              round={viewedRound}
              onAccept={() => handleRoundAccept(viewedRound.roundNo)}
              onModify={handleRoundModify}
            />
          ) : (
          <>

          {/* ── Quote Total Card ── */}
          <div className="rounded-xl border border-border/40 bg-card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/40">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Quote total</h2>
              <div className="flex items-center gap-1.5">
                {planRows.length > 0 && planRows.every(r => r.markedForReview) ? (
                  <Button variant="outline" size="xs" className="text-muted-foreground whitespace-nowrap" onClick={() => { setPlanRowsForVersion(prev => prev.map(r => ({ ...r, markedForReview: false }))); setActuaryPanelOpen(true); }}>Unmark all</Button>
                ) : (
                  <Button variant="outline" size="xs" className="text-muted-foreground whitespace-nowrap" onClick={() => { setPlanRowsForVersion(prev => prev.map(r => ({ ...r, markedForReview: true }))); setActuaryPanelOpen(true); }}>Mark all for review</Button>
                )}
                <Button variant="outline" size="xs" onClick={handleResetPricing}>Reset all</Button>
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="flex items-center gap-6 flex-wrap">
                {/* Base premium stat */}
                <div className="flex flex-col gap-0.5 min-w-[120px]">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground/70 font-semibold">Base premium</p>
                  <p className="text-2xl font-semibold text-foreground tabular-nums">{inr(totalBase)}</p>
                  <p className="text-[10px] text-muted-foreground">before discount</p>
                </div>
                {/* Target premium input */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase tracking-wider text-muted-foreground/70 font-semibold">Target premium</label>
                  <div className="flex items-center h-8 rounded-md border border-input bg-background px-2 gap-1 w-40 focus-within:ring-1 focus-within:ring-ring transition-shadow">
                    <span className="text-xs text-muted-foreground shrink-0">₹</span>
                    <input
                      type="number"
                      className="flex-1 min-w-0 bg-transparent text-xs tabular-nums focus:outline-none"
                      value={targetPremium ?? Math.round(totalBase)}
                      onChange={(e) => handleSetTarget(parseFloat(e.target.value) || 0)}
                    />
                  </div>
                </div>
                {/* Overall discount input */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase tracking-wider text-muted-foreground/70 font-semibold">Overall discount</label>
                  <div className="flex items-center h-8 rounded-md border border-input bg-background px-2 gap-1 w-28 focus-within:ring-1 focus-within:ring-ring transition-shadow">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      className="flex-1 min-w-0 bg-transparent text-xs tabular-nums focus:outline-none"
                      value={Math.round(overallDiscountPct * 100) / 100}
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                        handleOverallDiscountChange(isNaN(val) ? 0 : val);
                      }}
                    />
                    <span className="text-xs text-muted-foreground shrink-0">%</span>
                  </div>
                </div>
                {/* Current premium stat */}
                <div className="flex items-center gap-4 ml-auto pl-4 border-l border-border/60">
                  <div className="flex flex-col gap-0.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground/70 font-semibold">Current premium</p>
                    <p className="text-2xl font-semibold text-foreground tabular-nums">{inr(totalDiscounted)}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {overallDiscountPct.toFixed(1)}% off{' '}
                      <span className="text-muted-foreground/50">·</span>{' '}
                      target {inr(effectiveTarget)}
                    </p>
                  </div>
                </div>
              </div>
              {/* Feasibility banner */}
              {(() => {
                const overCapPlans = planRows.filter(r => r.discountPct >= r.discountCap && r.discountPct > 0 && !r.markedForReview);
                const overCapCount = overCapPlans.length;
                if (!hasFeasIssue && overCapCount === 0) return null;
                return (
                  <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2 flex items-center gap-2">
                    <span className="text-rose-600 shrink-0">⚠</span>
                    <span className="text-xs text-rose-700">
                      {overCapCount > 0 && <><b>{overCapCount} plan{overCapCount !== 1 ? 's' : ''} exceed the card limit.</b> Mark them for the actuary — the target premium is pre-filled in the comment. </>}
                      {hasFeasIssue && !overCapCount && feasMsg}
                    </span>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* ── Plans Table Card ── */}
          <div className="rounded-xl border border-border/40 bg-card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/40">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Plans</h2>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground/60">total SI &amp; headcount move the base · discount moves the discounted</span>
                <Button variant="outline" size="xs" title="Unpin all plans and auto-spread to the target" onClick={handleAutoSpread}>Clear pins &amp; auto-spread</Button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11.5px]">
                <thead className="bg-muted/30 text-[10px] uppercase tracking-wider text-muted-foreground/70">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Plan</th>
                    <th className="text-right px-3 py-2 font-semibold">Lives</th>
                    <th className="text-right px-3 py-2 font-semibold">Total SI</th>
                    <th className="text-right px-3 py-2 font-semibold">Base prem</th>
                    <th className="text-right px-3 py-2 font-semibold">Discount</th>
                    <th className="text-right px-3 py-2 font-semibold">Discounted</th>
                    <th className="text-right px-3 py-2 font-semibold">Short</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {planRows.map((row, idx) => {
                    const basePrem = row.heads * row.avgSI * row.baseRatePct / 100;
                    const discountedPrem = basePrem * (1 - row.discountPct / 100);
                    const proRata = totalBase > 0 ? effectiveTarget * (basePrem / totalBase) : 0;
                    const short = targetPremium !== null ? discountedPrem - proRata : null;
                    const atCap = row.discountPct >= row.discountCap;
                    return (<React.Fragment key={row.planId}>
                      <tr className={cn('border-t border-border/60 hover:bg-muted/20 transition-colors cursor-pointer', expandedPlanIds.has(row.planId) && 'bg-background', row.sentToActuary && 'opacity-60')} onClick={() => setExpandedPlanIds(prev => { const next = new Set(prev); if (next.has(row.planId)) next.delete(row.planId); else next.add(row.planId); return next; })}>
                        <td className="px-3 py-2.5 min-w-[120px]">
                          <div className="font-semibold text-[12px] text-foreground leading-tight">{row.name}</div>
                          <div className="text-[10px] text-muted-foreground leading-tight mt-0.5">{row.rateCardRef}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[12px]">
                          {row.heads.toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="number"
                            step="1000"
                            min="0"
                            className="h-6 w-24 text-[11.5px] tabular-nums rounded border border-border bg-background px-1.5 focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50 disabled:cursor-not-allowed"
                            value={row.avgSI || ''}
                            disabled={row.sentToActuary}
                            onChange={(e) => updatePlanRow(idx, { avgSI: parseFloat(e.target.value) || 0 })}
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[12px] font-medium text-foreground">
                          {inr(basePrem)}
                        </td>
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-col gap-0.5">
                            <div className={cn(
                              'flex items-center h-6 rounded border bg-background px-1.5 gap-0.5 w-20 focus-within:ring-1 focus-within:ring-ring transition-shadow',
                              atCap ? 'border-amber-300' : 'border-border',
                            )}>
                              <input
                                type="number"
                                step="0.1"
                                min="0"
                                max={row.discountCap}
                                className="flex-1 min-w-0 bg-transparent text-[11.5px] tabular-nums focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                                value={row.discountPct}
                                disabled={row.sentToActuary}
                                onChange={(e) => {
                                  const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                                  updatePlanRow(idx, { discountPct: round2(Math.min(Math.max(isNaN(val) ? 0 : val, 0), row.discountCap)), pinned: true, applied: false });
                                }}
                              />
                            </div>
                            <span className="text-[9px] text-muted-foreground">cap {row.discountCap}%{row.pinned ? ' · ' : ''}{row.pinned && <span className="text-primary font-semibold">pinned</span>}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[12px] font-medium text-foreground">
                          {inr(discountedPrem)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[12px]">
                          {short === null ? (
                            <span className="text-muted-foreground/40">—</span>
                          ) : (
                            <span className={cn(
                              'font-medium',
                              Math.abs(short) < 100 ? 'text-muted-foreground' : short < 0 ? 'text-destructive' : 'text-emerald-600',
                            )}>
                              {targetPremium !== null ? `${((1 - discountedPrem / (basePrem || 1)) * 100).toFixed(1)}%` : '—'}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {row.sentToActuary ? (
                            <>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                                Sent to Actuary
                              </span>
                              <div className="text-[9px] text-muted-foreground mt-0.5 leading-tight">Awaiting response — frozen.</div>
                            </>
                          ) : row.markedForReview ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">
                              With actuary
                            </span>
                          ) : row.applied ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                              Applied ✓
                            </span>
                          ) : atCap && row.discountPct > 0 ? (
                            <>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                                Over cap
                              </span>
                              <div className="text-[9px] text-muted-foreground mt-0.5 leading-tight">Card allows {row.discountCap}% max — mark for actuary.</div>
                            </>
                          ) : row.discountPct === 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                              No discount
                            </span>
                          ) : (
                            <>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                                Not applied
                              </span>
                              <div className="text-[9px] text-muted-foreground mt-0.5 leading-tight">In bounds — click Apply.</div>
                            </>
                          )}
                        </td>
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <Button
                              size="xs"
                              disabled={row.sentToActuary || row.applied || row.discountPct === 0 || atCap}
                              onClick={() => updatePlanRow(idx, { applied: true })}
                            >
                              {row.applied ? 'Applied' : 'Apply'}
                            </Button>
                            <Button variant="outline" size="xs" className="text-muted-foreground" disabled={row.sentToActuary} onClick={() => { updatePlanRow(idx, { markedForReview: !row.markedForReview }); setActuaryPanelOpen(true); }}>
                              {row.sentToActuary ? 'Frozen' : row.markedForReview ? 'Unmark' : 'Mark for review'}
                            </Button>
                            <Button variant="ghost" size="xs" className="size-6 p-0 text-muted-foreground" disabled={row.sentToActuary} onClick={() => handleResetPlanRow(idx)} title="Reset">
                              <RotateCcw className="size-3" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                      {/* ── Expanded plan detail row — Rate Card ── */}
                      {expandedPlanIds.has(row.planId) && (() => {
                        const cells = rateCardCells[row.planId] ?? generateRateCardCells(rfqId, activeVersionId, row.heads);
                        if (!rateCardCells[row.planId]) {
                          // Lazy init
                          setTimeout(() => setRateCardCells(prev => ({ ...prev, [row.planId]: cells })), 0);
                        }
                        const rcBasePrem = cells.reduce((s, c) => s + c.floorRate * c.weight * c.heads * row.avgSI / 100, 0);
                        const rcNewPrem = cells.reduce((s, c) => s + computeNewRate(c, row.discountPct, row.strategy) * c.heads * row.avgSI / 100, 0);
                        return (
                        <tr key={`${row.planId}-detail`} className="bg-muted/50" onClick={(e) => e.stopPropagation()}>
                          <td colSpan={9} className="px-4 py-3">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                                Rate card {row.rateCardRef} — base rows (SA = {inr(row.avgSI)}/life)
                              </span>
                              <Button variant="outline" size="xs" onClick={() => {
                                setRateCardCells(prev => ({ ...prev, [row.planId]: generateRateCardCells(rfqId, activeVersionId, row.heads) }));
                              }}>Reset card</Button>
                            </div>
                            <div className="overflow-x-auto rounded-lg border border-border/60">
                              <table className="w-full text-[11px]">
                                <thead>
                                  <tr className="bg-muted/40">
                                    <th className="text-left px-2.5 py-1.5 font-semibold text-muted-foreground" colSpan={2}>Rate card (original)</th>
                                    <th className="text-center px-2.5 py-1.5 font-semibold text-emerald-700 border-l border-border/40" colSpan={3}>Updated — after {row.strategy}</th>
                                  </tr>
                                  <tr className="border-t border-border/40 bg-muted/20">
                                    <th className="text-left px-2.5 py-1.5 font-medium text-muted-foreground">Group</th>
                                    <th className="text-right px-2.5 py-1.5 font-medium text-muted-foreground">Lives</th>
                                    <th className="text-right px-2.5 py-1.5 font-medium text-muted-foreground border-l border-border/40">Base rate</th>
                                    <th className="text-right px-2.5 py-1.5 font-medium text-emerald-700 border-l border-border/40">New rate</th>
                                    <th className="text-right px-2.5 py-1.5 font-medium text-emerald-700">New premium</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {cells.map((cell, ci) => {
                                    const baseRate = cell.floorRate * cell.weight;
                                    const newRate = computeNewRate(cell, row.discountPct, row.strategy);
                                    const newPrem = newRate * cell.heads * row.avgSI / 100;
                                    const changed = Math.abs(newRate - baseRate) > 0.0001;
                                    return (
                                      <tr key={ci} className="border-t border-border/30 hover:bg-muted/10">
                                        <td className="px-2.5 py-1.5 font-medium text-foreground">{cell.group}</td>
                                        <td className="px-2.5 py-1.5 text-right tabular-nums">
                                          <input
                                            type="number"
                                            className="h-5 w-12 text-[11px] tabular-nums rounded border border-border bg-background px-1 focus:outline-none focus:ring-1 focus:ring-ring"
                                            value={cell.heads}
                                            onChange={(e) => {
                                              const newHeads = parseInt(e.target.value) || 0;
                                              setRateCardCells(prev => {
                                                const updated = [...(prev[row.planId] ?? cells)];
                                                updated[ci] = { ...updated[ci], heads: newHeads };
                                                return { ...prev, [row.planId]: updated };
                                              });
                                            }}
                                          />
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right tabular-nums text-foreground border-l border-border/40">{baseRate.toFixed(3)}</td>
                                        <td className={cn('px-2.5 py-1.5 text-right tabular-nums border-l border-border/40', changed ? 'text-emerald-700 font-medium' : 'text-foreground')}>{newRate.toFixed(3)}</td>
                                        <td className={cn('px-2.5 py-1.5 text-right tabular-nums', changed ? 'text-emerald-700 font-medium' : 'text-foreground')}>{inr(newPrem)}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                            {/* Summary row */}
                            <div className="flex items-center gap-6 mt-2 text-[11px]">
                              <span className="text-muted-foreground">Base premium: <span className="font-semibold text-foreground tabular-nums">{inr(rcBasePrem)}</span></span>
                              <span className="text-muted-foreground">Updated premium: <span className="font-semibold text-emerald-700 tabular-nums">{inr(rcNewPrem)}</span></span>
                              <span className="text-muted-foreground">Strategy: <span className="font-semibold text-foreground">{row.strategy}</span> · <span className={rcNewPrem <= basePrem ? 'text-emerald-600' : 'text-destructive'}>{rcNewPrem <= basePrem ? 'feasible' : 'exceeds base'}</span></span>
                            </div>
                          </td>
                        </tr>
                        );
                      })()}
                    </React.Fragment>);
                  })}
                  {planRows.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-3 py-8 text-center text-xs text-muted-foreground">
                        No plans configured for this version
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          </>
          )}
        </div>
      </div>

      {/* ── Right: Versions to Send ── */}
      {actuaryPanelOpen && (() => {
        return (
      <div className="shrink-0 w-[260px] border-l border-border/40 flex flex-col overflow-hidden">
        <div className="h-11 px-3 border-b border-border/40 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
                <SendHorizonal className="size-3.5 text-muted-foreground" />
                <p className="text-sm font-semibold text-foreground">Send to Actuary</p>
            </div>
            {totalMarked > 0 && (
                <span className="inline-flex items-center justify-center min-w-[1rem] h-4 px-1 rounded-full bg-primary/10 text-primary text-[10px] font-bold">
                  {totalMarked}
                </span>
            )}
          <button
            type="button"
            onClick={() => setActuaryPanelOpen(false)}
            className="size-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
            title="Collapse panel"
          >
            <PanelRightClose className="size-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
          {markedByVersion.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8">
              <p className="text-xs text-muted-foreground">
                Mark plans for review to add them here, then send all to Actuary at once.
              </p>
            </div>
          ) : (
            markedByVersion.map(({ version, plans: markedPlans }) => {
              const verBase = markedPlans.reduce((s, p) => s + p.heads * p.avgSI * p.baseRatePct / 100, 0);
              const verDiscounted = markedPlans.reduce((s, p) => s + (p.heads * p.avgSI * p.baseRatePct / 100) * (1 - p.discountPct / 100), 0);
              const verMaxDiscounted = markedPlans.reduce((s, p) => s + (p.heads * p.avgSI * p.baseRatePct / 100) * (1 - p.discountCap / 100), 0);
              const verDiscountPct = verBase > 0 ? ((verBase - verDiscounted) / verBase) * 100 : 0;
              const verCapPct = verBase > 0 ? ((verBase - verMaxDiscounted) / verBase) * 100 : 0;
              return (
              <div key={version.id} className="rounded-lg border border-border/60 bg-card overflow-hidden shrink-0">
                <div className="border-b border-border/30 bg-muted/20">
                  <div className="flex items-center justify-between px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded">V{version.versionNo}</span>
                      <span className="text-[11px] font-semibold text-foreground truncate">{version.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const vRows = planRowsByVersion[version.id] ?? [];
                        setPlanRowsByVersion(prev => ({
                          ...prev,
                          [version.id]: vRows.map(r => ({ ...r, markedForReview: false })),
                        }));
                      }}
                      className="size-5 rounded flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                  <div className="px-3 pb-2.5 flex items-end justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wide text-muted-foreground/70 font-semibold">Total premium</span>
                      <span className="text-foreground font-semibold tabular-nums text-[15px] leading-tight">{inr(verDiscounted)}</span>
                    </div>
                    <div className="flex flex-col items-end gap-0.5 text-[10px] shrink-0">
                      <span className="text-muted-foreground">Discount <span className="text-foreground font-semibold tabular-nums">{verDiscountPct.toFixed(1)}%</span></span>
                      <span className="text-muted-foreground">Cap <span className="text-foreground font-semibold tabular-nums">{verCapPct.toFixed(1)}%</span></span>
                    </div>
                  </div>
                </div>
                <div className="divide-y divide-border/30">
                  {markedPlans.map(p => {
                    const pBase = p.heads * p.avgSI * p.baseRatePct / 100;
                    const pDisc = pBase * (1 - p.discountPct / 100);
                    return (
                      <div key={p.planId} className="px-3 py-2 flex flex-col gap-1">
                        <p className="text-[11px] font-semibold text-foreground truncate">{p.name}</p>
                        <div className="grid grid-cols-2 gap-x-2 text-[10px]">
                          <span className="text-muted-foreground">Premium</span>
                          <span className="text-foreground tabular-nums text-right">{inr(pDisc)}</span>
                          <span className="text-muted-foreground">Discount</span>
                          <span className="text-foreground tabular-nums text-right">{p.discountPct.toFixed(1)}%</span>
                          <span className="text-muted-foreground">Cap</span>
                          <span className="text-foreground tabular-nums text-right">{p.discountCap}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              );
            })
          )}
        </div>

        {totalMarked > 0 && (
          <div className="border-t border-border/40 p-3 flex flex-col gap-2.5">
            <Textarea
              value={sendNote}
              onChange={(e) => setSendNote(e.target.value)}
              placeholder="Covering note for Actuary (optional)..."
              className="min-h-[60px] resize-none text-xs"
            />
            <Button className="w-full h-8 text-xs gap-1.5" onClick={handleSend}>
              <Send className="size-3" />
              Send {totalMarked} plan{totalMarked !== 1 ? 's' : ''} to Actuary
            </Button>
            {sent && (
              <span className="inline-flex items-center justify-center gap-1.5 text-[11px] text-emerald-700">
                <CheckCircle2 className="size-3.5" /> Sent successfully
              </span>
            )}
          </div>
        )}
      </div>
        );
      })()}

      {/* ── Actuary Round Response Popup ── */}
      {roundPopupOpen && viewedRound && (
        <RoundResponsePopup
          round={viewedRound}
          onApprove={handleActuaryApprove}
          onModify={handleActuaryModify}
          onReject={handleActuaryReject}
          onClose={() => setRoundPopupOpen(false)}
        />
      )}
    </div>
  );
}

// ─── Round Snapshot (read-only historical view) ───────────────────────────────

function RoundSnapshotView({
  round,
  onAccept,
  onModify,
}: {
  round: NegRound;
  onAccept: () => void;
  onModify: () => void;
}) {
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const meta = ROUND_STATUS_META[round.status];
  const hasModified = !!round.modifiedPlans;

  const totalBaseSent = round.plans.reduce((s, p) => s + p.heads * p.avgSI * p.baseRatePct / 100, 0);
  const totalSent = round.plans.reduce((s, p) => s + (p.heads * p.avgSI * p.baseRatePct / 100) * (1 - p.discountPct / 100), 0);
  const sentDiscPct = totalBaseSent > 0 ? ((totalBaseSent - totalSent) / totalBaseSent) * 100 : 0;

  let totalNew = 0;
  let newDiscPct = 0;
  if (hasModified && round.modifiedPlans) {
    totalNew = round.modifiedPlans.reduce((s, mp) => {
      const original = round.plans.find(op => op.planId === mp.planId);
      if (!original) return s;
      const base = original.heads * original.avgSI * original.baseRatePct / 100;
      return s + base * cellRatio(mp.cells);
    }, 0);
    newDiscPct = totalBaseSent > 0 ? ((totalBaseSent - totalNew) / totalBaseSent) * 100 : 0;
  }

  return (
    <div className="rounded-xl border border-border/40 bg-card overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/40">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Round {round.roundNo}</h2>
          <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap', meta.className)}>{meta.label}</span>
        </div>
        {(round.status === 'modified' || round.status === 'rejected') && (
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="xs" className="h-7 text-[11px]" onClick={onModify}>Modify</Button>
            {round.status === 'modified' && (
              <Button size="xs" className="h-7 text-[11px]" onClick={onAccept}>Accept</Button>
            )}
          </div>
        )}
      </div>
      <div className="px-4 py-3 flex flex-col gap-3">
        <div className="flex items-center gap-6 flex-wrap text-[11px]">
          {round.sentAt && (
            <span className="text-muted-foreground">Sent <span className="text-foreground font-medium">{new Date(round.sentAt).toLocaleString()}</span></span>
          )}
          {round.respondedAt && (
            <span className="text-muted-foreground">Responded <span className="text-foreground font-medium">{new Date(round.respondedAt).toLocaleString()}</span></span>
          )}
          <span className="text-muted-foreground">Total premium <span className="text-foreground font-semibold tabular-nums">{inr(totalSent)}</span></span>
          <span className="text-muted-foreground">Discount <span className="text-foreground font-semibold tabular-nums">{sentDiscPct.toFixed(1)}%</span></span>
          {hasModified && (
            <>
              <span className="text-muted-foreground">New total premium <span className="text-emerald-700 font-semibold tabular-nums">{inr(totalNew)}</span></span>
              <span className="text-muted-foreground">New total discount <span className="text-emerald-700 font-semibold tabular-nums">{newDiscPct.toFixed(1)}%</span></span>
            </>
          )}
        </div>
        {round.actuaryNote && (
          <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-[11px] text-foreground">
            <span className="text-muted-foreground">Actuary note: </span>{round.actuaryNote}
          </div>
        )}
        <div className="overflow-x-auto rounded-lg border border-border/60">
          <table className="w-full text-[11.5px]">
            <thead className="bg-muted/30 text-[10px] uppercase tracking-wider text-muted-foreground/70">
              <tr>
                <th className="text-left px-3 py-2 font-semibold">Plan</th>
                <th className="text-right px-3 py-2 font-semibold">Lives</th>
                <th className="text-right px-3 py-2 font-semibold">Sent premium</th>
                <th className="text-right px-3 py-2 font-semibold">Sent discount</th>
                <th className="text-right px-3 py-2 font-semibold">New premium</th>
                <th className="text-right px-3 py-2 font-semibold">New discount</th>
              </tr>
            </thead>
            <tbody>
              {round.plans.map((p) => {
                const pBase = p.heads * p.avgSI * p.baseRatePct / 100;
                const pSent = pBase * (1 - p.discountPct / 100);
                const pSentDiscPct = pBase > 0 ? ((pBase - pSent) / pBase) * 100 : 0;
                const modifiedPlan = round.modifiedPlans?.find(mp => mp.planId === p.planId);
                const cellsSource = modifiedPlan ?? p;
                let pNew: number | null = null;
                let pNewDiscPct = 0;
                if (modifiedPlan) {
                  pNew = pBase * cellRatio(modifiedPlan.cells);
                  pNewDiscPct = pBase > 0 ? ((pBase - pNew) / pBase) * 100 : 0;
                }
                const isExpanded = expanded.has(p.planId);
                return (
                  <React.Fragment key={p.planId}>
                    <tr
                      className="border-t border-border/60 hover:bg-muted/20 transition-colors cursor-pointer"
                      onClick={() => setExpanded(prev => { const next = new Set(prev); if (next.has(p.planId)) next.delete(p.planId); else next.add(p.planId); return next; })}
                    >
                      <td className="px-3 py-2.5 min-w-[120px]">
                        <div className="font-semibold text-[12px] text-foreground leading-tight">{p.name}</div>
                        <div className="text-[10px] text-muted-foreground leading-tight mt-0.5">{p.rateCardRef}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[12px]">{p.heads.toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[12px] font-medium text-foreground">{inr(pSent)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[12px]">{pSentDiscPct.toFixed(1)}%</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[12px] font-medium text-emerald-700">{pNew !== null ? inr(pNew) : '—'}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[12px] text-emerald-700">{pNew !== null ? `${pNewDiscPct.toFixed(1)}%` : '—'}</td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-muted/50">
                        <td colSpan={6} className="px-4 py-3">
                          <div className="overflow-x-auto rounded-lg border border-border/60">
                            <table className="w-full text-[11px]">
                              <thead>
                                <tr className="bg-muted/40">
                                  <th className="text-left px-2.5 py-1.5 font-medium text-muted-foreground">Group</th>
                                  <th className="text-right px-2.5 py-1.5 font-medium text-muted-foreground">Lives</th>
                                  <th className="text-right px-2.5 py-1.5 font-medium text-muted-foreground">Base rate</th>
                                  <th className="text-right px-2.5 py-1.5 font-medium text-emerald-700">New rate</th>
                                  <th className="text-right px-2.5 py-1.5 font-medium text-emerald-700">New premium</th>
                                </tr>
                              </thead>
                              <tbody>
                                {cellsSource.cells.map((cell, ci) => {
                                  const changed = Math.abs(cell.newRate - cell.baseRate) > 0.0001;
                                  const newPrem = cell.newRate * cell.heads * p.avgSI / 100;
                                  return (
                                    <tr key={ci} className="border-t border-border/30">
                                      <td className="px-2.5 py-1.5 font-medium text-foreground">{cell.group}</td>
                                      <td className="px-2.5 py-1.5 text-right tabular-nums text-foreground">{cell.heads}</td>
                                      <td className="px-2.5 py-1.5 text-right tabular-nums text-foreground">{cell.baseRate.toFixed(3)}</td>
                                      <td className={cn('px-2.5 py-1.5 text-right tabular-nums', changed ? 'text-emerald-700 font-medium' : 'text-foreground')}>{cell.newRate.toFixed(3)}</td>
                                      <td className={cn('px-2.5 py-1.5 text-right tabular-nums', changed ? 'text-emerald-700 font-medium' : 'text-foreground')}>{inr(newPrem)}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {round.plans.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-xs text-muted-foreground">No plans in this round</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── Actuary Round Response Popup ─────────────────────────────────────────────

function RoundResponsePopup({
  round,
  onApprove,
  onModify,
  onReject,
  onClose,
}: {
  round: NegRound;
  onApprove: (note: string) => void;
  onModify: (updatedPlans: RoundPlanSnapshot[], note: string) => void;
  onReject: (note: string) => void;
  onClose: () => void;
}) {
  const [action, setAction] = React.useState<'approve' | 'modify' | 'reject'>('approve');
  const [note, setNote] = React.useState('');
  const [editedPlans, setEditedPlans] = React.useState<RoundPlanSnapshot[]>(
    round.plans.map(p => ({ ...p, cells: p.cells.map(c => ({ ...c })) }))
  );

  function handleSubmit() {
    if (action === 'approve') onApprove(note);
    else if (action === 'reject') onReject(note);
    else onModify(editedPlans, note);
  }

  const actionDescriptions: Record<string, string> = {
    approve: 'Accepts the rate card as sent — Sales can proceed.',
    modify: 'Actuary tweaks new rates per cell before countering.',
    reject: 'Actuary declines this round — Sales must revise and resend.',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-[560px] rounded-xl border border-border bg-background shadow-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/40">
          <p className="text-[11px] uppercase font-bold text-muted-foreground tracking-wide">Acting as Actuary — Round {round.roundNo}</p>
          <button onClick={onClose} className="size-6 rounded flex items-center justify-center hover:bg-muted text-muted-foreground">
            <X className="size-3.5" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-3 gap-1.5">
            {([
              { key: 'approve' as const, label: 'Approve as-is' },
              { key: 'modify' as const, label: 'Approve w/ changes' },
              { key: 'reject' as const, label: 'Reject' },
            ]).map((a) => (
              <button
                key={a.key}
                onClick={() => setAction(a.key)}
                className={cn(
                  'h-8 rounded border text-[11px] font-semibold uppercase tracking-wide transition-colors',
                  action === a.key
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted/50',
                )}
              >
                {a.label}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-muted-foreground">{actionDescriptions[action]}</p>

          {action === 'modify' && (
            <div className="flex flex-col gap-3">
              {editedPlans.map((plan, pi) => (
                <div key={plan.planId} className="rounded-lg border border-border p-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold text-foreground">{plan.name}</p>
                  <div className="overflow-x-auto rounded-md border border-border/60">
                    <table className="w-full text-[10.5px]">
                      <thead className="bg-muted/30 text-muted-foreground">
                        <tr>
                          <th className="text-left px-2 py-1 font-medium">Group</th>
                          <th className="text-right px-2 py-1 font-medium">Lives</th>
                          <th className="text-right px-2 py-1 font-medium">Base rate</th>
                          <th className="text-right px-2 py-1 font-medium">New rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plan.cells.map((cell, ci) => (
                          <tr key={ci} className="border-t border-border/30">
                            <td className="px-2 py-1 text-foreground">{cell.group}</td>
                            <td className="px-2 py-1 text-right tabular-nums text-foreground">{cell.heads}</td>
                            <td className="px-2 py-1 text-right tabular-nums text-foreground">{cell.baseRate.toFixed(3)}</td>
                            <td className="px-2 py-1 text-right">
                              <input
                                type="number"
                                step="0.001"
                                value={cell.newRate}
                                onChange={(e) => {
                                  const v = parseFloat(e.target.value);
                                  setEditedPlans(prev => {
                                    const next = [...prev];
                                    const cells = [...next[pi].cells];
                                    cells[ci] = { ...cells[ci], newRate: isNaN(v) ? 0 : v };
                                    next[pi] = { ...next[pi], cells };
                                    return next;
                                  });
                                }}
                                className="h-6 w-20 text-[10.5px] rounded border border-border bg-background px-1.5 text-right tabular-nums focus:outline-none focus:ring-1 focus:ring-ring"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note from Actuary (optional)"
            className="min-h-[60px] resize-none text-xs"
            rows={3}
          />

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button size="sm" className="gap-1.5" onClick={handleSubmit}>
              <Send className="size-3" /> Submit Actuary response
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
