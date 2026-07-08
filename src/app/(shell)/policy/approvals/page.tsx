'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2, ChevronRight, Clock, AlertTriangle,
  ShieldCheck, Zap, ArrowUpDown, Filter,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useRole } from '@/hooks/useRole';
import { useProposalConfigStore } from '@/stores/proposalConfigStore';
import { usePricingBypassStore } from '@/stores/pricingBypassStore';
import { useShortfallStore } from '@/stores/shortfallStore';
import { useWaiverStore } from '@/stores/waiverStore';
import { useDeviationStore } from '@/stores/deviationStore';
import type { DeviationKind } from '@/stores/deviationStore';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

// ─── Types ────────────────────────────────────────────────────────────────────

type ProposalStatus =
  | 'INITIATED' | 'UNDER_PROCESSING' | 'READY_TO_ISSUE' | 'ISSUED'
  | 'COMPLETED' | 'WITHDRAWN' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

interface ProposalSummary {
  proposalId: string;
  employerName: string;
  status: ProposalStatus;
  createdAt: string;
  slaDate?: string;
}

type ApprovalType =
  | 'DEAL_SETUP'
  | 'PRICING_BYPASS'
  | 'PROCEED_SHORTFALL'
  | 'REQUIREMENT_WAIVER'
  | 'MEMBER_DEVIATION'
  | 'MINT_HANDOFF';

type ApprovalTier = 'HIGH_STAKES' | 'ROUTINE';

interface ApprovalRow {
  id: string;
  type: ApprovalType;
  tier: ApprovalTier;
  proposalId: string;
  proposalName: string;
  contextSummary: string;
  memberRef?: string;
  memberName?: string;
  makerName: string;
  makerRole: string;
  requestedAt: string;
  navPath: string;
  isSelf: boolean;
}

// ─── Config ───────────────────────────────────────────────────────────────────

const TYPE_CFG: Record<ApprovalType, { label: string; cls: string }> = {
  DEAL_SETUP:        { label: 'Deal Setup Sign-off', cls: 'bg-slate-100 text-slate-700 border-slate-200'          },
  PRICING_BYPASS:    { label: 'Pricing Bypass',      cls: 'bg-amber-100 text-amber-800 border-amber-200'          },
  PROCEED_SHORTFALL: { label: 'Shortfall Proceed',   cls: 'bg-orange-100 text-orange-800 border-orange-200'       },
  REQUIREMENT_WAIVER:{ label: 'Requirement Waiver',  cls: 'bg-blue-100 text-blue-800 border-blue-200'             },
  MEMBER_DEVIATION:  { label: 'Member Deviation',    cls: 'bg-violet-100 text-violet-800 border-violet-200'       },
  MINT_HANDOFF:      { label: 'Mint & Handoff',      cls: 'bg-emerald-100 text-emerald-800 border-emerald-200'    },
};

const TIER_BORDER: Record<ApprovalTier, string> = {
  HIGH_STAKES: 'border-l-amber-400',
  ROUTINE:     'border-l-slate-300',
};

const DEV_KIND_LABELS: Record<DeviationKind, string> = {
  BENEFIT_EXCLUSION:       'Benefit exclusion',
  RIDER_REMOVED:           'Rider removed',
  SUM_CAPPED:              'Sum capped',
  CLAIM_CAUSE_SUPPRESSION: 'Claim cause suppressed',
  WAITING_PERIOD:          'Waiting period',
  DEDUCTIBLE:              'Deductible',
  COPAY:                   'Copay',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0,
  }).format(n);
}

function relAge(iso: string): { label: string; isOverdue: boolean } {
  const ms = Date.now() - new Date(iso).getTime();
  const h  = Math.floor(ms / 3_600_000);
  const d  = Math.floor(h / 24);
  const label = h < 1 ? 'just now' : h < 24 ? `${h}h ago` : `${d}d ago`;
  return { label, isOverdue: h > 48 };
}

const ROLE_DISPLAY: Record<string, string> = {
  SALES: 'Sales', UNDERWRITER: 'Underwriter', ACTUARY: 'Actuary', ACTUARIAL: 'Actuary',
  OPS: 'Ops', SENIOR_OPS: 'Senior Ops', OPS_MEMBER: 'Ops (Member)',
  MEDICAL_OPS: 'Medical Ops', UW_MANAGER: 'UW Manager', ADMIN: 'Admin',
};
function fmtRole(r: string) { return ROLE_DISPLAY[r] ?? r; }

function truncate(str: string, maxLen: number) {
  return str.length <= maxLen ? str : str.slice(0, maxLen - 1) + '\u2026';
}

function sortRows(rows: ApprovalRow[], mode: 'priority' | 'age'): ApprovalRow[] {
  const tierOrder = (r: ApprovalRow) =>
    r.type === 'MINT_HANDOFF' ? 0 : r.tier === 'HIGH_STAKES' ? 1 : 2;
  return [...rows].sort((a, b) => {
    if (mode === 'priority') {
      const ta = tierOrder(a);
      const tb = tierOrder(b);
      if (ta !== tb) return ta - tb;
    }
    // Within tier (or in age-only mode): oldest first
    return new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime();
  });
}

// ─── Action type chip ─────────────────────────────────────────────────────────

function ActionTypeChip({ type }: { type: ApprovalType }) {
  const { label, cls } = TYPE_CFG[type];
  return (
    <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap', cls)}>
      {type === 'MINT_HANDOFF' && <Zap className="size-2.5 mr-0.5 shrink-0" />}
      {label}
    </span>
  );
}

// ─── Summary strip ────────────────────────────────────────────────────────────

function SummaryStrip({ total, highStakes, overdue }: { total: number; highStakes: number; overdue: number }) {
  return (
    <div className="flex items-center gap-4 px-1 text-xs text-muted-foreground">
      <span className="font-medium text-foreground">{total} pending</span>
      {highStakes > 0 && (
        <span className="flex items-center gap-1 text-amber-700 font-medium">
          <ShieldCheck className="size-3" />{highStakes} high-stakes
        </span>
      )}
      {overdue > 0 && (
        <span className="flex items-center gap-1 text-red-600 font-medium">
          <AlertTriangle className="size-3" />{overdue} overdue
        </span>
      )}
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3">
      <div className="flex items-center justify-center size-12 rounded-full bg-green-50 border border-green-200">
        <CheckCircle2 className="size-6 text-green-600" />
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-foreground">All clear — no pending approvals</p>
        <p className="text-xs text-muted-foreground mt-1 max-w-xs">
          Every submission has been decided. New items will appear here as they come in.
        </p>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ApprovalsPage() {
  const router = useRouter();
  const { role, userId } = useRole();

  // Proposals list — employer names + READY_TO_ISSUE detection
  const [proposalsList, setProposalsList] = useState<ProposalSummary[]>([]);
  useEffect(() => {
    fetch('/api/proposals')
      .then(r => r.ok ? r.json() : [])
      .then((data: unknown) => Array.isArray(data) ? setProposalsList(data as ProposalSummary[]) : null)
      .catch(() => {});
  }, []);

  // Store subscriptions — stable record fields only (no method calls in selectors)
  const configItems    = useProposalConfigStore((s) => s.items);
  const bypassRequests = usePricingBypassStore((s) => s.requests);
  const sfRequests     = useShortfallStore((s) => s.requests);
  const waiverRequests = useWaiverStore((s) => s.requests);
  const devItems       = useDeviationStore((s) => s.items);

  const isSeniorOps = role === 'SENIOR_OPS';
  const isUwManager = role === 'UW_MANAGER';

  // Employer name lookup
  const nameMap = useMemo(() => {
    const m = new Map<string, string>();
    proposalsList.forEach(p => m.set(p.proposalId, p.employerName));
    return m;
  }, [proposalsList]);

  const mintItems = useMemo(
    () => proposalsList.filter(p => p.status === 'READY_TO_ISSUE'),
    [proposalsList],
  );

  // Build unified approval rows
  const allRows = useMemo<ApprovalRow[]>(() => {
    const rows: ApprovalRow[] = [];

    if (isSeniorOps) {
      // ── Deal Setup Sign-offs ──
      Object.values(configItems)
        .filter(i => i.status === 'AWAITING_CHECK')
        .forEach(i => rows.push({
          id:             `config-${i.proposalId}`,
          type:           'DEAL_SETUP',
          tier:           'ROUTINE',
          proposalId:     i.proposalId,
          proposalName:   i.proposalName,
          contextSummary: 'Deal Setup configuration awaiting sign-off',
          makerName:      i.makerName,
          makerRole:      i.makerRole,
          requestedAt:    i.submittedAt,
          navPath:        `/policy/proposals/${i.proposalId}?tab=config`,
          isSelf:         i.makerId === userId,
        }));

      // ── Pricing Bypass ──
      Object.values(bypassRequests)
        .filter(r => r.status === 'PENDING')
        .forEach(r => {
          const ctx = r.mode === 'PER_MEMBER'
            ? `${r.perMemberEntries.length} member${r.perMemberEntries.length !== 1 ? 's' : ''}, per-member estimates \u00b7 ${fmtINR(r.totalBypassAmount)}`
            : `Lump-sum \u00b7 \u201c${truncate(r.lumpSumLabel, 28)}\u201d \u00b7 ${fmtINR(r.totalBypassAmount)}`;
          rows.push({
            id:             `bypass-${r.id}`,
            type:           'PRICING_BYPASS',
            tier:           'HIGH_STAKES',
            proposalId:     r.proposalId,
            proposalName:   nameMap.get(r.proposalId) ?? r.proposalId,
            contextSummary: ctx,
            makerName:      r.makerName,
            makerRole:      r.makerRole,
            requestedAt:    r.requestedAt,
            navPath:        `/policy/proposals/${r.proposalId}?tab=census`,
            isSelf:         r.makerId === userId,
          });
        });

      // ── Proceed on Shortfall ──
      Object.values(sfRequests)
        .filter(r => r.status === 'PENDING')
        .forEach(r => rows.push({
          id:             `sf-${r.id}`,
          type:           'PROCEED_SHORTFALL',
          tier:           'HIGH_STAKES',
          proposalId:     r.proposalId,
          proposalName:   nameMap.get(r.proposalId) ?? r.proposalId,
          contextSummary: `${fmtINR(r.shortfallAmount)} shortfall \u00b7 ${fmtINR(r.receivedAmount)} received`,
          makerName:      r.makerName,
          makerRole:      r.makerRole,
          requestedAt:    r.requestedAt,
          navPath:        `/policy/proposals/${r.proposalId}?tab=funds`,
          isSelf:         r.makerId === userId,
        }));

      // ── Requirement Waivers (non-MEDICAL_EVIDENCE only — BR-PRP-43 routes ME waivers to UW Manager) ──
      Object.values(waiverRequests)
        .filter(r => r.status === 'PENDING' && r.requirementType !== 'MEDICAL_EVIDENCE')
        .forEach(r => {
          const dest = r.scopeType === 'MEMBER' && r.memberRef
            ? `/policy/proposals/${r.proposalId}/members/${r.memberRef}?tab=requirements`
            : `/policy/proposals/${r.proposalId}?tab=requirements`;
          rows.push({
            id:             `waiver-${r.id}`,
            type:           'REQUIREMENT_WAIVER',
            tier:           'ROUTINE',
            proposalId:     r.proposalId,
            proposalName:   nameMap.get(r.proposalId) ?? r.proposalId,
            contextSummary: `${r.requirementLabel}${r.isMintGating ? ' \u00b7 mint-gating' : ''}`,
            memberRef:      r.memberRef,
            memberName:     r.memberName,
            makerName:      r.makerName,
            makerRole:      r.makerRole,
            requestedAt:    r.requestedAt,
            navPath:        dest,
            isSelf:         r.makerId === userId,
          });
        });

      // ── Mint & Handoff ──
      mintItems.forEach(p => rows.push({
        id:             `mint-${p.proposalId}`,
        type:           'MINT_HANDOFF',
        tier:           'HIGH_STAKES',
        proposalId:     p.proposalId,
        proposalName:   p.employerName,
        contextSummary: 'All requirements closed \u2014 ready to mint',
        makerName:      '\u2014',
        makerRole:      '',
        requestedAt:    p.createdAt,
        navPath:        `/policy/proposals/${p.proposalId}?tab=overview`,
        isSelf:         false,
      }));
    }

    if (isUwManager) {
      // ── Member Deviations ──
      Object.values(devItems)
        .filter(i => i.status === 'AWAITING_APPROVAL')
        .forEach(i => rows.push({
          id:             `dev-${i.id}`,
          type:           'MEMBER_DEVIATION',
          tier:           'HIGH_STAKES',
          proposalId:     i.proposalId,
          proposalName:   nameMap.get(i.proposalId) ?? i.proposalId,
          contextSummary: `${DEV_KIND_LABELS[i.kind] ?? i.kind} \u2014 ${truncate(i.newValue, 50)}`,
          memberRef:      i.memberRef,
          memberName:     i.memberName,
          makerName:      i.originatorName,
          makerRole:      i.originatorRole,
          requestedAt:    i.submittedAt,
          navPath:        `/policy/proposals/${i.proposalId}/members/${i.memberRef}?tab=deviation`,
          isSelf:         i.originatorId === userId,
        }));

      // ── Medical Evidence Requirement Waivers (BR-PRP-43) ──
      Object.values(waiverRequests)
        .filter(r => r.status === 'PENDING' && r.requirementType === 'MEDICAL_EVIDENCE')
        .forEach(r => {
          const dest = r.scopeType === 'MEMBER' && r.memberRef
            ? `/policy/proposals/${r.proposalId}/members/${r.memberRef}?tab=requirements`
            : `/policy/proposals/${r.proposalId}?tab=requirements`;
          rows.push({
            id:             `waiver-${r.id}`,
            type:           'REQUIREMENT_WAIVER',
            tier:           'ROUTINE',
            proposalId:     r.proposalId,
            proposalName:   nameMap.get(r.proposalId) ?? r.proposalId,
            contextSummary: `${r.requirementLabel}${r.isMintGating ? ' \u00b7 mint-gating' : ''} \u00b7 Medical Evidence`,
            memberRef:      r.memberRef,
            memberName:     r.memberName,
            makerName:      r.makerName,
            makerRole:      r.makerRole,
            requestedAt:    r.requestedAt,
            navPath:        dest,
            isSelf:         r.makerId === userId,
          });
        });
    }

    return rows;
  }, [
    isSeniorOps, isUwManager,
    configItems, bypassRequests, sfRequests, waiverRequests, devItems, mintItems,
    nameMap, userId,
  ]);

  // Filters & sort
  const [typeFilter, setTypeFilter] = useState<ApprovalType | 'ALL'>('ALL');
  const [sortMode,   setSortMode]   = useState<'priority' | 'age'>('priority');

  const filtered = useMemo(() => {
    const base = typeFilter === 'ALL' ? allRows : allRows.filter(r => r.type === typeFilter);
    return sortRows(base, sortMode);
  }, [allRows, typeFilter, sortMode]);

  // Summary stats (derived from full unfiltered set)
  const stats = useMemo(() => ({
    total:      allRows.length,
    highStakes: allRows.filter(r => r.tier === 'HIGH_STAKES').length,
    overdue:    allRows.filter(r => relAge(r.requestedAt).isOverdue).length,
  }), [allRows]);

  // Type options visible to this role
  const visibleTypes = useMemo<ApprovalType[]>(() => {
    if (isSeniorOps) return ['DEAL_SETUP', 'PRICING_BYPASS', 'PROCEED_SHORTFALL', 'REQUIREMENT_WAIVER', 'MINT_HANDOFF'];
    if (isUwManager) return ['MEMBER_DEVIATION', 'REQUIREMENT_WAIVER'];
    return [];
  }, [isSeniorOps, isUwManager]);

  return (
    <div className="flex flex-col h-full min-h-0">
      <PageHeader
        title="Approvals"
        subtitle="Pending sign-offs assigned to your role"
      />

      <div className="flex flex-col gap-3 px-4 pb-6 flex-1 min-h-0">

        {/* ── Summary strip + controls ───────────────────────────────────── */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <SummaryStrip
            total={stats.total}
            highStakes={stats.highStakes}
            overdue={stats.overdue}
          />
          {visibleTypes.length > 0 && (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                <Filter className="size-3.5 text-muted-foreground/60 shrink-0" />
                <Select
                  value={typeFilter}
                  onValueChange={(v) => setTypeFilter(v as ApprovalType | 'ALL')}
                >
                  <SelectTrigger className="h-7 text-xs w-[170px]">
                    <SelectValue placeholder="All types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL" className="text-xs">All types</SelectItem>
                    {visibleTypes.map(t => (
                      <SelectItem key={t} value={t} className="text-xs">
                        {TYPE_CFG[t].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="size-3.5 text-muted-foreground/60 shrink-0" />
                <Select
                  value={sortMode}
                  onValueChange={(v) => setSortMode(v as 'priority' | 'age')}
                >
                  <SelectTrigger className="h-7 text-xs w-[155px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="priority" className="text-xs">Priority first</SelectItem>
                    <SelectItem value="age"      className="text-xs">Age (oldest first)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </div>

        {/* ── Table ─────────────────────────────────────────────────────── */}
        {filtered.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="rounded-xl border border-border overflow-hidden flex-1">
            <div className="overflow-auto h-full">
              <Table className="text-xs table-fixed w-full">
                <TableHeader className="sticky top-0 z-10 bg-muted/80 backdrop-blur-sm">
                  <TableRow className="h-8 border-b border-border hover:bg-transparent">
                    <TableHead className="w-[22%] pl-4 py-0 font-semibold text-[11px] uppercase tracking-wide text-muted-foreground">Proposal</TableHead>
                    <TableHead className="w-[14%] py-0 font-semibold text-[11px] uppercase tracking-wide text-muted-foreground">Action Type</TableHead>
                    <TableHead className="w-[26%] py-0 font-semibold text-[11px] uppercase tracking-wide text-muted-foreground">Context</TableHead>
                    <TableHead className="w-[12%] py-0 font-semibold text-[11px] uppercase tracking-wide text-muted-foreground">Member</TableHead>
                    <TableHead className="w-[13%] py-0 font-semibold text-[11px] uppercase tracking-wide text-muted-foreground">Maker</TableHead>
                    <TableHead className="w-[10%] py-0 font-semibold text-[11px] uppercase tracking-wide text-muted-foreground">Age</TableHead>
                    <TableHead className="w-[3%] py-0" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((row) => {
                    const { label: ageLabel, isOverdue } = relAge(row.requestedAt);
                    return (
                      <TableRow
                        key={row.id}
                        className={cn(
                          'h-8 border-b border-border/40 last:border-0',
                          'border-l-2 cursor-pointer transition-colors',
                          TIER_BORDER[row.tier],
                          row.isSelf
                            ? 'opacity-60 hover:opacity-80 hover:bg-muted/20'
                            : 'hover:bg-muted/30',
                        )}
                        title={row.isSelf ? 'You submitted this — a different approver must decide' : undefined}
                        onClick={() => router.push(row.navPath)}
                      >
                        {/* Proposal */}
                        <TableCell className="pl-3 pr-2 py-0">
                          <p className="font-medium text-foreground truncate leading-none">{row.proposalName}</p>
                          <p className="font-mono text-[9px] text-muted-foreground/70 mt-0.5 leading-none">{row.proposalId}</p>
                        </TableCell>

                        {/* Action Type */}
                        <TableCell className="px-2 py-0">
                          <ActionTypeChip type={row.type} />
                        </TableCell>

                        {/* Context */}
                        <TableCell className="px-2 py-0">
                          <p className="truncate text-muted-foreground leading-none">{row.contextSummary}</p>
                        </TableCell>

                        {/* Member */}
                        <TableCell className="px-2 py-0">
                          {row.memberRef ? (
                            <div>
                              <p className="font-medium text-foreground truncate leading-none">{row.memberName}</p>
                              <p className="font-mono text-[9px] text-muted-foreground/70 mt-0.5 leading-none">{row.memberRef}</p>
                            </div>
                          ) : (
                            <span className="text-muted-foreground/40">&mdash;</span>
                          )}
                        </TableCell>

                        {/* Maker */}
                        <TableCell className="px-2 py-0">
                          <p className="font-medium text-foreground truncate leading-none">{row.makerName}</p>
                          {row.makerRole && (
                            <p className="text-[9px] text-muted-foreground/70 mt-0.5 leading-none truncate">{fmtRole(row.makerRole)}</p>
                          )}
                        </TableCell>

                        {/* Age */}
                        <TableCell className="px-2 py-0">
                          <span className={cn(
                            'inline-flex items-center gap-0.5 text-[10px] font-medium',
                            isOverdue ? 'text-red-600' : 'text-muted-foreground',
                          )}>
                            {isOverdue && <AlertTriangle className="size-2.5 shrink-0" />}
                            {ageLabel}
                          </span>
                        </TableCell>

                        {/* Arrow */}
                        <TableCell className="px-1 py-0 text-right">
                          <ChevronRight className="size-3 text-muted-foreground/30 inline-block" />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
