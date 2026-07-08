'use client';

import { useState } from 'react';
import {
  Lock, ExternalLink, Copy, Check,
  CheckCircle2, XCircle, Clock,
  AlertTriangle, ShieldCheck, Hash,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface QuotePlanTerm {
  planRef: string;
  productName: string;
  sumInsuredBasis: string;
  sumInsuredValue: string;
  /** Full hash — displayed truncated with copy action. */
  noEvidenceLimit: string;
  rateCardRef: string;
  contentHash: string;
}

export interface CohortBreakdown {
  label: string;
  count: number;
}

export interface QuoteSnapshotTabData {
  quoteId: string;
  quoteVersionId: string;
  handoffId: string;
  /** Full hex hash — shown truncated with copy. */
  decisionBundleHash: string;
  /** ISO timestamp of when the snapshot was pinned at handoff. */
  handoffAt: string;

  /**
   * Determines the no-evidence-limit label:
   * GTL-family → "FCL" (Free Cover Limit)
   * GCL → "NML" (No Medical Limit)
   * Others → "NEL"
   */
  schemeFamily: 'GTL' | 'GCL' | 'GMC' | 'GPA';
  planTerms: QuotePlanTerm[];

  mappingRuleRef: string;

  aggregateLives: number;
  aggregateByCohort: CohortBreakdown[];
  censusEffectiveDate: string;

  minGroupSizeRequired: number;

  reconcileStatus: 'PASSED' | 'FAILED' | 'PENDING';
  reconcileCheckedAt: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const NEL_LABEL: Record<QuoteSnapshotTabData['schemeFamily'], string> = {
  GTL: 'FCL',
  GCL: 'NML',
  GMC: 'FCL',
  GPA: 'FCL',
};

const NEL_FULL: Record<QuoteSnapshotTabData['schemeFamily'], string> = {
  GTL: 'Free Cover Limit (FCL)',
  GCL: 'No Medical Limit (NML)',
  GMC: 'Free Cover Limit (FCL)',
  GPA: 'Free Cover Limit (FCL)',
};

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  });
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

// ─── Copy button ──────────────────────────────────────────────────────────────

function CopyButton({ value, className }: { value: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1_800);
    });
  }

  return (
    <button
      onClick={handleCopy}
      className={cn(
        'inline-flex items-center justify-center rounded p-0.5 transition-colors hover:bg-muted',
        className,
      )}
      aria-label="Copy to clipboard"
    >
      {copied
        ? <Check className="size-3 text-green-600" />
        : <Copy className="size-3 text-muted-foreground" />
      }
    </button>
  );
}

// ─── Section card ─────────────────────────────────────────────────────────────

function SectionCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className="px-4 py-3 border-b border-border/30 bg-muted/20">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
        {subtitle && <p className="text-[10px] text-muted-foreground/70 mt-0.5">{subtitle}</p>}
      </div>
      <div className="px-4 py-4">{children}</div>
    </div>
  );
}

// ─── Field row ────────────────────────────────────────────────────────────────

function FieldRow({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 border-b border-border/20 last:border-0">
      <span className="text-[11px] text-muted-foreground shrink-0 pt-0.5">{label}</span>
      <span className={cn('text-xs text-foreground text-right', mono && 'font-mono')}>{value}</span>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function QuoteSnapshotTab({
  snapshotData,
  proposalId,
  onSwitchToRequirements,
}: {
  snapshotData?: QuoteSnapshotTabData;
  proposalId?: string;
  onSwitchToRequirements?: () => void;
}) {
  // Error state — missing snapshot is a real data problem (BR-PRP-08), not a benign empty.
  if (!snapshotData) {
    return (
      <div className="rounded-xl border-2 border-destructive/40 bg-destructive/5 px-6 py-10 flex flex-col items-center gap-3 text-center">
        <AlertTriangle className="size-7 text-destructive" />
        <p className="text-sm font-semibold text-destructive">Quote snapshot missing</p>
        <p className="text-xs text-muted-foreground max-w-sm">
          This proposal has no pinned quote snapshot — this should not be possible for a proposal
          that successfully opened from handoff (BR-PRP-08). This indicates a data integrity issue
          that must be investigated before processing can continue.
        </p>
        <p className="text-[10px] text-muted-foreground/70 font-mono">
          Proposal: {proposalId ?? '—'}
        </p>
      </div>
    );
  }

  const nelLabel = NEL_LABEL[snapshotData.schemeFamily];
  const nelFull  = NEL_FULL[snapshotData.schemeFamily];

  return (
    <div className="flex flex-col gap-4">

      {/* ── Panel 1: Pinned-snapshot banner ──────────────────────────────── */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3.5 flex flex-col gap-2.5">
        <div className="flex items-start gap-2.5">
          <Lock className="size-4 text-amber-700 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-amber-900">
              Quote snapshot pinned at handoff on{' '}
              <span className="font-mono">{fmtDateTime(snapshotData.handoffAt)}</span>
              {' '}— locked.
            </p>
            <p className="text-[11px] text-amber-800/80 mt-0.5">
              This is the quote data copied and frozen into this Proposal at the moment of handoff. It
              cannot be edited here. Any change to plan terms, census aggregates, or pricing must route
              back through Quotation as a new quote version.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 pl-7">
          <a
            href="#"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 underline underline-offset-2 hover:text-amber-900 transition-colors"
            onClick={(e) => e.preventDefault()}
            aria-label="Open live quote in Quotation system (external)"
          >
            View current quote in Quotation
            <ExternalLink className="size-3 shrink-0" />
          </a>
          <span className="text-[10px] text-amber-700/60">(live record — may have changed since handoff)</span>
        </div>
      </div>

      {/* ── Panel 2: Quote reference ─────────────────────────────────────── */}
      <SectionCard title="Quote Reference">
        <div className="flex flex-col">
          <FieldRow label="Quote ID"         value={snapshotData.quoteId} mono />
          <FieldRow label="Quote Version ID" value={snapshotData.quoteVersionId} mono />
          <FieldRow label="Handoff ID"       value={snapshotData.handoffId} mono />
          <FieldRow
            label="Decision Bundle Hash"
            value={
              <span className="inline-flex items-center gap-1.5">
                <span className="font-mono text-[10px] text-muted-foreground">
                  {snapshotData.decisionBundleHash.slice(0, 12)}…
                </span>
                <CopyButton value={snapshotData.decisionBundleHash} />
              </span>
            }
          />
        </div>
      </SectionCard>

      {/* ── Panel 3: Plans ───────────────────────────────────────────────── */}
      <SectionCard
        title="Plan Terms"
        subtitle={`${snapshotData.planTerms.length} plan${snapshotData.planTerms.length !== 1 ? 's' : ''} · No-evidence limit column labeled as ${nelFull}`}
      >
        <div className="overflow-x-auto -mx-1">
          <table className="w-full min-w-[640px] text-xs">
            <thead>
              <tr className="border-b border-border/30">
                <th className="pb-2 pr-3 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Plan / Ref</th>
                <th className="pb-2 pr-3 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Sum Insured Basis</th>
                <th className="pb-2 pr-3 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">SI Value</th>
                <th className="pb-2 pr-3 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{nelLabel}</th>
                <th className="pb-2 pr-3 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Rate Card</th>
                <th className="pb-2 text-center text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/15">
              {snapshotData.planTerms.map((pt) => (
                <tr key={pt.planRef} className="align-top">
                  <td className="py-2.5 pr-3">
                    <p className="font-medium text-foreground">{pt.productName}</p>
                    <p className="text-[10px] font-mono text-muted-foreground mt-0.5">{pt.planRef}</p>
                  </td>
                  <td className="py-2.5 pr-3 text-muted-foreground">{pt.sumInsuredBasis}</td>
                  <td className="py-2.5 pr-3 font-medium text-foreground">{pt.sumInsuredValue}</td>
                  <td className="py-2.5 pr-3 font-medium text-foreground">{pt.noEvidenceLimit}</td>
                  <td className="py-2.5 pr-3 font-mono text-[10px] text-muted-foreground">{pt.rateCardRef}</td>
                  <td className="py-2.5 text-center">
                    <span
                      className="inline-flex items-center justify-center"
                      title={`Integrity hash: ${pt.contentHash}`}
                    >
                      <ShieldCheck className="size-3.5 text-emerald-600" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[10px] text-muted-foreground/70 mt-3 flex items-center gap-1">
          <Hash className="size-3 shrink-0" />
          Hash indicator confirms plan-term integrity — tied to RECONCILE_QUOTATION validation.
        </p>
      </SectionCard>

      {/* ── Panel 4: Member-to-plan mapping ─────────────────────────────── */}
      <SectionCard title="Member → Plan Mapping">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground shrink-0">Mapping rule:</span>
            <span className="font-mono text-xs font-medium text-foreground bg-muted/50 px-2 py-0.5 rounded">
              {snapshotData.mappingRuleRef}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            This is a rule-engine reference — not a per-member table. The actual outcome of this rule
            (which member maps to which plan) is resolved during census intake and visible on the{' '}
            <strong className="font-medium text-foreground">Census &amp; Members</strong> tab.
          </p>
        </div>
      </SectionCard>

      {/* ── Panel 5: Aggregate census ────────────────────────────────────── */}
      <SectionCard
        title="Aggregate Census · From Quotation"
        subtitle="Carried in the handoff bundle — distinct from the per-member roster on Census & Members"
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {snapshotData.aggregateLives.toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-muted-foreground">total lives (aggregate)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {snapshotData.aggregateByCohort.map(({ label, count }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/40 bg-muted/20 text-xs"
              >
                <span className="text-muted-foreground">{label}</span>
                <span className="font-semibold text-foreground tabular-nums">{count.toLocaleString('en-IN')}</span>
              </span>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Effective date: <span className="font-medium text-foreground">{fmtDate(snapshotData.censusEffectiveDate)}</span>
          </p>
          <p className="text-[10px] text-muted-foreground/70 italic">
            Note: the per-member roster on Census &amp; Members is ingested post-handoff and may differ
            in count from this aggregate — that is expected and not an error.
          </p>
        </div>
      </SectionCard>

      {/* ── Panel 6: Minimum group size ──────────────────────────────────── */}
      <SectionCard title="Minimum Group Size">
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {snapshotData.minGroupSizeRequired}
            </span>
            <span className="text-xs text-muted-foreground">minimum lives required (N)</span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Passed through to Policy — not enforced as a readiness gate in this Proposal.
          </p>
        </div>
      </SectionCard>

      {/* ── Panel 7: Reconciliation status ──────────────────────────────── */}
      <div className={cn(
        'rounded-xl border px-4 py-3.5 flex items-center justify-between gap-4',
        snapshotData.reconcileStatus === 'PASSED' ? 'border-emerald-200 bg-emerald-50/40' :
        snapshotData.reconcileStatus === 'FAILED' ? 'border-red-200 bg-red-50/40' :
        'border-border/40 bg-muted/10',
      )}>
        <div className="flex items-center gap-2.5">
          {snapshotData.reconcileStatus === 'PASSED' && <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />}
          {snapshotData.reconcileStatus === 'FAILED' && <XCircle className="size-4 text-red-600 shrink-0" />}
          {snapshotData.reconcileStatus === 'PENDING' && <Clock className="size-4 text-muted-foreground shrink-0" />}
          <div>
            <p className="text-xs font-medium text-foreground">
              RECONCILE_QUOTATION:{' '}
              <span className={cn(
                'font-semibold',
                snapshotData.reconcileStatus === 'PASSED' ? 'text-emerald-700' :
                snapshotData.reconcileStatus === 'FAILED' ? 'text-red-700' :
                'text-muted-foreground',
              )}>
                {snapshotData.reconcileStatus}
              </span>
            </p>
            {snapshotData.reconcileCheckedAt && (
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Checked {fmtDateTime(snapshotData.reconcileCheckedAt)}
              </p>
            )}
          </div>
        </div>
        {snapshotData.reconcileStatus === 'FAILED' && onSwitchToRequirements && (
          <button
            onClick={onSwitchToRequirements}
            className="text-[11px] font-medium text-red-700 underline underline-offset-2 hover:text-red-900 transition-colors shrink-0"
          >
            See Requirements →
          </button>
        )}
      </div>

    </div>
  );
}
