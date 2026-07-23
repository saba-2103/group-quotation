'use client';

import {
  Zap, Shield, AlertTriangle, CheckCircle2, Eye, Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

type ExcessStatus = 'REVIEW_EXCESS' | 'EXCESS_BOUND' | 'REJECTED_EXCESS';

export interface CoverMember {
  memberRef: string;
  planCode: string;
  planLabel: string;
  premium?: number;
  basePremium?: number;
  excessPremium?: number;
  coverSchemeType?: 'GTL_FAMILY' | 'GCL' | 'GTL_STD';
  requestedCover?: number;
  baseCover?: number;
  excessCover?: number;
  noEvidenceLimit?: number;
  limitGridRef?: string;
  excessStatus?: ExcessStatus;
  loadingPercent?: number;
  loadingBasis?: string;
  gclAboveNml?: boolean;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number) {
  return `₹${n.toLocaleString('en-IN')}`;
}

const NEL_LABEL: Record<string, string> = {
  GTL_FAMILY: 'Free Cover Limit (FCL)',
  GCL:        'No-evidence Minimum Limit (NML)',
  GTL_STD:    'No-evidence Limit',
};

// ─── Shared panel primitives ──────────────────────────────────────────────────

function PanelCard({
  title, badge, leftBorderCls, children,
}: {
  title: string;
  badge?: React.ReactNode;
  leftBorderCls?: string;   // e.g. 'border-l-green-500'
  children: React.ReactNode;
}) {
  return (
    <div className={cn(
      'rounded-xl overflow-hidden border border-border/40',
      leftBorderCls && `border-l-4 ${leftBorderCls}`,
    )}>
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
        'font-medium text-foreground text-right truncate max-w-[60%]',
        mono && 'font-mono text-caption',
      )}>
        {value ?? '—'}
      </span>
    </div>
  );
}

/** Prominent cover amount row — larger text, more vertical space */
function CoverAmountRow({ label, amount }: { label: string; amount?: number }) {
  return (
    <div className="flex items-center justify-between py-3 gap-3">
      <span className="text-body-sm text-muted-foreground">{label}</span>
      {amount != null
        ? <span className="text-heading font-semibold text-foreground tracking-tight">{fmtINR(amount)}</span>
        : <span className="text-body text-muted-foreground italic">Not yet determined</span>
      }
    </div>
  );
}

// ─── Requested cover reference banner ────────────────────────────────────────

function RequestedCoverBanner({ cover }: { cover?: number }) {
  if (cover == null) return null;
  return (
    <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-border/40 bg-muted/20">
      <Eye className="size-4 text-muted-foreground/40 shrink-0" />
      <span className="text-body-sm text-muted-foreground">Requested cover (census declaration)</span>
      <span className="ml-auto text-body-lg font-semibold text-foreground">{fmtINR(cover)}</span>
    </div>
  );
}

// ─── Excess status config ─────────────────────────────────────────────────────

const EXCESS_CFG: Record<ExcessStatus, {
  badge: string; borderCls: string; bgNote?: string;
}> = {
  REVIEW_EXCESS:   {
    badge:     'bg-info-subtle text-blue-800 border-info-border',
    borderCls: 'border-l-blue-400',
  },
  EXCESS_BOUND:    {
    badge:     'bg-accent-2-subtle text-teal-800 border-accent-2-border',
    borderCls: 'border-l-teal-500',
  },
  REJECTED_EXCESS: {
    badge:     'bg-destructive-subtle text-red-800 border-destructive-border',
    borderCls: 'border-l-red-500',
  },
};

const EXCESS_BADGE_LABELS: Record<ExcessStatus, string> = {
  REVIEW_EXCESS:   'Under Review',
  EXCESS_BOUND:    'Excess Bound',
  REJECTED_EXCESS: 'Excess Declined',
};

// ─── GTL_FAMILY: Base cover card ──────────────────────────────────────────────

function BaseCoverCard({ member }: { member: CoverMember }) {
  return (
    <PanelCard
      title="Base Cover"
      leftBorderCls="border-l-green-500"
      badge={
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-caption-sm font-bold bg-green-100 text-green-800 border border-success-border uppercase tracking-wide">
          <Zap className="size-2.5" />
          Auto-Bound
        </span>
      }
    >
      <CoverAmountRow label="Cover Amount" amount={member.baseCover} />
      <KVRow label="Base Premium" value={member.basePremium != null ? fmtINR(member.basePremium) : undefined} />
      {member.noEvidenceLimit != null && (
        <KVRow
          label={NEL_LABEL[member.coverSchemeType ?? 'GTL_FAMILY']}
          value={fmtINR(member.noEvidenceLimit)}
        />
      )}
      {member.limitGridRef && (
        <KVRow label="Grid Reference" value={member.limitGridRef} mono />
      )}
      <div className="py-2">
        <p className="text-caption-sm text-muted-foreground/60 italic">
          Base cover is always auto-bound — no review required, regardless of health classification.
        </p>
      </div>
    </PanelCard>
  );
}

// ─── GTL_FAMILY: Excess cover card ───────────────────────────────────────────

function ExcessCoverCard({ member }: { member: CoverMember }) {
  if ((member.excessCover ?? 0) === 0) return null;

  const status = member.excessStatus ?? 'REVIEW_EXCESS';
  const cfg    = EXCESS_CFG[status];

  const premiumCell = (() => {
    if (member.excessPremium != null) return fmtINR(member.excessPremium);
    if (status === 'REVIEW_EXCESS')   return <span className="italic text-muted-foreground text-caption">Awaiting review outcome</span>;
    if (status === 'REJECTED_EXCESS') return <span className="italic text-muted-foreground text-caption">— cover declined</span>;
    return undefined;
  })();

  return (
    <PanelCard
      title="Excess Cover"
      leftBorderCls={cfg.borderCls}
      badge={
        <span className={cn('text-caption-sm font-medium px-1.5 py-0.5 rounded border', cfg.badge)}>
          {EXCESS_BADGE_LABELS[status]}
        </span>
      }
    >
      <CoverAmountRow label="Cover Amount" amount={member.excessCover} />

      {/* Excess premium */}
      <div className="flex items-center justify-between py-1.5 text-body-sm gap-3">
        <span className="text-muted-foreground">Excess Premium</span>
        <span className="font-medium text-foreground text-right">{premiumCell ?? '—'}</span>
      </div>

      {/* Loading — attached to excess only, never implied on base */}
      {member.loadingPercent != null && (
        <div className="flex items-start justify-between py-1.5 text-body-sm gap-3">
          <span className="text-muted-foreground shrink-0">Loading Applied</span>
          <span className="text-right">
            <span className="font-semibold text-warning-emphasis">+{member.loadingPercent}%</span>
            {member.loadingBasis && (
              <span className="block text-caption-sm text-muted-foreground">{member.loadingBasis}</span>
            )}
          </span>
        </div>
      )}

      {/* FCL threshold reference */}
      {member.noEvidenceLimit != null && (
        <div className="flex items-center justify-between py-1.5 text-body-sm gap-3">
          <span className="text-muted-foreground shrink-0">Evaluated Against (FCL)</span>
          <span className="font-medium text-foreground text-right">
            {fmtINR(member.noEvidenceLimit)}
            {member.limitGridRef && (
              <span className="ml-1.5 font-mono text-caption-sm text-muted-foreground">
                · {member.limitGridRef}
              </span>
            )}
          </span>
        </div>
      )}

      {/* Rejected cover note */}
      {status === 'REJECTED_EXCESS' && (
        <div className="py-2 flex items-start gap-1.5 text-body-sm text-destructive-emphasis">
          <AlertTriangle className="size-3 shrink-0 mt-0.5" />
          <span>
            Excess cover declined.{' '}
            {member.baseCover != null
              ? `Member retains base cover (${fmtINR(member.baseCover)}) only.`
              : 'No excess cover will be in force.'
            }
          </span>
        </div>
      )}
    </PanelCard>
  );
}

// ─── GTL_FAMILY: Reconciliation bar ──────────────────────────────────────────

function ReconciliationBar({ member }: { member: CoverMember }) {
  const { baseCover, excessCover, requestedCover } = member;
  if (baseCover == null || requestedCover == null) return null;

  const allocated = baseCover + (excessCover ?? 0);
  const matches   = allocated === requestedCover;

  return (
    <div className={cn(
      'flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-body-sm',
      matches
        ? 'border-border/30 bg-muted/10 text-muted-foreground'
        : 'border-warning-border bg-warning-subtle text-amber-800',
    )}>
      {matches
        ? <CheckCircle2 className="size-3 text-muted-foreground/50 shrink-0" />
        : <AlertTriangle className="size-3 text-amber-600 shrink-0" />
      }
      <span>
        Base{' '}
        <span className="font-medium text-foreground">{fmtINR(baseCover)}</span>
        {excessCover != null && excessCover > 0 && (
          <> {' '}+{' '}Excess{' '}
            <span className="font-medium text-foreground">{fmtINR(excessCover)}</span>
          </>
        )}
        {' '}={' '}Requested{' '}
        <span className={cn('font-medium', matches ? 'text-foreground' : 'font-semibold')}>
          {fmtINR(requestedCover)}
        </span>
        {matches
          ? <span className="ml-1 text-muted-foreground/60">— split confirmed</span>
          : <span className="ml-1">— mismatch ({fmtINR(allocated)} allocated)</span>
        }
      </span>
    </div>
  );
}

// ─── GTL_FAMILY branch ────────────────────────────────────────────────────────

function GTLFamilyView({ member }: { member: CoverMember }) {
  const hasExcess = (member.excessCover ?? 0) > 0;
  return (
    <>
      <RequestedCoverBanner cover={member.requestedCover} />
      <BaseCoverCard member={member} />
      {hasExcess && <ExcessCoverCard member={member} />}
      {hasExcess && <ReconciliationBar member={member} />}
    </>
  );
}

// ─── Single / GCL / GTL_STD branch ───────────────────────────────────────────

function SingleCoverCard({ member }: { member: CoverMember }) {
  const aboveLimit = member.gclAboveNml ?? false;
  const schemeType = member.coverSchemeType ?? 'GTL_STD';

  return (
    <PanelCard
      title="Cover"
      leftBorderCls={aboveLimit ? 'border-l-blue-400' : 'border-l-green-500'}
      badge={
        aboveLimit ? (
          <span className="text-caption-sm font-medium px-1.5 py-0.5 rounded border bg-info-subtle text-blue-800 border-info-border">
            Routed to Assessment
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-caption-sm font-bold bg-green-100 text-green-800 border border-success-border uppercase tracking-wide">
            <Zap className="size-2.5" />
            Auto-Bound
          </span>
        )
      }
    >
      <CoverAmountRow label="Cover Amount" amount={member.requestedCover} />
      <KVRow
        label="Annual Premium"
        value={member.premium != null ? fmtINR(member.premium) : undefined}
      />
      {member.noEvidenceLimit != null && (
        <KVRow
          label={NEL_LABEL[schemeType]}
          value={fmtINR(member.noEvidenceLimit)}
        />
      )}

      {/* Status note */}
      <div className={cn(
        'py-2 flex items-start gap-1.5 text-body-sm',
        aboveLimit ? 'text-info-emphasis' : 'text-success-emphasis',
      )}>
        {aboveLimit ? (
          <>
            <Info className="size-3 shrink-0 mt-0.5" />
            <span>
              Above no-evidence limit — cover routed to assessment as a whole, not split into base and excess.
            </span>
          </>
        ) : (
          <>
            <CheckCircle2 className="size-3 shrink-0 mt-0.5" />
            <span>Within no-evidence limit — cover auto-bound, no review required.</span>
          </>
        )}
      </div>
    </PanelCard>
  );
}

function SingleCoverView({ member }: { member: CoverMember }) {
  return (
    <>
      <RequestedCoverBanner cover={member.requestedCover} />
      <SingleCoverCard member={member} />
    </>
  );
}

// ─── No cover data state ──────────────────────────────────────────────────────

function NoCoverData() {
  return (
    <div className="rounded-xl border border-border/40 px-4 py-12 flex flex-col items-center gap-2 text-muted-foreground">
      <Shield className="size-6 text-muted-foreground/30" />
      <p className="text-body font-medium">Cover data not yet available for this member.</p>
      <p className="text-body-sm">Cover is determined after the one-pass member evaluation completes.</p>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MemberCoverTab({ member }: { member: CoverMember }) {
  return (
    <div className="p-5 flex flex-col gap-4 ">
      {!member.coverSchemeType ? (
        <NoCoverData />
      ) : member.coverSchemeType === 'GTL_FAMILY' ? (
        <GTLFamilyView member={member} />
      ) : (
        <SingleCoverView member={member} />
      )}
    </div>
  );
}
