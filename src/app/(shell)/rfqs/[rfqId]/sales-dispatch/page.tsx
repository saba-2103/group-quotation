'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2, ChevronRight, Calculator, ShieldCheck, X,
  ExternalLink, Clock, AlertTriangle,
} from 'lucide-react';
import { useRfqBundle } from '@/context/RfqBundleContext';
import { useHandoffStore } from '@/stores/handoffStore';
import { useRole } from '@/hooks/useRole';
import { computePlanRoutingStatus } from '@/lib/computations';
import { canDispatch } from '@/lib/permissions';
import { updatePlan } from '@/lib/api/quotation-client';
import {
  HandoffKind, HandoffStatus, PlanHandoffStatus, VersionStatus,
  type HandoffTask,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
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

function fmt(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0,
  }).format(n);
}

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1) return 'just now';
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function slaDisplay(task: HandoffTask): { text: string; overdue: boolean } {
  const deadline = new Date(task.requestedAt).getTime() + task.slaHours * 3_600_000;
  const remainingH = (deadline - Date.now()) / 3_600_000;
  if (remainingH < 0) return { text: `${Math.abs(Math.floor(remainingH))}h overdue`, overdue: true };
  return { text: `${Math.ceil(remainingH)}h remaining`, overdue: false };
}

const STATUS_CHIP: Record<HandoffStatus, string> = {
  [HandoffStatus.REQUESTED]:   'bg-slate-50 text-slate-700 border-slate-200',
  [HandoffStatus.IN_PROGRESS]: 'bg-blue-50 text-blue-700 border-blue-200',
  [HandoffStatus.PUBLISHED]:   'bg-green-50 text-green-700 border-green-200',
  [HandoffStatus.RETURNED]:    'bg-amber-50 text-amber-700 border-amber-200',
};

const STATUS_LABEL: Record<HandoffStatus, string> = {
  [HandoffStatus.REQUESTED]:   'Requested',
  [HandoffStatus.IN_PROGRESS]: 'In progress',
  [HandoffStatus.PUBLISHED]:   'Priced',
  [HandoffStatus.RETURNED]:    'Returned',
};

const VERSION_STATUS_CHIP: Record<string, string> = {
  [VersionStatus.DRAFT]:    'bg-slate-100 text-slate-600 border-slate-200',
  [VersionStatus.SHARED]:   'bg-blue-50 text-blue-700 border-blue-200',
  [VersionStatus.SELECTED]: 'bg-amber-50 text-amber-700 border-amber-200',
  [VersionStatus.FROZEN]:   'bg-green-50 text-green-700 border-green-200',
  [VersionStatus.ARCHIVED]: 'bg-muted text-muted-foreground border-border',
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SalesDispatchPage() {
  const router = useRouter();
  const { bundle, refetch } = useRfqBundle();
  const { role, salesLevel } = useRole();
  const { upsertTask, removeTask, getTasksForRfq, getTaskForPlan } = useHandoffStore();
  const [dispatching, setDispatching] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  if (!bundle) return null;

  const rfqId = bundle.rfqId;
  const allPlans = bundle.plans;
  const tasks = getTasksForRfq(rfqId);
  const canWrite = canDispatch(role, salesLevel);

  // Derive routing for all plans
  const planRouting = allPlans.map((plan) => ({
    plan,
    routing: computePlanRoutingStatus(plan, bundle.mphAppetite, tasks),
    version: bundle.quoteVersions.find((v) => v.id === plan.quoteVersionId),
  }));

  const awaitingPlans = planRouting.filter(({ plan, routing }) =>
    routing !== 'STP' &&
    routing !== 'PRICED' &&
    !getTaskForPlan(plan.planId, HandoffKind.ACTUARY) &&
    !getTaskForPlan(plan.planId, HandoffKind.UW)
  );

  const stpPlans = planRouting.filter(({ routing }) => routing === 'STP');

  const dispatchedCount = tasks.filter((t) =>
    [HandoffStatus.IN_PROGRESS, HandoffStatus.PUBLISHED, HandoffStatus.RETURNED].includes(t.status)
  ).length;

  // Group awaiting plans by version
  const awaitingByVersion = bundle.quoteVersions
    .map((v) => ({
      version: v,
      plans: awaitingPlans.filter(({ plan }) => plan.quoteVersionId === v.id),
    }))
    .filter(({ plans }) => plans.length > 0);

  // ── Handlers ────────────────────────────────────────────────────────────────

  async function handleDispatchAll() {
    if (!canWrite) return;
    setDispatching(true);
    try {
      const versionIds = new Set<string>();
      for (const { plan, routing } of awaitingPlans) {
        const kind = routing === 'NEEDS_UW' ? HandoffKind.UW : HandoffKind.ACTUARY;
        const slaHours = kind === HandoffKind.UW ? 24 : 48;
        const handoffStatus = kind === HandoffKind.UW
          ? PlanHandoffStatus.UW_REFERRED
          : PlanHandoffStatus.PRICING_REQUESTED;
        upsertTask({
          taskId: localId(),
          rfqId,
          planId: plan.planId,
          versionId: plan.quoteVersionId,
          kind,
          status: HandoffStatus.REQUESTED,
          reason: 'Batch dispatch from sales dispatch screen',
          lives: bundle!.members.length,
          slaHours,
          requestedAt: new Date().toISOString(),
        });
        versionIds.add(plan.quoteVersionId);
        void updatePlan(rfqId, plan.planId, { handoffStatus });
      }
      await refetch();
    } finally {
      setDispatching(false);
    }
  }

  async function handleDispatchSingle(planId: string, versionId: string, kind: HandoffKind) {
    if (!canWrite) return;
    const slaHours = kind === HandoffKind.UW ? 24 : 48;
    const handoffStatus = kind === HandoffKind.UW
      ? PlanHandoffStatus.UW_REFERRED
      : PlanHandoffStatus.PRICING_REQUESTED;
    upsertTask({
      taskId: localId(),
      rfqId,
      planId,
      versionId,
      kind,
      status: HandoffStatus.REQUESTED,
      reason: 'Manual request from sales dispatch screen',
      lives: bundle!.members.length,
      slaHours,
      requestedAt: new Date().toISOString(),
    });
    void updatePlan(rfqId, planId, { handoffStatus });
    await refetch();
  }

  async function handleAcceptPricing(task: HandoffTask) {
    if (!canWrite) return;
    removeTask(task.taskId);
    void updatePlan(rfqId, task.planId, { handoffStatus: PlanHandoffStatus.PRICED });
    await refetch();
  }

  async function handleAcknowledge(task: HandoffTask) {
    if (!canWrite) return;
    removeTask(task.taskId);
    void updatePlan(rfqId, task.planId, { handoffStatus: PlanHandoffStatus.RETURNED });
    await refetch();
  }

  async function handleCancelTask(task: HandoffTask) {
    if (!canWrite) return;
    setConfirmCancelId(null);
    removeTask(task.taskId);
    void updatePlan(rfqId, task.planId, { handoffStatus: PlanHandoffStatus.DRAFT, handoffTaskId: undefined });
    await refetch();
  }

  const l0Tip = 'Sales dispatch right required (L1+)';

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-6 p-6 max-w-[1200px] mx-auto">

        {/* P-CRUMB */}
        <nav className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="hover:text-foreground cursor-pointer" onClick={() => router.push('/rfqs')}>RFQs</span>
          <ChevronRight className="size-3 shrink-0" />
          <span className="hover:text-foreground cursor-pointer" onClick={() => router.push(`/rfqs/${rfqId}`)}>{bundle.employerName}</span>
          <ChevronRight className="size-3 shrink-0" />
          <span className="text-foreground font-medium">Sales Dispatch</span>
        </nav>

        {/* P-HEADER */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Sales Dispatch</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              All pricing and UW asks across every quote version — dispatch before freezing a version; pre-approved plans need no action.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canWrite ? (
              <Button
                size="sm"
                variant="default"
                disabled={dispatching || awaitingPlans.length === 0}
                onClick={handleDispatchAll}
              >
                {dispatching ? 'Dispatching…' : `Dispatch all pending (${awaitingPlans.length})`}
              </Button>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button size="sm" variant="default" disabled>
                      Dispatch all pending ({awaitingPlans.length})
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>{l0Tip}</TooltipContent>
              </Tooltip>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => router.push(`/rfqs/${rfqId}/sales-dispatch/raise`)}
            >
              Raise request <ChevronRight className="size-3.5 ml-1" />
            </Button>
          </div>
        </div>

        {/* P-KPI */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Total asks',          value: tasks.length + awaitingPlans.length },
            { label: 'Dispatched',          value: dispatchedCount },
            { label: 'Awaiting dispatch',   value: awaitingPlans.length },
            { label: 'Pre-approved (STP)',  value: stpPlans.length },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-xl border border-border bg-card px-4 py-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-1">{label}</p>
              <p className="text-2xl font-black tabular-nums leading-none">{value}</p>
            </div>
          ))}
        </div>

        {/* P-LIST — Dispatched requests */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-5 py-4 border-b border-border/50 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold">Dispatched Requests</h2>
              <p className="text-[11px] text-muted-foreground mt-0.5 italic">
                REQUESTED → IN_PROGRESS → PUBLISHED (priced result) | RETURNED (rework note) → cleared
              </p>
            </div>
          </div>

          {tasks.length === 0 ? (
            <p className="px-5 py-10 text-sm text-muted-foreground italic text-center">
              No requests dispatched yet — send plans from the awaiting list below.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/50 bg-muted/20">
                    {['Plan', 'Version', 'Desk', 'Status', 'Reason / Note', 'Outcome', 'SLA', 'Actions'].map((h) => (
                      <th key={h} className="text-left px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => {
                    const plan = allPlans.find((p) => p.planId === task.planId);
                    const version = bundle.quoteVersions.find((v) => v.id === task.versionId);
                    const sla = slaDisplay(task);
                    const showSla = [HandoffStatus.REQUESTED, HandoffStatus.IN_PROGRESS].includes(task.status);
                    const isConfirmingCancel = confirmCancelId === task.taskId;

                    return (
                      <tr key={task.taskId} className="border-b border-border/30 last:border-0 hover:bg-muted/20 align-top group">
                        {/* Plan */}
                        <td className="px-4 py-3 min-w-[140px]">
                          <p className="font-semibold text-foreground">{plan?.name ?? task.planId}</p>
                          <p className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">{task.taskId}</p>
                        </td>

                        {/* Version */}
                        <td className="px-4 py-3 min-w-[120px]">
                          <p className="font-medium">{version?.name ?? '—'}</p>
                          {version && (
                            <span className={cn(
                              'mt-1 inline-block text-[9px] font-semibold border rounded-full px-1.5 py-0.5 uppercase tracking-wide',
                              VERSION_STATUS_CHIP[version.status] ?? 'bg-muted text-muted-foreground border-border'
                            )}>
                              {version.status}
                            </span>
                          )}
                        </td>

                        {/* Desk */}
                        <td className="px-4 py-3">
                          <span className={cn(
                            'inline-flex items-center gap-1 text-[10px] font-medium border rounded-full px-2 py-0.5',
                            task.kind === HandoffKind.ACTUARY
                              ? 'bg-violet-50 text-violet-700 border-violet-200'
                              : 'bg-orange-50 text-orange-700 border-orange-200'
                          )}>
                            {task.kind === HandoffKind.ACTUARY
                              ? <><Calculator className="size-3" /> Actuarial</>
                              : <><ShieldCheck className="size-3" /> Underwriting</>
                            }
                          </span>
                        </td>

                        {/* Status */}
                        <td className="px-4 py-3 min-w-[120px]">
                          <span className={cn(
                            'inline-block text-[10px] font-semibold border rounded-full px-2 py-0.5',
                            STATUS_CHIP[task.status]
                          )}>
                            {STATUS_LABEL[task.status]}
                          </span>
                          <p className="text-[10px] text-muted-foreground mt-1">
                            {task.status === HandoffStatus.IN_PROGRESS && task.startedAt
                              ? `Started ${relativeTime(task.startedAt)}`
                              : task.status === HandoffStatus.PUBLISHED && task.publishedAt
                              ? `Priced ${relativeTime(task.publishedAt)}`
                              : task.status === HandoffStatus.RETURNED && task.returnedAt
                              ? `Returned ${relativeTime(task.returnedAt)}`
                              : `Sent ${relativeTime(task.requestedAt)}`}
                          </p>
                        </td>

                        {/* Reason / Note */}
                        <td className="px-4 py-3 min-w-[160px] max-w-[220px]">
                          {task.reason && (
                            <p className="text-[11px] text-foreground/80 leading-snug">{task.reason}</p>
                          )}
                          {task.note && task.note !== task.reason && (
                            <p className="text-[10px] text-muted-foreground italic mt-0.5 leading-snug">{task.note}</p>
                          )}
                        </td>

                        {/* Outcome */}
                        <td className="px-4 py-3 min-w-[160px]">
                          {task.status === HandoffStatus.PUBLISHED && (
                            <div>
                              {task.publishedPremium != null && (
                                <p className="text-[11px] font-semibold text-green-700">
                                  {fmt(task.publishedPremium)}
                                  {task.publishedDiscountPct != null && (
                                    <span className="font-normal text-green-600"> · {task.publishedDiscountPct.toFixed(1)}% disc.</span>
                                  )}
                                </p>
                              )}
                              {task.publishedNote && (
                                <p className="text-[10px] italic text-muted-foreground mt-0.5 leading-snug">{task.publishedNote}</p>
                              )}
                            </div>
                          )}
                          {task.status === HandoffStatus.RETURNED && (
                            <div>
                              {task.returnNote && (
                                <p className="text-[11px] italic text-amber-700 leading-snug">{task.returnNote}</p>
                              )}
                            </div>
                          )}
                        </td>

                        {/* SLA */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          {showSla && (
                            <span className={cn(
                              'inline-flex items-center gap-1 text-[10px] font-medium',
                              sla.overdue ? 'text-destructive font-bold' : 'text-muted-foreground'
                            )}>
                              {sla.overdue
                                ? <AlertTriangle className="size-3" />
                                : <Clock className="size-3" />
                              }
                              {sla.text}
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-3">
                          {isConfirmingCancel ? (
                            <div className="rounded-lg border border-border bg-muted/30 p-2 min-w-[140px]">
                              <p className="text-[10px] font-medium text-foreground mb-2">Withdraw this request?</p>
                              <div className="flex gap-1.5">
                                <Button
                                  size="sm" variant="destructive"
                                  className="h-6 text-[10px] px-2"
                                  onClick={() => handleCancelTask(task)}
                                >
                                  Withdraw
                                </Button>
                                <Button
                                  size="sm" variant="ghost"
                                  className="h-6 text-[10px] px-2"
                                  onClick={() => setConfirmCancelId(null)}
                                >
                                  Keep
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1 min-w-[130px]">
                              {task.status === HandoffStatus.PUBLISHED && (
                                canWrite ? (
                                  <Button
                                    size="sm" variant="outline"
                                    className="text-[10px] h-6 px-2 text-green-700 border-green-300 hover:bg-green-50"
                                    onClick={() => handleAcceptPricing(task)}
                                  >
                                    <CheckCircle2 className="size-3 mr-1" /> Accept pricing
                                  </Button>
                                ) : (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span><Button size="sm" variant="outline" className="text-[10px] h-6 px-2" disabled>Accept pricing</Button></span>
                                    </TooltipTrigger>
                                    <TooltipContent>{l0Tip}</TooltipContent>
                                  </Tooltip>
                                )
                              )}
                              {task.status === HandoffStatus.RETURNED && (
                                canWrite ? (
                                  <Button
                                    size="sm" variant="outline"
                                    className="text-[10px] h-6 px-2"
                                    onClick={() => handleAcknowledge(task)}
                                  >
                                    Acknowledge & clear
                                  </Button>
                                ) : (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span><Button size="sm" variant="outline" className="text-[10px] h-6 px-2" disabled>Acknowledge & clear</Button></span>
                                    </TooltipTrigger>
                                    <TooltipContent>{l0Tip}</TooltipContent>
                                  </Tooltip>
                                )
                              )}
                              <button
                                className="text-[10px] text-muted-foreground hover:text-foreground underline text-left flex items-center gap-1"
                                onClick={() => {
                                  const path = task.kind === HandoffKind.ACTUARY
                                    ? `/actuarial-workbench?planId=${task.planId}`
                                    : `/uw-workbench?planId=${task.planId}`;
                                  router.push(path);
                                }}
                              >
                                <ExternalLink className="size-3" />
                                Open {task.kind === HandoffKind.ACTUARY ? 'actuary' : 'UW'} queue
                              </button>
                              {[HandoffStatus.REQUESTED, HandoffStatus.IN_PROGRESS].includes(task.status) && (
                                canWrite ? (
                                  <button
                                    className="text-[10px] text-destructive hover:text-destructive/80 text-left flex items-center gap-1"
                                    onClick={() => setConfirmCancelId(task.taskId)}
                                  >
                                    <X className="size-3" /> Cancel
                                  </button>
                                ) : (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span className="text-[10px] text-destructive/40 flex items-center gap-1 cursor-not-allowed">
                                        <X className="size-3" /> Cancel
                                      </span>
                                    </TooltipTrigger>
                                    <TooltipContent>{l0Tip}</TooltipContent>
                                  </Tooltip>
                                )
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* P-LIST — Awaiting dispatch */}
        {awaitingPlans.length > 0 ? (
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-5 py-4 border-b border-border/50">
              <h2 className="text-sm font-semibold">Awaiting Dispatch</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Out-of-appetite plans with no open handoff task, grouped by version</p>
            </div>
            <div className="divide-y divide-border/40">
              {awaitingByVersion.map(({ version, plans }) => (
                <div key={version.id}>
                  {/* Group header */}
                  <div className="px-5 py-2.5 bg-muted/20 flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">{version.name}</span>
                    <span className="text-[9px] font-medium bg-amber-50 text-amber-700 border border-amber-200 rounded-full px-1.5 py-0.5">
                      {plans.length} pending
                    </span>
                  </div>
                  {/* Plan rows */}
                  {plans.map(({ plan, routing }) => {
                    const needsUW = routing === 'NEEDS_UW';
                    const needsActuary = !needsUW;
                    return (
                      <div key={plan.planId} className="px-5 py-3 flex items-start justify-between gap-4 hover:bg-muted/10 border-t border-border/20 first:border-t-0">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">{plan.name}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {routing === 'NEEDS_UW'
                              ? 'UW authority band exceeds sales level'
                              : routing === 'NEEDS_PRICING'
                              ? 'Bound card is not the pre-approved card'
                              : routing.replace(/_/g, ' ')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {needsActuary && (
                            canWrite ? (
                              <Button
                                size="sm" variant="outline"
                                className="text-xs h-7 gap-1"
                                onClick={() => handleDispatchSingle(plan.planId, plan.quoteVersionId, HandoffKind.ACTUARY)}
                              >
                                <Calculator className="size-3" /> Request pricing
                              </Button>
                            ) : (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span>
                                    <Button size="sm" variant="outline" className="text-xs h-7" disabled>
                                      Request pricing
                                    </Button>
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>{l0Tip}</TooltipContent>
                              </Tooltip>
                            )
                          )}
                          {needsUW && (
                            canWrite ? (
                              <Button
                                size="sm" variant="outline"
                                className="text-xs h-7 gap-1"
                                onClick={() => handleDispatchSingle(plan.planId, plan.quoteVersionId, HandoffKind.UW)}
                              >
                                <ShieldCheck className="size-3" /> Refer UW
                              </Button>
                            ) : (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span>
                                    <Button size="sm" variant="outline" className="text-xs h-7" disabled>
                                      Refer UW
                                    </Button>
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>{l0Tip}</TooltipContent>
                              </Tooltip>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ) : tasks.length > 0 ? (
          <div className="rounded-xl border border-border/50 bg-muted/10 px-5 py-8 text-center">
            <CheckCircle2 className="size-5 text-green-500 mx-auto mb-2" />
            <p className="text-sm font-medium text-muted-foreground">
              Nothing pending — every out-of-appetite plan across all versions has been dispatched.
            </p>
          </div>
        ) : null}

        {/* P-SUMMARY — Pre-approved (STP) recap */}
        {stpPlans.length > 0 && (
          <div className="rounded-xl border border-green-200 bg-green-50/60 overflow-hidden">
            <div className="px-5 py-4 border-b border-green-200 flex items-center gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-green-900">Pre-approved · Straight-through</h2>
                  <span className="text-[9px] font-semibold bg-green-100 text-green-700 border border-green-300 rounded-full px-2 py-0.5 uppercase tracking-wide">STP</span>
                </div>
                <p className="text-xs text-green-700 mt-0.5">These plans clear the appetite check — no dispatch needed.</p>
              </div>
            </div>
            <div className="divide-y divide-green-200">
              {stpPlans.map(({ plan, version }) => (
                <div key={plan.planId} className="px-5 py-3 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-green-900">{plan.name}</span>
                    {version && <span className="text-green-700 text-[11px]">{version.name}</span>}
                  </div>
                  <CheckCircle2 className="size-4 text-green-500 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </TooltipProvider>
  );
}
