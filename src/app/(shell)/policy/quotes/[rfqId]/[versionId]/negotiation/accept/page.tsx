'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { CheckCircle2, ChevronLeft, AlertTriangle } from 'lucide-react';
import { useRfqBundle } from '@/context/RfqBundleContext';
import { useRole } from '@/hooks/useRole';
import { canAcceptNegotiation } from '@/lib/permissions';
import { updateRfq } from '@/lib/api/quotation-client';
import { NegotiationParty, NegotiationKind } from '@/lib/types';
import type { NegotiationRound } from '@/lib/types';
import { RfqBundleProvider } from '@/context/RfqBundleContext';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

function fmtINR(n: number) {
  return `₹${n.toLocaleString('en-IN')}`;
}

function AcceptNegotiationPage() {
  const { rfqId, versionId } = useParams<{ rfqId: string; versionId: string }>();
  const router = useRouter();
  const { bundle, refetch } = useRfqBundle();
  const { role, salesLevel, userName } = useRole();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canAccept = canAcceptNegotiation(role, salesLevel);

  if (!bundle) return null;

  const allRounds = bundle.negotiationLog ?? [];
  const versionRounds = allRounds.filter((r) => r.versionId === versionId);
  const activeVersion = bundle.quoteVersions.find((v) => v.id === versionId);
  const priceRun = bundle.actuaryPricing?.byVersion?.[versionId] ?? null;
  const appetite = bundle.mphAppetite;

  const latestBrokerAsk = versionRounds
    .filter((r) => r.party === NegotiationParty.BROKER && r.kind === NegotiationKind.COUNTER)
    .at(-1) ?? null;

  const bufferPct = appetite?.maxDiscountPct ?? 0;
  const alignedDiscountPct = latestBrokerAsk?.askDiscountPct;
  const alignedPremium = latestBrokerAsk?.askPremium ?? priceRun?.finalPremiumInclGst;

  const loopAlreadyClosed = versionRounds.some(
    (r) => r.kind === NegotiationKind.ACCEPT || r.kind === NegotiationKind.DECLINE
  );

  function backHref() {
    return `/policy/quotes/${rfqId}/${versionId}?tab=negotiation`;
  }

  async function handleConfirm() {
    if (!canAccept) return;
    setSubmitting(true);
    setError('');
    try {
      const newRound: NegotiationRound = {
        roundNo: allRounds.length + 1,
        party: NegotiationParty.INSURER,
        kind: NegotiationKind.ACCEPT,
        versionId,
        askDiscountPct: alignedDiscountPct,
        askPremium: alignedPremium,
        note: 'Negotiation aligned — version accepted.',
        by: userName || 'Sales',
        at: new Date().toISOString(),
      };
      await updateRfq(rfqId, { negotiationLog: [...allRounds, newRound] });
      await refetch();
      router.push(backHref());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong — please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs"
          onClick={() => router.push(backHref())}>
          <ChevronLeft className="size-3.5" /> Back
        </Button>
        <div className="h-4 w-px bg-border" />
        <h1 className="text-sm font-semibold flex items-center gap-1.5">
          <CheckCircle2 className="size-4 text-green-600" />
          Accept &amp; Align Negotiation
        </h1>
      </div>

      <div className="flex-1 px-4 py-6 max-w-xl mx-auto w-full flex flex-col gap-5">

        {/* Guard: already closed */}
        {loopAlreadyClosed && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 flex items-start gap-2.5">
            <AlertTriangle className="size-4 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-800">This negotiation loop is already closed.</p>
              <p className="text-[11px] text-amber-700 mt-0.5">Return to the negotiation tab to see the outcome.</p>
            </div>
          </div>
        )}

        {/* Guard: insufficient role */}
        {!canAccept && !loopAlreadyClosed && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 flex items-start gap-2.5">
            <AlertTriangle className="size-4 text-amber-600 mt-0.5 shrink-0" />
            <p className="text-sm text-amber-800">Only quote-publish (L2+) users can accept a negotiation.</p>
          </div>
        )}

        {/* Version recap */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border/50">
            <h2 className="text-sm font-semibold">Version being aligned</h2>
          </div>
          <div className="px-4 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Version</span>
              <span className="text-sm font-semibold">{activeVersion?.name ?? versionId}</span>
            </div>
            {priceRun && (
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Priced premium</span>
                <span className="text-sm font-semibold tabular-nums">{fmtINR(priceRun.finalPremiumInclGst)}</span>
              </div>
            )}
            {alignedDiscountPct !== undefined && (
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Aligned discount</span>
                <span className="text-sm font-black tabular-nums text-sky-700">{alignedDiscountPct}%</span>
              </div>
            )}
            {alignedPremium !== undefined && (
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Aligned premium</span>
                <span className="text-sm font-semibold tabular-nums">{fmtINR(alignedPremium)}</span>
              </div>
            )}
            {appetite && (
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Buffer on file</span>
                <span className="text-sm font-semibold">{bufferPct}%</span>
              </div>
            )}
          </div>
        </div>

        {/* Consequence summary */}
        <div className="rounded-xl border border-green-200 bg-green-50/50 px-4 py-4 flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-green-600 shrink-0" />
            <p className="text-sm font-semibold text-green-900">What happens when you confirm</p>
          </div>
          <ul className="text-[12px] text-green-800 space-y-1 pl-6 list-disc">
            <li>An <strong>ACCEPT</strong> round is logged in the negotiation history</li>
            <li>The negotiation loop is <strong>closed</strong> — no further counters can be added</li>
            <li>You can then freeze this version and proceed to policy creation</li>
          </ul>
        </div>

        {error && (
          <p className="text-[11px] text-destructive flex items-center gap-1">
            <AlertTriangle className="size-3.5 shrink-0" /> {error}
          </p>
        )}
      </div>

      {/* Footer */}
      <div className="sticky bottom-0 bg-background/95 backdrop-blur border-t border-border px-4 py-3 flex items-center justify-end gap-3">
        <Button variant="outline" size="sm" className="h-8 text-xs"
          onClick={() => router.push(backHref())} disabled={submitting}>
          Cancel
        </Button>
        <Button size="sm"
          className={cn('h-8 text-xs gap-1.5', 'bg-green-600 hover:bg-green-700 text-white')}
          disabled={!canAccept || loopAlreadyClosed || submitting || !latestBrokerAsk}
          onClick={handleConfirm}>
          <CheckCircle2 className="size-3.5" />
          {submitting ? 'Confirming…' : 'Confirm & Align'}
        </Button>
      </div>
    </div>
  );
}

export default function AcceptNegotiationRoute() {
  const { rfqId } = useParams<{ rfqId: string }>();
  return (
    <RfqBundleProvider rfqId={rfqId}>
      <AcceptNegotiationPage />
    </RfqBundleProvider>
  );
}
