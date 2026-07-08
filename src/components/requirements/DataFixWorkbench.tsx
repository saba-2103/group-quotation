'use client';

import { useState } from 'react';
import {
  AlertTriangle, CheckCircle2, XCircle, Loader2,
  RefreshCw, AlertCircle,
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

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Roles allowed to submit data fixes */
const DATA_FIX_REPAIR_ROLES = new Set(['OPS', 'SENIOR_OPS', 'OPS_MEMBER']);

function fmtINR(n: number) { return `₹${n.toLocaleString('en-IN')}`; }

/**
 * If the field is a known money-typed field and the value is a pure integer
 * string, format it as INR. Otherwise return the raw value.
 */
function fmtFieldValue(value: string | undefined, fieldName: string | undefined): string {
  if (!value) return '(blank)';
  if (!fieldName) return value;
  const lower = fieldName.toLowerCase();
  const isMoney =
    lower.includes('salary') || lower.includes('premium') ||
    lower.includes('cover')  || lower.includes('amount')  ||
    lower.includes('income') || lower.includes('benefit') ||
    lower.includes('sum')    || lower.includes('insured') ||
    lower.includes('limit');
  if (!isMoney) return value;
  if (!/^\d+$/.test(value)) return value;
  return fmtINR(Number(value));
}

// ─── Main workbench ───────────────────────────────────────────────────────────

export function DataFixWorkbench({
  requirementId,
  memberRef,
  fieldName,
  reason: _reason,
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

  const effectiveRoundsUsed = outcome ? outcome.roundsUsed : repairRoundsUsed;
  const remaining    = repairRoundsCap - effectiveRoundsUsed;
  const isLastAttempt = remaining === 1;
  const blocksPrice  = blocks === 'PRICING' || blocks === 'BOTH';

  const showForm   = phase === 'IDLE' || phase === 'STILL_GAPPED';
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

      {/* ── 1. LEAD: Final-attempt warning ─────────────────────────────────── */}
      {isLastAttempt && phase !== 'FIXED' && phase !== 'EXHAUSTED' && (
        <div className="rounded-lg border-2 border-orange-300 bg-orange-50 px-3 py-3 flex items-start gap-2.5">
          <AlertTriangle className="size-4 text-orange-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-orange-900 leading-snug">
              Final repair attempt
            </p>
            <p className="text-[11px] text-orange-800 mt-1 leading-relaxed">
              If this is not resolved now, this member will fail terminally and cannot proceed (BR-PRP-23).
              {blocksPrice && (
                <> This gap also blocks aggregate pricing — a RecordPricingBypass (Funds tab)
                routes around billing only; the data must be corrected here (BR-PRP-58).</>
              )}
            </p>
          </div>
        </div>
      )}

      {/* Pricing-block note — secondary, only when NOT on final attempt */}
      {blocksPrice && !isLastAttempt && phase !== 'FIXED' && phase !== 'EXHAUSTED' && (
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          This gap blocks aggregate pricing. A RecordPricingBypass (Funds tab) routes around
          billing only — the data must be corrected here (BR-PRP-58).
        </p>
      )}

      {/* Still-gapped feedback */}
      {phase === 'STILL_GAPPED' && outcome && (
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-border/50 bg-muted/20">
          <AlertCircle className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] font-semibold text-foreground leading-snug">
              Still incomplete — attempt {outcome.roundsUsed} of {outcome.roundsCap} used.
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              Submitted:{' '}
              <code className="font-mono bg-muted px-1 rounded">{outcome.lastSubmittedValue}</code>
              {' '}— re-evaluation returned a gap. Submit a corrected value below.
            </p>
          </div>
        </div>
      )}

      {/* ── 2. Repair progress — dots + single label ─────────────────────── */}
      {phase !== 'FIXED' && phase !== 'EXHAUSTED' && (
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            {Array.from({ length: repairRoundsCap }).map((_, i) => (
              <span
                key={i}
                className={cn(
                  'size-2 rounded-full transition-colors',
                  i < effectiveRoundsUsed
                    ? 'bg-amber-400'
                    : i === effectiveRoundsUsed && isLastAttempt
                      ? 'bg-orange-300 ring-1 ring-orange-500 ring-offset-1'
                      : 'bg-border',
                )}
              />
            ))}
          </div>
          <span className="text-[10px] text-muted-foreground">
            {isLastAttempt
              ? `Final attempt (${effectiveRoundsUsed + 1} of ${repairRoundsCap})`
              : effectiveRoundsUsed === 0
                ? 'No attempts used'
                : `${effectiveRoundsUsed} of ${repairRoundsCap} attempts used`}
          </span>
        </div>
      )}

      {/* ── 3. Checking state ────────────────────────────────────────────── */}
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

      {/* ── 4. Input form ────────────────────────────────────────────────── */}
      {showForm && !isChecking && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 items-center text-xs">
            {/* Current value — read-only, clearly not an input */}
            <span className="text-muted-foreground text-right whitespace-nowrap">Current:</span>
            <div className="font-mono text-[11px] px-2 py-1.5 rounded bg-muted/60 text-muted-foreground select-none">
              {fmtFieldValue(currentValue, fieldName)}
            </div>

            {/* Corrected value — the editable field */}
            <span className="text-muted-foreground text-right whitespace-nowrap">Corrected:</span>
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

          {/* Primary CTA — solid filled */}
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

      {/* ── FIXED — success ────────────────────────────────────────────────── */}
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

          <div className="px-1 text-[10px] text-muted-foreground">
            Resolved on attempt {outcome.roundsUsed} of {outcome.roundsCap}.
            Submitted:{' '}
            <code className="font-mono bg-muted px-1 rounded">{outcome.lastSubmittedValue}</code>
          </div>
        </div>
      )}

      {/* ── EXHAUSTED — hard stop ──────────────────────────────────────────── */}
      {phase === 'EXHAUSTED' && outcome && (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2.5 px-4 py-4 rounded-xl border border-red-300 bg-red-50">
            <XCircle className="size-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-800 leading-snug">
                Repair attempts exhausted ({outcome.roundsCap} of {outcome.roundsCap} used)
                — this member has failed and will not proceed.
              </p>
              <p className="text-[11px] text-red-700 mt-1 leading-snug">
                A Failed outcome is a technical dead-end (all rounds consumed) — distinct from a
                Rejected member (declined by underwriting). No further data fix action is available.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-1">
            <div className="flex items-center gap-1">
              {Array.from({ length: outcome.roundsCap }).map((_, i) => (
                <span key={i} className="size-2 rounded-full bg-red-500" />
              ))}
            </div>
            <span className="text-[10px] text-red-700 font-medium ml-1">
              {outcome.roundsCap} of {outcome.roundsCap} repair attempts used
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
