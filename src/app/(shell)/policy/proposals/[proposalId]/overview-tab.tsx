'use client';

import { useState, useEffect } from 'react';
import {
  CheckCircle2, XCircle, CircleX, AlertTriangle, Clock, Loader2,
  FileCheck2, Ban, ShieldCheck, Circle, RotateCcw,
  FileText, Upload, Users, CreditCard, ChevronRight,
  ArrowRight, ClipboardList, Compass, Settings2, User, Cpu, Building2, Receipt,
} from 'lucide-react';
import type { EntryPathHint } from '@/stores/proposalEntryStore';

export type { EntryPathHint };
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { useConsentDraft } from './config-tab';
import type { RequiredDocItem } from './documents-tab';

// ─── Types ────────────────────────────────────────────────────────────────────

type RequirementStatus =
  | 'BLOCKED' | 'OPEN' | 'IN_PROGRESS' | 'EVIDENCE_SUBMITTED'
  | 'APPROVED' | 'WAIVED' | 'CLOSED' | 'CANCELLED';

type ProposalStatus =
  | 'INITIATED' | 'UNDER_PROCESSING' | 'READY_TO_ISSUE' | 'ISSUED'
  | 'COMPLETED' | 'WITHDRAWN' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

export type TabKey =
  | 'overview' | 'snapshot' | 'config' | 'requirements' | 'census'
  | 'funds' | 'documents' | 'parties' | 'history' | 'declarations' | 'invoice';

export interface RequirementRow {
  id: string;
  typeKey: string;
  label: string;
  status: RequirementStatus;
  dependsOn?: string;
  lastComputedAt: string;
  hadRegression?: boolean;
  // Extended fields for the Requirements worklist
  isMintGating?: boolean;
  assignee?: string;
  openedAt?: string;
  slaDate?: string;
}

export interface AuditEntry {
  id: string;
  eventType: string;
  actor: string;
  ts: string;
  note: string;
}

export interface DomainSummary {
  requirements: { open: number; total: number };
  census:       { priced: number; total: number; withinFcl?: number; aboveFcl?: number; routeBar?: { stp: number; nstp: number; refer: number; repair: number; rejected: number } };
  funds:        { billed: number | null; received: number | null; floatBalance?: number };
  documents:    { collected: number; required: number };
  parties:      { signersDesignated: number; snapshotFrozen: boolean; kycStatus?: 'VERIFIED' | 'PENDING' | 'LAPSED'; sanctionStatus?: 'CLEAN' | 'POTENTIAL' | 'CONFIRMED'; vanStatus?: 'ADDED' | 'PENDING' | 'NOT_ADDED' };
  deal:         { schemeFamily: string; planCount: number; configLocked: boolean; consentSigned: boolean };
}

export interface ProposalDetailShape {
  proposalId: string;
  status: ProposalStatus;
  mintReadiness: { closed: number; total: number };
  memberDrain: { resolved: number; total: number } | null;
  memberDrainIsStalled?: boolean;
  requirements: RequirementRow[];
  auditLog: AuditEntry[];
  domain: DomainSummary;
  completionSummary?: {
    policyRef: string;
    totalCensus: number;
    /** Members who resolved under full cover within the policy. */
    resolved: number;
    /** Resolved but at base sum-assured (reduced cover). */
    resolvedAtBase: number;
    /** Medically or otherwise rejected. */
    rejected: number;
    /** Failed other checks. */
    failed: number;
    completedAt: string;
  };
  quoteId?: string;
  quoteSnapshot?: { versionId: string; lives: number; planCount: number; quotedPremium?: number };
  documentsTab?: { requiredPack: RequiredDocItem[]; documents: unknown[] };
  employerName?: string;
  policyPeriod?: { from: string; to: string };
  broker?: string;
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
  if (d < 30) return `${d}d ago`;
  return `${Math.floor(d / 30)}mo ago`;
}

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

// ─── Requirement status config ────────────────────────────────────────────────

type ReqCfg = {
  label: string;
  Icon: React.FC<{ className?: string }>;
  iconCls: string;
  chipCls: string;
  counts: boolean;   // counts toward mint closure
};

const REQ_STATUS: Record<RequirementStatus, ReqCfg> = {
  BLOCKED:            { label: 'Blocked',            Icon: XCircle,      iconCls: 'text-red-500',             chipCls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border',                 counts: false },
  OPEN:               { label: 'Open',               Icon: Circle,       iconCls: 'text-muted-foreground',    chipCls: 'bg-muted text-muted-foreground border-border',          counts: false },
  IN_PROGRESS:        { label: 'In Progress',        Icon: Clock,        iconCls: 'text-amber-500',           chipCls: 'bg-warning-subtle text-warning-emphasis border-warning-border',           counts: false },
  EVIDENCE_SUBMITTED: { label: 'Evidence Submitted', Icon: FileText,     iconCls: 'text-blue-500',            chipCls: 'bg-info-subtle text-info-emphasis border-info-border',              counts: false },
  APPROVED:           { label: 'Approved',           Icon: CheckCircle2, iconCls: 'text-teal-500',            chipCls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border',              counts: false },
  WAIVED:             { label: 'Waived',             Icon: ShieldCheck,  iconCls: 'text-violet-500',          chipCls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border',        counts: true  },
  CLOSED:             { label: 'Closed',             Icon: CheckCircle2, iconCls: 'text-green-500',           chipCls: 'bg-success-subtle text-success-emphasis border-success-border',           counts: true  },
  CANCELLED:          { label: 'Cancelled',          Icon: Ban,          iconCls: 'text-muted-foreground/40', chipCls: 'bg-muted/50 text-muted-foreground/50 border-border/30', counts: false },
};

// ─── Audit event helpers ──────────────────────────────────────────────────────

function auditIcon(eventType: string): React.FC<{ className?: string }> {
  const map: Record<string, React.FC<{ className?: string }>> = {
    PROPOSAL_INITIATED:       FileText,
    PROPOSAL_WITHDRAWN:       XCircle,
    PROPOSAL_EXPIRED:         AlertTriangle,
    REQUIREMENT_CLOSED:       CheckCircle2,
    REQUIREMENT_OPENED:       Circle,
    REQUIREMENT_IN_PROGRESS:  Clock,
    REQUIREMENT_REGRESSION:   RotateCcw,
    FUNDS_CONFIRMED:          CreditCard,
    POLICY_ISSUED:            FileCheck2,
    DOCUMENT_UPLOADED:        Upload,
    SIGNATORY_COMPLETED:      Users,
    ENTRY_PATH_SET:           Compass,
  };
  return map[eventType] ?? FileText;
}

function auditIconCls(eventType: string): string {
  if (eventType === 'REQUIREMENT_CLOSED' || eventType === 'POLICY_ISSUED' || eventType === 'SIGNATORY_COMPLETED')
    return 'text-green-600';
  if (eventType === 'REQUIREMENT_REGRESSION' || eventType === 'PROPOSAL_WITHDRAWN' || eventType === 'PROPOSAL_EXPIRED')
    return 'text-red-600';
  if (eventType === 'REQUIREMENT_IN_PROGRESS' || eventType === 'FUNDS_CONFIRMED')
    return 'text-amber-600';
  if (eventType === 'PROPOSAL_INITIATED')
    return 'text-blue-600';
  if (eventType === 'ENTRY_PATH_SET')
    return 'text-violet-600';
  return 'text-muted-foreground';
}

// ─── Quote Snapshot strip ───────────────────────────────────────────────────

function QuoteSnapshotStrip({
  proposal, onSwitchTab,
}: {
  proposal: ProposalDetailShape;
  onSwitchTab: (tab: TabKey) => void;
}) {
  const { funds } = proposal.domain;
  const qs = proposal.quoteSnapshot;
  const versionLabel = qs?.versionId
    ? (qs.versionId.match(/-V0*(\d+)$/)?.[1] != null
        ? `Version ${parseInt(qs.versionId.match(/-V0*(\d+)$/)![1], 10)}`
        : qs.versionId)
    : undefined;
  const meta = [
    versionLabel,
    qs ? `${qs.lives.toLocaleString()} lives` : undefined,
    qs ? `${qs.planCount} plan${qs.planCount !== 1 ? 's' : ''}` : undefined,
    qs?.quotedPremium != null ? fmtINR(qs.quotedPremium) : undefined,
  ].filter(Boolean).join(' · ');
  return (
    <button
      type="button"
      onClick={() => onSwitchTab('snapshot')}
      className="group w-full rounded-xl border border-border/40 px-4 py-3 flex items-center gap-3 text-body-sm text-muted-foreground bg-muted/50 hover:bg-muted/70 transition-colors text-left"
    >
        <FileText className="size-3.5 shrink-0 opacity-50" aria-hidden="true" />
        <span className="flex-1 min-w-0">
          <span className="font-medium text-foreground text-body-sm">{proposal.quoteId ?? 'Quote Snapshot'}</span>
          {meta && <><span className="mx-1.5 text-border">·</span>{meta}</>}
        </span>
        <span className="inline-flex items-center gap-1 text-caption font-medium text-muted-foreground group-hover:text-foreground transition-colors shrink-0">
          Quote Details <ArrowRight className="size-3" />
        </span>
    </button>
  );
}

// ─── Panel: Payment + Census summary (always visible) ────────────────────────

function PaymentCensusSummary({
  domain, proposalId, quoteSnapshot, onGoToConfig, onGoToPayments, onGoToCensus,
}: {
  domain: DomainSummary;
  proposalId: string;
  quoteSnapshot?: { versionId: string; lives: number; planCount: number; quotedPremium?: number };
  onGoToConfig: () => void;
  onGoToPayments: () => void;
  onGoToCensus: () => void;
}) {
  const hasFunds   = domain.funds.billed != null;
  const hasCensus  = domain.census.total > 0;

  const gap = hasFunds && domain.funds.received != null
    ? domain.funds.billed! - domain.funds.received
    : null;

  // Use live consent draft if available; fall back to domain snapshot
  const liveDraft = useConsentDraft(proposalId);
  const { deal } = domain;
  const hasDeal = deal.planCount > 0 || deal.schemeFamily !== '—';

  const configLocked  = liveDraft ? (liveDraft.phase !== 'OPEN') : deal.configLocked;
  const consentSigned = liveDraft
    ? liveDraft.localDecls.length > 0 && liveDraft.localDecls.every(d => !!d.acceptedBy)
    : deal.consentSigned;

  return (
    <div className="grid grid-cols-3 gap-3">

      {/* ── Deal Setup tile ───────────────────────────────────── */}
      <button
        type="button"
        onClick={onGoToConfig}
        className="flex flex-col rounded-xl overflow-hidden border border-border/40 text-left transition-all hover:bg-muted/10"
      >
        <div className={cn('flex flex-col gap-3 bg-card p-4 flex-1', hasDeal && 'border-b border-border/40')}>
          <div className="flex items-center justify-between min-h-[28px]">
            <div className="flex items-center gap-2">
              <Settings2 className={cn('size-4', hasDeal ? 'text-foreground/60' : 'text-muted-foreground')} />
              <p className="text-body font-semibold text-foreground">Proposal Setup</p>
            </div>
            {hasDeal && (
              !configLocked ? (
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onGoToConfig(); }}
                  className="gap-1.5 h-7 text-body-sm shrink-0"
                >
                  Complete Setup <ArrowRight className="size-3.5" />
                </Button>
              ) : (
                <span className={cn(
                  'text-caption-sm font-medium px-1.5 py-0.5 rounded border',
                  consentSigned
                    ? 'bg-success-subtle text-success-emphasis border-success-border'
                    : 'bg-warning-subtle text-warning-emphasis border-warning-border',
                )}>
                  {consentSigned ? 'Approved' : 'Awaiting Approval'}
                </span>
              )
            )}
          </div>

          {hasDeal ? (
            <div className="flex flex-col gap-1">
              <p className="text-heading-sm font-bold tabular-nums text-foreground leading-none">{deal.schemeFamily}</p>
              <p className="text-caption text-muted-foreground">
                {deal.planCount} plan{deal.planCount !== 1 ? 's' : ''} configured
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <p className="text-body-sm font-semibold text-foreground">Config not started</p>
              <p className="text-caption text-muted-foreground leading-snug">
                Set scheme, plans and signatories to proceed.
              </p>
            </div>
          )}
        </div>
        {hasDeal && (
          <div className="flex items-center min-h-[42px]">
            {([
              { label: 'Deal Setup',    value: configLocked ? 'Frozen'     : 'Not frozen', muted: !configLocked },
              { label: 'Signatories',   value: consentSigned ? `Frozen (${deal.planCount})` : 'Not frozen', muted: !consentSigned },
            ] as const).map((m, i, arr) => (
              <div key={m.label} className={cn('flex flex-col items-center flex-1 bg-muted/20 py-1.5', i < arr.length - 1 && 'border-r border-border/40')}>
                <span className={cn('text-caption font-semibold tabular-nums', m.muted ? 'text-muted-foreground' : 'text-foreground')}>{m.value}</span>
                <span className="text-micro text-muted-foreground uppercase tracking-wide">{m.label}</span>
              </div>
            ))}
          </div>
        )}
      </button>

      {/* ── Payment tile ─────────────────────────────────────── */}
      <button
        type="button"
        onClick={onGoToPayments}
        className="flex flex-col rounded-xl overflow-hidden border border-border/40 text-left transition-all hover:bg-muted/10"
      >
        <div className={cn('flex flex-col gap-3 bg-card p-4 border-b border-border/40 flex-1')}>
          <div className="flex items-center justify-between min-h-[28px]">
            <div className="flex items-center gap-2">
              <CreditCard className={cn('size-4', hasFunds ? 'text-foreground/60' : 'text-muted-foreground')} />
              <p className="text-body font-semibold text-foreground">Funds</p>
            </div>
            {(() => {
              const received = domain.funds.received ?? 0;
              const billed   = domain.funds.billed   ?? 0;
              const allReceived = billed > 0 && received >= billed;
              const anyReceived = received > 0;
              if (!anyReceived) {
                return (
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onGoToPayments(); }}
                    className="gap-1.5 h-7 text-body-sm shrink-0"
                  >
                    Raise Invoice <ArrowRight className="size-3.5" />
                  </Button>
                );
              }
              const cls   = allReceived ? 'bg-success-subtle text-success-emphasis border-success-border'
                          : 'bg-warning-subtle text-warning-emphasis border-warning-border';
              const label = allReceived ? 'Received' : 'In Progress';
              return (
                <span className={cn('text-caption-sm font-medium px-1.5 py-0.5 rounded border', cls)}>
                  {label}
                </span>
              );
            })()}
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-heading-sm font-bold tabular-nums text-foreground leading-none">
              {hasFunds && domain.funds.billed != null
                ? fmtINR(domain.funds.billed!)
                : <span className="text-muted-foreground">{quoteSnapshot?.quotedPremium != null ? fmtINR(quoteSnapshot.quotedPremium) : '—'}</span>
              }
            </p>
            <p className="text-caption text-muted-foreground">
              {hasFunds ? <>Billed Premium</> : 'Quoted Premium'}
            </p>
          </div>
        </div>
        <div className="flex items-center min-h-[42px]">
          {[
            { label: 'Float',       value: domain.funds.floatBalance != null && domain.funds.floatBalance > 0 ? fmtINR(domain.funds.floatBalance) : '—', muted: !(domain.funds.floatBalance != null && domain.funds.floatBalance > 0) },
            { label: 'Received',    value: hasFunds && domain.funds.received != null ? fmtINR(domain.funds.received) : '—', muted: !(hasFunds && domain.funds.received != null) },
            { label: 'Outstanding', value: gap != null && gap > 0 ? fmtINR(gap) : '—', highlight: gap != null && gap > 0, muted: !(gap != null && gap > 0) },
          ].map((m, i, arr) => (
            <div key={m.label} className={cn('flex flex-col items-center flex-1 bg-muted/20 py-1.5', i < arr.length - 1 && 'border-r border-border/40')}>
              <span className={cn('text-caption font-semibold tabular-nums', m.highlight ? 'text-amber-600' : (m as {muted?: boolean}).muted ? 'text-muted-foreground' : 'text-foreground')}>
                {m.value}
              </span>
              <span className="text-micro text-muted-foreground uppercase tracking-wide">{m.label}</span>
            </div>
          ))}
        </div>
      </button>

      {/* ── Census tile ──────────────────────────────────────── */}
      <button
        type="button"
        onClick={onGoToCensus}
        className="flex flex-col rounded-xl overflow-hidden border border-border/40 text-left transition-all hover:bg-muted/10"
      >
      <div className="flex flex-col gap-3 bg-card p-4 border-b border-border/40 flex-1">
        <div className="flex items-center justify-between min-h-[28px]">
          <div className="flex items-center gap-2">
            <Upload className={cn('size-4', hasCensus ? 'text-foreground/60' : 'text-muted-foreground')} />
            <p className="text-body font-semibold text-foreground">Census</p>
          </div>
          {(() => {
              const rb = domain.census.routeBar;
              // "Priced" if all lives resolved, OR if nothing is pending UW review / repair
              // (rejected lives are terminal — they don't block completion)
              const allPriced = hasCensus && domain.census.total > 0 && (
                domain.census.priced === domain.census.total ||
                (rb != null && rb.refer === 0 && rb.repair === 0)
              );
              if (!hasCensus) {
                return (
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onGoToCensus(); }}
                    className="gap-1.5 h-7 text-body-sm shrink-0"
                  >
                    <Upload className="size-3.5" /> Upload Census
                  </Button>
                );
              }
              const cls   = allPriced ? 'bg-success-subtle text-success-emphasis border-success-border'
                          : 'bg-warning-subtle text-warning-emphasis border-warning-border';
              const label = allPriced ? 'Priced' : 'In Progress';
              return (
                <span className={cn('text-caption-sm font-medium px-1.5 py-0.5 rounded border', cls)}>
                  {label}
                </span>
              );
            })()}
        </div>

        {hasCensus ? (() => {
          const { total, priced, withinFcl, aboveFcl } = domain.census;
          const pending = total - priced;

          return (
            <>
              <div className="flex flex-col gap-1">
                <p className="text-heading-sm font-bold tabular-nums text-foreground leading-none">
                  {total.toLocaleString()} <span className="text-body font-normal text-muted-foreground">lives</span>
                </p>
              </div>

          {/* Route breakdown bar — same as census tab */}
              {domain.census.routeBar && (() => {
                const rb = domain.census.routeBar!;
                const segs = [
                  { key: 'stp',      count: rb.stp,      cls: 'bg-emerald-500', label: 'STP / Within FCL'       },
                  { key: 'nstp',     count: rb.nstp,     cls: 'bg-teal-500',    label: 'NSTP (resolved)'         },
                  { key: 'refer',    count: rb.refer,    cls: 'bg-orange-400',  label: 'Refer to UW / Above FCL' },
                  { key: 'repair',   count: rb.repair,   cls: 'bg-amber-400',   label: 'Repair / Review'         },
                  { key: 'rejected', count: rb.rejected, cls: 'bg-rose-500',    label: 'Rejected'                },
                ].filter(s => s.count > 0);
                const barTotal = segs.reduce((a, s) => a + s.count, 0);
                return (
                  <div className="flex h-2 w-full gap-0.5">
                    {segs.map(s => (
                      <div
                        key={s.key}
                        className={cn('h-full rounded-full transition-all', s.cls)}
                        style={{ width: `${(s.count / barTotal) * 100}%` }}
                        title={`${s.label}: ${s.count}`}
                      />
                    ))}
                  </div>
                );
              })()}

            </>
          );
        })() : (
          <div className="flex flex-col gap-1.5">
            <p className="text-heading-sm font-bold tabular-nums text-foreground leading-none">
              {quoteSnapshot?.lives != null
                ? <span className="text-muted-foreground">{quoteSnapshot.lives.toLocaleString()} <span className="text-body font-normal">lives</span></span>
                : <span className="text-muted-foreground">—</span>
              }
            </p>
            {quoteSnapshot?.lives != null && (
              <p className="text-caption text-muted-foreground">Quoted headcount</p>
            )}
          </div>
        )}
      </div>
      {(() => {
        const rb = hasCensus ? domain.census.routeBar : null;
        return (
          <div className="flex items-center min-h-[42px]">
            {[
              { label: 'STP',       value: rb ? rb.stp.toLocaleString()      : '—', cls: rb && rb.stp > 0      ? 'text-emerald-600' : 'text-muted-foreground' },
              { label: 'UW Ref',    value: rb ? rb.refer.toLocaleString()    : '—', cls: rb && rb.refer > 0    ? 'text-orange-500'  : 'text-muted-foreground' },
              { label: 'Repair',    value: rb ? rb.repair.toLocaleString()   : '—', cls: rb && rb.repair > 0   ? 'text-amber-600'   : 'text-muted-foreground' },
              { label: 'Rejected',  value: rb ? rb.rejected.toLocaleString() : '—', cls: rb && rb.rejected > 0 ? 'text-red-600'     : 'text-muted-foreground' },
            ].map((m, i, arr) => (
              <div key={m.label} className={cn('flex flex-col items-center flex-1 bg-muted/20 py-1.5', i < arr.length - 1 && 'border-r border-border/40')}>
                <span className={cn('text-caption font-semibold tabular-nums', m.cls)}>
                  {m.value}
                </span>
                <span className="text-micro text-muted-foreground uppercase tracking-wide">{m.label}</span>
              </div>
            ))}
          </div>
        );
      })()}
      </button>

    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

export function OverviewTabSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      {/* Mint gate */}
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-muted/20">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-28" />
        </div>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-border/10 last:border-0">
            <Skeleton className="size-7 rounded-full shrink-0" />
            <Skeleton className="h-3.5 flex-1" />
            <Skeleton className="h-5 w-24 rounded-md shrink-0" />
          </div>
        ))}
      </div>
      {/* Member drain */}
      <Skeleton className="h-24 w-full rounded-xl" />
      {/* Domain cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-[100px] rounded-xl" />
        ))}
      </div>
      {/* Audit */}
      <div className="rounded-xl border border-border/40 p-4">
        <Skeleton className="h-4 w-32 mb-4" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex gap-3 mb-3 last:mb-0">
            <Skeleton className="size-6 rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-2.5 w-28" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Panel: Completion banner ─────────────────────────────────────────────────

type CompletionSummary = NonNullable<ProposalDetailShape['completionSummary']>;

function CompletionBanner({ summary }: { summary: CompletionSummary }) {
  const stats: Array<{ label: string; value: number; cls: string }> = [
    { label: 'Total Census',     value: summary.totalCensus,    cls: 'text-foreground' },
    { label: 'Resolved',         value: summary.resolved,       cls: 'text-success-alt-emphasis' },
    { label: 'Resolved at Base', value: summary.resolvedAtBase, cls: 'text-warning-emphasis'   },
    { label: 'Rejected',         value: summary.rejected,       cls: 'text-destructive-emphasis'     },
    { label: 'Failed',           value: summary.failed,         cls: 'text-red-600'     },
  ];

  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50 overflow-hidden">
      {/* Header row */}
      <div className="flex items-start gap-3 px-5 py-4 border-b border-stone-200">
        <div className="size-8 rounded-full bg-stone-200 flex items-center justify-center shrink-0 mt-0.5">
          <CheckCircle2 className="size-4 text-stone-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-body font-semibold text-stone-800">
            This proposal is complete
          </p>
          <p className="text-body-sm text-stone-600 mt-0.5">
            Every member has reached a final outcome.
          </p>
        </div>
        {/* Policy reference */}
        <div className="shrink-0 flex flex-col items-end gap-0.5">
          <span className="text-caption-sm text-stone-500">Resulting policy</span>
          <span className="font-mono text-body-sm font-semibold text-stone-700 bg-stone-100 border border-stone-200 px-2 py-0.5 rounded">
            {summary.policyRef}
          </span>
        </div>
      </div>
      {/* Breakdown grid */}
      <div className="grid grid-cols-5 divide-x divide-stone-200">
        {stats.map(({ label, value, cls }) => (
          <div key={label} className="px-3 py-3.5 text-center">
            <p className={cn('text-heading font-bold tabular-nums', cls)}>{value.toLocaleString()}</p>
            <p className="text-caption-sm text-stone-500 mt-0.5 leading-tight">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Panel: Regression banner ─────────────────────────────────────────────────

export function RegressionBanner({
  requirement, onSwitchTab,
}: {
  requirement: RequirementRow;
  onSwitchTab: (t: TabKey) => void;
}) {
  return (
    <div className="flex items-start gap-3 px-4 py-3 rounded-xl border border-destructive-border bg-destructive-subtle">
      <AlertTriangle className="size-4 text-red-600 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-body font-semibold text-red-800">
          Mint readiness revoked — a closed requirement has reopened
        </p>
        <p className="text-body-sm text-destructive-emphasis mt-0.5">
          <span className="font-medium">{requirement.label}</span> needs attention again.
          {requirement.dependsOn && (
            <> This has also blocked <span className="font-medium">{requirement.dependsOn}</span>.</>
          )}
        </p>
      </div>
      <button
        onClick={() => onSwitchTab('requirements')}
        className="shrink-0 text-body-sm text-destructive-emphasis font-medium underline underline-offset-2 hover:text-red-900 whitespace-nowrap"
      >
        View in Requirements →
      </button>
    </div>
  );
}

// ─── Panel: Mint-gate checklist ───────────────────────────────────────────────

// Maps mint-gate typeKey → the tab that owns that work
const TAB_FOR_TYPE: Record<string, TabKey> = {
  PROPOSAL_CONFIG:     'config',
  CENSUS_PRICING:      'census',
  FUNDS_RECEIPT:       'funds',
  FUNDS_INITIAL:       'funds',
  SIGNATORIES:         'declarations',
  DOCUMENT_COLLECTION: 'documents',
  KYC_VERIFICATION:    'parties',
  INVOICE:             'invoice',
};

export function MintGateChecklist({
  requirements, onSwitchTab, compact = false,
}: {
  requirements: RequirementRow[];
  onSwitchTab: (t: TabKey) => void;
  compact?: boolean;
}) {
  if (requirements.length === 0) {
    return (
      <div className={cn(compact ? 'px-4 py-8 text-center' : 'rounded-xl border border-border/40 px-4 py-10 text-center')}>
        <p className="text-body text-muted-foreground">No requirements have been raised yet.</p>
      </div>
    );
  }

  const latestCompute = requirements.reduce(
    (acc, r) => (new Date(r.lastComputedAt) > new Date(acc) ? r.lastComputedAt : acc),
    requirements[0].lastComputedAt,
  );

  const closedCount = requirements.filter((r) => REQ_STATUS[r.status].counts).length;
  const totalCount  = requirements.length;
  const waivedCount = requirements.filter((r) => r.status === 'WAIVED').length;

  const rows = (
    <div className="divide-y divide-border/20">
      {requirements.map((req) => {
        const cfg          = REQ_STATUS[req.status];
        const Icon         = cfg.Icon;
        const isActionable = req.status === 'OPEN' || req.status === 'BLOCKED' || req.status === 'IN_PROGRESS';
          const destTab      = TAB_FOR_TYPE[req.typeKey] ?? 'requirements';

          return (
            <div
              key={req.id}
              className={cn(
                'flex items-center gap-3 px-4 py-2.5 transition-colors',
                isActionable && 'hover:bg-muted/30 cursor-pointer',
                req.status === 'CANCELLED' && 'opacity-40',
              )}
              onClick={isActionable ? () => onSwitchTab(destTab) : undefined}
              role={isActionable ? 'button' : undefined}
              tabIndex={isActionable ? 0 : undefined}
              onKeyDown={isActionable ? (e) => { if (e.key === 'Enter') onSwitchTab(destTab); } : undefined}
          >
            <div className="size-7 rounded-full bg-muted/40 flex items-center justify-center shrink-0">
              <Icon className={cn('size-3.5', cfg.iconCls)} />
            </div>
            <div className="flex-1 min-w-0">
              <p className={cn(
                'text-body font-medium',
                req.status === 'CANCELLED' ? 'line-through text-muted-foreground' : 'text-foreground',
              )}>
                {req.label}
              </p>
              {req.status === 'BLOCKED' && req.dependsOn && (
                <p className="text-body-sm text-muted-foreground mt-0.5">
                  Blocked on: <span className="font-medium text-foreground">{req.dependsOn}</span>
                </p>
              )}
              {req.hadRegression && req.status !== 'CLOSED' && (
                <p className="flex items-center gap-1 text-caption-sm text-red-600 mt-0.5">
                  <RotateCcw className="size-2.5" />
                  Previously closed — reopened
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={cn(
                'inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-caption-sm font-medium',
                cfg.chipCls,
              )}>
                <Icon className="size-2.5" />
                {cfg.label}
              </span>
              {!compact && (
                <span className="text-caption-sm text-muted-foreground tabular-nums hidden sm:inline">
                  {relTime(req.lastComputedAt)}
                </span>
              )}
              {isActionable && (
                <ChevronRight className="size-3.5 text-muted-foreground" />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  if (compact) {
    return (
      <>
        <div className="px-4 py-2 border-b border-border/20 bg-muted/10 flex items-center justify-between">
          <span className="text-caption-sm text-muted-foreground">
            Last computed {relTime(latestCompute)}
          </span>
          {waivedCount > 0 && (
            <span className="text-caption-sm text-violet-600 font-medium">
              {waivedCount} waived
            </span>
          )}
        </div>
        {rows}
      </>
    );
  }

  const STANDARD_TYPES: { typeKey: string; label: string }[] = [
    { typeKey: 'PROPOSAL_CONFIG',     label: 'Proposal Setup' },
    { typeKey: 'CENSUS_PRICING',      label: 'Census & Pricing' },
    { typeKey: 'FUNDS_RECEIPT',       label: 'Funds Realized' },
    { typeKey: 'DOCUMENT_COLLECTION', label: 'Document Collection' },
    { typeKey: 'KYC_VERIFICATION',    label: 'KYC & AML Verification' },
    { typeKey: 'SIGNATORIES',         label: 'Signatories & Consent' },
    { typeKey: 'INVOICE',             label: 'Invoice' },
  ];

  // Fill in any missing standard requirements as "not started" placeholders
  const reqByType = new Map(requirements.map(r => [r.typeKey, r]));
  const displayReqs = STANDARD_TYPES.map(({ typeKey, label }) =>
    reqByType.get(typeKey) ?? {
      id: typeKey, typeKey, label, status: 'OPEN' as const,
      isMintGating: true, hadRegression: false, lastComputedAt: new Date().toISOString(),
    }
  );

  return (
    <>
      {/* Cards grid */}
      <div className="p-3 grid grid-cols-7 gap-2">
        {displayReqs.map((req) => {
          const cfg          = REQ_STATUS[req.status];
          const Icon         = cfg.Icon;
          const isDone       = cfg.counts;
          const isBlocked    = req.status === 'BLOCKED';
          const isInProgress = req.status === 'IN_PROGRESS';
          const isCancelled  = req.status === 'CANCELLED';
          const isActionable = req.status === 'OPEN' || req.status === 'BLOCKED' || req.status === 'IN_PROGRESS';
          const destTab      = TAB_FOR_TYPE[req.typeKey] ?? 'requirements';

          return (
            <div
              key={req.id}
              className={cn(
                'flex flex-col gap-2 rounded-lg border p-3 transition-colors cursor-pointer',
                isDone        ? 'border-success-alt-border bg-success-alt-subtle/40 hover:bg-emerald-100/60'
                : isBlocked   ? 'border-destructive-border bg-destructive-subtle/40 hover:bg-red-100/60'
                : isInProgress ? 'border-warning-border bg-warning-subtle/40 hover:bg-amber-100/60'
                : 'border-border/40 bg-muted/20 hover:bg-muted/40',
                isCancelled   && 'opacity-40',
              )}
              onClick={() => onSwitchTab(destTab)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter') onSwitchTab(destTab); }}
            >
              <div className={cn(
                'size-7 rounded-full flex items-center justify-center',
                isDone        ? 'bg-emerald-100 text-emerald-600'
                : isBlocked   ? 'bg-red-100 text-red-500'
                : isInProgress ? 'bg-amber-100 text-amber-600'
                : 'bg-muted/60 text-muted-foreground',
              )}>
                <Icon className="size-3.5" />
              </div>
              <p className={cn(
                'text-caption font-medium leading-tight',
                isCancelled ? 'line-through text-muted-foreground' : 'text-foreground',
              )}>
                {req.label}
              </p>
              <div className="flex items-center gap-1 flex-wrap">
                <span className={cn(
                  'inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium',
                  cfg.chipCls,
                )}>
                  {cfg.label}
                </span>
                {req.hadRegression && req.status !== 'CLOSED' && (
                  <span className="flex items-center gap-0.5 text-micro text-red-600 font-medium">
                    <RotateCcw className="size-2.5" />
                    Reopened
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ─── Panel: Member drain ──────────────────────────────────────────────────────

const POST_MINT_STATUSES = new Set<ProposalStatus>(['ISSUED', 'COMPLETED']);

function MemberDrainSection({
  memberDrain, status, isStalled,
}: {
  memberDrain: { resolved: number; total: number } | null;
  status: ProposalStatus;
  isStalled?: boolean;
}) {
  if (!POST_MINT_STATUSES.has(status)) {
    return (
      <div className="rounded-xl border border-border/40 px-4 py-5 flex items-center gap-3 text-body text-muted-foreground">
        <Clock className="size-4 shrink-0 opacity-50" />
        <span>
          <span className="font-medium text-foreground">Member Drain</span>
          <span className="mx-1.5 text-border">·</span>
          Tracks post-issuance member exits. Unlocks after the policy is minted.
        </span>
      </div>
    );
  }

  if (!memberDrain) {
    return (
      <div className="rounded-xl border border-border/40 px-4 py-5 text-center text-body text-muted-foreground">
        No member drain data available.
      </div>
    );
  }

  const { resolved, total } = memberDrain;
  const pending     = total - resolved;
  const resolvedPct = total > 0 ? (resolved / total) * 100 : 0;

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-muted/20">
        <span className="text-body font-semibold text-foreground">Member Drain Progress</span>
        <span className="text-body-sm tabular-nums text-muted-foreground">
          {resolved.toLocaleString()} / {total.toLocaleString()} resolved
        </span>
      </div>
      <div className="px-4 py-4 flex flex-col gap-3">
        {isStalled && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-warning-border bg-warning-subtle text-body-sm text-warning-emphasis">
            <AlertTriangle className="size-3.5 shrink-0" />
            Member drain may be stalled — active count hasn&apos;t changed in 3+ days
          </div>
        )}
        {/* Stacked bar */}
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{ width: `${resolvedPct}%`, borderRadius: resolvedPct < 100 ? '9999px 0 0 9999px' : '9999px' }}
          />
          {pending > 0 && (
            <div className="h-full flex-1 rounded-r-full bg-muted-foreground/15" />
          )}
        </div>
        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-body-sm">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="font-semibold text-foreground tabular-nums">{resolved.toLocaleString()}</span>
            <span className="text-muted-foreground">resolved</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-muted-foreground/20 shrink-0" />
            <span className="font-semibold text-foreground tabular-nums">{pending.toLocaleString()}</span>
            <span className="text-muted-foreground">still active</span>
          </span>
          <span className="ml-auto text-muted-foreground">{resolvedPct.toFixed(0)}% complete</span>
        </div>
      </div>
    </div>
  );
}

// ─── Panel: Domain card grid ──────────────────────────────────────────────────

type DomainPanelKey = 'requirements' | 'documents' | 'parties';

function DomainCard({
  icon: Icon, title, primary, secondary, isActive, onClick, accent,
}: {
  icon: React.FC<{ className?: string }>;
  title: string;
  primary: string;
  secondary: string;
  isActive?: boolean;
  onClick?: () => void;
  accent?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'rounded-xl border text-left flex flex-col gap-1.5 p-4 transition-colors hover:bg-muted/50 group',
        accent ? 'border-warning-border bg-warning-subtle/60' : 'border-border/40 bg-muted/10',
        isActive && 'ring-2 ring-foreground/10 shadow-sm bg-background',
      )}
    >
      <div className="flex items-center gap-2 mb-0.5">
        <div className="size-6 rounded-md bg-muted/70 flex items-center justify-center group-hover:bg-muted transition-colors">
          <Icon className="size-3.5 text-muted-foreground" />
        </div>
        <span className="text-caption-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</span>
      </div>
      <p className="text-heading-lg font-bold tabular-nums text-foreground leading-none">{primary}</p>
      <p className="text-body-sm text-muted-foreground leading-snug">{secondary}</p>
    </button>
  );
}

// Content shown below the active domain card tab
function DomainContentPanel({
  panel, domain, requirements, documentsData, onSwitchTab,
}: {
  panel: DomainPanelKey;
  domain: DomainSummary;
  requirements: RequirementRow[];
  documentsData?: RequiredDocItem[];
  onSwitchTab: (tab: TabKey) => void;
}) {
  // ── Requirements ──────────────────────────────────────────────────────────
  if (panel === 'requirements') {
    // Override FUNDS_RECEIPT status based on live domain.funds data — never BLOCKED
    const fundsStatus = ((): RequirementRow['status'] => {
      const { billed, received } = domain.funds;
      if (billed != null && billed > 0 && received != null && received >= billed) return 'CLOSED';
      if ((received != null && received > 0) || (billed != null && billed > 0)) return 'IN_PROGRESS';
      return 'OPEN';
    })();
    const overriddenReqs = requirements.map((r) =>
      r.typeKey === 'FUNDS_RECEIPT'
        ? { ...r, status: fundsStatus, label: 'Funds Realized' }
        : r,
    );
    return (
      <div className="rounded-xl bg-background overflow-hidden">
        <MintGateChecklist requirements={overriddenReqs} onSwitchTab={onSwitchTab} />
      </div>
    );
  }

  // ── Census & Members ──────────────────────────────────────────────────────
  if (panel === 'census') {
    const { priced, total } = domain.census;
    const pct     = total > 0 ? Math.round((priced / total) * 100) : 0;
    const pending = total - priced;
    return (
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-muted/20">
          <span className="text-body font-semibold text-foreground">Census &amp; Members</span>
          <span className="text-body-sm tabular-nums text-muted-foreground">
            {priced.toLocaleString()} / {total.toLocaleString()} priced
          </span>
        </div>
        <div className="px-4 py-4 flex flex-col gap-3">
          {total === 0 ? (
            <p className="text-body-sm text-muted-foreground text-center py-2">No census data uploaded yet.</p>
          ) : (
            <>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-blue-500 transition-all" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex items-center gap-5 text-body-sm">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-blue-500 shrink-0" />
                  <span className="font-semibold text-foreground tabular-nums">{priced.toLocaleString()}</span>
                  <span className="text-muted-foreground">priced</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-muted-foreground/20 shrink-0" />
                  <span className="font-semibold text-foreground tabular-nums">{pending.toLocaleString()}</span>
                  <span className="text-muted-foreground">pending pricing</span>
                </span>
                <span className="ml-auto text-muted-foreground">{pct}% priced</span>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // ── Funds ─────────────────────────────────────────────────────────────────
  if (panel === 'funds') {
    const { billed, received } = domain.funds;
    const gap = billed != null && received != null ? billed - received : null;
    return (
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <div className="px-4 py-3 border-b border-border/20 bg-muted/20">
          <span className="text-body font-semibold text-foreground">Funds</span>
        </div>
        <div className="px-4 py-4">
          {billed == null ? (
            <p className="text-body-sm text-muted-foreground text-center py-2">No billing raised yet.</p>
          ) : (
            <div className="flex items-center gap-8">
              <div className="flex flex-col gap-0.5">
                <span className="text-caption-sm text-muted-foreground uppercase tracking-wide">Billed</span>
                <span className="text-heading-sm font-bold tabular-nums text-foreground">{fmtINR(billed)}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-caption-sm text-muted-foreground uppercase tracking-wide">Received</span>
                <span className="text-heading-sm font-bold tabular-nums text-foreground">
                  {received != null && received > 0 ? fmtINR(received) : '—'}
                </span>
              </div>
              {gap != null && gap > 0 && (
                <div className="flex flex-col gap-0.5">
                  <span className="text-caption-sm text-muted-foreground uppercase tracking-wide">Outstanding</span>
                  <span className="text-heading-sm font-bold tabular-nums text-amber-600">{fmtINR(gap)}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Documents ─────────────────────────────────────────────────────────────
  if (panel === 'documents') {
    const items = documentsData ?? [];
    return (
      <div className="rounded-xl bg-background overflow-hidden">
        {items.length === 0 ? (
          <p className="text-body-sm text-muted-foreground text-center py-4">No documents required.</p>
        ) : (
          <div className="p-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(items.length, 6)}, minmax(0, 1fr))` }}>
            {items.map((doc) => {
              const isApproved   = doc.status === 'APPROVED' || (doc.status === 'COLLECTED' && doc.approvalPolicy === 'none');
              const isAwaiting   = doc.status === 'COLLECTED' && doc.approvalPolicy !== 'none';
              const isMissing    = doc.status === 'MISSING';

              const borderCls = isApproved ? 'border-success-alt-border bg-success-alt-subtle/40'
                              : isAwaiting ? 'border-warning-border bg-warning-subtle/40'
                              : 'border-border/40 bg-muted/20';

              const iconCls   = isApproved ? 'bg-emerald-100 text-emerald-600'
                              : isAwaiting ? 'bg-amber-100 text-amber-600'
                              : 'bg-muted/60 text-muted-foreground';

              const badgeCls  = isApproved ? 'bg-success-subtle text-success-emphasis border-success-border'
                              : isAwaiting ? 'bg-warning-subtle text-warning-emphasis border-warning-border'
                              : 'bg-muted text-muted-foreground border-border';

              const badgeLabel = isApproved ? 'Approved'
                               : isAwaiting ? 'Awaiting Approval'
                               : 'Pending';

              return (
                <div
                  key={doc.typeKey}
                  className={cn('flex flex-col gap-2 rounded-lg border p-3 transition-colors cursor-pointer hover:bg-muted/40', borderCls)}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSwitchTab('documents')}
                  onKeyDown={(e) => { if (e.key === 'Enter') onSwitchTab('documents'); }}
                >
                  <div className={cn('size-7 rounded-full flex items-center justify-center', iconCls)}>
                    {isApproved ? <CheckCircle2 className="size-3.5" />
                    : isAwaiting ? <Clock className="size-3.5" />
                    : <Circle className="size-3.5" />}
                  </div>
                  <p className="text-caption font-medium leading-tight text-foreground">{doc.label}</p>
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium', badgeCls)}>
                      {badgeLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ── Parties & Signers ─────────────────────────────────────────────────────
  const { snapshotFrozen, kycStatus, sanctionStatus, vanStatus } = domain.parties;

  type PartyCard = { label: string; statusLabel: string; color: 'emerald' | 'amber' | 'red' | 'muted' };
  const kycCard: PartyCard = kycStatus === 'VERIFIED'
    ? { label: 'KYC',      statusLabel: 'Verified',   color: 'emerald' }
    : kycStatus === 'LAPSED'
    ? { label: 'KYC',      statusLabel: 'Lapsed',     color: 'red'     }
    : kycStatus === 'PENDING'
    ? { label: 'KYC',      statusLabel: 'Pending',    color: 'amber'   }
    : { label: 'KYC',      statusLabel: 'Not Linked', color: 'muted'   };
  const sanctionCard: PartyCard = sanctionStatus === 'CLEAN'
    ? { label: 'Sanction', statusLabel: 'Clean',      color: 'emerald' }
    : sanctionStatus === 'CONFIRMED'
    ? { label: 'Sanction', statusLabel: 'Confirmed',  color: 'red'     }
    : sanctionStatus === 'POTENTIAL'
    ? { label: 'Sanction', statusLabel: 'Potential',  color: 'amber'   }
    : { label: 'Sanction', statusLabel: 'Not Linked', color: 'muted'   };
  const vanCard: PartyCard = vanStatus === 'ADDED'
    ? { label: 'VAN',      statusLabel: 'Added',      color: 'emerald' }
    : vanStatus === 'PENDING'
    ? { label: 'VAN',      statusLabel: 'Pending',    color: 'amber'   }
    : { label: 'VAN',      statusLabel: 'Not Added',  color: 'muted'   };
  const signersCard: PartyCard = snapshotFrozen
    ? { label: 'Signers',  statusLabel: 'Frozen',    color: 'emerald' }
    : { label: 'Signers',  statusLabel: 'Not Frozen',color: 'muted'   };

  const partyCards = [kycCard, sanctionCard, vanCard, signersCard].filter(Boolean) as PartyCard[];

  const colorMap = {
    emerald: { bg: 'bg-background border-border/40 hover:bg-muted/40 transition-colors', chip: 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border', icon: 'bg-emerald-100 text-emerald-600' },
    amber:   { bg: 'bg-background border-border/40 hover:bg-muted/40 transition-colors', chip: 'bg-warning-subtle text-warning-emphasis border-warning-border',       icon: 'bg-amber-100 text-amber-600'   },
    red:     { bg: 'bg-background border-border/40 hover:bg-muted/40 transition-colors', chip: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border',             icon: 'bg-red-100 text-red-500'       },
    muted:   { bg: 'border-border/40 bg-muted/20 hover:bg-muted/40 transition-colors',   chip: 'bg-muted text-muted-foreground border-border',      icon: 'bg-muted/60 text-muted-foreground' },
  };

  return (
    <div className="rounded-xl bg-background overflow-hidden">
      <div className="p-3 grid grid-cols-4 gap-2">
        {partyCards.map((card) => {
          const c = colorMap[card.color];
          return (
            <div
              key={card.label}
              className={cn('flex flex-col gap-2 rounded-lg border p-3 transition-colors cursor-pointer hover:bg-muted/40', c.bg)}
              role="button" tabIndex={0}
              onClick={() => onSwitchTab('parties')}
              onKeyDown={(e) => { if (e.key === 'Enter') onSwitchTab('parties'); }}
            >
              <div className={cn('size-7 rounded-full flex items-center justify-center', c.icon)}>
                {card.color === 'emerald'
                  ? <CheckCircle2 className="size-3.5" aria-hidden />
                  : card.color === 'red'
                  ? <CircleX className="size-3.5" aria-hidden />
                  : card.color === 'amber'
                  ? <Clock className="size-3.5" aria-hidden />
                  : <Circle className="size-3.5" aria-hidden />}
              </div>
              <p className="text-caption font-medium leading-tight text-foreground">{card.label}</p>
              <div className="flex items-center gap-1 flex-wrap">
                <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium', c.chip)}>
                  {card.statusLabel}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DomainCardGrid({
  domain, requirements, documentsData, onSwitchTab,
}: {
  domain: DomainSummary;
  requirements: RequirementRow[];
  documentsData?: RequiredDocItem[];
  onSwitchTab: (tab: TabKey) => void;
}) {
  const [activePanel, setActivePanel] = useState<DomainPanelKey>('parties');

  const tabs: { key: DomainPanelKey; label: string }[] = [
    { key: 'parties',      label: 'Parties & Signers' },
    { key: 'documents',    label: 'Documents' },
  ];

  return (
    <div id="requirements-section" className="rounded-2xl bg-muted/50 p-1.5 flex flex-col gap-2">
      {/* Plain text tab bar */}
      <div className="inline-flex items-center gap-1 bg-muted rounded-lg p-1 scrollbar-none self-start">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setActivePanel(key)}
            className={cn(
              'px-3 py-1.5 rounded-md text-body-sm font-medium whitespace-nowrap transition-all',
              activePanel === key
                ? 'bg-background shadow-sm text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Content — white card inside gray container */}
      <DomainContentPanel panel={activePanel} domain={domain} requirements={requirements} documentsData={documentsData} onSwitchTab={onSwitchTab} />
    </div>
  );
}

// ─── Panel: Audit log preview ─────────────────────────────────────────────────

function AuditLogPreview({
  entries, onSwitchTab,
}: {
  entries: AuditEntry[];
  onSwitchTab: (t: TabKey) => void;
}) {
  const SYSTEM_ACTORS = new Set(['System', 'AutoUW Engine', 'Treasury']);

  function badgeCls(et: string): string {
    if (['REQUIREMENT_CLOSED','POLICY_ISSUED','SIGNATORY_COMPLETED','FUNDS_CONFIRMED'].includes(et))
      return 'bg-success-subtle text-success-emphasis border-success-border';
    if (['REQUIREMENT_REGRESSION','PROPOSAL_WITHDRAWN','PROPOSAL_EXPIRED'].includes(et))
      return 'bg-destructive-subtle text-destructive-emphasis border-destructive-border';
    if (['REQUIREMENT_IN_PROGRESS'].includes(et))
      return 'bg-warning-subtle text-warning-emphasis border-warning-border';
    if (['REQUIREMENT_OPENED','PROPOSAL_INITIATED','DOCUMENT_UPLOADED'].includes(et))
      return 'bg-info-subtle text-info-emphasis border-info-border';
    if (['ENTRY_PATH_SET','SHORTFALL_ACKNOWLEDGED'].includes(et))
      return 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border';
    return 'bg-muted text-muted-foreground border-border';
  }

  function badgeLabel(et: string): string {
    const labels: Record<string, string> = {
      PROPOSAL_INITIATED:   'Proposal Opened',
      PROPOSAL_WITHDRAWN:   'Withdrawn',
      PROPOSAL_EXPIRED:     'Expired',
      REQUIREMENT_CLOSED:   'Req. Closed',
      REQUIREMENT_OPENED:   'Req. Opened',
      REQUIREMENT_IN_PROGRESS: 'In Progress',
      REQUIREMENT_REGRESSION:  'Regression',
      FUNDS_CONFIRMED:      'Funds',
      POLICY_ISSUED:        'Policy Issued',
      DOCUMENT_UPLOADED:    'Document',
      SIGNATORY_COMPLETED:  'Signatories',
      SHORTFALL_ACKNOWLEDGED: 'Shortfall',
      ENTRY_PATH_SET:       'Entry Path',
    };
    return labels[et] ?? et.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  if (entries.length === 0) {
    return <p className="text-body text-muted-foreground">No activity recorded yet.</p>;
  }

  return (
    <div className="flex flex-col">
      {entries.map((entry, i) => {
        const Icon   = auditIcon(entry.eventType);
        const iconCls = auditIconCls(entry.eventType);
        const isLast = i === entries.length - 1;
        const isSystem = SYSTEM_ACTORS.has(entry.actor);
        return (
          <div key={entry.id} className="flex gap-3">
            {/* Stem */}
            <div className="flex flex-col items-center shrink-0 w-8">
              <div className="size-7 rounded-full flex items-center justify-center shrink-0 border bg-background border-border/60">
                <Icon className={cn('size-3.5', iconCls)} aria-hidden />
              </div>
              {!isLast && <div className="w-px flex-1 bg-border/30 mt-1" />}
            </div>
            {/* Card */}
            <div className={cn('flex-1 min-w-0', isLast ? 'pb-0' : 'pb-4')}>
              <div className="rounded-xl border border-border/40 bg-background px-4 py-3 flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-3">
                  <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md border text-caption-sm font-semibold uppercase tracking-wide', badgeCls(entry.eventType))}>
                    {badgeLabel(entry.eventType)}
                  </span>
                  <span className="font-mono text-caption-sm text-muted-foreground/60 shrink-0 mt-0.5">{relTime(entry.ts)}</span>
                </div>
                <p className="text-body-sm text-foreground leading-snug">{entry.note}</p>
                <span className={cn('self-start inline-flex items-center gap-1 text-caption-sm font-medium px-1.5 py-0.5 rounded border border-border/40', isSystem ? 'bg-muted/30 text-muted-foreground/70' : 'bg-muted/30 text-muted-foreground')}>
                  {isSystem ? <Cpu className="size-2.5 shrink-0" /> : <User className="size-2.5 shrink-0" />}
                  {entry.actor}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Policy Gates ─────────────────────────────────────────────────────────────

type GateStatus = 'CLOSED' | 'WAIVED' | 'IN_PROGRESS' | 'OPEN' | 'BLOCKED';

function resolveGateStatus(req: RequirementRow | undefined): GateStatus {
  if (!req) return 'OPEN';
  switch (req.status) {
    case 'CLOSED':             return 'CLOSED';
    case 'WAIVED':             return 'WAIVED';
    case 'IN_PROGRESS':
    case 'EVIDENCE_SUBMITTED':
    case 'APPROVED':           return 'IN_PROGRESS';
    case 'BLOCKED':            return 'BLOCKED';
    default:                   return 'OPEN';
  }
}

function GateStepBadge({ icon: Icon, status }: { icon: React.FC<{ className?: string }>; status: GateStatus }) {
  const isClosed = status === 'CLOSED' || status === 'WAIVED';
  const cls =
    isClosed              ? 'bg-emerald-500 text-white border-transparent'
    : status === 'IN_PROGRESS' ? 'bg-warning-subtle border-amber-400 text-warning-emphasis'
    : status === 'BLOCKED'     ? 'bg-destructive-subtle border-red-300 text-red-500'
    : 'bg-muted border-border/60 text-muted-foreground';
  return (
    <div className={cn('size-6 rounded-full flex items-center justify-center text-caption font-bold shrink-0 border-2', cls)}>
      {status === 'CLOSED'  ? <CheckCircle2 className="size-3.5" />
      : status === 'WAIVED' ? <ShieldCheck className="size-3.5" />
      : <Icon className="size-3.5" />}
    </div>
  );
}

function GateStatusBadge({ status }: { status: GateStatus }) {
  const cfg: Record<GateStatus, { label: string; cls: string }> = {
    CLOSED:      { label: 'Closed',      cls: 'bg-success-subtle text-success-emphasis border-success-border'   },
    WAIVED:      { label: 'Waived',      cls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border' },
    IN_PROGRESS: { label: 'In Progress', cls: 'bg-warning-subtle text-warning-emphasis border-warning-border'    },
    OPEN:        { label: 'Open',        cls: 'bg-muted text-muted-foreground border-border/60' },
    BLOCKED:     { label: 'Blocked',     cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'           },
  };
  const { label, cls } = cfg[status];
  return (
    <span className={cn('text-caption-sm font-medium px-1.5 py-0.5 rounded-full border shrink-0', cls)}>
      {label}
    </span>
  );
}

function GateChip({ label, done, warn }: { label: string; done?: boolean; warn?: boolean }) {
  return (
    <span className={cn(
      'inline-flex items-center gap-1 text-caption-sm font-medium px-1.5 py-0.5 rounded border',
      done ? 'bg-success-subtle text-success-emphasis border-success-border'
      : warn ? 'bg-destructive-subtle text-red-600 border-destructive-border'
      : 'bg-muted text-muted-foreground border-border/60',
    )}>
      {done ? <CheckCircle2 className="size-2.5" />
      : warn ? <AlertTriangle className="size-2.5" />
      : <Circle className="size-2.5" />}
      {label}
    </span>
  );
}

function GateHero({ value, sub }: { value: React.ReactNode; sub?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-heading-sm font-bold tabular-nums text-foreground leading-none">{value}</p>
      {sub && <p className="text-caption text-muted-foreground">{sub}</p>}
    </div>
  );
}

function GateMetrics({ items }: { items: Array<{ label: string; value: string }> }) {
  return (
    <div className="flex items-center divide-x divide-border/40">
      {items.map(({ label, value }) => (
        <div key={label} className="flex flex-col items-center flex-1 bg-muted/20 py-1.5">
          <span className="text-caption font-semibold tabular-nums text-foreground leading-tight">{value}</span>
          <span className="text-micro text-muted-foreground uppercase tracking-wide mt-0.5">{label}</span>
        </div>
      ))}
    </div>
  );
}

function GateCard({
  icon, title, status, destTab, onNavigate,
  children, metrics, blockedBy, hasRegression, fullWidth,
}: {
  icon: React.FC<{ className?: string }>;
  title: string;
  status: GateStatus;
  destTab: TabKey;
  onNavigate: (tab: TabKey) => void;
  children?: React.ReactNode;
  metrics?: Array<{ label: string; value: string }>;
  blockedBy?: string;
  hasRegression?: boolean;
  fullWidth?: boolean;
}) {
  const isClosed = status === 'CLOSED' || status === 'WAIVED';

  const borderCls =
    status === 'BLOCKED' ? 'border-destructive-border/70 bg-destructive-subtle/20'
    : 'border-border/40 bg-background';

  return (
    <div
      className={cn(
        'flex flex-col rounded-xl border overflow-hidden transition-all',
        borderCls,
        'cursor-pointer hover:bg-muted/40 hover:border-border/70',
        fullWidth && 'col-span-3',
      )}
      onClick={() => onNavigate(destTab)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') onNavigate(destTab); }}
    >
      {/* Header row */}
      <div className="flex items-center gap-2.5 px-3.5 py-2.5">
        <GateStepBadge icon={icon} status={status} />
        <p className={cn('text-body font-semibold flex-1 min-w-0 truncate', isClosed ? 'text-foreground/70' : 'text-foreground')}>
          {title}
        </p>
        {hasRegression && (
          <span className="flex items-center gap-0.5 text-micro text-red-600 font-medium">
            <RotateCcw className="size-2.5" /> Reopened
          </span>
        )}
        <GateStatusBadge status={status} />
        <ChevronRight className="size-3.5 text-muted-foreground shrink-0 ml-0.5" />
      </div>

      {/* Body — always shown when children present */}
      {(children || blockedBy) && (
        <div className="border-t border-border/20 px-3.5 pt-3 pb-3 flex flex-col gap-2.5 flex-1">
          {status === 'BLOCKED' && blockedBy && (
            <p className="text-body-sm text-destructive-emphasis">
              <span className="font-medium">Waiting for:</span> {blockedBy}
            </p>
          )}
          {children}
        </div>
      )}

      {/* Metrics footer — always shown */}
      {metrics && metrics.length > 0 && (
        <div className="border-t border-border/20 mt-auto">
          <GateMetrics items={metrics} />
        </div>
      )}
    </div>
  );
}

function PolicyGates({
  proposal, onSwitchTab,
}: {
  proposal: ProposalDetailShape;
  onSwitchTab: (tab: TabKey) => void;
}) {
  const { domain, requirements, quoteSnapshot, employerName, policyPeriod, broker } = proposal;
  const reqByType = new Map(requirements.map(r => [r.typeKey, r]));

  function fmtPolicyDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  const configReq  = reqByType.get('PROPOSAL_CONFIG');
  const censusReq  = reqByType.get('CENSUS_PRICING');
  const fundsReq   = reqByType.get('FUNDS_RECEIPT');
  const docsReq    = reqByType.get('DOCUMENT_COLLECTION');
  const kycReq     = reqByType.get('KYC_VERIFICATION');
  const configStatus:   GateStatus = resolveGateStatus(configReq);
  const censusStatus:   GateStatus = resolveGateStatus(censusReq);
  const kycStatus: GateStatus = (() => {
    const fromReq = resolveGateStatus(kycReq);
    if (fromReq === 'CLOSED' || fromReq === 'WAIVED' || fromReq === 'BLOCKED') return fromReq;
    const p = domain.parties;
    const allDone = p.kycStatus === 'VERIFIED' && p.sanctionStatus === 'CLEAN' && p.vanStatus === 'ADDED';
    const anyDone = p.kycStatus === 'VERIFIED' || p.sanctionStatus === 'CLEAN' || p.vanStatus === 'ADDED';
    if (allDone) return 'CLOSED';
    if (anyDone) return 'IN_PROGRESS';
    return fromReq;
  })();
  const docsStatus:     GateStatus = resolveGateStatus(docsReq);
  const fundsStatus:    GateStatus = resolveGateStatus(fundsReq);
  const invoiceReq     = reqByType.get('INVOICE');

  // ── derived values ──────────────────────────────────────────────────────────
  const { census, funds, documents, parties, deal } = domain;
  const rb          = census.routeBar;
  const billed      = funds.billed ?? 0;
  const received    = funds.received ?? 0;
  const outstanding = Math.max(0, billed - received);
  const float_      = funds.floatBalance ?? 0;
  const invoiceStatus: GateStatus = invoiceReq
    ? resolveGateStatus(invoiceReq)
    : billed > 0 ? 'CLOSED' : 'OPEN';
  // Build gateStatuses AFTER invoiceStatus is known so closedCount is correct
  const gateStatuses = [kycStatus, configStatus, censusStatus, fundsStatus, docsStatus];
  const closedCount  = gateStatuses.filter(s => s === 'CLOSED' || s === 'WAIVED').length;
  const allClosed    = closedCount === gateStatuses.length;
  const kycDone     = parties.kycStatus === 'VERIFIED';
  const sanctionOk  = parties.sanctionStatus === 'CLEAN';
  const vanOk       = parties.vanStatus === 'ADDED';

  // Docs: closed = APPROVED or COLLECTED with approvalPolicy='none' (auto-approved)
  const requiredPack = proposal.documentsTab?.requiredPack ?? [];
  const closedDocs   = requiredPack.filter(d =>
    d.status === 'APPROVED' ||
    (d.status === 'COLLECTED' && d.approvalPolicy === 'none')
  ).length;
  const totalDocs    = requiredPack.length > 0 ? requiredPack.length : documents.required;

  const versionNum   = quoteSnapshot?.versionId?.match(/-V0*(\d+)$/)?.[1];
  const versionLabel = versionNum ? `V${parseInt(versionNum, 10)}` : quoteSnapshot?.versionId;

  return (
    <div className="flex flex-col gap-3">

      {/* Section header with progress */}
      <div className="flex items-center justify-between">
        <p className="text-body font-semibold text-foreground">Requirements for Policy Issuance</p>
        <div className="flex items-center gap-2">
          <span className="text-body-sm text-muted-foreground">{closedCount} / {gateStatuses.length} closed</span>
          <div className="flex items-center gap-1">
            {gateStatuses.map((s, i) => (
              <div key={i} className={cn('h-1.5 w-4 rounded-full transition-colors',
              s === 'CLOSED' || s === 'WAIVED' ? 'bg-emerald-500'
              : s === 'IN_PROGRESS'            ? 'bg-amber-400'
              : s === 'BLOCKED'                ? 'bg-red-400'
              : 'bg-border',
            )} />
          ))}
          </div>
        </div>
      </div>

      {/* Gate grid — 3 columns × 2 rows */}
      <div className="grid grid-cols-3 gap-3">

        {/* ── Gate 1: Party Details ────────────────────────── */}
        <GateCard
          icon={Building2} title="Party Details"
          status={kycStatus} destTab="parties" onNavigate={onSwitchTab}
          hasRegression={!!(kycReq?.hadRegression && kycStatus !== 'CLOSED')}
          blockedBy={kycReq?.dependsOn}
          metrics={[
            { label: 'KYC',      value: kycDone ? 'Verified' : (parties.kycStatus ?? 'Pending') },
            { label: 'Sanction', value: sanctionOk ? 'Clean' : (parties.sanctionStatus ?? 'Pending') },
            { label: 'VAN',      value: vanOk ? 'Added' : 'Pending' },
          ]}
        >
          {employerName && (
            <GateHero value={employerName} sub={broker ?? undefined} />
          )}
        </GateCard>

        {/* ── Gate 2: Proposal Setup ───────────────────────── */}
        <GateCard
          icon={Settings2} title="Proposal Setup"
          status={configStatus} destTab="config" onNavigate={onSwitchTab}
          hasRegression={!!(configReq?.hadRegression && configStatus !== 'CLOSED')}
          blockedBy={configReq?.dependsOn}
          metrics={[
            { label: 'Scheme', value: deal.schemeFamily || '—' },
            { label: 'Plans',  value: deal.planCount > 0 ? `${deal.planCount}` : '—' },
          ]}
        >
          {policyPeriod ? (
            <GateHero
              value={<>{fmtPolicyDate(policyPeriod.from)} <span className="text-body font-normal text-muted-foreground">→ {fmtPolicyDate(policyPeriod.to)}</span></>}
              sub={deal.planCount > 0 ? `${deal.schemeFamily} · ${deal.planCount} plan${deal.planCount !== 1 ? 's' : ''}` : undefined}
            />
          ) : deal.planCount > 0 ? (
            <GateHero value={deal.schemeFamily} sub={`${deal.planCount} plan${deal.planCount !== 1 ? 's' : ''} configured`} />
          ) : configStatus !== 'CLOSED' ? (
            <p className="text-body-sm text-muted-foreground leading-snug">Set scheme, plans and signatories to proceed.</p>
          ) : null}
          {configStatus !== 'CLOSED' && (
            <>{/* chips removed */}</>
          )}
        </GateCard>

        {/* ── Gate 3: Census ───────────────────────────────── */}
        <GateCard
          icon={Users} title="Census"
          status={censusStatus} destTab="census" onNavigate={onSwitchTab}
          hasRegression={!!(censusReq?.hadRegression && censusStatus !== 'CLOSED')}
          blockedBy={censusReq?.dependsOn}
          metrics={[
            { label: 'STP',      value: rb ? rb.stp.toLocaleString()      : '—' },
            { label: 'NSTP',     value: rb ? rb.nstp.toLocaleString()     : '—' },
            { label: 'Repair',   value: rb ? rb.repair.toLocaleString()   : '—' },
            { label: 'Rejected', value: rb ? rb.rejected.toLocaleString() : '—' },
          ]}
        >
          {census.total === 0 ? (
            censusStatus !== 'CLOSED' ? (
              <p className="text-body-sm text-muted-foreground leading-snug">Upload the member roster before pricing can run.</p>
            ) : null
          ) : (
            <>
              <GateHero
                value={<>{census.total.toLocaleString()} <span className="text-body font-normal text-muted-foreground">lives</span></>}
              />
              {rb && (
                <div className="flex h-2 w-full gap-0.5">
                  {([
                    { count: rb.stp,      cls: 'bg-emerald-500' },
                    { count: rb.nstp,     cls: 'bg-teal-500'    },
                    { count: rb.refer,    cls: 'bg-orange-400'  },
                    { count: rb.repair,   cls: 'bg-amber-400'   },
                    { count: rb.rejected, cls: 'bg-rose-500'    },
                  ] as const).filter(s => s.count > 0).map((s, i) => (
                    <div key={i} className={cn('h-full', s.cls)} style={{ flex: s.count }} />
                  ))}
                </div>
              )}
              {censusStatus !== 'CLOSED' && rb && (
                <div className="flex flex-wrap gap-1">
                  {rb.refer    > 0 && <GateChip label={`${rb.refer} UW Refer`}    warn />}
                  {rb.repair   > 0 && <GateChip label={`${rb.repair} Repair`}     warn />}
                  {rb.stp      > 0 && <GateChip label={`${rb.stp} STP`}           done />}
                  {rb.rejected > 0 && <GateChip label={`${rb.rejected} Rejected`}      />}
                </div>
              )}
            </>
          )}
        </GateCard>

        {/* ── Gate 4: Invoice \u2014 hidden */}

        {/* \u2500\u2500 Gate 5: Funds \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */}
        <GateCard
          icon={CreditCard} title="Funds"
          status={fundsStatus} destTab="funds" onNavigate={onSwitchTab}
          hasRegression={!!(fundsReq?.hadRegression && fundsStatus !== 'CLOSED')}
          blockedBy={fundsReq?.dependsOn}
          metrics={[
            { label: 'Received',    value: received > 0 ? fmtINR(received) : '—' },
            { label: 'Outstanding', value: outstanding > 0 ? fmtINR(outstanding) : 'Nil' },
            { label: 'Float',       value: float_ > 0 ? fmtINR(float_) : '—' },
          ]}
        >
          <GateHero
              value={float_ > 0 ? fmtINR(float_) : '—'}
              sub="CD Balance"
            />
        </GateCard>

        {/* ── Gate 6: Documents ────────────────────────────── */}
        <GateCard
          icon={FileText} title="Documents"
          status={docsStatus} destTab="documents" onNavigate={onSwitchTab}
          hasRegression={!!(docsReq?.hadRegression && docsStatus !== 'CLOSED')}
          blockedBy={docsReq?.dependsOn}
          metrics={[
            { label: 'Closed',   value: `${closedDocs}`  },
            { label: 'Required', value: `${totalDocs}`   },
          ]}
        >
          {documents.required === 0 ? (
            docsStatus !== 'CLOSED' ? (
              <p className="text-body-sm text-muted-foreground leading-snug">No documents required yet.</p>
            ) : null
          ) : (
            <>
              <GateHero
                value={<>{closedDocs} <span className="text-body font-normal text-muted-foreground">/ {totalDocs}</span></>}
                sub="documents closed"
              />
              {docsStatus !== 'CLOSED' && (
                <>
                  {/* no progress pips */}
                </>
              )}
            </>
          )}
        </GateCard>

      </div>{/* end grid */}

      {/* Create Master Policy CTA */}
      <div className="rounded-xl border p-4 flex items-center justify-between gap-4 transition-colors border-border/40 bg-muted/10">
        <div className="flex flex-col gap-0.5">
          <p className={cn('text-body font-semibold', allClosed ? 'text-foreground' : 'text-foreground/50')}>
            Issue Policy
          </p>
          <p className="text-body-sm text-muted-foreground">
            {allClosed
              ? 'All gates closed — this proposal is ready to mint.'
              : `${gateStatuses.length - closedCount} gate${gateStatuses.length - closedCount !== 1 ? 's' : ''} remaining before the policy can be minted.`}
          </p>
        </div>
        <Button
          size="sm"
          disabled={!allClosed}
          className="shrink-0 gap-1.5"
        >
          Issue Policy
          <ArrowRight className="size-3.5" />
        </Button>
      </div>

    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function OverviewTab({
  proposal,
  onSwitchTab,
  onEntryPaymentFirst,
  onEntryCensusFirst,
}: {
  proposal: ProposalDetailShape;
  onSwitchTab: (tab: TabKey) => void;
  onEntryPaymentFirst?: () => void;
  onEntryCensusFirst?: () => void;
}) {
  const isCompleted = proposal.status === 'COMPLETED';

  const regressions = proposal.requirements.filter(
    (r) => r.hadRegression && r.status !== 'CLOSED',
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Quote Snapshot strip — always on top */}
      <QuoteSnapshotStrip proposal={proposal} onSwitchTab={onSwitchTab} />

      {/* Policy Gates */}
      <PolicyGates proposal={proposal} onSwitchTab={onSwitchTab} />

      {/* Quick Actions */}
      {/* Completion banner (COMPLETED only) */}
      {isCompleted && proposal.completionSummary && (
        <CompletionBanner summary={proposal.completionSummary} />
      )}

      {/* Regression banners (won't appear when COMPLETED) */}
      {regressions.map((r) => (
        <RegressionBanner key={r.id} requirement={r} onSwitchTab={onSwitchTab} />
      ))}

      {/* Member drain progress — only shown after minting */}
      {(proposal.status === 'ISSUED' || proposal.status === 'COMPLETED') && (
        <>
          <div className="flex items-center justify-between">
            <h3 className="text-body font-semibold text-foreground">Member Drain</h3>
            <Button variant="ghost" size="sm" className="gap-1.5 px-2 text-muted-foreground text-body-sm h-7">
              Policy Details <ArrowRight className="size-3" />
            </Button>
          </div>
          <MemberDrainSection
            memberDrain={proposal.memberDrain}
            status={proposal.status}
            isStalled={proposal.memberDrainIsStalled}
          />
        </>
      )}

      {/* Recent audit log */}
      <div className="flex items-center justify-between">
        <h3 className="text-body font-semibold text-foreground">Recent Activity</h3>
        <Button variant="ghost" size="sm" className="gap-1.5 px-2 text-muted-foreground text-body-sm h-7" onClick={() => onSwitchTab('history')}>
          See all activity <ArrowRight className="size-3" />
        </Button>
      </div>
      <AuditLogPreview entries={proposal.auditLog.slice(0, 3)} onSwitchTab={onSwitchTab} />
    </div>
  );
}
