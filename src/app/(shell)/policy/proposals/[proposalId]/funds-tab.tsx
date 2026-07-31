'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  AlertTriangle, CheckCircle2, Lock, ShieldAlert,
  Building2, Briefcase, Layers, Users, User, Package,
  X, Info, Clock, XCircle, Banknote, ArrowDownLeft,
  ChevronDown, ChevronUp, Download, FileText,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useRole } from '@/hooks/useRole';
import { useShortfallStore } from '@/stores/shortfallStore';
import { useDataFixStore } from '@/stores/dataFixStore';
import { useCensusPricingInputStore } from '@/stores/censusPricingInputStore';
import { useProposalGwpStore } from '@/stores/proposalGwpStore';
import { useProposalRaisedInvoiceStore } from '@/stores/proposalRaisedInvoiceStore';
import { Button } from '@/components/ui/button';
import type { CensusTabData } from './census-tab';

// ─── Types ────────────────────────────────────────────────────────────────────

type FundsReqStatus = 'BLOCKED' | 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'CANCELLED';
// CLOSED_EXCEPTION: display-only type — not in API; used when shortfall is approved
type FundsDisplayStatus = FundsReqStatus | 'CLOSED_EXCEPTION';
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
  /** Gate date for value-date check — money must be received on or before this date to count as realized */
  valueDateCutoff?: string;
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
  laneBreakdown?: { lane: 'STP' | 'NSTP'; label: string; lives: number; premium: number }[];
  floatBalance?: number;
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
  PARTIAL:  { label: 'Partial',  cls: 'bg-warning-subtle text-warning-emphasis border-warning-border'              },
  REALIZED: { label: 'Realized', cls: 'bg-success-subtle text-success-emphasis border-success-border'              },
  WAIVED:   { label: 'Waived',   cls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border'           },
};

const REQ_STATUS_CFG: Record<FundsDisplayStatus, { label: string; cls: string }> = {
  BLOCKED:          { label: 'Blocked',               cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'              },
  OPEN:             { label: 'Open',                  cls: 'bg-muted text-muted-foreground border-border'       },
  IN_PROGRESS:      { label: 'In Progress',           cls: 'bg-warning-subtle text-warning-emphasis border-warning-border'       },
  CLOSED:           { label: 'Closed',                cls: 'bg-success-subtle text-success-emphasis border-success-border'       },
  CANCELLED:        { label: 'Cancelled',             cls: 'bg-muted/50 text-muted-foreground/50 border-border/40' },
  CLOSED_EXCEPTION: { label: 'Closed — Exception',   cls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border'    },
};

// ─── Shortfall banner ─────────────────────────────────────────────────────────

function ShortfallBanner({ shortfall, proposalId, receivedAmount, billedAmount }: {
  shortfall: NonNullable<FundsTabData['shortfall']>;
  proposalId?: string;
  receivedAmount?: number;
  billedAmount?: number;
}) {
  // ── RESOLVED: seed-level ack (historical record) ─────────────────────────
  if (shortfall.ack) {
    return (
      <div className="flex items-start gap-3 px-4 py-3.5 rounded-xl border border-warning-border bg-warning-subtle">
        <CheckCircle2 className="size-4 text-amber-600 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-body font-semibold text-amber-800">Shortfall Acknowledged</p>
          <p className="text-body-sm text-warning-emphasis mt-0.5">
            <span className="font-medium">{shortfall.legLabel}</span> was short by{' '}
            <span className="font-mono font-semibold">{fmtINR(shortfall.amount)}</span>.
            {' '}Issuance was authorised to proceed.
          </p>
          <p className="text-body-sm text-amber-600/80 mt-1.5">
            Acknowledged by{' '}
            <span className="font-medium">{shortfall.ack.name}</span>
            {' '}({shortfall.ack.role})
            {' '}·{' '}{relTime(shortfall.ack.at)}
          </p>
        </div>
      </div>
    );
  }

  // ── PENDING: active shortfall — CTA always visible, no collapse ───────────
  return (
    <div className="flex flex-col gap-3">
      {/* Stats card */}
      <div className="rounded-xl bg-background border border-warning-border overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 bg-warning-subtle border-b border-warning-border">
          <AlertTriangle className="size-3.5 text-amber-600 shrink-0" />
          <p className="text-body-sm font-semibold text-amber-800 flex-1">Shortfall Detected</p>
          <span className="text-caption-sm font-medium text-warning-emphasis">{shortfall.legLabel}</span>
        </div>
        <div className="grid grid-cols-3 divide-x divide-border/40">
          <div className="px-4 py-4">
            <p className="text-caption-sm text-muted-foreground mb-0.5">Total Premium</p>
            <p className="text-heading-sm font-bold text-foreground tabular-nums">{billedAmount != null ? fmtINR(billedAmount) : '—'}</p>
          </div>
          <div className="px-4 py-4">
            <p className="text-caption-sm text-muted-foreground mb-0.5">Received</p>
            <p className="text-heading-sm font-bold text-foreground tabular-nums">{receivedAmount != null ? fmtINR(receivedAmount) : '—'}</p>
          </div>
          <div className="px-4 py-4">
            <p className="text-caption-sm text-muted-foreground mb-0.5">Shortfall</p>
            <p className="text-heading-sm font-bold text-warning-emphasis tabular-nums">{fmtINR(shortfall.amount)}</p>
          </div>
        </div>
      </div>

      {/* Proceed on Shortfall — always rendered, not hidden behind a chevron */}
      {proposalId != null && receivedAmount != null && (
        <ProceedOnShortfallSection
          proposalId={proposalId}
          shortfallAmount={shortfall.amount}
          receivedAmount={receivedAmount}
        />
      )}
    </div>
  );
}

// ─── Bill summary panel ───────────────────────────────────────────────────────

function BillSummaryPanel({ billedAmount, currency, status, exceptionClose }: {
  billedAmount: number;
  currency: string;
  status: FundsDisplayStatus;
  exceptionClose?: boolean;
}) {
  const sc = REQ_STATUS_CFG[status];
  return (
    <div className="rounded-xl border border-border bg-card px-5 py-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-caption uppercase tracking-wider text-muted-foreground font-medium mb-1">
            Billed Amount
          </p>
          <p className="text-heading-lg font-bold tracking-tight text-foreground">
            {billedAmount > 0 ? fmtINR(billedAmount) : '—'}
          </p>
          <p className="text-body-sm text-muted-foreground mt-0.5">
            {currency === 'INR' ? 'Indian Rupees (INR)' : currency}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <p className="text-caption-sm uppercase tracking-wider text-muted-foreground font-medium">
            Funds Check
          </p>
          <span className={cn(
            'inline-flex items-center px-2 py-0.5 rounded-md border text-caption font-medium',
            sc.cls,
          )}>
            {sc.label}
          </span>
          {exceptionClose && (
            <span className="text-micro text-violet-600 font-medium">
              Closed via exception — not a clean close
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Funding legs table ───────────────────────────────────────────────────────

function FundingLegsTable({ legs }: { legs: FundingLeg[] }) {
  if (legs.length === 0) return null;

  return (
    <div className="rounded-2xl border border-border/40 bg-background overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
      <div className="overflow-x-auto">
        <table className="min-w-full text-body">
          <thead>
            <tr className="border-b border-border/40 bg-muted/50">
              <th className="px-4 py-2 text-left text-caption font-medium uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                Source
              </th>
              <th className="px-4 py-2 text-right text-caption font-medium uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                Expected
              </th>
              <th className="px-4 py-2 text-right text-caption font-medium uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                Collected
              </th>
              <th className="px-4 py-2 text-right text-caption font-medium uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                Over&nbsp;/&nbsp;Under
              </th>
              <th className="px-4 py-2 text-center text-caption font-medium uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                Status
              </th>
              <th className="px-4 py-2 text-left text-caption font-medium uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                Transaction Ref
              </th>
            </tr>
          </thead>
          <tbody>
            {legs.map((leg) => {
              const Icon = LEG_ICON[leg.source];
              const sc   = LEG_STATUS_CFG[leg.status];
              const isWaived = leg.status === 'WAIVED';
              const { text: deltaText, cls: deltaCls } = isWaived
                ? { text: '—', cls: 'text-muted-foreground' }
                : fmtDelta(leg.expectedAmount, leg.collectedAmount);

              return (
                <tr
                  key={leg.id}
                  className="border-b border-border/40 last:border-b-0 hover:bg-muted/40 transition-colors"
                >
                  <td className="px-4 py-3 min-h-[60px]">
                    <div className="flex items-center gap-2">
                      <Icon className="size-3.5 text-muted-foreground shrink-0" />
                      <span className="text-body-sm font-medium text-foreground">{leg.label}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-body text-foreground/80">
                    {isWaived
                      ? <span className="text-muted-foreground text-body-sm italic">waived</span>
                      : fmtINR(leg.expectedAmount)
                    }
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-body text-foreground/80">
                    {isWaived
                      ? <span className="text-muted-foreground">—</span>
                      : fmtINR(leg.collectedAmount)
                    }
                  </td>
                  <td className={cn('px-4 py-3 text-right font-mono text-body', deltaCls)}>
                    {deltaText}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={cn(
                      'inline-flex items-center px-2 py-0.5 rounded-md border text-caption font-medium',
                      sc.cls,
                    )}>
                      {sc.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {leg.transactionRef
                      ? <span className="font-mono text-body-sm text-muted-foreground">{leg.transactionRef}</span>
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
        <p className="text-caption uppercase tracking-wider text-muted-foreground font-medium">
          Reconciliation
        </p>
        <div className="flex items-center gap-1.5">
          <span className="text-body-sm text-muted-foreground">Total received:</span>
          <span className="text-body font-semibold font-mono text-foreground">{fmtINR(totalReceived)}</span>
        </div>
      </div>

      <div className="divide-y divide-border/50">
        {entries.map(entry => (
          <div key={entry.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            {/* Realized badge — system-set; never an interactive checkbox */}
            {entry.isRealized ? (
              <span className="flex items-center gap-1 text-caption-sm font-bold uppercase tracking-wide bg-success-subtle text-success-emphasis border border-success-border px-1.5 py-0.5 rounded shrink-0">
                <CheckCircle2 className="size-2.5" />
                System-matched
              </span>
            ) : (
              <span className="flex items-center gap-1 text-caption-sm font-bold uppercase tracking-wide bg-warning-subtle text-warning-emphasis border border-warning-border px-1.5 py-0.5 rounded shrink-0">
                <Clock className="size-2.5" />
                Pending match
              </span>
            )}
            <span className="font-mono text-body-sm text-foreground/70 shrink-0">{entry.utr}</span>
            <span className="font-mono text-body font-semibold text-foreground shrink-0">{fmtINR(entry.amount)}</span>
            <span className="text-body-sm text-muted-foreground shrink-0">{fmtDate(entry.receivedAt)}</span>
            {entry.remarks && (
              <span className="text-body-sm text-muted-foreground/60 truncate">{entry.remarks}</span>
            )}
          </div>
        ))}
      </div>

      <div className="px-5 py-2.5 bg-muted/10 border-t border-border/50">
        <p className="flex items-center gap-1.5 text-caption-sm text-muted-foreground/60">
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
        'border border-amber-300 bg-warning-subtle/70',
        'text-body font-medium text-amber-900',
        'hover:bg-amber-100/80 transition-colors',
        'focus:outline-none focus:ring-1 focus:ring-amber-400',
        disabled && 'opacity-40 cursor-not-allowed pointer-events-none',
      )}
    >
      <ShieldAlert className="size-4 text-amber-600 shrink-0" />
      {label}
      <span className="ml-0.5 flex items-center gap-0.5 shrink-0 text-micro font-bold uppercase tracking-wide bg-amber-200 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded-sm">
        <Lock className="size-2.5" />
        2nd sign-off
      </span>
    </button>
  );
}

// ─── Proceed on Shortfall — inline section ───────────────────────────────────

function ShortfallCheckerControls({
  requestId,
  userId,
  userName,
  userRole,
}: {
  requestId: string;
  userId: string;
  userName: string;
  userRole: string;
}) {
  const approve = useShortfallStore((s) => s.approve);
  const reject  = useShortfallStore((s) => s.reject);
  const [showReject, setShowReject] = useState(false);
  const [reason,     setReason]     = useState('');

  if (!showReject) {
    return (
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => approve(requestId, { checkerId: userId, checkerName: userName, checkerRole: userRole })}
          className="flex-1 py-1.5 rounded-md bg-violet-600 text-white text-body-sm font-semibold hover:bg-violet-700 flex items-center justify-center gap-1.5"
        >
          <CheckCircle2 className="size-3" /> Approve — Close Funds Check
        </button>
        <button
          type="button"
          onClick={() => setShowReject(true)}
          className="flex-1 py-1.5 rounded-md border border-red-300 text-red-800 bg-destructive-subtle text-body-sm font-semibold hover:bg-red-100 flex items-center justify-center gap-1.5"
        >
          <XCircle className="size-3" /> Reject
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Rejection reason (required)…"
        rows={2}
        className="w-full rounded-md border border-destructive-border bg-background px-2.5 py-1.5 text-body-sm resize-none outline-none focus:ring-1 focus:ring-red-300"
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!reason.trim()}
          onClick={() => {
            reject(requestId, { checkerId: userId, checkerName: userName, checkerRole: userRole }, reason.trim());
            setShowReject(false);
          }}
          className="flex-1 py-1.5 rounded-md bg-red-600 text-white text-body-sm font-semibold disabled:opacity-40 hover:bg-red-700"
        >
          Confirm Rejection
        </button>
        <button
          type="button"
          onClick={() => { setShowReject(false); setReason(''); }}
          className="px-3 py-1.5 text-body-sm text-muted-foreground border border-border rounded-md"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function ProceedOnShortfallSection({
  proposalId,
  shortfallAmount,
  receivedAmount,
  onClose,
}: {
  proposalId: string;
  shortfallAmount: number;
  receivedAmount: number;
  onClose?: () => void;
}) {
  const { role, userId, userName } = useRole();

  const shortfallRequests = useShortfallStore((s) => s.requests);
  const submitShortfall   = useShortfallStore((s) => s.submit);

  const sfRequest = useMemo(() => {
    const all = Object.values(shortfallRequests).filter(r => r.proposalId === proposalId);
    return all.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))[0];
  }, [shortfallRequests, proposalId]);

  const [reason, setReason] = useState('');

  const isChecker    = role === 'SENIOR_OPS';
  const isMaker      = sfRequest?.makerId === userId;
  const isZeroFunds  = receivedAmount === 0;
  const canSubmit    = !sfRequest || sfRequest.status === 'REJECTED';

  function handleSubmit() {
    if (!reason.trim() || isZeroFunds) return;
    submitShortfall({
      proposalId,
      shortfallAmount,
      receivedAmount,
      reason: reason.trim(),
      makerId:   userId,
      makerName: userName,
      makerRole: role,
    });
    setReason('');
  }

  // ── APPROVED ────────────────────────────────────────────────────────────────
  if (sfRequest?.status === 'APPROVED') {
    return (
      <div className="rounded-xl border border-accent-1-border bg-accent-1-subtle/40 overflow-hidden">
        <div className="px-4 py-3 border-b border-accent-1-border bg-accent-1-subtle flex items-center gap-2">
          <ShieldAlert className="size-3.5 text-violet-600 shrink-0" />
          <p className="text-body-sm font-semibold text-violet-800 flex-1">
            Proceed on Shortfall — Approved
          </p>
          <span className="inline-flex items-center gap-0.5 text-micro font-bold uppercase tracking-wide bg-violet-200 text-violet-800 border border-violet-300 px-1.5 py-0.5 rounded-sm">
            <Lock className="size-2.5" /> Exception close
          </span>
        </div>
        <div className="px-4 py-3 text-body-sm space-y-1.5">
          <p className="text-foreground">
            Shortfall of <span className="font-semibold font-mono">{fmtINR(shortfallAmount)}</span> authorised.
            Funds check closed via exception.
          </p>
          <p className="text-muted-foreground">
            Approved by <span className="font-medium">{sfRequest.checkerName}</span>
            {' '}({sfRequest.checkerRole})
            {' '}· {relTime(sfRequest.decidedAt!)}
          </p>
          <p className="text-caption-sm text-muted-foreground/60 italic">
            Note: This closure is recorded as an exception — it is not identical to a fully-realised clean close.
            Reason: &ldquo;{sfRequest.reason}&rdquo;
          </p>
        </div>
      </div>
    );
  }

  // ── PENDING ─────────────────────────────────────────────────────────────────
  if (sfRequest?.status === 'PENDING') {
    return (
      <div className="rounded-xl border border-warning-border bg-warning-subtle/30 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-warning-border flex items-center gap-2">
          <Clock className="size-3.5 text-amber-600 shrink-0" />
          <p className="text-body-sm font-semibold text-amber-800 flex-1">
            Proceed on Shortfall — Awaiting Sign-off
          </p>
          <span className="inline-flex items-center gap-0.5 text-micro font-bold uppercase tracking-wide bg-amber-200 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded-sm">
            <Lock className="size-2.5" /> 2nd sign-off
          </span>
        </div>
        <div className="px-4 py-3 space-y-3">
          <div className="text-body-sm space-y-1.5">
            <p className="text-foreground">
              Shortfall: <span className="font-mono font-semibold">{fmtINR(sfRequest.shortfallAmount)}</span>
              {' '}· Received: <span className="font-mono font-semibold">{fmtINR(sfRequest.receivedAmount)}</span>
            </p>
            <p className="text-muted-foreground">Reason: &ldquo;{sfRequest.reason}&rdquo;</p>
            <p className="flex items-center gap-1 text-caption-sm text-muted-foreground">
              <User className="size-2.5 shrink-0" />
              Requested by {sfRequest.makerName} · {relTime(sfRequest.requestedAt)}
            </p>
          </div>

          {isChecker && !isMaker && (
            <div className="pt-2 border-t border-warning-border">
              <ShortfallCheckerControls
                requestId={sfRequest.id}
                userId={userId}
                userName={userName}
                userRole={role}
              />
            </div>
          )}
          {(!isChecker || isMaker) && (
            <p className="text-caption text-warning-emphasis italic">
              {isMaker
                ? 'You submitted this — a different Senior Ops / Manager must decide.'
                : 'Awaiting Senior Ops / Manager sign-off.'}
            </p>
          )}
        </div>
      </div>
    );
  }

  // ── REJECTED ─────────────────────────────────────────────────────────────────
  if (sfRequest?.status === 'REJECTED') {
    return (
      <div className="space-y-2">
        <div className="rounded-xl border border-destructive-border bg-destructive-subtle/40 px-4 py-3 text-body-sm space-y-1">
          <p className="font-semibold text-red-800">Proceed on Shortfall — Rejected</p>
          <p className="text-destructive-emphasis">&ldquo;{sfRequest.rejectionReason}&rdquo;</p>
          <p className="text-caption-sm text-red-600/70">
            By {sfRequest.checkerName} · {relTime(sfRequest.decidedAt!)}
          </p>
        </div>
        {canSubmit && <ShortfallForm {...{ isZeroFunds, reason, setReason, handleSubmit, onClose }} />}
      </div>
    );
  }

  // ── NO REQUEST yet ───────────────────────────────────────────────────────────
  return <ShortfallForm {...{ isZeroFunds, reason, setReason, handleSubmit, onClose }} />;
}

// ─── Shortfall form ───────────────────────────────────────────────────────────

function ShortfallForm({
  isZeroFunds, reason, setReason, handleSubmit, onClose,
}: {
  isZeroFunds: boolean;
  reason: string;
  setReason: (v: string) => void;
  handleSubmit: () => void;
  onClose?: () => void;
}) {
  if (isZeroFunds) {
    return (
      <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-red-300 bg-destructive-subtle">
        <AlertTriangle className="size-3.5 text-red-600 shrink-0 mt-0.5" />
        <div>
          <p className="text-body-sm font-semibold text-red-800">
            Cannot proceed — no funds have been received yet
          </p>
          <p className="text-caption-sm text-destructive-emphasis mt-0.5">
            BR-PRP-51: At least some funds must be received before a proceed-on-shortfall can be authorised.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <label className="text-body-sm text-muted-foreground block mb-1.5">Reason</label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Explain why proceeding despite the shortfall is acceptable…"
          rows={3}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-body resize-none outline-none focus:ring-1 focus:ring-ring"
        />
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          disabled={!reason.trim()}
          onClick={handleSubmit}
          className="px-4 py-2 rounded-lg bg-foreground text-background text-body-sm font-medium disabled:opacity-40 hover:opacity-90"
        >
          Submit for Approval
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-border text-body-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Close
          </button>
        )}
      </div>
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
        <p className="text-body font-medium text-foreground">Funds check is not yet open</p>
        <p className="text-body-sm text-muted-foreground mt-1 max-w-xs mx-auto">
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
        <p className="text-body font-medium text-muted-foreground">Funds check cancelled</p>
        <p className="text-body-sm text-muted-foreground/70 mt-1 max-w-xs mx-auto">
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

// ─── Premium + Lane breakdown panel ──────────────────────────────────────────

function PremiumLanePanel({ billedAmount, currency, status, exceptionClose, laneBreakdown, receivedAmount, hasGap }: {
  billedAmount: number;
  currency: string;
  status: FundsDisplayStatus;
  exceptionClose?: boolean;
  laneBreakdown?: { lane: 'STP' | 'NSTP'; label: string; lives: number; premium: number }[];
  receivedAmount?: number;
  /** When true the census still has unpriced lives — title shows Provisional GWP and badge stays In Progress */
  hasGap?: boolean;
}) {
  const router     = useRouter();
  const { proposalId } = useParams<{ proposalId: string }>();
  const setGwpSnapshot = useProposalGwpStore((s) => s.setSnapshot);
  // Derive live status: if no gap, mark as Completed; otherwise fall back to API status
  const liveStatus: FundsDisplayStatus = (!hasGap && billedAmount > 0) ? 'CLOSED' : status;
  const sc         = REQ_STATUS_CFG[liveStatus];
  const title      = hasGap ? 'Provisional GWP' : 'Final GWP';
  const basePremium = billedAmount;
  const gst         = Math.round(basePremium * 0.18);
  const totalGWP    = basePremium + gst;
  const totalLives  = laneBreakdown?.reduce((s, l) => s + l.lives, 0) ?? 0;

  useEffect(() => {
    if (!proposalId) return;
    setGwpSnapshot(proposalId, {
      kind: billedAmount > 0 ? (hasGap ? 'provisional' : 'final') : 'gwp',
      amountInclGst: billedAmount > 0 ? totalGWP : null,
      updatedAt: new Date().toISOString(),
    });
  }, [proposalId, billedAmount, hasGap, totalGWP, setGwpSnapshot]);

  return (
    <div className="rounded-xl border border-border/40 px-4 py-3 flex flex-col gap-3 bg-card">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-body font-semibold text-foreground">{title}</h3>
        <div className="flex items-center gap-2">
          {exceptionClose && (
            <span className="text-caption-sm text-violet-600 font-medium">Exception close</span>
          )}
          <span className={cn('text-caption-sm font-medium px-1.5 py-0.5 rounded border', sc.cls)}>
            {sc.label}
          </span>
        </div>
      </div>

      {/* Hero */}
      <div className="flex flex-col gap-1 mb-1">
        {billedAmount > 0 ? (
          <>
            <span className="text-display font-bold tabular-nums text-foreground leading-none">
              {fmtINR(totalGWP)}
            </span>
            <p className="text-caption-sm text-muted-foreground leading-snug mt-0.5">
              {totalLives > 0 ? `${totalLives.toLocaleString('en-IN')} lives` : (currency === 'INR' ? 'Indian Rupees' : currency)}
              {' · GST @ 18% incl.'}
            </p>
          </>
        ) : (
          <>
            <span className="text-display font-bold tabular-nums text-muted-foreground/30 leading-none">—</span>
            <p className="text-caption-sm text-muted-foreground/50 leading-snug mt-0.5">Not yet billed · GST @ 18% incl.</p>
          </>
        )}
      </div>

      {/* Lane line items */}
      <div className="border-t border-border/30 pt-2.5 flex flex-col gap-1.5">
        {laneBreakdown && laneBreakdown.length > 0 ? laneBreakdown.map((lane, i) => {
          const pct = billedAmount > 0 ? Math.round((lane.premium / billedAmount) * 100) : 0;
          return (
            <div key={lane.lane + i} className="flex items-start justify-between gap-2">
              <span className="text-caption text-muted-foreground flex items-start gap-1.5">
                {lane.lane === 'STP'
                  ? <CheckCircle2 className="size-3 text-green-600 shrink-0 mt-0.5" />
                  : <Clock className="size-3 text-amber-500 shrink-0 mt-0.5" />
                }
                <span>{lane.label}<br />{lane.lives.toLocaleString('en-IN')} lives</span>
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-caption-sm text-muted-foreground tabular-nums">{pct}%</span>
                <span className="text-caption tabular-nums font-medium text-foreground">{fmtINR(lane.premium)}</span>
              </div>
            </div>
          );
        }) : (
          <>
            {(['STP', 'NSTP'] as const).map(l => (
              <div key={l} className="flex items-start justify-between gap-2">
                <span className="text-caption text-muted-foreground/40 flex items-start gap-1.5">
                  {l === 'STP'
                    ? <CheckCircle2 className="size-3 text-muted-foreground/30 shrink-0 mt-0.5" />
                    : <Clock className="size-3 text-muted-foreground/30 shrink-0 mt-0.5" />
                  }
                  <span>{l} lane<br />— lives</span>
                </span>
                <span className="text-caption tabular-nums font-medium text-muted-foreground/30">—</span>
              </div>
            ))}
          </>
        )}
      </div>

      {/* Base + GST breakdown */}
      <div className="border-t border-dashed border-border/40 mt-1 pt-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-caption font-semibold text-foreground">Base premium</span>
          <span className="text-caption tabular-nums font-semibold text-foreground">{billedAmount > 0 ? fmtINR(basePremium) : '—'}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-caption text-muted-foreground">GST @ 18%</span>
          <span className="text-caption tabular-nums text-muted-foreground">{billedAmount > 0 ? fmtINR(gst) : '—'}</span>
        </div>
      </div>

      {/* Final total */}
      <div className="border-t border-border/30 mt-1 pt-2.5 flex items-center justify-between gap-2">
        <span className="text-body-sm font-semibold text-foreground">Final GWP (invoice amount)</span>
        <span className="text-body font-bold tabular-nums text-foreground">{billedAmount > 0 ? fmtINR(totalGWP) : '—'}</span>
      </div>

      {/* Actions */}
      <div className="border-t border-border/30 mt-2 pt-3 flex flex-col gap-2">
        <Button variant="outline" className="w-full h-9 text-body-sm gap-1.5 text-muted-foreground" disabled={billedAmount === 0}>
          <Download className="size-3.5" /> GWP Breakdown (.xlsx)
        </Button>
        <Button className="w-full h-9 text-body-sm gap-1.5" disabled={billedAmount === 0}
          onClick={() => {
            const params = new URLSearchParams({ tab: 'invoice', invAmountMode: 'calculated' });
            router.push(`/policy/proposals/${proposalId}?${params.toString()}`);
          }}>
          <FileText className="size-3.5" /> Raise Premium Invoice
        </Button>
      </div>
    </div>
  );
}

// ─── Float account card ───────────────────────────────────────────────────────

function FloatAccountCard({
  floatBalance, billedAmount, receivedAmount, currency, clientName, partyRef, requirementStatus, reconciliation, floatOverride,
}: {
  floatBalance: number;
  billedAmount: number;
  receivedAmount: number;
  currency: string;
  clientName?: string;
  partyRef?: string;
  requirementStatus: FundsReqStatus;
  reconciliation?: ReconciliationEntry[];
  floatOverride?: number;
}) {
  const router = useRouter();
  const { proposalId } = useParams<{ proposalId: string }>();
  const raisedTotal = useProposalRaisedInvoiceStore((s) => s.totals[proposalId ?? ''] ?? 0);
  const gst = Math.round(billedAmount * 0.18);
  const totalGwp = billedAmount + gst;
  const baseFloat = floatOverride !== undefined ? floatOverride : floatBalance;
  const effectiveFloat  = baseFloat + raisedTotal;
  const applied        = Math.min(effectiveFloat, Math.max(0, totalGwp - receivedAmount));
  const stillToCollect = Math.max(0, totalGwp - receivedAmount - effectiveFloat);
  const isRealized     = requirementStatus === 'CLOSED';
  const [showStatement, setShowStatement] = useState(false);

  return (
    <div className="rounded-2xl border border-border/40 flex flex-col" style={{ contain: 'paint' }}>
      {/* Header — same silver gradient + dot grid as VAN card, distinct from plain muted backgrounds */}
      <div
        className="px-5 pt-4 pb-3 border-b border-border/40 flex items-start justify-between gap-4 relative overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 40%, #f1f3f5 70%, #dee2e6 100%)' }}
      >
        <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.04) 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
        <div className="relative flex flex-col gap-0.5 min-w-0">
          <p className="text-caption-sm font-semibold uppercase tracking-widest text-zinc-500">Float Account</p>
          {clientName && (
            <p className="text-body font-semibold text-zinc-800 truncate">{clientName}</p>
          )}
          {partyRef && (
            <p className="font-mono text-caption-sm text-zinc-500">{partyRef}</p>
          )}
        </div>
        <div className="relative flex flex-col items-end shrink-0 gap-2">
          <div className="text-right">
            <p className="text-caption-sm font-medium text-zinc-500 uppercase tracking-wider mb-0.5">Balance</p>
            <p className="text-heading-lg font-bold tracking-tight text-zinc-800 tabular-nums">{fmtINR(effectiveFloat)}</p>
          </div>
        </div>
      </div>

      {/* Metrics + action */}
      <div className="bg-background px-5 py-4 flex items-center gap-0 divide-x divide-border/40">
        <div className="flex flex-col gap-0.5 pr-5">
          <p className="text-caption-sm text-muted-foreground uppercase tracking-wider">Applied</p>
          <p className="text-body font-semibold text-foreground tabular-nums">
            {applied > 0 ? fmtINR(applied) : '—'}
          </p>
          <p className="text-caption-sm text-muted-foreground">To this policy</p>
        </div>
        <div className="flex flex-col gap-0.5 px-5">
          <p className="text-caption-sm text-muted-foreground uppercase tracking-wider">Still to Collect</p>
          <p className={cn('text-body font-semibold tabular-nums', stillToCollect > 0 ? 'text-warning-emphasis' : 'text-success-emphasis')}>
            {stillToCollect > 0 ? fmtINR(stillToCollect) : '—'}
          </p>
          <p className="text-caption-sm text-muted-foreground">
            {stillToCollect > 0 ? 'After float applied' : 'Fully covered'}
          </p>
        </div>
        <div className="flex flex-col gap-2 pl-5 ml-auto">
          <button
            type="button"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background text-body-sm font-medium text-foreground hover:bg-muted/40 transition-colors whitespace-nowrap"
            onClick={() => {
              if (!proposalId) return;
              const params = new URLSearchParams({ tab: 'invoice', invAmountMode: 'custom' });
              if (stillToCollect > 0) params.set('invCustomAmt', String(Math.round(stillToCollect)));
              router.push(`/policy/proposals/${proposalId}?${params.toString()}`);
            }}
          >
            <FileText className="size-3.5" />
            Raise Invoice
          </button>
          {stillToCollect > 0 && (
            <button
              type="button"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-warning-subtle text-body-sm font-medium text-amber-800 hover:bg-amber-100 transition-colors whitespace-nowrap"
            >
              <ShieldAlert className="size-3.5 text-amber-600" />
              Proceed with shortfall of {fmtINR(stillToCollect)}
            </button>
          )}
        </div>
      </div>

      {/* Account Statement collapsible row */}
      <button
        type="button"
        onClick={() => setShowStatement(v => !v)}
        className="w-full flex items-center justify-between px-5 py-3 border-t border-border/40 bg-background hover:bg-muted/20 transition-colors text-body-sm font-medium text-foreground"
      >
        <span>Account Statement</span>
        {showStatement ? <ChevronUp className="size-3.5 text-muted-foreground" /> : <ChevronDown className="size-3.5 text-muted-foreground" />}
      </button>

      {showStatement && reconciliation && reconciliation.length > 0 && (
        <div className="border-t border-border/40 divide-y divide-border/20">
          {reconciliation.map(entry => (
            <div key={entry.id} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/20 transition-colors">
              <div className="size-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-success-subtle border border-success-border">
                <ArrowDownLeft className="size-3.5 text-green-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-mono text-body-sm font-medium text-foreground">{entry.utr}</p>
                {entry.remarks && <p className="text-caption-sm text-muted-foreground mt-0.5 truncate">{entry.remarks}</p>}
              </div>
              <div className="text-right shrink-0">
                <p className="text-body font-semibold tabular-nums text-foreground">{fmtINR(entry.amount)}</p>
                <p className="text-caption-sm text-muted-foreground">{fmtDate(entry.receivedAt)}</p>
              </div>
              <span className={cn(
                'self-start inline-flex items-center gap-1 text-caption-sm font-medium px-1.5 py-0.5 rounded border shrink-0 mt-0.5',
                entry.isRealized
                  ? 'bg-success-subtle text-success-emphasis border-success-border'
                  : 'bg-warning-subtle text-warning-emphasis border-warning-border',
              )}>
                {entry.isRealized ? <CheckCircle2 className="size-2.5" /> : <Clock className="size-2.5" />}
                {entry.isRealized ? 'Matched' : 'Pending'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Funding legs card ────────────────────────────────────────────────────────

function FundingLegsCard({ legs }: { legs: FundingLeg[] }) {
  if (legs.length === 0) return null;

  const nonWaived      = legs.filter(l => l.status !== 'WAIVED');
  const totalExpected  = nonWaived.reduce((s, l) => s + l.expectedAmount, 0);
  const totalCollected = nonWaived.reduce((s, l) => s + l.collectedAmount, 0);
  const balanceDue     = Math.max(0, totalExpected - totalCollected);

  return (
    <div className="flex flex-col gap-2">
      {/* Section header */}
      <div className="flex items-center justify-between px-0.5">
        <h3 className="text-body font-semibold text-foreground">Funding Legs</h3>
        <span className="text-caption-sm text-muted-foreground">
          Balance due:{' '}
          <span className={cn('font-semibold tabular-nums', balanceDue > 0 ? 'text-warning-emphasis' : 'text-success-emphasis')}>
            {balanceDue > 0 ? fmtINR(balanceDue) : '✓ Nil'}
          </span>
        </span>
      </div>

      {/* One card per leg */}
      {legs.map(leg => {
        const Icon        = LEG_ICON[leg.source];
        const sc          = LEG_STATUS_CFG[leg.status];
        const isWaived    = leg.status === 'WAIVED';
        const isRealized  = leg.status === 'REALIZED';
        const pct         = !isWaived && leg.expectedAmount > 0
          ? Math.min(100, Math.round((leg.collectedAmount / leg.expectedAmount) * 100))
          : 0;
        // Blue by default; green when fully realized
        const barColor    = isRealized ? '#22c55e' : '#4f86f7';
        const cutoffLabel = leg.valueDateCutoff ? fmtDate(leg.valueDateCutoff) : null;
        const { text: deltaText, cls: deltaCls } = isWaived
          ? { text: '—', cls: 'text-muted-foreground' }
          : fmtDelta(leg.expectedAmount, leg.collectedAmount);

        return (
          <div key={leg.id} className="rounded-xl border border-border/40 bg-background px-4 py-3.5 flex flex-col gap-2">
            {/* Label row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="size-6 rounded-full bg-muted/60 flex items-center justify-center shrink-0">
                  <Icon className="size-3 text-muted-foreground" />
                </div>
                <span className="text-body font-medium text-foreground truncate">{leg.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!isWaived && (
                  <span className="text-body font-semibold tabular-nums text-foreground">
                    {fmtINR(leg.collectedAmount)}
                  </span>
                )}
                <span className={cn(
                  'inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium',
                  sc.cls,
                )}>
                  {sc.label}
                </span>
              </div>
            </div>

            {/* Meta */}
            {(leg.transactionRef || cutoffLabel) && (
              <div className="pl-8 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                {leg.transactionRef && (
                  <span className="font-mono text-caption-sm text-muted-foreground">{leg.transactionRef}</span>
                )}
                {cutoffLabel && (
                  <span className="text-caption-sm text-muted-foreground">
                    Value-date cutoff: <span className="font-medium">{cutoffLabel}</span>
                    {leg.status === 'REALIZED' && <span className="ml-1 text-green-600 font-medium">✓ within cutoff</span>}
                    {leg.status === 'PARTIAL'  && <span className="ml-1 text-amber-600 font-medium">⚠ partial</span>}
                  </span>
                )}
              </div>
            )}

            {/* Progress bar */}
            {isWaived ? (
              <div className="pl-8">
                <span className="text-caption-sm text-muted-foreground/60 italic">Waived — no collection required</span>
              </div>
            ) : (
              <div className="pl-8 flex flex-col gap-1">
                <div className="h-2 rounded-full bg-muted/60 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: barColor }}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-caption-sm text-muted-foreground">{pct}%</span>
                  <span className={cn('text-caption-sm font-medium tabular-nums', deltaCls)}>{deltaText}</span>
                  <span className="text-caption-sm text-muted-foreground tabular-nums">of {fmtINR(leg.expectedAmount)}</span>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Transaction register card ────────────────────────────────────────────────

function TransactionRegisterCard({ reconciliation }: { reconciliation: ReconciliationEntry[] }) {
  if (reconciliation.length === 0) return null;

  const totalReceived = reconciliation
    .filter(e => e.isRealized)
    .reduce((s, e) => s + e.amount, 0);

  return (
    <div className="flex flex-col gap-2">
      {/* Section header — same pattern as Funding Legs */}
      <div className="flex items-center justify-between px-0.5">
        <h3 className="text-body font-semibold text-foreground">Float Transaction History</h3>
        <span className="text-caption-sm text-muted-foreground">
          Received: <span className="font-semibold tabular-nums text-foreground">{fmtINR(totalReceived)}</span>
        </span>
      </div>

      <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className="divide-y divide-border/20">
        {reconciliation.map(entry => (
          <div key={entry.id} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/20 transition-colors">
            <div className="size-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-success-subtle border border-success-border">
              <ArrowDownLeft className="size-3.5 text-green-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-mono text-body-sm font-medium text-foreground">{entry.utr}</p>
              {entry.remarks && (
                <p className="text-caption-sm text-muted-foreground mt-0.5 truncate">{entry.remarks}</p>
              )}
            </div>
            <div className="text-right shrink-0">
              <p className="text-body font-semibold tabular-nums text-foreground">{fmtINR(entry.amount)}</p>
              <p className="text-caption-sm text-muted-foreground">{fmtDate(entry.receivedAt)}</p>
            </div>
            <span className={cn(
              'self-start inline-flex items-center gap-1 text-caption-sm font-medium px-1.5 py-0.5 rounded border shrink-0 mt-0.5',
              entry.isRealized
                ? 'bg-success-subtle text-success-emphasis border-success-border'
                : 'bg-warning-subtle text-warning-emphasis border-warning-border',
            )}>
              {entry.isRealized
                ? <CheckCircle2 className="size-2.5" />
                : <Clock className="size-2.5" />
              }
              {entry.isRealized ? 'Matched' : 'Pending'}
            </span>
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function FundsTab({ fundsData, proposalId, clientName, partyRef, floatOverride, censusTabData }: {
  fundsData?: FundsTabData;
  proposalId?: string;
  clientName?: string;
  partyRef?: string;
  /** When provided, overrides the float balance (e.g. after member allocation on Policy tab) */
  floatOverride?: number;
  /** Live census member data — used to compute up-to-date lane breakdown */
  censusTabData?: CensusTabData;
}) {
  const shortfallRequests = useShortfallStore((s) => s.requests);
  const memberOverrides   = useDataFixStore((s) => s.memberOverrides);
  const repairInput       = useCensusPricingInputStore((s) => s.inputs[proposalId ?? '']?.repairInput ?? '');
  const reviewInput       = useCensusPricingInputStore((s) => s.inputs[proposalId ?? '']?.reviewInput ?? '');
  const shortfallApproved = useMemo(
    () => Object.values(shortfallRequests).some(
      r => r.proposalId === (proposalId ?? '') && r.status === 'APPROVED',
    ),
    [shortfallRequests, proposalId],
  );

  const repairAmt = useMemo(() => parseFloat(repairInput.replace(/,/g, '')) || 0, [repairInput]);
  const reviewAmt = useMemo(() => parseFloat(reviewInput.replace(/,/g, '')) || 0, [reviewInput]);

  // ── Live lane breakdown derived from census members + repair/review overrides ──
  const liveLaneBreakdown = useMemo(() => {
    const members = censusTabData?.members;
    if (!members?.length) return undefined;
    // Apply store overrides on top of seeded member routes/premiums
    const effective = members.map((m) => {
      const ov = memberOverrides[m.memberRef];
      if (!ov) return m;
      return { ...m, route: ov.route, classification: ov.classification ?? m.classification, premium: ov.premium ?? m.premium };
    });
    // Only include resolved members with a known premium
    const stpMembers  = effective.filter(m => (m.route === 'RESOLVED')           && m.premium != null);
    const nstpMembers = effective.filter(m => (m.route === 'RESOLVED_AT_BASE')   && m.premium != null);
    const repairMembers = effective.filter(m => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED');
    const reviewMembers = effective.filter(m => m.route === 'IN_ASSESSMENT');
    const stpPremium  = stpMembers .reduce((s, m) => s + (m.premium ?? 0), 0);
    const nstpPremium = nstpMembers.reduce((s, m) => s + (m.premium ?? 0), 0);
    // Mirror Census: only include input amounts while those lanes still have members
    const effectiveRepairAmt = repairMembers.length > 0 ? repairAmt : 0;
    const effectiveReviewAmt = reviewMembers.length > 0 ? reviewAmt : 0;
    if (stpMembers.length === 0 && nstpMembers.length === 0 && effectiveRepairAmt === 0 && effectiveReviewAmt === 0) return undefined;
    const rows: { lane: 'STP' | 'NSTP'; label: string; lives: number; premium: number }[] = [];
    if (stpMembers.length  > 0) rows.push({ lane: 'STP',  label: 'Auto-priced (clean)',  lives: stpMembers.length,  premium: stpPremium  });
    if (nstpMembers.length > 0) rows.push({ lane: 'NSTP', label: 'Resolved at base',     lives: nstpMembers.length, premium: nstpPremium });
    if (effectiveRepairAmt > 0) rows.push({ lane: 'NSTP', label: 'Repair',               lives: repairMembers.length, premium: effectiveRepairAmt });
    if (effectiveReviewAmt > 0) rows.push({ lane: 'NSTP', label: 'Review',               lives: reviewMembers.length, premium: effectiveReviewAmt });
    return rows;
  }, [censusTabData?.members, memberOverrides, repairAmt, reviewAmt]);

  const liveBasePremium = useMemo(() => {
    if (!liveLaneBreakdown) return undefined;
    return liveLaneBreakdown.reduce((s, r) => s + r.premium, 0);
  }, [liveLaneBreakdown]);

  if (!fundsData || fundsData.requirementStatus === 'BLOCKED') {
    return (
      <div className="px-4 py-4">
        <FundsBlockedState blockedOn={fundsData?.blockedOn} />
      </div>
    );
  }

  if (fundsData.requirementStatus === 'CANCELLED') {
    return (
      <div className="px-4 py-4">
        <FundsCancelledState />
      </div>
    );
  }

  const receivedAmount     = fundsData.reconciliation
    .filter(e => e.isRealized)
    .reduce((s, e) => s + e.amount, 0);
  const floatBalance       = fundsData.floatBalance ?? 0;
  const effectiveFundsFloat = floatOverride !== undefined ? floatOverride : floatBalance;
  const effectiveStatus: FundsDisplayStatus = shortfallApproved ? 'CLOSED_EXCEPTION' : fundsData.requirementStatus;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
        <h3 className="text-body font-semibold text-foreground">Payments</h3>
      </div>

      {/* Two-column body — each column scrolls independently */}
      <div className="flex flex-1 min-h-0 gap-0 px-4">

        {/* Left: scrollable column */}
        <div className="flex-1 min-w-0 overflow-y-auto pr-4 py-4 border-r border-border/40 flex flex-col gap-6">

          {/* 1. Float Account Card */}
          <FloatAccountCard
            floatBalance={floatBalance}
            floatOverride={effectiveFundsFloat}
            billedAmount={fundsData.billedAmount}
            receivedAmount={receivedAmount}
            currency={fundsData.currency}
            clientName={clientName}
            partyRef={partyRef}
            requirementStatus={fundsData.requirementStatus}
            reconciliation={fundsData.reconciliation}
          />

          {/* 2. Funding Legs card */}
          {fundsData.legs.length > 0 && (
            <FundingLegsCard legs={fundsData.legs} />
          )}

          {/* 3. Shortfall (conditional) — below funding legs */}
          {fundsData.shortfall && (
            <ShortfallBanner
              shortfall={fundsData.shortfall}
              proposalId={proposalId}
              receivedAmount={receivedAmount}
              billedAmount={fundsData.billedAmount}
            />
          )}

          {/* 4. Transaction Register — now inside FloatAccountCard as collapsible Account Statement */}
        </div>

        {/* Right: scrollable column */}
        <div className="w-[30%] shrink-0 overflow-y-auto pl-4 py-4">
          <PremiumLanePanel
            billedAmount={liveBasePremium ?? fundsData.billedAmount}
            currency={fundsData.currency}
            status={effectiveStatus}
            exceptionClose={shortfallApproved}
            laneBreakdown={liveLaneBreakdown ?? fundsData.laneBreakdown}
            receivedAmount={receivedAmount}
            hasGap={liveLaneBreakdown
              ? liveLaneBreakdown.some(r => r.label === 'Repair' || r.label === 'Review')
              : (fundsData.laneBreakdown?.length ?? 0) === 0}
          />
        </div>

      </div>
    </div>
  );
}


