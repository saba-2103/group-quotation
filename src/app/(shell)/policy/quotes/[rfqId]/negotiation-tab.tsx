'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2, XCircle, ShieldCheck, Calculator, Send, Plus, Trash2,
  RotateCcw, FileText, Lock, ArrowRight, FlaskConical,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useRfqBundle } from '@/context/RfqBundleContext';
import { useRole } from '@/hooks/useRole';
import { useHandoffStore } from '@/stores/handoffStore';
import { VersionStatus, HandoffKind, HandoffStatus } from '@/lib/types';

// ── Types ─────────────────────────────────────────────────────────────────────

type RoleMode = 'SALES' | 'UW' | 'ACTUARY';
type AskStatus = 'open' | 'pending' | 'approved' | 'rejected';
type UwOutcome = 'APPROVED' | 'APPROVED_WITH_MODIFICATIONS' | 'COUNTER_VERSION' | 'REJECTED';

interface UwAsk {
  id: string; text: string; priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: AskStatus; note: string;
  uwResponse?: {
    respondedAt: string; respondedBy: string; outcome: UwOutcome;
    rateChanges?: { plan: string; field: string; from: string; to: string }[];
    comment?: string;
  };
}
interface TcAsk { id: string; text: string; priority: 'LOW' | 'MEDIUM' | 'HIGH'; status: 'open' | 'approved' | 'rejected'; }
interface UwDraft { outcome: UwOutcome; comment: string; rateChanges: { plan: string; field: string; from: string; to: string }[]; }

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtINR(n: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
}
function uid() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`; }

const PRIO_CLS = { LOW: 'bg-slate-100 text-slate-600', MEDIUM: 'bg-amber-50 text-amber-700', HIGH: 'bg-red-50 text-red-700' };
const STATUS_BADGE: Record<AskStatus, string> = {
  open:     'bg-muted text-muted-foreground border-border',
  pending:  'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
};
const VER_STYLE: Partial<Record<VersionStatus, { border: string; badge: string }>> = {
  [VersionStatus.FROZEN]:        { border: 'border-l-emerald-400', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  [VersionStatus.SHARED]:        { border: 'border-l-amber-400',   badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  [VersionStatus.SENT_TO_CLIENT]:{ border: 'border-l-blue-400',    badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.SELECTED]:      { border: 'border-l-amber-400',   badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  [VersionStatus.DRAFT]:         { border: 'border-l-border',      badge: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const OUTCOME_LABEL: Record<UwOutcome, string> = {
  APPROVED: 'Approve as-is',
  APPROVED_WITH_MODIFICATIONS: 'Approve w/ changes',
  COUNTER_VERSION: 'Counter version',
  REJECTED: 'Reject',
};
const OUTCOME_HINT: Record<UwOutcome, string> = {
  APPROVED: 'Freezes this version as sent. Sales can dispatch to client.',
  APPROVED_WITH_MODIFICATIONS: 'UW tweaks rates then freezes. Sales must accept modifications before send.',
  COUNTER_VERSION: 'Creates a new UW-authored version with UW rates. Original stays as-is.',
  REJECTED: 'Marks version rejected — Sales must rework and resend.',
};
const OUTCOME_CLS: Record<UwOutcome, string> = {
  APPROVED: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  APPROVED_WITH_MODIFICATIONS: 'bg-violet-50 border-violet-200 text-violet-700',
  COUNTER_VERSION: 'bg-blue-50 border-blue-200 text-blue-700',
  REJECTED: 'bg-red-50 border-red-200 text-red-700',
};
type CentreTab = 'uw' | 'actuary' | 'deviations';

// ── Main export ───────────────────────────────────────────────────────────────

export function NegotiationTabContent({ rfqId, versionId: initialVersionId }: { rfqId: string; versionId: string }) {
  const router = useRouter();
  const { bundle } = useRfqBundle();
  const { upsertTask, getTasksForRfq } = useHandoffStore();

  const { role } = useRole();
  const activeRole: RoleMode =
    role === 'ACTUARY' || role === 'ACTUARIAL' ? 'ACTUARY' :
    role === 'UNDERWRITER' || role === 'UW_MANAGER' ? 'UW' :
    'SALES';
  const [activeVersionId, setActiveVersionId] = useState(initialVersionId);
  const [centreTab, setCentreTab]             = useState<CentreTab>('uw');

  // UW ask state (per version)
  const [uwAsksMap, setUwAsksMap]   = useState<Record<string, UwAsk[]>>({});
  const [newAskMap, setNewAskMap]   = useState<Record<string, { text: string; priority: 'LOW'|'MEDIUM'|'HIGH' }>>({});
  // Per-ask UW response drafts
  const [uwDraftMap, setUwDraftMap] = useState<Record<string, UwDraft>>({});

  // Actuary publish draft
  const [actuaryDraft, setActuaryDraft] = useState({ premium: '', discountPct: '', note: '' });

  // Quote-wide T&C
  const [tcAsks, setTcAsks]             = useState<TcAsk[]>([]);
  const [tcNewText, setTcNewText]       = useState('');
  const [tcPriority, setTcPriority]     = useState<'LOW'|'MEDIUM'|'HIGH'>('LOW');
  const [coveringNote, setCoveringNote] = useState('');

  if (!bundle) return null;
  const b = bundle;
  const allTasks = getTasksForRfq(rfqId);
  const sortedVersions = [...b.quoteVersions].sort((a, bv) => bv.versionNo - a.versionNo);
  const activeVersion  = b.quoteVersions.find(v => v.id === activeVersionId);
  const vPriceRun      = b.actuaryPricing?.byVersion?.[activeVersionId] ?? null;
  const vPlans         = (b.plans ?? []).filter(p => p.quoteVersionId === activeVersionId);
  const vUwAsks        = uwAsksMap[activeVersionId] ?? [];
  const repricingTask  = allTasks.find(t => t.versionId === activeVersionId && t.kind === HandoffKind.ACTUARY && t.status !== HandoffStatus.RETURNED) ?? null;

  const frozenCount    = b.quoteVersions.filter(v => v.status === VersionStatus.FROZEN).length;
  const openAskCount   = Object.values(uwAsksMap).flat().filter(a => a.status === 'open').length + tcAsks.filter(a => a.status === 'open').length;
  const inReviewCount  = Object.values(uwAsksMap).flat().filter(a => a.status === 'pending').length;

  // ── UW ask helpers ─────────────────────────────────────────────────────────

  function addUwAsk(vId: string) {
    const na = newAskMap[vId] ?? { text: '', priority: 'LOW' as const };
    if (!na.text.trim()) return;
    setUwAsksMap(prev => ({ ...prev, [vId]: [...(prev[vId] ?? []), { id: uid(), text: na.text.trim(), priority: na.priority, status: 'open', note: '' }] }));
    setNewAskMap(prev => ({ ...prev, [vId]: { text: '', priority: 'LOW' } }));
  }
  function updateUwAsk(vId: string, id: string, patch: Partial<UwAsk>) {
    setUwAsksMap(prev => ({ ...prev, [vId]: (prev[vId] ?? []).map(a => a.id === id ? { ...a, ...patch } : a) }));
  }
  function removeUwAsk(vId: string, id: string) {
    setUwAsksMap(prev => ({ ...prev, [vId]: (prev[vId] ?? []).filter(a => a.id !== id) }));
  }
  function sendToUw(vId: string) {
    setUwAsksMap(prev => ({ ...prev, [vId]: (prev[vId] ?? []).map(a => a.status === 'open' ? { ...a, status: 'pending' as const } : a) }));
  }
  function getUwDraft(id: string): UwDraft {
    return uwDraftMap[id] ?? { outcome: 'APPROVED', comment: '', rateChanges: [] };
  }
  function setUwDraft(id: string, patch: Partial<UwDraft>) {
    setUwDraftMap(prev => ({ ...prev, [id]: { ...getUwDraft(id), ...patch } }));
  }
  function submitUwResponse(vId: string, askId: string) {
    const draft = getUwDraft(askId);
    updateUwAsk(vId, askId, {
      status: draft.outcome === 'REJECTED' ? 'rejected' : 'approved',
      uwResponse: {
        respondedAt: new Date().toISOString(),
        respondedBy: 'Priya Krishnan (UW)',
        outcome: draft.outcome,
        comment: draft.comment || undefined,
        rateChanges: draft.outcome === 'APPROVED_WITH_MODIFICATIONS' ? draft.rateChanges : undefined,
      },
    });
    setUwDraftMap(prev => { const n = { ...prev }; delete n[askId]; return n; });
  }
  function addRateChangeRow(askId: string) {
    const draft = getUwDraft(askId);
    setUwDraft(askId, { rateChanges: [...draft.rateChanges, { plan: '', field: 'RATE', from: '', to: '' }] });
  }
  function updateRateChangeRow(askId: string, idx: number, patch: Partial<{ plan: string; field: string; from: string; to: string }>) {
    const draft = getUwDraft(askId);
    setUwDraft(askId, { rateChanges: draft.rateChanges.map((r, i) => i === idx ? { ...r, ...patch } : r) });
  }
  function removeRateChangeRow(askId: string, idx: number) {
    const draft = getUwDraft(askId);
    setUwDraft(askId, { rateChanges: draft.rateChanges.filter((_, i) => i !== idx) });
  }

  // ── Actuary publish ────────────────────────────────────────────────────────

  function publishActuaryPosition() {
    if (!repricingTask) return;
    const premium = parseFloat(actuaryDraft.premium.replace(/,/g, '')) || undefined;
    const discountPct = parseFloat(actuaryDraft.discountPct) || undefined;
    upsertTask({ ...repricingTask, status: HandoffStatus.PUBLISHED, publishedPremium: premium, publishedDiscountPct: discountPct, publishedNote: actuaryDraft.note || undefined, publishedAt: new Date().toISOString() });
    setActuaryDraft({ premium: '', discountPct: '', note: '' });
  }

  const newAsk = newAskMap[activeVersionId] ?? { text: '', priority: 'LOW' as const };
  const vStyle = VER_STYLE[activeVersion?.status ?? VersionStatus.DRAFT] ?? VER_STYLE[VersionStatus.DRAFT]!;
  const pendingAsks = vUwAsks.filter(a => a.status === 'pending');
  return (
    <div className="flex flex-1 min-h-0 overflow-hidden h-full flex-col">

      {/* ── THREE-PANEL BODY ───────────────────────────────────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* LEFT RAIL */}
        <div className="w-56 shrink-0 border-r border-border/40 flex flex-col overflow-hidden">
          <div className="flex items-center px-4 h-[46px] shrink-0 border-b border-border/40">
            <h3 className="text-sm font-semibold text-foreground">Versions</h3>
          </div>
          <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
            {sortedVersions.map(v => {
              const isActive = v.id === activeVersionId;
              const vAsks = uwAsksMap[v.id] ?? [];
              const vPlans = (b.plans ?? []).filter((p: { quoteVersionId: string; name: string }) => p.quoteVersionId === v.id);
              const priceEntry = b.actuaryPricing?.byVersion?.[v.id] ?? null;
              const isFrozen = v.status === VersionStatus.FROZEN;
              const statusMeta: Record<string, { label: string; cls: string }> = {
                [VersionStatus.FROZEN]:            { label: 'Active',          cls: 'bg-emerald-600 text-white' },
                [VersionStatus.DRAFT]:             { label: 'Draft',           cls: 'bg-neutral-600 text-white' },
                [VersionStatus.UW_REFERRED]:       { label: 'UW Referred',     cls: 'bg-amber-500 text-white' },
                [VersionStatus.PRICING_REQUESTED]: { label: 'Pricing Req.',    cls: 'bg-amber-500 text-white' },
                [VersionStatus.SHARED]:            { label: 'Sent to Client',  cls: 'bg-blue-600 text-white' },
                [VersionStatus.SENT_TO_CLIENT]:    { label: 'Sent to Client',  cls: 'bg-blue-600 text-white' },
                [VersionStatus.SELECTED]:          { label: 'Selected',        cls: 'bg-amber-500 text-white' },
                [VersionStatus.ARCHIVED]:          { label: 'Archived',        cls: 'bg-gray-400 text-white' },
              };
              const meta = statusMeta[v.status] ?? { label: v.status, cls: 'bg-muted text-muted-foreground' };
              const visiblePlans = vPlans.slice(0, 3);
              const overflow = vPlans.length - 3;
              const openAsks = vAsks.filter(a => a.status === 'open').length;
              const pendingAsks = vAsks.filter(a => a.status === 'pending').length;
              return (
                <div key={v.id}
                  className={cn('rounded-xl border overflow-hidden flex flex-col shrink-0 cursor-pointer transition-shadow hover:shadow-sm',
                    isActive ? 'bg-accent border-border' : 'bg-card border-border')}
                  onClick={() => { setActiveVersionId(v.id); setCentreTab('uw'); }}
                >
                  <div className="px-2 pt-2">
                    <div className="flex items-center justify-between px-1 pt-1 pb-0.5">
                      <span className={cn('inline-flex items-center justify-center px-2 py-0.5 rounded-lg text-[11px] font-semibold',
                        isActive ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground')}>
                        V{v.versionNo}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={cn('inline-flex items-center justify-center px-2 py-0.5 rounded-lg text-[11px] font-semibold', meta.cls)}>
                          {meta.label}
                        </span>
                        {isFrozen && <Lock className="size-3 text-violet-500 shrink-0" />}
                      </div>
                    </div>
                    <div className="flex flex-col gap-0.5 px-1 py-2">
                      <p className="text-sm font-semibold text-foreground leading-tight truncate">{v.name}</p>
                      {(openAsks > 0 || pendingAsks > 0) && (
                        <p className="text-[10px] text-muted-foreground tabular-nums">
                          {openAsks > 0 && <span>{openAsks} open</span>}
                          {openAsks > 0 && pendingAsks > 0 && ' · '}
                          {pendingAsks > 0 && <span>{pendingAsks} pending</span>}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="border-t border-border/40 mx-2" />
                  <div className="flex flex-col gap-2 p-3">
                    <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Pricing</p>
                    {priceEntry ? (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground">Premium (GST)</span>
                          <span className="text-xs font-semibold text-foreground tabular-nums">{fmtINR(priceEntry.finalPremiumInclGst)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground">Loss ratio</span>
                          <span className="text-xs font-semibold text-foreground tabular-nums">{(priceEntry.modelFactor * 100).toFixed(1)}%</span>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground italic">Not priced yet</p>
                    )}
                  </div>
                  <div className="border-t border-border/40 mx-2" />
                  <div className="flex flex-col gap-2 p-3">
                    <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Plans</p>
                    {visiblePlans.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">No plans yet</p>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {visiblePlans.map((p: { name: string }) => (
                          <span key={p.name} className="text-[11px] border border-border rounded-lg px-2 py-0.5 truncate max-w-full">{p.name}</span>
                        ))}
                        {overflow > 0 && <span className="text-[11px] text-muted-foreground px-1 py-0.5">+{overflow}</span>}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* CENTRE */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">

          {/* Version context header */}
          <div className="shrink-0 border-b border-border/40 px-4 py-2.5 bg-background flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className={cn('text-[9px] font-bold border rounded-full px-1.5 py-0.5 uppercase tracking-wide shrink-0', vStyle.badge)}>V{activeVersion?.versionNo}</span>
                <p className="text-sm font-semibold text-foreground truncate">{activeVersion?.name ?? '—'}</p>
              </div>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {vPriceRun ? <>{fmtINR(vPriceRun.finalPremiumInclGst)} · {(vPriceRun.modelFactor * 100).toFixed(1)}% LR</> : <span className="italic">Not priced yet</span>}
                {vPlans.length > 0 && <> · {vPlans.length} plan{vPlans.length !== 1 ? 's' : ''}</>}
              </p>
            </div>
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1 shrink-0"
              onClick={() => router.push(`/policy/quotes/${rfqId}/${activeVersionId}`)}>
              Open <ArrowRight className="size-3" />
            </Button>
          </div>

          {/* Sub-tab strip */}
          <div className="shrink-0 border-b border-border/40 px-4 py-2">
            <div className="flex items-center bg-muted rounded-xl p-1 w-fit">
              {([
                { key: 'uw' as CentreTab, label: 'Underwriting', count: vUwAsks.length },
                { key: 'actuary' as CentreTab, label: 'Actuary / Pricing', count: 0 },
                { key: 'deviations' as CentreTab, label: 'Rate Deviations', count: vUwAsks.filter(a => a.uwResponse?.rateChanges?.length).length },
              ]).map(tab => (
                <button key={tab.key} type="button" onClick={() => setCentreTab(tab.key)}
                  className={cn('flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-sm font-medium transition-all whitespace-nowrap',
                    centreTab === tab.key ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                  {tab.label}
                  {tab.count > 0 && <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-muted text-muted-foreground text-[9px] font-bold">{tab.count}</span>}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto">

            {/* ══ UW ASKS TAB ══════════════════════════════════════════════════ */}
            {centreTab === 'uw' && (
              <div className="px-5 py-4 flex flex-col gap-4">

                {/* ── SALES VIEW ── */}
                {activeRole === 'SALES' && (<>
                  <p className="text-[11px] text-muted-foreground">Add version-level deviations, waivers and T&C asks to send to Underwriting.</p>
                  <div className="flex gap-2">
                    <Input placeholder="e.g. Waive actively-at-work · FCL override · 90-day suicide clause…"
                      value={newAsk.text} onChange={e => setNewAskMap(prev => ({ ...prev, [activeVersionId]: { ...newAsk, text: e.target.value } }))}
                      onKeyDown={e => { if (e.key === 'Enter') addUwAsk(activeVersionId); }} className="flex-1 h-8 text-sm" />
                    <select value={newAsk.priority}
                      onChange={e => setNewAskMap(prev => ({ ...prev, [activeVersionId]: { ...newAsk, priority: e.target.value as 'LOW'|'MEDIUM'|'HIGH' } }))}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring/30">
                      <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
                    </select>
                    <Button size="sm" className="h-8 gap-1" onClick={() => addUwAsk(activeVersionId)} disabled={!newAsk.text.trim()}>
                      <Plus className="size-3" /> Add
                    </Button>
                  </div>
                  {vUwAsks.length === 0
                    ? <p className="text-[11px] text-muted-foreground/50 italic">No UW asks yet.</p>
                    : <div className="flex flex-col gap-2">
                        {vUwAsks.map(ask => (
                          <div key={ask.id} className="rounded-xl border border-border bg-background overflow-hidden">
                            <div className="px-3 py-2.5 flex items-start gap-2 flex-wrap">
                              <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0', PRIO_CLS[ask.priority])}>{ask.priority}</span>
                              <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase shrink-0', STATUS_BADGE[ask.status])}>{ask.status}</span>
                              <p className="text-[12px] font-medium text-foreground flex-1 min-w-0">{ask.text}</p>
                              {ask.status === 'open' && <button type="button" onClick={() => removeUwAsk(activeVersionId, ask.id)} className="text-muted-foreground/30 hover:text-destructive shrink-0"><Trash2 className="size-3.5" /></button>}
                            </div>
                            {ask.status === 'open' && (
                              <div className="px-3 pb-2.5">
                                <Textarea placeholder="Note to UW (required to send)…" value={ask.note}
                                  onChange={e => updateUwAsk(activeVersionId, ask.id, { note: e.target.value })}
                                  className="resize-none text-xs min-h-[40px]" />
                              </div>
                            )}
                            {ask.uwResponse && (
                              <div className={cn('border-t px-3 py-2.5 flex flex-col gap-2', OUTCOME_CLS[ask.uwResponse.outcome].replace('text-', 'border-').split(' ')[0] + '/30 bg-opacity-30',
                                ask.uwResponse.outcome === 'APPROVED' ? 'bg-emerald-50/50 border-emerald-200' :
                                ask.uwResponse.outcome === 'REJECTED' ? 'bg-red-50/50 border-red-200' : 'bg-violet-50/50 border-violet-200')}>
                                <div className="flex items-center gap-2">
                                  <RotateCcw className="size-3 text-muted-foreground shrink-0" />
                                  <p className="text-[11px] font-bold uppercase tracking-wide">UW · {OUTCOME_LABEL[ask.uwResponse.outcome]}</p>
                                  <span className="text-[10px] text-muted-foreground ml-auto">{ask.uwResponse.respondedBy}</span>
                                </div>
                                {ask.uwResponse.comment && <p className="text-[11px] text-muted-foreground italic">&ldquo;{ask.uwResponse.comment}&rdquo;</p>}
                                {ask.uwResponse.rateChanges && ask.uwResponse.rateChanges.length > 0 && (
                                  <table className="w-full text-[11px] rounded-lg overflow-hidden border border-border/40">
                                    <thead className="bg-muted/30 text-[10px] uppercase text-muted-foreground"><tr><th className="text-left px-2 py-1">Plan</th><th className="text-left px-2 py-1">Field</th><th className="text-right px-2 py-1">From</th><th className="text-right px-2 py-1">To</th></tr></thead>
                                    <tbody>{ask.uwResponse.rateChanges.map((rc, i) => (
                                      <tr key={i} className="border-t border-border/30">
                                        <td className="px-2 py-1.5">{rc.plan}</td><td className="px-2 py-1.5">{rc.field}</td>
                                        <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground line-through">{rc.from}</td>
                                        <td className="px-2 py-1.5 text-right tabular-nums font-semibold text-violet-700">{rc.to}</td>
                                      </tr>
                                    ))}</tbody>
                                  </table>
                                )}
                                {ask.uwResponse.outcome !== 'REJECTED' && ask.status !== 'approved' && (
                                  <div className="flex gap-2">
                                    <Button size="sm" className="h-7 text-[11px] gap-1" onClick={() => updateUwAsk(activeVersionId, ask.id, { status: 'approved' })}>
                                      <Lock className="size-3" /> Accept &amp; apply
                                    </Button>
                                    <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1" onClick={() => updateUwAsk(activeVersionId, ask.id, { status: 'open', uwResponse: undefined })}>
                                      <RotateCcw className="size-3" /> Push back
                                    </Button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>}
                  {vUwAsks.some(a => a.status === 'open') && (
                    <Button size="sm" variant="outline" className="w-fit gap-1.5" onClick={() => sendToUw(activeVersionId)}>
                      <Send className="size-3" /> Send {vUwAsks.filter(a => a.status === 'open').length} ask{vUwAsks.filter(a => a.status === 'open').length !== 1 ? 's' : ''} to UW
                    </Button>
                  )}
                </>)}

                {/* ── UW VIEW ── */}
                {activeRole === 'UW' && (<>
                  <div className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/40 px-4 py-2.5">
                    <ShieldCheck className="size-4 text-violet-600 shrink-0" />
                    <p className="text-[12px] font-semibold text-violet-800">Underwriting — respond to pending asks below</p>
                  </div>
                  {pendingAsks.length === 0
                    ? <p className="text-[11px] text-muted-foreground/50 italic">No pending asks for this version.</p>
                    : pendingAsks.map(ask => {
                        const draft = getUwDraft(ask.id);
                        return (
                          <div key={ask.id} className="rounded-xl border-2 border-violet-200 bg-violet-50/20 overflow-hidden">
                            <div className="px-4 py-3 flex items-start gap-2 flex-wrap border-b border-violet-100">
                              <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0', PRIO_CLS[ask.priority])}>{ask.priority}</span>
                              <p className="text-[12px] font-semibold text-foreground flex-1">{ask.text}</p>
                            </div>
                            {ask.note && <p className="px-4 pt-2 text-[11px] text-muted-foreground italic">&ldquo;{ask.note}&rdquo;</p>}
                            <div className="px-4 py-3 flex flex-col gap-3">
                              {/* 2×2 outcome grid */}
                              <div className="grid grid-cols-2 gap-1.5">
                                {(['APPROVED','APPROVED_WITH_MODIFICATIONS','COUNTER_VERSION','REJECTED'] as UwOutcome[]).map(o => (
                                  <button key={o} type="button"
                                    onClick={() => {
                                      const needsRows = o === 'APPROVED_WITH_MODIFICATIONS' || o === 'COUNTER_VERSION';
                                      const curRows = getUwDraft(ask.id).rateChanges;
                                      let initRows = curRows;
                                      if (needsRows && curRows.length === 0) {
                                        const grades = b.headcountData?.grades ?? [];
                                        if (grades.length > 1) {
                                          initRows = grades.map(g => {
                                            const allocPlanId = (b.gradeAllocations as Record<string, Record<string, string>> | undefined)?.[activeVersionId]?.[g.grade];
                                            const pp = allocPlanId ? vPriceRun?.byPlan?.[allocPlanId] : null;
                                            const fromRate = pp ? (pp.premium / Math.max(pp.lives, 1) * 10).toFixed(2) + '‰' : '—';
                                            return { plan: g.grade, field: 'BASE RATE', from: fromRate, to: '' };
                                          });
                                        } else if (vPlans.length > 0) {
                                          initRows = vPlans.map(p => {
                                            const pp = vPriceRun?.byPlan?.[p.planId];
                                            const fromRate = pp ? (pp.premium / Math.max(pp.lives, 1) * 10).toFixed(2) + '‰' : '—';
                                            return { plan: p.name, field: 'BASE RATE', from: fromRate, to: '' };
                                          });
                                        }
                                      }
                                      setUwDraft(ask.id, { outcome: o, ...(needsRows ? { rateChanges: initRows } : {}) });
                                    }}
                                    className={cn('h-8 rounded-lg border text-[11px] font-semibold uppercase tracking-wide transition-colors',
                                      draft.outcome === o ? OUTCOME_CLS[o] : 'border-border bg-background text-muted-foreground hover:bg-muted/30')}>
                                    {OUTCOME_LABEL[o]}
                                  </button>
                                ))}
                              </div>
                              {/* Contextual hint */}
                              <p className="text-[11px] text-muted-foreground">{OUTCOME_HINT[draft.outcome]}</p>
                              {/* Rate changes (for modifications & counter version) */}
                              {(draft.outcome === 'APPROVED_WITH_MODIFICATIONS' || draft.outcome === 'COUNTER_VERSION') && (
                                <div className="flex flex-col gap-1.5">
                                  <div className="flex items-center justify-between">
                                    <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Rate Overrides (‰)</p>
                                    <Button size="sm" variant="outline" className="h-6 text-[10px] gap-0.5 px-2" onClick={() => addRateChangeRow(ask.id)}>
                                      <Plus className="size-2.5" /> Add row
                                    </Button>
                                  </div>
                                  <div className="rounded-lg border border-border overflow-hidden">
                                    {draft.rateChanges.length === 0 ? (
                                      <p className="px-3 py-2 text-[10px] text-muted-foreground/50 italic">No groups found for this version.</p>
                                    ) : draft.rateChanges.map((rc, idx) => (
                                      <div key={idx} className="flex items-center gap-2 px-3 py-1.5 border-b last:border-b-0 border-border/40">
                                        <span className="flex-1 text-[12px] font-medium text-foreground truncate">{rc.plan || <span className="italic text-muted-foreground">Group</span>}</span>
                                        {rc.from && rc.from !== '—' && (
                                          <span className="text-[10.5px] text-muted-foreground tabular-nums shrink-0">was {rc.from}</span>
                                        )}
                                        <Input
                                          type="number" step="0.01" placeholder="new"
                                          value={rc.to}
                                          onChange={e => updateRateChangeRow(ask.id, idx, { to: e.target.value })}
                                          className="h-7 w-20 text-xs text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        />
                                        <button type="button" onClick={() => removeRateChangeRow(ask.id, idx)} className="text-muted-foreground/30 hover:text-destructive shrink-0"><Trash2 className="size-3" /></button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {/* Comment / Reason */}
                              <Textarea
                                placeholder={draft.outcome === 'REJECTED' ? 'Reason for rejection (required)…' : 'Note from UW (optional)…'}
                                value={draft.comment}
                                onChange={e => setUwDraft(ask.id, { comment: e.target.value })}
                                className="resize-none text-xs min-h-[48px]" />
                              <div className="flex items-center justify-end gap-2">
                                <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setUwDraftMap(prev => { const n = { ...prev }; delete n[ask.id]; return n; })}>
                                  Cancel
                                </Button>
                                <Button size="sm" className="h-7 text-[11px] gap-1.5"
                                  disabled={draft.outcome === 'REJECTED' && !draft.comment.trim()}
                                  onClick={() => submitUwResponse(activeVersionId, ask.id)}>
                                  <Send className="size-3" /> Submit UW response
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                </>)}

                {/* ── ACTUARY sees UW asks (read-only) ── */}
                {activeRole === 'ACTUARY' && (
                  <div className="flex flex-col gap-2">
                    <p className="text-[11px] text-muted-foreground">UW asks for this version (read-only view for Actuary).</p>
                    {vUwAsks.length === 0
                      ? <p className="text-[11px] text-muted-foreground/50 italic">No UW asks on this version.</p>
                      : vUwAsks.map(ask => (
                          <div key={ask.id} className="rounded-xl border border-border bg-background px-3 py-2.5 flex items-center gap-2 flex-wrap">
                            <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0', PRIO_CLS[ask.priority])}>{ask.priority}</span>
                            <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase shrink-0', STATUS_BADGE[ask.status])}>{ask.status}</span>
                            <p className="text-[12px] text-foreground flex-1">{ask.text}</p>
                          </div>
                        ))}
                  </div>
                )}
              </div>
            )}

            {/* ══ ACTUARY / PRICING TAB ════════════════════════════════════════ */}
            {centreTab === 'actuary' && (
              <div className="px-5 py-4 flex flex-col gap-4">

                {/* Published position banner (all roles) */}
                {repricingTask?.status === HandoffStatus.PUBLISHED && (
                  <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-3 flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-teal-600 shrink-0" />
                      <p className="text-[12px] font-semibold text-teal-900">Actuary published a revised position</p>
                    </div>
                    <div className="flex items-center gap-4 text-[11px] text-teal-700 tabular-nums">
                      {repricingTask.publishedPremium != null && <span>Premium: <b>{fmtINR(repricingTask.publishedPremium)}</b></span>}
                      {repricingTask.publishedDiscountPct != null && <span>Discount: <b>{repricingTask.publishedDiscountPct}%</b></span>}
                    </div>
                    {repricingTask.publishedNote && <p className="text-[10px] text-teal-700/60 italic">{repricingTask.publishedNote}</p>}
                  </div>
                )}

                {/* SALES: referral CTA */}
                {activeRole === 'SALES' && (<>
                  <p className="text-[11px] text-muted-foreground">Refer this version to the actuary for repricing, and track their published position.</p>
                  {!repricingTask
                    ? <Button size="sm" variant="outline" className="w-fit gap-1.5"
                        onClick={() => upsertTask({ taskId: uid(), rfqId, planId: 'NEG-REPRICE', versionId: activeVersionId, kind: HandoffKind.ACTUARY, status: HandoffStatus.REQUESTED, reason: 'Negotiation repricing referral', note: '', lives: b.censusSummary?.totalLives ?? 0, slaHours: 48, requestedAt: new Date().toISOString() })}>
                        <Calculator className="size-3.5" /> Refer to actuary for repricing
                      </Button>
                    : repricingTask.status !== HandoffStatus.PUBLISHED
                      ? <div className="rounded-xl border border-border/40 bg-muted/10 px-4 py-2.5 flex items-center gap-2">
                          <Calculator className="size-3.5 text-muted-foreground shrink-0" />
                          <p className="text-[12px] text-muted-foreground">Referral <b>{repricingTask.status.toLowerCase()}</b> — actuary is working on it.</p>
                        </div>
                      : null}
                </>)}

                {/* ACTUARY: publish form */}
                {activeRole === 'ACTUARY' && (<>
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/40 px-4 py-2.5">
                    <FlaskConical className="size-4 text-emerald-600 shrink-0" />
                    <p className="text-[12px] font-semibold text-emerald-800">Actuary — publish your revised pricing position</p>
                  </div>
                  {!repricingTask && <p className="text-[11px] text-muted-foreground/50 italic">No referral received for this version yet.</p>}
                  {repricingTask && repricingTask.status !== HandoffStatus.PUBLISHED && (
                    <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/20 px-4 py-4">
                      <p className="text-[11px] text-muted-foreground">Referral received — publish your revised position below.</p>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Final premium (₹ incl. GST)</label>
                          <Input type="number" placeholder="e.g. 5500000" value={actuaryDraft.premium}
                            onChange={e => setActuaryDraft(p => ({ ...p, premium: e.target.value }))} className="h-8 text-sm" />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Effective discount %</label>
                          <Input type="number" min="0" max="100" step="0.1" placeholder="e.g. 8.5" value={actuaryDraft.discountPct}
                            onChange={e => setActuaryDraft(p => ({ ...p, discountPct: e.target.value }))} className="h-8 text-sm" />
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Note to Sales</label>
                        <Textarea placeholder="Rationale, conditions, caveats…" value={actuaryDraft.note}
                          onChange={e => setActuaryDraft(p => ({ ...p, note: e.target.value }))}
                          className="resize-none text-sm min-h-[56px]" />
                      </div>
                      <Button size="sm" className="w-fit gap-1.5" disabled={!actuaryDraft.premium} onClick={publishActuaryPosition}>
                        <Send className="size-3.5" /> Publish position
                      </Button>
                    </div>
                  )}
                </>)}

                {/* Per-plan pricing grid (all roles) */}
                {vPlans.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Pricing by Plan</p>
                    <div className="rounded-xl border border-border overflow-hidden">
                      <div className="grid text-[10px] font-semibold uppercase tracking-wider text-muted-foreground bg-muted/20 px-4 py-2 border-b border-border/40" style={{ gridTemplateColumns: '1fr auto auto auto' }}>
                        <span>Plan</span><span className="text-right pr-4">Lives</span><span className="text-right pr-4">Premium</span><span className="text-right">Disc%</span>
                      </div>
                      {vPlans.map(plan => {
                        const pp = vPriceRun?.byPlan?.[plan.planId];
                        return (
                          <div key={plan.planId} className="grid items-center px-4 py-2.5 border-t border-border/40 text-[12px] hover:bg-muted/5" style={{ gridTemplateColumns: '1fr auto auto auto' }}>
                            <div className="min-w-0">
                              <p className="font-medium text-foreground truncate">{plan.name}</p>
                              <p className="text-[10px] text-muted-foreground/60 font-mono">{plan.planId}</p>
                            </div>
                            <span className="text-right pr-4 tabular-nums text-muted-foreground">{pp ? pp.lives.toLocaleString('en-IN') : '—'}</span>
                            <span className="text-right pr-4 tabular-nums font-semibold">{pp ? `₹${(pp.premium / 100_000).toFixed(2)}L` : '—'}</span>
                            <span className="text-right tabular-nums text-muted-foreground">{pp ? `${pp.effectiveDiscountPct.toFixed(1)}%` : '—'}</span>
                          </div>
                        );
                      })}
                      {vPriceRun && (
                        <div className="grid items-center px-4 py-2.5 border-t border-border/40 bg-muted/10 text-[12px] font-semibold" style={{ gridTemplateColumns: '1fr auto auto auto' }}>
                          <span>Total</span>
                          <span className="text-right pr-4 tabular-nums">{vPriceRun.lives.toLocaleString('en-IN')}</span>
                          <span className="text-right pr-4 tabular-nums">{fmtINR(vPriceRun.finalPremiumInclGst)}</span>
                          <span className="text-right tabular-nums">{(vPriceRun.modelFactor * 100).toFixed(1)}% LR</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ══ RATE DEVIATIONS TAB ══════════════════════════════════════════ */}
            {centreTab === 'deviations' && (
              <div className="px-5 py-4 flex flex-col gap-4">
                <p className="text-[11px] text-muted-foreground">Rate changes approved/modified by Underwriting.</p>
                {vUwAsks.filter(a => a.uwResponse?.rateChanges?.length).length === 0
                  ? <div className="rounded-xl border border-dashed border-border/40 bg-muted/10 px-4 py-8 text-center">
                      <p className="text-[12px] text-muted-foreground/60">No rate deviations yet.</p>
                      <p className="text-[11px] text-muted-foreground/40 mt-1">Appear once UW approves with modifications.</p>
                    </div>
                  : <div className="rounded-xl border border-border overflow-hidden">
                      <div className="grid text-[10px] font-semibold uppercase tracking-wider text-muted-foreground bg-muted/20 px-4 py-2 border-b border-border/40" style={{ gridTemplateColumns: '1.5fr 1fr 0.8fr 1fr auto' }}>
                        <span>Ask</span><span>Plan</span><span>Field</span><span className="text-right">From → To</span><span>Status</span>
                      </div>
                      {vUwAsks.filter(a => a.uwResponse?.rateChanges).flatMap(ask =>
                        (ask.uwResponse!.rateChanges ?? []).map((rc, i) => (
                          <div key={`${ask.id}-${i}`} className="grid items-center px-4 py-2.5 border-t border-border/40 text-[12px] hover:bg-muted/5" style={{ gridTemplateColumns: '1.5fr 1fr 0.8fr 1fr auto' }}>
                            <p className="text-foreground truncate font-medium">{ask.text}</p>
                            <p className="text-muted-foreground truncate">{rc.plan}</p>
                            <span className="text-muted-foreground uppercase text-[10px] font-semibold">{rc.field}</span>
                            <div className="flex items-center gap-1.5 justify-end tabular-nums">
                              <span className="text-muted-foreground line-through">{rc.from}</span>
                              <span className="text-[10px] text-muted-foreground">→</span>
                              <span className="font-semibold text-violet-700">{rc.to}</span>
                            </div>
                            <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded border', STATUS_BADGE[ask.status])}>{ask.status}</span>
                          </div>
                        ))
                      )}
                    </div>}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SIDEBAR */}
        <div className="w-56 shrink-0 border-l border-border/40 flex flex-col overflow-hidden bg-background">
          <div className="flex items-center px-4 h-[46px] shrink-0 border-b border-border/40">
            <h3 className="text-sm font-semibold text-foreground">Dispatch</h3>
            {openAskCount > 0 && (
              <span className="ml-2 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-amber-100 text-amber-700 text-[9px] font-bold">{openAskCount}</span>
            )}
          </div>

          {/* Scrollable asks area */}
          <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 flex flex-col gap-1.5">
            {/* Per-version UW asks */}
            {sortedVersions.flatMap(v => {
              const vAsks = uwAsksMap[v.id] ?? [];
              return vAsks.map(ask => (
                <div key={ask.id} className="rounded-lg border border-border bg-card px-2.5 py-2 flex flex-col gap-1">
                  <div className="flex items-center gap-1">
                    <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground shrink-0">V{v.versionNo}</span>
                    <span className={cn('text-[8px] font-bold px-1 py-0.5 rounded uppercase shrink-0', PRIO_CLS[ask.priority])}>{ask.priority[0]}</span>
                    <span className={cn('text-[8px] font-semibold border rounded-full px-1.5 py-0.5 uppercase tracking-wide leading-none ml-auto shrink-0', STATUS_BADGE[ask.status])}>{ask.status}</span>
                  </div>
                  <p className="text-[11px] text-foreground leading-snug line-clamp-2">{ask.text}</p>
                </div>
              ));
            })}
            {/* Quote-wide T&C asks */}
            {tcAsks.map(ask => (
              <div key={ask.id} className="rounded-lg border border-border bg-card px-2.5 py-2 flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 shrink-0">T&amp;C</span>
                  <span className={cn('text-[8px] font-bold px-1 py-0.5 rounded uppercase shrink-0', PRIO_CLS[ask.priority])}>{ask.priority[0]}</span>
                  <button type="button" onClick={() => setTcAsks(prev => prev.filter(a => a.id !== ask.id))} className="text-muted-foreground/30 hover:text-destructive shrink-0 ml-auto"><Trash2 className="size-3" /></button>
                </div>
                <p className="text-[11px] text-foreground leading-snug line-clamp-2">{ask.text}</p>
              </div>
            ))}
            {openAskCount === 0 && tcAsks.length === 0 && (
              <p className="text-[10px] text-muted-foreground/40 italic px-1 pt-1">No asks yet.</p>
            )}
          </div>

          {/* Fixed bottom: T&C input + covering note + CTA */}
          <div className="shrink-0 border-t border-border/40 flex flex-col divide-y divide-border/40">
            {/* Quote-wide T&C input */}
            <div className="px-3 py-2.5 flex flex-col gap-1.5">
              <div className="flex items-center gap-1">
                <FileText className="size-3 text-muted-foreground shrink-0" />
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Quote-wide T&amp;C</p>
              </div>
              <div className="flex gap-1.5">
                <Input placeholder="Add ask…" value={tcNewText} onChange={e => setTcNewText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && tcNewText.trim()) { setTcAsks(prev => [...prev, { id: uid(), text: tcNewText.trim(), priority: tcPriority, status: 'open' }]); setTcNewText(''); } }}
                  className="flex-1 h-7 text-xs" />
                <select value={tcPriority} onChange={e => setTcPriority(e.target.value as 'LOW'|'MEDIUM'|'HIGH')}
                  className="h-7 w-12 rounded-md border border-input bg-background px-1 text-[10px] focus:outline-none">
                  <option value="LOW">Lo</option><option value="MEDIUM">Md</option><option value="HIGH">Hi</option>
                </select>
              </div>
            </div>
            {/* Covering note */}
            <div className="px-3 py-2.5 flex flex-col gap-1.5">
              <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Covering Note</p>
              <Textarea placeholder="Context for UW — competitor pricing, relationship, urgency…"
                value={coveringNote} onChange={e => setCoveringNote(e.target.value)}
                className="resize-none text-xs min-h-[48px]" />
            </div>
            {/* Send CTA */}
            <div className="px-3 py-2.5">
              <Button className="w-full h-8 text-xs gap-1.5" disabled={openAskCount === 0}>
                <Send className="size-3.5" />
                {openAskCount > 0 ? `Send all (${openAskCount})` : 'Nothing to send'}
              </Button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
