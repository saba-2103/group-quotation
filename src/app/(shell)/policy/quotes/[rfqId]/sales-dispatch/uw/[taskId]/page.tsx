'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { formatDistanceToNow, format } from 'date-fns';
import {
  AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, ChevronUp,
  Clock, Plus, Trash2, XCircle, AlertCircle, RotateCcw, Lock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { RfqBundleProvider, useRfqBundle } from '@/context/RfqBundleContext';
import { useBreadcrumbStore } from '@/stores/breadcrumbStore';
import { useHandoffStore } from '@/stores/handoffStore';
import { useRole } from '@/hooks/useRole';
import { HandoffStatus, HandoffKind, SumAssuredBasis, CensusQuality } from '@/lib/types';
import type { HandoffTask, Plan, RfqBundle } from '@/lib/types';

// ─── Types ────────────────────────────────────────────────────────────────────

type DecisionType = 'APPROVE' | 'APPROVE_WITH_CONDITIONS' | 'RETURN';

const MISSING_ITEMS = [
  { id: 'census_dob',        label: 'Census: date-of-birth missing' },
  { id: 'census_si',         label: 'Census: sum insured missing' },
  { id: 'census_exceptions', label: 'Census: exceptions unresolved' },
  { id: 'claims_large',      label: 'Claims experience: large losses declaration missing (mandatory for >500 lives)' },
  { id: 'claims_years',      label: 'Claims experience: insufficient years on file' },
  { id: 'hazard_profile',    label: 'Occupational hazard profile: not declared' },
  { id: 'plan_rationale',    label: 'Plan rationale: note missing from Sales' },
  { id: 'other',             label: 'Other' },
] as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n); }
function fmtCr(n: number) { return `₹${n.toFixed(1)}Cr`; }
function fmtDate(iso?: string | null) { if (!iso) return '—'; return format(new Date(iso), 'dd MMM yyyy, HH:mm'); }
function fmtDateShort(iso?: string | null) { if (!iso) return '—'; return formatDistanceToNow(new Date(iso), { addSuffix: true }); }

function getSlaInfo(task: HandoffTask) {
  const deadline = new Date(task.requestedAt).getTime() + task.slaHours * 3600000;
  const msRemaining = deadline - Date.now();
  const hRemaining = msRemaining / 3600000;
  const overdue = msRemaining < 0;
  const h = Math.abs(Math.floor(hRemaining));
  const m = Math.floor((Math.abs(hRemaining) - Math.floor(Math.abs(hRemaining))) * 60);
  const label = overdue ? `Overdue by ${h}h ${m}m` : `${h}h ${m}m remaining`;
  return { overdue, hRemaining, label };
}

function calcTotalSaCr(plan: Plan, bundle: RfqBundle): number {
  const lives = plan.lives ?? bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;
  if (plan.sumAssuredBasis === SumAssuredBasis.FLAT && plan.flatSi) return (plan.flatSi * lives) / 1e7;
  if (plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE && plan.salaryMultiple) {
    const avgSA = bundle.headcountData?.grades[0]?.avgSumAssured ?? 2000000;
    return (avgSA * lives) / 1e7;
  }
  if (bundle.headcountData?.grades?.length) {
    return bundle.headcountData.grades.reduce((s, g) => s + g.lives * g.avgSumAssured, 0) / 1e7;
  }
  return 0;
}

function getAuthorityRequired(totalSaCr: number, hazardClass: string): 'DESK' | 'SENIOR' | 'CHIEF' {
  if (hazardClass === 'SPECIAL') return 'CHIEF';
  if (hazardClass === 'HIGH') return totalSaCr > 50 ? 'CHIEF' : 'SENIOR';
  return totalSaCr > 100 ? 'CHIEF' : totalSaCr > 25 ? 'SENIOR' : 'DESK';
}

function getStpBlockReason(bundle: RfqBundle): string {
  const h = bundle.mphProfile?.hazardClass;
  if (h === 'SPECIAL') return 'Hazard class SPECIAL — requires Chief UW review';
  if (h === 'HIGH') return 'Hazard class HIGH — requires manual UW review';
  const band = bundle.mphAppetite?.uwAuthorityBand ?? '';
  if (!band.toUpperCase().includes('SALES')) return `UW authority band (${band}) exceeds sales desk threshold`;
  return 'Plan configuration requires underwriter review';
}

function saBasisLabel(plan: Plan): string {
  if (plan.sumAssuredBasis === SumAssuredBasis.FLAT) return `Flat ${fmtINR(plan.flatSi ?? 0)} per life`;
  if (plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE) return `Multiple of salary — ${plan.salaryMultiple ?? '—'}×`;
  return 'Grade slab';
}

// ─── Evidence panel shell ─────────────────────────────────────────────────────

function EP({ label, children, panelRef, className }: {
  label: string; children: React.ReactNode;
  panelRef?: React.RefObject<HTMLDivElement | null>;
  className?: string;
}) {
  return (
    <div ref={panelRef} className={cn('rounded-xl bg-white border border-border/50 px-6 py-5 flex flex-col gap-4 shadow-sm', className)}>
      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

// ─── Zone 1 — Signal bar ──────────────────────────────────────────────────────

function SignalBar({ bundle, task, plan, censusPanelRef, decided }: {
  bundle: RfqBundle; task: HandoffTask; plan: Plan | undefined;
  censusPanelRef: React.RefObject<HTMLDivElement | null>;
  decided: boolean;
}) {
  const hazardClass = bundle.mphProfile?.hazardClass ?? 'LOW';
  const totalSaCr = plan ? calcTotalSaCr(plan, bundle) : 0;
  const authorityRequired = getAuthorityRequired(totalSaCr, hazardClass);
  const withinAuthority = authorityRequired !== 'CHIEF';
  const sla = getSlaInfo(task);
  const cs = bundle.censusSummary;
  const censusGood = cs?.quality?.trafficLight === CensusQuality.G;

  const hazardTextCls: Record<string, string> = {
    HIGH: 'text-destructive', MEDIUM: 'text-amber-600',
    LOW: 'text-emerald-600', SPECIAL: 'text-purple-600',
  };
  const slaTextCls = sla.overdue ? 'text-destructive' : sla.hRemaining <= 12 ? 'text-amber-600' : 'text-emerald-600';

  return (
    <div className="shrink-0 px-4 py-3 border-b border-border/40 bg-muted/10">
      <div className="flex items-stretch gap-2">

        {/* Risk Class */}
        <div className={cn(
          'flex-1 rounded-lg border px-4 py-3 flex flex-col gap-1',
          hazardClass === 'HIGH' ? 'border-red-200 bg-red-50/40' :
          hazardClass === 'MEDIUM' ? 'border-amber-200 bg-amber-50/40' :
          hazardClass === 'SPECIAL' ? 'border-purple-200 bg-purple-50/40' :
          'border-emerald-200 bg-emerald-50/40'
        )}>
          <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Risk Class</span>
          <span className={cn('text-[20px] font-bold leading-none tracking-tight', hazardTextCls[hazardClass] ?? 'text-foreground')}>
            {hazardClass}
          </span>
          <span className="text-[11px] text-muted-foreground">{hazardClass} hazard</span>
        </div>

        {/* Authority */}
        <div className={cn(
          'flex-1 rounded-lg border px-4 py-3 flex flex-col gap-1',
          withinAuthority ? 'border-emerald-200 bg-emerald-50/40' : 'border-red-200 bg-red-50/40'
        )}>
          <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Authority</span>
          <span className={cn('flex items-center gap-1.5 text-[13px] font-semibold leading-none mt-0.5', withinAuthority ? 'text-emerald-700' : 'text-destructive')}>
            {withinAuthority
              ? <><CheckCircle2 className="size-3.5 shrink-0" /> Within authority</>
              : <><XCircle className="size-3.5 shrink-0" /> Escalate to Chief</>
            }
          </span>
          <span className="text-[11px] text-muted-foreground">Req: {authorityRequired} · You: SENIOR</span>
        </div>

        {/* SLA */}
        <div className={cn(
          'flex-1 rounded-lg border px-4 py-3 flex flex-col gap-1',
          decided ? 'border-emerald-200 bg-emerald-50/40' :
          sla.overdue ? 'border-red-200 bg-red-50/40' :
          sla.hRemaining <= 12 ? 'border-amber-200 bg-amber-50/40' :
          'border-emerald-200 bg-emerald-50/40'
        )}>
          <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">SLA</span>
          <span className={cn('text-[13px] font-semibold leading-none mt-0.5 tabular-nums', decided ? 'text-emerald-600' : slaTextCls)}>
            {decided ? 'Decided ✓' : sla.label}
          </span>
          <span className="text-[11px] text-muted-foreground">{task.slaHours}h window from referral</span>
        </div>

        {/* Census */}
        <div className={cn(
          'flex-1 rounded-lg border px-4 py-3 flex flex-col gap-1',
          censusGood ? 'border-emerald-200 bg-emerald-50/40' : 'border-red-200 bg-red-50/40'
        )}>
          <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Census</span>
          <button
            className="text-left mt-0.5"
            onClick={() => censusPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            <span className={cn('text-[13px] font-semibold leading-none', censusGood ? 'text-emerald-700' : 'text-destructive')}>
              {censusGood
                ? <>{cs?.totalLives?.toLocaleString('en-IN') ?? '—'} lives · Complete ✓</>
                : <>Incomplete ✕</>
              }
            </span>
          </button>
          <span className="text-[11px] text-muted-foreground">↑ jump to census</span>
        </div>

      </div>
    </div>
  );
}

// ─── Zone 2 — Human context ───────────────────────────────────────────────────

function HumanContextZone({ task, plan, bundle }: { task: HandoffTask; plan: Plan | undefined; bundle: RfqBundle }) {
  const totalSaCr = plan ? calcTotalSaCr(plan, bundle) : 0;
  const fclReq = plan?.flatSi ?? null;

  return (
    <div className="shrink-0 px-6 py-6 flex flex-col gap-5">
      {/* Blockquote */}
      <div>
        <blockquote className="border-l-[3px] border-primary bg-muted/20 px-5 py-4 rounded-r-lg">
          {task.note ? (
            <p className="text-[18px] italic leading-[1.7] text-foreground">{task.note}</p>
          ) : (
            <p className="text-[18px] italic leading-[1.7] text-muted-foreground">No escalation note provided.</p>
          )}
        </blockquote>
        <p className="text-[14px] text-muted-foreground mt-2">
          STP blocked: {getStpBlockReason(bundle)}
        </p>
      </div>

      {/* Metric trio */}
      <div className="flex items-start gap-12">
        <div>
          <p className="text-[28px] font-semibold tabular-nums leading-none">{totalSaCr > 0 ? fmtCr(totalSaCr) : '—'}</p>
          <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-2">Total Sum Assured</p>
        </div>
        <div className="h-10 w-px bg-border/40 self-stretch mt-1" />
        <div>
          <p className="text-[28px] font-semibold tabular-nums leading-none">{fclReq ? fmtINR(fclReq) : '—'}</p>
          <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-2">FCL Requested</p>
        </div>
        <div className="h-10 w-px bg-border/40 self-stretch mt-1" />
        <div>
          <p className="text-[28px] font-semibold tabular-nums leading-none">—</p>
          <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-2">NML Requested</p>
        </div>
      </div>
      <p className="text-[12px] italic text-muted-foreground -mt-2">Sales-requested limits — UW sets governing limits in the decision panel.</p>
    </div>
  );
}

// ─── Panel A — Risk Profile ────────────────────────────────────────────────────

function PanelA_RiskProfile({ bundle }: { bundle: RfqBundle }) {
  const p = bundle.mphProfile;
  const a = bundle.mphAppetite;
  if (!p) return null;

  const hazardousEst = p.hazardousRoles ? Math.max(0, 100 - p.whiteCollarPct - p.blueCollarPct) : 0;

  return (
    <EP label="Risk Profile">
      <div className="flex items-start gap-10">
        {/* Left: facts */}
        <div className="flex flex-col gap-3 flex-1 text-[14px]">
          <div>
            <p className="font-medium">{p.industry}</p>
            <p className="text-[12px] text-muted-foreground mt-0.5">Industry classification</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="text-[12px] bg-muted border border-border/40 px-2 py-0.5 rounded-full text-muted-foreground">{p.zones} geographic zone{p.zones !== 1 ? 's' : ''}</span>
            <span className={cn('text-[12px] border px-2 py-0.5 rounded-full font-medium',
              bundle.businessType === 'NEW' ? 'bg-blue-50 border-blue-200 text-blue-700' :
              bundle.businessType === 'RENEWAL' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' :
              'bg-amber-50 border-amber-200 text-amber-700'
            )}>{p.businessType ?? bundle.businessType}</span>
          </div>
          {a && (
            <div className="flex flex-col gap-1.5 pt-3 border-t border-border/30 text-[13px]">
              <div className="flex items-center justify-between"><span className="text-muted-foreground">Appetite category</span><span>{a.category}</span></div>
              <div className="flex items-center justify-between"><span className="text-muted-foreground">Pre-approved discount</span><span>up to {a.maxDiscountPct}%</span></div>
              <div className="flex items-center justify-between"><span className="text-muted-foreground">UW authority band</span><span>{a.uwAuthorityBand}</span></div>
            </div>
          )}
        </div>

        {/* Right: occupation bar */}
        <div className="flex flex-col gap-2 w-56 shrink-0">
          <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Occupation Mix</p>
          <div className="h-7 rounded-full overflow-hidden flex text-[11px] font-semibold">
            <div className="flex items-center justify-center bg-emerald-100 text-emerald-800 overflow-hidden" style={{ width: `${p.whiteCollarPct}%` }}>
              {p.whiteCollarPct >= 15 ? `${p.whiteCollarPct}%` : null}
            </div>
            <div className="flex items-center justify-center bg-amber-100 text-amber-800 overflow-hidden" style={{ width: `${p.blueCollarPct}%` }}>
              {p.blueCollarPct >= 15 ? `${p.blueCollarPct}%` : null}
            </div>
            {hazardousEst > 0 && (
              <div className="flex items-center justify-center bg-red-100 text-red-800 overflow-hidden" style={{ width: `${hazardousEst}%` }}>
                {hazardousEst >= 10 ? `${hazardousEst}%` : null}
              </div>
            )}
          </div>
          <p className="text-[12px] text-muted-foreground leading-relaxed">
            White-collar {p.whiteCollarPct}% · Blue-collar {p.blueCollarPct}%{hazardousEst > 0 ? ` · Hazardous ${hazardousEst}%` : ''}
          </p>
          <div className="flex flex-col gap-1 text-[11px]">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-emerald-200 shrink-0" />White-collar</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-amber-200 shrink-0" />Blue-collar</span>
            {hazardousEst > 0 && <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-red-200 shrink-0" />Hazardous</span>}
          </div>
        </div>
      </div>
    </EP>
  );
}

// ─── Panel B — Census Quality ─────────────────────────────────────────────────

function PanelB_Census({ bundle, panelRef }: { bundle: RfqBundle; panelRef: React.RefObject<HTMLDivElement | null> }) {
  const cs = bundle.censusSummary;
  const hc = bundle.headcountData;
  const isGood = cs?.quality?.trafficLight === CensusQuality.G;

  return (
    <EP label="Census Quality" panelRef={panelRef}>
      {!isGood && cs && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
          <AlertCircle className="size-4 shrink-0 text-red-600 mt-0.5" />
          <p className="text-[13px] text-red-700">UW adjudication requires a complete census. Consider returning for information.</p>
        </div>
      )}

      {!cs ? (
        <p className="text-[14px] text-muted-foreground">Census not published.</p>
      ) : isGood ? (
        <p className="text-[14px] text-muted-foreground">Census complete. No exceptions.</p>
      ) : (
        <div className="flex flex-col gap-2 text-[13px]">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Total lives</span>
            <span className="tabular-nums font-medium">{cs.totalLives.toLocaleString('en-IN')}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Quality</span>
            <span className={cn('font-medium', cs.quality.trafficLight === CensusQuality.A ? 'text-amber-700' : 'text-destructive')}>
              {cs.quality.trafficLight === CensusQuality.A ? 'Average — minor issues' : 'Poor — unresolved exceptions'}
            </span>
          </div>
        </div>
      )}

      {hc && hc.grades.length > 0 && (
        <div className="pt-3 border-t border-border/30">
          <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mb-2">Grade Distribution</p>
          {/* Mini stacked bar for occupational mix by grade */}
          <div className="flex flex-col gap-1.5 text-[13px]">
            {hc.grades.map(g => (
              <div key={g.grade} className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground truncate w-28">{g.grade}</span>
                <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-blue-400 rounded-full" style={{ width: `${Math.round(g.lives / hc.totalLives * 100)}%` }} />
                </div>
                <span className="tabular-nums w-20 text-right">{g.lives.toLocaleString('en-IN')} lives</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </EP>
  );
}

// ─── Panel C — Claims Experience ──────────────────────────────────────────────

function PanelC_Claims({ bundle }: { bundle: RfqBundle }) {
  const cx = bundle.claimsExperience;
  const lives = bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;
  const over500 = lives > 500;
  if (!cx && !over500) return null;

  if (!cx) {
    return (
      <EP label="Claims Experience">
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
          <AlertCircle className="size-4 shrink-0 text-red-600 mt-0.5" />
          <p className="text-[13px] text-red-700">No claims experience on file. Declaration is mandatory for groups above 500 lives. Consider returning for information.</p>
        </div>
      </EP>
    );
  }

  const avgLr = cx.years.length > 0 ? cx.years.reduce((s, y) => s + y.lossRatio, 0) / cx.years.length : 0;
  const lrColor = avgLr > 100 ? 'text-destructive' : avgLr > 80 ? 'text-amber-600' : avgLr > 60 ? 'text-amber-500' : 'text-emerald-600';

  return (
    <EP label="Claims Experience">
      {/* Overall LR — large number above table */}
      <div>
        <p className={cn('text-[28px] font-semibold tabular-nums leading-none', lrColor)}>{avgLr.toFixed(1)}%</p>
        <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mt-1.5">
          Overall Loss Ratio ({cx.years.length}-year average)
        </p>
      </div>

      {cx.years.length > 0 && (
        <div className="rounded-lg overflow-hidden border border-border/30">
          <table className="w-full">
            <thead>
              <tr className="bg-muted/30">
                {['Policy year', 'Premium (₹)', 'Claims (₹)', 'Loss ratio'].map(h => (
                  <th key={h} className="px-4 py-2 text-left text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cx.years.map(y => {
                const rowBg = y.lossRatio > 100 ? 'bg-red-50/60' : y.lossRatio > 70 ? 'bg-amber-50/50' : '';
                const lrTxt = y.lossRatio > 100 ? 'text-destructive font-semibold' : y.lossRatio > 70 ? 'text-amber-700 font-medium' : '';
                return (
                  <tr key={y.year} className={cn('border-t border-border/20 text-[13px]', rowBg)}>
                    <td className="px-4 py-2">{y.year}</td>
                    <td className="px-4 py-2 tabular-nums">{fmtINR(y.premium)}</td>
                    <td className="px-4 py-2 tabular-nums">{fmtINR(y.claims)}</td>
                    <td className={cn('px-4 py-2 tabular-nums', lrTxt)}>{y.lossRatio.toFixed(1)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {cx.largeLosses.length > 0 && (
        <div className="pt-3 border-t border-border/30">
          <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mb-2">Large losses ({cx.largeLosses.length})</p>
          {cx.largeLosses.map(ll => (
            <div key={ll.id} className="flex items-start gap-4 text-[13px] mb-1.5">
              <span className="text-muted-foreground w-12 shrink-0">{ll.year}</span>
              <span className="flex-1 text-muted-foreground">{ll.cause}</span>
              <span className="tabular-nums font-medium">{fmtINR(ll.amount)}</span>
            </div>
          ))}
        </div>
      )}

      <p className="text-[12px] text-muted-foreground border-t border-border/30 pt-3">
        {cx.years.length >= 3 ? 'Sufficient for experience-rated pricing.' : 'Insufficient years on file — standard assumptions will apply.'}
      </p>
    </EP>
  );
}

// ─── Panel D — Plan Structure ─────────────────────────────────────────────────

function PanelD_PlanStructure({ plan }: { plan: Plan | undefined }) {
  if (!plan) return null;
  const pairs: Array<[string, React.ReactNode]> = [
    ['Plan name', <span className="font-medium">{plan.name}</span>],
    plan.productCode ? ['Product code', <span className="font-mono text-[12px]">{plan.productCode}</span>] : null,
    ['SA basis', saBasisLabel(plan)],
    ['Cover pattern', plan.coverPattern?.replace('_', ' ')],
    ['UW method', 'Manual (referred)'],
    plan.minEntryAge ? ['Age limits', `${plan.minEntryAge}–${plan.maxEntryAge ?? '—'} yrs`] : null,
    plan.livesCovered ? ['Lives covered', plan.livesCovered.replace('_', ' ')] : null,
    plan.evidencePack ? ['Evidence pack', plan.evidencePack.replace(/_/g, ' ')] : null,
    plan.rateCardRef ? ['Rate card', <span className="font-mono text-[12px]">{plan.rateCardRef}</span>] : null,
  ].filter(Boolean) as Array<[string, React.ReactNode]>;

  return (
    <EP label="Plan Being Referred">
      <div className="grid grid-cols-2 gap-x-8 gap-y-2.5 text-[13px]">
        {pairs.map(([label, value]) => (
          <div key={label}>
            <span className="text-muted-foreground">{label}</span>
            <p className="mt-0.5 text-foreground">{value}</p>
          </div>
        ))}
      </div>
      {plan.benefits.length > 0 && (
        <div className="pt-3 border-t border-border/30">
          <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mb-2">Benefits</p>
          <div className="flex flex-wrap gap-1">
            {plan.benefits.map(b => (
              <span key={b} className="text-[11px] bg-muted border border-border/40 px-1.5 py-0.5 rounded text-muted-foreground">{b.replace(/_/g, ' ')}</span>
            ))}
          </div>
        </div>
      )}
    </EP>
  );
}

// ─── Collapsible disclosure panels ───────────────────────────────────────────

function DisclosurePanel({ trigger, children, defaultOpen = false }: { trigger: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl bg-white border border-border/50 overflow-hidden shadow-sm">
      <button
        className="w-full flex items-center justify-between px-6 py-3 hover:bg-muted/20 transition-colors text-left"
        onClick={() => setOpen(o => !o)}
      >
        <span className="text-[13px] text-muted-foreground">{trigger}</span>
        {open ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
      </button>
      {open && <div className="border-t border-border/30 px-6 py-4">{children}</div>}
    </div>
  );
}

// ─── Decision form (UW) ───────────────────────────────────────────────────────

function UwDecisionForm({ task, rfqId, onRecorded }: {
  task: HandoffTask; rfqId: string;
  onRecorded: (type: DecisionType, fcl: string, nml: string, conds: string[], note: string) => void;
}) {
  const { upsertTask } = useHandoffStore();
  const sla = getSlaInfo(task);

  const [decisionType, setDecisionType] = useState<DecisionType | null>(null);
  const [fcl, setFcl] = useState('');
  const [nml, setNml] = useState('');
  const [conditions, setConditions] = useState<string[]>(['']);
  const [decisionNote, setDecisionNote] = useState('');
  const [missingItems, setMissingItems] = useState<string[]>([]);
  const [otherText, setOtherText] = useState('');
  const [returnNote, setReturnNote] = useState('');
  const [returnNoteTouched, setReturnNoteTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (returnNoteTouched) return;
    const draft = missingItems.map(id => {
      if (id === 'other') return otherText || null;
      return MISSING_ITEMS.find(m => m.id === id)?.label ?? null;
    }).filter(Boolean).join('\n');
    setReturnNote(draft);
  }, [missingItems, otherText, returnNoteTouched]);

  const toggleMissing = (id: string) => setMissingItems(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]);

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!decisionType) { e.decisionType = 'Select a decision'; return e; }
    if (decisionType === 'APPROVE' || decisionType === 'APPROVE_WITH_CONDITIONS') {
      if (!fcl.trim()) e.fcl = 'FCL is required';
      if (!nml.trim()) e.nml = 'NML is required';
      if (fcl && nml && Number(fcl) > Number(nml)) e.fcl = 'FCL must be ≤ NML';
      if (!decisionNote.trim()) e.decisionNote = 'Decision note is required';
      if (decisionType === 'APPROVE_WITH_CONDITIONS') {
        if (conditions.filter(c => c.trim()).length === 0) e.conditions = 'Add at least one condition';
      }
    }
    if (decisionType === 'RETURN') {
      if (missingItems.length === 0) e.missingItems = 'Select at least one item';
      if (missingItems.includes('other') && !otherText.trim()) e.otherText = 'Specify';
      if (!returnNote.trim()) e.returnNote = 'Return note is required';
    }
    return e;
  }

  async function handleSubmit() {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setSubmitting(true);
    try {
      if (decisionType === 'RETURN') {
        upsertTask({ ...task, status: HandoffStatus.RETURNED, returnedAt: new Date().toISOString(), returnNote });
        onRecorded('RETURN', '', '', [], returnNote);
      } else {
        const prefix = decisionType === 'APPROVE_WITH_CONDITIONS' ? '[WITH CONDITIONS] ' : '';
        const condStr = conditions.filter(c => c.trim()).join(' | ');
        const fullNote = `${prefix}FCL:${fcl} NML:${nml}${condStr ? ` | Conditions: ${condStr}` : ''} — ${decisionNote}`;
        upsertTask({ ...task, status: HandoffStatus.PUBLISHED, publishedAt: new Date().toISOString(), publishedNote: fullNote });
        onRecorded(decisionType!, fcl, nml, conditions.filter(c => c.trim()), decisionNote);
      }
    } finally { setSubmitting(false); }
  }

  const slaClsBg = sla.overdue ? 'bg-red-50 border-red-200' : sla.hRemaining <= 12 ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200';
  const slaClsTxt = sla.overdue ? 'text-destructive' : sla.hRemaining <= 12 ? 'text-amber-700' : 'text-emerald-700';
  const radioCls = 'flex items-center gap-2 cursor-pointer rounded-lg border px-3 py-2.5 transition-all text-[13px] font-medium';
  const inp = 'w-full rounded-lg border border-border px-3 py-2 text-[13px] focus:outline-none focus:ring-1 focus:ring-ring';

  return (
    <div className="flex flex-col gap-4">
      <div className={cn('flex items-center gap-2 rounded-lg border px-3 py-2.5', slaClsBg)}>
        <Clock className={cn('size-4 shrink-0', slaClsTxt)} />
        <span className={cn('text-[22px] font-mono tabular-nums font-medium leading-none', slaClsTxt)}>{sla.label}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-muted-foreground mb-1">Decision <span className="text-red-500 normal-case tracking-normal text-[12px]">*</span></p>
        {(['APPROVE', 'APPROVE_WITH_CONDITIONS', 'RETURN'] as DecisionType[]).map(dt => (
          <label key={dt} className={cn(radioCls, decisionType === dt ? 'border-foreground bg-foreground/5' : 'border-border/40 hover:border-border')}>
            <input type="radio" name="decision" checked={decisionType === dt} onChange={() => { setDecisionType(dt); setErrors({}); }} className="accent-foreground" />
            {dt === 'APPROVE' ? 'Approve' : dt === 'APPROVE_WITH_CONDITIONS' ? 'Approve with conditions' : 'Return for information'}
          </label>
        ))}
        {errors.decisionType && <p className="text-[11px] text-destructive">{errors.decisionType}</p>}
      </div>

      {(decisionType === 'APPROVE' || decisionType === 'APPROVE_WITH_CONDITIONS') && (
        <div className="flex flex-col gap-3">
          <div>
            <label className="text-[12px] font-medium block mb-1">Free Cover Limit (₹) <span className="text-red-500">*</span></label>
            <input type="number" value={fcl} onChange={e => setFcl(e.target.value)} placeholder="e.g. 5000000" className={inp} />
            <p className="text-[11px] text-muted-foreground mt-0.5">No evidence below this amount.</p>
            {errors.fcl && <p className="text-[11px] text-destructive mt-0.5">{errors.fcl}</p>}
          </div>
          <div>
            <label className="text-[12px] font-medium block mb-1">Non-Medical Limit (₹) <span className="text-red-500">*</span></label>
            <input type="number" value={nml} onChange={e => setNml(e.target.value)} placeholder="e.g. 10000000" className={inp} />
            <p className="text-[11px] text-muted-foreground mt-0.5">Simplified evidence between FCL and NML.</p>
            {errors.nml && <p className="text-[11px] text-destructive mt-0.5">{errors.nml}</p>}
          </div>
          {decisionType === 'APPROVE_WITH_CONDITIONS' && (
            <div>
              <label className="text-[12px] font-medium block mb-1">Conditions <span className="text-red-500">*</span></label>
              {conditions.map((c, i) => (
                <div key={i} className="flex items-center gap-1.5 mb-1.5">
                  <input value={c} onChange={e => setConditions(cds => cds.map((x, idx) => idx === i ? e.target.value : x))} placeholder="Condition…" className="flex-1 rounded-lg border border-border px-3 py-1.5 text-[13px] focus:outline-none focus:ring-1 focus:ring-ring" />
                  {conditions.length > 1 && <button type="button" className="text-muted-foreground hover:text-destructive" onClick={() => setConditions(cds => cds.filter((_, idx) => idx !== i))}><Trash2 className="size-3.5" /></button>}
                </div>
              ))}
              <button type="button" className="flex items-center gap-1 text-[12px] text-primary hover:underline mt-0.5" onClick={() => setConditions(c => [...c, ''])}><Plus className="size-3" /> Add condition</button>
              {errors.conditions && <p className="text-[11px] text-destructive mt-0.5">{errors.conditions}</p>}
            </div>
          )}
          <div>
            <label className="text-[12px] font-medium block mb-1">Decision note <span className="text-red-500">*</span></label>
            <textarea value={decisionNote} onChange={e => setDecisionNote(e.target.value)} rows={3} placeholder="e.g. Standard group, low hazard. FCL ₹50L, NML ₹1Cr." className={cn(inp, 'resize-none')} />
            {errors.decisionNote && <p className="text-[11px] text-destructive">{errors.decisionNote}</p>}
          </div>
          <Button className="w-full gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleSubmit} disabled={submitting}>
            <CheckCircle2 className="size-4" />{submitting ? 'Recording…' : 'Record decision'}
          </Button>
        </div>
      )}

      {decisionType === 'RETURN' && (
        <div className="flex flex-col gap-3">
          <div>
            <label className="text-[12px] font-medium block mb-2">Missing items <span className="text-red-500">*</span></label>
            {MISSING_ITEMS.map(({ id, label }) => (
              <label key={id} className="flex items-start gap-2 mb-2 cursor-pointer">
                <input type="checkbox" checked={missingItems.includes(id)} onChange={() => toggleMissing(id)} className="mt-0.5 accent-foreground shrink-0" />
                <span className="text-[12px] text-foreground leading-relaxed">{label}</span>
              </label>
            ))}
            {missingItems.includes('other') && <input value={otherText} onChange={e => setOtherText(e.target.value)} placeholder="Specify…" className={cn(inp, 'mb-1')} />}
            {errors.missingItems && <p className="text-[11px] text-destructive">{errors.missingItems}</p>}
          </div>
          <div>
            <label className="text-[12px] font-medium block mb-1">Return note <span className="text-red-500">*</span></label>
            <textarea value={returnNote} onChange={e => { setReturnNote(e.target.value); setReturnNoteTouched(true); }} rows={4} placeholder="Describe what is needed." className={cn(inp, 'resize-none')} />
            {errors.returnNote && <p className="text-[11px] text-destructive">{errors.returnNote}</p>}
          </div>
          <Button className="w-full gap-1.5 bg-amber-600 hover:bg-amber-700 text-white" onClick={handleSubmit} disabled={submitting}>
            <RotateCcw className="size-4" />{submitting ? 'Returning…' : 'Return to Sales'}
          </Button>
        </div>
      )}
    </div>
  );
}

// ─── Status mirror (non-UW) ───────────────────────────────────────────────────

function StatusMirror({ task, role }: { task: HandoffTask; role: string }) {
  const { upsertTask } = useHandoffStore();
  const isSales = role === 'SALES';
  const sla = getSlaInfo(task);
  const slaClsBg = sla.overdue ? 'bg-red-50 border-red-200' : sla.hRemaining <= 12 ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200';
  const slaClsTxt = sla.overdue ? 'text-destructive' : sla.hRemaining <= 12 ? 'text-amber-700' : 'text-emerald-700';

  if (task.status === HandoffStatus.REQUESTED || task.status === HandoffStatus.IN_PROGRESS) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <Clock className="size-4 text-muted-foreground shrink-0" />
          <span className="text-[14px] font-medium text-muted-foreground">Awaiting UW decision</span>
        </div>
        <div className={cn('flex items-center gap-2 rounded-lg border px-3 py-2.5', slaClsBg)}>
          <Clock className={cn('size-4 shrink-0', slaClsTxt)} />
          <span className={cn('text-[22px] font-mono tabular-nums leading-none', slaClsTxt)}>{sla.label}</span>
        </div>
        <p className="text-[12px] text-muted-foreground">Referred {fmtDateShort(task.requestedAt)}</p>
      </div>
    );
  }

  if (task.status === HandoffStatus.PUBLISHED) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
          <span className="text-[14px] font-semibold text-emerald-700">Approved</span>
        </div>
        {task.publishedNote && (
          <div className="rounded-lg bg-muted/30 border border-border/40 px-3 py-2.5">
            <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mb-1">Decision note</p>
            <p className="text-[13px] text-foreground">{task.publishedNote}</p>
          </div>
        )}
        <p className="text-[12px] text-muted-foreground">Decided {fmtDateShort(task.publishedAt)}</p>
        {isSales && <Button size="sm" variant="outline" className="w-full" onClick={() => upsertTask({ ...task, status: HandoffStatus.RETURNED })}>Acknowledge &amp; clear</Button>}
      </div>
    );
  }

  if (task.status === HandoffStatus.RETURNED) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
          <RotateCcw className="size-4 text-amber-600 shrink-0" />
          <span className="text-[14px] font-semibold text-amber-700">Returned — information required</span>
        </div>
        {task.returnNote && (
          <div className="rounded-lg bg-amber-50/60 border border-amber-200 px-3 py-2.5">
            <p className="text-[11px] uppercase tracking-[0.06em] text-amber-600 mb-1">Return note</p>
            <p className="text-[13px] text-foreground">{task.returnNote}</p>
          </div>
        )}
        <p className="text-[12px] text-muted-foreground">Returned {fmtDateShort(task.returnedAt)}</p>
        {isSales && <Button size="sm" variant="outline" className="w-full">Acknowledge &amp; address gaps</Button>}
      </div>
    );
  }

  return null;
}

// ─── Decision aside ───────────────────────────────────────────────────────────

function DecisionAside({ task, rfqId, role }: { task: HandoffTask; rfqId: string; role: string }) {
  const router = useRouter();
  const [recorded, setRecorded] = useState(false);
  const [recordedType, setRecordedType] = useState<DecisionType | null>(null);
  const [recordedFcl, setRecordedFcl] = useState('');
  const [recordedNml, setRecordedNml] = useState('');
  const [recordedConditions, setRecordedConditions] = useState<string[]>([]);
  const [recordedNote, setRecordedNote] = useState('');

  const isUw = role === 'UNDERWRITER';
  const alreadyDecided = task.status === HandoffStatus.PUBLISHED || task.status === HandoffStatus.RETURNED;

  function handleRecorded(type: DecisionType, fcl: string, nml: string, conds: string[], note: string) {
    setRecorded(true); setRecordedType(type); setRecordedFcl(fcl);
    setRecordedNml(nml); setRecordedConditions(conds); setRecordedNote(note);
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
        {isUw ? 'UW Decision' : 'Decision Status'}
      </p>

      {isUw && alreadyDecided && !recorded && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2.5">
            <Lock className="size-4 text-muted-foreground shrink-0" />
            <span className="text-[13px] text-muted-foreground">Decision already recorded</span>
          </div>
          <p className="text-[12px] text-muted-foreground">Decided {task.publishedAt ? fmtDate(task.publishedAt) : task.returnedAt ? fmtDate(task.returnedAt) : '—'}. Contact your chief underwriter to amend.</p>
        </div>
      )}

      {isUw && !alreadyDecided && !recorded && (
        <UwDecisionForm task={task} rfqId={rfqId} onRecorded={handleRecorded} />
      )}

      {recorded && (
        <div className="flex flex-col gap-3">
          {recordedType === 'RETURN' ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
              <RotateCcw className="size-4 text-amber-600 shrink-0 mt-0.5" />
              <div><p className="text-[13px] font-semibold text-amber-700">Case returned to Sales</p><p className="text-[12px] text-amber-600 mt-0.5">Sales has been notified.</p></div>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5">
              <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
              <div><p className="text-[13px] font-semibold text-emerald-700">Decision recorded</p><p className="text-[12px] text-emerald-600 mt-0.5">Sales has been notified.</p></div>
            </div>
          )}
          {recordedType !== 'RETURN' && (
            <div className="flex flex-col gap-1.5 text-[13px]">
              <div className="flex justify-between"><span className="text-muted-foreground">FCL</span><span className="tabular-nums font-medium">{fmtINR(Number(recordedFcl))}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">NML</span><span className="tabular-nums font-medium">{fmtINR(Number(recordedNml))}</span></div>
              {recordedConditions.length > 0 && (
                <div className="mt-1"><p className="text-muted-foreground text-[12px] mb-1">Conditions:</p><ul className="list-disc list-inside text-[12px] text-foreground space-y-0.5">{recordedConditions.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
              )}
              {recordedNote && <p className="text-[12px] text-muted-foreground italic mt-0.5">"{recordedNote}"</p>}
            </div>
          )}
          <p className="text-[12px] text-muted-foreground">Cannot be amended from this screen. Contact your chief underwriter to amend.</p>
          <Button size="sm" variant="outline" className="w-full" onClick={() => router.push('/policy/referrals')}>← Back to workbench</Button>
        </div>
      )}

      {!isUw && <StatusMirror task={task} role={role} />}
    </div>
  );
}

// ─── Inner page ───────────────────────────────────────────────────────────────

function UwCaseViewInner({ rfqId, taskId }: { rfqId: string; taskId: string }) {
  const { bundle } = useRfqBundle();
  const { role } = useRole();
  const { tasks } = useHandoffStore();
  const { setLabel } = useBreadcrumbStore();
  const router = useRouter();
  const censusPanelRef = useRef<HTMLDivElement>(null);

  const task = useMemo(() => tasks.find(t => t.taskId === taskId), [tasks, taskId]);

  useEffect(() => { if (bundle) setLabel(rfqId, bundle.employerName); }, [bundle, rfqId, setLabel]);
  useEffect(() => { if (task) setLabel(taskId, `UW Referral · ${task.planName ?? task.planId}`); }, [task, taskId, setLabel]);

  if (!bundle) {
    return (
      <div className="flex h-full min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col gap-4 p-5">
          <Skeleton className="h-20 w-full rounded-none" />
          <Skeleton className="h-40 w-full rounded-none" />
          <div className="flex flex-col gap-4 px-6">
            {[1,2,3].map(i => <Skeleton key={i} className="h-40 w-full rounded-lg" />)}
          </div>
        </div>
        <div className="w-80 border-l border-border/40 p-5 flex flex-col gap-3">
          <Skeleton className="h-8 w-full" /><Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4 text-center">
        <AlertCircle className="size-8 text-destructive" />
        <div><p className="font-semibold">Referral not found</p><p className="text-[14px] text-muted-foreground mt-1">Task {taskId} does not exist or has been removed.</p></div>
        <Button variant="outline" size="sm" onClick={() => router.push('/policy/referrals')}>← Back to Dispatch</Button>
      </div>
    );
  }

  const plan = bundle.plans.find(p => p.planId === task.planId);
  const version = bundle.quoteVersions.find(v => v.id === task.versionId);
  const rfqTasks = tasks.filter(t => t.rfqId === rfqId);
  const priorInteractions = rfqTasks.filter(t => t.planId === task.planId && t.taskId !== taskId).length;
  const priorDecisions = rfqTasks.filter(t => t.taskId !== taskId && (t.status === HandoffStatus.PUBLISHED || t.status === HandoffStatus.RETURNED));
  const totalSaCr = plan ? calcTotalSaCr(plan, bundle) : 0;
  const hazardClass = bundle.mphProfile?.hazardClass ?? 'LOW';
  const authorityRequired = getAuthorityRequired(totalSaCr, hazardClass);
  const authorityExceeded = role === 'UNDERWRITER' && authorityRequired === 'CHIEF';
  const decided = task.status === HandoffStatus.PUBLISHED || task.status === HandoffStatus.RETURNED;

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      {/* Left — scrollable */}
      <div className="flex-1 min-w-0 overflow-y-auto flex flex-col">
        {/* Back link */}
        <div className="shrink-0 px-6 pt-4 pb-1">
          <button className="flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground transition-colors"
            onClick={() => router.push('/policy/referrals')}>
            <ArrowLeft className="size-3.5" /> Back to Dispatch
          </button>
          <h1 className="text-[22px] font-bold tracking-tight mt-1.5">UW Referral — {plan?.name ?? task.planId}</h1>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            {version && <span className="text-[13px] text-muted-foreground">{version.name}</span>}
            <span className="text-muted-foreground/40">·</span>
            <span className="text-[13px] text-muted-foreground">Referred {formatDistanceToNow(new Date(task.requestedAt), { addSuffix: true })}</span>
          </div>
        </div>

        {/* Zone 1 — Signal bar */}
        <SignalBar bundle={bundle} task={task} plan={plan} censusPanelRef={censusPanelRef} decided={decided} />

        {/* Authority exceeded banner */}
        {authorityExceeded && (
          <div className="shrink-0 flex items-start gap-3 bg-red-50 border-b border-red-200 px-6 py-3">
            <AlertTriangle className="size-5 shrink-0 text-red-600 mt-0.5" />
            <p className="text-[14px] text-red-800">This case exceeds your authority level. Record a decision only after escalating.</p>
          </div>
        )}

        {/* Zone 2 — Human context */}
        <HumanContextZone task={task} plan={plan} bundle={bundle} />

        {/* Divider */}
        <div className="shrink-0 mx-6 h-px bg-border/30 mb-1" />

        {/* Zone 3 — Evidence panels */}
        <div className="px-4 pb-4 pt-4">
          <div className="relative rounded-2xl border border-zinc-200 bg-zinc-50/80 p-[18px]">
            {/* Inner stitch */}
            <div className="absolute inset-[6px] rounded-xl border border-dashed border-zinc-300/60 pointer-events-none" />
            {/* Panels */}
            <div className="relative flex flex-col gap-2.5">
              <PanelA_RiskProfile bundle={bundle} />
              <PanelB_Census bundle={bundle} panelRef={censusPanelRef} />
              <PanelC_Claims bundle={bundle} />
              <PanelD_PlanStructure plan={plan} />
            </div>
          </div>
        </div>

        {/* Prior decisions — outside bundle */}
        {(priorDecisions.length > 0 || priorInteractions > 0) && (
          <div className="px-4 pb-6 flex flex-col gap-2.5">
            {priorDecisions.length > 0 && (
              <DisclosurePanel trigger={`${priorDecisions.length} prior decision${priorDecisions.length !== 1 ? 's' : ''} on this group ›`} defaultOpen>
                <div className="flex flex-col gap-3">
                  {priorDecisions.map(t => (
                    <div key={t.taskId} className={cn('rounded-lg border px-4 py-3 text-[13px] flex flex-col gap-1', t.status === HandoffStatus.PUBLISHED ? 'border-emerald-200 bg-emerald-50/30' : 'border-amber-200 bg-amber-50/30')}>
                      <div className="flex items-center gap-2">
                        <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full border', t.status === HandoffStatus.PUBLISHED ? 'border-emerald-200 text-emerald-700 bg-emerald-50' : 'border-amber-200 text-amber-700 bg-amber-50')}>
                          {t.status === HandoffStatus.PUBLISHED ? 'Approved' : 'Returned'}
                        </span>
                        <span className="text-[12px] text-muted-foreground">{fmtDate(t.publishedAt ?? t.returnedAt)}</span>
                      </div>
                      <span className="text-muted-foreground">{t.planId}</span>
                      {t.publishedNote && <p className="italic text-muted-foreground truncate">"{t.publishedNote}"</p>}
                    </div>
                  ))}
                </div>
              </DisclosurePanel>
            )}
            {priorInteractions > 0 && (
              <DisclosurePanel trigger={`Referred ${priorInteractions} prior time${priorInteractions !== 1 ? 's' : ''} on this plan ›`} defaultOpen={false}>
                <p className="text-[13px] text-muted-foreground">{priorInteractions} prior interaction{priorInteractions !== 1 ? 's' : ''} on record for this plan.</p>
              </DisclosurePanel>
            )}
          </div>
        )}
      </div>

      {/* Right — sticky decision aside */}
      <div className="w-80 shrink-0 border-l border-border/40 overflow-y-auto bg-muted/5">
        <div className="sticky top-0 px-5 pt-5 pb-6">
          <DecisionAside task={task} rfqId={rfqId} role={role} />
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function UwCaseViewPage() {
  const { rfqId, taskId } = useParams<{ rfqId: string; taskId: string }>();
  return (
    <RfqBundleProvider rfqId={rfqId}>
      <UwCaseViewInner rfqId={rfqId} taskId={taskId} />
    </RfqBundleProvider>
  );
}
