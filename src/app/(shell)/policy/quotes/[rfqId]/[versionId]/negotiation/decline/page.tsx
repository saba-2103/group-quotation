'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { XCircle, ChevronLeft, AlertTriangle } from 'lucide-react';
import { useRfqBundle, RfqBundleProvider } from '@/context/RfqBundleContext';
import { useRole } from '@/hooks/useRole';
import { updateRfq } from '@/lib/api/quotation-client';
import { NegotiationParty, NegotiationKind } from '@/lib/types';
import type { NegotiationRound } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

function DeclineNegotiationPage() {
  const { rfqId, versionId } = useParams<{ rfqId: string; versionId: string }>();
  const router = useRouter();
  const { bundle, refetch } = useRfqBundle();
  const { userName } = useRole();
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!bundle) return null;

  const allRounds = bundle.negotiationLog ?? [];
  const versionRounds = allRounds.filter((r) => r.versionId === versionId);
  const activeVersion = bundle.quoteVersions.find((v) => v.id === versionId);
  const priceRun = bundle.actuaryPricing?.byVersion?.[versionId] ?? null;

  const loopAlreadyClosed = versionRounds.some(
    (r) => r.kind === NegotiationKind.ACCEPT || r.kind === NegotiationKind.DECLINE
  );

  function backHref() {
    return `/policy/quotes/${rfqId}/${versionId}?tab=negotiation`;
  }

  async function handleConfirm() {
    setSubmitting(true);
    setError('');
    try {
      const newRound: NegotiationRound = {
        roundNo: allRounds.length + 1,
        party: NegotiationParty.BROKER,
        kind: NegotiationKind.DECLINE,
        versionId,
        note: note.trim() || 'Broker declined — loop closed.',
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
          <XCircle className="size-4 text-destructive" />
          Close — Broker Declined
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

        {/* Version recap */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border/50">
            <h2 className="text-sm font-semibold">Version being closed</h2>
          </div>
          <div className="px-4 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Version</span>
              <span className="text-sm font-semibold">{activeVersion?.name ?? versionId}</span>
            </div>
            {priceRun && (
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Last priced premium</span>
                <span className="text-sm font-semibold tabular-nums">
                  ₹{priceRun.finalPremiumInclGst.toLocaleString('en-IN')}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Rounds on record</span>
              <span className="text-sm font-semibold">{versionRounds.length}</span>
            </div>
          </div>
        </div>

        {/* Consequence summary */}
        <div className="rounded-xl border border-red-200 bg-red-50/50 px-4 py-4 flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <XCircle className="size-4 text-destructive shrink-0" />
            <p className="text-sm font-semibold text-red-900">What happens when you confirm</p>
          </div>
          <ul className="text-[12px] text-red-800 space-y-1 pl-6 list-disc">
            <li>A <strong>DECLINE</strong> round is logged in the negotiation history</li>
            <li>The negotiation loop is <strong>closed</strong> — this version will not proceed to policy creation</li>
            <li>You can create a new version on the quote to restart terms</li>
          </ul>
        </div>

        {/* Optional note */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[11px] font-medium text-muted-foreground">Reason / note (optional)</label>
          <Textarea
            placeholder="e.g. Broker went with a competitor, premium too high for budget…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="resize-none text-sm min-h-[80px]"
          />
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
        <Button size="sm" variant="destructive"
          className="h-8 text-xs gap-1.5"
          disabled={loopAlreadyClosed || submitting}
          onClick={handleConfirm}>
          <XCircle className="size-3.5" />
          {submitting ? 'Closing…' : 'Confirm decline'}
        </Button>
      </div>
    </div>
  );
}

export default function DeclineNegotiationRoute() {
  const { rfqId } = useParams<{ rfqId: string }>();
  return (
    <RfqBundleProvider rfqId={rfqId}>
      <DeclineNegotiationPage />
    </RfqBundleProvider>
  );
}
