"use client";
/**
 * src/dev/component-registry.tsx
 *
 * Registry of all components and their visual states for the
 * Component Library page at /dev/components.
 *
 * Render functions return JSX directly — no wrapper components.
 * Real SEED data used for props throughout.
 */

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import {
  CheckCircle2, AlertTriangle, Clock, Lock, Send, RotateCcw,
  FileText, Upload, CheckCheck, X, TrendingUp, TrendingDown,
  Minus, ShieldCheck, Zap, Activity, ChevronDown, ChevronRight,
  Circle, ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  PlanHandoffStatus,
  HandoffStatus,
  VersionStatus,
  DocumentStatus,
  DocumentType,
  NegotiationParty,
  NegotiationKind,
  HandoffKind,
} from '@/lib/types';
import { plans, documents, versions, handoffTasks, bundle } from '@/mock/seed';

// ─── Registry types ───────────────────────────────────────────────────────────

export interface StateEntry {
  label: string;
  dark?: boolean;
  render: () => React.ReactElement;
}

export interface RegistryEntry {
  name: string;
  type: 'atom' | 'molecule' | 'organism';
  pages: string[];
  states: StateEntry[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtINR(n: number) {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(1)}Cr`;
  if (n >= 100_000) return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function relTime(iso: string): string {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
  if (h < 1) return 'just now';
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ─── Atom: StatusChip ─────────────────────────────────────────────────────────

function StatusChipAtom({ status }: { status: string }) {
  const meta: Record<string, { text: string; cls: string }> = {
    DRAFT:             { text: 'Draft',            cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    PRICING_REQUESTED: { text: 'Pricing Req.',     cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    UW_REFERRED:       { text: 'UW Referred',      cls: 'bg-orange-50 text-orange-700 border-orange-200' },
    PRICED:            { text: 'Priced ✓',         cls: 'bg-green-50 text-green-700 border-green-200' },
    RETURNED:          { text: 'Returned',         cls: 'bg-red-50 text-red-700 border-red-200' },
    PRE_APPROVED_STP:  { text: 'STP ✓',            cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    IN_PROGRESS:       { text: 'In Progress',      cls: 'bg-sky-50 text-sky-700 border-sky-200' },
    PUBLISHED:         { text: 'Published',        cls: 'bg-teal-50 text-teal-700 border-teal-200' },
    OVERDUE:           { text: 'Overdue',          cls: 'bg-red-100 text-red-800 border-red-300' },
  };
  const m = meta[status] ?? { text: status, cls: 'bg-muted text-muted-foreground border-border' };
  return (
    <span className={cn('inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full border', m.cls)}>
      {status === 'IN_PROGRESS' && <span className="size-1.5 rounded-full bg-sky-500 animate-pulse mr-1" />}
      {m.text}
    </span>
  );
}

// ─── Atom: SLACountdown ───────────────────────────────────────────────────────

function SLACountdownAtom({ hoursRemaining }: { hoursRemaining: number }) {
  const isOverdue = hoursRemaining < 0;
  const isCritical = hoursRemaining >= 0 && hoursRemaining < 4;
  const abs = Math.abs(hoursRemaining);
  const label = isOverdue
    ? `${abs}h overdue`
    : `${hoursRemaining}h remaining`;
  const cls = isOverdue
    ? 'bg-red-50 text-red-700 border-red-200'
    : isCritical
    ? 'bg-amber-50 text-amber-700 border-amber-200'
    : 'bg-muted text-muted-foreground border-border/50';
  return (
    <span className={cn('inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded border', cls)}>
      <Clock className="size-3" />
      {label}
    </span>
  );
}

// ─── Atom: LRBadge ────────────────────────────────────────────────────────────

function LRBadgeAtom({ pct, feasible }: { pct: number; feasible: 'feasible' | 'threshold' | 'infeasible' }) {
  const cls = feasible === 'feasible'
    ? 'text-emerald-600'
    : feasible === 'threshold'
    ? 'text-amber-600'
    : 'text-red-500';
  return (
    <span className={cn('text-xs font-bold tabular-nums', cls)}>
      {pct}% LR
    </span>
  );
}

// ─── Atom: DeviationBadge ─────────────────────────────────────────────────────

function DeviationBadgeAtom({ count }: { count: number }) {
  if (count === 0) return <span className="text-[10px] text-muted-foreground/40 italic">no deviations</span>;
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border bg-orange-50 text-orange-700 border-orange-200">
      <AlertTriangle className="size-3" />
      {count} deviation{count !== 1 ? 's' : ''}
    </span>
  );
}

// ─── Atom: FeasibilityVerdict ─────────────────────────────────────────────────

function FeasibilityVerdictAtom({ verdict }: { verdict: 'FEASIBLE' | 'BELOW_FLOOR' }) {
  return verdict === 'FEASIBLE' ? (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border bg-green-50 text-green-700 border-green-200">
      <CheckCircle2 className="size-3" /> FEASIBLE ✓
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border bg-red-50 text-red-700 border-red-200">
      <X className="size-3" /> BELOW FLOOR ✗
    </span>
  );
}

// ─── Atom: LivenessChip ───────────────────────────────────────────────────────

function LivenessChipAtom({ live }: { live: boolean }) {
  return live ? (
    <span className="inline-flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-full border bg-violet-50 text-violet-700 border-violet-200 uppercase tracking-wide">
      <Zap className="size-2.5" /> Live Run
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full border bg-muted text-muted-foreground border-border uppercase tracking-wide">
      Seed Data
    </span>
  );
}

// ─── Atom: ApprovalStatusChip ─────────────────────────────────────────────────

function ApprovalStatusChipAtom({ status }: { status: 'PENDING' | 'APPROVED' | 'REJECTED' }) {
  const meta = {
    PENDING:  { text: 'Pending',  cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    APPROVED: { text: 'Approved ✓', cls: 'bg-green-50 text-green-700 border-green-200' },
    REJECTED: { text: 'Rejected',  cls: 'bg-red-50 text-red-700 border-red-200' },
  }[status];
  return (
    <span className={cn('inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full border', meta.cls)}>
      {meta.text}
    </span>
  );
}

// ─── Molecule: PlanCard (version-summary style) ───────────────────────────────

function PlanCardMolecule({ plan, premium, note }: {
  plan: typeof plans[0];
  premium?: number;
  note?: string;
}) {
  const statusMeta: Record<string, { text: string; cls: string }> = {
    [PlanHandoffStatus.DRAFT]:              { text: 'Draft',          cls: 'text-slate-500 bg-slate-50 border-slate-200' },
    [PlanHandoffStatus.PRICING_REQUESTED]:  { text: 'Pricing Req.',   cls: 'text-amber-700 bg-amber-50 border-amber-200' },
    [PlanHandoffStatus.UW_REFERRED]:        { text: 'UW Referred',    cls: 'text-orange-700 bg-orange-50 border-orange-200' },
    [PlanHandoffStatus.PRICED]:             { text: 'Priced ✓',       cls: 'text-green-700 bg-green-50 border-green-200' },
    [PlanHandoffStatus.RETURNED]:           { text: 'Returned',       cls: 'text-red-700 bg-red-50 border-red-200' },
  };
  const sm = statusMeta[plan.handoffStatus] ?? { text: plan.handoffStatus, cls: 'text-muted-foreground bg-muted border-border' };
  const completenessColor = plan.completeness >= 80 ? 'bg-green-500' : plan.completeness >= 40 ? 'bg-amber-400' : 'bg-red-400';

  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 flex flex-col gap-2 w-64">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[10px] font-mono text-muted-foreground">{plan.planNumber}</span>
          <p className="text-sm font-semibold text-foreground leading-snug mt-0.5 line-clamp-2">{plan.name}</p>
        </div>
        <span className={cn('text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 mt-0.5', sm.cls)}>{sm.text}</span>
      </div>
      {premium != null && (
        <p className="text-sm font-black text-foreground tabular-nums">{fmtINR(premium)}</p>
      )}
      {note && <p className="text-[10px] text-muted-foreground italic line-clamp-2">"{note}"</p>}
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1 rounded-full bg-muted overflow-hidden">
          <div className={cn('h-full rounded-full', completenessColor)} style={{ width: `${plan.completeness}%` }} />
        </div>
        <span className="text-[10px] text-muted-foreground tabular-nums">{plan.completeness}%</span>
      </div>
    </div>
  );
}

// ─── Molecule: HandoffTaskRow ─────────────────────────────────────────────────

function HandoffTaskRowMolecule({ task, slaLabel, overdue }: {
  task: { planName: string; requestedAt: string; slaHours: number; status: string };
  slaLabel: string;
  overdue: boolean;
}) {
  const statusMeta: Record<string, { text: string; dot: string }> = {
    REQUESTED:   { text: 'Queued',      dot: 'bg-blue-400' },
    IN_PROGRESS: { text: 'In Progress', dot: 'bg-blue-500 animate-pulse' },
    PUBLISHED:   { text: 'Published',   dot: 'bg-teal-500' },
    RETURNED:    { text: 'Returned',    dot: 'bg-red-500' },
  };
  const sm = statusMeta[task.status] ?? { text: task.status, dot: 'bg-muted-foreground' };

  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 flex items-center gap-3 w-80">
      <span className={cn('size-2 rounded-full shrink-0', sm.dot)} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground leading-snug truncate">{task.planName}</p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[10px] text-muted-foreground">{relTime(task.requestedAt)}</span>
          <SLACountdownAtom hoursRemaining={overdue ? -36 : (task.slaHours - 16)} />
        </div>
      </div>
      <span className="text-[9px] font-bold text-muted-foreground">{sm.text}</span>
    </div>
  );
}

// ─── Molecule: DispatchRoundRow ───────────────────────────────────────────────

function DispatchRoundRowMolecule({ roundNo, kind, status, planNames }: {
  roundNo: number;
  kind: 'BATCH' | 'INDIVIDUAL';
  status: 'IN_FLIGHT' | 'ALL_RESOLVED';
  planNames: string[];
}) {
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden w-72">
      <div className="px-4 pt-3.5 pb-3 flex items-start justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold text-foreground">Round {roundNo}</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">{kind}</span>
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">2d ago</p>
        </div>
        {status === 'IN_FLIGHT' ? (
          <span className="inline-flex items-center gap-1.5 text-[9px] font-bold px-2 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
            <span className="size-1.5 rounded-full bg-blue-500 animate-pulse" /> IN FLIGHT
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[9px] font-bold px-2 py-1 rounded-full bg-green-50 text-green-700 border border-green-200 shrink-0">
            <span className="size-1.5 rounded-full bg-green-500" /> RESOLVED
          </span>
        )}
      </div>
      <div className="px-3 pb-3 pt-1 flex flex-col gap-1.5">
        {planNames.map((name, i) => (
          <div key={i} className="rounded-lg border border-border/40 bg-background px-2 py-1.5 flex gap-2 items-center">
            <div className={cn('w-0.5 self-stretch rounded-full shrink-0', status === 'IN_FLIGHT' ? 'bg-blue-400' : 'bg-teal-500')} />
            <p className="text-[11px] font-semibold text-foreground flex-1 truncate">{name}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Molecule: PlanChip (round scoped) ───────────────────────────────────────

function PlanChipMolecule({ name, status, enabled }: { name: string; status: string; enabled: boolean }) {
  const dotCls = status === 'PRICING_REQUESTED' ? 'bg-blue-500' : status === 'PUBLISHED' ? 'bg-teal-500' : 'bg-amber-400';
  return (
    <div className={cn(
      'flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-semibold',
      enabled
        ? 'border-border/40 bg-card text-foreground'
        : 'border-border/20 bg-muted/30 text-muted-foreground/40',
    )}>
      {enabled && <span className={cn('size-1.5 rounded-full shrink-0', dotCls)} />}
      {name}
    </div>
  );
}

// ─── Molecule: NegotiationRoundRow ────────────────────────────────────────────

function NegotiationRoundRowMolecule({ round }: { round: typeof bundle.negotiationLog[0] }) {
  const isInsurer = round.party === NegotiationParty.INSURER;
  const kindMeta = {
    [NegotiationKind.COUNTER]: { text: 'Counter', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    [NegotiationKind.ACCEPT]:  { text: 'Accept ✓', cls: 'bg-green-50 text-green-700 border-green-200' },
    [NegotiationKind.DECLINE]: { text: 'Decline', cls: 'bg-red-50 text-red-700 border-red-200' },
  };
  const km = kindMeta[round.kind] ?? { text: round.kind, cls: 'bg-muted text-muted-foreground border-border' };

  return (
    <div className={cn(
      'rounded-xl border border-border bg-card px-4 py-3 flex gap-3 w-72',
      isInsurer ? 'border-l-2 border-l-blue-400' : 'border-l-2 border-l-purple-400',
    )}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className={cn('text-[9px] font-bold uppercase tracking-wide', isInsurer ? 'text-blue-600' : 'text-purple-600')}>
            {round.party}
          </span>
          <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded border', km.cls)}>{km.text}</span>
        </div>
        <p className="text-sm font-black text-foreground tabular-nums">{round.askDiscountPct}% discount</p>
        {round.note && <p className="text-[10px] text-muted-foreground italic mt-1 line-clamp-2">"{round.note}"</p>}
      </div>
      <span className="text-[10px] text-muted-foreground shrink-0">{round.by.split(' (')[0]}</span>
    </div>
  );
}

// ─── Molecule: DocumentRow ────────────────────────────────────────────────────

function DocumentRowMolecule({ doc, state }: {
  doc: typeof documents[0];
  state: 'PENDING' | 'RECEIVED' | 'VERIFIED' | 'REJECTED' | 'SIGNED';
}) {
  const meta = {
    PENDING:  { text: 'Pending',  cls: 'text-slate-500 bg-slate-50 border-slate-200', action: 'Upload' },
    RECEIVED: { text: 'Received', cls: 'text-blue-600 bg-blue-50 border-blue-200',    action: 'Verify' },
    VERIFIED: { text: 'Verified ✓', cls: 'text-green-700 bg-green-50 border-green-200', action: null },
    REJECTED: { text: 'Rejected', cls: 'text-red-700 bg-red-50 border-red-200',       action: 'Re-request' },
    SIGNED:   { text: 'Signed',   cls: 'text-emerald-700 bg-emerald-50 border-emerald-200', action: null },
  }[state];

  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 flex items-center gap-3 w-80">
      <FileText className="size-4 text-muted-foreground shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground truncate">{doc.name}</p>
        <p className="text-[10px] text-muted-foreground">{doc.source} · {relTime(doc.uploadedAt)}</p>
      </div>
      <span className={cn('text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0', meta.cls)}>{meta.text}</span>
      {meta.action && (
        <Button size="sm" variant="outline" className="h-6 text-[10px] px-2 shrink-0">{meta.action}</Button>
      )}
    </div>
  );
}

// ─── Molecule: VersionCard ────────────────────────────────────────────────────

function VersionCardMolecule({ version, marker }: {
  version: typeof versions[0];
  marker?: 'competitive' | 'profitable';
}) {
  const statusMeta: Record<string, { text: string; cls: string }> = {
    [VersionStatus.DRAFT]:           { text: 'Draft',     cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    [VersionStatus.SENT_TO_CLIENT]:  { text: 'Shared',    cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    [VersionStatus.SELECTED]:        { text: 'Selected ✓', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
    [VersionStatus.FROZEN]:          { text: 'Frozen',    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    [VersionStatus.ARCHIVED]:        { text: 'Archived',  cls: 'bg-muted text-muted-foreground border-border' },
  };
  const sm = statusMeta[version.status] ?? { text: version.status, cls: 'bg-muted text-muted-foreground border-border' };

  return (
    <div className="rounded-xl border border-border/40 bg-card overflow-hidden w-52">
      {marker === 'competitive' && (
        <div className="px-3 py-1 flex items-center gap-1 border-b border-emerald-200 bg-emerald-50">
          <TrendingDown className="size-3 text-emerald-600" />
          <span className="text-[9px] font-bold text-emerald-700 uppercase tracking-wide">Lowest Premium</span>
        </div>
      )}
      {marker === 'profitable' && (
        <div className="px-3 py-1 flex items-center gap-1 border-b border-indigo-200 bg-indigo-50">
          <TrendingUp className="size-3 text-indigo-600" />
          <span className="text-[9px] font-bold text-indigo-700 uppercase tracking-wide">Max Profit</span>
        </div>
      )}
      <div className="px-3 pt-2.5 pb-2">
        <div className="flex items-center justify-between gap-1 mb-1">
          <span className="text-base font-semibold tabular-nums text-foreground">V{version.versionNo}</span>
          <span className={cn('text-[9px] font-semibold border rounded-full px-1.5 py-0.5 uppercase tracking-wide', sm.cls)}>{sm.text}</span>
        </div>
        <p className="text-[12px] font-semibold text-foreground line-clamp-2 leading-snug">{version.name}</p>
      </div>
      <div className="grid grid-cols-2 border-t border-border/40 text-[11px]">
        {[['Premium', '₹5.5Cr'], ['Plans', '5'], ['LR', '90%'], ['Discount', '10%']].map(([k, v]) => (
          <div key={k} className="px-3 py-2">
            <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground mb-0.5">{k}</p>
            <p className="font-semibold text-foreground tabular-nums">{v}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Molecule: ApprovalBlock ──────────────────────────────────────────────────

function ApprovalBlockMolecule({ state }: { state: 'none' | 'pending' | 'approved' | 'rejected' | 'below_floor' }) {
  if (state === 'none') return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 w-64">
      <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-2">Discount Override</p>
      <p className="text-[11px] text-muted-foreground mb-2">No active override request.</p>
      <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5 w-full">Request Override</Button>
    </div>
  );
  if (state === 'below_floor') return (
    <div className="rounded-xl border border-red-200 bg-red-50/50 px-4 py-3 w-64">
      <div className="flex items-center gap-1.5 mb-1">
        <AlertTriangle className="size-3.5 text-red-600" />
        <p className="text-[9px] font-black uppercase tracking-widest text-red-700">Below Floor</p>
      </div>
      <p className="text-[11px] text-red-700">Requested discount exceeds break-even floor. Escalation required.</p>
    </div>
  );
  const meta = {
    pending:  { label: 'Pending Approval', cls: 'border-amber-200 bg-amber-50/50', text: 'Awaiting approval from UW head.' },
    approved: { label: 'Approved ✓',       cls: 'border-green-200 bg-green-50/50', text: 'Override approved. Buffer widened to 14%.' },
    rejected: { label: 'Rejected',         cls: 'border-red-200 bg-red-50/50',     text: 'Override rejected. Re-request available.' },
  }[state as 'pending' | 'approved' | 'rejected'];

  return (
    <div className={cn('rounded-xl border px-4 py-3 w-64', meta.cls)}>
      <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1">{meta.label}</p>
      <p className="text-[11px] text-foreground/80">{meta.text}</p>
    </div>
  );
}

// ─── Molecule: ClauseCarveOutRow ──────────────────────────────────────────────

function ClauseCarveOutRowMolecule({ state }: { state: 'actuary' | 'none' | 'open' }) {
  const clause = { code: 'CL-SUICIDE-12M', label: 'Suicide exclusion (12-month)' };
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-2.5 flex items-center gap-3 w-80">
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-semibold text-foreground">{clause.label}</p>
        <p className="text-[10px] font-mono text-muted-foreground">{clause.code}</p>
      </div>
      {state === 'actuary' && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border bg-violet-50 text-violet-700 border-violet-200 shrink-0">Actuary</span>}
      {state === 'none' && <Button size="sm" variant="outline" className="h-6 text-[10px] px-2 shrink-0 gap-1">+ Carve-out</Button>}
      {state === 'open' && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200 shrink-0">Requested</span>}
    </div>
  );
}

// ─── Molecule: RateCardWaterfall ──────────────────────────────────────────────

function RateCardWaterfallMolecule({ belowFloor }: { belowFloor: boolean }) {
  const layers = [
    { label: 'Filed pure-mortality rate',    value: '1.80‰', delta: false, floor: false },
    { label: 'Hazard loading (Class I)',      value: '+0.18‰', delta: true, floor: false },
    { label: 'Commercial gross-up (×1.42)',   value: '2.84‰', delta: false, floor: false },
    { label: 'Model factor (×0.90)',          value: '2.56‰', delta: false, floor: false },
    { label: 'Break-even floor check',        value: '2.28‰', delta: false, floor: true, fail: belowFloor },
    { label: 'GST (18%)',                     value: '+0.46‰', delta: true, floor: false },
    { label: 'Final payable',                 value: '3.02‰', delta: false, floor: false, final: true },
  ];
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden w-72">
      {layers.map((l, i) => (
        <div key={i} className={cn(
          'flex items-center justify-between px-4 py-1.5 border-b border-border/30 last:border-0',
          (l as { fail?: boolean }).fail ? 'bg-red-50' : (l as { final?: boolean }).final ? 'bg-muted/30' : '',
        )}>
          <p className={cn('text-[11px]', (l as { fail?: boolean }).fail ? 'text-red-700' : 'text-foreground')}>{l.label}</p>
          <span className={cn('text-[11px] font-bold tabular-nums', l.delta ? 'text-muted-foreground' : 'text-foreground', (l as { fail?: boolean }).fail ? 'text-red-700' : '')}>{l.value}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Organism: TriageStrip ────────────────────────────────────────────────────

function TriageStripOrganism({ variant }: { variant: 'full' | 'inflight' | 'rejected' | 'empty' }) {
  if (variant === 'empty') return (
    <div className="rounded-xl border border-border/40 bg-muted/10 px-4 py-3">
      <p className="text-[10px] text-muted-foreground/50 italic">Hidden — no items</p>
    </div>
  );

  const items = variant === 'full' ? [
    { tier: 1, type: 'ACTUARY', status: 'PUBLISHED', plan: 'Grade B', premium: '₹1.66Cr', action: 'Accept Pricing' },
    { tier: 1, type: 'ACTUARY', status: 'RETURNED', plan: 'Grade D', note: 'Insufficient data', action: 'Acknowledge' },
    { tier: 2, type: 'UW', status: 'IN_PROGRESS', plan: 'Grade E', sla: 'OVERDUE', action: null },
    { tier: 2, type: 'DISCOUNT', status: 'PENDING', plan: 'V001', action: null },
    { tier: 3, type: 'DISCOUNT', status: 'REJECTED', plan: 'V002', action: null },
  ] : variant === 'inflight' ? [
    { tier: 2, type: 'ACTUARY', status: 'IN_PROGRESS', plan: 'Grade B', sla: '12h', action: null },
    { tier: 2, type: 'UW', status: 'IN_PROGRESS', plan: 'Grade C', sla: '6h', action: null },
  ] : [
    { tier: 3, type: 'DISCOUNT', status: 'REJECTED', plan: 'V001', action: null },
  ];

  return (
    <div className="flex flex-col gap-1.5 w-80">
      {items.map((item, i) => (
        <div key={i} className={cn(
          'rounded-xl border px-4 py-2.5 flex items-center gap-3',
          item.tier === 1 && item.status === 'PUBLISHED' ? 'border-teal-200 bg-teal-50/50' :
          item.tier === 1 && item.status === 'RETURNED'  ? 'border-red-200 bg-red-50/50' :
          item.status === 'OVERDUE' ? 'border-red-200/50 bg-muted/20' :
          'border-border/40 bg-muted/10',
        )}>
          <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground shrink-0 w-12">{item.type}</span>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold text-foreground truncate">{item.plan}</p>
            {(item as { note?: string }).note && <p className="text-[10px] text-muted-foreground italic">"{(item as { note?: string }).note}"</p>}
          </div>
          {(item as { premium?: string }).premium && <span className="text-[11px] font-bold text-teal-700 tabular-nums shrink-0">{(item as { premium?: string }).premium}</span>}
          {(item as { sla?: string }).sla && <SLACountdownAtom hoursRemaining={(item as { sla?: string }).sla === 'OVERDUE' ? -36 : 12} />}
          {item.action && (
            <Button size="sm" className={cn('h-6 text-[10px] px-2 shrink-0',
              item.status === 'PUBLISHED' ? 'bg-teal-600 hover:bg-teal-700 text-white' : 'variant-outline',
            )}>{item.action}</Button>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Organism: SalesDispatchQueue ────────────────────────────────────────────

function SalesDispatchQueueOrganism({ variant }: { variant: 'mixed' | 'resolved' | 'inflight' }) {
  if (variant === 'resolved') return (
    <div className="rounded-xl border border-border/40 bg-muted/10 px-4 py-8 flex flex-col items-center gap-2 w-80 text-center">
      <CheckCheck className="size-6 text-muted-foreground/30" />
      <p className="text-sm font-medium text-muted-foreground">All requests resolved</p>
      <p className="text-[11px] text-muted-foreground/60">No pending actuary or UW tasks.</p>
    </div>
  );

  const tasks = variant === 'mixed' ? [
    { plan: 'Grade B — Senior Management', status: 'PUBLISHED', sla: 16, premium: '₹1.66Cr', overdue: false },
    { plan: 'Grade D — Operations', status: 'RETURNED', sla: -36, premium: null, overdue: true },
    { plan: 'Grade C — Professional', status: 'IN_PROGRESS', sla: 8, premium: null, overdue: false },
  ] : [
    { plan: 'Grade A — Board, CXO', status: 'IN_PROGRESS', sla: 32, premium: null, overdue: false },
    { plan: 'Grade B — Senior Management', status: 'REQUESTED', sla: 44, premium: null, overdue: false },
    { plan: 'Grade E — Support Staff', status: 'REQUESTED', sla: 40, premium: null, overdue: false },
  ];

  const dotCls: Record<string, string> = {
    PUBLISHED:   'bg-teal-500',
    RETURNED:    'bg-red-500',
    IN_PROGRESS: 'bg-blue-500 animate-pulse',
    REQUESTED:   'bg-blue-300',
  };

  return (
    <div className="flex flex-col gap-2 w-80">
      {tasks.map((t, i) => (
        <div key={i} className="rounded-xl border border-border bg-card px-4 py-3 flex items-center gap-3">
          <span className={cn('size-2 rounded-full shrink-0', dotCls[t.status] ?? 'bg-muted')} />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold text-foreground truncate">{t.plan}</p>
            <SLACountdownAtom hoursRemaining={t.sla} />
          </div>
          {t.premium && <span className="text-[11px] font-bold text-teal-700 tabular-nums shrink-0">{t.premium}</span>}
          {t.status === 'PUBLISHED' && (
            <Button size="sm" className="h-6 text-[10px] px-2 bg-teal-600 hover:bg-teal-700 text-white shrink-0">Accept</Button>
          )}
          {t.status === 'RETURNED' && (
            <Button size="sm" variant="outline" className="h-6 text-[10px] px-2 shrink-0">Ack.</Button>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── REGISTRY ─────────────────────────────────────────────────────────────────

export const COMPONENT_REGISTRY: RegistryEntry[] = [
  // ── ATOMS ──────────────────────────────────────────────────────────────────

  {
    name: 'StatusChip',
    type: 'atom',
    pages: ['global'],
    states: [
      { label: 'DRAFT',             render: () => <StatusChipAtom status="DRAFT" /> },
      { label: 'PRICING_REQUESTED', render: () => <StatusChipAtom status="PRICING_REQUESTED" /> },
      { label: 'UW_REFERRED',       render: () => <StatusChipAtom status="UW_REFERRED" /> },
      { label: 'PRICED',            render: () => <StatusChipAtom status="PRICED" /> },
      { label: 'RETURNED',          render: () => <StatusChipAtom status="RETURNED" /> },
      { label: 'PRE_APPROVED_STP',  render: () => <StatusChipAtom status="PRE_APPROVED_STP" /> },
      { label: 'IN_PROGRESS',       render: () => <StatusChipAtom status="IN_PROGRESS" /> },
      { label: 'PUBLISHED',         render: () => <StatusChipAtom status="PUBLISHED" /> },
      { label: 'OVERDUE',           render: () => <StatusChipAtom status="OVERDUE" /> },
    ],
  },

  {
    name: 'SLACountdown',
    type: 'atom',
    pages: ['pricing', 'uw-evaluation', 'sales-dispatch'],
    states: [
      { label: 'Within SLA (32h)',   render: () => <SLACountdownAtom hoursRemaining={32} /> },
      { label: 'Critical (<4h)',     render: () => <SLACountdownAtom hoursRemaining={3} /> },
      { label: 'Overdue (36h)',      render: () => <SLACountdownAtom hoursRemaining={-36} /> },
    ],
  },

  {
    name: 'LRBadge',
    type: 'atom',
    pages: ['version-summary', 'versions'],
    states: [
      { label: 'Feasible (82%)',    render: () => <LRBadgeAtom pct={82} feasible="feasible" /> },
      { label: 'At threshold (91%)', render: () => <LRBadgeAtom pct={91} feasible="threshold" /> },
      { label: 'Infeasible (96%)',  render: () => <LRBadgeAtom pct={96} feasible="infeasible" /> },
    ],
  },

  {
    name: 'DeviationBadge',
    type: 'atom',
    pages: ['plans', 'version-summary'],
    states: [
      { label: 'With deviation',  render: () => <DeviationBadgeAtom count={2} /> },
      { label: 'Without (absent)', render: () => <DeviationBadgeAtom count={0} /> },
    ],
  },

  {
    name: 'FeasibilityVerdict',
    type: 'atom',
    pages: ['rate-card', 'version-summary'],
    states: [
      { label: 'FEASIBLE ✓',    render: () => <FeasibilityVerdictAtom verdict="FEASIBLE" /> },
      { label: 'BELOW FLOOR ✗', render: () => <FeasibilityVerdictAtom verdict="BELOW_FLOOR" /> },
    ],
  },

  {
    name: 'LivenessChip',
    type: 'atom',
    pages: ['rate-card'],
    states: [
      { label: 'LIVE RUN',   render: () => <LivenessChipAtom live={true} /> },
      { label: 'SEED DATA',  render: () => <LivenessChipAtom live={false} /> },
    ],
  },

  {
    name: 'ApprovalStatusChip',
    type: 'atom',
    pages: ['version-summary', 'negotiation', 'rate-card'],
    states: [
      { label: 'PENDING',  render: () => <ApprovalStatusChipAtom status="PENDING" /> },
      { label: 'APPROVED', render: () => <ApprovalStatusChipAtom status="APPROVED" /> },
      { label: 'REJECTED', render: () => <ApprovalStatusChipAtom status="REJECTED" /> },
    ],
  },

  // ── MOLECULES ──────────────────────────────────────────────────────────────

  {
    name: 'PlanCard',
    type: 'molecule',
    pages: ['version-summary', 'plans'],
    states: [
      { label: 'STP (DRAFT)',          render: () => <PlanCardMolecule plan={plans[0]} /> },
      { label: 'Pricing Requested',    render: () => <PlanCardMolecule plan={plans[1]} premium={16578000} /> },
      { label: 'Pricing In Progress',  render: () => <PlanCardMolecule plan={plans[2]} premium={12825000} /> },
      { label: 'Priced ✓',             render: () => <PlanCardMolecule plan={plans[6]} premium={18500000} note="LR 88%. Recommend acceptance." /> },
      { label: 'Returned',             render: () => <PlanCardMolecule plan={plans[3]} note="Insufficient claims data for plan structure." /> },
      { label: 'UW Referred',          render: () => <PlanCardMolecule plan={plans[4]} /> },
      { label: 'Incomplete (<100%)',   render: () => <PlanCardMolecule plan={plans[5]} /> },
    ],
  },

  {
    name: 'HandoffTaskRow',
    type: 'molecule',
    pages: ['sales-dispatch', 'pricing', 'uw-evaluation'],
    states: [
      {
        label: 'REQUESTED — within SLA',
        render: () => <HandoffTaskRowMolecule
          task={{ planName: plans[1].name, requestedAt: '2026-06-26T10:00:00Z', slaHours: 48, status: 'REQUESTED' }}
          slaLabel="32h remaining" overdue={false}
        />,
      },
      {
        label: 'IN_PROGRESS — within SLA',
        render: () => <HandoffTaskRowMolecule
          task={{ planName: plans[2].name, requestedAt: '2026-06-25T14:00:00Z', slaHours: 48, status: 'IN_PROGRESS' }}
          slaLabel="8h remaining" overdue={false}
        />,
      },
      {
        label: 'REQUESTED — overdue',
        render: () => <HandoffTaskRowMolecule
          task={{ planName: plans[4].name, requestedAt: '2026-06-24T08:00:00Z', slaHours: 48, status: 'REQUESTED' }}
          slaLabel="36h overdue" overdue={true}
        />,
      },
      {
        label: 'PUBLISHED — Accept visible',
        render: () => <HandoffTaskRowMolecule
          task={{ planName: plans[1].name, requestedAt: '2026-06-22T10:00:00Z', slaHours: 48, status: 'PUBLISHED' }}
          slaLabel="" overdue={false}
        />,
      },
    ],
  },

  {
    name: 'DispatchRoundRow',
    type: 'molecule',
    pages: ['pricing'],
    states: [
      { label: 'IN_FLIGHT — batch (2 plans)',     render: () => <DispatchRoundRowMolecule roundNo={1} kind="BATCH" status="IN_FLIGHT" planNames={[plans[1].name, plans[2].name]} /> },
      { label: 'IN_FLIGHT — individual (1 plan)', render: () => <DispatchRoundRowMolecule roundNo={2} kind="INDIVIDUAL" status="IN_FLIGHT" planNames={[plans[3].name]} /> },
      { label: 'ALL_RESOLVED — all priced',       render: () => <DispatchRoundRowMolecule roundNo={1} kind="BATCH" status="ALL_RESOLVED" planNames={[plans[6].name, plans[7].name]} /> },
    ],
  },

  {
    name: 'PlanChip',
    type: 'molecule',
    pages: ['pricing', 'uw-evaluation'],
    states: [
      { label: 'Enabled — PRICING_REQUESTED', render: () => <PlanChipMolecule name="Grade B" status="PRICING_REQUESTED" enabled={true} /> },
      { label: 'Enabled — PUBLISHED',         render: () => <PlanChipMolecule name="Grade B" status="PUBLISHED" enabled={true} /> },
      { label: 'Enabled — RETURNED',          render: () => <PlanChipMolecule name="Grade D" status="RETURNED" enabled={true} /> },
      { label: 'Disabled (not in round)',      render: () => <PlanChipMolecule name="Grade A" status="DRAFT" enabled={false} /> },
    ],
  },

  {
    name: 'NegotiationRoundRow',
    type: 'molecule',
    pages: ['negotiation'],
    states: bundle.negotiationLog.slice(0, 4).map((r) => ({
      label: `${r.party} ${r.kind} R${r.roundNo}`,
      render: () => <NegotiationRoundRowMolecule round={r} />,
    })),
  },

  {
    name: 'DocumentRow',
    type: 'molecule',
    pages: ['documents'],
    states: [
      { label: 'PENDING — Upload',         render: () => <DocumentRowMolecule doc={documents[3]} state="PENDING" /> },
      { label: 'RECEIVED — Verify',        render: () => <DocumentRowMolecule doc={documents[1]} state="RECEIVED" /> },
      { label: 'VERIFIED ✓',              render: () => <DocumentRowMolecule doc={documents[0]} state="VERIFIED" /> },
      { label: 'REJECTED — Re-request',   render: () => <DocumentRowMolecule doc={documents[2]} state="REJECTED" /> },
      { label: 'SIGNED',                   render: () => <DocumentRowMolecule doc={documents[5]} state="SIGNED" /> },
    ],
  },

  {
    name: 'VersionCard',
    type: 'molecule',
    pages: ['versions'],
    states: [
      { label: 'DRAFT — active',        render: () => <VersionCardMolecule version={versions[0]} /> },
      { label: 'SHARED (Sent to Client)', render: () => <VersionCardMolecule version={versions[1]} /> },
      { label: 'SELECTED',              render: () => <VersionCardMolecule version={versions[2]} /> },
      { label: 'FROZEN — with receipt', render: () => <VersionCardMolecule version={versions[3]} /> },
      { label: 'ARCHIVED',              render: () => <VersionCardMolecule version={versions[4]} /> },
      { label: 'Most competitive',      render: () => <VersionCardMolecule version={versions[2]} marker="competitive" /> },
      { label: 'Most profitable',       render: () => <VersionCardMolecule version={versions[1]} marker="profitable" /> },
    ],
  },

  {
    name: 'ApprovalBlock',
    type: 'molecule',
    pages: ['rate-card', 'negotiation'],
    states: [
      { label: 'No override',    render: () => <ApprovalBlockMolecule state="none" /> },
      { label: 'PENDING',        render: () => <ApprovalBlockMolecule state="pending" /> },
      { label: 'APPROVED',       render: () => <ApprovalBlockMolecule state="approved" /> },
      { label: 'REJECTED',       render: () => <ApprovalBlockMolecule state="rejected" /> },
      { label: 'Below floor',    render: () => <ApprovalBlockMolecule state="below_floor" /> },
    ],
  },

  {
    name: 'ClauseCarveOutRow',
    type: 'molecule',
    pages: ['rate-card'],
    states: [
      { label: 'Actuary-authored',       render: () => <ClauseCarveOutRowMolecule state="actuary" /> },
      { label: 'No open handoff',        render: () => <ClauseCarveOutRowMolecule state="none" /> },
      { label: 'Open carve-out request', render: () => <ClauseCarveOutRowMolecule state="open" /> },
    ],
  },

  {
    name: 'RateCardWaterfall',
    type: 'molecule',
    pages: ['rate-card'],
    states: [
      { label: 'Standard waterfall',    render: () => <RateCardWaterfallMolecule belowFloor={false} /> },
      { label: 'Below floor (red row)', render: () => <RateCardWaterfallMolecule belowFloor={true} /> },
    ],
  },

  // ── ORGANISMS ──────────────────────────────────────────────────────────────

  {
    name: 'TriageStrip',
    type: 'organism',
    pages: ['version-summary'],
    states: [
      { label: 'Full — all tiers',         render: () => <TriageStripOrganism variant="full" /> },
      { label: 'Tier 2 only (in-flight)',  render: () => <TriageStripOrganism variant="inflight" /> },
      { label: 'Tier 3 only (rejected)',   render: () => <TriageStripOrganism variant="rejected" /> },
      { label: 'Empty — no items',         render: () => <TriageStripOrganism variant="empty" /> },
    ],
  },

  {
    name: 'SalesDispatchQueue',
    type: 'organism',
    pages: ['sales-dispatch'],
    states: [
      { label: 'Mixed statuses',       render: () => <SalesDispatchQueueOrganism variant="mixed" /> },
      { label: 'All resolved (empty)', render: () => <SalesDispatchQueueOrganism variant="resolved" /> },
      { label: 'All in-flight',        render: () => <SalesDispatchQueueOrganism variant="inflight" /> },
    ],
  },
];
