'use client';

import {
  Lock, Copy, Check, AlertTriangle, ShieldCheck, ArrowUpRight,
  Users, IndianRupee, LayoutList, ChevronDown, ChevronRight, MapPin,
} from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

export interface QuotePlanTerm {
  planRef: string;
  productName: string;
  sumInsuredBasis: string;
  sumInsuredValue: string;
  noEvidenceLimit: string;
  rateCardRef: string;
  contentHash: string;
  productsCovered?: string[];
  riders?: string[];
  freeCoverLimitDetail?: string;
  premiumRate?: string;
  premiumRateBasis?: string;
  rateCardTable?: { band: string; rate: number }[];
  inclusions?: string[];
  exclusions?: string[];
}

export interface CohortBreakdown { label: string; count: number; }

export interface QuoteSnapshotTabData {
  quoteId: string;
  quoteVersionId: string;
  handoffId: string;
  decisionBundleHash: string;
  handoffAt: string;
  schemeFamily: 'GTL' | 'GCL' | 'GMC' | 'GPA';
  broker?: string;
  productName?: string;
  insurer?: string;
  tpa?: string;
  productCode?: string;
  policyPeriod?: { from: string; to: string };
  freeLookDays?: number;
  gracePeriodDays?: number;
  familyDefinition?: string;
  paymentMode?: string;
  genderMix?: { malePercent: number; femalePercent: number };
  ageBandMix?: { band: string; percent: number }[];
  locationMix?: { city: string; percent: number }[];
  planTerms: QuotePlanTerm[];
  mappingRuleRef: string;
  aggregateLives: number;
  aggregateByCohort: CohortBreakdown[];
  censusEffectiveDate: string;
  minGroupSizeRequired: number;
  reconcileStatus: 'PASSED' | 'FAILED' | 'PENDING';
  reconcileCheckedAt: string | null;
  quotedPremium?: number;
  quotedPerLifePremium?: number;
  quotedLives?: number;
  quoteCensusFile?: { fileName: string; rowCount: number; uploadedAt: string; uploadedBy: string };
}

const NEL_LABEL: Record<QuoteSnapshotTabData['schemeFamily'], string> = { GTL: 'FCL', GCL: 'NML', GMC: 'FCL', GPA: 'FCL' };

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
function fmtINR(n: number) {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000) return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function CopyBtn({ value }: { value: string }) {
  const [c, setC] = useState(false);
  return (
    <button onClick={() => { navigator.clipboard.writeText(value).then(() => { setC(true); setTimeout(() => setC(false), 1800); }); }}
      className="inline-flex items-center justify-center rounded p-0.5 hover:bg-muted">
      {c ? <Check className="size-3 text-green-600" /> : <Copy className="size-3 text-muted-foreground/50" />}
    </button>
  );
}

function SH({ title }: { title: string }) {
  return <div className="bg-muted/50 border-b border-border/40 px-4 py-2"><span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">{title}</span></div>;
}

function MR({ label, value }: { label: string; value?: React.ReactNode }) {
  if (!value) return null;
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 border-b border-border/10 last:border-0">
      <span className="text-[11px] text-muted-foreground shrink-0">{label}</span>
      <span className="text-[11px] text-foreground text-right font-medium">{value}</span>
    </div>
  );
}

function PlanCard({ pt, nelLabel, index }: { pt: QuotePlanTerm; nelLabel: string; index: number }) {
  const [open, setOpen] = useState(index === 0);
  const hasDetail = !!(pt.productsCovered || pt.riders || pt.rateCardTable || pt.inclusions || pt.exclusions);
  return (
    <div className="rounded-xl border border-border/40 overflow-hidden bg-background">
      <button onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors text-left">
        <div className="flex-1 min-w-0 grid grid-cols-5 gap-4 items-center">
          <div className="col-span-2 min-w-0">
            <p className="text-xs font-semibold text-foreground truncate">{pt.productName}</p>
            <p className="text-[10px] font-mono text-muted-foreground mt-0.5">{pt.planRef}</p>
          </div>
          <div><p className="text-[10px] text-muted-foreground">SI Basis</p><p className="text-xs font-medium text-foreground">{pt.sumInsuredBasis}</p></div>
          <div><p className="text-[10px] text-muted-foreground">SI Value</p><p className="text-xs font-semibold text-foreground">{pt.sumInsuredValue}</p></div>
          <div><p className="text-[10px] text-muted-foreground">{nelLabel}</p><p className="text-xs font-semibold text-foreground">{pt.noEvidenceLimit}</p></div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ShieldCheck className="size-3.5 text-emerald-500" />
          {hasDetail && (open ? <ChevronDown className="size-3.5 text-muted-foreground" /> : <ChevronRight className="size-3.5 text-muted-foreground" />)}
        </div>
      </button>

      {open && hasDetail && (
        <div className="border-t border-border/30">
          <div className="grid grid-cols-2 divide-x divide-border/30">
            <div>
              {(pt.premiumRate || pt.rateCardTable) && <>
                <SH title="Premium" />
                <div className="px-4 py-3 flex flex-col gap-2">
                  {pt.premiumRate && (
                    <div className="flex items-baseline gap-2">
                      <span className="text-base font-bold text-foreground">{pt.premiumRate}</span>
                      {pt.premiumRateBasis && <span className="text-[10px] text-muted-foreground">{pt.premiumRateBasis}</span>}
                    </div>
                  )}
                  {pt.rateCardTable && (
                    <div className="rounded-lg border border-border/30 overflow-hidden">
                      <div className="grid grid-cols-2 bg-muted/40 border-b border-border/30 px-3 py-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Age Band</span>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground text-right">₹ / life / yr</span>
                      </div>
                      {pt.rateCardTable.map(({ band, rate }) => (
                        <div key={band} className="grid grid-cols-2 px-3 py-1.5 border-b border-border/10 last:border-0 hover:bg-muted/20">
                          <span className="text-xs text-muted-foreground">{band}</span>
                          <span className="text-xs font-mono font-semibold text-foreground text-right">{rate.toLocaleString('en-IN')}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>}
              {(pt.productsCovered || pt.riders || pt.freeCoverLimitDetail) && <>
                <SH title="Coverage" />
                <div className="px-4 py-3 flex flex-col gap-2">
                  {pt.productsCovered && <div>
                    <p className="text-[10px] font-medium text-muted-foreground mb-1">Products Covered</p>
                    <div className="flex flex-wrap gap-1">
                      {pt.productsCovered.map(p => <span key={p} className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">{p}</span>)}
                    </div>
                  </div>}
                  {pt.riders && <div>
                    <p className="text-[10px] font-medium text-muted-foreground mb-1">Riders</p>
                    <div className="flex flex-wrap gap-1">
                      {pt.riders.map(r => <span key={r} className="text-[10px] px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200">{r}</span>)}
                    </div>
                  </div>}
                  {pt.freeCoverLimitDetail && <div className="text-[11px] text-muted-foreground bg-muted/30 px-3 py-2 rounded-lg border border-border/30">{pt.freeCoverLimitDetail}</div>}
                </div>
              </>}
            </div>
            <div>
              {pt.inclusions && <>
                <SH title={`Inclusions (${pt.inclusions.length})`} />
                <ul className="px-4 py-3 flex flex-col gap-1">
                  {pt.inclusions.map((item, i) => <li key={i} className="flex items-start gap-2 text-[11px] text-foreground"><span className="mt-1 size-1.5 rounded-full bg-emerald-500 shrink-0" />{item}</li>)}
                </ul>
              </>}
              {pt.exclusions && <>
                <SH title={`Exclusions (${pt.exclusions.length})`} />
                <ul className="px-4 py-3 flex flex-col gap-1">
                  {pt.exclusions.map((item, i) => <li key={i} className="flex items-start gap-2 text-[11px] text-foreground"><span className="mt-1 size-1.5 rounded-full bg-red-400 shrink-0" />{item}</li>)}
                </ul>
              </>}
              <div className="px-4 py-2 border-t border-border/20">
                <span className="text-[10px] text-muted-foreground">Rate Card: </span>
                <span className="text-[10px] font-mono text-foreground">{pt.rateCardRef}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function QuoteSnapshotTab({ snapshotData, proposalId, clientName, onSwitchToRequirements }: {
  snapshotData?: QuoteSnapshotTabData;
  proposalId?: string;
  clientName?: string;
  onSwitchToRequirements?: () => void;
}) {
  if (!snapshotData) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-10 flex flex-col items-center gap-2 text-center">
        <AlertTriangle className="size-5 text-destructive" />
        <p className="text-sm font-semibold text-destructive">Quote snapshot missing</p>
        <p className="text-[11px] font-mono text-muted-foreground">{proposalId ?? '—'}</p>
      </div>
    );
  }

  const nelLabel = NEL_LABEL[snapshotData.schemeFamily];

  return (
    <div className="flex flex-col gap-4">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {clientName && <span className="text-sm font-semibold text-foreground">{clientName}</span>}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-medium">
            <Lock className="size-2.5" /> Captured · {fmtDate(snapshotData.handoffAt)}
          </span>
        </div>
        <a href={`/policy/quotes/${snapshotData.quoteId}`}
          className="inline-flex items-center gap-1.5 px-2.5 h-7 text-xs font-medium rounded-md border border-border bg-background shadow-xs hover:bg-accent transition-colors">
          Open Quote <ArrowUpRight className="size-3.5" />
        </a>
      </div>

      {/* KPI bar */}
      <div className="rounded-2xl border border-border/40 bg-background overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="grid divide-x divide-border/30" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
          {[
            { label: 'Total Premium',   value: snapshotData.quotedPremium != null ? fmtINR(snapshotData.quotedPremium) : '—', sub: snapshotData.quotedPerLifePremium != null ? `${fmtINR(snapshotData.quotedPerLifePremium)} / life` : undefined },
            { label: 'Aggregate Lives', value: snapshotData.aggregateLives.toLocaleString('en-IN'), sub: `as of ${fmtDate(snapshotData.censusEffectiveDate)}` },
            { label: 'Plans',           value: String(snapshotData.planTerms.length), sub: snapshotData.planTerms.map(p => p.productName).join(' · ') },
            { label: 'Min Group Size',  value: String(snapshotData.minGroupSizeRequired), sub: 'minimum lives required' },
          ].map(({ label, value, sub }) => (
            <div key={label} className="px-5 py-4 flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wide font-medium text-muted-foreground">{label}</span>
              <span className="text-2xl font-bold tabular-nums text-foreground leading-none">{value}</span>
              {sub && <span className="text-[10px] text-muted-foreground truncate mt-0.5">{sub}</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Policy details + Reference + Profile */}
      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
          <SH title="Policy Details" />
          <div className="px-4 py-3">
            <MR label="Product"       value={snapshotData.productName} />
            <MR label="Product Code"  value={snapshotData.productCode && <span className="font-mono text-[11px]">{snapshotData.productCode}</span>} />
            <MR label="Insurer"       value={snapshotData.insurer} />
            <MR label="TPA"           value={snapshotData.tpa} />
            <MR label="Broker"        value={snapshotData.broker} />
            <MR label="Policy Period" value={snapshotData.policyPeriod && `${fmtDate(snapshotData.policyPeriod.from)} → ${fmtDate(snapshotData.policyPeriod.to)}`} />
            <MR label="Free-Look"     value={snapshotData.freeLookDays != null && `${snapshotData.freeLookDays} days`} />
            <MR label="Grace Period"  value={snapshotData.gracePeriodDays != null && `${snapshotData.gracePeriodDays} days`} />
            <MR label="Family Def."   value={snapshotData.familyDefinition} />
            <MR label="Payment Mode"  value={snapshotData.paymentMode} />
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
            <SH title="Reference IDs" />
            <div className="divide-y divide-border/20">
              {[
                { label: 'Quote ID',   value: snapshotData.quoteId },
                { label: 'Version',    value: snapshotData.quoteVersionId },
                { label: 'Handoff ID', value: snapshotData.handoffId },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between px-4 py-2.5 gap-2">
                  <span className="text-[10px] text-muted-foreground">{label}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-mono font-medium text-foreground">{value}</span>
                    <CopyBtn value={value} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {(snapshotData.genderMix || snapshotData.ageBandMix) && (
            <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
              <SH title="Group Profile" />
              <div className="px-4 py-3 flex flex-col gap-3">
                {snapshotData.genderMix && (
                  <div>
                    <p className="text-[10px] text-muted-foreground mb-1.5">Gender Mix</p>
                    <div className="flex h-2 rounded-full overflow-hidden gap-0.5">
                      <div className="bg-blue-400 rounded-full" style={{ width: `${snapshotData.genderMix.malePercent}%` }} />
                      <div className="bg-pink-400 rounded-full" style={{ width: `${snapshotData.genderMix.femalePercent}%` }} />
                    </div>
                    <div className="flex items-center gap-4 mt-1">
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1"><span className="size-2 rounded-full bg-blue-400 inline-block" />M {snapshotData.genderMix.malePercent}%</span>
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1"><span className="size-2 rounded-full bg-pink-400 inline-block" />F {snapshotData.genderMix.femalePercent}%</span>
                    </div>
                  </div>
                )}
                {snapshotData.ageBandMix && (
                  <div>
                    <p className="text-[10px] text-muted-foreground mb-1.5">Age Band Mix</p>
                    <div className="flex flex-col gap-1">
                      {snapshotData.ageBandMix.map(({ band, percent }) => (
                        <div key={band} className="flex items-center gap-2">
                          <span className="text-[10px] text-muted-foreground w-10 shrink-0">{band}</span>
                          <div className="flex-1 h-1.5 bg-muted/40 rounded-full overflow-hidden">
                            <div className="h-full bg-foreground/20 rounded-full" style={{ width: `${percent}%` }} />
                          </div>
                          <span className="text-[10px] font-medium text-foreground w-8 text-right">{percent}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Location mix */}
      {snapshotData.locationMix && (
        <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
          <SH title="Location Mix" />
          <div className="px-4 py-3 flex flex-wrap gap-2">
            {snapshotData.locationMix.map(({ city, percent }) => (
              <div key={city} className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/40 bg-muted/10">
                <MapPin className="size-3 text-muted-foreground shrink-0" />
                <span className="text-[11px] text-muted-foreground">{city}</span>
                <span className="text-xs font-bold tabular-nums text-foreground">{percent}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cohort + Mapping */}
      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
          <SH title={`Lives by Cohort · ${snapshotData.aggregateLives.toLocaleString('en-IN')} total`} />
          <div className="px-4 py-3 flex flex-col gap-1.5">
            {snapshotData.aggregateByCohort.map(({ label, count }) => (
              <div key={label} className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground truncate">{label}</span>
                <span className="text-xs font-bold tabular-nums text-foreground shrink-0">{count.toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
          <SH title="Mapping Rule" />
          <div className="px-4 py-3">
            <span className="font-mono text-xs font-semibold text-foreground bg-muted/50 border border-border/40 px-2.5 py-1 rounded-md inline-block">
              {snapshotData.mappingRuleRef}
            </span>
          </div>
        </div>
      </div>

      {/* Plan Terms (expandable) */}
      <div className="flex flex-col gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">
          Plan Terms · {snapshotData.planTerms.length} plan{snapshotData.planTerms.length !== 1 ? 's' : ''} · {nelLabel}
        </span>
        {snapshotData.planTerms.map((pt, i) => (
          <PlanCard key={pt.planRef} pt={pt} nelLabel={nelLabel} index={i} />
        ))}
      </div>

    </div>
  );
}
