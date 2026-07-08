'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Upload, CheckCircle2, AlertTriangle, Loader2,
  User, X, ChevronRight, Eye, EyeOff,
  TriangleAlert, Search, Minus,
  UploadCloud, Download, Plus, AlertCircle,
  Save, ShieldOff, LayoutGrid, List,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { useRole } from '@/hooks/useRole';
import { useDataFixStore } from '@/stores/dataFixStore';
import type { DataFixOutcome } from '@/stores/dataFixStore';
import { usePricingBypassStore } from '@/stores/pricingBypassStore';
import { PricingBypassPanel } from '@/components/census/PricingBypassPanel';
import type { CensusPricingData } from '@/components/census/PricingBypassPanel';

// ─── Types ────────────────────────────────────────────────────────────────────

type MemberRoute =
  | 'RESOLVED' | 'RESOLVED_AT_BASE' | 'REPAIR'
  | 'IN_ASSESSMENT' | 'REJECTED' | 'FAILED' | 'PENDING';

interface RouteSummary {
  resolved: number;
  resolvedAtBase: number;
  repair: number;
  inAssessment: number;
  rejected: number;
  failed: number;
  pending: number;
}

type UwTrigger = 'ABOVE_LIMIT' | 'MEDICAL_AGE' | 'SUM_INSURED' | 'OCCUPATION' | 'DECLARED_CONDITION' | 'ELIGIBILITY_BREACH';
type AuthorityBand = 'L1' | 'L2' | 'MANAGER' | 'REINSURANCE_REFERRAL';

export interface CensusMember {
  memberRef: string;
  name: string;
  age: number;
  gender: 'M' | 'F' | 'OTHER';
  planCode: string;
  planLabel: string;
  classification: 'STP' | 'NSTP';
  premium?: number;
  route: MemberRoute;
  openItemsCount: number;
  // UW assessment fields (IN_ASSESSMENT members only)
  triggers?: UwTrigger[];
  authorityBand?: AuthorityBand;
  coverUnderReview?: number;
  caseOpenedAt?: string;
  blockingDependency?: 'MEDICAL_EVIDENCE' | 'ADDITIONAL_INFO' | null;
  // DATA_FIX repair grid fields (present when route === 'REPAIR' and open items exist)
  df_requirementId?: string;
  df_fieldName?: string;
  df_reason?: 'MISSING' | 'MALFORMED' | 'OUT_OF_RANGE';
  df_blocks?: 'PRICING' | 'CLASSIFICATION' | 'BOTH';
  df_currentValue?: string;
  df_repairRoundsUsed?: number;
  df_repairRoundsMax?: number;
}

export interface CensusBatch {
  batchRef: string;
  uploadedAt: string;
  lastProcessedAt: string;
  rowsLoaded: number;
  rowsRejected: number;
  rowsPending: number;
  processingRatePerMin?: number;
  isStalled: boolean;
  routeSummary: RouteSummary;
}

export interface CensusTabData {
  batch: CensusBatch;
  members: CensusMember[];
  pricing?: CensusPricingData;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function relTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m  = Math.floor(ms / 60_000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}d ago` : `${Math.floor(d / 30)}mo ago`;
}

function fmtINR(n: number): string {
  if (n >= 100_000) return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

// ─── Route chip config ────────────────────────────────────────────────────────

type ChipCfg = { label: string; cls: string };

const ROUTE_CFG: Record<MemberRoute, ChipCfg> = {
  RESOLVED:         { label: 'Resolved',      cls: 'bg-green-50 text-green-700 border-green-200'         },
  RESOLVED_AT_BASE: { label: 'At Base',        cls: 'bg-teal-50 text-teal-700 border-teal-200'           },
  REPAIR:           { label: 'Repair',         cls: 'bg-amber-50 text-amber-700 border-amber-200'        },
  IN_ASSESSMENT:    { label: 'In Assessment',  cls: 'bg-blue-50 text-blue-700 border-blue-200'           },
  REJECTED:         { label: 'Rejected',       cls: 'bg-red-50 text-red-700 border-red-200'              },
  FAILED:           { label: 'Failed',         cls: 'bg-rose-100 text-rose-800 border-rose-300'          },
  PENDING:          { label: 'Pending',        cls: 'bg-muted text-muted-foreground border-border/60'    },
};

// Exception = any member that is not a clean straight-through resolved member
function isException(m: CensusMember): boolean {
  return m.route !== 'RESOLVED' || m.classification !== 'STP' || m.openItemsCount > 0;
}

// ─── UW-view config ─────────────────────────────────────────────────────────

const TRIGGER_CFG: Record<UwTrigger, { label: string; cls: string }> = {
  ABOVE_LIMIT:        { label: 'Above Limit',       cls: 'bg-red-50 text-red-700 border-red-200'           },
  MEDICAL_AGE:        { label: 'Medical Age',        cls: 'bg-amber-50 text-amber-700 border-amber-200'    },
  SUM_INSURED:        { label: 'Sum Insured',        cls: 'bg-orange-50 text-orange-700 border-orange-200' },
  OCCUPATION:         { label: 'Occupation',         cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  DECLARED_CONDITION: { label: 'Declared Condition', cls: 'bg-rose-50 text-rose-700 border-rose-200'       },
  ELIGIBILITY_BREACH: { label: 'Eligibility Breach', cls: 'bg-zinc-100 text-zinc-700 border-zinc-300'      },
};

const AUTH_BAND_CFG: Record<AuthorityBand, { label: string; cls: string }> = {
  L1:                   { label: 'L1',          cls: 'bg-green-50 text-green-700 border-green-200'    },
  L2:                   { label: 'L2',          cls: 'bg-blue-50 text-blue-700 border-blue-200'       },
  MANAGER:              { label: 'Manager',      cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  REINSURANCE_REFERRAL: { label: 'RI Referral',  cls: 'bg-amber-50 text-amber-700 border-amber-200'   },
};

function uwElapsed(iso: string): { text: string; isOverdue: boolean } {
  const ms    = Date.now() - new Date(iso).getTime();
  const days  = Math.floor(ms / 86_400_000);
  const hours = Math.floor(ms / 3_600_000);
  return { text: days > 0 ? `${days}d` : `${hours}h`, isOverdue: days >= 7 };
}

// Sort urgency: unresolved exceptions first, then by route severity
const ROUTE_URGENCY: Record<MemberRoute, number> = {
  REJECTED: 0, FAILED: 1, IN_ASSESSMENT: 2, REPAIR: 3,
  RESOLVED_AT_BASE: 4, PENDING: 5, RESOLVED: 6,
};

// ─── BatchTrackerPanel ────────────────────────────────────────────────────────

/**
 * Three visually distinct states:
 *   Complete   → green ✓ (rowsPending === 0)
 *   Stalled    → amber ⚠ with "no progress since Xh ago" (rowsPending > 0 && isStalled)
 *   Processing → blue spinner (rowsPending > 0 && !isStalled)
 */
function BatchStateIndicator({ batch }: { batch: CensusBatch }) {
  if (batch.rowsPending === 0) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-green-700 font-medium">
        <CheckCircle2 className="size-3.5 shrink-0" /> Complete
      </span>
    );
  }
  if (batch.isStalled) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-amber-700 font-semibold">
        <AlertTriangle className="size-3.5 shrink-0" />
        Stalled — no progress since {relTime(batch.lastProcessedAt)}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-xs text-blue-600 font-medium">
      <Loader2 className="size-3.5 shrink-0 animate-spin" />
      Processing{batch.processingRatePerMin ? ` · ${batch.processingRatePerMin} rows/min` : '…'}
    </span>
  );
}

function BatchTrackerPanel({ batch }: { batch: CensusBatch }) {
  const totalIngested = batch.rowsLoaded + batch.rowsRejected;
  const processed     = batch.rowsLoaded - batch.rowsPending;
  const pct           = totalIngested > 0 ? (processed / batch.rowsLoaded) * 100 : 100;

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      {/* Header row */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-muted/20">
        <div className="flex items-center gap-2">
          <Upload className="size-3.5 text-muted-foreground shrink-0" />
          <span className="text-sm font-semibold text-foreground font-mono tracking-tight">
            {batch.batchRef}
          </span>
        </div>
        <span className="text-[11px] text-muted-foreground">Uploaded {relTime(batch.uploadedAt)}</span>
      </div>

      <div className="px-4 py-4 space-y-3">
        {/* Stats row */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="flex items-center gap-1 text-foreground font-medium tabular-nums">
            {batch.rowsLoaded.toLocaleString()}
            <span className="text-muted-foreground font-normal text-xs">loaded</span>
          </span>
          {batch.rowsRejected > 0 && (
            <>
              <span className="text-muted-foreground/40">·</span>
              <span className="flex items-center gap-1 text-red-600 font-medium tabular-nums">
                {batch.rowsRejected.toLocaleString()}
                <span className="text-muted-foreground font-normal text-xs">rejected at intake</span>
              </span>
            </>
          )}
          <span className="text-muted-foreground/40">·</span>
          <span className={cn(
            'flex items-center gap-1 font-medium tabular-nums',
            batch.rowsPending > 0 ? 'text-amber-600' : 'text-muted-foreground',
          )}>
            {batch.rowsPending.toLocaleString()}
            <span className="font-normal text-xs text-muted-foreground">pending</span>
          </span>
        </div>

        {/* Progress bar */}
        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all',
                batch.isStalled && batch.rowsPending > 0 ? 'bg-amber-400' : 'bg-emerald-500',
              )}
              style={{ width: `${Math.min(pct, 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {processed.toLocaleString()} of {batch.rowsLoaded.toLocaleString()} processed
            </span>
            <BatchStateIndicator batch={batch} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Lane-completeness strip ──────────────────────────────────────────────────

const LANE_ITEMS: Array<{ key: keyof RouteSummary; label: string; cls: string }> = [
  { key: 'resolved',       label: 'Resolved',    cls: 'text-green-700 bg-green-50 border-green-200'     },
  { key: 'resolvedAtBase', label: 'At Base',     cls: 'text-teal-700 bg-teal-50 border-teal-200'        },
  { key: 'repair',         label: 'Repair',      cls: 'text-amber-700 bg-amber-50 border-amber-200'     },
  { key: 'inAssessment',   label: 'Assessment',  cls: 'text-blue-700 bg-blue-50 border-blue-200'        },
  { key: 'rejected',       label: 'Rejected',    cls: 'text-red-700 bg-red-50 border-red-200'           },
  { key: 'failed',         label: 'Failed',      cls: 'text-rose-800 bg-rose-100 border-rose-300'       },
  { key: 'pending',        label: 'Pending',     cls: 'text-muted-foreground bg-muted/50 border-border' },
];

function LaneCompletenessStrip({ batch }: { batch: CensusBatch }) {
  const rs  = batch.routeSummary;
  const sum = rs.resolved + rs.resolvedAtBase + rs.repair + rs.inAssessment + rs.rejected + rs.failed + rs.pending;
  const ok  = sum === batch.rowsLoaded;

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-xl border border-border/40 bg-muted/10">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground shrink-0 mr-1">
        Lanes
      </span>
      {LANE_ITEMS.map(({ key, label, cls }) => {
        const val = rs[key];
        if (val === 0) return null;
        return (
          <span
            key={key}
            className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium', cls)}
          >
            <span className="tabular-nums font-bold">{val.toLocaleString()}</span>
            {label}
          </span>
        );
      })}
      <span className="ml-auto flex items-center gap-1.5 text-[11px]">
        <span className="text-muted-foreground tabular-nums">
          Total: <span className="font-semibold text-foreground">{sum.toLocaleString()}</span>
        </span>
        {ok ? (
          <CheckCircle2 className="size-3.5 text-green-600 shrink-0" />
        ) : (
          <span className="flex items-center gap-1 text-amber-700 font-medium">
            <TriangleAlert className="size-3.5 shrink-0" />
            Sum mismatch — expected {batch.rowsLoaded}
          </span>
        )}
      </span>
    </div>
  );
}

// ─── Table atoms ──────────────────────────────────────────────────────────────

function RouteChip({ route }: { route: MemberRoute }) {
  const { label, cls } = ROUTE_CFG[route];
  return (
    <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap', cls)}>
      {label}
    </span>
  );
}

function ClassificationChip({ cls: c }: { cls: 'STP' | 'NSTP' }) {
  return (
    <span className={cn(
      'inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold tracking-wide',
      c === 'STP'
        ? 'bg-green-50 text-green-700 border-green-200'
        : 'bg-amber-50 text-amber-700 border-amber-200',
    )}>
      {c}
    </span>
  );
}

function OpenItemsBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-semibold border border-red-200">
      {count} open
    </span>
  );
}

// ─── Member drawer ────────────────────────────────────────────────────────────

function MemberDrawer({ member, onClose }: { member: CensusMember | null; onClose: () => void }) {
  if (!member) return null;

  const chip = ROUTE_CFG[member.route];

  return (
    <>
      <div className="fixed inset-0 bg-black/20 z-40" aria-hidden onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-96 max-w-[90vw] bg-background border-l border-border shadow-xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <span className="text-sm font-semibold text-foreground">{member.name}</span>
            <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{member.memberRef}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="size-4 text-muted-foreground" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Age / Gender</p>
              <p className="text-sm text-foreground">{member.age}y · {member.gender}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Plan</p>
              <p className="text-sm text-foreground">{member.planCode}</p>
              <p className="text-[10px] text-muted-foreground">{member.planLabel}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Classification</p>
              <ClassificationChip cls={member.classification} />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Route / Status</p>
              <span className={cn('inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium', chip.cls)}>
                {chip.label}
              </span>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Premium</p>
              <p className="text-sm text-foreground">
                {member.premium != null ? fmtINR(member.premium) : <span className="text-muted-foreground">Not priced</span>}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Open Items</p>
              {member.openItemsCount > 0
                ? <OpenItemsBadge count={member.openItemsCount} />
                : <p className="text-sm text-muted-foreground">None</p>
              }
            </div>
          </div>

          {/* Workbench placeholder */}
          <div className="mt-6 px-4 py-5 rounded-xl border border-dashed border-border/60 bg-muted/10 flex flex-col items-center gap-2 text-center">
            <User className="size-5 text-muted-foreground/40" />
            <p className="text-xs font-medium text-muted-foreground">Member Detail</p>
            <p className="text-[10px] text-muted-foreground/70">Separate build.</p>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Member table ─────────────────────────────────────────────────────────────

function MemberTable({
  members,
  totalRosterSize,
  proposalId,
}: {
  members: CensusMember[];
  totalRosterSize: number;
  proposalId?: string;
}) {
  const router = useRouter();

  function handleRowClick(m: CensusMember) {
    if (proposalId) {
      router.push(`/policy/proposals/${proposalId}/members/${m.memberRef}`);
    }
  }
  if (members.length === 0) return null;

  const isPrototypeTruncated = members.length < totalRosterSize;

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-xs">
          <thead>
            <tr className="bg-muted/40 border-b border-border/30">
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-24">Ref</th>
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground">Name / Identity</th>
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-28">Plan</th>
              <th className="px-3 py-2.5 text-center font-semibold text-muted-foreground w-16">Class</th>
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-32">Route</th>
              <th className="px-3 py-2.5 text-right font-semibold text-muted-foreground w-20">Premium</th>
              <th className="px-3 py-2.5 text-center font-semibold text-muted-foreground w-20">Open</th>
              <th className="w-6" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/15">
            {members.map((m) => (
              <tr
                key={m.memberRef}
                className="hover:bg-muted/20 cursor-pointer transition-colors group"
                onClick={() => handleRowClick(m)}
              >
                <td className="px-3 py-2 font-mono text-muted-foreground text-[10px]">{m.memberRef}</td>
                <td className="px-3 py-2">
                  <p className="font-medium text-foreground">{m.name}</p>
                  <p className="text-[10px] text-muted-foreground">{m.gender} · {m.age}y</p>
                </td>
                <td className="px-3 py-2">
                  <p className="font-medium text-foreground">{m.planCode}</p>
                </td>
                <td className="px-3 py-2 text-center">
                  <ClassificationChip cls={m.classification} />
                </td>
                <td className="px-3 py-2">
                  <RouteChip route={m.route} />
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-foreground font-medium">
                  {m.premium != null
                    ? fmtINR(m.premium)
                    : <Minus className="size-3 text-muted-foreground/50 ml-auto" />
                  }
                </td>
                <td className="px-3 py-2 text-center">
                  <OpenItemsBadge count={m.openItemsCount} />
                </td>
                <td className="px-2 py-2">
                  <ChevronRight className="size-3.5 text-muted-foreground/30 group-hover:text-muted-foreground transition-colors" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isPrototypeTruncated && (
        <div className="px-4 py-2 border-t border-border/20 bg-muted/10 text-[10px] text-muted-foreground text-center">
          Showing {members.length.toLocaleString()} sample members · Full roster: {totalRosterSize.toLocaleString()} (prototype limit)
        </div>
      )}
    </div>
  );
}

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_TOTAL = 1_240;

function _buildMockMembers(): CensusMember[] {
  const plans = [
    { code: 'GRP-TERM-A', label: 'Group Term Life – Plan A' },
    { code: 'GRP-MED-B',  label: 'Group Medical – Plan B' },
    { code: 'GRP-GCI-C',  label: 'Group CI – Plan C' },
  ];
  const firstNames = ['Aarav','Diya','Ishaan','Kavya','Arjun','Priya','Rohan','Sneha','Vikram','Ananya'];
  const lastNames  = ['Sharma','Patel','Mehta','Kumar','Singh','Joshi','Verma','Nair','Reddy','Iyer'];
  const genders    = ['M','F','M','F','M'] as const;

  const distribution: { route: MemberRoute; cls: 'STP'|'NSTP'; count: number; items?: number }[] = [
    { route: 'RESOLVED',         cls: 'STP',  count: 25, items: 0 },
    { route: 'RESOLVED_AT_BASE', cls: 'NSTP', count:  5, items: 1 },
    { route: 'IN_ASSESSMENT',    cls: 'NSTP', count:  8, items: 3 },
    { route: 'REPAIR',           cls: 'NSTP', count:  7, items: 2 },
    { route: 'REJECTED',         cls: 'NSTP', count:  3, items: 0 },
    { route: 'FAILED',           cls: 'NSTP', count:  2, items: 0 },
  ];

  const members: CensusMember[] = [];
  let idx = 1;
  for (const { route, cls, count, items = 0 } of distribution) {
    for (let i = 0; i < count; i++) {
      const fn = firstNames[(idx * 7) % firstNames.length];
      const ln = lastNames[(idx * 3) % lastNames.length];
      const plan = plans[idx % plans.length];
      members.push({
        memberRef:       `M-${String(idx).padStart(5, '0')}`,
        name:            `${fn} ${ln}`,
        age:             25 + (idx % 35),
        gender:          genders[idx % genders.length],
        planCode:        plan.code,
        planLabel:       plan.label,
        classification:  cls,
        route,
        premium:         route === 'REJECTED' || route === 'FAILED' ? null : 1_200 + (idx * 137) % 9_800,
        openItemsCount:  items,
      });
      idx++;
    }
  }
  return members;
}

const MOCK_MEMBERS_50 = _buildMockMembers();

// UW overlay — enriches IN_ASSESSMENT members with assessment-specific fields
const UW_ASSESSMENT_OVERLAY: Array<Pick<CensusMember, 'triggers' | 'authorityBand' | 'coverUnderReview' | 'caseOpenedAt' | 'blockingDependency'>> = [
  { triggers: ['ABOVE_LIMIT'],                       authorityBand: 'L1',                   coverUnderReview: 1_500_000, caseOpenedAt: '2026-07-02T09:00:00Z', blockingDependency: null },
  { triggers: ['MEDICAL_AGE', 'DECLARED_CONDITION'], authorityBand: 'L2',                   coverUnderReview: 2_500_000, caseOpenedAt: '2026-07-01T14:00:00Z', blockingDependency: 'MEDICAL_EVIDENCE' },
  { triggers: ['SUM_INSURED'],                       authorityBand: 'L1',                   coverUnderReview:   800_000, caseOpenedAt: '2026-07-04T11:00:00Z', blockingDependency: null },
  { triggers: ['OCCUPATION'],                        authorityBand: 'L2',                   coverUnderReview: 1_200_000, caseOpenedAt: '2026-07-03T16:00:00Z', blockingDependency: 'ADDITIONAL_INFO' },
  { triggers: ['ABOVE_LIMIT', 'SUM_INSURED'],        authorityBand: 'MANAGER',              coverUnderReview: 5_000_000, caseOpenedAt: '2026-06-30T10:00:00Z', blockingDependency: null },
  { triggers: ['DECLARED_CONDITION'],                authorityBand: 'L1',                   coverUnderReview:   900_000, caseOpenedAt: '2026-07-05T09:00:00Z', blockingDependency: null },
  { triggers: ['ELIGIBILITY_BREACH'],                authorityBand: 'MANAGER',              coverUnderReview:         0, caseOpenedAt: '2026-06-28T14:00:00Z', blockingDependency: null },
  { triggers: ['MEDICAL_AGE'],                       authorityBand: 'REINSURANCE_REFERRAL', coverUnderReview: 8_500_000, caseOpenedAt: '2026-06-29T08:00:00Z', blockingDependency: 'MEDICAL_EVIDENCE' },
];

function enrichWithUwFields(members: CensusMember[]): CensusMember[] {
  let i = 0;
  return members.map((m) =>
    m.route === 'IN_ASSESSMENT' && i < UW_ASSESSMENT_OVERLAY.length
      ? { ...m, ...UW_ASSESSMENT_OVERLAY[i++] }
      : m,
  );
}

const MOCK_MEMBERS_WITH_UW = enrichWithUwFields(MOCK_MEMBERS_50);

// Repair DATA_FIX overlay — enriches REPAIR members with df_ fields for the repair grid
const REPAIR_DF_OVERLAY: Partial<CensusMember>[] = [
  { df_requirementId: 'df-mock-r01', df_fieldName: 'Salary Amount',    df_reason: 'OUT_OF_RANGE',  df_blocks: 'PRICING',        df_currentValue: '45,00,000',   df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
  { df_requirementId: 'df-mock-r02', df_fieldName: 'Date of Birth',    df_reason: 'MALFORMED',     df_blocks: 'BOTH',            df_currentValue: '32/13/89',    df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
  { df_requirementId: 'df-mock-r03', df_fieldName: 'Occupation Code',  df_reason: 'MISSING',       df_blocks: 'CLASSIFICATION',  df_currentValue: '',            df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
  { df_requirementId: 'df-mock-r04', df_fieldName: 'Plan Code',        df_reason: 'MALFORMED',     df_blocks: 'PRICING',         df_currentValue: 'GTL-X-999',   df_repairRoundsUsed: 1, df_repairRoundsMax: 3 },
  { df_requirementId: 'df-mock-r05', df_fieldName: 'Sum Assured',      df_reason: 'OUT_OF_RANGE',  df_blocks: 'PRICING',         df_currentValue: '9,99,99,999', df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
  { df_requirementId: 'df-mock-r06', df_fieldName: 'Gender Code',      df_reason: 'MALFORMED',     df_blocks: 'CLASSIFICATION',  df_currentValue: 'X',           df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
  { df_requirementId: 'df-mock-r07', df_fieldName: 'Employee ID',      df_reason: 'MISSING',       df_blocks: 'BOTH',            df_currentValue: '',            df_repairRoundsUsed: 2, df_repairRoundsMax: 3 },
];

function enrichWithRepairFields(members: CensusMember[]): CensusMember[] {
  let i = 0;
  return members.map((m) =>
    m.route === 'REPAIR' && i < REPAIR_DF_OVERLAY.length
      ? { ...m, ...REPAIR_DF_OVERLAY[i++] }
      : m,
  );
}

const MOCK_MEMBERS_WITH_REPAIR = enrichWithRepairFields(MOCK_MEMBERS_50);

// ─── Mock stream hook ─────────────────────────────────────────────────────────

interface StreamState {
  batchRef:       string;
  startedAt:      string;
  lastUpdatedAt:  string;
  rowsLoaded:     number;
  rowsRejected:   number;
  processingRate: number;
  isStalled:      boolean;
  isDone:         boolean;
}

function useMockStream(batchRef: string | null, _fileName: string | null): StreamState | null {
  const [state, setState] = useState<StreamState | null>(null);
  const stallHandled = useRef(false);

  useEffect(() => {
    if (!batchRef) { setState(null); stallHandled.current = false; return; }

    const startedAt = new Date().toISOString();
    stallHandled.current = false;
    setState({
      batchRef, startedAt, lastUpdatedAt: startedAt,
      rowsLoaded: 0, rowsRejected: 0,
      processingRate: 0, isStalled: false, isDone: false,
    });

    const id = setInterval(() => {
      setState((prev) => {
        if (!prev || prev.isDone) { clearInterval(id); return prev; }

        const loaded = prev.rowsLoaded;
        const pct    = loaded / MOCK_TOTAL;

        // Stall at ~60% for 3.5 s (one 3500ms pause handled by stallHandled ref)
        if (pct >= 0.60 && pct < 0.62 && !stallHandled.current) {
          stallHandled.current = true;
          setTimeout(() => setState((s) => s ? { ...s, isStalled: false } : s), 3_500);
          return { ...prev, isStalled: true };
        }
        if (prev.isStalled) return prev;

        const tick     = 8 + Math.floor(Math.random() * 15);
        const newLoaded = Math.min(loaded + tick, MOCK_TOTAL);
        const newRejected = prev.rowsRejected < 12 && newLoaded > 60 && Math.random() < 0.04
          ? prev.rowsRejected + 1
          : prev.rowsRejected;
        const elapsed = (Date.now() - new Date(prev.startedAt).getTime()) / 60_000 || 0.001;
        const rate    = Math.round(newLoaded / elapsed);

        const isDone = newLoaded >= MOCK_TOTAL;
        if (isDone) clearInterval(id);

        return {
          ...prev,
          rowsLoaded:      newLoaded,
          rowsRejected:    newRejected,
          processingRate:  rate,
          lastUpdatedAt:   new Date().toISOString(),
          isDone,
        };
      });
    }, 280);

    return () => clearInterval(id);
  }, [batchRef]);

  return state;
}

// ─── Census dropzone ──────────────────────────────────────────────────────────

function CensusDropzone({ onFile }: { onFile: (f: File) => void }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function handleFile(f: File) { onFile(f); }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
  }

  function downloadTemplate() {
    const csv = [
      'member_ref,first_name,last_name,dob,gender,plan_code,sum_assured,nominee_name,nominee_relation',
      'M-00001,Aarav,Sharma,1990-04-12,M,GRP-TERM-A,500000,Priya Sharma,Spouse',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = 'census_member_template.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'rounded-xl border-2 border-dashed transition-all duration-150 flex flex-col items-center justify-center gap-3 px-6 py-10 cursor-pointer select-none',
          dragging
            ? 'border-primary bg-primary/5 scale-[1.01]'
            : 'border-border/50 bg-muted/10 hover:border-primary/40 hover:bg-primary/5',
        )}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
        aria-label="Upload census file"
      >
        <UploadCloud className={cn('size-8 transition-colors', dragging ? 'text-primary' : 'text-muted-foreground/50')} />
        <div className="text-center">
          <p className="text-sm font-medium text-foreground">
            {dragging ? 'Drop to upload' : 'Drag & drop your census file here'}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">CSV, XLSX, or XLS · Max 10 MB</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs pointer-events-none"
          tabIndex={-1}
        >
          Browse files
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          className="sr-only"
          onChange={handleInputChange}
          tabIndex={-1}
        />
      </div>
      <button
        type="button"
        onClick={downloadTemplate}
        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors self-start"
      >
        <Download className="size-3.5" />
        Download census member template (CSV)
      </button>
    </div>
  );
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

// ─── UW view components ─────────────────────────────────────────────────────

function UwTriggerChip({ trigger }: { trigger: UwTrigger }) {
  const cfg = TRIGGER_CFG[trigger];
  return (
    <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium', cfg.cls)}>
      {cfg.label}
    </span>
  );
}

function AuthBandChip({ band }: { band: AuthorityBand }) {
  const cfg = AUTH_BAND_CFG[band];
  return (
    <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold', cfg.cls)}>
      {cfg.label}
    </span>
  );
}

function UwMemberTable({
  members, totalRosterSize, proposalId,
}: {
  members: CensusMember[];
  totalRosterSize: number;
  proposalId?: string;
}) {
  const router = useRouter();

  if (members.length === 0) return null;
  const isPrototypeTruncated = members.length < totalRosterSize;

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-xs">
          <thead>
            <tr className="bg-muted/40 border-b border-border/30">
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-24">Ref</th>
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground">Name</th>
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-52">Triggers</th>
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-28">Authority</th>
              <th className="px-3 py-2.5 text-right font-semibold text-muted-foreground w-32">Cover Under Review</th>
              <th className="px-3 py-2.5 text-right font-semibold text-muted-foreground w-20">Elapsed</th>
              <th className="w-6" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/15">
            {members.map((m) => {
              const el       = m.caseOpenedAt ? uwElapsed(m.caseOpenedAt) : null;
              const blocking = m.blockingDependency;
              return (
                <tr
                  key={m.memberRef}
                  className="hover:bg-muted/20 cursor-pointer transition-colors group"
                  onClick={() => router.push(`/policy/proposals/${proposalId ?? ''}/members/${m.memberRef}?tab=assessment`)}
                >
                  <td className="px-3 py-2 font-mono text-muted-foreground text-[10px]">{m.memberRef}</td>
                  <td className="px-3 py-2">
                    <p className="font-medium text-foreground">{m.name}</p>
                    <p className="text-[10px] text-muted-foreground">{m.gender} · {m.age}y · {m.planCode}</p>
                    {blocking && (
                      <p className="flex items-center gap-1 text-[10px] text-amber-600 mt-0.5">
                        <AlertCircle className="size-2.5 shrink-0" />
                        {blocking === 'MEDICAL_EVIDENCE' ? 'Waiting on medical evidence' : 'Waiting on additional info'}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {(m.triggers ?? []).slice(0, 2).map((t) => <UwTriggerChip key={t} trigger={t} />)}
                      {(m.triggers ?? []).length > 2 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium bg-muted text-muted-foreground border-border">
                          +{(m.triggers ?? []).length - 2}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {m.authorityBand && <AuthBandChip band={m.authorityBand} />}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-medium">
                    {m.coverUnderReview != null && m.coverUnderReview > 0
                      ? <span className="text-foreground">{fmtINR(m.coverUnderReview)}</span>
                      : <span className="text-muted-foreground text-[10px]">Full cover</span>
                    }
                  </td>
                  <td className="px-3 py-2 text-right">
                    {el ? (
                      <span className={cn('tabular-nums font-medium', el.isOverdue ? 'text-red-600' : 'text-muted-foreground')}>
                        {el.text}
                        {el.isOverdue && <span className="ml-1 text-[9px] font-bold uppercase tracking-wide"> OD</span>}
                      </span>
                    ) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                  </td>
                  <td className="px-2 py-2">
                    <ChevronRight className="size-3.5 text-muted-foreground/30 group-hover:text-muted-foreground transition-colors" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {isPrototypeTruncated && (
        <div className="px-4 py-2 border-t border-border/20 bg-muted/10 text-[10px] text-muted-foreground text-center">
          Showing {members.length.toLocaleString()} sample members · Full roster: {totalRosterSize.toLocaleString()} (prototype limit)
        </div>
      )}
    </div>
  );
}

function UwCensusView({
  members, totalRosterSize, proposalId,
}: {
  members: CensusMember[];
  totalRosterSize: number;
  proposalId?: string;
}) {
  const [assessmentOnly, setAssessmentOnly] = useState(true);
  const [search,         setSearch]         = useState('');

  const assessmentCount = members.filter((m) => m.route === 'IN_ASSESSMENT').length;

  const filtered = useMemo(() => {
    let list = assessmentOnly ? members.filter((m) => m.route === 'IN_ASSESSMENT') : members;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((m) => m.name.toLowerCase().includes(q) || m.memberRef.toLowerCase().includes(q));
    }
    // Sort: actionable (no blocker) first, then oldest case first within each group
    return [...list].sort((a, b) => {
      if (a.blockingDependency && !b.blockingDependency) return 1;
      if (!a.blockingDependency && b.blockingDependency) return -1;
      const aAge = a.caseOpenedAt ? new Date(a.caseOpenedAt).getTime() : 0;
      const bAge = b.caseOpenedAt ? new Date(b.caseOpenedAt).getTime() : 0;
      return aAge - bAge; // oldest first
    });
  }, [members, assessmentOnly, search]);

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div>
        <h3 className="text-sm font-semibold text-foreground">Assessment Worklist</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Members currently in UW assessment for this proposal.
          Click a row to open the member&apos;s Assessment tab.
        </p>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Search name or ref…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
        <span className="text-xs text-muted-foreground">{filtered.length} shown</span>
        <label className="flex items-center gap-2 cursor-pointer ml-auto select-none">
          <button
            role="switch"
            aria-checked={assessmentOnly}
            onClick={() => setAssessmentOnly((v) => !v)}
            className={cn(
              'relative inline-flex h-4 w-7 items-center rounded-full transition-colors focus:outline-none focus:ring-1 focus:ring-ring',
              assessmentOnly ? 'bg-primary' : 'bg-input',
            )}
          >
            <span className={cn(
              'inline-block size-3 rounded-full bg-white shadow transition-transform',
              assessmentOnly ? 'translate-x-3.5' : 'translate-x-0.5',
            )} />
          </button>
          <span className="text-xs text-muted-foreground">
            {assessmentOnly ? `Needs my review (${assessmentCount})` : 'Full roster'}
          </span>
        </label>
      </div>

      {/* Empty state */}
      {filtered.length === 0 && (
        <div className="rounded-xl border border-border/40 px-4 py-10 flex flex-col items-center gap-2 text-muted-foreground">
          {assessmentOnly && assessmentCount === 0 ? (
            <>
              <CheckCircle2 className="size-6 text-green-500" />
              <p className="text-sm font-medium text-green-700">No members in assessment</p>
              <p className="text-xs">All members have been resolved or are not in UW review.</p>
              <button onClick={() => setAssessmentOnly(false)} className="text-xs text-primary hover:underline mt-1">Show full roster</button>
            </>
          ) : (
            <>
              <Search className="size-5" />
              <p className="text-sm">No members match &ldquo;{search}&rdquo;.</p>
              <button onClick={() => setSearch('')} className="text-xs text-primary hover:underline">Clear search</button>
            </>
          )}
        </div>
      )}

      {filtered.length > 0 && (
        <UwMemberTable members={filtered} totalRosterSize={totalRosterSize} proposalId={proposalId} />
      )}
    </div>
  );
}

// ─── Census Repair Grid ───────────────────────────────────────────────────────

const BLOCKS_CFG: Record<
  NonNullable<CensusMember['df_blocks']>,
  { label: string; cls: string; urgency: number; rowBorder: string; rowBg: string }
> = {
  BOTH:           { label: 'Pricing + Class', cls: 'bg-red-50 text-red-700 border-red-200',       urgency: 0, rowBorder: 'border-l-2 border-l-red-500',    rowBg: 'bg-red-50/20'    },
  PRICING:        { label: 'Pricing',          cls: 'bg-amber-50 text-amber-700 border-amber-200', urgency: 1, rowBorder: 'border-l-2 border-l-amber-500',  rowBg: 'bg-amber-50/20'  },
  CLASSIFICATION: { label: 'Classification',   cls: 'bg-sky-50 text-sky-700 border-sky-200',       urgency: 2, rowBorder: 'border-l-2 border-l-sky-400',    rowBg: ''                },
};

const REASON_LABELS: Record<NonNullable<CensusMember['df_reason']>, string> = {
  MISSING:      'Missing',
  MALFORMED:    'Malformed',
  OUT_OF_RANGE: 'Out of range',
};

function RepairRowStatusBadge({
  outcome,
  bypassed,
}: {
  outcome?: DataFixOutcome;
  bypassed: boolean;
}) {
  if (outcome?.phase === 'FIXED') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium bg-green-50 text-green-700 border-green-200">
        <CheckCircle2 className="size-2.5" /> Fixed
      </span>
    );
  }
  if (outcome?.phase === 'EXHAUSTED') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium bg-red-100 text-red-800 border-red-300">
        Exhausted
      </span>
    );
  }
  if (outcome?.phase === 'STILL_GAPPED') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium bg-amber-50 text-amber-700 border-amber-200">
        <AlertTriangle className="size-2.5" /> Still gapped
      </span>
    );
  }
  if (outcome?.phase === 'CHECKING') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium bg-blue-50 text-blue-600 border-blue-200">
        <Loader2 className="size-2.5 animate-spin" /> Checking
      </span>
    );
  }
  if (bypassed) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium bg-violet-50 text-violet-700 border-violet-200">
        <ShieldOff className="size-2.5" /> Bypassed, open
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium bg-amber-50 text-amber-700 border-amber-200">
      Open
    </span>
  );
}

/**
 * Bulk census repair grid — L16 pattern.
 *
 * Shows REPAIR-route members with open DATA_FIX requirements in a compact
 * spreadsheet-style grid. Frozen first two columns (ref + name), inline-editable
 * corrected-value cell per row. Batch save fires one independent submitFix() call
 * per edited row (never a combined re-evaluation call — BR-PRP-58).
 *
 * A fourth row state "Bypassed, still open" is shown when a pricing bypass is
 * APPROVED for this proposal but the DATA_FIX remains unresolved (BR-PRP-58).
 */
function CensusRepairGrid({
  members,
  proposalId,
  exceptionsOnly,
  search,
}: {
  members: CensusMember[];
  proposalId?: string;
  exceptionsOnly: boolean;
  search: string;
}) {
  // Local edit state: requirementId → typed corrected value
  const [edits,      setEdits]      = useState<Record<string, string>>({});
  // Per-row save results (shown after submitFix completes)
  const [rowResults, setRowResults] = useState<Record<string, DataFixOutcome>>({});
  // Which requirement IDs are currently mid-save
  const [savingIds,  setSavingIds]  = useState<Set<string>>(new Set());

  const dataFixOutcomes = useDataFixStore((s) => s.outcomes);
  const submitFix       = useDataFixStore((s) => s.submitFix);

  // Detect approved pricing bypass for this proposal (BR-PRP-58)
  const bypassRequests = usePricingBypassStore((s) => s.requests);
  const bypassApproved = useMemo(
    () => proposalId != null && Object.values(bypassRequests).some(
      (r) => r.proposalId === proposalId && r.status === 'APPROVED',
    ),
    [bypassRequests, proposalId],
  );

  // Repair rows: REPAIR members that carry df_ repair fields
  const repairRows = useMemo(() => {
    let list = members.filter((m) => m.df_requirementId);
    if (exceptionsOnly) {
      list = list.filter((m) => m.route === 'REPAIR');
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (m) => m.name.toLowerCase().includes(q) || m.memberRef.toLowerCase().includes(q),
      );
    }
    // Sort urgency: BOTH(0) > PRICING(1) > CLASSIFICATION(2) > unknown(3)
    return [...list].sort((a, b) => {
      const ua = a.df_blocks ? BLOCKS_CFG[a.df_blocks].urgency : 3;
      const ub = b.df_blocks ? BLOCKS_CFG[b.df_blocks].urgency : 3;
      return ua - ub;
    });
  }, [members, exceptionsOnly, search]);

  // IDs with a non-empty edit that are not yet saved or in-flight
  const dirtyIds = repairRows
    .map((m) => m.df_requirementId!)
    .filter((reqId) => {
      if (!edits[reqId]?.trim()) return false;
      const outcome = dataFixOutcomes[reqId] ?? rowResults[reqId];
      if (outcome?.phase === 'FIXED' || outcome?.phase === 'EXHAUSTED' || outcome?.phase === 'CHECKING') return false;
      if (savingIds.has(reqId)) return false;
      return true;
    });

  async function handleBatchSave() {
    const toSave = repairRows.filter((m) => m.df_requirementId && dirtyIds.includes(m.df_requirementId));
    setSavingIds(new Set(toSave.map((m) => m.df_requirementId!)));

    // Fire each fix independently — never a single combined re-evaluation call
    for (const m of toSave) {
      const reqId  = m.df_requirementId!;
      const value  = edits[reqId] ?? '';
      const rounds = m.df_repairRoundsUsed ?? 0;
      const cap    = m.df_repairRoundsMax ?? 3;
      submitFix(reqId, m.memberRef, value, rounds, cap).then((outcome) => {
        setRowResults((prev) => ({ ...prev, [reqId]: outcome }));
        setSavingIds((prev) => { const s = new Set(prev); s.delete(reqId); return s; });
        if (outcome.phase === 'FIXED') {
          setEdits((prev) => { const e = { ...prev }; delete e[reqId]; return e; });
        }
      });
    }
  }

  if (repairRows.length === 0) {
    return (
      <div className="rounded-xl border border-border/40 px-4 py-10 flex flex-col items-center gap-2 text-muted-foreground">
        <CheckCircle2 className="size-6 text-green-500" />
        <p className="text-sm font-medium text-green-700">No repair rows to show</p>
        <p className="text-xs">
          {exceptionsOnly
            ? 'No members are in the REPAIR route. Toggle "Open exceptions only" off to see all members with fix requirements.'
            : 'No members carry DATA_FIX requirements eligible for grid repair.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Batch save bar — appears only when there are unsaved edits */}
      {dirtyIds.length > 0 && (
        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-amber-50 border border-amber-200">
          <p className="text-xs text-amber-700 font-medium">
            {dirtyIds.length} unsaved edit{dirtyIds.length > 1 ? 's' : ''} — each row re-evaluates independently
          </p>
          <Button
            size="sm"
            onClick={handleBatchSave}
            className="h-7 text-xs gap-1.5 bg-amber-600 hover:bg-amber-700 text-white border-0"
          >
            <Save className="size-3" />
            Save {dirtyIds.length} change{dirtyIds.length > 1 ? 's' : ''}
          </Button>
        </div>
      )}

      {/* Bypass banner — shown when a pricing bypass is active (BR-PRP-58 reminder) */}
      {bypassApproved && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-violet-50 border border-violet-200">
          <ShieldOff className="size-3.5 text-violet-600 mt-0.5 shrink-0" />
          <p className="text-[11px] text-violet-700">
            <span className="font-semibold">Pricing bypass active</span> — rows marked "Bypassed, open" are covered by the bypass but their DATA_FIX is still required (BR-PRP-58). Fixing them here closes the underlying requirement.
          </p>
        </div>
      )}

      {/* Grid */}
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <div className="overflow-x-auto overflow-y-auto max-h-[520px]">
          <table className="w-full min-w-[920px] text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-muted/70 backdrop-blur-sm">
              <tr className="border-b border-border/30">
                {/* Frozen col 1 */}
                <th className="sticky left-0 z-30 px-3 py-2.5 text-left font-semibold text-muted-foreground w-24 bg-muted/70 border-r border-border/20">
                  Ref
                </th>
                {/* Frozen col 2 */}
                <th className="sticky left-24 z-30 px-3 py-2.5 text-left font-semibold text-muted-foreground w-36 bg-muted/70 border-r border-border/20">
                  Member
                </th>
                <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-36">Field</th>
                <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-24">Reason</th>
                <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-28">Current Value</th>
                <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-44">
                  Corrected Value
                  <span className="ml-1 text-[9px] font-normal text-primary">▶ editable</span>
                </th>
                <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-32">Blocks</th>
                <th className="px-3 py-2.5 text-center font-semibold text-muted-foreground w-16">Rounds</th>
                <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-32">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/10">
              {repairRows.map((m) => {
                const reqId   = m.df_requirementId!;
                const outcome = dataFixOutcomes[reqId] ?? rowResults[reqId];
                const isSaving = savingIds.has(reqId);
                const isDone   = outcome?.phase === 'FIXED' || outcome?.phase === 'EXHAUSTED';
                const editVal  = edits[reqId] ?? '';
                const blocksInfo = m.df_blocks ? BLOCKS_CFG[m.df_blocks] : null;
                const roundsUsed = outcome ? outcome.roundsUsed : (m.df_repairRoundsUsed ?? 0);
                const roundsCap  = m.df_repairRoundsMax ?? 3;
                const roundsWarn = roundsUsed >= roundsCap - 1;

                // BR-PRP-58: bypassed, still open — pricing bypass approved but DATA_FIX is not FIXED
                const isBypassed = bypassApproved
                  && (m.df_blocks === 'PRICING' || m.df_blocks === 'BOTH')
                  && outcome?.phase !== 'FIXED';

                const rowBorder = isBypassed
                  ? 'border-l-2 border-l-violet-500'
                  : blocksInfo?.rowBorder ?? '';
                const rowBg = isBypassed ? 'bg-violet-50/20' : blocksInfo?.rowBg ?? '';

                return (
                  <tr key={m.memberRef} className={cn('group', rowBorder, rowBg)}>
                    {/* Frozen col 1: member ref */}
                    <td className="sticky left-0 z-10 px-3 py-2.5 font-mono text-[10px] text-muted-foreground bg-background/95 border-r border-border/10">
                      {m.memberRef}
                    </td>

                    {/* Frozen col 2: member name */}
                    <td className="sticky left-24 z-10 px-3 py-2.5 bg-background/95 border-r border-border/10">
                      <p className="font-medium text-foreground text-xs leading-tight truncate max-w-[128px]">{m.name}</p>
                      <p className="text-[10px] text-muted-foreground leading-tight">{m.gender} · {m.age}y · {m.planCode}</p>
                    </td>

                    {/* Field name */}
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-foreground leading-tight">{m.df_fieldName ?? '—'}</p>
                    </td>

                    {/* Reason */}
                    <td className="px-3 py-2.5 text-[10px] text-muted-foreground">
                      {m.df_reason ? REASON_LABELS[m.df_reason] : '—'}
                    </td>

                    {/* Current value (read-only, shows as-is value) */}
                    <td className="px-3 py-2.5">
                      {m.df_currentValue ? (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 font-mono text-[10px]">
                          {m.df_currentValue || <em className="not-italic text-muted-foreground/60">empty</em>}
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground/50 italic">—</span>
                      )}
                    </td>

                    {/* Corrected value (inline-editable for open rows only) */}
                    <td className="px-3 py-2.5">
                      {isDone ? (
                        <span className="text-[10px] text-muted-foreground/70 font-mono">
                          {outcome?.lastSubmittedValue ?? '—'}
                        </span>
                      ) : isSaving ? (
                        <div className="flex items-center gap-1.5 text-[10px] text-blue-600">
                          <Loader2 className="size-3 animate-spin shrink-0" /> Checking…
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={editVal}
                          onChange={(e) => setEdits((prev) => ({ ...prev, [reqId]: e.target.value }))}
                          placeholder="Type corrected value…"
                          className={cn(
                            'h-7 w-36 rounded border bg-background px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring transition-colors',
                            editVal.trim()
                              ? 'border-amber-300 bg-amber-50/60 focus:ring-amber-400'
                              : 'border-input hover:border-ring/40',
                          )}
                          aria-label={`Corrected ${m.df_fieldName ?? 'value'} for ${m.memberRef}`}
                        />
                      )}
                    </td>

                    {/* Blocks indicator */}
                    <td className="px-3 py-2.5">
                      <div className="flex flex-col gap-1">
                        {blocksInfo && (
                          <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium self-start', blocksInfo.cls)}>
                            {blocksInfo.label}
                          </span>
                        )}
                        {isBypassed && (
                          <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded border text-[9px] font-medium bg-violet-50 text-violet-600 border-violet-200 self-start">
                            <ShieldOff className="size-2 shrink-0" /> bypass
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Rounds used / cap */}
                    <td className="px-3 py-2.5 text-center">
                      <span className={cn(
                        'tabular-nums font-medium text-xs',
                        roundsWarn ? 'text-red-600' : 'text-muted-foreground',
                      )}>
                        {roundsUsed}
                        <span className="text-muted-foreground/50 font-normal">/{roundsCap}</span>
                      </span>
                    </td>

                    {/* Status */}
                    <td className="px-3 py-2.5">
                      <RepairRowStatusBadge outcome={outcome} bypassed={isBypassed} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer note */}
      <p className="text-[10px] text-muted-foreground">
        {repairRows.length} repair row{repairRows.length > 1 ? 's' : ''} shown ·
        {' '}Each row re-evaluates independently on save ·
        {' '}Opening the member detail remains available for all rows.
      </p>
    </div>
  );
}

export function CensusTabSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-10 w-full rounded-xl" />
      <Skeleton className="h-8 w-72 rounded-md" />
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <Skeleton className="h-9 w-full" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-3 py-2 border-t border-border/10">
            <Skeleton className="h-3 w-20 shrink-0" />
            <Skeleton className="h-3 flex-1" />
            <Skeleton className="h-5 w-16 rounded shrink-0" />
            <Skeleton className="h-5 w-20 rounded shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Three-phase state machine:
 *  'empty'     — no members ingested yet → show dropzone (State 1)
 *  'streaming' — file chosen, mock-streaming rows in → batch tracker (State 2)
 *  'populated' — rows available → roster + collapsed tracker (State 3)
 *
 * Pre-populated proposals (censusData defined) start directly in 'populated'.
 * Exception: the seeded demo proposal always starts in 'empty' so the upload
 * flow can be demonstrated — after streaming completes the fixed seed members
 * appear, regardless of what file was actually selected.
 *
 * A second upload from State 3 re-enters 'streaming' and appends.
 */

// The one proposal whose census upload is fully deterministic for demo purposes.
const DEMO_PROPOSAL_ID = 'PRO-2026-0142';

// Tracks which demo proposals have had their census populated in this browser
// session. Module-scope = survives SPA navigation (the module stays in memory)
// but is wiped on a full page reload (fresh JS heap). Exactly what we want:
// navigating away and back restores the populated state; F5 resets to empty.
const _demoCensusPopulated = new Set<string>();

export function CensusTab({ censusData, proposalId }: { censusData?: CensusTabData; proposalId?: string }) {
  const { role } = useRole();

  // ── Underwriter view — skip ingestion state machine entirely ──────────────
  if (role === 'UNDERWRITER') {
    const members = enrichWithUwFields(censusData?.members ?? MOCK_MEMBERS_50);
    const totalRosterSize = censusData?.batch.rowsLoaded ?? MOCK_TOTAL;
    return <UwCensusView members={members} totalRosterSize={totalRosterSize} proposalId={proposalId} />;
  }

  // ── Ops / Senior Ops / Medical Ops — full state machine ───────────────────
  // The demo proposal always starts empty so the upload flow can be shown;
  // once the stream animation completes the seeded census members populate.
  const isDemoProposal = proposalId === DEMO_PROPOSAL_ID;
  // If the user already uploaded during this browser session (navigated away
  // and back), restore the populated state instead of showing the dropzone.
  const demoPreviouslyPopulated = isDemoProposal && !!proposalId && _demoCensusPopulated.has(proposalId);
  const [phase,       setPhase]      = useState<'empty' | 'streaming' | 'populated'>(
    (censusData && !isDemoProposal) ? 'populated'
      : demoPreviouslyPopulated        ? 'populated'
      : 'empty',
  );
  const [batchRef,    setBatchRef]   = useState<string | null>(null);
  const [fileName,    setFileName]   = useState<string | null>(null);
  const [showUpload,  setShowUpload] = useState(false);
  const [exceptionsOnly, setExceptionsOnly] = useState(true);
  const [search,      setSearch]     = useState<string>('');
  const [viewMode,    setViewMode]   = useState<'table' | 'grid'>('table');

  const stream = useMockStream(batchRef, fileName);

  // Auto-transition streaming → populated once the mock stream completes
  useEffect(() => {
    if (stream?.isDone && phase === 'streaming') {
      const t = setTimeout(() => {
        // Remember that this demo proposal's census has been populated so
        // navigating away and back restores the roster without re-uploading.
        if (isDemoProposal && proposalId) _demoCensusPopulated.add(proposalId);
        setPhase('populated');
      }, 600);
      return () => clearTimeout(t);
    }
  }, [stream?.isDone, phase, isDemoProposal, proposalId]);

  // ── Derived data for State 3 — must be computed unconditionally (Rules of Hooks) ──
  // Apply DATA_FIX store overrides to member rows (route, classification, premium)
  const memberOverrides = useDataFixStore((s) => s.memberOverrides);
  const activeMembers = useMemo<CensusMember[]>(() => {
    const raw = censusData?.members ?? MOCK_MEMBERS_WITH_REPAIR;
    if (Object.keys(memberOverrides).length === 0) return raw;
    return raw.map((m) => {
      const ov = memberOverrides[m.memberRef];
      if (!ov) return m;
      return {
        ...m,
        route:          ov.route as MemberRoute,
        classification: (ov.classification ?? m.classification) as 'STP' | 'NSTP',
        premium:        ov.premium ?? m.premium,
        openItemsCount: ov.openItemsCount,
      };
    });
  }, [censusData, memberOverrides]);
  const filtered = useMemo(() => {
    let list = activeMembers;
    if (exceptionsOnly) list = list.filter(isException);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((m) => m.name.toLowerCase().includes(q) || m.memberRef.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => ROUTE_URGENCY[a.route] - ROUTE_URGENCY[b.route]);
  }, [activeMembers, exceptionsOnly, search]);
  const exceptionCount = activeMembers.filter(isException).length;
  const cleanCount     = activeMembers.length - exceptionCount;

  function handleFileSelected(file: File) {
    // For the demo proposal the upload is fully deterministic — ignore the
    // actual file and use a fixed batch reference / filename every time so
    // the scripted roster always appears after the stream animation.
    const ref = isDemoProposal
      ? 'MFS-2026-BATCH-001'
      : `NR-2026-BATCH-${String(Math.floor(Math.random() * 900) + 100)}`;
    setBatchRef(ref);
    setFileName(isDemoProposal ? 'meridian_census_2026.xlsx' : file.name);
    setShowUpload(false);
    setPhase('streaming');
  }

  // ──────────────────────────────────────────────────────────────
  // STATE 1 — Empty / Pre-intake
  // ──────────────────────────────────────────────────────────────
  if (phase === 'empty') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Census Intake</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            No members have been ingested yet. Upload a census file to begin member intake for this proposal.
          </p>
        </div>
        <CensusDropzone onFile={handleFileSelected} />
      </div>
    );
  }

  // ──────────────────────────────────────────────────────────────
  // STATE 2 — Streaming (batch in flight)
  // ──────────────────────────────────────────────────────────────
  if (phase === 'streaming' && stream) {
    // For the demo proposal: scale the internal MOCK_TOTAL stream progress down
    // to the actual 12-member census so the batch tracker and preview table
    // show counts that match what will appear in the final populated state.
    const streamTotal     = isDemoProposal ? (censusData?.members.length ?? 12) : MOCK_TOTAL;
    const streamLoaded    = isDemoProposal
      ? Math.min(streamTotal, Math.round((stream.rowsLoaded / MOCK_TOTAL) * streamTotal))
      : stream.rowsLoaded;
    const streamRejected  = isDemoProposal ? 0 : stream.rowsRejected;

    const liveBatch: CensusBatch = {
      batchRef:            stream.batchRef,
      uploadedAt:          stream.startedAt,
      lastProcessedAt:     stream.lastUpdatedAt,
      rowsLoaded:          streamLoaded,
      rowsRejected:        streamRejected,
      rowsPending:         streamTotal - streamLoaded,
      processingRatePerMin: stream.processingRate,
      isStalled:           stream.isStalled,
      routeSummary: {
        resolved: 0, resolvedAtBase: 0, repair: 0,
        inAssessment: 0,
        rejected: streamRejected,
        failed: 0,
        pending: streamLoaded - streamRejected,
      },
    };
    // Show members progressively — demo: 1 actual member per loaded row;
    // regular: 1 generic preview row per ~25 loaded.
    const previewPool   = isDemoProposal ? (censusData?.members ?? []) : MOCK_MEMBERS_50;
    const visibleCount  = isDemoProposal
      ? streamLoaded
      : Math.min(MOCK_MEMBERS_50.length, Math.floor(stream.rowsLoaded / 25));
    const risingMembers = previewPool.slice(0, visibleCount);

    return (
      <div className="flex flex-col gap-4">
        <BatchTrackerPanel batch={liveBatch} />
        {risingMembers.length > 0 && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Members landing…</p>
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {visibleCount} of {streamTotal} rows visible
              </span>
            </div>
            <MemberTable
              members={risingMembers}
              totalRosterSize={streamTotal}
              proposalId={proposalId}
            />
          </>
        )}
      </div>
    );
  }

  // ──────────────────────────────────────────────────────────────
  // STATE 3 — Populated (roster + collapsed tracker)
  // ──────────────────────────────────────────────────────────────
  // Resolve batch from real data OR completed mock stream
  const activeBatch: CensusBatch = censusData?.batch ?? {
    batchRef:            stream?.batchRef     ?? 'NR-2026-BATCH-001',
    uploadedAt:          stream?.startedAt    ?? new Date().toISOString(),
    lastProcessedAt:     stream?.lastUpdatedAt ?? new Date().toISOString(),
    rowsLoaded:          MOCK_TOTAL,
    rowsRejected:        stream?.rowsRejected ?? 8,
    rowsPending:         0,
    processingRatePerMin: 0,
    isStalled:           false,
    routeSummary: { resolved: 25, resolvedAtBase: 5, repair: 7, inAssessment: 8, rejected: 3, failed: 2, pending: 0 },
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Collapsed batch summary strip */}
      <BatchTrackerPanel batch={activeBatch} />
      <LaneCompletenessStrip batch={activeBatch} />

      {/* Census pricing summary + bypass panel */}
      {censusData?.pricing && (
        <PricingBypassPanel
          pricing={censusData.pricing}
          proposalId={proposalId ?? ''}
          gapMembers={activeMembers
            .filter((m) => m.route === 'REPAIR')
            .map((m) => ({ memberRef: m.memberRef, name: m.name }))}
        />
      )}

      {/* Incremental upload affordance */}
      {showUpload ? (
        <div className="rounded-xl border border-border/40 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground">Upload additional / corrected batch</p>
            <button
              onClick={() => setShowUpload(false)}
              className="text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Close upload panel"
            >
              <X className="size-4" />
            </button>
          </div>
          <CensusDropzone onFile={handleFileSelected} />
        </div>
      ) : (
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1.5"
            onClick={() => setShowUpload(true)}
          >
            <Plus className="size-3" /> Upload another batch
          </Button>
        </div>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Search name or ref…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {viewMode === 'table'
            ? <>{filtered.length} of {activeMembers.length} shown{exceptionsOnly && cleanCount > 0 && <> · <span className="text-muted-foreground/60">{cleanCount} clean STP hidden</span></>}</>
            : <>{activeMembers.filter((m) => m.df_requirementId).length} repair rows</>}
        </span>

        {/* View mode toggle — Table vs Grid repair view */}
        <div className="flex items-center rounded-md border border-input overflow-hidden shrink-0" role="group" aria-label="View mode">
          <button
            onClick={() => setViewMode('table')}
            title="Table view"
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1.5 text-xs transition-colors',
              viewMode === 'table'
                ? 'bg-primary text-primary-foreground'
                : 'bg-background text-muted-foreground hover:bg-muted',
            )}
          >
            <List className="size-3" /> Table
          </button>
          <button
            onClick={() => setViewMode('grid')}
            title="Grid repair view — batch-edit DATA_FIX exceptions"
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1.5 text-xs transition-colors border-l border-input',
              viewMode === 'grid'
                ? 'bg-primary text-primary-foreground'
                : 'bg-background text-muted-foreground hover:bg-muted',
            )}
          >
            <LayoutGrid className="size-3" /> Grid
          </button>
        </div>

        <label className="flex items-center gap-2 cursor-pointer ml-auto select-none">
          <button
            role="switch"
            aria-checked={exceptionsOnly}
            onClick={() => setExceptionsOnly((v) => !v)}
            className={cn(
              'relative inline-flex h-4 w-7 items-center rounded-full transition-colors focus:outline-none focus:ring-1 focus:ring-ring',
              exceptionsOnly ? 'bg-primary' : 'bg-input',
            )}
          >
            <span className={cn(
              'inline-block size-3 rounded-full bg-white shadow transition-transform',
              exceptionsOnly ? 'translate-x-3.5' : 'translate-x-0.5',
            )} />
          </button>
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            {exceptionsOnly ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
            Open exceptions only
          </span>
        </label>
      </div>

      {/* Empty filter result — table mode only */}
      {viewMode === 'table' && filtered.length === 0 && (
        <div className="rounded-xl border border-border/40 px-4 py-10 flex flex-col items-center gap-2 text-muted-foreground">
          {exceptionsOnly && exceptionCount === 0 ? (
            <>
              <CheckCircle2 className="size-6 text-green-500" />
              <p className="text-sm font-medium text-green-700">No open exceptions</p>
              <p className="text-xs">All members are clean STP-resolved.</p>
              <button onClick={() => setExceptionsOnly(false)} className="text-xs text-primary hover:underline mt-1">
                Show full roster
              </button>
            </>
          ) : (
            <>
              <Search className="size-5" />
              <p className="text-sm">No members match &ldquo;{search}&rdquo;.</p>
              <button onClick={() => setSearch('')} className="text-xs text-primary hover:underline">Clear search</button>
            </>
          )}
        </div>
      )}

      {/* Roster table — table mode */}
      {viewMode === 'table' && filtered.length > 0 && (
        <MemberTable
          members={filtered}
          totalRosterSize={activeBatch.rowsLoaded}
          proposalId={proposalId}
        />
      )}

      {/* Bulk repair grid — grid mode */}
      {viewMode === 'grid' && (
        <CensusRepairGrid
          members={activeMembers}
          proposalId={proposalId}
          exceptionsOnly={exceptionsOnly}
          search={search}
        />
      )}
    </div>
  );
}
