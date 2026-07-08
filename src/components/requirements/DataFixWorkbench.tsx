'use client';

import { useState } from 'react';
import {
  AlertTriangle, CheckCircle2, XCircle, Loader2,
  RefreshCw, Info, AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDataFixStore } from '@/stores/dataFixStore';

// ─── Types ────────────────────────────────────────────────────────────────────

type DfReason = 'MISSING' | 'MALFORMED' | 'OUT_OF_RANGE';
type DfBlocks = 'PRICING' | 'CLASSIFICATION' | 'BOTH';

interface DataFixWorkbenchProps {
  requirementId: string;
  memberRef: string;
  fieldName?: string;
  reason?: DfReason;
  blocks?: DfBlocks;
  currentValue?: string;
  repairRoundsUsed: number;
  repairRoundsCap: number;
  resultPremium?: number;
  role: string;
}

// ─── Display config ───────────────────────────────────────────────────────────

const REASON_CFG: Record<DfReason, { label: string; cls: string }> = {
  MISSING:      { label: 'Missing',       cls: 'bg-red-50 text-red-700 border-red-200'     },
  MALFORMED:    { label: 'Malformed',     cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  OUT_OF_RANGE: { label: 'Out of Range',  cls: 'bg-orange-50 text-orange-700 border-orange-200' },
};

const BLOCKS_CFG: Record<DfBlocks, { label: string; urgentCls: string; isUrgent: boolean }> = {
  PRICING:        { label: 'Blocks Pricing',                  urgentCls: 'bg-muted/30 border-border text-muted-foreground',  isUrgent: true  },
  BOTH:           { label: 'Blocks Pricing & Classification', urgentCls: 'bg-muted/30 border-border text-muted-foreground',  isUrgent: true  },
  CLASSIFICATION: { label: 'Blocks Classification',          urgentCls: 'bg-muted/20 border-border/50 text-muted-foreground', isUrgent: false },
};

/** Roles allowed to submit data fixes */
const DATA_FIX_REPAIR_ROLES = new Set(['OPS', 'SENIOR_OPS', 'OPS_MEMBER']);

function fmtINR(n: number) { return `₹${n.toLocaleString('en-IN')}`; }

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Visual repair-round dot indicator, escalating urgency on the final attempt */
function RepairRoundIndicator({
  roundsUsed, cap,
}: { roundsUsed: number; cap: number }) {
  const remaining    = cap - roundsUsed;
  const isLastAttempt = remaining === 1;
  const isExhausted  = remaining <= 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mr-1">
          Attempt {roundsUsed + 1} of {cap}
        </span>
        <div className="flex items-center gap-1">
          {Array.from({ length: cap }).map((_, i) => (
            <span
              key={i}
              className={cn(
                'size-2.5 rounded-full transition-colors',
                i < roundsUsed
                  ? isExhausted ? 'bg-red-500' : 'bg-amber-400'
                  : i === roundsUsed && isLastAttempt
                    ? 'bg-orange-300 ring-1 ring-orange-500 ring-offset-1'
                    : 'bg-border',
              )}
            />
          ))}
        </div>
        <span className="text-[10px] text-muted-foreground">
          {isExhausted
            ? `${cap} of ${cap} used`
            : `${roundsUsed} of ${cap} used`}
        </span>
      </div>

      {isLastAttempt && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-lg border border-border/50 bg-muted/20">
          <AlertTriangle className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
          <p className="text-[11px] font-semibold text-foreground leading-snug">
            Final attempt — member fails terminally if this round does not resolve the gap.
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Main workbench ───────────────────────────────────────────────────────────

export function DataFixWorkbench({
  requirementId,
  memberRef,
  fieldName,
  reason,
  blocks,
  currentValue,
  repairRoundsUsed,
  repairRoundsCap,
  resultPremium,
  role,
}: DataFixWorkbenchProps) {
  const [inputValue, setInputValue] = useState('');

  const submitFix = useDataFixStore((s) => s.submitFix);
  const outcome   = useDataFixStore((s) => s.outcomes[requirementId]);

  const phase        = outcome?.phase ?? 'IDLE';
  const canFix       = DATA_FIX_REPAIR_ROLES.has(role);
  const blocksCfg    = blocks ? BLOCKS_CFG[blocks] : null;
  const reasonCfg    = reason ? REASON_CFG[reason] : null;

  // Effective rounds used: start from seed, increment as store advances
  const effectiveRoundsUsed = outcome ? outcome.roundsUsed : repairRoundsUsed;
  const showForm  = phase === 'IDLE' || phase === 'STILL_GAPPED';
  const isChecking = phase === 'CHECKING';

  async function handleSubmit() {
    if (!inputValue.trim()) return;
    await submitFix(
      requirementId,
      memberRef,
      inputValue.trim(),
      effectiveRoundsUsed,
      repairRoundsCap,
      resultPremium,
    );
  }

  return (
    <div className="flex flex-col gap-4">

      {/* ── Urgency banner — PRICING / BOTH ── */}
      {blocksCfg?.isUrgent && phase !== 'FIXED' && phase !== 'EXHAUSTED' && (
        <div className={cn(
          'flex items-start gap-2 px-3 py-2.5 rounded-lg border',
          blocksCfg.urgentCls,
        )}>
          <AlertTriangle className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] font-semibold text-foreground leading-snug">
              This gap affects aggregate pricing — the proposal bill is blocked until resolved.
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              A RecordPricingBypass on the Funds tab routes around billing only —
              this requirement remains open until the data itself is corrected (BR-PRP-58).
            </p>
          </div>
        </div>
      )}

      {/* ── Classification-only note ── */}
      {blocks === 'CLASSIFICATION' && phase !== 'FIXED' && phase !== 'EXHAUSTED' && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-lg border border-border bg-muted/20">
          <Info className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
          <p className="text-[11px] text-muted-foreground leading-snug">
            This gap affects member classification only — it does not block the aggregate bill.
          </p>
        </div>
      )}

      {/* ── Field & reason ── */}
      <div className="flex flex-col gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Field</p>
        <div className="flex flex-wrap items-center gap-2">
          {fieldName && (
            <code className="text-xs font-mono bg-muted border border-border px-2 py-1 rounded text-foreground">
              {fieldName}
            </code>
          )}
          {reasonCfg && (
            <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded border', reasonCfg.cls)}>
              {reasonCfg.label}
            </span>
          )}
          {blocksCfg && (
            <span className={cn(
              'text-[10px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wide',
              blocksCfg.isUrgent
                ? 'bg-amber-100 text-amber-800 border-amber-300'
                : 'bg-muted text-muted-foreground border-border',
            )}>
              {blocksCfg.label}
            </span>
          )}
        </div>
      </div>

      {/* ── Repair round indicator ── */}
      {phase !== 'FIXED' && phase !== 'EXHAUSTED' && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Repair Progress
          </p>
          <RepairRoundIndicator
            roundsUsed={effectiveRoundsUsed}
            cap={repairRoundsCap}
          />
        </div>
      )}

      {/* ── Still-gapped feedback ── */}
      {phase === 'STILL_GAPPED' && outcome && (
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-border/50 bg-muted/20">
          <AlertCircle className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] font-semibold text-foreground leading-snug">
              Still incomplete — attempt {outcome.roundsUsed} of {outcome.roundsCap} used.
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              Submitted: <code className="font-mono bg-muted px-1 rounded">{outcome.lastSubmittedValue}</code>
              {' '}— re-evaluation returned a gap. Submit a corrected value below.
            </p>
          </div>
        </div>
      )}

      {/* ── Checking state ── */}
      {isChecking && (
        <div className="flex items-center gap-2.5 px-4 py-4 rounded-lg border border-border bg-muted/10">
          <Loader2 className="size-4 text-primary shrink-0 animate-spin" />
          <div>
            <p className="text-xs font-medium text-foreground">Running re-evaluation…</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              RE → PC → RE pass in progress. This may take a moment.
            </p>
          </div>
        </div>
      )}

      {/* ── Input form — shown for IDLE and STILL_GAPPED ── */}
      {showForm && !isChecking && (
        <div className="flex flex-col gap-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Values</p>

          <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 items-center text-xs">
            <span className="text-muted-foreground text-right whitespace-nowrap">Current (as-is):</span>
            <code className={cn(
              'font-mono px-2 py-1 rounded border text-[11px]',
              currentValue
                ? 'bg-muted/50 border-border text-foreground'
                : 'bg-muted/30 border-border/50 text-muted-foreground italic',
            )}>
              {currentValue ?? '(blank)'}
            </code>

            <span className="text-muted-foreground text-right whitespace-nowrap">Corrected value:</span>
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && canFix) handleSubmit(); }}
              placeholder={`Enter corrected ${fieldName ?? 'value'}…`}
              disabled={!canFix}
              className={cn(
                'h-8 rounded-md border border-input bg-background px-2.5 text-xs',
                'focus:outline-none focus:ring-1 focus:ring-ring',
                !canFix && 'opacity-60 cursor-not-allowed',
              )}
            />
          </div>

          {canFix ? (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!inputValue.trim()}
              className={cn(
                'self-start flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-semibold transition-colors',
                inputValue.trim()
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                  : 'bg-muted text-muted-foreground cursor-not-allowed',
              )}
            >
              <RefreshCw className="size-3" />
              Fix &amp; Re-evaluate
            </button>
          ) : (
            <p className="text-[10px] text-muted-foreground italic">
              Data fixes require Ops role — read-only view.
            </p>
          )}
        </div>
      )}

      {/* ── FIXED — success ── */}
      {phase === 'FIXED' && outcome && (
        <div className="flex flex-col gap-2">
          <div className="flex items-start gap-2.5 px-4 py-4 rounded-xl border border-green-200 bg-green-50">
            <CheckCircle2 className="size-5 text-green-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-green-800 leading-snug">
                Fixed — this member is now{' '}
                <span className="font-bold">
                  {outcome.resultClassification ?? 'STP'}
                </span>
                {outcome.resultPremium != null && (
                  <>, premium {fmtINR(outcome.resultPremium)}</>
                )}
              </p>
              <p className="text-[11px] text-green-700 mt-1 leading-snug">
                Re-evaluation passed — the gap is resolved. This requirement has auto-closed.
                Classification and premium on the census roster and cockpit reflect the updated result.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-1 text-[10px] text-muted-foreground">
            <span>
              Resolved on attempt {outcome.roundsUsed} of {outcome.roundsCap}.
              Submitted value: <code className="font-mono bg-muted px-1 rounded">{outcome.lastSubmittedValue}</code>
            </span>
          </div>
        </div>
      )}

      {/* ── EXHAUSTED — hard-stop ── */}
      {phase === 'EXHAUSTED' && outcome && (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2.5 px-4 py-4 rounded-xl border border-red-300 bg-red-50">
            <XCircle className="size-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-800 leading-snug">
                Repair attempts exhausted ({outcome.roundsCap} of {outcome.roundsCap} used) —
                this member has failed and will not proceed.
              </p>
              <p className="text-[11px] text-red-700 mt-1 leading-snug">
                The member route has been updated to <strong>Failed</strong> on the census roster and cockpit.
                A Failed outcome is a technical dead-end (all rounds consumed) — distinct from a Rejected
                member (declined by underwriting). No further data fix action is available here.
              </p>
            </div>
          </div>

          {/* Exhausted repair round bar */}
          <div className="flex items-center gap-1.5 px-1">
            <div className="flex items-center gap-1">
              {Array.from({ length: outcome.roundsCap }).map((_, i) => (
                <span key={i} className="size-2.5 rounded-full bg-red-500" />
              ))}
            </div>
            <span className="text-[10px] text-red-700 font-medium">
              {outcome.roundsCap} of {outcome.roundsCap} repair attempts used
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
