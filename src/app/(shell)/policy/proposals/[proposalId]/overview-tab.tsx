'use client';

import {
  CheckCircle2, XCircle, AlertTriangle, Clock, Loader2,
  FileCheck2, Ban, ShieldCheck, Circle, RotateCcw,
  FileText, Upload, Users, CreditCard, ChevronRight,
  ArrowRight, ClipboardList,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

// ─── Types ────────────────────────────────────────────────────────────────────

type RequirementStatus =
  | 'BLOCKED' | 'OPEN' | 'IN_PROGRESS' | 'EVIDENCE_SUBMITTED'
  | 'APPROVED' | 'WAIVED' | 'CLOSED' | 'CANCELLED';

type ProposalStatus =
  | 'INITIATED' | 'UNDER_PROCESSING' | 'READY_TO_ISSUE' | 'ISSUED'
  | 'COMPLETED' | 'WITHDRAWN' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

export type TabKey =
  | 'overview' | 'config' | 'requirements' | 'census'
  | 'funds' | 'documents' | 'parties' | 'history';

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
  census:       { priced: number; total: number };
  funds:        { billed: number | null; received: number | null };
  documents:    { collected: number; required: number };
  parties:      { signersDesignated: number; snapshotFrozen: boolean };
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
  BLOCKED:            { label: 'Blocked',            Icon: XCircle,      iconCls: 'text-red-500',             chipCls: 'bg-red-50 text-red-700 border-red-200',                 counts: false },
  OPEN:               { label: 'Open',               Icon: Circle,       iconCls: 'text-muted-foreground',    chipCls: 'bg-muted text-muted-foreground border-border',          counts: false },
  IN_PROGRESS:        { label: 'In Progress',        Icon: Clock,        iconCls: 'text-amber-500',           chipCls: 'bg-amber-50 text-amber-700 border-amber-200',           counts: false },
  EVIDENCE_SUBMITTED: { label: 'Evidence Submitted', Icon: FileText,     iconCls: 'text-blue-500',            chipCls: 'bg-blue-50 text-blue-700 border-blue-200',              counts: false },
  APPROVED:           { label: 'Approved',           Icon: CheckCircle2, iconCls: 'text-teal-500',            chipCls: 'bg-teal-50 text-teal-700 border-teal-200',              counts: false },
  WAIVED:             { label: 'Waived',             Icon: ShieldCheck,  iconCls: 'text-violet-500',          chipCls: 'bg-violet-50 text-violet-700 border-violet-200',        counts: true  },
  CLOSED:             { label: 'Closed',             Icon: CheckCircle2, iconCls: 'text-green-500',           chipCls: 'bg-green-50 text-green-700 border-green-200',           counts: true  },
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
  return 'text-muted-foreground';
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
    { label: 'Resolved',         value: summary.resolved,       cls: 'text-emerald-700' },
    { label: 'Resolved at Base', value: summary.resolvedAtBase, cls: 'text-amber-700'   },
    { label: 'Rejected',         value: summary.rejected,       cls: 'text-red-700'     },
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
          <p className="text-sm font-semibold text-stone-800">
            This proposal is complete
          </p>
          <p className="text-xs text-stone-600 mt-0.5">
            Every member has reached a final outcome.
          </p>
        </div>
        {/* Policy reference */}
        <div className="shrink-0 flex flex-col items-end gap-0.5">
          <span className="text-[10px] text-stone-500">Resulting policy</span>
          <span className="font-mono text-xs font-semibold text-stone-700 bg-stone-100 border border-stone-200 px-2 py-0.5 rounded">
            {summary.policyRef}
          </span>
        </div>
      </div>
      {/* Breakdown grid */}
      <div className="grid grid-cols-5 divide-x divide-stone-200">
        {stats.map(({ label, value, cls }) => (
          <div key={label} className="px-3 py-3.5 text-center">
            <p className={cn('text-xl font-bold tabular-nums', cls)}>{value.toLocaleString()}</p>
            <p className="text-[10px] text-stone-500 mt-0.5 leading-tight">{label}</p>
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
    <div className="flex items-start gap-3 px-4 py-3 rounded-xl border border-red-200 bg-red-50">
      <AlertTriangle className="size-4 text-red-600 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-red-800">
          Mint readiness revoked — a closed requirement has reopened
        </p>
        <p className="text-xs text-red-700 mt-0.5">
          <span className="font-medium">{requirement.label}</span> needs attention again.
          {requirement.dependsOn && (
            <> This has also blocked <span className="font-medium">{requirement.dependsOn}</span>.</>
          )}
        </p>
      </div>
      <button
        onClick={() => onSwitchTab('requirements')}
        className="shrink-0 text-xs text-red-700 font-medium underline underline-offset-2 hover:text-red-900 whitespace-nowrap"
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
  SIGNATORIES:         'parties',
  DOCUMENT_COLLECTION: 'documents',
  KYC_VERIFICATION:    'requirements',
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
        <p className="text-sm text-muted-foreground">No requirements have been raised yet.</p>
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
                'text-sm font-medium',
                req.status === 'CANCELLED' ? 'line-through text-muted-foreground' : 'text-foreground',
              )}>
                {req.label}
              </p>
              {req.status === 'BLOCKED' && req.dependsOn && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  Blocked on: <span className="font-medium text-foreground">{req.dependsOn}</span>
                </p>
              )}
              {req.hadRegression && req.status !== 'CLOSED' && (
                <p className="flex items-center gap-1 text-[10px] text-red-600 mt-0.5">
                  <RotateCcw className="size-2.5" />
                  Previously closed — reopened
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={cn(
                'inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium',
                cfg.chipCls,
              )}>
                <Icon className="size-2.5" />
                {cfg.label}
              </span>
              {!compact && (
                <span className="text-[10px] text-muted-foreground tabular-nums hidden sm:inline">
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
          <span className="text-[10px] text-muted-foreground">
            Last computed {relTime(latestCompute)}
          </span>
          {waivedCount > 0 && (
            <span className="text-[10px] text-violet-600 font-medium">
              {waivedCount} waived
            </span>
          )}
        </div>
        {rows}
      </>
    );
  }

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-muted/20">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-foreground">Mint-gate Readiness</span>
          <span className={cn(
            'text-xs px-2 py-0.5 rounded-full font-medium',
            closedCount === totalCount
              ? 'bg-green-100 text-green-700'
              : 'bg-muted text-muted-foreground',
          )}>
            {closedCount}/{totalCount} closed
          </span>
          {waivedCount > 0 && (
            <span className="text-[10px] text-violet-600 font-medium">
              {waivedCount} waived
            </span>
          )}
        </div>
        <span className="text-[10px] text-muted-foreground">
          Last computed {relTime(latestCompute)}
        </span>
      </div>
      {rows}
    </div>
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
      <div className="rounded-xl border border-border/40 px-4 py-5 flex items-center gap-3 text-sm text-muted-foreground">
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
      <div className="rounded-xl border border-border/40 px-4 py-5 text-center text-sm text-muted-foreground">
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
        <span className="text-sm font-semibold text-foreground">Member Drain Progress</span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {resolved.toLocaleString()} / {total.toLocaleString()} resolved
        </span>
      </div>
      <div className="px-4 py-4 flex flex-col gap-3">
        {isStalled && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-700">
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
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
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

function DomainCard({
  icon: Icon, title, primary, secondary, tab, onSwitchTab, accent, readOnly,
}: {
  icon: React.FC<{ className?: string }>;
  title: string;
  primary: string;
  secondary: string;
  tab: TabKey;
  onSwitchTab: (t: TabKey) => void;
  accent?: boolean;
  readOnly?: boolean;
}) {
  const inner = (
    <>
      <div className="flex items-center gap-2 mb-0.5">
        <div className="size-6 rounded-md bg-muted/70 flex items-center justify-center group-hover:bg-muted transition-colors">
          <Icon className="size-3.5 text-muted-foreground" />
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</span>
      </div>
      <p className="text-2xl font-bold tabular-nums text-foreground leading-none">{primary}</p>
      <p className="text-xs text-muted-foreground leading-snug">{secondary}</p>
    </>
  );

  if (readOnly) {
    return (
      <div className={cn(
        'rounded-xl border text-left flex flex-col gap-1.5 p-4',
        accent ? 'border-amber-200 bg-amber-50/60' : 'border-border/40 bg-muted/10',
      )}>
        {inner}
      </div>
    );
  }

  return (
    <button
      onClick={() => onSwitchTab(tab)}
      className={cn(
        'rounded-xl border text-left flex flex-col gap-1.5 p-4 transition-colors hover:bg-muted/50 group',
        accent ? 'border-amber-200 bg-amber-50/60' : 'border-border/40 bg-muted/10',
      )}
    >
      {inner}
    </button>
  );
}

function DomainCardGrid({
  domain, requirements, onSwitchTab, readOnly,
}: {
  domain: DomainSummary;
  requirements: RequirementRow[];
  onSwitchTab: (t: TabKey) => void;
  readOnly?: boolean;
}) {
  // Live open count (not cancelled, not counting toward mint)
  const liveOpen   = requirements.filter((r) => !REQ_STATUS[r.status].counts && r.status !== 'CANCELLED').length;
  const liveTotal  = requirements.filter((r) => r.status !== 'CANCELLED').length;
  const liveClosed = liveTotal - liveOpen;

  const fundsRaised = domain.funds.billed != null;
  const fundsPrimary   = fundsRaised ? fmtINR(domain.funds.billed!) : 'Not raised';
  const fundsSecondary = fundsRaised
    ? domain.funds.received != null && domain.funds.received > 0
      ? `${fmtINR(domain.funds.received)} received`
      : 'No receipt yet'
    : 'Awaiting billing';

  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
      <DomainCard
        icon={ClipboardList}
        title="Requirements"
        primary={`${liveClosed}/${liveTotal}`}
        secondary={liveOpen === 0 ? 'All requirements met' : `${liveOpen} still open`}
        tab="requirements"
        onSwitchTab={onSwitchTab}
        accent={liveOpen > 0}
        readOnly={readOnly}
      />
      <DomainCard
        icon={Users}
        title="Census & Members"
        primary={domain.census.priced.toLocaleString()}
        secondary={`of ${domain.census.total.toLocaleString()} rows priced`}
        tab="census"
        onSwitchTab={onSwitchTab}
        readOnly={readOnly}
      />
      <DomainCard
        icon={CreditCard}
        title="Funds"
        primary={fundsPrimary}
        secondary={fundsSecondary}
        tab="funds"
        onSwitchTab={onSwitchTab}
        readOnly={readOnly}
      />
      <DomainCard
        icon={FileText}
        title="Documents"
        primary={`${domain.documents.collected}/${domain.documents.required}`}
        secondary={
          domain.documents.required === 0 ? 'None required'
          : domain.documents.collected === domain.documents.required ? 'All collected'
          : `${domain.documents.required - domain.documents.collected} pending`
        }
        tab="documents"
        onSwitchTab={onSwitchTab}
        readOnly={readOnly}
      />
      <DomainCard
        icon={Users}
        title="Parties & Signers"
        primary={`${domain.parties.signersDesignated}`}
        secondary={domain.parties.snapshotFrozen ? 'Snapshot frozen ✓' : 'Snapshot not frozen'}
        tab="parties"
        onSwitchTab={onSwitchTab}
        readOnly={readOnly}
      />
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
  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-muted/20">
        <span className="text-sm font-semibold text-foreground">Recent Activity</span>
        <button
          onClick={() => onSwitchTab('history')}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          See all activity
          <ArrowRight className="size-3" />
        </button>
      </div>
      {entries.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">No activity recorded yet.</p>
      ) : (
        <div className="divide-y divide-border/10">
          {entries.map((entry) => {
            const Icon   = auditIcon(entry.eventType);
            const iconCls = auditIconCls(entry.eventType);
            return (
              <div key={entry.id} className="flex items-start gap-3 px-4 py-3">
                <div className="size-6 rounded-full bg-muted/60 flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className={cn('size-3', iconCls)} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-foreground leading-snug">{entry.note}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {entry.actor} · {relTime(entry.ts)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function OverviewTab({
  proposal,
  onSwitchTab,
}: {
  proposal: ProposalDetailShape;
  onSwitchTab: (tab: TabKey) => void;
}) {
  const isCompleted = proposal.status === 'COMPLETED';

  const regressions = proposal.requirements.filter(
    (r) => r.hadRegression && r.status !== 'CLOSED',
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Completion banner (COMPLETED only) */}
      {isCompleted && proposal.completionSummary && (
        <CompletionBanner summary={proposal.completionSummary} />
      )}

      {/* Regression banners (won't appear when COMPLETED) */}
      {regressions.map((r) => (
        <RegressionBanner key={r.id} requirement={r} onSwitchTab={onSwitchTab} />
      ))}

      {/* Domain summary cards */}
      <DomainCardGrid
        domain={proposal.domain}
        requirements={proposal.requirements}
        onSwitchTab={onSwitchTab}
        readOnly={isCompleted}
      />

      {/* Member drain progress */}
      <MemberDrainSection
        memberDrain={proposal.memberDrain}
        status={proposal.status}
        isStalled={proposal.memberDrainIsStalled}
      />

      {/* Recent audit log */}
      <AuditLogPreview entries={proposal.auditLog.slice(0, 5)} onSwitchTab={onSwitchTab} />
    </div>
  );
}
