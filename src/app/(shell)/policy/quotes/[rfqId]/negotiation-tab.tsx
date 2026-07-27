'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Calculator,
  Send,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useRfqBundle } from '@/context/RfqBundleContext';
import { useEscalationStore } from '@/stores/escalationStore';
import { useHandoffStore } from '@/stores/handoffStore';
import { useRole } from '@/hooks/useRole';
import { canAcceptNegotiation } from '@/lib/permissions';
import { updateRfq } from '@/lib/api/quotation-client';
import {
  VersionStatus,
  NegotiationParty,
  NegotiationKind,
  EscalationKind,
  EscalationStatus,
  HandoffKind,
  HandoffStatus,
} from '@/lib/types';
import type { NegotiationRound } from '@/lib/types';

function fmtINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

function formatRoundDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short',
    hour: '2-digit', minute: '2-digit',
  });
}

const STATUS_CLS: Partial<Record<VersionStatus, string>> = {
  [VersionStatus.DRAFT]:          'bg-slate-100 text-slate-600 border-slate-200',
  [VersionStatus.SHARED]:         'bg-blue-50 text-blue-700 border-blue-200',
  [VersionStatus.SELECTED]:       'bg-amber-50 text-amber-700 border-amber-200',
  [VersionStatus.FROZEN]:         'bg-green-50 text-green-700 border-green-200',
  [VersionStatus.SENT_TO_CLIENT]: 'bg-blue-50 text-blue-700 border-blue-200',
};

export function NegotiationTabContent({ rfqId, versionId: initialVersionId }: { rfqId: string; versionId: string }) {
  const router = useRouter();
  const { bundle, refetch } = useRfqBundle();
  const { role, salesLevel, userName } = useRole();
  const { raise: raiseEscalation, getForVersion, getApprovedOverride } = useEscalationStore();
  const { upsertTask, getTasksForRfq } = useHandoffStore();

  const [activeVersionId, setActiveVersionId] = useState(initialVersionId);
  const [rightOpen, setRightOpen] = useState(true);
  const [composerNote, setComposerNote] = useState('');
  const [composerDiscount, setComposerDiscount] = useState('');
  const [composerPremium, setComposerPremium] = useState('');
  const [showComposerFields, setShowComposerFields] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loggedRepricingIds, setLoggedRepricingIds] = useState<Set<string>>(new Set());
  const threadEndRef = useRef<HTMLDivElement>(null);

  if (!bundle) return null;

  const b = bundle;
  const allRounds = b.negotiationLog ?? [];
  const activeVersion = b.quoteVersions.find(v => v.id === activeVersionId);
  const versionRounds = allRounds.filter(r => r.versionId === activeVersionId);
  const priceRun = b.actuaryPricing?.byVersion?.[activeVersionId] ?? null;
  const appetite = b.mphAppetite;
  const canAccept = canAcceptNegotiation(role, salesLevel);

  const latestBrokerAsk = versionRounds
    .filter(r => r.party === NegotiationParty.BROKER && r.kind === NegotiationKind.COUNTER)
    .at(-1) ?? null;

  const versionEscalations = getForVersion(rfqId, activeVersionId).filter(
    e => e.kind === EscalationKind.EXTRA_DISCOUNT
  );
  const override = versionEscalations.at(-1) ?? null;
  const approvedOverride = getApprovedOverride(rfqId, activeVersionId);

  const bufferPct = appetite?.maxDiscountPct ?? 0;
  const effectiveAuthority = Math.max(bufferPct, approvedOverride ? (approvedOverride.askedPct ?? 0) : 0);
  const latestAsk = latestBrokerAsk?.askDiscountPct ?? 0;
  const withinAuthority = latestBrokerAsk ? latestAsk <= effectiveAuthority : true;
  const loopOpen = !versionRounds.some(
    r => r.kind === NegotiationKind.ACCEPT || r.kind === NegotiationKind.DECLINE
  );
  const closedAccept = !loopOpen && versionRounds.some(r => r.kind === NegotiationKind.ACCEPT);

  const allTasks = getTasksForRfq(rfqId);
  const repricingTask = allTasks.find(
    t => t.versionId === activeVersionId && t.kind === HandoffKind.ACTUARY && t.status !== HandoffStatus.RETURNED
  ) ?? null;
  const repricingPublished = repricingTask?.status === HandoffStatus.PUBLISHED && !loggedRepricingIds.has(repricingTask.taskId);

  function negLocalId() {
    return `neg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  async function handleSend() {
    if (!composerDiscount.trim() && !composerPremium.trim() && !composerNote.trim()) return;
    setSubmitting(true);
    try {
      const newRound: NegotiationRound = {
        roundNo: allRounds.length + 1,
        party: NegotiationParty.BROKER,
        kind: NegotiationKind.COUNTER,
        versionId: activeVersionId,
        askDiscountPct: composerDiscount ? parseFloat(composerDiscount) : undefined,
        askPremium: composerPremium ? parseFloat(composerPremium) : undefined,
        note: composerNote || undefined,
        by: userName || 'Sales',
        at: new Date().toISOString(),
      };
      await updateRfq(rfqId, { negotiationLog: [...allRounds, newRound] });
      await refetch();
      setComposerDiscount(''); setComposerPremium(''); setComposerNote('');
      setShowComposerFields(false);
      setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    } finally {
      setSubmitting(false);
    }
  }

  function handleReferToActuary() {
    upsertTask({
      taskId: negLocalId(),
      rfqId,
      planId: 'NEG-REPRICE',
      versionId: activeVersionId,
      kind: HandoffKind.ACTUARY,
      status: HandoffStatus.REQUESTED,
      reason: `Negotiation repricing — broker asking ${latestAsk}% / ${latestBrokerAsk?.askPremium ?? '—'}`,
      note: 'Negotiation repricing referral',
      lives: b.censusSummary?.totalLives ?? 0,
      slaHours: 48,
      requestedAt: new Date().toISOString(),
    });
  }

  function handleRequestOverride() {
    raiseEscalation({
      kind: EscalationKind.EXTRA_DISCOUNT,
      rfqId,
      versionId: activeVersionId,
      subject: `Override requested for ${latestAsk}% discount on ${activeVersion?.name ?? activeVersionId}`,
      askedPct: latestAsk,
      bufferPct,
      requestedBy: userName || 'Sales',
      requestedAt: new Date().toISOString(),
    });
  }

  async function handleLogRepricingAsCounter() {
    if (!repricingTask || !loopOpen) return;
    setSubmitting(true);
    try {
      const newRound: NegotiationRound = {
        roundNo: allRounds.length + 1,
        party: NegotiationParty.INSURER,
        kind: NegotiationKind.COUNTER,
        versionId: activeVersionId,
        askDiscountPct: repricingTask.publishedDiscountPct,
        askPremium: repricingTask.publishedPremium,
        note: `Actuary repriced — ${repricingTask.publishedNote ?? ''}`,
        by: userName || 'Sales',
        at: new Date().toISOString(),
      };
      await updateRfq(rfqId, { negotiationLog: [...allRounds, newRound] });
      setLoggedRepricingIds(prev => new Set([...prev, repricingTask.taskId]));
      await refetch();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden h-full">

      {/* ── Left rail: version list ──────────────────────────────────────── */}
      <div className="w-44 shrink-0 border-r border-border/40 flex flex-col overflow-hidden bg-muted/10">
        <div className="px-3 py-2.5 border-b border-border/40">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Versions</p>
        </div>
        <div className="flex-1 overflow-y-auto py-1">
          {[...b.quoteVersions].sort((a, bv) => bv.versionNo - a.versionNo).map(v => {
            const vRounds = allRounds.filter(r => r.versionId === v.id);
            const isActive = v.id === activeVersionId;
            const isLoop = !vRounds.some(r => r.kind === NegotiationKind.ACCEPT || r.kind === NegotiationKind.DECLINE);
            const statusCls = STATUS_CLS[v.status] ?? 'bg-muted text-muted-foreground border-border';
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setActiveVersionId(v.id)}
                className={cn(
                  'w-full px-3 py-2.5 text-left flex flex-col gap-0.5 transition-colors border-l-2',
                  isActive ? 'bg-background border-l-primary' : 'border-l-transparent hover:bg-background/60',
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-foreground">V{v.versionNo}</span>
                  <span className={cn('text-[8px] font-semibold border rounded-full px-1.5 py-0.5 uppercase tracking-wide leading-none', statusCls)}>
                    {v.status}
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground truncate leading-snug">{v.name}</p>
                {vRounds.length > 0 ? (
                  <p className="text-[9px] text-muted-foreground/60 tabular-nums">
                    {vRounds.length} round{vRounds.length !== 1 ? 's' : ''} · {isLoop ? 'open' : (vRounds.some(r => r.kind === NegotiationKind.ACCEPT) ? 'aligned ✓' : 'declined ✗')}
                  </p>
                ) : (
                  <p className="text-[9px] text-muted-foreground/40 italic">no rounds</p>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Centre: chat thread ──────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Thread header */}
        <div className="shrink-0 border-b border-border/40 px-4 py-2.5 flex items-center justify-between gap-3 bg-background">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">{activeVersion?.name ?? '—'}</p>
            <p className="text-[10px] text-muted-foreground">
              {versionRounds.length} round{versionRounds.length !== 1 ? 's' : ''} · {loopOpen ? 'open' : (closedAccept ? '✓ aligned' : '✗ declined')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRightOpen(p => !p)}
            className="shrink-0 p-1 rounded hover:bg-muted/40 text-muted-foreground transition-colors"
          >
            {rightOpen ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
          </button>
        </div>

        {/* Repricing banner */}
        {repricingPublished && repricingTask && loopOpen && (
          <div className="shrink-0 border-b border-teal-200 bg-teal-50/60 px-4 py-2 flex items-center justify-between gap-3">
            <p className="text-[11px] text-teal-800 font-medium">
              Actuary repriced {repricingTask.publishedPremium != null ? `— ${fmtINR(repricingTask.publishedPremium)}` : ''}
              {repricingTask.publishedDiscountPct != null ? ` / ${repricingTask.publishedDiscountPct}% disc.` : ''}
            </p>
            <Button size="sm" variant="outline" className="h-6 text-[10px] border-teal-300 text-teal-700 hover:bg-teal-100 shrink-0 px-2"
              disabled={submitting} onClick={handleLogRepricingAsCounter}>
              Log as counter
            </Button>
          </div>
        )}

        {/* Thread messages */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 flex flex-col gap-3">
          {versionRounds.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-12">
              <div className="size-12 rounded-full bg-muted/40 flex items-center justify-center">
                <Send className="size-5 text-muted-foreground/40" />
              </div>
              <p className="text-sm font-medium text-muted-foreground">No rounds yet</p>
              <p className="text-xs text-muted-foreground/60">Log the broker&apos;s first counter below.</p>
            </div>
          ) : (
            [...versionRounds].sort((a, bv) => a.roundNo - bv.roundNo).map((r) => {
              const isBroker = r.party === NegotiationParty.BROKER;
              const isAccept = r.kind === NegotiationKind.ACCEPT;
              const isDecline = r.kind === NegotiationKind.DECLINE;

              if (isAccept || isDecline) {
                return (
                  <div key={r.roundNo} className="flex items-center justify-center">
                    <div className={cn(
                      'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border',
                      isAccept ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200',
                    )}>
                      {isAccept ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}
                      {isAccept ? 'Broker aligned ✓' : 'Broker declined ✗'}
                      <span className="text-[9px] font-normal opacity-60 ml-1">{formatRoundDate(r.at)}</span>
                    </div>
                  </div>
                );
              }

              return (
                <div key={r.roundNo} className={cn('flex gap-2', isBroker ? 'justify-start' : 'justify-end')}>
                  {isBroker && (
                    <div className="size-7 rounded-full bg-sky-100 flex items-center justify-center text-[9px] font-bold text-sky-700 shrink-0 mt-0.5">BR</div>
                  )}
                  <div className={cn(
                    'max-w-[70%] flex flex-col gap-1 rounded-2xl px-3.5 py-2.5',
                    isBroker ? 'bg-sky-50 border border-sky-200/70 rounded-tl-sm' : 'bg-foreground/5 border border-border/40 rounded-tr-sm',
                  )}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={cn('text-[10px] font-bold uppercase tracking-wide', isBroker ? 'text-sky-700' : 'text-slate-600')}>
                        {isBroker ? 'Broker' : 'Insurer'}
                      </span>
                      {r.askDiscountPct !== undefined && (
                        <span className={cn('text-sm font-black tabular-nums', isBroker ? 'text-sky-800' : 'text-foreground')}>
                          {r.askDiscountPct}% off
                        </span>
                      )}
                      {r.askPremium !== undefined && (
                        <span className={cn('text-[11px] tabular-nums font-semibold', isBroker ? 'text-sky-700' : 'text-foreground')}>
                          ₹{r.askPremium.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>
                    {r.note && <p className="text-[12px] text-muted-foreground leading-snug italic">&ldquo;{r.note}&rdquo;</p>}
                    <p className="text-[9px] text-muted-foreground/50 text-right">{r.by} · {formatRoundDate(r.at)}</p>
                  </div>
                  {!isBroker && (
                    <div className="size-7 rounded-full bg-slate-200 flex items-center justify-center text-[9px] font-bold text-slate-700 shrink-0 mt-0.5">INS</div>
                  )}
                </div>
              );
            })
          )}
          <div ref={threadEndRef} />
        </div>

        {/* Composer */}
        {loopOpen ? (
          <div className="shrink-0 border-t border-border/40 bg-background px-3 py-3 flex flex-col gap-2">
            {showComposerFields && (
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" min="0" max="100" step="0.1" placeholder="Discount % ask"
                  value={composerDiscount} onChange={e => setComposerDiscount(e.target.value)} className="h-8 text-sm" />
                <Input type="number" min="0" step="1000" placeholder="Target premium (₹)"
                  value={composerPremium} onChange={e => setComposerPremium(e.target.value)} className="h-8 text-sm" />
              </div>
            )}
            <div className="flex items-end gap-2">
              <button type="button" className="text-[11px] text-muted-foreground hover:text-foreground transition-colors shrink-0 pb-2"
                onClick={() => setShowComposerFields(p => !p)}>
                {showComposerFields ? '−' : '+'}
              </button>
              <Textarea
                placeholder="Log broker counter or note…  (Enter to send)"
                value={composerNote}
                onChange={e => setComposerNote(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                className="flex-1 resize-none text-sm min-h-[38px] max-h-[80px] py-2 px-3"
                rows={1}
              />
              <Button size="icon" className="size-9 shrink-0"
                disabled={submitting || (!composerDiscount && !composerPremium && !composerNote.trim())}
                onClick={handleSend}>
                <Send className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="shrink-0 border-t border-border/40 bg-muted/10 px-4 py-2.5 text-center">
            <p className="text-[11px] text-muted-foreground">
              {closedAccept ? '✓ Aligned — freeze the version to proceed.' : '✗ Closed — broker declined.'}
            </p>
          </div>
        )}
      </div>

      {/* ── Right sidebar: context + actions ────────────────────────────── */}
      {rightOpen && (
        <div className="w-56 shrink-0 border-l border-border/40 flex flex-col overflow-hidden bg-background">
          <div className="flex-1 overflow-y-auto divide-y divide-border/40">

            {/* Version context */}
            <div className="px-4 py-3 flex flex-col gap-1">
              <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Version</p>
              <p className="text-sm font-semibold text-foreground leading-snug">{activeVersion?.name ?? '—'}</p>
              <p className="text-[11px] text-muted-foreground">
                {priceRun
                  ? <>{fmtINR(priceRun.finalPremiumInclGst)} · {(priceRun.modelFactor * 100).toFixed(1)}% LR</>
                  : <span className="italic">Not priced yet</span>}
              </p>
            </div>

            {/* Headroom gauge */}
            <div className="px-4 py-3 flex flex-col gap-2">
              <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Headroom</p>
              {latestBrokerAsk ? (
                <>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">Broker asks</span>
                    <span className={cn('font-bold tabular-nums', withinAuthority ? 'text-sky-700' : 'text-destructive')}>{latestAsk}%</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">Your authority</span>
                    <span className="font-bold tabular-nums">{effectiveAuthority}%</span>
                  </div>
                  {(() => {
                    const scale = Math.max(latestAsk, effectiveAuthority, bufferPct) * 1.4 || 1;
                    return (
                      <div className="relative h-2 rounded-full bg-muted overflow-hidden">
                        <div className="absolute left-0 top-0 h-full rounded-l-full bg-green-200" style={{ width: `${Math.min((bufferPct / scale) * 100, 100)}%` }} />
                        <div className="absolute top-0 h-full w-0.5 bg-green-600" style={{ left: `${Math.min((effectiveAuthority / scale) * 100, 100)}%` }} />
                        <div className={cn('absolute top-0 h-full w-0.5', withinAuthority ? 'bg-sky-500' : 'bg-destructive')} style={{ left: `${Math.min((latestAsk / scale) * 100, 100)}%` }} />
                      </div>
                    );
                  })()}
                  <p className={cn('text-[10px] font-semibold', withinAuthority ? 'text-green-700' : 'text-destructive')}>
                    {withinAuthority ? `✓ ${effectiveAuthority - latestAsk} pts to spare` : `✗ Over by ${latestAsk - effectiveAuthority} pts`}
                  </p>
                </>
              ) : (
                <p className="text-[11px] text-muted-foreground italic">No broker ask yet</p>
              )}
            </div>

            {/* Actions */}
            {loopOpen && (
              <div className="px-3 py-3 flex flex-col gap-2">
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground px-1">Actions</p>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="w-full">
                        <Button size="sm" className="w-full h-8 text-xs gap-1.5 justify-start"
                          disabled={!canAccept || !latestBrokerAsk || latestAsk > effectiveAuthority}
                          onClick={() => router.push(`/policy/quotes/${rfqId}/${activeVersionId}/negotiation/accept`)}>
                          <CheckCircle2 className="size-3.5" /> Accept &amp; align
                        </Button>
                      </span>
                    </TooltipTrigger>
                    {!canAccept
                      ? <TooltipContent>Requires L2+ right</TooltipContent>
                      : !latestBrokerAsk ? <TooltipContent>No broker ask yet</TooltipContent>
                      : latestAsk > effectiveAuthority ? <TooltipContent>Ask exceeds authority — escalate first</TooltipContent>
                      : null}
                  </Tooltip>
                </TooltipProvider>
                <Button size="sm" variant="outline"
                  className="w-full h-8 text-xs gap-1.5 justify-start text-destructive border-destructive/30 hover:bg-destructive/5"
                  onClick={() => router.push(`/policy/quotes/${rfqId}/${activeVersionId}/negotiation/decline`)}>
                  <XCircle className="size-3.5" /> Broker declined
                </Button>
                {latestBrokerAsk && !withinAuthority && (
                  <>
                    {(!override || override.status === EscalationStatus.REJECTED) && (
                      <Button size="sm" variant="outline" className="w-full h-8 text-xs gap-1.5 justify-start"
                        onClick={handleRequestOverride}>
                        <ShieldCheck className="size-3.5" /> Request override
                      </Button>
                    )}
                    {override?.status === EscalationStatus.PENDING && (
                      <p className="text-[10px] text-amber-600 px-1">Override pending…</p>
                    )}
                    {!repricingTask && (
                      <Button size="sm" variant="outline" className="w-full h-8 text-xs gap-1.5 justify-start"
                        onClick={handleReferToActuary}>
                        <Calculator className="size-3.5" /> Refer to actuary
                      </Button>
                    )}
                    {repricingTask && repricingTask.status !== HandoffStatus.PUBLISHED && (
                      <p className="text-[10px] text-teal-700 px-1">Repricing referral open…</p>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Appetite */}
            <div className="px-4 py-3 flex flex-col gap-1.5">
              <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Appetite</p>
              {appetite ? (
                <>
                  <p className="text-[11px] text-foreground font-medium">{appetite.category}</p>
                  <p className="text-[10px] text-muted-foreground">{appetite.uwAuthorityBand.replace(/_/g, ' ')} · max {bufferPct}%</p>
                  {approvedOverride && (
                    <p className="text-[10px] text-green-700">Override: +{approvedOverride.askedPct}% granted</p>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5">
                  <AlertTriangle className="size-3 text-amber-600 shrink-0" />
                  <p className="text-[10px] text-amber-700">No appetite — all asks need escalation</p>
                </div>
              )}
            </div>

            {/* Open version link */}
            <div className="px-3 py-3">
              <Button size="sm" variant="outline" className="w-full h-8 text-xs gap-1.5"
                onClick={() => router.push(`/policy/quotes/${rfqId}/${activeVersionId}`)}>
                <ArrowRight className="size-3.5" /> Open version
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
