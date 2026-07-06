'use client';

import {
  CheckCircle2, AlertTriangle, Clock, Gavel, GitFork, User, ShieldOff,
} from 'lucide-react';
import { useRouter, useParams } from 'next/navigation';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

export type AssessmentTrigger =
  | 'ABOVE_LIMIT'
  | 'MEDICAL_AGE'
  | 'SUM_INSURED'
  | 'OCCUPATION'
  | 'DECLARED_CONDITION'
  | 'ELIGIBILITY_BREACH';

export type AuthorityBand = 'L1' | 'L2' | 'MANAGER' | 'REINSURANCE_REFERRAL';

export type AssessmentOutcome =
  | 'APPROVED'
  | 'APPROVED_WITH_LOADING'
  | 'APPROVED_WITH_EXCLUSION'
  | 'DECLINED'
  | 'COUNTER_OFFER'
  | 'POSTPONED';

export interface AssessmentDisposition {
  outcome: AssessmentOutcome;
  // APPROVED_WITH_LOADING
  loadingPercent?: number;
  loadingBasis?: string;
  // APPROVED_WITH_EXCLUSION
  excludedBenefits?: string[];
  producedDeviationRecord?: boolean;
  // COUNTER_OFFER
  counterOfferTerms?: string;
  // POSTPONED
  postponeReason?: string;
  // DECLINED
  declineReason?: string;
  recordedAt: string;
}

export interface AssessmentDecisionRecord {
  recorder: string;
  recorderRole: string;
  recordedAt: string;
  secondOfficer?: string;
  secondOfficerRole?: string;
  secondOfficerAt?: string;
}

export interface MemberAssessmentCase {
  caseRef: string;
  openedAt: string;
  closedAt?: string;
  triggers: AssessmentTrigger[];
  authorityBand: AuthorityBand;
  disposition?: AssessmentDisposition;
  decisionRecord?: AssessmentDecisionRecord;
}

// Minimal requirement row needed for computing dependency blockers
interface ReqBlockerRow {
  id: string;
  type: string;
  status: string;
  me_kind?: string;
  me_origin?: string;
  ai_requestedField?: string;
}

export interface AssessmentMember {
  memberRef: string;
  route: string;
  memberRequirements?: ReqBlockerRow[];
  assessmentCase?: MemberAssessmentCase;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

const ME_KIND_LABELS: Record<string, string> = {
  MEF: 'Medical Examiner Report', MER: 'Medical Examination Report',
  ECG: 'ECG Report',              LAB: 'Lab Report',
  TMT: 'Treadmill Test',          ECHO: 'Echocardiogram',
  XRAY: 'X-Ray',                  OTHER: 'Medical Evidence',
};

function blockerLabel(r: ReqBlockerRow): string {
  if (r.type === 'MEDICAL_EVIDENCE') {
    const kind   = r.me_kind ? (ME_KIND_LABELS[r.me_kind] ?? r.me_kind) : 'Medical Evidence';
    const origin = r.me_origin === 'FURTHER' ? ' (Further)' : ' (Initial)';
    return `${kind}${origin}`;
  }
  if (r.type === 'ADDITIONAL_INFO') {
    return r.ai_requestedField
      ? `Additional Info — ${r.ai_requestedField}`
      : 'Additional Information';
  }
  return 'Unknown requirement';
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

function NoCaseState({ route }: { route: string }) {
  const { title, sub } = (() => {
    switch (route) {
      case 'RESOLVED':
      case 'RESOLVED_AT_BASE':
        return {
          title: 'No assessment required',
          sub:   'This member cleared within the no-evidence limit — assessment was not triggered.',
        };
      case 'REPAIR':
        return {
          title: 'Assessment case not yet opened',
          sub:   'Data repair is in progress. An assessment case will be created once member data passes validation and re-evaluation triggers it.',
        };
      case 'FAILED':
        return {
          title: 'No assessment case',
          sub:   'Member data could not be resolved after the maximum number of repair rounds — no assessment case was opened.',
        };
      default:
        return {
          title: 'No assessment case for this member',
          sub:   'No assessment has been initiated.',
        };
    }
  })();

  return (
    <div className="rounded-xl border border-border/40 px-4 py-14 flex flex-col items-center gap-2 text-muted-foreground">
      <Gavel className="size-7 text-muted-foreground/25" />
      <p className="text-sm font-medium mt-1">{title}</p>
      <p className="text-xs text-center max-w-sm text-muted-foreground/80">{sub}</p>
    </div>
  );
}

// ─── Case status panel ────────────────────────────────────────────────────────

function CaseStatusPanel({ ac }: { ac: MemberAssessmentCase }) {
  const isOpen = !ac.closedAt;
  return (
    <PanelCard
      title="Assessment Case"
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
      <KVRow label="Case Reference" value={ac.caseRef} mono />
      <KVRow label="Opened" value={fmtDate(ac.openedAt)} />
      {ac.closedAt && <KVRow label="Closed" value={fmtDate(ac.closedAt)} />}
    </PanelCard>
  );
}

// ─── Triggers panel ───────────────────────────────────────────────────────────

const TRIGGER_LABELS: Record<AssessmentTrigger, string> = {
  ABOVE_LIMIT:        'Above Free Cover Limit',
  MEDICAL_AGE:        'Medical Age Threshold',
  SUM_INSURED:        'Sum Insured Limit',
  OCCUPATION:         'Occupation Hazard',
  DECLARED_CONDITION: 'Declared Medical Condition',
  ELIGIBILITY_BREACH: 'Eligibility Breach',
};

function TriggersPanel({ triggers }: { triggers: AssessmentTrigger[] }) {
  return (
    <PanelCard title="Assessment Triggers">
      <div className="py-3 flex flex-wrap gap-1.5">
        {triggers.map(t => (
          <span
            key={t}
            className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200"
          >
            {TRIGGER_LABELS[t]}
          </span>
        ))}
      </div>
    </PanelCard>
  );
}

// ─── Authority band panel ─────────────────────────────────────────────────────

const BAND_CFG: Record<AuthorityBand, {
  label: string; note: string; cls: string;
}> = {
  L1: {
    label: 'L1 — Junior Underwriter',
    note:  'Standard L1 authority — single-officer sign-off, no escalation required.',
    cls:   'bg-muted text-muted-foreground border-border',
  },
  L2: {
    label: 'L2 — Senior Underwriter',
    note:  'L2 authority — elevated sum insured or declared condition. Single-officer sign-off.',
    cls:   'bg-blue-50 text-blue-800 border-blue-200',
  },
  MANAGER: {
    label: 'Manager Referral',
    note:  'Manager sign-off required — decision must be co-recorded by a second officer distinct from the recorder.',
    cls:   'bg-violet-50 text-violet-800 border-violet-200',
  },
  REINSURANCE_REFERRAL: {
    label: 'Reinsurance Referral',
    note:  'Referred to reinsurer — reinsurance contact acts as second officer and must countersign the disposition.',
    cls:   'bg-orange-50 text-orange-800 border-orange-200',
  },
};

function AuthorityPanel({ band }: { band: AuthorityBand }) {
  const cfg = BAND_CFG[band];
  return (
    <PanelCard title="Authority Band">
      <div className="py-3 flex flex-col gap-2">
        <span className={cn(
          'inline-flex self-start items-center px-2.5 py-1 rounded text-xs font-semibold border',
          cfg.cls,
        )}>
          {cfg.label}
        </span>
        <p className="text-xs text-muted-foreground">{cfg.note}</p>
      </div>
    </PanelCard>
  );
}

// ─── Dependency status panel ──────────────────────────────────────────────────

const REQ_STATUS_LABELS: Record<string, string> = {
  BLOCKED:            'Blocked',
  OPEN:               'Open',
  IN_PROGRESS:        'In Progress',
  EVIDENCE_SUBMITTED: 'Submitted',
};

function DependencyPanel({ blockers }: { blockers: ReqBlockerRow[] }) {
  return (
    <div className="rounded-xl overflow-hidden border border-amber-200 bg-amber-50">
      <div className="px-4 py-2.5 border-b border-amber-200 flex items-center gap-2">
        <Clock className="size-3.5 text-amber-600 shrink-0" />
        <h4 className="text-[10px] font-semibold text-amber-800 uppercase tracking-wider">
          Waiting on — Disposition cannot be recorded until these items close
        </h4>
      </div>
      <ul className="divide-y divide-amber-100">
        {blockers.map(b => (
          <li key={b.id} className="px-4 py-2.5 flex items-center gap-2.5">
            <AlertTriangle className="size-3 text-amber-500 shrink-0" />
            <span className="text-xs text-amber-900">{blockerLabel(b)}</span>
            <span className={cn(
              'ml-auto shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded border',
              b.status === 'BLOCKED'
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-amber-100 text-amber-700 border-amber-300',
            )}>
              {REQ_STATUS_LABELS[b.status] ?? b.status}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Disposition panel ────────────────────────────────────────────────────────

const OUTCOME_CFG: Record<AssessmentOutcome, {
  label: string;
  borderCls: string;
  badgeCls: string;
  Icon: React.FC<{ className?: string }>;
}> = {
  APPROVED: {
    label: 'Approved',
    borderCls: 'border-l-green-500',
    badgeCls:  'bg-green-50 text-green-800 border-green-200',
    Icon: CheckCircle2,
  },
  APPROVED_WITH_LOADING: {
    label: 'Approved — with Loading',
    borderCls: 'border-l-amber-400',
    badgeCls:  'bg-amber-50 text-amber-800 border-amber-200',
    Icon: AlertTriangle,
  },
  APPROVED_WITH_EXCLUSION: {
    label: 'Approved — with Exclusion',
    borderCls: 'border-l-amber-400',
    badgeCls:  'bg-amber-50 text-amber-800 border-amber-200',
    Icon: AlertTriangle,
  },
  DECLINED: {
    label: 'Declined',
    borderCls: 'border-l-red-500',
    badgeCls:  'bg-red-50 text-red-700 border-red-200',
    Icon: ShieldOff,
  },
  COUNTER_OFFER: {
    label: 'Counter-Offer Issued',
    borderCls: 'border-l-blue-400',
    badgeCls:  'bg-blue-50 text-blue-800 border-blue-200',
    Icon: Gavel,
  },
  POSTPONED: {
    label: 'Postponed',
    borderCls: 'border-l-gray-400',
    badgeCls:  'bg-muted text-muted-foreground border-border',
    Icon: Clock,
  },
};

function DispositionPanel({ disposition }: { disposition: AssessmentDisposition }) {
  const cfg = OUTCOME_CFG[disposition.outcome];
  const { Icon } = cfg;

  return (
    <div className={cn(
      'rounded-xl overflow-hidden border border-border/40 border-l-4',
      cfg.borderCls,
    )}>
      <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20 flex items-center justify-between gap-3">
        <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
          Disposition
        </h4>
        <span className={cn(
          'inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border',
          cfg.badgeCls,
        )}>
          <Icon className="size-2.5" />
          {cfg.label}
        </span>
      </div>

      <div className="px-4 divide-y divide-border/20">
        <KVRow label="Decision recorded" value={fmtDateTime(disposition.recordedAt)} />

        {/* APPROVED_WITH_LOADING */}
        {disposition.outcome === 'APPROVED_WITH_LOADING' && (
          <>
            {disposition.loadingPercent != null && (
              <div className="flex items-start justify-between py-1.5 text-xs gap-3">
                <span className="text-muted-foreground shrink-0">Loading Applied</span>
                <span className="text-right">
                  <span className="font-semibold text-amber-700">+{disposition.loadingPercent}%</span>
                  {disposition.loadingBasis && (
                    <span className="block text-[10px] text-muted-foreground">{disposition.loadingBasis}</span>
                  )}
                </span>
              </div>
            )}
          </>
        )}

        {/* APPROVED_WITH_EXCLUSION */}
        {disposition.outcome === 'APPROVED_WITH_EXCLUSION' && disposition.excludedBenefits && (
          <div className="py-2">
            <p className="text-[10px] text-muted-foreground mb-1.5">Excluded Benefits</p>
            <div className="flex flex-wrap gap-1">
              {disposition.excludedBenefits.map(b => (
                <span
                  key={b}
                  className="text-[11px] px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"
                >
                  {b}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* COUNTER_OFFER */}
        {disposition.outcome === 'COUNTER_OFFER' && disposition.counterOfferTerms && (
          <div className="py-2.5">
            <p className="text-[10px] text-muted-foreground mb-1">Counter-Offer Terms</p>
            <p className="text-xs font-medium text-foreground">{disposition.counterOfferTerms}</p>
          </div>
        )}

        {/* DECLINED */}
        {disposition.outcome === 'DECLINED' && disposition.declineReason && (
          <div className="py-2.5">
            <p className="text-[10px] text-muted-foreground mb-1">Reason</p>
            <p className="text-xs text-foreground">{disposition.declineReason}</p>
          </div>
        )}

        {/* POSTPONED */}
        {disposition.outcome === 'POSTPONED' && disposition.postponeReason && (
          <div className="py-2.5">
            <p className="text-[10px] text-muted-foreground mb-1">Reason for Postponement</p>
            <p className="text-xs text-foreground">{disposition.postponeReason}</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Deviation pointer ────────────────────────────────────────────────────────

function DeviationPointer() {
  const router = useRouter();
  const params = useParams<{ proposalId: string; memberId: string }>();

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center gap-3">
      <GitFork className="size-4 text-amber-600 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-amber-900">
          This decision produced a coverage change.
        </p>
        <p className="text-[11px] text-amber-700 mt-0.5">
          The excluded benefit(s) are recorded on the Deviation tab.
        </p>
      </div>
      <button
        type="button"
        onClick={() =>
          router.replace(
            `/policy/proposals/${params.proposalId}/members/${params.memberId}?tab=deviation`,
            { scroll: false },
          )
        }
        className="text-xs font-semibold text-amber-800 underline underline-offset-2 shrink-0"
      >
        See Deviation →
      </button>
    </div>
  );
}

// ─── Decision record panel ────────────────────────────────────────────────────

function DecisionRecordPanel({
  record,
  band,
}: {
  record: AssessmentDecisionRecord;
  band: AuthorityBand;
}) {
  const requiresSecond = band === 'MANAGER' || band === 'REINSURANCE_REFERRAL';
  const secondLabel    = band === 'REINSURANCE_REFERRAL' ? 'Reinsurance Contact' : 'Second Officer';

  return (
    <PanelCard
      title="Decision Record"
      badge={
        <User className="size-3.5 text-muted-foreground/50" />
      }
    >
      <KVRow label="Recorded by"  value={`${record.recorder} · ${record.recorderRole}`} />
      <KVRow label="Recorded at"  value={fmtDateTime(record.recordedAt)} />

      {record.secondOfficer && (
        <>
          <KVRow
            label={secondLabel}
            value={`${record.secondOfficer} · ${record.secondOfficerRole ?? ''}`}
          />
          {record.secondOfficerAt && (
            <KVRow label="Countersigned at" value={fmtDateTime(record.secondOfficerAt)} />
          )}
        </>
      )}

      {requiresSecond && !record.secondOfficer && (
        <div className="py-2 flex items-center gap-1.5 text-xs text-amber-700">
          <AlertTriangle className="size-3 shrink-0" />
          <span>
            {secondLabel} sign-off required for this authority band — not yet recorded.
          </span>
        </div>
      )}
    </PanelCard>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MemberAssessmentTab({ member }: { member: AssessmentMember }) {
  const { assessmentCase, memberRequirements = [], route } = member;

  if (!assessmentCase) {
    return (
      <div className="px-5 py-4 max-w-[820px] mx-auto">
        <NoCaseState route={route} />
      </div>
    );
  }

  // Compute dependency blockers from Medical Evidence + Additional Info items
  // that have not yet reached a terminal status
  const TERMINAL = new Set(['CLOSED', 'APPROVED', 'WAIVED', 'CANCELLED']);
  const blockers = memberRequirements.filter(
    r =>
      (r.type === 'MEDICAL_EVIDENCE' || r.type === 'ADDITIONAL_INFO') &&
      !TERMINAL.has(r.status),
  );

  return (
    <div className="px-5 py-4 flex flex-col gap-4 max-w-[820px] mx-auto">
      <CaseStatusPanel ac={assessmentCase} />
      <TriggersPanel triggers={assessmentCase.triggers} />
      <AuthorityPanel band={assessmentCase.authorityBand} />

      {blockers.length > 0 && (
        <DependencyPanel blockers={blockers} />
      )}

      {assessmentCase.disposition && (
        <DispositionPanel disposition={assessmentCase.disposition} />
      )}

      {assessmentCase.disposition?.outcome === 'APPROVED_WITH_EXCLUSION' && (
        <DeviationPointer />
      )}

      {assessmentCase.decisionRecord && (
        <DecisionRecordPanel
          record={assessmentCase.decisionRecord}
          band={assessmentCase.authorityBand}
        />
      )}
    </div>
  );
}
