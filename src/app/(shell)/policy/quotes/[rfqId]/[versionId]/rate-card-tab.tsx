'use client';

import { useState } from 'react';
import {
  ChevronDown, ChevronRight, Zap, Download, Loader2,
  CheckCircle2, AlertTriangle, XCircle, Info, BarChart3,
} from 'lucide-react';
import { useRfqBundle } from '@/context/RfqBundleContext';
import { useRole } from '@/hooks/useRole';
import { useEscalationStore } from '@/stores/escalationStore';
import { useHandoffStore } from '@/stores/handoffStore';
import { canAddClauseCarveout } from '@/lib/permissions';
import { runPricingMacro, updatePlan } from '@/lib/api/quotation-client';
import {
  EscalationKind, EscalationStatus, HandoffKind, HandoffStatus, PlanHandoffStatus,
  type Plan, type ExcludedClause,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtL(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(2)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtINR(n: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function relTime(iso: string): string {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (h < 1)  return 'just now';
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7)  return `${d}d ago`;
  return fmtDate(iso);
}

function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionCard({ title, children, collapsible = false, defaultOpen = true }: {
  title: string; children: React.ReactNode; collapsible?: boolean; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div
        className={cn('px-4 py-2.5 bg-muted/30 border-b border-border/20 flex items-center justify-between', collapsible && 'cursor-pointer hover:bg-muted/40 transition-colors')}
        onClick={collapsible ? () => setOpen(o => !o) : undefined}
      >
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
        {collapsible && (open ? <ChevronDown className="size-3.5 text-muted-foreground" /> : <ChevronRight className="size-3.5 text-muted-foreground" />)}
      </div>
      {(!collapsible || open) && <div>{children}</div>}
    </div>
  );
}

function LabelValueRow({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col px-4 py-2.5 border-b border-border/10 last:border-0', className)}>
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <span className="text-[12px] font-semibold text-foreground leading-snug mt-0.5">{value}</span>
    </div>
  );
}

function KpiTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex flex-col px-4 py-3 border-r border-border/20 last:border-0">
      <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground mb-1">{label}</span>
      <span className="text-sm font-bold text-foreground tabular-nums leading-tight">{value}</span>
      {sub && <span className="text-[10px] text-muted-foreground mt-0.5">{sub}</span>}
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function RateCardTabContent({ rfqId, versionId }: { rfqId: string; versionId: string }) {
  const { bundle, refetch } = useRfqBundle();
  const { role, userName } = useRole();
  const { raise, getForVersion } = useEscalationStore();
  const { upsertTask, getTaskForPlan } = useHandoffStore();

  const [innerTab, setInnerTab] = useState<'build-up' | 'derivation' | 'rate-grid' | 'riders' | 'model-factor' | 'plans'>('build-up');
  const [lever, setLever]                   = useState<number | null>(null);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingError, setPricingError]     = useState<string | null>(null);
  const [addingClauseForPlanId, setAddingClauseForPlanId] = useState<string | null>(null);
  const [newClause, setNewClause]           = useState({ code: '', label: '', reason: '' });

  // Waterfall pickers
  const [wpAgeBand,    setWpAgeBand]    = useState('31–40');
  const [wpGender,     setWpGender]     = useState('Male');
  const [wpHazard,     setWpHazard]     = useState('Class I');

  if (!bundle) return null;

  const activeVersion = bundle.quoteVersions.find(v => v.id === versionId);
  const priceRun      = bundle.actuaryPricing.byVersion[versionId] ?? null;
  const card          = bundle.finalRateCard ?? null;
  const appetite      = bundle.mphAppetite ?? null;
  const rateGrid      = bundle.actuaryPricing.rateGrid ?? null;
  const grossUpDecomp = bundle.actuaryPricing.grossUpDecomposition ?? [];
  const riders        = bundle.actuaryPricing.riders ?? [];
  const mfTable       = bundle.actuaryPricing.modelFactorTable ?? null;
  const versionPlans  = bundle.plans.filter(p => p.quoteVersionId === versionId);

  const isActuarial = canAddClauseCarveout(role);
  const isSales     = role === 'SALES';
  const canPrice    = role === 'SALES' || role === 'ACTUARIAL' || role === 'ACTUARY';
  const isReadOnly  = !isSales && !isActuarial;

  // Lever (default = actuaryPricing modelFactor)
  const effectiveLever = lever ?? (priceRun?.modelFactor ?? 1.0);
  const discountPct    = parseFloat(((1 - effectiveLever) * 100).toFixed(1));
  const breakEvenFactor = priceRun?.breakEvenFactor ?? 0.80;

  // Live lever calculations
  const liveNegotiated = priceRun ? Math.round(priceRun.technicalPremium * effectiveLever) : 0;
  const liveGstPct     = card?.gstPct ?? 18;
  const liveFinal      = Math.round(liveNegotiated * (1 + liveGstPct / 100));
  const belowFloor     = priceRun ? liveNegotiated < priceRun.breakEvenFloor : false;

  // Supervisor overrides
  const versionEscalations = getForVersion(rfqId, versionId).filter(e => e.kind === EscalationKind.EXTRA_DISCOUNT);
  const pendingOverride     = versionEscalations.find(e => e.status === EscalationStatus.PENDING);
  const approvedOverride    = versionEscalations.find(e => e.status === EscalationStatus.APPROVED);
  const rejectedOverride    = versionEscalations.find(e => e.status === EscalationStatus.REJECTED && !pendingOverride && !approvedOverride);
  const effectiveBuffer     = appetite ? Math.max(appetite.maxDiscountPct, approvedOverride?.askedPct ?? 0) : 100;
  const withinAuthority     = discountPct <= effectiveBuffer;

  // ── Actions ───────────────────────────────────────────────────────────────

  async function handlePriceWithActuary() {
    setPricingLoading(true);
    setPricingError(null);
    try {
      await runPricingMacro(rfqId);
      await refetch();
    } catch {
      setPricingError('Pricing run failed. Retry?');
    } finally {
      setPricingLoading(false);
    }
  }

  async function handleExport() {
    try {
      const blob = await runPricingMacro(rfqId);
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `GTL-Pricing-Macro-${versionId}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { /* silent */ }
  }

  function handleRequestOverride() {
    raise({
      rfqId,
      versionId,
      kind: EscalationKind.EXTRA_DISCOUNT,
      askedPct: discountPct,
      note: `Sales requests ${discountPct}% discount (buffer: ${effectiveBuffer}%)`,
    });
  }

  async function handleAddClause(plan: Plan) {
    if (!newClause.code || !newClause.label) return;
    const clause: ExcludedClause = { ...newClause, byDesk: userName };
    await updatePlan(rfqId, plan.planId, { excludedClauses: [...plan.excludedClauses, clause] });
    await refetch();
    setAddingClauseForPlanId(null);
    setNewClause({ code: '', label: '', reason: '' });
  }

  async function handleRemoveClause(plan: Plan, code: string) {
    await updatePlan(rfqId, plan.planId, { excludedClauses: plan.excludedClauses.filter(c => c.code !== code) });
    await refetch();
  }

  async function handleRequestCarveOut(plan: Plan) {
    upsertTask({
      taskId: uid(),
      rfqId,
      planId: plan.planId,
      versionId,
      kind: HandoffKind.ACTUARY,
      status: HandoffStatus.REQUESTED,
      reason: 'Clause carve-out request from rate card screen',
      lives: 0,
      slaHours: 48,
      requestedAt: new Date().toISOString(),
    });
    await updatePlan(rfqId, plan.planId, { handoffStatus: PlanHandoffStatus.PRICING_REQUESTED });
    await refetch();
  }

  // ── Tab renderers ─────────────────────────────────────────────────────────

  function renderBuildUp() {
    const layers = priceRun?.waterfall?.layers ?? [];
    return (
      <div className="p-4 flex flex-col gap-4">
        <p className="text-[11px] text-muted-foreground italic">Per representative life · FE-derived from effective card</p>

        {/* Pickers row */}
        <div className="flex flex-wrap gap-3 text-[11px]">
          {([
            { label: 'Age band',    value: wpAgeBand,    setValue: setWpAgeBand,    opts: ['18–25','26–30','31–40','41–50','51–60'] },
            { label: 'Gender',      value: wpGender,     setValue: setWpGender,     opts: ['Male','Female'] },
            { label: 'Hazard',      value: wpHazard,     setValue: setWpHazard,     opts: rateGrid?.hazardClasses ?? ['Class I','Class II','Class III'] },
          ] as const).map(p => (
            <label key={p.label} className="flex items-center gap-1.5 text-muted-foreground">
              {p.label}
              <select
                value={p.value}
                onChange={e => p.setValue(e.target.value)}
                className="border border-border/50 rounded px-1.5 py-0.5 text-[11px] text-foreground bg-background"
              >
                {p.opts.map(o => <option key={o}>{o}</option>)}
              </select>
            </label>
          ))}
        </div>

        {layers.length === 0 ? (
          <p className="text-[11px] text-muted-foreground italic">No rate cell for this combination.</p>
        ) : (
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-border/20 bg-muted/10">
                {['Layer', '/mille', '₹ Premium', 'Note'].map(h => (
                  <th key={h} className={cn('py-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground', h === 'Layer' || h === 'Note' ? 'text-left px-4' : 'text-right px-3')}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {layers.map((row, i) => (
                <tr key={i} className={cn('border-b border-border/10 last:border-0', row.isFinal ? 'bg-muted/30' : 'hover:bg-muted/10')}>
                  <td className={cn('px-4 py-2 text-foreground leading-snug', row.isFinal && 'font-bold', row.delta && 'text-muted-foreground')}>
                    {row.delta ? `+ ${row.layer}` : row.layer}
                    {row.layer === 'Model factor (×0.90)' && (
                      <span className="ml-1 text-[9px] text-sky-600 font-medium">[live]</span>
                    )}
                  </td>
                  <td className={cn('px-3 py-2 text-right tabular-nums', row.delta ? 'text-muted-foreground' : 'text-foreground', row.isFinal && 'font-bold')}>
                    {row.delta ? `+${row.permille.toFixed(2)}` : row.permille.toFixed(2)}
                  </td>
                  <td className={cn('px-3 py-2 text-right tabular-nums', row.delta ? 'text-muted-foreground' : 'text-foreground', row.isFinal && 'font-bold')}>
                    {row.delta ? `+₹${row.premium}` : `₹${row.premium.toLocaleString('en-IN')}`}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground italic text-[10px]">{row.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    );
  }

  function renderDerivation() {
    const tech   = priceRun?.technicalPremium   ?? 0;
    const floor  = priceRun?.breakEvenFloor     ?? 0;
    const neg    = priceRun?.negotiatedPremium  ?? 0;
    const final_ = priceRun?.finalPremiumInclGst ?? 0;
    const gst    = final_ - neg;
    const pureMortalityFloor = Math.round(tech * 0.70);

    const grossTotal = grossUpDecomp.reduce((s, c) => s + c.pct, 0);

    return (
      <div className="p-4 flex flex-col gap-6">
        {/* Section 1 */}
        <div>
          <p className="text-[11px] font-semibold text-foreground mb-2">Filed → commercial gross-up</p>
          <p className="text-[10px] text-muted-foreground mb-3">Mortality basis: IRDAI-filed pure mortality (2006-08 LIC tables)</p>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-border/20 bg-muted/10">
                <th className="text-left px-4 py-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Component</th>
                <th className="text-right px-4 py-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">%</th>
              </tr>
            </thead>
            <tbody>
              {grossUpDecomp.map((row, i) => (
                <tr key={i} className="border-b border-border/10">
                  <td className="px-4 py-2 text-foreground">{row.component}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">{row.pct}%</td>
                </tr>
              ))}
              <tr className="border-t border-border/20 bg-muted/20">
                <td className="px-4 py-2 font-bold text-foreground">Gross-up factor</td>
                <td className="px-4 py-2 text-right font-bold text-foreground tabular-nums">
                  ×{card?.grossUpFactor?.toFixed(2) ?? (1 + grossTotal / 100).toFixed(2)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Section 2 */}
        {priceRun && (
          <div>
            <p className="text-[11px] font-semibold text-foreground mb-3">Negotiation &amp; floor</p>
            <div className="flex flex-col divide-y divide-border/20 border border-border/30 rounded-lg overflow-hidden">
              {[
                { label: 'Pure-mortality floor',  value: fmtL(pureMortalityFloor), note: 'Floor at 70% of technical' },
                { label: 'Technical premium',     value: fmtL(tech) },
                { label: `Break-even floor (×${breakEvenFactor})`, value: `${fmtL(floor)}`, note: 'Risk + expense' },
                { label: 'Negotiated premium',    value: fmtL(neg) },
                { label: 'Feasibility',           value: priceRun.feasible ? 'FEASIBLE ✓' : 'BELOW FLOOR ✗' },
                { label: `+ GST (${liveGstPct}%)`, value: fmtL(final_ - neg) },
                { label: 'Final premium',         value: fmtL(final_) },
              ].map(row => (
                <div key={row.label} className="flex items-baseline justify-between px-4 py-2">
                  <span className="text-[11px] text-muted-foreground">{row.label}</span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[12px] font-semibold tabular-nums text-foreground">{row.value}</span>
                    {row.note && <span className="text-[10px] text-muted-foreground italic">{row.note}</span>}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[10px] text-muted-foreground italic leading-relaxed">
              Negotiated premium is allocated proportionally to plans by sum insured. Each plan is floored at its own break-even. SUM(plan premiums) = version negotiated premium.
            </p>
          </div>
        )}
      </div>
    );
  }

  function renderRateGrid() {
    if (!rateGrid) return <p className="p-4 text-[11px] text-muted-foreground italic">Rate grid not available.</p>;
    const [activeHazard, setActiveHazard] = useState(rateGrid.activeHazard);
    return (
      <div className="p-4 flex flex-col gap-4">
        <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
          Hazard class
          <select
            value={activeHazard}
            onChange={e => setActiveHazard(e.target.value)}
            className="border border-border/50 rounded px-1.5 py-0.5 text-[11px] text-foreground bg-background"
          >
            {rateGrid.hazardClasses.map(h => <option key={h}>{h}</option>)}
          </select>
        </label>
        <table className="w-full text-[11px]">
          <thead>
            <tr className="border-b border-border/20 bg-muted/10">
              {['Age band', 'Gender', 'Filed /‰', 'Commercial /‰', 'Final /‰'].map(h => (
                <th key={h} className={cn('py-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground', h === 'Age band' || h === 'Gender' ? 'text-left px-4' : 'text-right px-4')}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rateGrid.cells.map((cell, i) => (
              <tr key={i} className="border-b border-border/10 hover:bg-muted/10">
                <td className="px-4 py-2 text-foreground">{cell.ageBand}</td>
                <td className="px-4 py-2 text-muted-foreground">{cell.gender}</td>
                <td className="px-4 py-2 text-right tabular-nums">{cell.filed.toFixed(2)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{cell.commercial.toFixed(2)}</td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {cell.final.toFixed(2)}
                  {cell.mfFlag && <span className="ml-1 text-[9px] bg-sky-100 text-sky-700 border border-sky-200 rounded px-1">MF</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function renderRiders() {
    if (riders.length === 0) return <p className="p-4 text-[11px] text-muted-foreground italic">No riders attached to this product.</p>;
    return (
      <div className="p-4 flex flex-col gap-3">
        <p className="text-[10px] text-muted-foreground italic">
          Member premium = base premium + Σ attached rider premiums. Rider SA may differ from base SA.
        </p>
        {riders.map(rider => (
          <div key={rider.code} className="rounded-lg border border-border bg-card p-4 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-foreground">{rider.name}</span>
              <span className="text-[10px] font-mono border border-border/50 rounded px-1.5 py-0.5 text-muted-foreground">{rider.code}</span>
            </div>
            <p className="text-[11px] text-muted-foreground">Parent: {rider.parentProduct}</p>
            <p className="text-[11px] text-muted-foreground">Rate form: <span className="font-medium text-foreground capitalize">{rider.rateForm}</span> &nbsp;·&nbsp; Rate: <span className="font-medium text-foreground">{rider.rate}</span></p>
            <p className="text-[10px] text-muted-foreground italic">{rider.notes}</p>
          </div>
        ))}
      </div>
    );
  }

  function renderModelFactor() {
    if (!mfTable) return <p className="p-4 text-[11px] text-muted-foreground italic">Model factor table not available.</p>;
    const { active } = mfTable;
    return (
      <div className="p-4 flex flex-col gap-4">
        {/* Identity */}
        <div className="rounded-lg border border-border/40 overflow-hidden">
          {[
            { label: 'Table ID',        value: active.id },
            { label: 'Type',            value: active.type },
            { label: 'Scope',           value: active.scope },
            { label: 'Approval req.',   value: active.approvalRequirement },
            { label: 'Floor policy',    value: active.floorPolicy },
            { label: 'Approvers',       value: active.approvers.join(' · ') },
            { label: 'Valid',           value: `${fmtDate(active.validFrom)} – ${fmtDate(active.validTo)}` },
          ].map(r => (
            <div key={r.label} className="flex items-baseline gap-3 px-4 py-2 border-b border-border/10 last:border-0">
              <span className="text-[10px] text-muted-foreground w-28 shrink-0">{r.label}</span>
              <span className="text-[11px] font-medium text-foreground">{r.value}</span>
            </div>
          ))}
        </div>

        {/* Cell adjustments */}
        <table className="w-full text-[11px]">
          <thead>
            <tr className="border-b border-border/20 bg-muted/10">
              {['Dimension', 'Adjustment', 'Note'].map(h => (
                <th key={h} className="text-left px-4 py-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {active.cellAdjustments.map((row, i) => (
              <tr key={i} className="border-b border-border/10 last:border-0">
                <td className="px-4 py-2 text-foreground">{row.dimension}</td>
                <td className="px-4 py-2 tabular-nums font-medium">{row.adjustment}</td>
                <td className="px-4 py-2 text-muted-foreground italic">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[10px] text-muted-foreground italic">
          Most-specific dimension wins. Ties compound. Applied as reversible deltas — the filed card is never modified.
        </p>
      </div>
    );
  }

  function renderPlans() {
    if (versionPlans.length === 0) {
      return <p className="p-4 text-[11px] text-muted-foreground italic">No plans on this quote yet — the version roll-up applies.</p>;
    }
    if (!priceRun) {
      return <p className="p-4 text-[11px] text-muted-foreground italic">Price the version first to see per-plan allocation.</p>;
    }
    const richByPlan = priceRun.byPlanRich ?? {};
    const totals = {
      technical:   versionPlans.reduce((s, p) => s + (richByPlan[p.planId]?.technicalPremium ?? 0), 0),
      floor:       versionPlans.reduce((s, p) => s + (richByPlan[p.planId]?.breakEvenFloor ?? 0), 0),
      negotiated:  versionPlans.reduce((s, p) => s + (richByPlan[p.planId]?.negotiatedPremium ?? 0), 0),
      actuary:     versionPlans.reduce((s, p) => s + (richByPlan[p.planId]?.actuaryPremium ?? 0), 0),
      lives:       versionPlans.reduce((s, p) => s + (richByPlan[p.planId]?.lives ?? 0), 0),
    };
    return (
      <div className="p-4">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="border-b border-border/20 bg-muted/10">
              {['Plan', 'Technical', 'Floor', 'Negotiated', 'Actuary premium', 'Lives', 'Feasibility'].map(h => (
                <th key={h} className={cn('py-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground', h === 'Plan' ? 'text-left px-4' : 'text-right px-4')}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {versionPlans.map(plan => {
              const r = richByPlan[plan.planId];
              const feasible = r?.feasibility === 'FEASIBLE';
              return (
                <tr key={plan.planId} className="border-b border-border/10 hover:bg-muted/10">
                  <td className="px-4 py-2.5 font-medium text-foreground">{plan.name}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r ? fmtL(r.technicalPremium) : '—'}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r ? fmtL(r.breakEvenFloor) : '—'}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r ? fmtL(r.negotiatedPremium) : '—'}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r ? fmtL(r.actuaryPremium) : '—'}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r?.lives ?? '—'}</td>
                  <td className="px-4 py-2.5 text-right">
                    {r ? (
                      <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded-full border', feasible ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200')}>
                        {feasible ? 'FEASIBLE ✓' : 'BELOW FLOOR ✗'}
                      </span>
                    ) : '—'}
                  </td>
                </tr>
              );
            })}
            {/* Total row */}
            <tr className="border-t-2 border-border/30 bg-muted/10 font-bold">
              <td className="px-4 py-2.5 text-foreground">Version total</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{fmtL(totals.technical)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{fmtL(totals.floor)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{fmtL(totals.negotiated)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{fmtL(totals.actuary)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{totals.lives}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const INNER_TABS = [
    { key: 'build-up'      as const, label: 'Rate build-up' },
    { key: 'derivation'    as const, label: 'Derivation' },
    { key: 'rate-grid'     as const, label: 'Rate grid' },
    { key: 'riders'        as const, label: 'Riders' },
    { key: 'model-factor'  as const, label: 'Model factor' },
    { key: 'plans'         as const, label: 'Plans' },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="flex flex-col">

        {/* ── Masthead ──────────────────────────────────────────────────────── */}
        <div className="px-6 pt-5 pb-5 border-b border-border/40 bg-gradient-to-br from-muted/40 to-background flex items-start justify-between gap-4">
          <div>
            {priceRun && (
              <span className={cn(
                'inline-flex text-[9px] font-black uppercase tracking-[0.12em] px-2 py-0.5 rounded border mb-2',
                priceRun.isLiveRun
                  ? 'bg-green-50 text-green-700 border-green-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200',
              )}>
                {priceRun.isLiveRun ? 'LIVE RUN' : 'SEED DATA'}
              </span>
            )}
            <h2 className="text-[22px] font-black text-foreground leading-tight tracking-tight">
              {activeVersion?.name ?? versionId}
            </h2>
            <p className="text-[11px] text-muted-foreground mt-0.5">{bundle.employerName} · Commercial rate card</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm" variant="outline" className="h-8 text-xs gap-1.5"
              disabled={!canPrice || pricingLoading}
              onClick={handlePriceWithActuary}
              title={!canPrice ? 'Only Sales or Actuarial can run pricing' : undefined}
            >
              {pricingLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Zap className="size-3.5" />}
              Price with actuary
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={handleExport}>
              <Download className="size-3.5" /> Export macro
            </Button>
          </div>
        </div>

        <div className="p-5 flex flex-col gap-6 max-w-5xl mx-auto w-full">

          {pricingError && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px]">
              <AlertTriangle className="size-3.5 shrink-0" />
              {pricingError}
              <button className="ml-auto underline" onClick={handlePriceWithActuary}>Retry</button>
            </div>
          )}

          {/* ── Allocated rate card ───────────────────────────────────────── */}
          {card && (
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-3">Allocated rate card</p>
              <div className="rounded-2xl border overflow-hidden">
                {/* Hero */}
                <div className="px-5 pt-4 pb-4 border-b border-border/40 bg-gradient-to-br from-emerald-50/60 to-green-50/20 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xl font-black text-emerald-900 leading-tight">{card.insurer}</p>
                    <p className="text-[11px] font-mono text-emerald-700/70 mt-0.5">{card.ref}</p>
                  </div>
                  <span className="text-[10px] text-muted-foreground shrink-0 mt-1">Allocated {relTime(card.allocatedAt)}</span>
                </div>
                {/* KPI tiles */}
                <div className="grid grid-cols-4 divide-x divide-border/40 border-b border-border/40">
                  {[
                    { label: 'Blended rate', value: `${card.blendedRatePermille}‰` },
                    { label: 'Gross-up',     value: `×${card.grossUpFactor}` },
                    { label: 'GST',          value: `${card.gstPct}%` },
                    { label: 'Schedule cells', value: String(card.scheduleCellCount) },
                  ].map(({ label, value }) => (
                    <div key={label} className="px-4 py-3 flex flex-col">
                      <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
                      <p className="text-2xl font-black text-foreground tabular-nums mt-1 leading-none">{value}</p>
                    </div>
                  ))}
                </div>
                {/* Filing details */}
                <div className="px-5 py-3 bg-muted/20 grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-4">
                  {[
                    { label: 'Product UIN', value: card.productUIN ?? '—' },
                    { label: 'Filing',      value: `${card.filingYear} · ${card.version}` },
                    { label: 'Effective',   value: card.effectiveFrom && card.effectiveTo ? `${fmtDate(card.effectiveFrom)} – ${fmtDate(card.effectiveTo)}` : '—' },
                    { label: 'Rate basis',  value: card.rateBasis ?? '—' },
                  ].map(r => (
                    <div key={r.label} className="flex flex-col">
                      <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{r.label}</span>
                      <span className="text-[11px] font-semibold text-foreground mt-0.5">{r.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── Premium architecture ──────────────────────────────────────── */}
          {priceRun && (
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-3">Premium architecture</p>
              <div className="rounded-2xl border overflow-hidden">
                {/* Hero — negotiated premium */}
                <div className={cn(
                  'px-5 pt-4 pb-4 border-b border-border/40 bg-gradient-to-br',
                  belowFloor ? 'from-red-50/60 to-rose-50/20' : 'from-teal-50/60 to-cyan-50/20',
                )}>
                  <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-2">Negotiated premium</p>
                  <p className={cn('text-[32px] font-black tabular-nums leading-none tracking-tight', belowFloor ? 'text-red-900' : 'text-teal-900')}>
                    {fmtL(liveNegotiated)}
                  </p>
                  <div className="mt-2.5 flex items-center gap-3 flex-wrap">
                    <span className="text-[11px] text-muted-foreground">
                      Final incl. GST: <span className="font-bold text-foreground">{fmtL(liveFinal)}</span>
                    </span>
                    <span className={cn('inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full border',
                      belowFloor ? 'bg-red-50 border-red-200 text-red-700' : 'bg-green-50 border-green-200 text-green-700',
                    )}>
                      {belowFloor ? <XCircle className="size-3" /> : <CheckCircle2 className="size-3" />}
                      {belowFloor ? 'Below floor' : 'Feasible'}
                    </span>
                  </div>
                </div>

                {/* Cascade tiles */}
                <div className="grid grid-cols-3 divide-x divide-border/40 border-b border-border/40">
                  <div className="px-4 py-3 flex flex-col">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Technical</p>
                    <p className="text-xl font-black text-foreground tabular-nums mt-1 leading-none">{fmtL(priceRun.technicalPremium)}</p>
                  </div>
                  <div className="px-4 py-3 flex flex-col">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Break-even floor</p>
                    <p className="text-xl font-black text-foreground tabular-nums mt-1 leading-none">{fmtL(priceRun.breakEvenFloor)}</p>
                    <p className="text-[9px] text-muted-foreground mt-1">×{breakEvenFactor} of technical</p>
                  </div>
                  <div className="px-4 py-3 flex flex-col">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Per life</p>
                    <p className="text-xl font-black text-foreground tabular-nums mt-1 leading-none">{fmtINR(priceRun.perLifePremium)}</p>
                    <p className="text-[9px] text-muted-foreground mt-1">{priceRun.lives} lives</p>
                  </div>
                </div>

                {/* Model factor strip */}
                <div className="px-5 py-3 flex items-center gap-6 flex-wrap">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[10px] text-muted-foreground">Model factor</span>
                    <span className="text-base font-black text-foreground tabular-nums">{effectiveLever.toFixed(2)}</span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[10px] text-muted-foreground">Discount</span>
                    <span className="text-base font-black text-foreground tabular-nums">{discountPct}%</span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[10px] text-muted-foreground">GST rate</span>
                    <span className="text-base font-black text-foreground tabular-nums">{liveGstPct}%</span>
                  </div>
                </div>

                {belowFloor && (
                  <div className="px-5 py-3 border-t border-border/40 bg-amber-50/50 flex items-center gap-2 text-amber-700 text-[11px]">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    Below break-even floor ({fmtL(priceRun.breakEvenFloor)}). Actuary sign-off required — not bookable as-is.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── What-if lever ─────────────────────────────────────────────── */}
          {priceRun && (
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-3">What-if · not persisted</p>
              <div className="rounded-2xl border overflow-hidden">
                <div className="px-5 py-5 flex flex-col gap-5">

                  {/* Live numbers */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Model factor</p>
                      <p className="text-[28px] font-black text-foreground tabular-nums leading-none mt-0.5">{effectiveLever.toFixed(2)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Implied discount</p>
                      <p className="text-[28px] font-black text-foreground tabular-nums leading-none mt-0.5">{discountPct}%</p>
                    </div>
                  </div>

                  {/* Slider */}
                  <input
                    type="range" min={0.80} max={1.00} step={0.01}
                    value={effectiveLever}
                    onChange={e => setLever(parseFloat(e.target.value))}
                    className="w-full accent-foreground"
                  />
                  <div className="flex justify-between text-[9px] text-muted-foreground -mt-3">
                    <span>0.80 · 20% disc</span><span>1.00 · 0% disc</span>
                  </div>

                  {/* Live outputs */}
                  <div className="grid grid-cols-2 gap-4 pt-1 border-t border-border/40">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Negotiated</p>
                      <p className="text-lg font-black text-foreground tabular-nums mt-0.5">{fmtL(liveNegotiated)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Final incl. GST</p>
                      <p className="text-lg font-black text-foreground tabular-nums mt-0.5">{fmtL(liveFinal)}</p>
                    </div>
                  </div>

                  {/* Appetite envelope */}
                  {appetite && (
                    <div className="flex flex-col gap-3 pt-1 border-t border-border/40">
                      <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Appetite envelope</p>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { label: 'MPH category',      value: appetite.category },
                          { label: 'Preapproved buffer', value: `${appetite.maxDiscountPct}%` },
                          { label: 'UW authority',       value: appetite.uwAuthorityBand },
                        ].map(r => (
                          <div key={r.label} className="rounded-xl bg-muted/40 border border-border/30 px-3 py-2.5">
                            <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{r.label}</p>
                            <p className="text-sm font-black text-foreground mt-0.5">{r.value}</p>
                          </div>
                        ))}
                      </div>

                      {belowFloor ? (
                        <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-[11px] text-red-700 font-medium">
                          <XCircle className="size-4 shrink-0" />
                          Below break-even floor — actuary sign-off required · not bookable
                        </div>
                      ) : withinAuthority ? (
                        <div className="flex items-center gap-2 rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-[11px] text-green-700 font-medium">
                          <CheckCircle2 className="size-4 shrink-0" />
                          Within sales authority ✓
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-[11px] text-amber-700 font-medium">
                          <AlertTriangle className="size-4 shrink-0" />
                          Beyond buffer — UW referral required
                        </div>
                      )}
                    </div>
                  )}

                  {/* Supervisor override */}
                  {appetite && !withinAuthority && !belowFloor && isSales && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 flex flex-col gap-2">
                      <p className="text-[9px] font-black uppercase tracking-[0.12em] text-amber-700">Supervisor override</p>
                      {!pendingOverride && !approvedOverride && !rejectedOverride && (
                        <Button size="sm" variant="outline" className="h-8 text-xs self-start" onClick={handleRequestOverride}>
                          Request override for {discountPct}%
                        </Button>
                      )}
                      {pendingOverride && (
                        <p className="text-[11px] text-amber-800">With supervisor · {pendingOverride.askedPct}% asked · {relTime(pendingOverride.createdAt ?? new Date().toISOString())}</p>
                      )}
                      {approvedOverride && (
                        <div className="flex items-center gap-2 text-green-700 text-[11px]">
                          <CheckCircle2 className="size-3.5" />
                          [APPROVED] Up to {approvedOverride.askedPct}% · by {approvedOverride.decidedBy ?? 'Supervisor'} · {relTime(approvedOverride.decidedAt ?? new Date().toISOString())}
                        </div>
                      )}
                      {rejectedOverride && (
                        <div className="flex flex-col gap-2">
                          <p className="text-[11px] text-red-700">[REJECTED] {rejectedOverride.decisionNote ?? 'Override denied.'}</p>
                          <Button size="sm" variant="outline" className="h-8 text-xs self-start" onClick={handleRequestOverride}>
                            Re-request override for {discountPct}%
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                </div>
              </div>
            </div>
          )}

          {/* ── Clause carve-outs ─────────────────────────────────────────── */}
          {versionPlans.length > 0 && (
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-3">Clause carve-outs</p>
              <div className="rounded-2xl border overflow-hidden divide-y divide-border/40">
                {versionPlans.map(plan => {
                  const openTask = getTaskForPlan && getTaskForPlan(plan.planId);
                  const hasTask  = !!openTask;
                  return (
                    <div key={plan.planId} className="p-5 flex flex-col gap-3">
                      <p className="text-[13px] font-bold text-foreground">{plan.name}</p>
                      {plan.excludedClauses.length === 0 ? (
                        <p className="text-[11px] text-muted-foreground italic">No clauses excluded.</p>
                      ) : (
                        <div className="flex flex-col gap-2">
                          {plan.excludedClauses.map(clause => (
                            <div key={clause.code} className="flex items-start justify-between gap-3">
                              <div className="flex flex-col gap-0.5">
                                <span className="text-[11px] line-through text-muted-foreground">{clause.label}</span>
                                <span className="text-[10px] text-muted-foreground/70">by {clause.byDesk} · "{clause.reason}"</span>
                              </div>
                              {isActuarial && (
                                <Button size="sm" variant="ghost" className="h-6 text-[10px] text-red-600 hover:text-red-700 shrink-0" onClick={() => handleRemoveClause(plan, clause.code)}>
                                  Remove
                                </Button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {isActuarial && (
                        addingClauseForPlanId === plan.planId ? (
                          <div className="flex flex-col gap-2">
                            <div className="flex gap-2">
                              <input placeholder="Code" value={newClause.code} onChange={e => setNewClause(c => ({ ...c, code: e.target.value }))} className="border border-border/50 rounded px-2 py-1 text-[11px] bg-background w-24" />
                              <input placeholder="Label" value={newClause.label} onChange={e => setNewClause(c => ({ ...c, label: e.target.value }))} className="border border-border/50 rounded px-2 py-1 text-[11px] bg-background flex-1" />
                            </div>
                            <input placeholder="Reason" value={newClause.reason} onChange={e => setNewClause(c => ({ ...c, reason: e.target.value }))} className="border border-border/50 rounded px-2 py-1 text-[11px] bg-background w-full" />
                            <div className="flex gap-2">
                              <Button size="sm" className="h-7 text-xs" onClick={() => handleAddClause(plan)}>Add</Button>
                              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setAddingClauseForPlanId(null); setNewClause({ code: '', label: '', reason: '' }); }}>Cancel</Button>
                            </div>
                          </div>
                        ) : (
                          <Button size="sm" variant="outline" className="h-7 text-[10px] self-start" onClick={() => setAddingClauseForPlanId(plan.planId)}>
                            + Add clause exclusion
                          </Button>
                        )
                      )}
                      {isSales && (
                        hasTask ? (
                          <p className="text-[10px] text-muted-foreground italic">With actuary · {openTask?.status} · {openTask?.requestedAt ? relTime(openTask.requestedAt) : ''}</p>
                        ) : (
                          <Button size="sm" variant="outline" className="h-7 text-[10px] self-start" onClick={() => handleRequestCarveOut(plan)}>
                            Request clause carve-out
                          </Button>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Technical derivation views ────────────────────────────────── */}
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-3">Technical derivation</p>
            <div className="rounded-2xl border overflow-hidden">
              <div className="flex gap-0 border-b border-border/40 bg-muted/20 overflow-x-auto">
                {INNER_TABS.map(t => (
                  <button
                    key={t.key}
                    onClick={() => setInnerTab(t.key)}
                    className={cn(
                      'px-4 py-2.5 text-[11px] font-semibold whitespace-nowrap border-b-2 transition-colors',
                      innerTab === t.key
                        ? 'border-foreground text-foreground bg-background'
                        : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/30',
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {innerTab === 'build-up'     && renderBuildUp()}
              {innerTab === 'derivation'   && renderDerivation()}
              {innerTab === 'rate-grid'    && renderRateGrid()}
              {innerTab === 'riders'       && renderRiders()}
              {innerTab === 'model-factor' && renderModelFactor()}
              {innerTab === 'plans'        && renderPlans()}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
