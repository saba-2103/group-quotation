'use client';

import { useState } from 'react';
import {
  AlertTriangle, CheckCircle2, Lock, ShieldAlert,
  Building2, Briefcase, Layers, Users, User, Package,
  X, Info, Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

type FundsReqStatus = 'BLOCKED' | 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'CANCELLED';
type LegStatus = 'EXPECTED' | 'PARTIAL' | 'REALIZED' | 'WAIVED';
type LegSource = 'EMPLOYER' | 'MPH' | 'FLOAT' | 'EMPLOYEE' | 'MEMBER_DIRECT' | 'OTHER';

interface FundingLeg {
  id: string;
  source: LegSource;
  label: string;
  expectedAmount: number;
  collectedAmount: number;
  status: LegStatus;
  transactionRef?: string;
}

interface ShortfallAck { name: string; role: string; at: string; }

interface ReconciliationEntry {
  id: string;
  amount: number;
  utr: string;
  receivedAt: string;
  isRealized: boolean;
  remarks?: string;
}

export interface FundsTabData {
  requirementStatus: FundsReqStatus;
  blockedOn?: string;
  billedAmount: number;
  currency: string;
  legs: FundingLeg[];
  shortfall?: {
    legId: string;
    legLabel: string;
    amount: number;
    ack?: ShortfallAck;
  };
  reconciliation: ReconciliationEntry[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(2)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function relTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m  = Math.floor(ms / 60_000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}d ago` : `${Math.floor(d / 30)}mo ago`;
}

function fmtDelta(expected: number, collected: number): { text: string; cls: string } {
  const delta = collected - expected;
  if (delta === 0) return { text: '—',                           cls: 'text-muted-foreground' };
  if (delta > 0)   return { text: `+${fmtINR(delta)}`,          cls: 'text-green-600' };
  return               { text: `−${fmtINR(Math.abs(delta))}`,   cls: 'text-red-600 font-semibold' };
}

// ─── Config maps ──────────────────────────────────────────────────────────────

const LEG_ICON: Record<LegSource, React.FC<{ className?: string }>> = {
  EMPLOYER:      Building2,
  MPH:           Briefcase,
  FLOAT:         Layers,
  EMPLOYEE:      Users,
  MEMBER_DIRECT: User,
  OTHER:         Package,
};

const LEG_STATUS_CFG: Record<LegStatus, { label: string; cls: string }> = {
  EXPECTED: { label: 'Expected', cls: 'bg-muted text-muted-foreground border-border/60'          },
  PARTIAL:  { label: 'Partial',  cls: 'bg-amber-50 text-amber-700 border-amber-200'              },
  REALIZED: { label: 'Realized', cls: 'bg-green-50 text-green-700 border-green-200'              },
  WAIVED:   { label: 'Waived',   cls: 'bg-violet-50 text-violet-700 border-violet-200'           },
};

const REQ_STATUS_CFG: Record<FundsReqStatus, { label: string; cls: string }> = {
  BLOCKED:     { label: 'Blocked',     cls: 'bg-red-50 text-red-700 border-red-200'              },
  OPEN:        { label: 'Open',        cls: 'bg-muted text-muted-foreground border-border'       },
  IN_PROGRESS: { label: 'In Progress', cls: 'bg-amber-50 text-amber-700 border-amber-200'       },
  CLOSED:      { label: 'Closed',      cls: 'bg-green-50 text-green-700 border-green-200'       },
  CANCELLED:   { label: 'Cancelled',   cls: 'bg-muted/50 text-muted-foreground/50 border-border/40' },
};

// ─── Shortfall banner ─────────────────────────────────────────────────────────

function ShortfallBanner({ shortfall }: {
  shortfall: NonNullable<FundsTabData['shortfall']>;
}) {
  if (shortfall.ack) {
    // Resolved / acknowledged state — NOT an ongoing alert
    return (
      <div className="flex items-start gap-3 px-4 py-3.5 rounded-xl border border-amber-200 bg-amber-50">
        <CheckCircle2 className="size-4 text-amber-600 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-amber-800">Shortfall Acknowledged</p>
          <p className="text-xs text-amber-700 mt-0.5">
            <span className="font-medium">{shortfall.legLabel}</span> was short by{' '}
            <span className="font-mono font-semibold">{fmtINR(shortfall.amount)}</span>.
            {' '}Issuance was authorised to proceed.
          </p>
          <p className="text-xs text-amber-600/80 mt-1.5">
            Acknowledged by{' '}
            <span className="font-medium">{shortfall.ack.name}</span>
            {' '}({shortfall.ack.role})
            {' '}·{' '}{relTime(shortfall.ack.at)}
          </p>
        </div>
      </div>
    );
  }

  // Active / unacknowledged shortfall — needs action
  return (
    <div className="flex items-start gap-3 px-4 py-3.5 rounded-xl border border-red-300 bg-red-50">
      <AlertTriangle className="size-4 text-red-600 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-red-800">Shortfall Detected</p>
        <p className="text-xs text-red-700 mt-0.5">
          <span className="font-medium">{shortfall.legLabel}</span> is short by{' '}
          <span className="font-mono font-semibold">{fmtINR(shortfall.amount)}</span>.
          {' '}This proposal cannot proceed to issuance until the gap is collected
          or a senior approver authorises a shortfall waiver.
        </p>
      </div>
    </div>
  );
}

// ─── Bill summary panel ───────────────────────────────────────────────────────

function BillSummaryPanel({ billedAmount, currency, status }: {
  billedAmount: number;
  currency: string;
  status: FundsReqStatus;
}) {
  const sc = REQ_STATUS_CFG[status];
  return (
    <div className="rounded-xl border border-border bg-card px-5 py-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium mb-1">
            Billed Amount
          </p>
          <p className="text-2xl font-bold tracking-tight text-foreground">
            {billedAmount > 0 ? fmtINR(billedAmount) : '—'}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {currency === 'INR' ? 'Indian Rupees (INR)' : currency}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
            Funds Check
          </p>
          <span className={cn(
            'inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium',
            sc.cls,
          )}>
            {sc.label}
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Funding legs table ───────────────────────────────────────────────────────

function FundingLegsTable({ legs }: { legs: FundingLeg[] }) {
  if (legs.length === 0) return null;

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <div className="px-5 py-3 border-b border-border bg-muted/30">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
          Funding Legs
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/10">
              <th className="px-5 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                Source
              </th>
              <th className="px-4 py-2.5 text-right text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                Expected
              </th>
              <th className="px-4 py-2.5 text-right text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                Collected
              </th>
              <th className="px-4 py-2.5 text-right text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                Over&nbsp;/&nbsp;Under
              </th>
              <th className="px-4 py-2.5 text-center text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                Status
              </th>
              <th className="px-5 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                Transaction Ref
              </th>
            </tr>
          </thead>
          <tbody>
            {legs.map((leg, i) => {
              const Icon = LEG_ICON[leg.source];
              const sc   = LEG_STATUS_CFG[leg.status];
              const isWaived = leg.status === 'WAIVED';
              const { text: deltaText, cls: deltaCls } = isWaived
                ? { text: '—', cls: 'text-muted-foreground' }
                : fmtDelta(leg.expectedAmount, leg.collectedAmount);

              return (
                <tr
                  key={leg.id}
                  className={cn(
                    'border-b border-border/50 last:border-b-0',
                    i % 2 === 1 && 'bg-muted/5',
                  )}
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <Icon className="size-3.5 text-muted-foreground shrink-0" />
                      <span className="font-medium text-foreground">{leg.label}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm text-foreground/80">
                    {isWaived
                      ? <span className="text-muted-foreground text-xs italic">waived</span>
                      : fmtINR(leg.expectedAmount)
                    }
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm text-foreground/80">
                    {isWaived
                      ? <span className="text-muted-foreground">—</span>
                      : fmtINR(leg.collectedAmount)
                    }
                  </td>
                  <td className={cn('px-4 py-3 text-right font-mono text-sm', deltaCls)}>
                    {deltaText}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={cn(
                      'inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium',
                      sc.cls,
                    )}>
                      {sc.label}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    {leg.transactionRef
                      ? <span className="font-mono text-xs text-muted-foreground">{leg.transactionRef}</span>
                      : <span className="text-muted-foreground/40">—</span>
                    }
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Reconciliation panel ─────────────────────────────────────────────────────

function ReconciliationPanel({ entries }: { entries: ReconciliationEntry[] }) {
  if (entries.length === 0) return null;

  const totalReceived = entries
    .filter(e => e.isRealized)
    .reduce((s, e) => s + e.amount, 0);

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
          Reconciliation
        </p>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Total received:</span>
          <span className="text-sm font-semibold font-mono text-foreground">{fmtINR(totalReceived)}</span>
        </div>
      </div>

      <div className="divide-y divide-border/50">
        {entries.map(entry => (
          <div key={entry.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            {/* Realized badge — system-set; never an interactive checkbox */}
            {entry.isRealized ? (
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide bg-green-50 text-green-700 border border-green-200 px-1.5 py-0.5 rounded shrink-0">
                <CheckCircle2 className="size-2.5" />
                System-matched
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded shrink-0">
                <Clock className="size-2.5" />
                Pending match
              </span>
            )}
            <span className="font-mono text-xs text-foreground/70 shrink-0">{entry.utr}</span>
            <span className="font-mono text-sm font-semibold text-foreground shrink-0">{fmtINR(entry.amount)}</span>
            <span className="text-xs text-muted-foreground shrink-0">{fmtDate(entry.receivedAt)}</span>
            {entry.remarks && (
              <span className="text-xs text-muted-foreground/60 truncate">{entry.remarks}</span>
            )}
          </div>
        ))}
      </div>

      <div className="px-5 py-2.5 bg-muted/10 border-t border-border/50">
        <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground/60">
          <Info className="size-3 shrink-0" />
          <span>
            <span className="font-semibold">System-matched</span> is set automatically on money-in confirmation.
            It is not a toggle and cannot be manually applied by operations.
          </span>
        </p>
      </div>
    </div>
  );
}

// ─── Sensitive action button ──────────────────────────────────────────────────

function SensitiveActionButton({
  label, onClick, disabled = false,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex items-center gap-2 px-4 py-2.5 rounded-lg',
        'border border-amber-300 bg-amber-50/70',
        'text-sm font-medium text-amber-900',
        'hover:bg-amber-100/80 transition-colors',
        'focus:outline-none focus:ring-1 focus:ring-amber-400',
        disabled && 'opacity-40 cursor-not-allowed pointer-events-none',
      )}
    >
      <ShieldAlert className="size-4 text-amber-600 shrink-0" />
      {label}
      <span className="ml-0.5 flex items-center gap-0.5 shrink-0 text-[9px] font-bold uppercase tracking-wide bg-amber-200 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded-sm">
        <Lock className="size-2.5" />
        2nd sign-off
      </span>
    </button>
  );
}

// ─── Confirmation gate drawer ─────────────────────────────────────────────────

type ConfirmAction = 'PRICING_BYPASS' | 'PROCEED_SHORTFALL';

const CONFIRM_COPY: Record<ConfirmAction, { title: string; desc: string }> = {
  PRICING_BYPASS: {
    title: 'Record Pricing Bypass',
    desc: 'Override the census-computed premium with a manually entered amount. Both a maker and a checker with pricing authority must sign off before this change is applied.',
  },
  PROCEED_SHORTFALL: {
    title: 'Proceed on Shortfall',
    desc: 'Acknowledge the funding shortfall and authorise issuance to proceed despite the gap. Both a maker and a senior approver must sign off. The acknowledgement is permanently logged in the proposal audit trail.',
  },
};

function ConfirmationGateDrawer({
  action, onClose,
}: {
  action: ConfirmAction;
  onClose: () => void;
}) {
  const copy = CONFIRM_COPY[action];
  return (
    <>
      <div className="fixed inset-0 bg-black/20 z-40" aria-hidden onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-[420px] max-w-[90vw] bg-background border-l border-border shadow-xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="size-4 text-amber-600 shrink-0" />
            <span className="text-sm font-semibold text-foreground truncate">{copy.title}</span>
            <span className="flex items-center gap-0.5 shrink-0 text-[9px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded-sm">
              <Lock className="size-2.5" />
              2nd sign-off
            </span>
          </div>
          <button
            onClick={onClose}
            className="ml-2 shrink-0 text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          <p className="text-sm text-muted-foreground leading-relaxed">{copy.desc}</p>

          <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-amber-200 bg-amber-50">
            <AlertTriangle className="size-3.5 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-700">
              This is a sensitive operation. It requires a secondary sign-off from a senior approver
              and will be permanently logged in the proposal audit trail.
            </p>
          </div>

          <div className="mt-6 px-4 py-8 rounded-xl border border-dashed border-border/60 bg-muted/10 flex flex-col items-center gap-2 text-center">
            <Lock className="size-5 text-muted-foreground/40" />
            <p className="text-sm font-medium text-muted-foreground">Confirmation gate</p>
            <p className="text-xs text-muted-foreground/60">
              Maker-checker submission flow — separate build.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Action row ───────────────────────────────────────────────────────────────

function ActionRow({ status, hasActiveShortfall, onPricingBypass, onProceedShortfall }: {
  status: FundsReqStatus;
  hasActiveShortfall: boolean;
  onPricingBypass: () => void;
  onProceedShortfall: () => void;
}) {
  const canBypass    = status === 'OPEN' || status === 'IN_PROGRESS';
  const canProceedSF = hasActiveShortfall;

  return (
    <div className="flex flex-wrap items-center gap-3 pt-1">
      <SensitiveActionButton
        label="Record Pricing Bypass"
        onClick={onPricingBypass}
        disabled={!canBypass}
      />
      <SensitiveActionButton
        label="Proceed on Shortfall"
        onClick={onProceedShortfall}
        disabled={!canProceedSF}
      />
    </div>
  );
}

// ─── Blocked / cancelled states ───────────────────────────────────────────────

function FundsBlockedState({ blockedOn }: { blockedOn?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <div className="flex items-center justify-center size-10 rounded-full bg-muted border border-border">
        <Lock className="size-5 text-muted-foreground" />
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">Funds check is not yet open</p>
        <p className="text-xs text-muted-foreground mt-1 max-w-xs mx-auto">
          {blockedOn ? (
            <>
              Funds check is waiting on{' '}
              <span className="font-semibold">{blockedOn}</span>{' '}
              to complete before billing can be raised.
            </>
          ) : (
            'The funds requirement has not opened yet.'
          )}
        </p>
      </div>
    </div>
  );
}

function FundsCancelledState() {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <div className="flex items-center justify-center size-10 rounded-full bg-muted/50 border border-border/50">
        <Info className="size-5 text-muted-foreground/50" />
      </div>
      <div>
        <p className="text-sm font-medium text-muted-foreground">Funds check cancelled</p>
        <p className="text-xs text-muted-foreground/70 mt-1 max-w-xs mx-auto">
          This proposal was withdrawn before the funding requirement opened.
          No billing record was raised.
        </p>
      </div>
    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

export function FundsTabSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse">
      <div className="h-16 rounded-xl bg-muted/50" />
      <div className="h-28 rounded-xl bg-muted/50" />
      <div className="h-44 rounded-xl bg-muted/50" />
      <div className="h-32 rounded-xl bg-muted/50" />
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function FundsTab({ fundsData }: { fundsData?: FundsTabData }) {
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  if (!fundsData || fundsData.requirementStatus === 'BLOCKED') {
    return <FundsBlockedState blockedOn={fundsData?.blockedOn} />;
  }

  if (fundsData.requirementStatus === 'CANCELLED') {
    return <FundsCancelledState />;
  }

  const hasActiveShortfall = !!fundsData.shortfall && !fundsData.shortfall.ack;

  return (
    <>
      <div className="flex flex-col gap-5">
        {fundsData.shortfall && (
          <ShortfallBanner shortfall={fundsData.shortfall} />
        )}

        <BillSummaryPanel
          billedAmount={fundsData.billedAmount}
          currency={fundsData.currency}
          status={fundsData.requirementStatus}
        />

        <FundingLegsTable legs={fundsData.legs} />

        <ReconciliationPanel entries={fundsData.reconciliation} />

        <ActionRow
          status={fundsData.requirementStatus}
          hasActiveShortfall={hasActiveShortfall}
          onPricingBypass={() => setConfirmAction('PRICING_BYPASS')}
          onProceedShortfall={() => setConfirmAction('PROCEED_SHORTFALL')}
        />
      </div>

      {confirmAction && (
        <ConfirmationGateDrawer
          action={confirmAction}
          onClose={() => setConfirmAction(null)}
        />
      )}
    </>
  );
}
