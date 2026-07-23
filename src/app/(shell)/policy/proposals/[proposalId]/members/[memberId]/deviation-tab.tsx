'use client';

import { useState } from 'react';
import {
  GitFork, ArrowRight, TrendingUp, TrendingDown, Minus, User, AlertTriangle,
  CheckCircle2, Clock, FileText, ShieldCheck, X,
} from 'lucide-react';
import { useRouter, useParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useRole } from '@/hooks/useRole';
import { useDeviationStore, type DeviationStoreItem, type DeviationKind as StoreDeviationKind } from '@/stores/deviationStore';
import type { MemberAssessmentCase } from './assessment-tab';

// ─── Types ────────────────────────────────────────────────────────────────────

export type DeviationKind =
  | 'BENEFIT_EXCLUSION'
  | 'RIDER_REMOVED'
  | 'SUM_CAPPED'
  | 'CLAIM_CAUSE_SUPPRESSION'
  | 'WAITING_PERIOD'
  | 'DEDUCTIBLE'
  | 'COPAY';

export type EndorsementStage = 'PENDING' | 'STAGED' | 'APPLIED';

export interface DeviationActor {
  name: string;
  role: string;
}

export interface MemberDeviationRecord {
  deviationRef: string;
  kind: DeviationKind;
  // Before / after — human-readable, not raw values
  originalValue: string;
  newValue: string;
  // Premium impact — signed (negative = reduction)
  premiumDelta?: number;
  premiumDeltaNote?: string;
  // Originator — must trace back to an assessment case
  originatorRef: string;
  originator: DeviationActor;
  originatedAt: string;
  // Secondary approver — must be a different person from originator
  secondaryApprover?: DeviationActor;
  secondaryApprovedAt?: string;
  // Staged endorsement
  endorsementRef?: string;
  endorsementStage: EndorsementStage;
}

export interface DeviationMember {
  memberRef: string;
  name: string;
  deviationRecord?: MemberDeviationRecord;
  // Assessment context — used to determine if APPROVED_WITH_EXCLUSION triggered a deviation
  assessmentCase?: MemberAssessmentCase;
  excessCover?: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number) {
  return `₹${Math.abs(n).toLocaleString('en-IN')}`;
}

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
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

// ─── Kind config ──────────────────────────────────────────────────────────────

const KIND_CFG: Record<DeviationKind, { label: string; badgeCls: string }> = {
  BENEFIT_EXCLUSION:       { label: 'Benefit Exclusion',           badgeCls: 'bg-destructive-subtle text-red-800 border-destructive-border'        },
  RIDER_REMOVED:           { label: 'Rider Removed',               badgeCls: 'bg-warning-subtle text-amber-800 border-warning-border'  },
  SUM_CAPPED:              { label: 'Sum Capped',                  badgeCls: 'bg-warning-subtle text-amber-800 border-warning-border'  },
  CLAIM_CAUSE_SUPPRESSION: { label: 'Claim Cause Suppression',     badgeCls: 'bg-accent-3-subtle text-orange-800 border-accent-3-border'},
  WAITING_PERIOD:          { label: 'Waiting Period Applied',      badgeCls: 'bg-info-subtle text-blue-800 border-info-border'     },
  DEDUCTIBLE:              { label: 'Deductible Applied',          badgeCls: 'bg-accent-1-subtle text-violet-800 border-accent-1-border'},
  COPAY:                   { label: 'Co-payment Applied',          badgeCls: 'bg-accent-1-subtle text-violet-800 border-accent-1-border'},
};

// ─── No-deviation null state ──────────────────────────────────────────────────

function NullState() {
  return (
    <div className="rounded-xl border border-border/40 px-4 py-14 flex flex-col items-center gap-2 text-muted-foreground">
      <GitFork className="size-7 text-muted-foreground/25" />
      <p className="text-body font-medium mt-1">No coverage deviation on this member</p>
      <p className="text-body-sm text-center max-w-sm text-muted-foreground/80">
        Cover matches the terms originally requested and assessed — no endorsement will be applied on policy handoff.
      </p>
    </div>
  );
}

// ─── Kind panel ───────────────────────────────────────────────────────────────

function KindPanel({ record }: { record: MemberDeviationRecord }) {
  const cfg = KIND_CFG[record.kind];
  return (
    <PanelCard
      title="Deviation"
      badge={
        <span className={cn(
          'text-caption-sm font-semibold px-2 py-0.5 rounded border',
          cfg.badgeCls,
        )}>
          {cfg.label}
        </span>
      }
    >
      <KVRow label="Deviation Reference" value={record.deviationRef} mono />
    </PanelCard>
  );
}

// ─── Before / after panel ─────────────────────────────────────────────────────

function BeforeAfterPanel({ record }: { record: MemberDeviationRecord }) {
  return (
    <div className="rounded-xl overflow-hidden border border-border/40">
      <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20">
        <h4 className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Coverage Change
        </h4>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] gap-0 divide-x divide-border/20">
        {/* Before */}
        <div className="px-4 py-4">
          <p className="text-caption-sm text-muted-foreground uppercase tracking-wider mb-2">
            Before (original)
          </p>
          <p className="text-body-sm font-medium text-foreground leading-relaxed">
            {record.originalValue}
          </p>
        </div>

        {/* Arrow */}
        <div className="flex items-center justify-center px-3">
          <ArrowRight className="size-4 text-muted-foreground/40 shrink-0" />
        </div>

        {/* After */}
        <div className="px-4 py-4">
          <p className="text-caption-sm text-warning-emphasis uppercase tracking-wider mb-2 font-semibold">
            After (applied)
          </p>
          <p className="text-body-sm font-semibold text-foreground leading-relaxed">
            {record.newValue}
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Premium delta panel ──────────────────────────────────────────────────────

function PremiumDeltaPanel({ record }: { record: MemberDeviationRecord }) {
  const { premiumDelta, premiumDeltaNote } = record;
  if (premiumDelta == null) return null;

  const isIncrease = premiumDelta > 0;
  const isReduction = premiumDelta < 0;
  const isNeutral   = premiumDelta === 0;

  return (
    <div className={cn(
      'rounded-xl border overflow-hidden',
      isIncrease  ? 'border-warning-border bg-warning-subtle'  :
      isReduction ? 'border-success-border bg-success-subtle'  :
                    'border-border/40 bg-muted/10',
    )}>
      <div className={cn(
        'px-4 py-2.5 border-b flex items-center gap-2',
        isIncrease  ? 'border-warning-border' :
        isReduction ? 'border-success-border' :
                      'border-border/20',
      )}>
        {isIncrease  && <TrendingUp   className="size-3.5 text-amber-600 shrink-0" />}
        {isReduction && <TrendingDown className="size-3.5 text-green-600 shrink-0" />}
        {isNeutral   && <Minus        className="size-3.5 text-muted-foreground/50 shrink-0" />}
        <h4 className={cn(
          'text-caption-sm font-semibold uppercase tracking-wider',
          isIncrease  ? 'text-amber-800' :
          isReduction ? 'text-green-800' :
                        'text-muted-foreground',
        )}>
          Premium Impact
        </h4>
      </div>
      <div className="px-4 py-3">
        <div className="flex items-baseline gap-2">
          <span className={cn(
            'text-heading font-bold',
            isIncrease  ? 'text-warning-emphasis' :
            isReduction ? 'text-success-emphasis' :
                          'text-muted-foreground',
          )}>
            {isIncrease  && `+${fmtINR(premiumDelta)}`}
            {isReduction && `−${fmtINR(premiumDelta)}`}
            {isNeutral   && 'No change'}
          </span>
          {!isNeutral && (
            <span className="text-body-sm text-muted-foreground">per annum</span>
          )}
        </div>
        {premiumDeltaNote && (
          <p className="text-caption text-muted-foreground mt-1">{premiumDeltaNote}</p>
        )}
      </div>
    </div>
  );
}

// ─── Originator & secondary approver panel ────────────────────────────────────

function ActorPanel({ record }: { record: MemberDeviationRecord }) {
  const router = useRouter();
  const params = useParams<{ proposalId: string; memberId: string }>();

  // Data-integrity check — secondary approver must differ from originator
  const isSamePerson =
    record.secondaryApprover != null &&
    record.secondaryApprover.name.trim().toLowerCase() ===
      record.originator.name.trim().toLowerCase();

  return (
    <PanelCard
      title="Decision Record"
      badge={<User className="size-3.5 text-muted-foreground/50" />}
    >
      {/* Originator */}
      <div className="py-2.5 flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-caption-sm text-muted-foreground uppercase tracking-wider">
            Originator
          </span>
          <span className="text-body-sm font-medium text-foreground">{record.originator.name}</span>
          <span className="text-caption text-muted-foreground">{record.originator.role}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-caption-sm text-muted-foreground">{fmtDateTime(record.originatedAt)}</span>
          {/* Link back to assessment */}
          <button
            type="button"
            onClick={() =>
              router.replace(
                `/policy/proposals/${params.proposalId}/members/${params.memberId}?tab=assessment`,
                { scroll: false },
              )
            }
            className="inline-flex items-center gap-1 text-caption-sm text-muted-foreground/70 hover:text-foreground underline underline-offset-2"
          >
            <ShieldCheck className="size-2.5" />
            {record.originatorRef}
          </button>
        </div>
      </div>

      {/* Secondary approver */}
      {record.secondaryApprover ? (
        <>
          <div className={cn(
            'py-2.5 flex items-start justify-between gap-3',
            isSamePerson && 'bg-destructive-subtle -mx-4 px-4',
          )}>
            <div className="flex flex-col gap-0.5">
              <span className="text-caption-sm text-muted-foreground uppercase tracking-wider">
                Secondary Approver
              </span>
              <span className={cn(
                'text-body-sm font-medium',
                isSamePerson ? 'text-destructive-emphasis' : 'text-foreground',
              )}>
                {record.secondaryApprover.name}
              </span>
              <span className="text-caption text-muted-foreground">
                {record.secondaryApprover.role}
              </span>
            </div>
            {record.secondaryApprovedAt && (
              <span className="text-caption-sm text-muted-foreground shrink-0">
                {fmtDateTime(record.secondaryApprovedAt)}
              </span>
            )}
          </div>

          {/* Integrity flag */}
          {isSamePerson && (
            <div className="py-2 flex items-start gap-1.5 text-body-sm text-destructive-emphasis">
              <AlertTriangle className="size-3 shrink-0 mt-0.5" />
              <span>
                <strong>Data-integrity issue:</strong> the secondary approver is the same person
                as the originator ({record.originator.name}). A deviation record requires two
                distinct officers. This must be corrected before policy handoff.
              </span>
            </div>
          )}
        </>
      ) : (
        <div className="py-2 flex items-center gap-1.5 text-body-sm text-warning-emphasis">
          <AlertTriangle className="size-3 shrink-0" />
          <span>Secondary approver not yet recorded — required before this deviation can be endorsed.</span>
        </div>
      )}
    </PanelCard>
  );
}

// ─── Endorsement staging panel ────────────────────────────────────────────────

const STAGE_CFG: Record<EndorsementStage, {
  Icon: React.FC<{ className?: string }>;
  borderCls: string;
  headerCls: string;
  chipCls: string;
  label: string;
}> = {
  PENDING: {
    Icon: Clock,
    borderCls: 'border-border/40',
    headerCls: 'border-border/20 bg-muted/20',
    chipCls:   'bg-muted text-muted-foreground border-border',
    label:     'Pending',
  },
  STAGED: {
    Icon: FileText,
    borderCls: 'border-warning-border',
    headerCls: 'border-warning-border bg-warning-subtle',
    chipCls:   'bg-warning-subtle text-amber-800 border-warning-border',
    label:     'Staged',
  },
  APPLIED: {
    Icon: CheckCircle2,
    borderCls: 'border-success-border',
    headerCls: 'border-success-border bg-success-subtle',
    chipCls:   'bg-success-subtle text-green-800 border-success-border',
    label:     'Applied',
  },
};

function EndorsementPanel({ record }: { record: MemberDeviationRecord }) {
  const cfg = STAGE_CFG[record.endorsementStage];
  const { Icon } = cfg;

  const stageNote = (() => {
    switch (record.endorsementStage) {
      case 'PENDING':
        return 'This deviation will generate a policy endorsement once the proposal is handed off to the Policy module. Reference will be assigned at that point.';
      case 'STAGED':
        return "Endorsement staged \u2014 it will be applied to the member\u2019s policy certificate when the proposal is issued.";
      case 'APPLIED':
        return 'Endorsement applied to the policy certificate.';
    }
  })();

  return (
    <div className={cn('rounded-xl overflow-hidden border', cfg.borderCls)}>
      <div className={cn(
        'px-4 py-2.5 border-b flex items-center justify-between gap-3',
        cfg.headerCls,
      )}>
        <div className="flex items-center gap-1.5">
          <Icon className="size-3.5 text-muted-foreground/60 shrink-0" />
          <h4 className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Staged Endorsement
          </h4>
        </div>
        <span className={cn(
          'text-caption-sm font-semibold px-1.5 py-0.5 rounded border',
          cfg.chipCls,
        )}>
          {cfg.label}
        </span>
      </div>
      <div className="px-4 divide-y divide-border/20">
        {record.endorsementRef ? (
          <KVRow label="Endorsement Reference" value={record.endorsementRef} mono />
        ) : (
          <div className="py-1.5">
            <span className="text-body-sm text-muted-foreground italic">
              Reference not yet assigned
            </span>
          </div>
        )}
        <div className="py-2.5">
          <p className="text-body-sm text-muted-foreground">{stageNote}</p>
        </div>
      </div>
    </div>
  );
}

// ─── Kind options for the registration form ──────────────────────────────────

const KIND_OPTIONS: { value: StoreDeviationKind; label: string }[] = [
  { value: 'BENEFIT_EXCLUSION',       label: 'Benefit Exclusion' },
  { value: 'RIDER_REMOVED',           label: 'Rider Removed' },
  { value: 'SUM_CAPPED',              label: 'Sum Capped' },
  { value: 'CLAIM_CAUSE_SUPPRESSION', label: 'Claim Cause Suppression' },
  { value: 'WAITING_PERIOD',          label: 'Waiting Period' },
  { value: 'DEDUCTIBLE',              label: 'Deductible Applied' },
  { value: 'COPAY',                   label: 'Co-payment Applied' },
];

// ─── Helper: build MemberDeviationRecord from a store item ───────────────────

function storeItemToRecord(item: DeviationStoreItem): MemberDeviationRecord {
  return {
    deviationRef: item.id,
    kind: item.kind as DeviationKind,
    originalValue: item.originalValue,
    newValue: item.newValue,
    premiumDelta: item.premiumDelta,
    premiumDeltaNote: item.premiumDeltaNote,
    originatorRef: item.originatorRef,
    originator: { name: item.originatorName, role: item.originatorRole },
    originatedAt: item.submittedAt,
    secondaryApprover: item.approverName
      ? { name: item.approverName, role: item.approverRole ?? 'UW Manager' }
      : undefined,
    secondaryApprovedAt: item.approvedAt,
    endorsementRef: item.endorsementRef,
    endorsementStage: item.status === 'APPROVED' ? 'STAGED' : 'PENDING',
  };
}

// ─── Register Deviation Form ──────────────────────────────────────────────────

function RegisterDeviationForm({
  ac,
  memberRef,
  memberName,
  proposalId,
  rejectionReason,
  onSubmitted,
}: {
  ac: MemberAssessmentCase;
  memberRef: string;
  memberName: string;
  proposalId: string;
  rejectionReason?: string;
  onSubmitted: () => void;
}) {
  const { userId, userName, role } = useRole();
  const submit = useDeviationStore((s) => s.submit);

  const exclusionBenefits = ac.disposition?.excludedBenefits ?? [];
  const defaultNewValue = exclusionBenefits.length > 0
    ? `${exclusionBenefits.join('; ')} excluded from excess cover. Base cover remains unrestricted.`
    : '';

  const [kind,           setKind]          = useState<StoreDeviationKind>('BENEFIT_EXCLUSION');
  const [originalValue,  setOriginalValue]  = useState('Full sum insured applicable — no benefit exclusion applied to this member.');
  const [newValue,       setNewValue]       = useState(defaultNewValue);
  const [premiumDelta,   setPremiumDelta]   = useState('');
  const [deltaNote,      setDeltaNote]      = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submit({
      id: `DEV-${memberRef}-${Date.now().toString(36).toUpperCase()}`,
      memberRef,
      memberName,
      proposalId,
      kind,
      originalValue: originalValue.trim(),
      newValue: newValue.trim(),
      premiumDelta: premiumDelta.trim() ? parseFloat(premiumDelta) : undefined,
      premiumDeltaNote: deltaNote.trim() || undefined,
      originatorId: userId,
      originatorName: userName,
      originatorRole: role,
      originatorRef: ac.caseRef,
      submittedAt: new Date().toISOString(),
    });
    onSubmitted();
  }

  const isValid = originalValue.trim().length > 0 && newValue.trim().length > 0;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {/* Rejection notice (re-register flow) */}
      {rejectionReason && (
        <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-3 flex items-start gap-2.5">
          <AlertTriangle className="size-4 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-body-sm font-semibold text-red-800">UW Manager rejected this registration</p>
            <p className="text-body-sm text-destructive-emphasis mt-0.5">{rejectionReason}</p>
            <p className="text-caption-sm text-red-600 mt-1">Review the reason above and re-register with corrections.</p>
          </div>
        </div>
      )}

      {/* Context strip */}
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20">
          <h4 className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wider">Originating Assessment</h4>
        </div>
        <div className="px-4 py-3 flex flex-col gap-1.5 text-body-sm">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground w-28 shrink-0">Case Reference</span>
            <span className="font-mono font-medium text-foreground">{ac.caseRef}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground w-28 shrink-0">Decision</span>
            <span className="font-medium text-warning-emphasis">Approved — with Exclusion</span>
          </div>
          {exclusionBenefits.length > 0 && (
            <div className="flex items-start gap-2">
              <span className="text-muted-foreground w-28 shrink-0 pt-0.5">Excluded</span>
              <div className="flex flex-wrap gap-1">
                {exclusionBenefits.map((b) => (
                  <span key={b} className="inline-flex px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-warning-subtle text-amber-800 border-warning-border">{b}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Form fields */}
      <div className="flex flex-col gap-1.5">
        <label className="text-body-sm font-medium text-foreground">Deviation Kind</label>
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as StoreDeviationKind)}
          className="h-9 rounded-md border border-input bg-background px-2 text-body focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {KIND_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-body-sm font-medium text-foreground">Original Value (before)</label>
        <textarea
          rows={2}
          value={originalValue}
          onChange={(e) => setOriginalValue(e.target.value)}
          className="rounded-md border border-input bg-background px-3 py-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-body-sm font-medium text-foreground">New Value (after exclusion) *</label>
        <textarea
          rows={2}
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          className="rounded-md border border-input bg-background px-3 py-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label className="text-body-sm font-medium text-foreground">Premium Delta (₹, signed)</label>
          <input
            type="number"
            step="1"
            value={premiumDelta}
            onChange={(e) => setPremiumDelta(e.target.value)}
            placeholder="e.g. 0 or -1200"
            className="h-8 rounded-md border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-body-sm font-medium text-foreground">Delta Note (optional)</label>
          <input
            type="text"
            value={deltaNote}
            onChange={(e) => setDeltaNote(e.target.value)}
            placeholder="e.g. No adjustment — exclusion in lieu of loading"
            className="h-8 rounded-md border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
      </div>

      {/* Originator (read-only) */}
      <div className="rounded-lg border border-border/30 bg-muted/10 px-4 py-3 flex items-center justify-between text-body-sm">
        <span className="text-muted-foreground">Originator (you)</span>
        <span className="font-medium text-foreground">{userName} · {role}</span>
      </div>

      <div className="flex items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={!isValid}
          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md text-body-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-colors"
        >
          Submit for UW Manager Sign-off
        </button>
        <span className="text-caption-sm text-muted-foreground">Routes to the UW Manager approvals worklist.</span>
      </div>
    </form>
  );
}

// ─── Awaiting sign-off banners ────────────────────────────────────────────────

function AwaitingApprovalBanner() {
  return (
    <div className="rounded-xl border border-border/40 px-4 py-5 flex items-center gap-3">
      <Clock className="size-4 text-blue-400 shrink-0" />
      <div>
        <p className="text-body font-medium text-foreground">Awaiting sign-off from UW Manager</p>
        <p className="text-body-sm text-muted-foreground mt-0.5">
          This deviation has been registered and is pending UW Manager approval before a staged endorsement can be generated.
        </p>
      </div>
    </div>
  );
}

function AwaitingRegistrationBanner() {
  return (
    <div className="rounded-xl border border-border/40 px-4 py-5 flex items-center gap-3">
      <GitFork className="size-4 text-amber-400 shrink-0" />
      <div>
        <p className="text-body font-medium text-foreground">Deviation pending Ops registration</p>
        <p className="text-body-sm text-muted-foreground mt-0.5">
          A benefit exclusion was recorded on this member. Ops will register the formal deviation before UW Manager sign-off.
        </p>
      </div>
    </div>
  );
}

// ─── UW Manager approval panel ────────────────────────────────────────────────

function UwManagerApprovalPanel({
  item,
  onApprove,
  onReject,
}: {
  item: DeviationStoreItem;
  onApprove: () => void;
  onReject: (reason: string) => void;
}) {
  const router = useRouter();
  const params = useParams<{ proposalId: string; memberId: string }>();
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const record = storeItemToRecord(item);

  return (
    <div className="flex flex-col gap-4">
      {/* Summary panels (reuse existing read-only components) */}
      <KindPanel record={record} />
      <BeforeAfterPanel record={record} />
      {item.premiumDelta != null && <PremiumDeltaPanel record={record} />}

      {/* Originator + link back to assessment */}
      <PanelCard title="Decision Record" badge={<User className="size-3.5 text-muted-foreground/50" />}>
        <div className="py-2.5 flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-caption-sm text-muted-foreground uppercase tracking-wider">Originator</span>
            <span className="text-body-sm font-medium text-foreground">{item.originatorName}</span>
            <span className="text-caption text-muted-foreground">{item.originatorRole}</span>
          </div>
          <div className="flex flex-col items-end gap-0.5">
            <span className="text-caption-sm text-muted-foreground">
              {new Date(item.submittedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </span>
            <button
              type="button"
              onClick={() => router.replace(
                `/policy/proposals/${params.proposalId}/members/${params.memberId}?tab=assessment`,
                { scroll: false },
              )}
              className="inline-flex items-center gap-1 text-caption-sm text-muted-foreground/70 hover:text-foreground underline underline-offset-2"
            >
              <ShieldCheck className="size-2.5" />
              {item.originatorRef} — view assessment decision
            </button>
          </div>
        </div>
      </PanelCard>

      {/* Actions */}
      <div className="rounded-xl border border-border/40 p-4 flex flex-col gap-3">
        <p className="text-body-sm font-medium text-foreground">UW Manager Sign-off</p>
        {!showReject ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onApprove}
              className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md text-body-sm font-medium border border-green-300 bg-success-subtle text-green-800 hover:bg-green-100 transition-colors"
            >
              <CheckCircle2 className="size-3.5" />
              Approve Deviation
            </button>
            <button
              type="button"
              onClick={() => setShowReject(true)}
              className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md text-body-sm font-medium border border-destructive-border bg-destructive-subtle text-destructive-emphasis hover:bg-red-100 transition-colors"
            >
              Reject
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-body-sm font-medium text-foreground">Rejection Reason (required)</p>
              <button type="button" onClick={() => setShowReject(false)} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="size-3.5" />
              </button>
            </div>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="State the reason for rejecting this deviation registration…"
              className="rounded-md border border-input bg-background px-3 py-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
            />
            <button
              type="button"
              disabled={!rejectReason.trim()}
              onClick={() => onReject(rejectReason)}
              className="self-start inline-flex items-center h-8 px-4 rounded-md text-body-sm font-medium border border-red-300 bg-destructive-subtle text-red-800 hover:bg-red-100 disabled:opacity-50 disabled:pointer-events-none transition-colors"
            >
              Confirm Rejection
            </button>
          </div>
        )}
        <p className="text-caption-sm text-muted-foreground">
          Approving generates a staged endorsement reference. Rejecting returns the registration to Ops for correction.
        </p>
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MemberDeviationTab({ member }: { member: DeviationMember }) {
  const { memberRef, name, deviationRecord, assessmentCase } = member;
  const { role, userId, userName } = useRole();
  const params = useParams<{ proposalId: string; memberId: string }>();

  const storeItem    = useDeviationStore((s) => s.getItem(memberRef));
  const approveItem  = useDeviationStore((s) => s.approve);
  const rejectItem   = useDeviationStore((s) => s.reject);
  const reregisterItem = useDeviationStore((s) => s.reregister);

  // Re-register clears the rejected item — triggers a re-render showing the form
  const [, forceUpdate] = useState(0);
  function handleReregister() {
    reregisterItem(memberRef);
    forceUpdate((n) => n + 1);
  }

  const proposalId = params.proposalId;
  const hasExclusion = assessmentCase?.disposition?.outcome === 'APPROVED_WITH_EXCLUSION';
  const isOps = role === 'OPS' || role === 'OPS_MEMBER';
  const isUwManager = role === 'UW_MANAGER';

  // ── STATE: Store item exists (highest priority) ───────────────────────────
  if (storeItem) {
    if (storeItem.status === 'AWAITING_APPROVAL') {
      const isOriginator = storeItem.originatorId === userId;

      return (
        <div className="p-5 flex flex-col gap-4 ">
          {isUwManager && !isOriginator ? (
            <UwManagerApprovalPanel
              item={storeItem}
              onApprove={() =>
                approveItem({ memberRef, approverId: userId, approverName: userName, approverRole: role })
              }
              onReject={(reason) =>
                rejectItem({ memberRef, approverId: userId, approverName: userName, approverRole: role, reason })
              }
            />
          ) : (
            <AwaitingApprovalBanner />
          )}
        </div>
      );
    }

    if (storeItem.status === 'APPROVED') {
      const record = storeItemToRecord(storeItem);
      return (
        <div className="px-5 py-4 flex flex-col gap-4 ">
          <KindPanel         record={record} />
          <BeforeAfterPanel  record={record} />
          <PremiumDeltaPanel record={record} />
          <ActorPanel        record={record} />
          <EndorsementPanel  record={record} />
        </div>
      );
    }

    if (storeItem.status === 'REJECTED') {
      if (isOps && assessmentCase) {
        return (
          <div className="px-5 py-4 flex flex-col gap-4 ">
            <RegisterDeviationForm
              ac={assessmentCase}
              memberRef={memberRef}
              memberName={name}
              proposalId={proposalId}
              rejectionReason={storeItem.rejectionReason}
              onSubmitted={() => forceUpdate((n) => n + 1)}
            />
          </div>
        );
      }
      return (
        <div className="px-5 py-4 flex flex-col gap-4 ">
          <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-4 flex items-start gap-2.5">
            <AlertTriangle className="size-4 text-red-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-body font-semibold text-red-800">Registration rejected by UW Manager</p>
              {storeItem.rejectionReason && (
                <p className="text-body-sm text-destructive-emphasis mt-0.5">{storeItem.rejectionReason}</p>
              )}
              <p className="text-caption-sm text-red-600 mt-1">Ops will re-register with corrections.</p>
            </div>
          </div>
        </div>
      );
    }
  }

  // ── STATE: Server-side finalized record ───────────────────────────────────
  if (deviationRecord) {
    return (
      <div className="px-5 py-4 flex flex-col gap-4 ">
        <KindPanel         record={deviationRecord} />
        <BeforeAfterPanel  record={deviationRecord} />
        <PremiumDeltaPanel record={deviationRecord} />
        <ActorPanel        record={deviationRecord} />
        <EndorsementPanel  record={deviationRecord} />
      </div>
    );
  }

  // ── STATE: Exclusion exists, no record yet ────────────────────────────────
  if (hasExclusion && assessmentCase) {
    if (isOps) {
      return (
        <div className="px-5 py-4 flex flex-col gap-4 ">
          <RegisterDeviationForm
            ac={assessmentCase}
            memberRef={memberRef}
            memberName={name}
            proposalId={proposalId}
            onSubmitted={() => forceUpdate((n) => n + 1)}
          />
        </div>
      );
    }
    return (
      <div className="px-5 py-4 ">
        <AwaitingRegistrationBanner />
      </div>
    );
  }

  // ── STATE: No deviation applicable ───────────────────────────────────────
  return (
    <div className="p-5 flex flex-col gap-4 ">
      <NullState />
    </div>
  );
}
