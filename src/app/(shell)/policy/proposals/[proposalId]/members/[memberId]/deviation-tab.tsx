'use client';

import {
  GitFork, ArrowRight, TrendingUp, TrendingDown, Minus, User, AlertTriangle,
  CheckCircle2, Clock, FileText, ShieldCheck,
} from 'lucide-react';
import { useRouter, useParams } from 'next/navigation';
import { cn } from '@/lib/utils';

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
  deviationRecord?: MemberDeviationRecord;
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

// ─── Kind config ──────────────────────────────────────────────────────────────

const KIND_CFG: Record<DeviationKind, { label: string; badgeCls: string }> = {
  BENEFIT_EXCLUSION:       { label: 'Benefit Exclusion',           badgeCls: 'bg-red-50 text-red-800 border-red-200'        },
  RIDER_REMOVED:           { label: 'Rider Removed',               badgeCls: 'bg-amber-50 text-amber-800 border-amber-200'  },
  SUM_CAPPED:              { label: 'Sum Capped',                  badgeCls: 'bg-amber-50 text-amber-800 border-amber-200'  },
  CLAIM_CAUSE_SUPPRESSION: { label: 'Claim Cause Suppression',     badgeCls: 'bg-orange-50 text-orange-800 border-orange-200'},
  WAITING_PERIOD:          { label: 'Waiting Period Applied',      badgeCls: 'bg-blue-50 text-blue-800 border-blue-200'     },
  DEDUCTIBLE:              { label: 'Deductible Applied',          badgeCls: 'bg-violet-50 text-violet-800 border-violet-200'},
  COPAY:                   { label: 'Co-payment Applied',          badgeCls: 'bg-violet-50 text-violet-800 border-violet-200'},
};

// ─── No-deviation null state ──────────────────────────────────────────────────

function NullState() {
  return (
    <div className="rounded-xl border border-border/40 px-4 py-14 flex flex-col items-center gap-2 text-muted-foreground">
      <GitFork className="size-7 text-muted-foreground/25" />
      <p className="text-sm font-medium mt-1">No coverage deviation on this member</p>
      <p className="text-xs text-center max-w-sm text-muted-foreground/80">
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
          'text-[10px] font-semibold px-2 py-0.5 rounded border',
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
        <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
          Coverage Change
        </h4>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] gap-0 divide-x divide-border/20">
        {/* Before */}
        <div className="px-4 py-4">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">
            Before (original)
          </p>
          <p className="text-xs font-medium text-foreground leading-relaxed">
            {record.originalValue}
          </p>
        </div>

        {/* Arrow */}
        <div className="flex items-center justify-center px-3">
          <ArrowRight className="size-4 text-muted-foreground/40 shrink-0" />
        </div>

        {/* After */}
        <div className="px-4 py-4">
          <p className="text-[10px] text-amber-700 uppercase tracking-wider mb-2 font-semibold">
            After (applied)
          </p>
          <p className="text-xs font-semibold text-foreground leading-relaxed">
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
      isIncrease  ? 'border-amber-200 bg-amber-50'  :
      isReduction ? 'border-green-200 bg-green-50'  :
                    'border-border/40 bg-muted/10',
    )}>
      <div className={cn(
        'px-4 py-2.5 border-b flex items-center gap-2',
        isIncrease  ? 'border-amber-200' :
        isReduction ? 'border-green-200' :
                      'border-border/20',
      )}>
        {isIncrease  && <TrendingUp   className="size-3.5 text-amber-600 shrink-0" />}
        {isReduction && <TrendingDown className="size-3.5 text-green-600 shrink-0" />}
        {isNeutral   && <Minus        className="size-3.5 text-muted-foreground/50 shrink-0" />}
        <h4 className={cn(
          'text-[10px] font-semibold uppercase tracking-wider',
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
            'text-xl font-bold',
            isIncrease  ? 'text-amber-700' :
            isReduction ? 'text-green-700' :
                          'text-muted-foreground',
          )}>
            {isIncrease  && `+${fmtINR(premiumDelta)}`}
            {isReduction && `−${fmtINR(premiumDelta)}`}
            {isNeutral   && 'No change'}
          </span>
          {!isNeutral && (
            <span className="text-xs text-muted-foreground">per annum</span>
          )}
        </div>
        {premiumDeltaNote && (
          <p className="text-[11px] text-muted-foreground mt-1">{premiumDeltaNote}</p>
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
          <span className="text-[10px] text-muted-foreground uppercase tracking-wider">
            Originator
          </span>
          <span className="text-xs font-medium text-foreground">{record.originator.name}</span>
          <span className="text-[11px] text-muted-foreground">{record.originator.role}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-[10px] text-muted-foreground">{fmtDateTime(record.originatedAt)}</span>
          {/* Link back to assessment */}
          <button
            type="button"
            onClick={() =>
              router.replace(
                `/policy/proposals/${params.proposalId}/members/${params.memberId}?tab=assessment`,
                { scroll: false },
              )
            }
            className="inline-flex items-center gap-1 text-[10px] text-muted-foreground/70 hover:text-foreground underline underline-offset-2"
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
            isSamePerson && 'bg-red-50 -mx-4 px-4',
          )}>
            <div className="flex flex-col gap-0.5">
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider">
                Secondary Approver
              </span>
              <span className={cn(
                'text-xs font-medium',
                isSamePerson ? 'text-red-700' : 'text-foreground',
              )}>
                {record.secondaryApprover.name}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {record.secondaryApprover.role}
              </span>
            </div>
            {record.secondaryApprovedAt && (
              <span className="text-[10px] text-muted-foreground shrink-0">
                {fmtDateTime(record.secondaryApprovedAt)}
              </span>
            )}
          </div>

          {/* Integrity flag */}
          {isSamePerson && (
            <div className="py-2 flex items-start gap-1.5 text-xs text-red-700">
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
        <div className="py-2 flex items-center gap-1.5 text-xs text-amber-700">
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
    borderCls: 'border-amber-200',
    headerCls: 'border-amber-200 bg-amber-50',
    chipCls:   'bg-amber-50 text-amber-800 border-amber-200',
    label:     'Staged',
  },
  APPLIED: {
    Icon: CheckCircle2,
    borderCls: 'border-green-200',
    headerCls: 'border-green-200 bg-green-50',
    chipCls:   'bg-green-50 text-green-800 border-green-200',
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
          <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
            Staged Endorsement
          </h4>
        </div>
        <span className={cn(
          'text-[10px] font-semibold px-1.5 py-0.5 rounded border',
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
            <span className="text-xs text-muted-foreground italic">
              Reference not yet assigned
            </span>
          </div>
        )}
        <div className="py-2.5">
          <p className="text-xs text-muted-foreground">{stageNote}</p>
        </div>
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MemberDeviationTab({ member }: { member: DeviationMember }) {
  const { deviationRecord } = member;

  if (!deviationRecord) {
    return (
      <div className="px-5 py-4 max-w-[820px] mx-auto">
        <NullState />
      </div>
    );
  }

  return (
    <div className="px-5 py-4 flex flex-col gap-4 max-w-[820px] mx-auto">
      <KindPanel         record={deviationRecord} />
      <BeforeAfterPanel  record={deviationRecord} />
      <PremiumDeltaPanel record={deviationRecord} />
      <ActorPanel        record={deviationRecord} />
      <EndorsementPanel  record={deviationRecord} />
    </div>
  );
}
