'use client';

import {
  ArrowRightLeft, ArrowLeft, AlertTriangle, CheckCircle2, Building2, FileText,
} from 'lucide-react';
import { useRouter, useParams } from 'next/navigation';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

export type CessionMode = 'TREATY' | 'FACULTATIVE' | 'RETAINED';

export interface CessionOutcome {
  mode: CessionMode;
  // FACULTATIVE
  reinsurerRef?: string;
  reinsurerName?: string;
  termsNote?: string;
  // RETAINED
  retentionNote?: string;
  // Placement failure — returned to underwriting
  placementFailed?: boolean;
  recordedAt: string;
  recorder: string;
  recorderRole: string;
}

export interface MemberCessionCase {
  caseRef: string;
  openedAt: string;
  closedAt?: string;
  outcome?: CessionOutcome;
}

// Minimal assessment slice needed for context panel
interface DispositionContext {
  outcome: string;
  loadingPercent?: number;
  loadingBasis?: string;
  excludedBenefits?: string[];
  counterOfferTerms?: string;
}

export interface CessionMember {
  memberRef: string;
  excessCover?: number;
  excessPremium?: number;
  assessmentCase?: {
    caseRef?: string;
    disposition?: DispositionContext;
  };
  cessionCase?: MemberCessionCase;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number) {
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

function dispositionSummary(d: DispositionContext): string {
  switch (d.outcome) {
    case 'APPROVED':               return 'Approved — standard terms';
    case 'APPROVED_WITH_LOADING':
      return d.loadingPercent != null
        ? `Approved — +${d.loadingPercent}% loading`
        : 'Approved — with loading';
    case 'APPROVED_WITH_EXCLUSION':
      return d.excludedBenefits?.length
        ? `Approved — exclusion: ${d.excludedBenefits.join(', ')}`
        : 'Approved — with exclusion';
    case 'COUNTER_OFFER':
      return d.counterOfferTerms
        ? `Counter-offer: ${d.counterOfferTerms}`
        : 'Counter-offer issued';
    default:
      return d.outcome;
  }
}

// ─── Panel primitive ──────────────────────────────────────────────────────────

function PanelCard({
  title, badge, children,
}: {
  title: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl overflow-hidden border border-border/40">
      <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20 flex items-center justify-between gap-3">
        <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
          {title}
        </h4>
        {badge}
      </div>
      <div className="px-4 divide-y divide-border/20">{children}</div>
    </div>
  );
}

function KVRow({ label, value, mono }: {
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-1.5 text-xs gap-3">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={cn(
        'font-medium text-foreground text-right max-w-[65%]',
        mono && 'font-mono text-[11px]',
      )}>
        {value ?? '—'}
      </span>
    </div>
  );
}

// ─── No-case null state ───────────────────────────────────────────────────────

function NoCaseState() {
  return (
    <div className="rounded-xl border border-border/40 px-4 py-14 flex flex-col items-center gap-2 text-muted-foreground">
      <ArrowRightLeft className="size-7 text-muted-foreground/25" />
      <p className="text-sm font-medium mt-1">No cession case for this member</p>
      <p className="text-xs text-center max-w-sm text-muted-foreground/80">
        Cession is only triggered when a member's excess cover breaches the reinsurance
        retention limit. This member's excess is within the retention threshold.
      </p>
    </div>
  );
}

// ─── Context panel ────────────────────────────────────────────────────────────

function ContextPanel({ member }: { member: CessionMember }) {
  const disposition = member.assessmentCase?.disposition;

  return (
    <PanelCard title="Cession Context — pulled from Assessment">
      {member.excessCover != null && (
        <KVRow
          label="Excess cover at risk"
          value={
            <span className="text-base font-semibold">{fmtINR(member.excessCover)}</span>
          }
        />
      )}
      {member.excessPremium != null && (
        <KVRow label="Excess premium (loaded)" value={fmtINR(member.excessPremium)} />
      )}
      {member.assessmentCase?.caseRef && (
        <KVRow label="Assessment case" value={member.assessmentCase.caseRef} mono />
      )}
      <KVRow
        label="Assessment outcome"
        value={
          disposition
            ? dispositionSummary(disposition)
            : <span className="text-muted-foreground italic">Pending</span>
        }
      />
    </PanelCard>
  );
}

// ─── Case status panel ────────────────────────────────────────────────────────

function CaseStatusPanel({ cc }: { cc: MemberCessionCase }) {
  const isOpen = !cc.closedAt;
  return (
    <PanelCard
      title="Cession Case"
      badge={
        <span className={cn(
          'text-[10px] font-medium px-1.5 py-0.5 rounded border',
          isOpen
            ? 'bg-blue-50 text-blue-800 border-blue-200'
            : 'bg-muted text-muted-foreground border-border',
        )}>
          {isOpen ? 'Open' : 'Closed'}
        </span>
      }
    >
      <KVRow label="Case Reference" value={cc.caseRef} mono />
      <KVRow label="Opened"         value={fmtDate(cc.openedAt)} />
      {cc.closedAt && (
        <KVRow label="Closed" value={fmtDate(cc.closedAt)} />
      )}
    </PanelCard>
  );
}

// ─── Mode config ──────────────────────────────────────────────────────────────

const MODE_CFG: Record<CessionMode, {
  label: string;
  borderCls: string;
  badgeCls: string;
  note: string;
}> = {
  TREATY: {
    label:     'Treaty',
    borderCls: 'border-l-green-500',
    badgeCls:  'bg-green-50 text-green-800 border-green-200',
    note:      'Placed under an existing reinsurance treaty — no individual negotiation required.',
  },
  FACULTATIVE: {
    label:     'Facultative',
    borderCls: 'border-l-blue-400',
    badgeCls:  'bg-blue-50 text-blue-800 border-blue-200',
    note:      'Placed through individual facultative negotiation with the reinsurer.',
  },
  RETAINED: {
    label:     'Retained',
    borderCls: 'border-l-violet-400',
    badgeCls:  'bg-violet-50 text-violet-800 border-violet-200',
    note:      'Company retaining the risk — no cession to a reinsurer.',
  },
};

// ─── Outcome panel ────────────────────────────────────────────────────────────

function OutcomePanel({ outcome }: { outcome: CessionOutcome }) {
  const cfg = MODE_CFG[outcome.mode];

  return (
    <div className={cn(
      'rounded-xl overflow-hidden border border-border/40 border-l-4',
      cfg.borderCls,
    )}>
      <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20 flex items-center justify-between gap-3">
        <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
          Outcome
        </h4>
        <span className={cn(
          'text-[10px] font-semibold px-1.5 py-0.5 rounded border',
          cfg.badgeCls,
        )}>
          {cfg.label}
        </span>
      </div>

      <div className="px-4 divide-y divide-border/20">
        {/* Mode context note */}
        <div className="py-2">
          <p className="text-xs text-muted-foreground">{cfg.note}</p>
        </div>

        {/* FACULTATIVE: reinsurer identity */}
        {outcome.mode === 'FACULTATIVE' && outcome.reinsurerName && (
          <div className="flex items-center justify-between py-1.5 gap-3">
            <span className="text-xs text-muted-foreground shrink-0 flex items-center gap-1.5">
              <Building2 className="size-3 shrink-0" />
              Reinsurer
            </span>
            <span className="text-xs font-semibold text-foreground text-right">
              {outcome.reinsurerName}
            </span>
          </div>
        )}

        {/* FACULTATIVE: terms note */}
        {outcome.mode === 'FACULTATIVE' && outcome.termsNote && (
          <div className="py-2.5">
            <p className="text-[10px] text-muted-foreground mb-1 flex items-center gap-1">
              <FileText className="size-3 shrink-0" />
              Agreement Terms
            </p>
            <p className="text-xs text-foreground">{outcome.termsNote}</p>
          </div>
        )}

        {/* RETAINED: retention note */}
        {outcome.mode === 'RETAINED' && outcome.retentionNote && (
          <div className="py-2.5">
            <p className="text-xs text-foreground">{outcome.retentionNote}</p>
          </div>
        )}

        {/* Recorder */}
        <KVRow
          label="Recorded by"
          value={`${outcome.recorder} · ${outcome.recorderRole}`}
        />
        <KVRow label="Recorded at" value={fmtDateTime(outcome.recordedAt)} />
      </div>
    </div>
  );
}

// ─── Placement-failed banner ──────────────────────────────────────────────────

function PlacementFailedBanner() {
  const router = useRouter();
  const params = useParams<{ proposalId: string; memberId: string }>();

  return (
    <div className="rounded-xl overflow-hidden border border-red-200 bg-red-50">
      <div className="px-4 py-2.5 border-b border-red-200 flex items-center gap-2">
        <AlertTriangle className="size-3.5 text-red-600 shrink-0" />
        <h4 className="text-[10px] font-semibold text-red-800 uppercase tracking-wider">
          Placement Failed
        </h4>
      </div>
      <div className="px-4 py-3 flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-red-900">
            Facultative placement was declined by the reinsurer.
          </p>
          <p className="text-[11px] text-red-700 mt-1">
            This case has been returned to underwriting — a new assessment decision is required
            before cover can be placed.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            router.replace(
              `/policy/proposals/${params.proposalId}/members/${params.memberId}?tab=assessment`,
              { scroll: false },
            )
          }
          className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-red-800 underline underline-offset-2"
        >
          <ArrowLeft className="size-3" />
          Back to Assessment
        </button>
      </div>
    </div>
  );
}

// ─── Outcome pending state ────────────────────────────────────────────────────

function OutcomePending() {
  return (
    <div className="rounded-xl border border-border/40 px-4 py-6 flex flex-col items-center gap-1.5 text-muted-foreground">
      <CheckCircle2 className="size-5 text-muted-foreground/30" />
      <p className="text-xs font-medium">Outcome not yet recorded</p>
      <p className="text-[11px] text-muted-foreground/70 text-center max-w-xs">
        The cession case is open — the actuary is negotiating placement or reviewing
        treaty coverage. Outcome will appear here once recorded.
      </p>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MemberCessionTab({ member }: { member: CessionMember }) {
  const { cessionCase } = member;

  if (!cessionCase) {
    return (
      <div className="px-5 py-4 max-w-[820px] mx-auto">
        <NoCaseState />
      </div>
    );
  }

  const { outcome } = cessionCase;

  return (
    <div className="px-5 py-4 flex flex-col gap-4 max-w-[820px] mx-auto">

      {/* Placement-failed alert — shown at top when set */}
      {outcome?.placementFailed && <PlacementFailedBanner />}

      <ContextPanel member={member} />
      <CaseStatusPanel cc={cessionCase} />

      {outcome && !outcome.placementFailed ? (
        <OutcomePanel outcome={outcome} />
      ) : !outcome ? (
        <OutcomePending />
      ) : null}

    </div>
  );
}
