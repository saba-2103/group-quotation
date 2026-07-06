'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Upload, CheckCircle2, AlertTriangle, Loader2,
  User, X, ChevronRight, Eye, EyeOff,
  TriangleAlert, Search, Minus,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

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

// ─── Loading skeleton ─────────────────────────────────────────────────────────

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

export function CensusTab({ censusData, proposalId }: { censusData?: CensusTabData; proposalId?: string }) {
  const [exceptionsOnly, setExceptionsOnly] = useState(true);
  const [search, setSearch] = useState('');

  if (!censusData) {
    return (
      <div className="rounded-xl border border-border/40 px-4 py-12 flex flex-col items-center gap-2 text-muted-foreground">
        <Upload className="size-6" />
        <p className="text-sm font-medium">No members have been ingested yet.</p>
        <p className="text-xs">Upload a census file to begin member intake.</p>
      </div>
    );
  }

  const { batch, members } = censusData;

  // Filter
  const filtered = useMemo(() => {
    let list = members;
    if (exceptionsOnly) list = list.filter(isException);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (m) => m.name.toLowerCase().includes(q) || m.memberRef.toLowerCase().includes(q),
      );
    }
    // Sort: urgency first (rejected/failed → in-assessment → repair → at-base → resolved)
    return [...list].sort(
      (a, b) => ROUTE_URGENCY[a.route] - ROUTE_URGENCY[b.route],
    );
  }, [members, exceptionsOnly, search]);

  const exceptionCount = members.filter(isException).length;
  const cleanCount     = members.length - exceptionCount;

  return (
    <div className="flex flex-col gap-4">
      {/* ── Batch tracker ── */}
      <BatchTrackerPanel batch={batch} />

      {/* ── Lane completeness ── */}
      <LaneCompletenessStrip batch={batch} />

      {/* ── Filter bar ── */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Search */}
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

        {/* Count */}
        <span className="text-xs text-muted-foreground">
          {filtered.length} of {members.length} shown
          {exceptionsOnly && cleanCount > 0 && (
            <> · <span className="text-muted-foreground/60">{cleanCount} clean STP hidden</span></>
          )}
        </span>

        {/* Exceptions-only toggle */}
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

      {/* ── Empty filter result ── */}
      {filtered.length === 0 && (
        <div className="rounded-xl border border-border/40 px-4 py-10 flex flex-col items-center gap-2 text-muted-foreground">
          {exceptionsOnly && exceptionCount === 0 ? (
            <>
              <CheckCircle2 className="size-6 text-green-500" />
              <p className="text-sm font-medium text-green-700">No open exceptions</p>
              <p className="text-xs">All sampled members are clean STP-resolved.</p>
              <button
                onClick={() => setExceptionsOnly(false)}
                className="text-xs text-primary hover:underline mt-1"
              >
                Show full roster
              </button>
            </>
          ) : (
            <>
              <Search className="size-5" />
              <p className="text-sm">No members match &ldquo;{search}&rdquo;.</p>
              <button onClick={() => setSearch('')} className="text-xs text-primary hover:underline">
                Clear search
              </button>
            </>
          )}
        </div>
      )}

      {/* ── Roster table ── */}
      {filtered.length > 0 && (
        <MemberTable
          members={filtered}
          totalRosterSize={batch.rowsLoaded}
          proposalId={proposalId}
        />
      )}
    </div>
  );
}
