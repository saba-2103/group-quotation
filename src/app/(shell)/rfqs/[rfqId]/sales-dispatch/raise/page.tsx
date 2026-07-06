'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calculator, ShieldCheck, ChevronLeft, Send, AlertCircle,
} from 'lucide-react';
import { useRfqBundle } from '@/context/RfqBundleContext';
import { useHandoffStore } from '@/stores/handoffStore';
import { useRole } from '@/hooks/useRole';
import { canDispatch } from '@/lib/permissions';
import { updatePlan } from '@/lib/api/quotation-client';
import {
  HandoffKind, HandoffStatus, PlanHandoffStatus,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function localId() {
  return `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function RaiseSalesDispatchPage() {
  const router = useRouter();
  const { bundle, refetch } = useRfqBundle();
  const { role, salesLevel } = useRole();
  const { upsertTask } = useHandoffStore();

  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [planSearch, setPlanSearch] = useState('');  const [desk, setDesk] = useState<HandoffKind>(HandoffKind.ACTUARY);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!bundle) return null;

  const rfqId = bundle.rfqId;
  const canWrite = canDispatch(role, salesLevel);
  const l0Tip = 'Sales dispatch right required (L1+)';

  // All plans across all versions, filtered by search
  const planOptions = bundle.plans.map((plan) => {
    const version = bundle.quoteVersions.find((v) => v.id === plan.quoteVersionId);
    return {
      planId: plan.planId,
      planName: plan.name,
      versionId: plan.quoteVersionId,
      versionLabel: version?.name ?? plan.quoteVersionId,
      displayLabel: `${plan.name} · ${version?.name ?? plan.quoteVersionId}`,
    };
  });

  const filteredOptions = planSearch.trim()
    ? planOptions.filter((o) =>
        o.displayLabel.toLowerCase().includes(planSearch.toLowerCase())
      )
    : planOptions;

  const selectedOption = planOptions.find((o) => o.planId === selectedPlanId);

  async function handleSubmit() {
    if (!selectedOption || !canWrite || !bundle) return;
    setSubmitting(true);
    try {
      const slaHours = desk === HandoffKind.UW ? 24 : 48;
      const handoffStatus = desk === HandoffKind.UW
        ? PlanHandoffStatus.UW_REFERRED
        : PlanHandoffStatus.PRICING_REQUESTED;
      const finalNote = note.trim() || `Ad-hoc request: ${selectedOption.planName}`;

      upsertTask({
        taskId: localId(),
        rfqId,
        planId: selectedOption.planId,
        versionId: selectedOption.versionId,
        kind: desk,
        status: HandoffStatus.REQUESTED,
        reason: finalNote,
        note: finalNote,
        lives: bundle.members.length,
        slaHours,
        requestedAt: new Date().toISOString(),
      });

      void updatePlan(rfqId, selectedOption.planId, { handoffStatus });
      await refetch();
      router.push(`/rfqs/${rfqId}/sales-dispatch`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-6 p-6 max-w-[720px] mx-auto">

        {/* Back link */}
        <button
          type="button"
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit"
          onClick={() => router.push(`/rfqs/${rfqId}/sales-dispatch`)}
        >
          <ChevronLeft className="size-4" />
          Sales Dispatch
        </button>

        {/* Header */}
        <div>
          <h1 className="text-xl font-bold tracking-tight">Raise Request</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Send an ad-hoc pricing or UW request for any plan across this quote.
          </p>
        </div>

        {/* Form card */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-6 py-5 flex flex-col gap-6">

            {/* 1. Plan */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-semibold text-foreground">
                Plan <span className="text-destructive">*</span>
              </label>
              <p className="text-[11px] text-muted-foreground -mt-1">
                Select a plan from any quote version — pre-approved plans are also targetable.
              </p>
              <Input
                placeholder="Filter plans…"
                value={planSearch}
                onChange={(e) => setPlanSearch(e.target.value)}
                className="h-8 text-sm"
              />
              <Select value={selectedPlanId} onValueChange={setSelectedPlanId}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Choose a plan…" />
                </SelectTrigger>
                <SelectContent>
                  {filteredOptions.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-muted-foreground">No plans match your filter.</div>
                  ) : (
                    filteredOptions.map((opt) => (
                      <SelectItem key={opt.planId} value={opt.planId} className="text-sm">
                        {opt.displayLabel}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* 2. Send to */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-semibold text-foreground">
                Send to <span className="text-destructive">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                {([
                  {
                    kind: HandoffKind.ACTUARY,
                    icon: Calculator,
                    title: 'Actuarial',
                    description: 'Pricing · Rate card · SLA 48h',
                    accent: 'text-violet-600',
                    activeBorder: 'border-violet-300 bg-violet-50/60 ring-1 ring-violet-200',
                  },
                  {
                    kind: HandoffKind.UW,
                    icon: ShieldCheck,
                    title: 'Underwriting',
                    description: 'UW referral · Authority check · SLA 24h',
                    accent: 'text-orange-600',
                    activeBorder: 'border-orange-300 bg-orange-50/60 ring-1 ring-orange-200',
                  },
                ] as const).map(({ kind, icon: Icon, title, description, accent, activeBorder }) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setDesk(kind)}
                    className={cn(
                      'flex items-start gap-3 rounded-lg border px-4 py-3.5 text-left transition-all',
                      desk === kind
                        ? activeBorder
                        : 'border-border hover:border-border/80 hover:bg-muted/20'
                    )}
                  >
                    <Icon className={cn('size-4 mt-0.5 shrink-0', desk === kind ? accent : 'text-muted-foreground')} />
                    <div>
                      <p className={cn('text-sm font-semibold', desk === kind ? accent : 'text-foreground')}>
                        {title}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{description}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Note */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-semibold text-foreground">
                Note / requirement
                <span className="text-[11px] font-normal text-muted-foreground ml-1.5">(optional)</span>
              </label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 500))}
                placeholder="What do you need from the desk?"
                className="resize-none text-sm min-h-[96px]"
                maxLength={500}
              />
              <p className="text-[10px] text-muted-foreground text-right">{note.length} / 500</p>
            </div>

          </div>

          {/* Divider */}
          <div className="border-t border-border/50" />

          {/* Footer */}
          <div className="px-6 py-4 flex items-center justify-between gap-3 bg-muted/20">
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <AlertCircle className="size-3.5 shrink-0" />
              {selectedOption
                ? `Will be sent to ${desk === HandoffKind.ACTUARY ? 'Actuarial' : 'Underwriting'} · SLA ${desk === HandoffKind.ACTUARY ? '48h' : '24h'}`
                : 'Select a plan to send the request.'}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                onClick={() => router.push(`/rfqs/${rfqId}/sales-dispatch`)}
              >
                Cancel
              </Button>
              {canWrite ? (
                <Button
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  disabled={!selectedOption || submitting}
                  onClick={handleSubmit}
                >
                  <Send className="size-3" />
                  {submitting ? 'Sending…' : 'Send request'}
                </Button>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span>
                      <Button size="sm" className="h-8 text-xs gap-1.5" disabled>
                        <Send className="size-3" />
                        Send request
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{l0Tip}</TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>
        </div>

      </div>
    </TooltipProvider>
  );
}

