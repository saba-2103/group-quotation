'use client';

import { useState } from 'react';
import {
  ArrowRightLeft, ArrowLeft, AlertTriangle, CheckCircle2, Building2, FileText,
  Clock, User,
} from 'lucide-react';
import { useRouter, useParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useRole } from '@/hooks/useRole';
import { useCessionStore, type CessionStoreItem } from '@/stores/cessionStore';

// ─── Types ────────────────────────────────────────────────────────────────────

export type CessionMode = 'TREATY' | 'FACULTATIVE' | 'RETAINED';

export interface CessionOutcome {
  mode: CessionMode;
  // FACULTATIVE
  reinsurerRef?: string;
  reinsurerName?: string;
  termsNote?: string;             // legacy — kept for backward compat
  // Structured terms (four fields)
  termsRate?: string;
  termsCapacity?: string;
  termsSpecialConditions?: string;
  termsEffective?: string;
  // RETAINED
  retentionNote?: string;
  // Failure
  placementFailed?: boolean;
  failureReason?: string;
  // Recorder
  recordedAt: string;
  recorder: string;
  recorderRole: string;
}

export interface MemberCessionCase {
  caseRef: string;
  openedAt: string;
  closedAt?: string;
  outcome?: CessionOutcome;
  /** Outcomes from prior rounds — used to pre-seed the 'reopened' demo state. */
  priorRounds?: CessionOutcome[];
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
  route?: string;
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

// ─── Mock reinsurer list (BR-PRP-45) ─────────────────────────────────────────

const MOCK_REINSURERS = [
  { ref: 'RI-MUNICH-IN-001',  name: 'Munich Re (India Branch)' },
  { ref: 'RI-SWISSRE-001',    name: 'Swiss Re India' },
  { ref: 'RI-GENRE-001',      name: 'Gen Re India' },
  { ref: 'RI-HANNOVER-001',   name: 'Hannover Re India' },
  { ref: 'RI-SCOR-001',       name: 'SCOR SE India' },
  { ref: 'RI-GICRE-001',      name: 'GIC Re' },
  { ref: 'RI-TATAAIRE-001',   name: 'Tata AIG Re' },
] as const;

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

function NoCaseState({ route }: { route?: string }) {
  const msg = route === 'RESOLVED' || route === 'RESOLVED_AT_BASE'
    ? 'This member resolved within the retention limit — no reinsurance cession was required.'
    : route === 'REJECTED'
    ? 'Member was declined by underwriting — cession is not applicable.'
    : route === 'REPAIR'
    ? 'Member is in data repair — cession cannot be initiated until the member is evaluated.'
    : 'Cession is only triggered when a member\'s excess cover breaches the reinsurance retention limit.';
  return (
    <div className="rounded-xl border border-border/40 px-4 py-14 flex flex-col items-center gap-2 text-muted-foreground">
      <ArrowRightLeft className="size-7 text-muted-foreground/25" />
      <p className="text-body font-medium mt-1">No cession case for this member</p>
      <p className="text-body-sm text-center max-w-sm text-muted-foreground/80">{msg}</p>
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
            <span className="text-body-lg font-semibold">{fmtINR(member.excessCover)}</span>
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
          'text-caption-sm font-medium px-1.5 py-0.5 rounded border',
          isOpen
            ? 'bg-info-subtle text-blue-800 border-info-border'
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
    badgeCls:  'bg-success-subtle text-green-800 border-success-border',
    note:      'Placed under an existing reinsurance treaty — no individual negotiation required.',
  },
  FACULTATIVE: {
    label:     'Facultative',
    borderCls: 'border-l-blue-400',
    badgeCls:  'bg-info-subtle text-blue-800 border-info-border',
    note:      'Placed through individual facultative negotiation with the reinsurer.',
  },
  RETAINED: {
    label:     'Retained',
    borderCls: 'border-l-violet-400',
    badgeCls:  'bg-accent-1-subtle text-violet-800 border-accent-1-border',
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
        <h4 className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Outcome
        </h4>
        <span className={cn(
          'text-caption-sm font-semibold px-1.5 py-0.5 rounded border',
          cfg.badgeCls,
        )}>
          {cfg.label}
        </span>
      </div>

      <div className="px-4 divide-y divide-border/20">
        {/* Mode context note */}
        <div className="py-2">
          <p className="text-body-sm text-muted-foreground">{cfg.note}</p>
        </div>

        {/* FACULTATIVE: reinsurer identity */}
        {outcome.mode === 'FACULTATIVE' && outcome.reinsurerName && (
          <div className="flex items-center justify-between py-1.5 gap-3">
            <span className="text-body-sm text-muted-foreground shrink-0 flex items-center gap-1.5">
              <Building2 className="size-3 shrink-0" />
              Reinsurer
            </span>
            <span className="text-body-sm font-semibold text-foreground text-right">
              {outcome.reinsurerName}
            </span>
          </div>
        )}

        {/* Structured terms — four fields */}
        {(outcome.termsRate || outcome.termsCapacity || outcome.termsSpecialConditions || outcome.termsEffective) && (
          <div className="py-2.5">
            <p className="text-caption-sm text-muted-foreground mb-2 flex items-center gap-1 uppercase tracking-wide font-medium">
              <FileText className="size-3 shrink-0" />
              Agreement Terms
            </p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2">
              {([
                ['Rate / Loading',     outcome.termsRate],
                ['Capacity Limit',     outcome.termsCapacity],
                ['Special Conditions', outcome.termsSpecialConditions],
                ['Effective Terms',    outcome.termsEffective],
              ] as [string, string | undefined][]).filter(([, v]) => v).map(([label, value]) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <span className="text-micro text-muted-foreground/80 uppercase tracking-wide">{label}</span>
                  <span className="text-body-sm text-foreground">{value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Legacy single termsNote fallback */}
        {!outcome.termsRate && !outcome.termsCapacity && !outcome.termsSpecialConditions && !outcome.termsEffective && outcome.mode === 'FACULTATIVE' && outcome.termsNote && (
          <div className="py-2.5">
            <p className="text-caption-sm text-muted-foreground mb-1 flex items-center gap-1">
              <FileText className="size-3 shrink-0" />
              Agreement Terms
            </p>
            <p className="text-body-sm text-foreground">{outcome.termsNote}</p>
          </div>
        )}

        {/* RETAINED: retention note */}
        {outcome.mode === 'RETAINED' && outcome.retentionNote && (
          <div className="py-2.5">
            <p className="text-body-sm text-foreground">{outcome.retentionNote}</p>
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

// ─── Placement-failed record (STATE 4) ───────────────────────────────────────

function PlacementFailedRecord({ outcome }: { outcome: CessionOutcome }) {
  const router = useRouter();
  const params = useParams<{ proposalId: string; memberId: string }>();
  const cfg = MODE_CFG[outcome.mode];

  return (
    <div className="rounded-xl overflow-hidden border border-destructive-border border-l-4 border-l-red-500">
      <div className="px-4 py-2.5 border-b border-destructive-border bg-destructive-subtle flex items-center gap-2">
        <AlertTriangle className="size-3.5 text-red-600 shrink-0" />
        <h4 className="text-caption-sm font-semibold text-red-800 uppercase tracking-wider flex-1">
          Placement Failed
        </h4>
        <span className={cn(
          'text-caption-sm font-semibold px-1.5 py-0.5 rounded border',
          cfg.badgeCls,
        )}>
          {cfg.label}
        </span>
      </div>

      <div className="px-4 bg-destructive-subtle/40 divide-y divide-red-100">
        {outcome.reinsurerName && (
          <div className="flex items-center justify-between py-1.5 gap-3">
            <span className="text-body-sm text-destructive-emphasis shrink-0 flex items-center gap-1.5">
              <Building2 className="size-3 shrink-0" />
              Reinsurer approached
            </span>
            <span className="text-body-sm font-semibold text-red-900">{outcome.reinsurerName}</span>
          </div>
        )}

        {outcome.failureReason && (
          <div className="py-2.5">
            <p className="text-caption-sm text-destructive-emphasis mb-1 uppercase tracking-wide font-medium">
              Failure reason
            </p>
            <p className="text-body-sm text-red-900">{outcome.failureReason}</p>
          </div>
        )}

        <div className="flex items-center justify-between py-1.5 gap-3">
          <span className="text-body-sm text-destructive-emphasis shrink-0">Recorded by</span>
          <span className="text-body-sm font-medium text-red-900">
            {outcome.recorder} · {outcome.recorderRole}
          </span>
        </div>
        <div className="flex items-center justify-between py-1.5 gap-3">
          <span className="text-body-sm text-destructive-emphasis shrink-0">Recorded at</span>
          <span className="text-body-sm text-red-900">{fmtDateTime(outcome.recordedAt)}</span>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-destructive-border bg-destructive-subtle flex items-center justify-between gap-3">
        <p className="text-caption text-destructive-emphasis">
          This case has been returned to underwriting — a new assessment decision is required
          before cover can be placed.
        </p>
        <button
          type="button"
          onClick={() =>
            router.replace(
              `/policy/proposals/${params.proposalId}/members/${params.memberId}?tab=assessment`,
              { scroll: false },
            )
          }
          className="shrink-0 inline-flex items-center gap-1 text-body-sm font-semibold text-red-800 whitespace-nowrap underline underline-offset-2"
        >
          <ArrowLeft className="size-3" />
          View Assessment
        </button>
      </div>
    </div>
  );
}

// ─── Awaiting actuary banner (STATE 2 — non-Actuary) ─────────────────────────

function AwaitingActuaryBanner() {
  return (
    <div className="rounded-xl border border-border/40 px-4 py-6 flex flex-col items-center gap-1.5 text-muted-foreground">
      <Clock className="size-5 text-muted-foreground/30" />
      <p className="text-body-sm font-medium">Awaiting actuary decision</p>
      <p className="text-caption text-muted-foreground/70 text-center max-w-xs">
        The cession case is open. The actuary is reviewing placement options.
        The outcome will appear here once recorded.
      </p>
    </div>
  );
}

// ─── Record cession form (STATE 2 — Actuary only) ─────────────────────────────

function RecordCessionForm({
  cessionCase,
  memberRef,
}: {
  cessionCase: MemberCessionCase;
  memberRef: string;
}) {
  const { userId, userName, role } = useRole();
  const record = useCessionStore((s) => s.record);

  const [mode, setMode] = useState<CessionMode>('FACULTATIVE');
  const [reinsurerRef, setReinsurerRef] = useState('');
  const [termsRate, setTermsRate] = useState('');
  const [termsCapacity, setTermsCapacity] = useState('');
  const [termsConditions, setTermsConditions] = useState('');
  const [termsEffective, setTermsEffective] = useState('');
  const [retentionNote, setRetentionNote] = useState('');
  const [placementFailed, setPlacementFailed] = useState(false);
  const [failureReason, setFailureReason] = useState('');

  const isExternal     = mode !== 'RETAINED';
  const showReinsurer  = mode === 'FACULTATIVE';
  const selectedRI     = MOCK_REINSURERS.find(r => r.ref === reinsurerRef);

  const canSubmit =
    !(showReinsurer && !reinsurerRef) &&
    !(placementFailed && !failureReason.trim());

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    const item: CessionStoreItem = {
      memberRef,
      caseRef:               cessionCase.caseRef,
      mode,
      reinsurerRef:          showReinsurer ? reinsurerRef : undefined,
      reinsurerName:         showReinsurer ? selectedRI?.name : undefined,
      termsRate:             isExternal ? (termsRate.trim() || undefined) : undefined,
      termsCapacity:         isExternal ? (termsCapacity.trim() || undefined) : undefined,
      termsSpecialConditions: isExternal ? (termsConditions.trim() || undefined) : undefined,
      termsEffective:        isExternal ? (termsEffective.trim() || undefined) : undefined,
      retentionNote:         mode === 'RETAINED' ? (retentionNote.trim() || undefined) : undefined,
      placementFailed,
      failureReason:         placementFailed ? failureReason.trim() : undefined,
      recordedAt:            new Date().toISOString(),
      recorderId:            userId ?? 'act-kiran',
      recorderName:          userName ?? 'Kiran Joshi',
      recorderRole:          role ?? 'Actuary',
    };
    record(item);
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-border/40 overflow-hidden">
      <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20">
        <h4 className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Record Cession Outcome
        </h4>
      </div>

      <div className="px-4 py-4 flex flex-col gap-4">

        {/* Mode */}
        <div className="flex flex-col gap-1.5">
          <label className="text-body-sm font-medium text-foreground">Cession mode</label>
          <div className="flex gap-2">
            {(['FACULTATIVE', 'TREATY', 'RETAINED'] as CessionMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  'flex-1 py-1.5 rounded-md text-body-sm font-medium border transition-colors',
                  mode === m
                    ? 'bg-foreground text-background border-foreground'
                    : 'border-border text-muted-foreground hover:border-foreground/50',
                )}
              >
                {MODE_CFG[m].label}
              </button>
            ))}
          </div>
        </div>

        {/* Reinsurer (FACULTATIVE) */}
        {showReinsurer && (
          <div className="flex flex-col gap-1.5">
            <label className="text-body-sm font-medium text-foreground">
              Reinsurer <span className="text-red-500">*</span>
            </label>
            <select
              value={reinsurerRef}
              onChange={(e) => setReinsurerRef(e.target.value)}
              required
              className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-body-sm text-foreground outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">— Select reinsurer —</option>
              {MOCK_REINSURERS.map((r) => (
                <option key={r.ref} value={r.ref}>{r.name}</option>
              ))}
            </select>
          </div>
        )}

        {/* Structured terms (FACULTATIVE or TREATY) */}
        {isExternal && (
          <div className="rounded-lg border border-border/60 bg-muted/10 overflow-hidden">
            <div className="px-3 py-2 border-b border-border/30 bg-muted/30">
              <p className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Agreement Terms
              </p>
            </div>
            <div className="px-3 py-3 grid grid-cols-2 gap-3">
              {([
                { key: 'rate',  label: 'Rate / Loading',     val: termsRate,       set: setTermsRate,       ph: 'e.g. 120% of EMR loading' },
                { key: 'cap',   label: 'Capacity Limit',     val: termsCapacity,   set: setTermsCapacity,   ph: 'e.g. ₹50,00,000 per life' },
                { key: 'cond',  label: 'Special Conditions', val: termsConditions, set: setTermsConditions, ph: 'e.g. Annual health screening required' },
                { key: 'eff',   label: 'Effective Terms',    val: termsEffective,  set: setTermsEffective,  ph: 'e.g. Co-terminus with policy year' },
              ]).map(({ key, label, val, set, ph }) => (
                <div key={key} className="flex flex-col gap-1">
                  <label className="text-caption-sm text-muted-foreground">{label}</label>
                  <input
                    type="text"
                    value={val}
                    onChange={(e) => set(e.target.value)}
                    placeholder={ph}
                    className="rounded-md border border-border bg-background px-2.5 py-1.5 text-body-sm text-foreground outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Retention note (RETAINED) */}
        {mode === 'RETAINED' && (
          <div className="flex flex-col gap-1.5">
            <label className="text-body-sm font-medium text-foreground">Retention note</label>
            <textarea
              value={retentionNote}
              onChange={(e) => setRetentionNote(e.target.value)}
              placeholder="Reason for retaining the risk — e.g. within internal capacity, treaty exception applied..."
              rows={3}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-body-sm text-foreground resize-none outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
        )}

        {/* Placement failed */}
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={placementFailed}
              onChange={(e) => setPlacementFailed(e.target.checked)}
              className="rounded border-border"
            />
            <span className="text-body-sm font-medium text-foreground">
              Placement failed / declined
            </span>
          </label>
          {placementFailed && (
            <div className="ml-5 flex flex-col gap-1.5">
              <label className="text-body-sm text-muted-foreground">
                Failure reason <span className="text-red-500">*</span>
              </label>
              <textarea
                value={failureReason}
                onChange={(e) => setFailureReason(e.target.value)}
                placeholder="State why placement was declined — e.g. Reinsurer declined at agreed capacity due to occupational risk profile"
                rows={3}
                required
                className="w-full rounded-md border border-destructive-border bg-destructive-subtle/30 px-3 py-2 text-body-sm text-foreground resize-none outline-none focus:ring-1 focus:ring-red-300"
              />
            </div>
          )}
        </div>

        {/* Recorder identity */}
        <div className="flex items-center gap-2 py-1.5 border-t border-border/20">
          <User className="size-3 text-muted-foreground shrink-0" />
          <span className="text-caption text-muted-foreground">
            Recording as{' '}
            <span className="font-medium text-foreground">{userName ?? 'Kiran Joshi'}</span>
            {' '}·{' '}{role ?? 'Actuary'}
          </span>
        </div>

        {/* Submit */}
        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={!canSubmit}
            className="px-4 py-1.5 rounded-md bg-foreground text-background text-body-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {placementFailed ? 'Record Placement Failure' : 'Record Cession Outcome'}
          </button>
        </div>

      </div>
    </form>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MemberCessionTab({ member }: { member: CessionMember }) {
  const { memberRef, cessionCase } = member;
  const { role, userName, userId } = useRole();
  const localItem = useCessionStore((s) => s.getItem(memberRef));

  if (!cessionCase) {
    return (
      <div className="p-5 flex flex-col gap-4 ">
        <NoCaseState route={member.route} />
      </div>
    );
  }

  const isActuary = role === 'ACTUARY' || role === 'ACTUARIAL';

  // Local store takes priority over server data
  const effectiveOutcome: CessionOutcome | undefined = localItem
    ? {
        mode:                   localItem.mode,
        reinsurerRef:           localItem.reinsurerRef,
        reinsurerName:          localItem.reinsurerName,
        termsRate:              localItem.termsRate,
        termsCapacity:          localItem.termsCapacity,
        termsSpecialConditions: localItem.termsSpecialConditions,
        termsEffective:         localItem.termsEffective,
        retentionNote:          localItem.retentionNote,
        placementFailed:        localItem.placementFailed,
        failureReason:          localItem.failureReason,
        recordedAt:             localItem.recordedAt,
        recorder:               localItem.recorderName,
        recorderRole:           localItem.recorderRole,
      }
    : cessionCase.outcome;

  const isFailed = effectiveOutcome?.placementFailed === true;
  const isClosed = !!effectiveOutcome && !isFailed;  // successful placement
  const isOpen   = !effectiveOutcome;

  // Prior-round failures (pre-seeded for demo — shown in history even when current round is open)
  const priorFailures = cessionCase.priorRounds?.filter(r => r.placementFailed) ?? [];

  // Reflect closed/open on the case status panel
  const displayedCase: MemberCessionCase = {
    ...cessionCase,
    closedAt: isClosed
      ? (localItem?.recordedAt ?? cessionCase.closedAt)
      : undefined,
  };

  return (
    <div className="p-5 flex flex-col gap-4 ">
      <ContextPanel member={member} />
      <CaseStatusPanel cc={displayedCase} />

      {/* STATE 2 — no outcome yet */}
      {isOpen && (
        isActuary
          ? <RecordCessionForm cessionCase={cessionCase} memberRef={memberRef} />
          : <AwaitingActuaryBanner />
      )}

      {/* STATE 4 — placement failed */}
      {isFailed && <PlacementFailedRecord outcome={effectiveOutcome!} />}

      {/* STATE 3 — closed successfully */}
      {isClosed && <OutcomePanel outcome={effectiveOutcome!} />}

      {/* Prior-round failure history (seeded demo state — reopened case) */}
      {priorFailures.length > 0 && (
        <div className="rounded-xl overflow-hidden border border-accent-3-border">
          <div className="px-4 py-2.5 bg-accent-3-subtle border-b border-accent-3-border flex items-center gap-2">
            <AlertTriangle className="size-3.5 text-orange-600 shrink-0" />
            <h4 className="text-caption-sm font-semibold text-orange-800 uppercase tracking-wider">
              Prior Placement Attempts — {priorFailures.length} failed
            </h4>
          </div>
          <div className="divide-y divide-orange-100 bg-accent-3-subtle/30">
            {priorFailures.map((r, i) => (
              <div key={i} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3 mb-1.5">
                  <span className="text-caption-sm font-semibold text-accent-3-emphasis uppercase tracking-wide">
                    Round {i + 1} — {r.reinsurerName ?? MODE_CFG[r.mode]?.label ?? r.mode}
                  </span>
                  <span className="text-caption-sm text-orange-600">{fmtDate(r.recordedAt)}</span>
                </div>
                {r.failureReason && (
                  <p className="text-body-sm text-orange-900">{r.failureReason}</p>
                )}
                <p className="text-caption-sm text-orange-600 mt-1">
                  Recorded by {r.recorder} · {r.recorderRole}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
