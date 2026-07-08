'use client';

import { useState, useMemo } from 'react';
import {
  ShieldAlert, Lock, AlertTriangle, CheckCircle2, XCircle,
  Clock, User, ChevronDown, ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { useRole } from '@/hooks/useRole';
import { usePricingBypassStore } from '@/stores/pricingBypassStore';

// ─── Types ────────────────────────────────────────────────────────────────────

/**
 * Per-bucket breakdown of evaluated premiums, computed from the live member list
 * in CensusTab and passed down to keep PricingBypassPanel free of CensusMember imports.
 */
export interface PremiumBifurcation {
  /** Sum of premiums for STP members (RESOLVED / RESOLVED_AT_BASE, classification=STP) */
  stpTotal: number;
  /** Sum of premiums for IN_ASSESSMENT members (evaluated or pending UW decision) */
  referredTotal: number;
}

export interface CensusPricingData {
  requirementId: string;
  totalLives: number;
  pricedLives: number;
  gapLives: number;
  pricedAggregatePremium: number;
  bufferPct: number;
  projectedAggregatePremium: number;
}

interface GapMember { memberRef: string; name: string }

interface PricingBypassPanelProps {
  pricing: CensusPricingData;
  proposalId: string;
  gapMembers: GapMember[];
  /** Show loading skeleton — used during the streaming phase */
  isLoading?: boolean;
  /** Per-bucket premium breakdown from the live roster */
  bifurcation?: PremiumBifurcation;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(2)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function relTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m  = Math.floor(ms / 60_000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ─── Pricing summary strip ────────────────────────────────────────────────────

function PricingSummaryStrip({ pricing, approvedBypassTotal, isLoading, bifurcation }: {
  pricing: CensusPricingData;
  approvedBypassTotal: number;
  isLoading?: boolean;
  bifurcation?: PremiumBifurcation;
}) {
  if (isLoading) {
    return (
      <div className="rounded-xl border border-border/40 p-4">
        <Skeleton className="h-3 w-32 mb-3" />
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-4">
          {[1,2,3,4,5,6].map(i => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-16" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const effectivePremium    = pricing.pricedAggregatePremium + approvedBypassTotal;
  const effectiveProjected  = effectivePremium * (1 + pricing.bufferPct / 100);
  const effectiveGap        = Math.max(0, pricing.gapLives - (approvedBypassTotal > 0 ? pricing.gapLives : 0));
  const isFullyCovered      = effectiveGap === 0 || approvedBypassTotal > 0;

  const stpTotal       = bifurcation?.stpTotal ?? 0;
  const referredTotal  = bifurcation?.referredTotal ?? 0;
  const showBifurcation = stpTotal > 0 || referredTotal > 0 || approvedBypassTotal > 0;

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className={cn(
        'flex items-center justify-between px-4 py-2.5 border-b',
        isFullyCovered ? 'bg-green-50/50 border-green-200/60' : 'bg-amber-50/40 border-amber-200/50',
      )}>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Census Pricing
        </p>
        {isFullyCovered ? (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-green-700 bg-green-100 border border-green-200 px-2 py-0.5 rounded-full">
            <CheckCircle2 className="size-2.5" /> All priced
          </span>
        ) : (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full">
            <AlertTriangle className="size-2.5" /> {pricing.gapLives} unpriced
          </span>
        )}
      </div>

      {/* Six headline metrics — effectivePremium already includes any approved bypass */}
      <div className="grid grid-cols-3 sm:grid-cols-6 divide-x divide-y sm:divide-y-0 divide-border/30 bg-background">
        {[
          { label: 'Total lives',                    value: pricing.totalLives.toLocaleString('en-IN') },
          { label: 'Priced',                          value: pricing.pricedLives.toLocaleString('en-IN') },
          { label: 'Gap',                             value: pricing.gapLives.toLocaleString('en-IN'), hi: pricing.gapLives > 0 && !isFullyCovered },
          { label: 'Priced aggregate',                value: fmtINR(effectivePremium) },
          { label: `Buffer (${pricing.bufferPct}%)`, value: `+${fmtINR(effectivePremium * pricing.bufferPct / 100)}` },
          { label: 'Projected total',                 value: fmtINR(effectiveProjected) },
        ].map(({ label, value, hi }) => (
          <div key={label} className="px-3 py-2.5 flex flex-col gap-0.5">
            <p className="text-[10px] text-muted-foreground font-medium">{label}</p>
            <p className={cn('text-sm font-semibold tabular-nums', hi ? 'text-amber-700' : 'text-foreground')}>{value}</p>
          </div>
        ))}
      </div>

      {/* Three-bucket premium bifurcation — STP / Referred to UW / Bypassed */}
      {showBifurcation && (
        <div className="px-4 py-3 border-t border-border/20 flex flex-wrap items-start gap-x-8 gap-y-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground w-full mb-0">Premium bifurcation</p>
          {stpTotal > 0 && (
            <div>
              <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-green-400" /> STP (auto-priced)
              </p>
              <p className="text-sm font-bold text-green-700 tabular-nums">{fmtINR(stpTotal)}</p>
            </div>
          )}
          {referredTotal > 0 && (
            <div>
              <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-blue-400" /> Referred to UW
              </p>
              <p className="text-sm font-bold text-blue-700 tabular-nums">{fmtINR(referredTotal)}</p>
            </div>
          )}
          {approvedBypassTotal > 0 && (
            <div>
              <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-violet-400" /> Bypassed (est.)
              </p>
              <p className="text-sm font-bold text-violet-700 tabular-nums">{fmtINR(approvedBypassTotal)}</p>
              <p className="text-[9px] text-muted-foreground/70 mt-0.5">BR-PRP-57 / 58</p>
            </div>
          )}
        </div>
      )}

      {approvedBypassTotal > 0 && (
        <div className="px-4 py-2 bg-teal-50 border-t border-teal-200/60">
          <p className="text-[10px] text-teal-700 font-medium">
            Includes <span className="font-bold">{fmtINR(approvedBypassTotal)}</span> from approved pricing bypass
            — Census &amp; Pricing closed (BR-PRP-57).
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Per-member picker ────────────────────────────────────────────────────────

function PerMemberPicker({
  gapMembers,
  selections,
  onToggle,
  onAmount,
}: {
  gapMembers: GapMember[];
  selections: Record<string, string>;  // memberRef → amount string
  onToggle: (ref: string) => void;
  onAmount: (ref: string, val: string) => void;
}) {
  if (gapMembers.length === 0) {
    return (
      <p className="text-xs text-muted-foreground italic px-1">
        No members are currently in REPAIR state — no per-member entries to bypass.
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {gapMembers.map((m) => {
        const selected = m.memberRef in selections;
        return (
          <div
            key={m.memberRef}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-lg border transition-colors',
              selected ? 'border-primary/40 bg-primary/5' : 'border-border/40 bg-muted/10 hover:border-border',
            )}
          >
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggle(m.memberRef)}
              className="accent-primary size-3.5 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-foreground truncate">{m.name}</p>
              <p className="text-[10px] text-muted-foreground font-mono">{m.memberRef}</p>
            </div>
            {selected && (
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-xs text-muted-foreground">₹</span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  placeholder="Est. premium"
                  value={selections[m.memberRef]}
                  onChange={(e) => onAmount(m.memberRef, e.target.value)}
                  className="w-28 h-7 rounded-md border border-input bg-background px-2 text-xs text-right focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Checker controls (shared) ────────────────────────────────────────────────

function CheckerControls({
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
  const approve = usePricingBypassStore((s) => s.approve);
  const reject  = usePricingBypassStore((s) => s.reject);
  const [showReject, setShowReject] = useState(false);
  const [reason,     setReason]     = useState('');

  if (!showReject) {
    return (
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={() => approve(requestId, { checkerId: userId, checkerName: userName, checkerRole: userRole })}
          className="flex-1 py-1.5 rounded-md bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 flex items-center justify-center gap-1.5"
        >
          <CheckCircle2 className="size-3" /> Approve — Record Bypass
        </button>
        <button
          type="button"
          onClick={() => setShowReject(true)}
          className="flex-1 py-1.5 rounded-md border border-red-300 text-red-800 bg-red-50 text-xs font-semibold hover:bg-red-100 flex items-center justify-center gap-1.5"
        >
          <XCircle className="size-3" /> Reject
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2 pt-1">
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Rejection reason (required)…"
        rows={2}
        className="w-full rounded-md border border-red-200 bg-background px-2.5 py-1.5 text-xs resize-none outline-none focus:ring-1 focus:ring-red-300"
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!reason.trim()}
          onClick={() => {
            reject(requestId, { checkerId: userId, checkerName: userName, checkerRole: userRole }, reason.trim());
            setShowReject(false);
          }}
          className="flex-1 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold disabled:opacity-40 hover:bg-red-700"
        >
          Confirm Rejection
        </button>
        <button
          type="button"
          onClick={() => { setShowReject(false); setReason(''); }}
          className="px-3 py-1.5 text-xs text-muted-foreground border border-border rounded-md"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// ─── Main panel ───────────────────────────────────────────────────────────────

export function PricingBypassPanel({
  pricing,
  proposalId,
  gapMembers,
  isLoading,
  bifurcation,
}: PricingBypassPanelProps) {
  const { role, userId, userName } = useRole();

  // Subscribe to stable records — avoid selector-creates-new-value infinite loop
  const bypassRequests   = usePricingBypassStore((s) => s.requests);
  const submitBypass     = usePricingBypassStore((s) => s.submit);

  const bypassRequest = useMemo(() => {
    const all = Object.values(bypassRequests).filter(r => r.proposalId === proposalId);
    return all.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))[0];
  }, [bypassRequests, proposalId]);

  const approvedBypassTotal = useMemo(
    () => Object.values(bypassRequests)
      .filter(r => r.proposalId === proposalId && r.status === 'APPROVED')
      .reduce((s, r) => s + r.totalBypassAmount, 0),
    [bypassRequests, proposalId],
  );

  // Form state
  const [open,        setOpen]        = useState(false);
  const [mode,        setMode]        = useState<'PER_MEMBER' | 'LUMP_SUM'>('LUMP_SUM');
  const [selections,  setSelections]  = useState<Record<string, string>>({}); // ref → amount string
  const [lumpAmount,  setLumpAmount]  = useState('');
  const [lumpLabel,   setLumpLabel]   = useState('');

  const isChecker = role === 'SENIOR_OPS';
  const isMaker   = bypassRequest?.makerId === userId;

  const gapCovered    = pricing.gapLives === 0 || approvedBypassTotal > 0;
  const canSubmit     = !bypassRequest || bypassRequest.status === 'REJECTED';

  // Compute form total
  const formTotal = useMemo(() => {
    if (mode === 'PER_MEMBER') {
      return Object.values(selections).reduce((s, v) => s + (parseFloat(v) || 0), 0);
    }
    return parseFloat(lumpAmount) || 0;
  }, [mode, selections, lumpAmount]);

  const isFormValid = mode === 'PER_MEMBER'
    ? Object.keys(selections).length > 0 && Object.values(selections).every(v => (parseFloat(v) || 0) > 0)
    : (parseFloat(lumpAmount) || 0) > 0 && lumpLabel.trim().length > 0;

  function handleSubmit() {
    if (!isFormValid) return;

    const perMemberEntries = mode === 'PER_MEMBER'
      ? Object.entries(selections).map(([ref, amt]) => ({
          memberRef: ref,
          memberName: gapMembers.find(m => m.memberRef === ref)?.name ?? ref,
          estimatedPremium: parseFloat(amt),
        }))
      : [];

    submitBypass({
      proposalId,
      mode,
      perMemberEntries,
      lumpSumAmount: mode === 'LUMP_SUM' ? parseFloat(lumpAmount) : 0,
      lumpSumLabel: mode === 'LUMP_SUM' ? lumpLabel.trim() : '',
      totalBypassAmount: formTotal,
      makerId:   userId,
      makerName: userName,
      makerRole: role,
    });

    // Reset form
    setSelections({});
    setLumpAmount('');
    setLumpLabel('');
    setOpen(false);
  }

  return (
    <div className="space-y-3">
      {/* Single authoritative pricing summary — effective aggregate = real + bypass */}
      <PricingSummaryStrip
        pricing={pricing}
        approvedBypassTotal={approvedBypassTotal}
        isLoading={isLoading}
        bifurcation={bifurcation}
      />

      {/* Nothing more to show if fully covered */}
      {gapCovered && !bypassRequest && null}

      {/* Bypass action area */}
      {!gapCovered && (
        <div className="rounded-xl border border-amber-200/70 overflow-hidden">
          {/* Header with sensitive-action badge */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-amber-200/50 bg-amber-50/50">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-3.5 text-amber-600 shrink-0" />
              <span className="text-xs font-semibold text-amber-900">Record Pricing Bypass</span>
              <span className="flex items-center gap-0.5 shrink-0 text-[9px] font-bold uppercase tracking-wide bg-amber-200 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded-sm">
                <Lock className="size-2.5" /> 2nd sign-off
              </span>
            </div>
            {canSubmit && (
              <button
                type="button"
                onClick={() => setOpen(v => !v)}
                className="text-[11px] text-amber-700 hover:text-amber-900 flex items-center gap-0.5"
              >
                {open ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                {open ? 'Collapse' : 'Expand form'}
              </button>
            )}
          </div>

          <div className="px-4 py-3 space-y-3">

            {/* ── APPROVED state ──────────────────────────────────────── */}
            {bypassRequest?.status === 'APPROVED' && (
              <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-teal-200 bg-teal-50">
                <CheckCircle2 className="size-3.5 text-teal-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-teal-800">Bypass Approved</p>
                  <p className="text-[10px] text-teal-700 mt-0.5">
                    {fmtINR(bypassRequest.totalBypassAmount)} approved by {bypassRequest.checkerName}
                    {' '}· {relTime(bypassRequest.decidedAt!)}
                  </p>
                  <p className="text-[10px] text-teal-600/80 mt-0.5">
                    Census &amp; Pricing requirement closed (BR-PRP-57).
                  </p>
                </div>
              </div>
            )}

            {/* ── PENDING state ────────────────────────────────────────── */}
            {bypassRequest?.status === 'PENDING' && (
              <div className="space-y-3">
                <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-amber-200 bg-amber-50">
                  <Clock className="size-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-amber-800">Awaiting Senior Ops Sign-off</p>
                    <p className="text-[10px] text-amber-700 mt-0.5">
                      {bypassRequest.mode === 'PER_MEMBER'
                        ? `Per-member bypass for ${bypassRequest.perMemberEntries.length} member(s)`
                        : `Lump-sum bypass — "${bypassRequest.lumpSumLabel}"`}
                      {' '}· {fmtINR(bypassRequest.totalBypassAmount)}
                    </p>
                    <div className="flex items-center gap-1 mt-1 text-[10px] text-amber-600/80">
                      <User className="size-2.5 shrink-0" />
                      Requested by {bypassRequest.makerName} · {relTime(bypassRequest.requestedAt)}
                    </div>
                  </div>
                </div>

                {isChecker && !isMaker && (
                  <CheckerControls
                    requestId={bypassRequest.id}
                    userId={userId}
                    userName={userName}
                    userRole={role}
                  />
                )}
                {(!isChecker || isMaker) && (
                  <p className="text-[11px] text-amber-700 italic">
                    {isMaker
                      ? 'You submitted this — a different Senior Ops user must decide.'
                      : 'Awaiting Senior Ops / Manager sign-off.'}
                  </p>
                )}
              </div>
            )}

            {/* ── REJECTED state ───────────────────────────────────────── */}
            {bypassRequest?.status === 'REJECTED' && (
              <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50">
                <XCircle className="size-3.5 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-red-800">Bypass Rejected</p>
                  <p className="text-[10px] text-red-700 mt-0.5">
                    &ldquo;{bypassRequest.rejectionReason}&rdquo;
                  </p>
                  <p className="text-[10px] text-red-600/70 mt-0.5">
                    By {bypassRequest.checkerName} · {relTime(bypassRequest.decidedAt!)}
                  </p>
                </div>
              </div>
            )}

            {/* ── Submission form (no request OR rejected) ─────────────── */}
            {canSubmit && open && (
              <div className="space-y-3">
                {/* Important note — surface prominently per spec */}
                <div className="flex items-start gap-1.5 px-2.5 py-2 rounded-md border border-amber-200 bg-amber-50/60">
                  <AlertTriangle className="size-3 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[10px] text-amber-800 leading-snug">
                    <span className="font-semibold">A bypass never resolves a member&apos;s own DATA_FIX.</span>{' '}
                    The member stays in Repair with its own open requirement; this only lets the
                    aggregate bill proceed without waiting on every last row.
                  </p>
                </div>

                {/* Mode selector */}
                <div className="flex gap-1 p-0.5 rounded-lg bg-muted border border-border/60 w-fit">
                  {(['LUMP_SUM', 'PER_MEMBER'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={cn(
                        'px-3 py-1 rounded-md text-xs font-medium transition-colors',
                        mode === m
                          ? 'bg-background shadow-sm text-foreground border border-border/40'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {m === 'LUMP_SUM' ? 'Lump-Sum' : 'Per-Member'}
                    </button>
                  ))}
                </div>

                {/* Per-Member picker */}
                {mode === 'PER_MEMBER' && (
                  <PerMemberPicker
                    gapMembers={gapMembers}
                    selections={selections}
                    onToggle={(ref) => setSelections(prev => {
                      const next = { ...prev };
                      if (ref in next) delete next[ref]; else next[ref] = '';
                      return next;
                    })}
                    onAmount={(ref, val) => setSelections(prev => ({ ...prev, [ref]: val }))}
                  />
                )}

                {/* Lump-Sum form */}
                {mode === 'LUMP_SUM' && (
                  <div className="space-y-2">
                    <div>
                      <label className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground block mb-1">
                        Amount (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        placeholder="e.g. 125000"
                        value={lumpAmount}
                        onChange={(e) => setLumpAmount(e.target.value)}
                        className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground block mb-1">
                        Basis / label
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Estimated loading for 62 Repair members at avg ₹2,015"
                        value={lumpLabel}
                        onChange={(e) => setLumpLabel(e.target.value)}
                        className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                    </div>
                  </div>
                )}

                {/* Running total */}
                {formTotal > 0 && (
                  <div className="flex items-center justify-between px-3 py-2 rounded-md bg-muted/30 border border-border/40">
                    <span className="text-xs text-muted-foreground">Bypass total</span>
                    <span className="text-sm font-semibold text-foreground tabular-nums">{fmtINR(formTotal)}</span>
                  </div>
                )}

                {/* Submit */}
                <button
                  type="button"
                  disabled={!isFormValid}
                  onClick={handleSubmit}
                  className={cn(
                    'w-full py-2 rounded-lg text-xs font-semibold transition-colors',
                    'flex items-center justify-center gap-2',
                    isFormValid
                      ? 'bg-amber-600 text-white hover:bg-amber-700'
                      : 'bg-muted text-muted-foreground cursor-not-allowed opacity-50',
                  )}
                >
                  <ShieldAlert className="size-3.5" />
                  Submit for Senior Ops Approval
                </button>
              </div>
            )}

            {/* Trigger form open when rejected */}
            {bypassRequest?.status === 'REJECTED' && canSubmit && !open && (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="text-xs text-amber-700 underline underline-offset-2 hover:text-amber-900"
              >
                Re-submit bypass request
              </button>
            )}

          </div>
        </div>
      )}
    </div>
  );
}
