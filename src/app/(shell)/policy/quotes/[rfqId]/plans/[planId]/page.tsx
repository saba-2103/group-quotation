'use client';

import { Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ChevronLeft,
  Pencil,
  Lock,
  Package,
  Layers,
  Users,
  ShieldCheck,
  CreditCard,
  GitMerge,
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { RfqBundleProvider, useRfqBundle } from '@/context/RfqBundleContext';
import { SumAssuredBasis, PlanHandoffStatus, VersionStatus } from '@/lib/types';
import type { Plan } from '@/lib/types';
import { PRODUCT_CATALOG, RATE_CARDS } from '@/lib/constants';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(n: number | undefined, unit?: string): string {
  if (n === undefined || n === null) return '—';
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)} Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(2)} L`;
  return `₹${n.toLocaleString('en-IN')}${unit ? ' ' + unit : ''}`;
}

function Tile({ label, value, sub, accent }: { label: string; value: React.ReactNode; sub?: string; accent?: string }) {
  return (
    <div className={cn('rounded-xl border p-4 flex flex-col gap-1', accent ?? 'border-border/50 bg-card')}>
      <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="text-xl font-black text-foreground leading-none tabular-nums">{value}</p>
      {sub && <p className="text-[10px] text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

const HANDOFF_META: Record<PlanHandoffStatus, { label: string; cls: string; heroCls: string; icon: React.ComponentType<{ className?: string }> }> = {
  [PlanHandoffStatus.DRAFT]:              { label: 'Draft',             cls: 'bg-zinc-100 text-zinc-600 border-zinc-200',        heroCls: 'from-muted/50 to-muted/10',               icon: Clock         },
  [PlanHandoffStatus.PRICING_REQUESTED]:  { label: 'Pricing Requested', cls: 'bg-sky-50 text-sky-700 border-sky-200',            heroCls: 'from-sky-50/70 to-blue-50/20',            icon: Clock         },
  [PlanHandoffStatus.UW_REFERRED]:        { label: 'UW Referred',       cls: 'bg-orange-50 text-orange-700 border-orange-200',   heroCls: 'from-orange-50/70 to-amber-50/20',        icon: AlertTriangle },
  [PlanHandoffStatus.PRICED]:             { label: 'Priced',            cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', heroCls: 'from-emerald-50/70 to-green-50/20',       icon: CheckCircle2  },
  [PlanHandoffStatus.RETURNED]:           { label: 'Returned',          cls: 'bg-red-50 text-red-700 border-red-200',            heroCls: 'from-red-50/60 to-rose-50/20',            icon: AlertTriangle },
};

// ─── Inner ────────────────────────────────────────────────────────────────────

function PlanDetailInner({ rfqId, planId }: { rfqId: string; planId: string }) {
  const router = useRouter();
  const { bundle } = useRfqBundle();

  if (!bundle) return null;

  const plan = bundle.plans.find((p: Plan) => p.planId === planId);

  if (!plan) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3">
        <p className="text-sm font-semibold">Plan not found</p>
        <p className="text-xs text-muted-foreground">Plan ID: {planId}</p>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => router.back()}>
          <ChevronLeft className="size-3 mr-1" /> Back
        </Button>
      </div>
    );
  }

  const version    = bundle.quoteVersions.find((v) => v.id === plan.quoteVersionId);
  const isFrozen   = version?.status === VersionStatus.FROZEN;
  const product    = PRODUCT_CATALOG.find((p) => p.id === plan.productCode);
  const rateCard   = RATE_CARDS.find((c) => c.ref === plan.rateCardRef);
  const subsidiary = (bundle.subsidiaries ?? []).find((s) => s.subsidiaryId === plan.subsidiaryScope);
  const handoff    = HANDOFF_META[plan.handoffStatus] ?? HANDOFF_META[PlanHandoffStatus.DRAFT];
  const HandoffIcon = handoff.icon;

  const saDisplay =
    plan.sumAssuredBasis === SumAssuredBasis.FLAT          ? fmt(plan.flatSi) :
    plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE ? `${plan.salaryMultiple ?? '—'}×` : 'By grade slab';
  const saSubDisplay =
    plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE ? 'of annual salary' :
    plan.sumAssuredBasis === SumAssuredBasis.FLAT            ? 'flat sum assured'  : 'per grade slab';

  const completeness = plan.completeness ?? 0;

  return (
    <div className="flex flex-col h-screen bg-background overflow-hidden">

      {/* ── Hero header ─────────────────────────────────────────────────────── */}
      <div className={cn('shrink-0 bg-gradient-to-br border-b border-border/40 px-5 pt-4 pb-5', handoff.heroCls)}>
        {/* Top row: back + actions */}
        <div className="flex items-center justify-between mb-3">
          <button
            type="button"
            onClick={() => router.push(plan.quoteVersionId ? `/policy/quotes/${rfqId}/${plan.quoteVersionId}` : `/policy/quotes/${rfqId}`)}
            className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft className="size-3.5" />
            {version ? `Version ${version.versionNo}` : 'Back'}
          </button>
          <div className="flex items-center gap-2">
            {isFrozen ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-background/60 rounded-md px-2.5 py-1 border border-border/50">
                <Lock className="size-3" /> Frozen
              </span>
            ) : (
              <Button size="sm" variant="outline" className="h-7 text-xs gap-1 bg-background/70 hover:bg-background"
                onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${plan.quoteVersionId}&planId=${planId}`)}>
                <Pencil className="size-3" /> Edit
              </Button>
            )}
          </div>
        </div>

        {/* Employer breadcrumb */}
        <p className="text-[10px] text-muted-foreground mb-1">{bundle.employerName}</p>

        {/* Plan name — hero typography */}
        <h1 className="text-[24px] font-black text-foreground leading-tight tracking-tight mb-1">
          {plan.name}
        </h1>

        {/* Chips row */}
        <div className="flex items-center gap-2 flex-wrap mt-1.5 mb-3.5">
          <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-foreground/[0.07] border border-foreground/[0.06] text-foreground/50">
            {plan.planNumber}
          </span>
          {plan.productCode && (
            <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-foreground/[0.07] border border-foreground/[0.06] text-foreground/50">
              {plan.productCode}
            </span>
          )}
          <span className={cn('inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1 rounded-full border', handoff.cls)}>
            <HandoffIcon className="size-3" />
            {handoff.label}
          </span>
          {subsidiary && (
            <span className="inline-flex items-center gap-1 text-[10px] px-2.5 py-1 rounded-full border border-border/60 bg-background/50 text-foreground/70">
              <Building2 className="size-3 text-muted-foreground" />
              {subsidiary.name}
              <span className="font-mono text-muted-foreground">({subsidiary.code})</span>
            </span>
          )}
        </div>

        {/* Completeness bar */}
        <div className="flex items-center gap-2.5">
          <div className="flex-1 h-1.5 rounded-full bg-black/[0.08] overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all duration-500',
                completeness >= 80 ? 'bg-green-500' : completeness >= 40 ? 'bg-amber-400' : 'bg-red-400')}
              style={{ width: `${completeness}%` }}
            />
          </div>
          <span className={cn('text-[11px] font-black tabular-nums shrink-0',
            completeness >= 80 ? 'text-green-700' : completeness >= 40 ? 'text-amber-700' : 'text-red-600')}>
            {completeness}%
          </span>
          <span className="text-[10px] text-muted-foreground shrink-0">complete</span>
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-5 py-5 flex flex-col gap-5">

          {/* ── Row 1: Product identity + Coverage hero ── */}
          <div className="grid grid-cols-2 gap-4">

            {/* Product identity */}
            <div className="rounded-2xl border border-border/50 bg-card overflow-hidden flex flex-col">
              <div className="px-5 pt-4 pb-3 border-b border-border/40">
                <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-1">Product</p>
                <p className="text-xl font-black text-foreground leading-tight">
                  {product?.name ?? plan.productCode ?? '—'}
                </p>
                {product?.name && plan.productCode && (
                  <p className="text-[10px] font-mono text-muted-foreground mt-0.5">{plan.productCode}</p>
                )}
              </div>
              <div className="px-5 py-3 flex flex-col gap-2 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">Plan number</span>
                  <span className="text-[11px] font-mono text-foreground">{plan.planNumber ?? '—'}</span>
                </div>
                {plan.effectiveFrom && (
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground">Effective</span>
                    <span className="text-[11px] text-foreground">
                      {plan.effectiveFrom}
                      {plan.effectiveTo ? <> <ArrowRight className="size-2.5 inline mx-0.5" /> {plan.effectiveTo}</> : ''}
                    </span>
                  </div>
                )}
                {rateCard && (
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground">Insurer</span>
                    <span className="text-[11px] font-semibold text-foreground">{rateCard.insurer}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">Scope</span>
                  <span className="text-[11px] text-foreground">{subsidiary ? subsidiary.name : 'Whole group'}</span>
                </div>
              </div>
            </div>

            {/* Coverage hero */}
            <div className="rounded-2xl border border-border/50 bg-card overflow-hidden flex flex-col">
              <div className="px-5 pt-4 pb-3 border-b border-border/40">
                <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-1">Sum Assured</p>
                <p className="text-3xl font-black text-foreground leading-none tabular-nums">{saDisplay}</p>
                <p className="text-[10px] text-muted-foreground mt-1">{saSubDisplay}</p>
              </div>
              <div className="px-5 py-3 flex flex-col gap-2 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">Cover pattern</span>
                  <span className="text-[11px] font-semibold text-foreground">{plan.coverPattern?.replace(/_/g, ' ') ?? '—'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">SA basis</span>
                  <span className="text-[11px] text-foreground">{plan.sumAssuredBasis?.replace(/_/g, ' ') ?? '—'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Benefits & exclusions ── */}
          {((plan.benefits?.length ?? 0) > 0 || (plan.excludedClauses?.length ?? 0) > 0) && (
            <div className="rounded-2xl border border-border/50 bg-card px-5 py-4">
              <div className="flex items-center gap-2 mb-3">
                <Layers className="size-3.5 text-muted-foreground" />
                <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Benefits & Exclusions</p>
              </div>
              {(plan.benefits?.length ?? 0) > 0 && (
                <div className="mb-3">
                  <p className="text-[10px] text-muted-foreground mb-1.5">Covered</p>
                  <div className="flex flex-wrap gap-1.5">
                    {plan.benefits!.map((b) => (
                      <span key={b} className="text-[10px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
                        {b}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {(plan.excludedClauses?.length ?? 0) > 0 && (
                <div>
                  <p className="text-[10px] text-muted-foreground mb-1.5">Excluded clauses</p>
                  <div className="flex flex-wrap gap-1.5">
                    {plan.excludedClauses!.map((ec) => (
                      <span key={ec.code} className="text-[10px] font-medium px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-red-700">
                        {ec.code}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Eligibility ── */}
          <div className="rounded-2xl border border-border/50 bg-card px-5 py-4">
            <div className="flex items-center gap-2 mb-4">
              <Users className="size-3.5 text-muted-foreground" />
              <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Eligibility</p>
            </div>
            {/* Age range tiles */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              <Tile label="Min entry age" value={plan.minEntryAge !== undefined ? `${plan.minEntryAge}` : '—'} sub="years" />
              <Tile label="Max entry age" value={plan.maxEntryAge !== undefined ? `${plan.maxEntryAge}` : '—'} sub="years" />
              <Tile label="Cessation age" value={plan.cessationAge !== undefined ? `${plan.cessationAge}` : '—'} sub="years" />
            </div>
            {/* Age continuum bar */}
            {plan.minEntryAge !== undefined && plan.cessationAge !== undefined && (
              <div className="mb-4">
                <div className="relative h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="absolute h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-500"
                    style={{
                      left:  `${(plan.minEntryAge / plan.cessationAge) * 100}%`,
                      right: '0%',
                    }}
                  />
                </div>
                <div className="flex justify-between mt-1">
                  <span className="text-[9px] text-muted-foreground">0</span>
                  <span className="text-[9px] text-muted-foreground">{plan.cessationAge} yrs</span>
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2">
              {plan.livesCovered && (
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">Lives covered</span>
                  <span className="text-[11px] font-semibold text-foreground">{plan.livesCovered.replace(/_/g, ' ')}</span>
                </div>
              )}
              {(plan.allowedEmploymentTypes?.length ?? 0) > 0 && (
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[10px] text-muted-foreground shrink-0">Employment types</span>
                  <div className="flex flex-wrap gap-1 justify-end">
                    {plan.allowedEmploymentTypes!.map((et) => (
                      <span key={et} className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-muted border border-border/60 text-foreground/75">{et}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ── Rate card spotlight + UW row ── */}
          <div className="grid grid-cols-2 gap-4">

            {/* Rate card */}
            <div className="rounded-2xl border border-border/50 bg-card overflow-hidden flex flex-col">
              <div className="flex items-center gap-2 px-5 pt-4 mb-3">
                <CreditCard className="size-3.5 text-muted-foreground" />
                <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Rate Card</p>
              </div>
              {rateCard ? (
                <>
                  <div className="px-5 pb-4 border-b border-border/40">
                    <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-1">Blended rate</p>
                    <p className="text-[32px] font-black tabular-nums text-foreground leading-none">
                      {rateCard.blendedRatePermille}<span className="text-base font-semibold text-muted-foreground ml-0.5">‰</span>
                    </p>
                  </div>
                  <div className="px-5 py-3 flex flex-col gap-2 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-muted-foreground">Card name</span>
                      <span className="text-[11px] font-semibold text-foreground text-right max-w-[60%] leading-snug">{rateCard.name}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-muted-foreground">Ref</span>
                      <span className="text-[11px] font-mono text-foreground">{rateCard.ref}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-muted-foreground">Insurer</span>
                      <span className="text-[11px] font-semibold text-foreground">{rateCard.insurer}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-muted-foreground">Valid</span>
                      <span className="text-[10px] text-foreground">{rateCard.effectiveFrom} → {rateCard.effectiveTo}</span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="px-5 pb-5 flex-1">
                  <p className="text-[11px] text-muted-foreground italic">
                    {plan.rateCardRef ? `Ref: ${plan.rateCardRef} (not in catalog)` : 'No rate card bound'}
                  </p>
                </div>
              )}
            </div>

            {/* UW & STP */}
            <div className="rounded-2xl border border-border/50 bg-card px-5 py-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-3.5 text-muted-foreground" />
                <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">UW & STP</p>
              </div>
              {plan.uwMethod && (
                <div>
                  <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-semibold mb-1">Method</p>
                  <span className="inline-block text-[11px] font-semibold px-3 py-1 rounded-full bg-muted border border-border/60 text-foreground">
                    {plan.uwMethod}
                  </span>
                </div>
              )}
              <div>
                <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-semibold mb-1">FCL posture</p>
                <span className={cn(
                  'inline-block text-[11px] font-semibold px-3 py-1 rounded-full border',
                  plan.fclInherited
                    ? 'bg-sky-50 border-sky-200 text-sky-700'
                    : 'bg-muted border-border/60 text-foreground',
                )}>
                  {plan.fclInherited ? 'Inherited from version' : (plan.fclPatternOverride?.replace(/_/g, ' ') ?? '—')}
                </span>
              </div>
              {plan.evidencePack && (
                <div>
                  <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-semibold mb-1">Evidence pack</p>
                  <span className="inline-block text-[11px] font-semibold px-3 py-1 rounded-full bg-muted border border-border/60 text-foreground">
                    {plan.evidencePack.replace(/_/g, ' ')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* ── Deviations ── */}
          <div className="rounded-2xl border border-border/50 bg-card px-5 py-4">
            <div className="flex items-center gap-2 mb-3">
              <GitMerge className="size-3.5 text-muted-foreground" />
              <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Deviations</p>
            </div>
            {(plan as any).deviations?.length > 0 ? (
              <div className="flex flex-col gap-2">
                {(plan as any).deviations.map((dev: any, i: number) => (
                  <div key={i} className={cn(
                    'rounded-xl border px-4 py-3 flex items-start justify-between gap-3',
                    dev.status === 'APPROVED' ? 'bg-emerald-50/50 border-emerald-200' :
                    dev.status === 'DECLINED' ? 'bg-red-50/40 border-red-200' :
                    'bg-muted/30 border-border/50',
                  )}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        <span className="text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded bg-foreground/[0.07] text-foreground/60">
                          {typeof dev.scope === 'string' ? dev.scope.replace(/_/g, ' ') : dev.scope}
                        </span>
                        <span className="text-[12px] font-semibold text-foreground">{dev.what}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        <span className="line-through opacity-60">{dev.baseline}</span>
                        <ArrowRight className="size-2.5 inline mx-1" />
                        <span className="font-semibold text-foreground">{dev.negotiated}</span>
                      </p>
                      {dev.reason && <p className="text-[11px] text-muted-foreground italic mt-1 leading-snug">{dev.reason}</p>}
                    </div>
                    <span className={cn(
                      'text-[10px] font-semibold rounded-full px-2.5 py-0.5 border shrink-0 mt-0.5',
                      dev.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                      dev.status === 'DECLINED' ? 'bg-red-50 text-red-700 border-red-200' :
                      'bg-muted text-muted-foreground border-border',
                    )}>
                      {dev.status ?? 'Draft'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground italic py-1">No deviations recorded.</p>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

function PlanDetailPage() {
  const { rfqId, planId } = useParams<{ rfqId: string; planId: string }>();
  return (
    <RfqBundleProvider rfqId={rfqId}>
      <Suspense fallback={null}>
        <PlanDetailInner rfqId={rfqId} planId={planId} />
      </Suspense>
    </RfqBundleProvider>
  );
}

export default PlanDetailPage;
