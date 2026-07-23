'use client';

import { useState } from 'react';
import {
  CheckCircle2, AlertTriangle, Clock, Gavel, GitFork, User, ShieldOff,
  Plus, Trash2,
} from 'lucide-react';
import { useRouter, useParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useRole } from '@/hooks/useRole';
import { useCessionStore } from '@/stores/cessionStore';
import { useAssessmentDispositionStore } from '@/stores/assessmentDispositionStore';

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
  // Cover data — used to display context in the decision form
  excessCover?: number;
  baseCover?: number;
  coverSchemeType?: string;
  // Cession case — only priorRounds needed here to drive the 'reopened' banner
  cessionCase?: { priorRounds?: Array<{ placementFailed?: boolean }> };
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
        <h4 className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wider">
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
    <div className="flex items-center justify-between py-1.5 text-body-sm gap-3">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={cn(
        'font-medium text-foreground text-right max-w-[65%]',
        mono && 'font-mono text-caption',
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
      <p className="text-body font-medium mt-1">{title}</p>
      <p className="text-body-sm text-center max-w-sm text-muted-foreground/80">{sub}</p>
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
          'text-caption-sm font-medium px-1.5 py-0.5 rounded border',
          isOpen
            ? 'bg-info-subtle text-blue-800 border-info-border'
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
            className="inline-flex items-center px-2 py-0.5 rounded-full text-caption font-medium bg-warning-subtle text-amber-800 border border-warning-border"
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
    cls:   'bg-info-subtle text-blue-800 border-info-border',
  },
  MANAGER: {
    label: 'Manager Referral',
    note:  'Manager sign-off required — decision must be co-recorded by a second officer distinct from the recorder.',
    cls:   'bg-accent-1-subtle text-violet-800 border-accent-1-border',
  },
  REINSURANCE_REFERRAL: {
    label: 'Reinsurance Referral',
    note:  'Referred to reinsurer — reinsurance contact acts as second officer and must countersign the disposition.',
    cls:   'bg-accent-3-subtle text-orange-800 border-accent-3-border',
  },
};

function AuthorityPanel({ band }: { band: AuthorityBand }) {
  const cfg = BAND_CFG[band];
  return (
    <PanelCard title="Authority Band">
      <div className="py-3 flex flex-col gap-2">
        <span className={cn(
          'inline-flex self-start items-center px-2.5 py-1 rounded text-body-sm font-semibold border',
          cfg.cls,
        )}>
          {cfg.label}
        </span>
        <p className="text-body-sm text-muted-foreground">{cfg.note}</p>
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
    <div className="rounded-xl overflow-hidden border border-warning-border bg-warning-subtle">
      <div className="px-4 py-2.5 border-b border-warning-border flex items-center gap-2">
        <Clock className="size-3.5 text-amber-600 shrink-0" />
        <h4 className="text-caption-sm font-semibold text-amber-800 uppercase tracking-wider">
          Waiting on — Disposition cannot be recorded until these items close
        </h4>
      </div>
      <ul className="divide-y divide-amber-100">
        {blockers.map(b => (
          <li key={b.id} className="px-4 py-2.5 flex items-center gap-2.5">
            <AlertTriangle className="size-3 text-amber-500 shrink-0" />
            <span className="text-body-sm text-amber-900">{blockerLabel(b)}</span>
            <span className={cn(
              'ml-auto shrink-0 text-caption-sm font-medium px-1.5 py-0.5 rounded border',
              b.status === 'BLOCKED'
                ? 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'
                : 'bg-amber-100 text-warning-emphasis border-amber-300',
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
    badgeCls:  'bg-success-subtle text-green-800 border-success-border',
    Icon: CheckCircle2,
  },
  APPROVED_WITH_LOADING: {
    label: 'Approved — with Loading',
    borderCls: 'border-l-amber-400',
    badgeCls:  'bg-warning-subtle text-amber-800 border-warning-border',
    Icon: AlertTriangle,
  },
  APPROVED_WITH_EXCLUSION: {
    label: 'Approved — with Exclusion',
    borderCls: 'border-l-amber-400',
    badgeCls:  'bg-warning-subtle text-amber-800 border-warning-border',
    Icon: AlertTriangle,
  },
  DECLINED: {
    label: 'Declined',
    borderCls: 'border-l-red-500',
    badgeCls:  'bg-destructive-subtle text-destructive-emphasis border-destructive-border',
    Icon: ShieldOff,
  },
  COUNTER_OFFER: {
    label: 'Counter-Offer Issued',
    borderCls: 'border-l-blue-400',
    badgeCls:  'bg-info-subtle text-blue-800 border-info-border',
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
        <h4 className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Disposition
        </h4>
        <span className={cn(
          'inline-flex items-center gap-1 text-caption-sm font-semibold px-1.5 py-0.5 rounded border',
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
              <div className="flex items-start justify-between py-1.5 text-body-sm gap-3">
                <span className="text-muted-foreground shrink-0">Loading Applied</span>
                <span className="text-right">
                  <span className="font-semibold text-warning-emphasis">+{disposition.loadingPercent}%</span>
                  {disposition.loadingBasis && (
                    <span className="block text-caption-sm text-muted-foreground">{disposition.loadingBasis}</span>
                  )}
                </span>
              </div>
            )}
          </>
        )}

        {/* APPROVED_WITH_EXCLUSION */}
        {disposition.outcome === 'APPROVED_WITH_EXCLUSION' && disposition.excludedBenefits && (
          <div className="py-2">
            <p className="text-caption-sm text-muted-foreground mb-1.5">Excluded Benefits</p>
            <div className="flex flex-wrap gap-1">
              {disposition.excludedBenefits.map(b => (
                <span
                  key={b}
                  className="text-caption px-2 py-0.5 rounded bg-warning-subtle text-amber-800 border border-warning-border"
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
            <p className="text-caption-sm text-muted-foreground mb-1">Counter-Offer Terms</p>
            <p className="text-body-sm font-medium text-foreground">{disposition.counterOfferTerms}</p>
          </div>
        )}

        {/* DECLINED */}
        {disposition.outcome === 'DECLINED' && disposition.declineReason && (
          <div className="py-2.5">
            <p className="text-caption-sm text-muted-foreground mb-1">Reason</p>
            <p className="text-body-sm text-foreground">{disposition.declineReason}</p>
          </div>
        )}

        {/* POSTPONED */}
        {disposition.outcome === 'POSTPONED' && disposition.postponeReason && (
          <div className="py-2.5">
            <p className="text-caption-sm text-muted-foreground mb-1">Reason for Postponement</p>
            <p className="text-body-sm text-foreground">{disposition.postponeReason}</p>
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
    <div className="rounded-xl border border-warning-border bg-warning-subtle px-4 py-3 flex items-center gap-3">
      <GitFork className="size-4 text-amber-600 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-body-sm font-medium text-amber-900">
          This decision produced a coverage change.
        </p>
        <p className="text-caption text-warning-emphasis mt-0.5">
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
        className="text-body-sm font-semibold text-amber-800 underline underline-offset-2 shrink-0"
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
        <div className="py-2 flex items-center gap-1.5 text-body-sm text-warning-emphasis">
          <AlertTriangle className="size-3 shrink-0" />
          <span>
            {secondLabel} sign-off required for this authority band — not yet recorded.
          </span>
        </div>
      )}
    </PanelCard>
  );
}

// ─── Record UW Disposition form ──────────────────────────────────────────────

interface ExclusionEntry {
  id: string;
  benefitCode: string;
  suppressedCauses: string;
  reason: string;
}

type LoadingKind = '% of EMR' | 'flat per-mille' | 'flat INR';

interface FormResult {
  disposition: AssessmentDisposition;
  decisionRecord: AssessmentDecisionRecord;
  stayOpen: boolean;
}

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function RecordUwDispositionForm({
  ac, coverUnderReview, coverKind, onSubmit,
}: {
  ac: MemberAssessmentCase;
  coverUnderReview: number;
  coverKind: 'GTL' | 'GCL';
  onSubmit: (r: FormResult) => void;
}) {
  const { userId, userName, role } = useRole();
  const band        = ac.authorityBand;
  const needsSecond = band === 'MANAGER' || band === 'REINSURANCE_REFERRAL';

  const [outcome,        setOutcome]        = useState<AssessmentOutcome>('APPROVED');
  const [loadingKind,    setLoadingKind]    = useState<LoadingKind>('% of EMR');
  const [loadingValue,   setLoadingValue]   = useState('');
  const [exclusions,     setExclusions]     = useState<ExclusionEntry[]>([]);
  const [revisedCover,   setRevisedCover]   = useState('');
  const [revisedPremium, setRevisedPremium] = useState('');
  const [coTerms,        setCoTerms]        = useState('');
  const [reasonText,     setReasonText]     = useState('');
  const [secondOfficer,      setSecondOfficer]      = useState('');
  const [secondOfficerError, setSecondOfficerError] = useState('');

  function addExclusion() {
    setExclusions(p => [...p, {
      id: Math.random().toString(36).slice(2),
      benefitCode: '', suppressedCauses: '', reason: '',
    }]);
  }
  function updateExclusion(id: string, field: keyof ExclusionEntry, val: string) {
    setExclusions(p => p.map(e => e.id === id ? { ...e, [field]: val } : e));
  }
  function removeExclusion(id: string) {
    setExclusions(p => p.filter(e => e.id !== id));
  }

  const isValid = (() => {
    if (outcome === 'APPROVED_WITH_LOADING' && !loadingValue.trim()) return false;
    if (outcome === 'APPROVED_WITH_EXCLUSION') {
      if (exclusions.length === 0) return false;
      if (exclusions.some(e => !e.benefitCode.trim())) return false;
    }
    if (outcome === 'COUNTER_OFFER' && !revisedCover.trim()) return false;
    return true;
  })();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValid) return;
    if (needsSecond) {
      if (!secondOfficer.trim()) {
        setSecondOfficerError('A second officer is required for this authority band.');
        return;
      }
      const soLower = secondOfficer.trim().toLowerCase();
      if (soLower === userName.toLowerCase() || soLower === userId.toLowerCase()) {
        setSecondOfficerError(
          `A ${band === 'MANAGER' ? 'Manager' : 'Reinsurance Referral'} decision needs a second officer distinct from you.`,
        );
        return;
      }
    }
    setSecondOfficerError('');
    const now      = new Date().toISOString();
    const stayOpen = outcome === 'COUNTER_OFFER' || outcome === 'POSTPONED';

    const disposition: AssessmentDisposition = {
      outcome,
      recordedAt: now,
      ...(outcome === 'APPROVED_WITH_LOADING' && {
        loadingPercent: parseFloat(loadingValue),
        loadingBasis: loadingKind,
      }),
      ...(outcome === 'APPROVED_WITH_EXCLUSION' && {
        excludedBenefits: exclusions.map(e => e.benefitCode.trim()),
        producedDeviationRecord: true,
      }),
      ...(outcome === 'COUNTER_OFFER' && {
        counterOfferTerms: [
          `Revised cover: ₹${Number(revisedCover).toLocaleString('en-IN')}`,
          revisedPremium ? `Revised premium: ₹${Number(revisedPremium).toLocaleString('en-IN')}` : null,
          coTerms || null,
        ].filter(Boolean).join('\n'),
      }),
      ...(outcome === 'DECLINED'  && reasonText && { declineReason:  reasonText }),
      ...(outcome === 'POSTPONED' && reasonText && { postponeReason: reasonText }),
    };

    const decisionRecord: AssessmentDecisionRecord = {
      recorder: userName,
      recorderRole: role,
      recordedAt: now,
      ...(needsSecond && secondOfficer.trim() && {
        secondOfficer: secondOfficer.trim(),
        secondOfficerRole: band === 'REINSURANCE_REFERRAL' ? 'Reinsurance Contact' : 'Manager',
        secondOfficerAt: now,
      }),
    };

    onSubmit({ disposition, decisionRecord, stayOpen });
  }

  const coverLabel = coverKind === 'GCL' ? 'Cover Under Review' : 'Excess Under Review';

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {/* Context summary */}
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20">
          <h4 className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wider">Case Context</h4>
        </div>
        <div className="px-4 py-3 flex flex-col gap-2">
          <div className="flex items-start gap-2">
            <span className="text-caption-sm text-muted-foreground w-28 shrink-0 pt-0.5">Triggers</span>
            <div className="flex flex-wrap gap-1">
              {ac.triggers.map(t => (
                <span key={t} className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-warning-subtle text-amber-800 border-warning-border">
                  {TRIGGER_LABELS[t]}
                </span>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-caption-sm text-muted-foreground w-28 shrink-0">Authority Band</span>
            <span className={cn('inline-flex items-center px-2 py-0.5 rounded border text-caption-sm font-semibold', BAND_CFG[band].cls)}>
              {BAND_CFG[band].label}
            </span>
          </div>
          {coverUnderReview > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-caption-sm text-muted-foreground w-28 shrink-0">{coverLabel}</span>
              <span className="text-body font-semibold text-foreground tabular-nums">{fmtINR(coverUnderReview)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Disposition select */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="uw-outcome" className="text-body-sm font-medium text-foreground">Disposition</label>
        <select
          id="uw-outcome"
          value={outcome}
          onChange={e => setOutcome(e.target.value as AssessmentOutcome)}
          className="h-9 rounded-md border border-input bg-background px-2 text-body focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <option value="APPROVED">Approved</option>
          <option value="APPROVED_WITH_LOADING">Approved — with Loading</option>
          <option value="APPROVED_WITH_EXCLUSION">Approved — with Exclusion</option>
          <option value="DECLINED">Declined</option>
          <option value="COUNTER_OFFER">Counter-Offer</option>
          <option value="POSTPONED">Postponed</option>
        </select>
      </div>

      {/* APPROVED_WITH_LOADING */}
      {outcome === 'APPROVED_WITH_LOADING' && (
        <div className="rounded-lg border border-border/40 p-4 flex flex-col gap-3">
          <p className="text-caption-sm text-muted-foreground bg-muted/30 rounded px-3 py-2">
            <span className="font-medium text-foreground">Note:</span> Loading applies to the excess only — the base cover is not affected (BR-PRP-31).
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-body-sm font-medium text-foreground">Loading Kind</label>
              <select
                value={loadingKind}
                onChange={e => setLoadingKind(e.target.value as LoadingKind)}
                className="h-8 rounded-md border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="% of EMR">% of EMR</option>
                <option value="flat per-mille">Flat per-mille</option>
                <option value="flat INR">Flat INR</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-body-sm font-medium text-foreground">Value *</label>
              <input
                type="number" min="0" step="0.01"
                value={loadingValue}
                onChange={e => setLoadingValue(e.target.value)}
                placeholder={loadingKind === '% of EMR' ? 'e.g. 50' : loadingKind === 'flat per-mille' ? 'e.g. 2.5' : 'e.g. 5000'}
                className="h-8 rounded-md border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          </div>
        </div>
      )}

      {/* APPROVED_WITH_EXCLUSION */}
      {outcome === 'APPROVED_WITH_EXCLUSION' && (
        <div className="rounded-lg border border-border/40 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="text-body-sm font-medium text-foreground">
              Exclusions <span className="text-muted-foreground font-normal">(at least one required — BR-PRP-42)</span>
            </p>
            <button type="button" onClick={addExclusion}
              className="inline-flex items-center gap-1 text-body-sm text-primary hover:underline">
              <Plus className="size-3" /> Add exclusion
            </button>
          </div>
          {exclusions.length === 0 && (
            <p className="text-body-sm text-muted-foreground text-center py-2">No exclusions added yet.</p>
          )}
          {exclusions.map((ex, i) => (
            <div key={ex.id} className="flex flex-col gap-2 p-3 rounded-md border border-border/30 bg-muted/10">
              <div className="flex items-center justify-between">
                <span className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wide">Exclusion {i + 1}</span>
                <button type="button" onClick={() => removeExclusion(ex.id)}
                  className="text-muted-foreground hover:text-red-600 transition-colors">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-caption-sm text-muted-foreground">Benefit Code *</label>
                  <input type="text" value={ex.benefitCode}
                    onChange={e => updateExclusion(ex.id, 'benefitCode', e.target.value)}
                    placeholder="e.g. GTC-AD-001"
                    className="h-7 rounded border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-caption-sm text-muted-foreground">Suppressed Claim Causes</label>
                  <input type="text" value={ex.suppressedCauses}
                    onChange={e => updateExclusion(ex.id, 'suppressedCauses', e.target.value)}
                    placeholder="e.g. Pre-existing cardiac"
                    className="h-7 rounded border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-caption-sm text-muted-foreground">Reason (optional)</label>
                <input type="text" value={ex.reason}
                  onChange={e => updateExclusion(ex.id, 'reason', e.target.value)}
                  placeholder="e.g. Declared hypertension on proposal form"
                  className="h-7 rounded border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* COUNTER_OFFER */}
      {outcome === 'COUNTER_OFFER' && (
        <div className="rounded-lg border border-border/40 p-4 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-body-sm font-medium text-foreground">Revised Cover (₹) *</label>
              <input type="number" min="0" value={revisedCover}
                onChange={e => setRevisedCover(e.target.value)}
                placeholder="e.g. 2500000"
                className="h-8 rounded-md border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-body-sm font-medium text-foreground">Revised Premium (₹)</label>
              <input type="number" min="0" value={revisedPremium}
                onChange={e => setRevisedPremium(e.target.value)}
                placeholder="e.g. 12000"
                className="h-8 rounded-md border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-body-sm font-medium text-foreground">Conditions</label>
            <textarea rows={3} value={coTerms} onChange={e => setCoTerms(e.target.value)}
              placeholder="List any conditions attached to this counter-offer…"
              className="rounded-md border border-input bg-background px-3 py-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none" />
          </div>
          <p className="text-caption-sm text-warning-emphasis bg-warning-subtle rounded px-3 py-2 border border-warning-border">
            A counter-offer does not close this case — it stays open pending the member&apos;s acceptance or rejection.
          </p>
        </div>
      )}

      {/* DECLINED */}
      {outcome === 'DECLINED' && (
        <div className="flex flex-col gap-1.5">
          <label className="text-body-sm font-medium text-foreground">Reason for Decline</label>
          <textarea rows={3} value={reasonText} onChange={e => setReasonText(e.target.value)}
            placeholder="State the reason for declining this assessment case…"
            className="rounded-md border border-input bg-background px-3 py-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none" />
        </div>
      )}

      {/* POSTPONED */}
      {outcome === 'POSTPONED' && (
        <div className="flex flex-col gap-1.5">
          <label className="text-body-sm font-medium text-foreground">Reason for Postponement (optional)</label>
          <textarea rows={2} value={reasonText} onChange={e => setReasonText(e.target.value)}
            placeholder="Note the reason for postponing this decision…"
            className="rounded-md border border-input bg-background px-3 py-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none" />
          <p className="text-caption-sm text-muted-foreground">Postponed cases remain open and workable — no terminal action is taken.</p>
        </div>
      )}

      {/* Second officer — MANAGER / RI Referral */}
      {needsSecond && (
        <div className="rounded-lg border border-accent-1-border bg-accent-1-subtle/60 p-4 flex flex-col gap-2">
          <p className="text-body-sm font-semibold text-violet-900">
            {band === 'REINSURANCE_REFERRAL' ? 'Reinsurance Contact (Second Officer)' : 'Second Officer'} — Required
          </p>
          <p className="text-caption-sm text-accent-1-emphasis">
            {band === 'REINSURANCE_REFERRAL'
              ? 'RI decisions must be co-recorded by the reinsurance contact — cannot be the same person as the recorder (BR-PRP-40).'
              : 'Manager decisions require a second officer distinct from you (BR-PRP-40). Enter their full name or ID.'}
          </p>
          <input type="text" value={secondOfficer}
            onChange={e => { setSecondOfficer(e.target.value); setSecondOfficerError(''); }}
            placeholder={band === 'REINSURANCE_REFERRAL' ? 'Reinsurance contact name / ID' : 'Second officer name / ID'}
            className="h-8 rounded-md border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" />
          {secondOfficerError && (
            <p className="text-body-sm text-red-600 flex items-center gap-1">
              <AlertTriangle className="size-3 shrink-0" />
              {secondOfficerError}
            </p>
          )}
        </div>
      )}

      {/* Submit */}
      <div className="flex items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={!isValid}
          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md text-body-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-colors"
        >
          Record Decision
        </button>
        <span className="text-caption-sm text-muted-foreground">
          {outcome === 'COUNTER_OFFER'
            ? 'Case stays open — awaiting member response.'
            : outcome === 'POSTPONED'
            ? 'Case stays open — no terminal action.'
            : needsSecond
            ? 'Requires second-officer confirmation. Decision closes the case on submit.'
            : 'Decision will close this assessment case.'}
        </span>
      </div>
    </form>
  );
}

function AwaitingDecisionBanner() {
  return (
    <div className="rounded-xl border border-border/40 px-4 py-5 flex items-center gap-3 text-body">
      <Clock className="size-4 shrink-0 text-blue-400" />
      <span className="text-foreground font-medium">Awaiting underwriter decision</span>
      <span className="text-muted-foreground text-body-sm">— no action available for your role on this case.</span>
    </div>
  );
}

function CounterOfferPendingBanner() {
  return (
    <div className="rounded-xl border border-info-border bg-info-subtle/50 px-4 py-4 flex items-center gap-3">
      <Gavel className="size-4 text-blue-500 shrink-0" />
      <div>
        <p className="text-body font-medium text-blue-800">Counter-offer issued — awaiting member response</p>
        <p className="text-body-sm text-blue-600 mt-0.5">
          The case remains open. It will close once the member accepts or rejects the counter-offer terms.
        </p>
      </div>
    </div>
  );
}

// ─── Cession failure banner ──────────────────────────────────────────────────

function CessionFailureBanner() {
  const router = useRouter();
  const params = useParams<{ proposalId: string; memberId: string }>();

  return (
    <div className="rounded-xl border border-accent-3-border bg-accent-3-subtle overflow-hidden">
      <div className="px-4 py-2.5 border-b border-accent-3-border flex items-center gap-2">
        <AlertTriangle className="size-3.5 text-accent-3-emphasis shrink-0" />
        <h4 className="text-caption-sm font-semibold text-orange-800 uppercase tracking-wider flex-1">
          Case Reopened — Reinsurance Placement Failed
        </h4>
      </div>
      <div className="px-4 py-3 flex items-start justify-between gap-4">
        <p className="text-body-sm text-orange-900">
          A reinsurance placement attempt failed on this member’s excess cover. This assessment
          case has been reopened — a fresh underwriting decision is required before cover can be placed.
        </p>
        <button
          type="button"
          onClick={() =>
            router.replace(
              `/policy/proposals/${params.proposalId}/members/${params.memberId}?tab=cession`,
              { scroll: false },
            )
          }
          className="shrink-0 text-body-sm font-semibold text-orange-800 underline underline-offset-2 whitespace-nowrap"
        >
          See Cession →
        </button>
      </div>
    </div>
  );
}

// ─── Superseded wrapper ───────────────────────────────────────────────────────────

function SupersededWrapper({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      <div className="absolute top-2.5 right-2.5 z-10">
        <span className="text-micro font-bold uppercase tracking-widest text-accent-3-emphasis bg-accent-3-subtle border border-accent-3-border px-2 py-0.5 rounded">
          Superseded
        </span>
      </div>
      <div className="opacity-50 pointer-events-none ring-1 ring-orange-200/60 rounded-xl">
        {children}
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MemberAssessmentTab({ member }: { member: AssessmentMember }) {
  const { assessmentCase, memberRequirements = [], route } = member;
  const { role } = useRole();
  const cessionFailureFromStore = useCessionStore((s) => s.getItem(member.memberRef));
  const recordAssessmentDisposition = useAssessmentDispositionStore((s) => s.record);
  // Also check seed-data priorRounds so the 'reopened' banner works without visiting cession tab first
  const seedPriorFailed = member.cessionCase?.priorRounds?.at(-1)?.placementFailed ?? false;
  const cessionFailure = cessionFailureFromStore ?? (seedPriorFailed ? { placementFailed: true } as const : undefined);

  // Local disposition state — starts from server data, updated on submit
  const [localDisposition, setLocalDisposition] = useState<AssessmentDisposition | undefined>(
    assessmentCase?.disposition,
  );
  const [localDecisionRecord, setLocalDecisionRecord] = useState<AssessmentDecisionRecord | undefined>(
    assessmentCase?.decisionRecord,
  );
  const [counterOfferPending, setCounterOfferPending] = useState(
    assessmentCase?.disposition?.outcome === 'COUNTER_OFFER',
  );
  // Tracks whether a new UW decision was recorded after a cession failure
  const [postCessionDecision, setPostCessionDecision] = useState(false);

  // Case is “reopened” when cession failed and no new decision has been taken yet
  const caseReopened = !!cessionFailure?.placementFailed && !postCessionDecision;

  if (!assessmentCase) {
    return (
      <div className="p-5 flex flex-col gap-4 ">
        <NoCaseState route={route} />
      </div>
    );
  }

  const TERMINAL = new Set(['CLOSED', 'APPROVED', 'WAIVED', 'CANCELLED']);
  const blockers = memberRequirements.filter(
    r =>
      (r.type === 'MEDICAL_EVIDENCE' || r.type === 'ADDITIONAL_INFO') &&
      !TERMINAL.has(r.status),
  );

  const hasBlockers  = blockers.length > 0;
  const hasDecision  = !!localDisposition;
  const coverUnderReview = member.excessCover ?? member.baseCover ?? 0;
  const coverKind: 'GTL' | 'GCL' = member.coverSchemeType === 'GCL' ? 'GCL' : 'GTL';

  // Derive effective closed-at: terminal outcomes close the case immediately
  const isTerminalOutcome = (o?: string) =>
    o && o !== 'COUNTER_OFFER' && o !== 'POSTPONED';
  const effectiveClosedAt =
    assessmentCase.closedAt ??
    (hasDecision && isTerminalOutcome(localDisposition?.outcome)
      ? localDisposition!.recordedAt
      : undefined);

  function handleFormSubmit(result: FormResult) {
    setLocalDisposition(result.disposition);
    setLocalDecisionRecord(result.decisionRecord);
    setCounterOfferPending(result.stayOpen && result.disposition.outcome === 'COUNTER_OFFER');
    // Publish to store so the Deviation tab can react without a reload
    recordAssessmentDisposition(member.memberRef, result.disposition);
    if (cessionFailure?.placementFailed) {
      setPostCessionDecision(true);
    }
  }

  return (
    <div className="p-5 flex flex-col gap-4 ">
      {/* Case status — reflects live close from local submission */}
      <CaseStatusPanel ac={{ ...assessmentCase, closedAt: effectiveClosedAt }} />
      <TriggersPanel triggers={assessmentCase.triggers} />
      <AuthorityPanel band={assessmentCase.authorityBand} />

      {/* Blockers — always shown when present, gate the decision area */}
      {hasBlockers && <DependencyPanel blockers={blockers} />}

      {/* Cession failure banner — shown when case is reopened due to failed placement */}
      {caseReopened && <CessionFailureBanner />}

      {/* Decision area — REOPENED: show superseded old decision + fresh recording form */}
      {!hasBlockers && caseReopened && (
        <>
          {localDisposition && (
            <SupersededWrapper>
              <DispositionPanel disposition={localDisposition} />
            </SupersededWrapper>
          )}
          {role === 'UNDERWRITER' ? (
            <RecordUwDispositionForm
              ac={assessmentCase}
              coverUnderReview={coverUnderReview}
              coverKind={coverKind}
              onSubmit={handleFormSubmit}
            />
          ) : (
            <AwaitingDecisionBanner />
          )}
        </>
      )}

      {/* Decision area — NORMAL decided */}
      {!hasBlockers && !caseReopened && hasDecision && (
        <>
          {counterOfferPending && <CounterOfferPendingBanner />}
          <DispositionPanel disposition={localDisposition!} />
          {localDisposition?.outcome === 'APPROVED_WITH_EXCLUSION' && <DeviationPointer />}
          {localDecisionRecord && (
            <DecisionRecordPanel
              record={localDecisionRecord}
              band={assessmentCase.authorityBand}
            />
          )}
        </>
      )}

      {/* Decision area — NORMAL undecided */}
      {!hasBlockers && !caseReopened && !hasDecision && (
        role === 'UNDERWRITER' ? (
          <RecordUwDispositionForm
            ac={assessmentCase}
            coverUnderReview={coverUnderReview}
            coverKind={coverKind}
            onSubmit={handleFormSubmit}
          />
        ) : (
          <AwaitingDecisionBanner />
        )
      )}
    </div>
  );
}
