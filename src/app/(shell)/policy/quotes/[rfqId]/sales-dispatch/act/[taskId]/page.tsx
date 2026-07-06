'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { formatDistanceToNow, format } from 'date-fns';
import {
  AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, ChevronUp,
  Clock, AlertCircle, RotateCcw, Lock, BarChart2, Calculator,
  ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { RfqBundleProvider, useRfqBundle } from '@/context/RfqBundleContext';
import { useBreadcrumbStore } from '@/stores/breadcrumbStore';
import { useHandoffStore } from '@/stores/handoffStore';
import { useRole } from '@/hooks/useRole';
import { HandoffStatus, HandoffKind, SumAssuredBasis, CensusQuality } from '@/lib/types';
import type { HandoffTask, Plan, RfqBundle, HeadcountData } from '@/lib/types';

// ─── Types ─────────────────────────────────────────────────────────────────────────────

type PricingBasis = 'STANDARD' | 'EXPERIENCE_RATED' | 'MANUAL';
type Credibility = 'FULL' | 'PARTIAL' | 'INSUFFICIENT';
interface AgeBand { band: string; count: number; pct: number; center: number; }

// ─── Helpers ─────────────────────────────────────────────────────────────────────────────

function fmtINR(n: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n); }
function fmtCr(n: number) { return `₹${n.toFixed(1)}Cr`; }
function fmtDate(iso?: string | null) { if (!iso) return '—'; return format(new Date(iso), 'dd MMM yyyy, HH:mm'); }
function fmtDateRel(iso?: string | null) { if (!iso) return '—'; return formatDistanceToNow(new Date(iso), { addSuffix: true }); }

function getSlaInfo(task: HandoffTask) {
  const deadline = new Date(task.requestedAt).getTime() + task.slaHours * 3600000;
  const ms = deadline - Date.now();
  const h = Math.abs(Math.floor(ms / 3600000));
  const m = Math.floor((Math.abs(ms / 3600000) - h) * 60);
  const overdue = ms < 0;
  return { overdue, hRemaining: ms / 3600000, label: overdue ? `Overdue by ${h}h ${m}m` : `${h}h ${m}m remaining` };
}

function getCredibility(years: number, lives: number): Credibility {
  if (years >= 5 && lives > 500) return 'FULL';
  if (years >= 3 || lives >= 300) return 'PARTIAL';
  return 'INSUFFICIENT';
}

function credChipCls(c: Credibility) {
  if (c === 'FULL') return 'bg-emerald-50 border-emerald-200 text-emerald-700';
  if (c === 'PARTIAL') return 'bg-amber-50 border-amber-200 text-amber-700';
  return 'bg-muted border-border text-muted-foreground';
}

function credLabel(c: Credibility) {
  if (c === 'FULL') return 'Full credibility';
  if (c === 'PARTIAL') return 'Partial credibility';
  return 'Insufficient';
}

function credNote(c: Credibility) {
  if (c === 'FULL') return '≥ 5 years · >500 lives — experience-rated';
  if (c === 'PARTIAL') return 'Blended pricing recommended';
  return 'Standard table rates apply';
}

function suggestedBasis(c: Credibility): PricingBasis {
  return c === 'INSUFFICIENT' ? 'STANDARD' : 'EXPERIENCE_RATED';
}

function mortalityLoading(hazardClass: string): string {
  if (hazardClass === 'LOW') return 'Standard table';
  if (hazardClass === 'MEDIUM') return '+10–20% loading';
  if (hazardClass === 'HIGH') return '+30–50% loading';
  return 'Manual determination';
}

function pricingComplexity(bundle: RfqBundle): { label: string; level: 'standard' | 'complex' | 'exceptional' } {
  const lives = bundle.headcountData?.totalLives ?? 0;
  const hazard = bundle.mphProfile?.hazardClass ?? 'LOW';
  const cx = bundle.claimsExperience;
  const avgLr = cx && cx.years.length > 0 ? cx.years.reduce((s, y) => s + y.lossRatio, 0) / cx.years.length : 0;
  if (hazard === 'HIGH' && avgLr > 80) return { label: 'Exceptional — manual override expected', level: 'exceptional' };
  if (lives > 500 || avgLr > 80) return { label: 'Complex — experience-rated required', level: 'complex' };
  return { label: 'Standard — low complexity', level: 'standard' };
}

function estimateAgeBands(hc: HeadcountData): AgeBand[] {
  const t = hc.totalLives;
  return [
    { band: '<25',   pct: 8,  count: Math.round(t * 0.08), center: 22 },
    { band: '25–34', pct: 28, count: Math.round(t * 0.28), center: 29.5 },
    { band: '35–44', pct: 32, count: Math.round(t * 0.32), center: 39.5 },
    { band: '45–54', pct: 22, count: Math.round(t * 0.22), center: 49.5 },
    { band: '55+',   pct: 10, count: Math.round(t * 0.10), center: 60 },
  ];
}

function weightedAvgAge(bands: AgeBand[]): number {
  const total = bands.reduce((s, b) => s + b.count, 0);
  const sum = bands.reduce((s, b) => s + b.center * b.count, 0);
  return total > 0 ? Math.round((sum / total) * 10) / 10 : 0;
}

function saBasisLabel(plan: Plan): string {
  if (plan.sumAssuredBasis === SumAssuredBasis.FLAT) return `Flat ${fmtINR(plan.flatSi ?? 0)} per life`;
  if (plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE) return `Multiple of salary — ${plan.salaryMultiple ?? '—'}×`;
  return 'Grade slab';
}

function calcTotalSaCr(plan: Plan, bundle: RfqBundle): number {
  const lives = plan.lives ?? bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;
  if (plan.sumAssuredBasis === SumAssuredBasis.FLAT && plan.flatSi) return (plan.flatSi * lives) / 1e7;
  if (plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE && plan.salaryMultiple) {
    const avgSA = bundle.headcountData?.grades[0]?.avgSumAssured ?? 2000000;
    return (avgSA * lives) / 1e7;
  }
  if (bundle.headcountData?.grades?.length) return bundle.headcountData.grades.reduce((s, g) => s + g.lives * g.avgSumAssured, 0) / 1e7;
  return 0;
}

function parseUwNote(note?: string) {
  if (!note) return {};
  const fcl = note.match(/FCL:(\d+)/)?.[1];
  const nml = note.match(/NML:(\d+)/)?.[1];
  const cond = note.match(/Conditions: ([^—]+)/)?.[1]?.trim();
  const decNote = note.match(/— (.+)$/)?.[1]?.trim();
  return {
    fcl: fcl ? Number(fcl) : undefined,
    nml: nml ? Number(nml) : undefined,
    conditions: cond ? cond.split(' | ').filter(Boolean) : [],
    decisionNote: decNote,
  };
}

// ─── Evidence panel shell ───────────────────────────────────────────────────────────────

function EP({ label, children, panelRef, className }: {
  label: string; children: React.ReactNode;
  panelRef?: React.RefObject<HTMLDivElement | null>;
  className?: string;
}) {
  return (
    <div ref={panelRef} className={cn('rounded-lg bg-muted/20 border border-border/30 px-6 py-5 flex flex-col gap-4', className)}>
      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

function HazardChip({ cls }: { cls: string }) {
  const conf: Record<string, string> = {
    LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
    HIGH: 'bg-red-50 text-red-700 border-red-200',
    SPECIAL: 'bg-purple-50 text-purple-700 border-purple-200',
  };
  return <span className={cn('text-[13px] font-semibold px-2.5 py-0.5 rounded-full border', conf[cls] ?? 'bg-muted text-muted-foreground border-border')}>{cls}</span>;
}

function DisclosurePanel({ trigger, children, defaultOpen = false }: { trigger: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-border/30 overflow-hidden">
      <button className="w-full flex items-center justify-between px-6 py-3 hover:bg-muted/20 transition-colors text-left" onClick={() => setOpen(o => !o)}>
        <span className="text-[13px] text-muted-foreground">{trigger}</span>
        {open ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
      </button>
      {open && <div className="border-t border-border/30 px-6 py-4">{children}</div>}
    </div>
  );
}

// ─── Zone 1 — Pricing inputs bar ───────────────────────────────────────────────────────────────

function Zone1SignalBar({ bundle, task, censusPanelRef, claimsPanelRef }: {
  bundle: RfqBundle; task: HandoffTask;
  censusPanelRef: React.RefObject<HTMLDivElement | null>;
  claimsPanelRef: React.RefObject<HTMLDivElement | null>;
}) {
  const hazardClass = bundle.mphProfile?.hazardClass ?? 'LOW';
  const cx = bundle.claimsExperience;
  const lives = bundle.headcountData?.totalLives ?? 0;
  const credibility = getCredibility(cx?.years?.length ?? 0, lives);
  const hc = bundle.headcountData;
  const bands = hc ? estimateAgeBands(hc) : [];
  const avgAge = bands.length > 0 ? weightedAvgAge(bands) : null;
  const cs = bundle.censusSummary;
  const censusGood = cs?.quality?.trafficLight === CensusQuality.G;

  return (
    <div className="shrink-0 flex items-center border-b border-border/40 bg-card">
      {/* Weighted average age */}
      <div className="flex flex-col gap-0.5 px-6 py-4 min-w-[210px]">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Weighted Avg. Age</span>
        <div className="flex items-baseline gap-1.5 mt-1">
          <span className="text-[38px] font-semibold leading-none tabular-nums text-foreground">
            {avgAge ?? '—'}
          </span>
          {avgAge != null && <span className="text-[18px] font-semibold leading-none text-muted-foreground">years</span>}
        </div>
        <span className="text-[11px] text-muted-foreground mt-0.5">Primary mortality anchor</span>
      </div>

      <div className="self-stretch w-px bg-border/40 my-3 shrink-0" />

      {/* Mortality loading */}
      <div className="flex flex-col gap-0.5 px-6 py-4 min-w-[200px]">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Mortality Loading</span>
        <div className="mt-1.5 flex flex-col gap-1">
          <HazardChip cls={hazardClass} />
          <span className="text-[13px] text-muted-foreground mt-0.5">{mortalityLoading(hazardClass)}</span>
        </div>
      </div>

      <div className="self-stretch w-px bg-border/40 my-3 shrink-0" />

      {/* Experience credibility */}
      <div className="flex flex-col gap-0.5 px-6 py-4 min-w-[210px]">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Experience Credibility</span>
        <button className="mt-1.5 text-left" onClick={() => claimsPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          <span className={cn('inline-flex items-center gap-1.5 text-[14px] font-medium px-3 py-1 rounded-full border', credChipCls(credibility))}>
            {credLabel(credibility)}
          </span>
        </button>
        <span className="text-[11px] text-muted-foreground mt-0.5">{credNote(credibility)}</span>
      </div>

      <div className="self-stretch w-px bg-border/40 my-3 shrink-0" />

      {/* Census */}
      <div className="flex flex-col gap-0.5 px-6 py-4">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Census</span>
        <button className="mt-1.5 text-left" onClick={() => censusPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          {censusGood ? (
            <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-3 py-1">
              <CheckCircle2 className="size-3.5" />
              {cs?.totalLives?.toLocaleString('en-IN') ?? '—'} lives · Complete ✓
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-destructive bg-red-50 border border-red-200 rounded-full px-3 py-1">
              <AlertCircle className="size-3.5" />
              Census incomplete ✕
            </span>
          )}
        </button>
        <span className="text-[11px] text-muted-foreground mt-0.5">Click to see census data</span>
      </div>
    </div>
  );
}

// ─── Zone 2 — Constraints + exposure ───────────────────────────────────────────────────────────

function UwDecisionBlock({ planId, versionId, tasks }: { planId: string; versionId: string; tasks: HandoffTask[] }) {
  const uwTask = tasks.find(t => t.planId === planId && t.versionId === versionId && t.kind === HandoffKind.UW);

  if (!uwTask || uwTask.status !== HandoffStatus.PUBLISHED) {
    return (
      <p className="text-[13px] text-muted-foreground">
        No UW referral — plan cleared STP rules. Standard pricing applies.
      </p>
    );
  }

  const parsed = parseUwNote(uwTask.publishedNote);
  const hasConditions = parsed.conditions && parsed.conditions.length > 0;
  const isWithConds = uwTask.publishedNote?.startsWith('[WITH CONDITIONS]');
  const decisionLabel = isWithConds ? 'Approved with conditions' : 'Approved';
  const chipCls = hasConditions ? 'bg-amber-50 border-amber-200 text-amber-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700';

  return (
    <div className="border-l-[3px] border-blue-400 bg-blue-50/30 px-5 py-4 rounded-r-lg flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <span className="text-[15px] font-semibold">UW: {decisionLabel.toUpperCase()}</span>
        <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full border', chipCls)}>{decisionLabel}</span>
      </div>

      {(parsed.fcl || parsed.nml) && (
        <div className="flex items-start gap-10">
          {parsed.fcl && (
            <div>
              <p className="text-[22px] font-semibold tabular-nums leading-none">{fmtINR(parsed.fcl)}</p>
              <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-1.5">FCL per life</p>
            </div>
          )}
          {parsed.nml && (
            <div>
              <p className="text-[22px] font-semibold tabular-nums leading-none">{fmtINR(parsed.nml)}</p>
              <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-1.5">NML per life</p>
            </div>
          )}
        </div>
      )}

      {hasConditions && (
        <div>
          <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mb-1.5">Conditions</p>
          <ul className="flex flex-col gap-1">
            {parsed.conditions!.map((c, i) => (
              <li key={i} className="flex items-start gap-1.5 text-[13px] text-foreground">
                <span className="text-amber-500 mt-0.5 shrink-0">●</span>{c}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-[12px] text-muted-foreground">Decided by UW · {fmtDate(uwTask.publishedAt)}</p>
      <p className="text-[12px] italic text-blue-700/70 border-t border-blue-200 pt-2.5">
        These limits constrain your pricing. Net premium structure must be compatible with the UW’s FCL/NML.
      </p>
    </div>
  );
}

function Zone2ConstraintsExposure({ task, plan, bundle, rfqTasks }: {
  task: HandoffTask; plan: Plan | undefined; bundle: RfqBundle; rfqTasks: HandoffTask[];
}) {
  const totalSaCr = plan ? calcTotalSaCr(plan, bundle) : 0;
  const eligibleLives = task.lives || bundle.headcountData?.totalLives || 0;
  const retentionPerLife = 5000000; // ₹50L retention threshold
  const saPerLife = plan?.flatSi ?? 0;
  const excessPerLife = Math.max(0, saPerLife - retentionPerLife);
  const cessionCr = (excessPerLife * eligibleLives) / 1e7;
  const complexity = pricingComplexity(bundle);
  const complexColor = complexity.level === 'exceptional' ? 'text-destructive' : complexity.level === 'complex' ? 'text-amber-700' : 'text-muted-foreground';

  return (
    <div className="shrink-0 px-6 py-6 flex flex-col gap-5">
      {/* UW decision block */}
      <UwDecisionBlock planId={task.planId} versionId={task.versionId} tasks={rfqTasks} />

      {/* Sales blockquote */}
      <div>
        <blockquote className="border-l-[3px] border-primary bg-muted/20 px-5 py-4 rounded-r-lg">
          {task.note ? (
            <p className="text-[18px] italic leading-[1.7] text-foreground">{task.note}</p>
          ) : (
            <p className="text-[18px] italic leading-[1.7] text-muted-foreground">No escalation note provided.</p>
          )}
        </blockquote>
        <p className={cn('text-[13px] mt-2', complexColor)}>
          {complexity.label}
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
          <p className="text-[28px] font-semibold tabular-nums leading-none">{eligibleLives.toLocaleString('en-IN')}</p>
          <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-2">Eligible Lives</p>
        </div>
        <div className="h-10 w-px bg-border/40 self-stretch mt-1" />
        <div>
          <p className="text-[28px] font-semibold tabular-nums leading-none">{cessionCr > 0 ? fmtCr(cessionCr) : '—'}</p>
          <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-2">Est. Cession</p>
        </div>
      </div>
      <p className="text-[12px] italic text-muted-foreground -mt-2">
        Cession estimate based on SA distribution above the ₹50L per life retention.
      </p>
    </div>
  );
}

// ─── Panel A — Census Demographics ─────────────────────────────────────────────────────────

function PanelA_Census({ bundle, plan, credibility, panelRef }: {
  bundle: RfqBundle; plan: Plan | undefined; credibility: Credibility;
  panelRef: React.RefObject<HTMLDivElement | null>;
}) {
  const cs = bundle.censusSummary;
  const hc = bundle.headcountData;
  const isGood = cs?.quality?.trafficLight === CensusQuality.G;
  const bands = hc ? estimateAgeBands(hc) : [];
  const maxBand = bands.reduce((m, b) => b.count > m.count ? b : m, bands[0] ?? { band: '', count: 0, pct: 0, center: 0 });

  return (
    <EP label="Census Demographics" panelRef={panelRef}>
      {/* Credibility chip */}
      <span className={cn('self-start inline-flex items-center text-[13px] font-medium px-2.5 py-0.5 rounded-full border', credChipCls(credibility))}>
        {credLabel(credibility)}
      </span>

      {!isGood && cs && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
          <AlertCircle className="size-4 shrink-0 text-red-600 mt-0.5" />
          <p className="text-[13px] text-red-700">Census incomplete. Pricing cannot be finalised until census is published with zero exceptions.</p>
        </div>
      )}

      {/* Age band distribution */}
      {bands.length > 0 && (
        <div>
          <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mb-3">Age Distribution</p>
          <div className="flex flex-col gap-2">
            {bands.map(b => {
              const isDominant = b.band === maxBand.band;
              return (
                <div key={b.band} className={cn('flex items-center gap-3 rounded px-2 py-1', isDominant && 'bg-blue-50/60')}>
                  <span className={cn('text-[13px] w-14 shrink-0 tabular-nums', isDominant ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{b.band}</span>
                  <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                    <div className={cn('h-full rounded-full', isDominant ? 'bg-blue-500' : 'bg-blue-300')} style={{ width: `${b.pct}%` }} />
                  </div>
                  <span className="text-[13px] tabular-nums w-24 text-right text-muted-foreground">{b.count.toLocaleString('en-IN')} ({b.pct}%)</span>
                  {isDominant && <span className="text-[10px] font-bold text-blue-700 bg-blue-100 border border-blue-200 px-1.5 py-0.5 rounded-full shrink-0">Dominant</span>}
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2 italic">Estimated from headcount profile. Exact age banding available post census processing.</p>
        </div>
      )}

      {/* Avg salary (salary multiple) */}
      {hc && plan?.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE && (
        <div className="pt-3 border-t border-border/30">
          <p className="text-[22px] font-semibold tabular-nums leading-none">{fmtINR(hc.grades.reduce((s, g) => s + g.avgSalary * g.lives, 0) / hc.totalLives)}</p>
          <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mt-1.5 mb-3">Avg. Salary</p>
          <div className="flex flex-col gap-1.5 text-[13px]">
            {hc.grades.map(g => (
              <div key={g.grade} className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground w-28 truncate">{g.grade}</span>
                <span className="tabular-nums">{g.lives.toLocaleString('en-IN')} lives</span>
                <span className="text-muted-foreground tabular-nums">{fmtINR(g.avgSalary)} avg</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grade distribution */}
      {hc && hc.grades.length > 0 && plan?.sumAssuredBasis !== SumAssuredBasis.SALARY_MULTIPLE && (
        <div className="pt-3 border-t border-border/30">
          <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mb-2">Grade Distribution</p>
          <div className="flex flex-col gap-1.5 text-[13px]">
            {hc.grades.map(g => (
              <div key={g.grade} className="flex items-center gap-3">
                <span className="text-muted-foreground w-28 truncate">{g.grade}</span>
                <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-blue-400 rounded-full" style={{ width: `${Math.round(g.lives / hc.totalLives * 100)}%` }} />
                </div>
                <span className="tabular-nums w-20 text-right">{g.lives.toLocaleString('en-IN')} lives</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Completeness */}
      <p className={cn('text-[13px] pt-3 border-t border-border/30', isGood ? 'text-muted-foreground' : 'text-destructive')}>
        {!cs ? 'Census not published.' : isGood ? 'Census complete — no exceptions.' : `Census quality: ${cs.quality.trafficLight === CensusQuality.A ? 'Average — minor issues' : 'Poor — unresolved exceptions'}.`}
      </p>
    </EP>
  );
}

// ─── Panel B — Claims Experience ──────────────────────────────────────────────────────────

function PanelB_Claims({ bundle, credibility, panelRef }: {
  bundle: RfqBundle; credibility: Credibility;
  panelRef: React.RefObject<HTMLDivElement | null>;
}) {
  const cx = bundle.claimsExperience;
  const lives = bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;
  const over500 = lives > 500;
  if (!cx && !over500) return null;

  if (!cx) {
    return (
      <EP label="Claims Experience" panelRef={panelRef}>
        {over500 ? (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
            <AlertCircle className="size-4 shrink-0 text-red-600 mt-0.5" />
            <p className="text-[13px] text-red-700">No claims experience on file. Declaration is mandatory for groups above 500 lives.</p>
          </div>
        ) : (
          <p className="text-[13px] text-muted-foreground">No prior claims experience — standard table rates apply.</p>
        )}
      </EP>
    );
  }

  const avgLr = cx.years.length > 0 ? cx.years.reduce((s, y) => s + y.lossRatio, 0) / cx.years.length : 0;
  const lrColor = avgLr > 100 ? 'text-destructive' : avgLr > 80 ? 'text-amber-600' : avgLr > 60 ? 'text-amber-500' : 'text-emerald-600';

  return (
    <EP label="Claims Experience" panelRef={panelRef}>
      {/* Credibility chip */}
      <span className={cn('self-start inline-flex items-center text-[13px] font-medium px-2.5 py-0.5 rounded-full border', credChipCls(credibility))}>
        {credLabel(credibility)}
      </span>

      {credibility === 'INSUFFICIENT' && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
          <AlertTriangle className="size-4 shrink-0 text-amber-600 mt-0.5" />
          <p className="text-[13px] text-amber-700">Insufficient credibility for experience rating. Claims data shown for reference only — standard table rates apply.</p>
        </div>
      )}

      {/* Overall LR */}
      <div>
        <p className={cn('text-[28px] font-semibold tabular-nums leading-none', lrColor)}>{avgLr.toFixed(1)}%</p>
        <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mt-1.5">
          Overall Loss Ratio ({cx.years.length}-year avg.)
        </p>
      </div>

      {/* Year table */}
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
    </EP>
  );
}

// ─── Panel C — Rate Card ────────────────────────────────────────────────────────────────────────

function PanelC_RateCard({ bundle, versionId, planId, rfqId, router }: {
  bundle: RfqBundle; versionId: string; planId: string; rfqId: string;
  router: ReturnType<typeof useRouter>;
}) {
  const rc = bundle.finalRateCard;
  const rateGrid = bundle.actuaryPricing?.rateGrid;
  const isRated = !!rc;

  return (
    <EP label="Rate Card">
      {!isRated && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
          <AlertTriangle className="size-3.5 shrink-0 text-amber-600" />
          <p className="text-[13px] text-amber-700">Rate card not yet rated. Pricing based on standard mortality assumptions only.</p>
        </div>
      )}

      {rc && (
        <>
          <div className="flex items-center gap-2.5">
            <p className="text-[15px] font-semibold">{rc.ref}</p>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200 text-emerald-700 bg-emerald-50">RATED</span>
          </div>
          <div className="flex flex-col gap-1.5 text-[13px]">
            <div className="flex items-center justify-between"><span className="text-muted-foreground">Insurer</span><span>{rc.insurer}</span></div>
            <div className="flex items-center justify-between"><span className="text-muted-foreground">Blended rate</span><span className="tabular-nums">{rc.blendedRatePermille}‰</span></div>
            <div className="flex items-center justify-between"><span className="text-muted-foreground">Gross-up factor</span><span className="tabular-nums">{rc.grossUpFactor}×</span></div>
            <div className="flex items-center justify-between"><span className="text-muted-foreground">GST</span><span className="tabular-nums">{rc.gstPct}%</span></div>
            {rc.scheduleCellCount > 0 && <div className="flex items-center justify-between"><span className="text-muted-foreground">Schedule cells</span><span>{rc.scheduleCellCount}</span></div>}
          </div>

          {/* Retention threshold */}
          <div className="pt-3 border-t border-border/30">
            <p className="text-[15px] font-semibold tabular-nums">₹50,00,000</p>
            <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mt-1">Retention Threshold</p>
            <p className="text-[12px] text-muted-foreground mt-0.5">per life — excess ceded to re-insurer</p>
          </div>
        </>
      )}

      {rateGrid && rateGrid.cells.length > 0 && (
        <div className="pt-3 border-t border-border/30">
          <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mb-2">Rate Factors (per mille)</p>
          <div className="rounded-lg overflow-hidden border border-border/30">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-muted/30">
                  <th className="px-3 py-1.5 text-left text-[11px] font-medium text-muted-foreground">Age band</th>
                  <th className="px-3 py-1.5 text-left text-[11px] font-medium text-muted-foreground">Gender</th>
                  <th className="px-3 py-1.5 text-right text-[11px] font-medium text-muted-foreground">Filed</th>
                  <th className="px-3 py-1.5 text-right text-[11px] font-medium text-muted-foreground">Final</th>
                </tr>
              </thead>
              <tbody>
                {rateGrid.cells.slice(0, 8).map((c, i) => (
                  <tr key={i} className="border-t border-border/20">
                    <td className="px-3 py-1.5">{c.ageBand}</td>
                    <td className="px-3 py-1.5">{c.gender}</td>
                    <td className="px-3 py-1.5 tabular-nums text-right text-muted-foreground">{c.filed}</td>
                    <td className="px-3 py-1.5 tabular-nums text-right font-medium">{c.final}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <button className="flex items-center gap-1.5 text-[13px] text-primary hover:underline"
        onClick={() => router.push(`/policy/quotes/${rfqId}/${versionId}?tab=rate-card`)}>
        <ExternalLink className="size-3.5" /> Open Rate Card →
      </button>

      {rc?.allocatedAt && <p className="text-[12px] text-muted-foreground">Last updated {fmtDateRel(rc.allocatedAt)}</p>}
    </EP>
  );
}

// ─── Panel D — Plan Structure ─────────────────────────────────────────────────────────────

function PanelD_PlanStructure({ plan, uwTask }: { plan: Plan | undefined; uwTask: HandoffTask | undefined }) {
  if (!plan) return null;
  const parsed = uwTask?.publishedNote ? parseUwNote(uwTask.publishedNote) : null;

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
    parsed?.fcl ? ['FCL (UW-set)', <span className="font-medium">{fmtINR(parsed.fcl)} per life</span>] : null,
    parsed?.nml ? ['NML (UW-set)', <span className="font-medium">{fmtINR(parsed.nml)} per life</span>] : null,
  ].filter(Boolean) as Array<[string, React.ReactNode]>;

  return (
    <EP label="Plan Being Priced">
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

// ─── Pricing form (ACT) ────────────────────────────────────────────────────────────────────────────

function ActPricingForm({ task, bundle, initialBasis, credibility, onPublished }: {
  task: HandoffTask; bundle: RfqBundle;
  initialBasis: PricingBasis; credibility: Credibility;
  onPublished: (p: { basis: PricingBasis; gross: number; net: number; discountPct: number; total: number; note: string }) => void;
}) {
  const { upsertTask } = useHandoffStore();
  const sla = getSlaInfo(task);
  const appetiteBuffer = bundle.mphAppetite?.maxDiscountPct ?? 15;
  const eligibleLives = task.lives || bundle.headcountData?.totalLives || 0;

  const [basis, setBasis] = useState<PricingBasis>(initialBasis);
  const [gross, setGross] = useState('');
  const [net, setNet] = useState('');
  const [discount, setDiscount] = useState('');
  const [note, setNote] = useState('');
  const [overrideRationale, setOverrideRationale] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const totalPremium = useMemo(() => {
    const n = Number(net), d = Number(discount);
    if (n > 0 && eligibleLives > 0) return Math.round(n * eligibleLives * (1 - d / 100));
    return 0;
  }, [net, discount, eligibleLives]);

  const discountExceedsBuffer = Number(discount) > appetiteBuffer;

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!gross.trim()) e.gross = 'Gross premium is required';
    if (!net.trim()) e.net = 'Net premium is required';
    if (gross && net && Number(net) > Number(gross)) e.net = 'Net must be ≤ gross';
    if (discount && (Number(discount) < 0 || Number(discount) > 100)) e.discount = 'Must be 0–100%';
    if (!note.trim()) e.note = 'Pricing note is required';
    if (basis === 'MANUAL' && !overrideRationale.trim()) e.overrideRationale = 'Override rationale is required';
    return e;
  }

  async function handleSubmit() {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setSubmitting(true);
    try {
      const fullNote = basis === 'MANUAL'
        ? `[MANUAL OVERRIDE] Gross:₹${gross}/life Net:₹${net}/life Discount:${discount}% Total:${fmtINR(totalPremium)} — ${note} | Rationale: ${overrideRationale}`
        : `[${basis}] Gross:₹${gross}/life Net:₹${net}/life Discount:${discount}% Total:${fmtINR(totalPremium)} — ${note}`;
      upsertTask({ ...task, status: HandoffStatus.PUBLISHED, publishedAt: new Date().toISOString(), publishedPremium: totalPremium, publishedDiscountPct: Number(discount) || 0, publishedNote: fullNote });
      onPublished({ basis, gross: Number(gross), net: Number(net), discountPct: Number(discount) || 0, total: totalPremium, note });
    } finally { setSubmitting(false); }
  }

  const slaClsBg = sla.overdue ? 'bg-red-50 border-red-200' : sla.hRemaining <= 24 ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200';
  const slaClsTxt = sla.overdue ? 'text-destructive' : sla.hRemaining <= 24 ? 'text-amber-700' : 'text-emerald-700';
  const radioCls = 'flex items-center gap-2 cursor-pointer rounded-lg border px-3 py-2.5 transition-all text-[13px] font-medium';
  const inp = 'w-full rounded-lg border border-border px-3 py-2 text-[13px] focus:outline-none focus:ring-1 focus:ring-ring';

  return (
    <div className="flex flex-col gap-4">
      {/* SLA */}
      <div className={cn('flex items-center gap-2 rounded-lg border px-3 py-2.5', slaClsBg)}>
        <Clock className={cn('size-4 shrink-0', slaClsTxt)} />
        <span className={cn('text-[22px] font-mono tabular-nums font-medium leading-none', slaClsTxt)}>{sla.label}</span>
      </div>

      {/* Basis */}
      <div className="flex flex-col gap-1.5">
        <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-muted-foreground mb-1">Pricing basis <span className="text-red-500 normal-case tracking-normal">*</span></p>
        {(['STANDARD', 'EXPERIENCE_RATED', 'MANUAL'] as PricingBasis[]).map(b => (
          <label key={b} className={cn(radioCls, basis === b ? 'border-foreground bg-foreground/5' : 'border-border/40 hover:border-border')}>
            <input type="radio" name="basis" checked={basis === b} onChange={() => { setBasis(b); setErrors({}); }} className="accent-foreground" />
            {b === 'STANDARD' ? 'Standard (table rates)' : b === 'EXPERIENCE_RATED' ? 'Experience-rated' : 'Manual override'}
          </label>
        ))}
        {credibility === 'PARTIAL' && basis === 'EXPERIENCE_RATED' && (
          <p className="text-[11px] text-amber-700 px-1">Partial credibility — blended pricing recommended.</p>
        )}
      </div>

      {/* Fields */}
      <div className="flex flex-col gap-3">
        <div>
          <label className="text-[12px] font-medium block mb-1">Gross premium / life / p.a. (₹) <span className="text-red-500">*</span></label>
          <input type="number" value={gross} onChange={e => setGross(e.target.value)} placeholder="e.g. 2500" className={inp} />
          <p className="text-[11px] text-muted-foreground mt-0.5">Before reinsurance and discount.</p>
          {errors.gross && <p className="text-[11px] text-destructive mt-0.5">{errors.gross}</p>}
        </div>
        <div>
          <label className="text-[12px] font-medium block mb-1">Net premium / life / p.a. (₹) <span className="text-red-500">*</span></label>
          <input type="number" value={net} onChange={e => setNet(e.target.value)} placeholder="e.g. 2100" className={inp} />
          <p className="text-[11px] text-muted-foreground mt-0.5">After reinsurance recovery, before discount.</p>
          {errors.net && <p className="text-[11px] text-destructive mt-0.5">{errors.net}</p>}
        </div>
        <div>
          <label className="text-[12px] font-medium block mb-1">Client discount (%)</label>
          <input type="number" value={discount} onChange={e => setDiscount(e.target.value)} placeholder="0" min="0" max="100" className={inp} />
          <p className="text-[11px] text-muted-foreground mt-0.5">Pre-approved buffer: up to {appetiteBuffer}%.{discount ? ` You are entering ${discount}%.` : ''}</p>
          {discountExceedsBuffer && <p className="text-[11px] text-amber-700 mt-0.5 flex items-center gap-1"><AlertTriangle className="size-3.5 shrink-0" />Exceeds pre-approved buffer. Exception flag will be set.</p>}
          {errors.discount && <p className="text-[11px] text-destructive mt-0.5">{errors.discount}</p>}
        </div>

        <div>
          <label className="text-[12px] font-medium block mb-1">Pricing note <span className="text-red-500">*</span></label>
          <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} placeholder="e.g. Standard GTL rates applied. Age band 35–44 dominant. No hazard loading." className={cn(inp, 'resize-none')} />
          {errors.note && <p className="text-[11px] text-destructive">{errors.note}</p>}
        </div>

        {basis === 'MANUAL' && (
          <div>
            <label className="text-[12px] font-medium block mb-1">Override rationale <span className="text-red-500">*</span></label>
            <textarea value={overrideRationale} onChange={e => setOverrideRationale(e.target.value)} rows={3} placeholder="Reason for departing from table rates." className={cn(inp, 'resize-none')} />
            {errors.overrideRationale && <p className="text-[11px] text-destructive">{errors.overrideRationale}</p>}
          </div>
        )}

        {/* Total premium — prominent at bottom */}
        {totalPremium > 0 && (
          <div className="rounded-lg border border-border/30 bg-muted/20 px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mb-1">Total Annual Premium</p>
            <p className="text-[20px] font-semibold tabular-nums">{fmtINR(totalPremium)}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">{eligibleLives.toLocaleString('en-IN')} lives × ₹{net}/life × {(1 - Number(discount || 0) / 100).toFixed(2)}</p>
          </div>
        )}

        <Button className="w-full gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleSubmit} disabled={submitting}>
          <Calculator className="size-4" />{submitting ? 'Publishing…' : 'Publish pricing'}
        </Button>
      </div>
    </div>
  );
}

// ─── Status mirror (non-ACT) ──────────────────────────────────────────────────────────────────────

function PricingStatusMirror({ task, role }: { task: HandoffTask; role: string }) {
  const { upsertTask } = useHandoffStore();
  const isSales = role === 'SALES';
  const sla = getSlaInfo(task);
  const slaClsBg = sla.overdue ? 'bg-red-50 border-red-200' : sla.hRemaining <= 24 ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200';
  const slaClsTxt = sla.overdue ? 'text-destructive' : sla.hRemaining <= 24 ? 'text-amber-700' : 'text-emerald-700';

  if (task.status === HandoffStatus.REQUESTED || task.status === HandoffStatus.IN_PROGRESS) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <Clock className="size-4 text-muted-foreground shrink-0" />
          <span className="text-[14px] font-medium text-muted-foreground">Awaiting actuary pricing</span>
        </div>
        <div className={cn('flex items-center gap-2 rounded-lg border px-3 py-2.5', slaClsBg)}>
          <Clock className={cn('size-4 shrink-0', slaClsTxt)} />
          <span className={cn('text-[22px] font-mono tabular-nums leading-none', slaClsTxt)}>{sla.label}</span>
        </div>
        <p className="text-[12px] text-muted-foreground">Requested {fmtDateRel(task.requestedAt)}</p>
      </div>
    );
  }

  if (task.status === HandoffStatus.PUBLISHED) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
          <span className="text-[14px] font-semibold text-emerald-700">Pricing published</span>
        </div>
        {task.publishedPremium != null && (
          <div className="rounded-lg border border-border/30 bg-muted/20 px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mb-1">Total Annual Premium</p>
            <p className="text-[20px] font-semibold tabular-nums">{fmtINR(task.publishedPremium)}</p>
          </div>
        )}
        {task.publishedDiscountPct != null && (
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-muted-foreground">Client discount</span>
            <span className="tabular-nums">{task.publishedDiscountPct}%</span>
          </div>
        )}
        {task.publishedNote && (
          <div className="rounded-lg bg-muted/30 border border-border/40 px-3 py-2.5">
            <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mb-1">Pricing note</p>
            <p className="text-[13px] text-foreground">{task.publishedNote}</p>
          </div>
        )}
        <p className="text-[12px] text-muted-foreground">Priced {fmtDateRel(task.publishedAt)}</p>
        {isSales && <Button size="sm" variant="outline" className="w-full" onClick={() => upsertTask({ ...task, status: HandoffStatus.RETURNED })}>Acknowledge &amp; clear</Button>}
      </div>
    );
  }

  return null;
}

// ─── Pricing aside ─────────────────────────────────────────────────────────────────────────────

function PricingAside({ task, bundle, role, rfqId }: { task: HandoffTask; bundle: RfqBundle; role: string; rfqId: string }) {
  const router = useRouter();
  const cx = bundle.claimsExperience;
  const lives = bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;
  const credibility = getCredibility(cx?.years?.length ?? 0, lives);
  const initialBasis = suggestedBasis(credibility);
  const isAct = role === 'ACTUARIAL' || role === 'ACTUARY';
  const alreadyPublished = task.status === HandoffStatus.PUBLISHED;

  const [published, setPublished] = useState(false);
  const [publishedData, setPublishedData] = useState<{ basis: PricingBasis; gross: number; net: number; discountPct: number; total: number; note: string } | null>(null);

  return (
    <div className="flex flex-col gap-5">
      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
        {isAct ? 'Pricing' : 'Pricing Status'}
      </p>

      {isAct && alreadyPublished && !published && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2.5">
            <Lock className="size-4 text-muted-foreground shrink-0" />
            <span className="text-[13px] text-muted-foreground">Pricing already published</span>
          </div>
          <p className="text-[12px] text-muted-foreground">Published {fmtDate(task.publishedAt)}. Contact your Chief Actuary to amend.</p>
        </div>
      )}

      {isAct && !alreadyPublished && !published && (
        <ActPricingForm task={task} bundle={bundle} initialBasis={initialBasis} credibility={credibility} onPublished={p => { setPublished(true); setPublishedData(p); }} />
      )}

      {published && publishedData && (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5">
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
            <div><p className="text-[13px] font-semibold text-emerald-700">Pricing published</p><p className="text-[12px] text-emerald-600 mt-0.5">Sales has been notified.</p></div>
          </div>
          <div className="rounded-lg border border-border/30 bg-muted/20 px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground mb-1">Total Annual Premium</p>
            <p className="text-[20px] font-semibold tabular-nums">{fmtINR(publishedData.total)}</p>
          </div>
          <div className="flex flex-col gap-1 text-[13px]">
            <div className="flex justify-between"><span className="text-muted-foreground">Gross / life</span><span className="tabular-nums">{fmtINR(publishedData.gross)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Net / life</span><span className="tabular-nums">{fmtINR(publishedData.net)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="tabular-nums">{publishedData.discountPct}%</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Basis</span><span>{publishedData.basis.replace('_', ' ')}</span></div>
          </div>
          <p className="text-[12px] text-muted-foreground">Cannot be amended from here. Contact your Chief Actuary to amend.</p>
          <Button size="sm" variant="outline" className="w-full" onClick={() => router.push('/policy/referrals')}>← Back to workbench</Button>
        </div>
      )}

      {!isAct && <PricingStatusMirror task={task} role={role} />}
    </div>
  );
}

// ─── Inner page ─────────────────────────────────────────────────────────────────────────────

function ActCaseViewInner({ rfqId, taskId }: { rfqId: string; taskId: string }) {
  const { bundle } = useRfqBundle();
  const { role } = useRole();
  const { tasks } = useHandoffStore();
  const { setLabel } = useBreadcrumbStore();
  const router = useRouter();
  const censusPanelRef = useRef<HTMLDivElement>(null);
  const claimsPanelRef = useRef<HTMLDivElement>(null);

  const task = useMemo(() => tasks.find(t => t.taskId === taskId), [tasks, taskId]);

  useEffect(() => { if (bundle) setLabel(rfqId, bundle.employerName); }, [bundle, rfqId, setLabel]);
  useEffect(() => { if (task) setLabel(taskId, `Pricing Request · ${task.planName ?? task.planId}`); }, [task, taskId, setLabel]);

  if (!bundle) {
    return (
      <div className="flex h-full min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col gap-4 p-5">
          <Skeleton className="h-20 w-full rounded-none" />
          <Skeleton className="h-52 w-full rounded-none" />
          <div className="flex flex-col gap-4 px-6">{[1,2,3].map(i => <Skeleton key={i} className="h-40 w-full rounded-lg" />)}</div>
        </div>
        <div className="w-80 border-l border-border/40 p-5 flex flex-col gap-3">
          <Skeleton className="h-8 w-full" /><Skeleton className="h-48 w-full" />
        </div>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4 text-center">
        <AlertCircle className="size-8 text-destructive" />
        <div><p className="font-semibold">Pricing request not found</p><p className="text-[14px] text-muted-foreground mt-1">Task {taskId} does not exist.</p></div>
        <Button variant="outline" size="sm" onClick={() => router.push('/policy/referrals')}>← Back to Dispatch</Button>
      </div>
    );
  }

  const plan = bundle.plans.find(p => p.planId === task.planId);
  const version = bundle.quoteVersions.find(v => v.id === task.versionId);
  const rfqTasks = tasks.filter(t => t.rfqId === rfqId);
  const uwTask = rfqTasks.find(t => t.planId === task.planId && t.versionId === task.versionId && t.kind === HandoffKind.UW);
  const cx = bundle.claimsExperience;
  const lives = bundle.headcountData?.totalLives ?? 0;
  const credibility = getCredibility(cx?.years?.length ?? 0, lives);
  const priorPricings = rfqTasks.filter(t => t.taskId !== taskId && t.kind === HandoffKind.ACTUARY && t.status === HandoffStatus.PUBLISHED);
  const hasPriorPricings = priorPricings.length > 0;

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      {/* Left — scrollable */}
      <div className="flex-1 min-w-0 overflow-y-auto flex flex-col">
        {/* Back + title */}
        <div className="shrink-0 px-6 pt-4 pb-1">
          <button className="flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground transition-colors"
            onClick={() => router.push('/policy/referrals')}>
            <ArrowLeft className="size-3.5" /> Back to Dispatch
          </button>
          <h1 className="text-[22px] font-bold tracking-tight mt-1.5">Pricing Request — {plan?.name ?? task.planId}</h1>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            {version && <span className="text-[13px] text-muted-foreground">{version.name}</span>}
            <span className="text-muted-foreground/40">·</span>
            <span className="text-[13px] text-muted-foreground">Requested {formatDistanceToNow(new Date(task.requestedAt), { addSuffix: true })}</span>
          </div>
        </div>

        {/* Zone 1 — Pricing inputs bar */}
        <Zone1SignalBar bundle={bundle} task={task} censusPanelRef={censusPanelRef} claimsPanelRef={claimsPanelRef} />

        {/* Zone 2 — Constraints + exposure */}
        <Zone2ConstraintsExposure task={task} plan={plan} bundle={bundle} rfqTasks={rfqTasks} />

        {/* Divider */}
        <div className="shrink-0 mx-6 h-px bg-border/30 mb-1" />

        {/* Zone 3 — Evidence panels */}
        <div className="flex-1 px-6 pb-8 flex flex-col gap-3 pt-4">
          <PanelA_Census bundle={bundle} plan={plan} credibility={credibility} panelRef={censusPanelRef} />
          <PanelB_Claims bundle={bundle} credibility={credibility} panelRef={claimsPanelRef} />
          {(bundle.finalRateCard != null || bundle.actuaryPricing != null) && (
            <PanelC_RateCard bundle={bundle} versionId={task.versionId} planId={task.planId} rfqId={rfqId} router={router} />
          )}
          <PanelD_PlanStructure plan={plan} uwTask={uwTask} />

          {hasPriorPricings && (
            <DisclosurePanel trigger={`Prior pricing on this group (${priorPricings.length}) ›`} defaultOpen>
              <div className="flex flex-col gap-3">
                {priorPricings.map(t => (
                  <div key={t.taskId} className="rounded-lg border border-border/30 px-4 py-3 text-[13px] flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">{t.planId}</span>
                      <span className="text-[12px] text-muted-foreground">{fmtDate(t.publishedAt)}</span>
                    </div>
                    {t.publishedPremium != null && <div className="flex justify-between"><span className="text-muted-foreground">Total</span><span className="tabular-nums font-medium">{fmtINR(t.publishedPremium)}</span></div>}
                    {t.publishedDiscountPct != null && <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="tabular-nums">{t.publishedDiscountPct}%</span></div>}
                    {t.publishedNote && <p className="text-muted-foreground italic truncate">"{t.publishedNote}"</p>}
                  </div>
                ))}
              </div>
            </DisclosurePanel>
          )}

          <DisclosurePanel trigger="Request details ›" defaultOpen={false}>
            <div className="flex flex-col gap-2 text-[13px]">
              <div className="flex justify-between"><span className="text-muted-foreground">Plan</span><span>{plan?.name ?? task.planId}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Version</span><span>{version?.name ?? task.versionId}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Requested</span><span>{fmtDate(task.requestedAt)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Eligible lives</span><span>{task.lives.toLocaleString('en-IN')}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">SLA window</span><span>{task.slaHours}h</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Complexity</span><span>{pricingComplexity(bundle).label}</span></div>
            </div>
          </DisclosurePanel>
        </div>
      </div>

      {/* Right — sticky aside */}
      <div className="w-80 shrink-0 border-l border-border/40 overflow-y-auto bg-muted/5">
        <div className="sticky top-0 px-5 pt-5 pb-6">
          <PricingAside task={task} bundle={bundle} role={role} rfqId={rfqId} />
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────────────────

export default function ActCaseViewPage() {
  const { rfqId, taskId } = useParams<{ rfqId: string; taskId: string }>();
  return (
    <RfqBundleProvider rfqId={rfqId}>
      <ActCaseViewInner rfqId={rfqId} taskId={taskId} />
    </RfqBundleProvider>
  );
}
