'use client';

import { useState } from 'react';
import {
  CheckCircle2, Clock, XCircle, ShieldCheck, ShieldAlert, ShieldX,
  Building2, FileText, Users, CreditCard, Lock, AlertTriangle,
  BookOpen, Hash, Calendar, Zap, CircleCheck, Download, ChevronDown, ChevronUp, Search, ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import type { ConfigTabData } from './config-tab';
import type { FundsTabData } from './funds-tab';
import type { DocumentsTabData } from './documents-tab';
import type { PartiesTabData } from './parties-tab';
import type { CensusTabData, CensusMember } from './census-tab';

// ─── Types (minimal — pulled from parent) ────────────────────────────────────

interface RequirementRow {
  id: string; typeKey: string; label: string;
  status: 'BLOCKED' | 'OPEN' | 'IN_PROGRESS' | 'EVIDENCE_SUBMITTED' | 'APPROVED' | 'WAIVED' | 'CLOSED' | 'CANCELLED';
  isMintGating?: boolean;
}

interface QuoteSnapshotData {
  quoteId: string;
  quoteVersionId: string;
  schemeFamily: 'GTL' | 'GCL' | 'GMC' | 'GPA';
  aggregateLives: number;
  quotedPremium?: number;
  planTerms: {
    planRef: string;
    productName: string;
    sumInsuredBasis: string;
    sumInsuredValue: string;
    noEvidenceLimit: string;
    premiumRate?: string;
    inclusions?: string[];
    exclusions?: string[];
  }[];
  policyPeriod?: { from: string; to: string };
}

interface DomainCensus {
  priced: number; total: number;
  routeBar?: { stp: number; nstp: number; refer: number; repair: number; rejected: number };
}

export interface MasterPolicyTabProps {
  proposalId: string;
  employerName: string;
  status: string;
  schemeType?: string;
  lob?: string;
  mintReadiness: { closed: number; total: number };
  requirements: RequirementRow[];
  configTab?: ConfigTabData;
  fundsTab?: FundsTabData;
  documentsTab?: DocumentsTabData;
  partiesTab?: PartiesTabData;
  quoteSnapshotTab?: QuoteSnapshotData;
  census?: DomainCensus;
  completionSummary?: { policyRef: string; completedAt: string };
  censusTab?: CensusTabData;
  onGoToCensus?: () => void;
  onGoToMembers?: () => void;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(2)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {action}
      </div>
      {children}
    </div>
  );
}

function FieldGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-3 gap-3">{children}</div>;
}

function Field({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn('rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5', wide && 'col-span-2')}>
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <div className="text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}

// ─── UW review section ─────────────────────────────────────────────────────

type UwFilter = 'all' | 'pending' | 'uw-done' | 'above-fcl' | 'medical' | 'add-info' | 'ex-review';

function UWReviewSection({ censusTab, censusReady, status, onGoToCensus, onGoToMembers }: {
  censusTab?: CensusTabData;
  censusReady: boolean;
  status: string;
  onGoToCensus?: () => void;
  onGoToMembers?: () => void;
}) {
  const [search, setSearch]             = useState('');
  const [activeFilter, setActiveFilter] = useState<UwFilter>('all');

  const nstp = (censusReady ? (censusTab?.members ?? []) : []).filter(m => m.classification === 'NSTP');

  const uwDoneCount     = nstp.filter(m => m.uwDisposition != null).length;
  const pendingCount    = nstp.filter(m => m.route === 'IN_ASSESSMENT').length;
  const medPendingCount = nstp.filter(m => m.blockingDependency === 'MEDICAL_EVIDENCE').length;
  const aboveFclCount   = nstp.filter(m => m.excessStatus === 'REVIEW_EXCESS' || m.excessStatus === 'EXCESS_BOUND').length;
  const addInfoCount    = nstp.filter(m => m.blockingDependency === 'ADDITIONAL_INFO').length;
  const exReviewCount   = nstp.filter(m => m.authorityBand === 'MANAGER' || m.authorityBand === 'REINSURANCE_REFERRAL').length;

  const filterTabs: { key: UwFilter; label: string; count: number }[] = [
    { key: 'all',       label: 'All',          count: nstp.length   },
    { key: 'pending',   label: 'Pending',      count: pendingCount  },
    { key: 'uw-done',   label: 'UW completed', count: uwDoneCount   },
    { key: 'above-fcl', label: 'Above FCL',    count: aboveFclCount },
    { key: 'medical',   label: 'Medical',      count: medPendingCount },
    { key: 'add-info',  label: 'Add-info',     count: addInfoCount  },
    { key: 'ex-review', label: 'Ex-review',    count: exReviewCount },
  ].filter(t => t.key === 'all' || t.count > 0);

  let filtered = nstp;
  if (search.trim()) {
    const q = search.toLowerCase();
    filtered = filtered.filter(m => m.name.toLowerCase().includes(q) || m.memberRef.toLowerCase().includes(q));
  }
  const filterFns: Record<UwFilter, (m: CensusMember) => boolean> = {
    'all':       () => true,
    'pending':   m => m.route === 'IN_ASSESSMENT',
    'uw-done':   m => m.uwDisposition != null,
    'above-fcl': m => m.excessStatus === 'REVIEW_EXCESS' || m.excessStatus === 'EXCESS_BOUND',
    'medical':   m => m.blockingDependency === 'MEDICAL_EVIDENCE',
    'add-info':  m => m.blockingDependency === 'ADDITIONAL_INFO',
    'ex-review': m => m.authorityBand === 'MANAGER' || m.authorityBand === 'REINSURANCE_REFERRAL',
  };
  filtered = filtered.filter(filterFns[activeFilter]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-foreground">UW Review</p>
        {(() => {
          const isIssued = status === 'ISSUED' || status === 'COMPLETED';
          if (isIssued) return (
            <button type="button" onClick={onGoToMembers}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
              View members <ChevronRight className="size-3.5" />
            </button>
          );
          if (censusReady) return (
            <button type="button" onClick={onGoToCensus}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
              View census <ChevronRight className="size-3.5" />
            </button>
          );
          return (
            <button type="button" onClick={onGoToCensus}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
              Upload census <ChevronRight className="size-3.5" />
            </button>
          );
        })()}
      </div>

      {/* Metric strip */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: 'Referred Lives',  value: censusReady ? nstp.length.toString() : '—',                              cls: 'text-foreground' },
          { label: 'Completed by UW', value: censusReady ? `${uwDoneCount} / ${nstp.length}` : '—',                  cls: censusReady && uwDoneCount > 0 ? 'text-green-700' : 'text-foreground' },
          { label: 'Pending with UW', value: censusReady ? pendingCount.toString() : '—',                             cls: censusReady && pendingCount > 0 ? 'text-amber-700' : 'text-muted-foreground' },
          { label: 'Medicals Pending', value: censusReady ? medPendingCount.toString() : '—',                         cls: censusReady && medPendingCount > 0 ? 'text-orange-700' : 'text-muted-foreground' },
        ].map(({ label, value, cls }) => (
          <div key={label} className="rounded-lg border border-border/40 bg-background px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground leading-tight mb-0.5">{label}</p>
            <p className={cn('text-lg font-bold tabular-nums leading-tight', cls)}>{value}</p>
          </div>
        ))}
      </div>

      {/* Filter tabs + search + member list — only when census is priced */}
      {censusReady && nstp.length > 0 && <div className="rounded-2xl bg-muted/50 p-1.5 flex flex-col gap-2">
        {/* Tab strip */}
        <div className="flex items-center gap-0.5 flex-wrap">
          {filterTabs.map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveFilter(tab.key)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-all',
                activeFilter === tab.key
                  ? 'bg-background shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label} <span className="tabular-nums">{tab.count}</span>
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search employee name or ID…"
            className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>

        {/* Header */}
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
          Employee-level UW Status
        </p>

        {/* Rows */}
        <div className="flex flex-col gap-2">
          {filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">No members match</p>
          ) : filtered.map(m => {
            const tags: { label: string; cls: string }[] = [];
            if (m.excessStatus === 'REVIEW_EXCESS' || m.excessStatus === 'EXCESS_BOUND')
              tags.push({ label: 'Above FCL',    cls: 'bg-amber-50 text-amber-700 border-amber-200' });
            if (m.blockingDependency === 'MEDICAL_EVIDENCE')
              tags.push({ label: 'Medical',      cls: 'bg-blue-50 text-blue-700 border-blue-200' });
            if (m.blockingDependency === 'ADDITIONAL_INFO')
              tags.push({ label: 'Add-info',     cls: 'bg-violet-50 text-violet-700 border-violet-200' });
            if (m.authorityBand === 'MANAGER' || m.authorityBand === 'REINSURANCE_REFERRAL')
              tags.push({ label: 'Ex-review lane', cls: 'bg-muted text-muted-foreground border-border/60' });

            const statusCls = m.uwDisposition != null
              ? 'bg-green-50 text-green-700 border-green-200'
              : m.blockingDependency === 'MEDICAL_EVIDENCE'
              ? 'bg-orange-50 text-orange-700 border-orange-200'
              : m.route === 'REJECTED'
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-muted text-muted-foreground border-border/40';
            const statusLabel = m.uwDisposition != null
              ? `✓ UW ${m.uwDisposition === 'APPROVED' ? 'Complete' : m.uwDisposition.replace(/_/g, ' ')}`
              : m.blockingDependency === 'MEDICAL_EVIDENCE' ? 'Medicals Pending'
              : m.route === 'REJECTED' ? 'Rejected'
              : 'With UW';

            return (
              <div key={m.memberRef} className="rounded-xl border border-border/40 bg-background px-4 py-3 flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-foreground">{m.name}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{m.memberRef}</span>
                    <span className="text-[10px] text-muted-foreground">{m.gender} · {m.age}y · {m.planLabel}</span>
                  </div>
                  {tags.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                      {tags.map(t => (
                        <span key={t.label} className={cn(
                          'inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium uppercase tracking-wide',
                          t.cls,
                        )}>{t.label}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-4 shrink-0 mt-0.5">
                  {m.coverUnderReview != null && (
                    <div className="text-right">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Sum Insured</p>
                      <p className="text-xs font-semibold text-foreground tabular-nums">{fmtINR(m.coverUnderReview)}</p>
                    </div>
                  )}
                  <span className={cn(
                    'inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap',
                    statusCls,
                  )}>{statusLabel}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>}
    </div>
  );
}

// ─── Requirements card (collapsible) ──────────────────────────────────────────────

function RequirementsCard({
  documentsTab, quoteSnapshotTab, configTab, census, fundsTab,
}: Pick<MasterPolicyTabProps, 'documentsTab' | 'quoteSnapshotTab' | 'configTab' | 'census' | 'fundsTab'>) {
  const [open, setOpen] = useState(false);

  // 1. Documents — all collected or approved
  const requiredPack  = documentsTab?.requiredPack ?? [];
  const documents     = documentsTab?.documents ?? [];
  const docsCollected = requiredPack.filter(item =>
    documents.some(d => d.typeKey === item.typeKey && (d.status === 'COLLECTED' || d.status === 'APPROVED'))
  ).length;
  const docsTotal     = requiredPack.length;
  const docsOk        = docsTotal > 0 && docsCollected === docsTotal;

  // 2. Group size — current total >= min required
  const minGroupSize  = quoteSnapshotTab?.minGroupSizeRequired;
  const currentSize   = census?.total ?? 0;
  const groupSizeOk   = minGroupSize != null ? currentSize >= minGroupSize : true;

  // 3. Effective date — last payment was received on or before effective date
  const effectiveDate = configTab?.proposalConfig.fields?.effectiveDate;
  const lastPayment   = (fundsTab?.reconciliation ?? [])
    .filter(e => e.isRealized)
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0];
  const effDateOk     = effectiveDate
    ? !lastPayment || new Date(lastPayment.receivedAt) <= new Date(effectiveDate)
    : true;

  function fmtShort(iso: string): string {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });
  }

  const items = [
    {
      key:   'docs',
      ok:    docsOk,
      label: 'Documents',
      value: docsTotal > 0 ? `${docsCollected}/${docsTotal}` : 'None',
      badge: docsTotal > 0 ? `Docs ${docsCollected}/${docsTotal}` : 'Docs',
    },
    {
      key:   'group',
      ok:    groupSizeOk,
      label: 'Group Size',
      value: minGroupSize != null ? `${currentSize} / ${minGroupSize}` : '—',
      badge: minGroupSize != null ? `${currentSize}/${minGroupSize}` : 'Size',
    },
    {
      key:   'effdate',
      ok:    effDateOk,
      label: 'Eff. Date',
      value: effectiveDate ? fmtDate(effectiveDate) : '—',
      badge: effectiveDate ? fmtShort(effectiveDate) : '—',
    },
  ];

  return (
    <div className="rounded-2xl bg-muted/50 p-1.5 flex flex-col gap-2">
      {/* Header row — same outer gray box style as overview requirements section */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => e.key === 'Enter' && setOpen(o => !o)}
        className="flex items-center justify-between px-2.5 py-1.5 cursor-pointer"
      >
        <span className="text-sm font-semibold text-foreground">Requirements</span>
        <div className="flex items-center gap-2">
          {items.map(item => (
            <span key={item.key} className={cn(
              'inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border',
              item.ok
                ? 'bg-green-50 text-green-700 border-green-200'
                : 'bg-amber-50 text-amber-700 border-amber-200',
            )}>
              {item.ok
                ? <CheckCircle2 className="size-2.5" />
                : <AlertTriangle className="size-2.5" />
              }
              {item.badge}
            </span>
          ))}
          {open
            ? <ChevronUp className="size-3.5 text-muted-foreground" />
            : <ChevronDown className="size-3.5 text-muted-foreground" />
          }
        </div>
      </div>

      {/* Cards strip — white inset container matching overview tab offset style */}
      {open && (
        <div className="rounded-xl bg-background overflow-hidden">
          <div className="p-3 grid grid-cols-3 gap-2">
            {items.map(item => {
              const circleCls = item.ok ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600';
              const borderCls = 'border-border/40';
              const badgeCls  = item.ok
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-700 border-amber-200';
              return (
                <div key={item.key} className={cn(
                  'flex flex-col gap-2 rounded-lg border p-3 bg-background hover:bg-muted/40 transition-colors',
                  borderCls,
                )}>
                  <div className={cn('size-7 rounded-full flex items-center justify-center', circleCls)}>
                    {item.ok
                      ? <CheckCircle2 className="size-3.5" />
                      : <AlertTriangle className="size-3.5" />
                    }
                  </div>
                  <p className="text-[11px] font-medium leading-tight text-foreground">{item.label}</p>
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className={cn(
                      'inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium',
                      badgeCls,
                    )}>
                      {item.value}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Policy premium panel (right column) ──────────────────────────────────────

function PolicyPremiumPanel({
  fundsTab, quoteSnapshotTab,
}: {
  fundsTab: NonNullable<MasterPolicyTabProps['fundsTab']>;
  quoteSnapshotTab?: MasterPolicyTabProps['quoteSnapshotTab'];
}) {
  const basePremium  = fundsTab.billedAmount;
  const gst          = Math.round(basePremium * 0.18);
  const totalGWP     = basePremium + gst;
  const totalLives   = fundsTab.laneBreakdown?.reduce((s, l) => s + l.lives, 0) ?? 0;

  const totalReceived = (fundsTab.reconciliation ?? [])
    .filter(e => e.isRealized)
    .reduce((s, e) => s + e.amount, 0);

  const floatBalance  = fundsTab.floatBalance ?? 0;
  const shortfall     = Math.max(0, basePremium - totalReceived);
  const toBeCollected = Math.max(0, shortfall - floatBalance);

  const stpLane  = fundsTab.laneBreakdown?.find(l => l.lane === 'STP');
  const nstpLane = fundsTab.laneBreakdown?.find(l => l.lane === 'NSTP');
  const nstpBelowFclLives   = nstpLane ? Math.round(nstpLane.lives   * 0.65) : 0;
  const nstpAboveFclLives   = nstpLane ? nstpLane.lives   - nstpBelowFclLives   : 0;
  const nstpBelowFclPremium = nstpLane ? Math.round(nstpLane.premium * 0.65) : 0;
  const nstpAboveFclPremium = nstpLane ? nstpLane.premium - nstpBelowFclPremium : 0;

  return (
    <div className="flex flex-col gap-3">
      {/* ── Card 1: Premium Bifurcation ── */}
      <div className="rounded-xl border border-border/40 px-4 py-3 flex flex-col gap-3 bg-card">
        <h3 className="text-sm font-semibold text-foreground">Premium Bifurcation</h3>

        <div className="flex flex-col gap-1 mb-1">
          <span className="text-3xl font-bold tabular-nums text-foreground leading-none">
            {fmtINR(totalGWP)}
          </span>
          <p className="text-[10px] text-muted-foreground leading-snug mt-0.5">
            {totalLives > 0 ? `${totalLives.toLocaleString('en-IN')} lives` : '—'}
            {' · GST @ 18% incl.'}
          </p>
        </div>

        {fundsTab.laneBreakdown && fundsTab.laneBreakdown.length > 0 && (
          <div className="border-t border-border/30 pt-2.5 flex flex-col gap-1.5">
            {stpLane && (
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] text-muted-foreground flex items-start gap-1.5">
                  <CheckCircle2 className="size-3 text-green-600 shrink-0 mt-0.5" />
                  <span>STP<br />{stpLane.lives.toLocaleString('en-IN')} lives</span>
                </span>
                <span className="text-[11px] tabular-nums font-medium text-foreground">{fmtINR(stpLane.premium)}</span>
              </div>
            )}
            {nstpLane && nstpBelowFclLives > 0 && (
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] text-muted-foreground flex items-start gap-1.5">
                  <Clock className="size-3 text-amber-500 shrink-0 mt-0.5" />
                  <span>NSTP · Up to FCL<br />{nstpBelowFclLives.toLocaleString('en-IN')} lives</span>
                </span>
                <span className="text-[11px] tabular-nums font-medium text-foreground">{fmtINR(nstpBelowFclPremium)}</span>
              </div>
            )}
            {nstpLane && nstpAboveFclLives > 0 && (
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] text-muted-foreground flex items-start gap-1.5">
                  <AlertTriangle className="size-3 text-orange-500 shrink-0 mt-0.5" />
                  <span>NSTP · Above FCL<br />{nstpAboveFclLives.toLocaleString('en-IN')} lives</span>
                </span>
                <span className="text-[11px] tabular-nums font-medium text-foreground">{fmtINR(nstpAboveFclPremium)}</span>
              </div>
            )}
          </div>
        )}

        <div className="border-t border-dashed border-border/40 mt-1 pt-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-foreground">Base premium</span>
            <span className="text-[11px] tabular-nums font-semibold text-foreground">{fmtINR(basePremium)}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">GST @ 18%</span>
            <span className="text-[11px] tabular-nums text-muted-foreground">{fmtINR(gst)}</span>
          </div>
        </div>

        <div className="border-t border-border/30 mt-1 pt-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground">Final GWP</span>
          <span className="text-sm font-bold tabular-nums text-foreground">{fmtINR(totalGWP)}</span>
        </div>

        <div className="border-t border-border/30 mt-1 pt-3 flex flex-col gap-2">
          <Button variant="outline" className="w-full h-9 text-xs gap-1.5 text-muted-foreground">
            <Download className="size-3.5" /> GWP Breakdown (.xlsx)
          </Button>
          <Button className="w-full h-9 text-xs gap-1.5">
            <FileText className="size-3.5" /> Raise Premium Invoice
          </Button>
        </div>
      </div>

      {/* ── Card 2: Collection ── */}
      <div className="rounded-xl border border-border/40 px-4 py-3 flex flex-col gap-3 bg-card">
        <h3 className="text-sm font-semibold text-foreground">Collection</h3>

        {/* Hero: To be collected */}
        <div className="flex flex-col gap-0.5">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">To be collected</p>
          <span className={cn(
            'text-3xl font-bold tabular-nums leading-none',
            toBeCollected > 0 ? 'text-amber-700' : 'text-green-700',
          )}>
            {toBeCollected > 0 ? fmtINR(toBeCollected) : '✓ Nil'}
          </span>
        </div>

        <div className="border-t border-border/30 pt-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">Consumed in policy</span>
            <span className="text-[11px] tabular-nums font-semibold text-foreground">{fmtINR(totalReceived)}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">Shortfall</span>
            <span className={cn(
              'text-[11px] tabular-nums font-semibold',
              shortfall > 0 ? 'text-red-600' : 'text-muted-foreground',
            )}>
              {shortfall > 0 ? fmtINR(shortfall) : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">Float balance available</span>
            <span className="text-[11px] tabular-nums font-semibold text-blue-600">
              {floatBalance > 0 ? fmtINR(floatBalance) : '—'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Master policy status card ───────────────────────────────────────────────

const INSURER_MAP: Record<string, string> = {
  GMC: 'Star Health · Group GMC',
  GTL: 'India First Life · Group GTL',
  GCL: 'PNB MetLife · Group GCL',
  GPA: 'ICICI Lombard · Group GPA',
};

function MasterPolicyStatusCard({
  status, configTab, quoteSnapshotTab, census, requirements, completionSummary, fundsTab,
}: Pick<MasterPolicyTabProps, 'status' | 'configTab' | 'quoteSnapshotTab' | 'census' | 'requirements' | 'completionSummary' | 'fundsTab'>) {
  const f             = configTab?.proposalConfig.fields;
  const effectiveDate = fmtDate(f?.effectiveDate);
  const insurer       = INSURER_MAP[quoteSnapshotTab?.schemeFamily ?? ''] ?? `Group ${quoteSnapshotTab?.schemeFamily ?? '—'}`;
  const pricedLives   = census?.priced ?? 0;
  const totalLives    = census?.total  ?? 0;
  const policyRef     = completionSummary?.policyRef ?? null;
  const bookingType   = (fundsTab?.requirementStatus === 'CLOSED' ? 'Full-Payment Booking' : 'Part-Payment Booking').toUpperCase();

  const isIssued = status === 'ISSUED' || status === 'COMPLETED';
  const isReady  = status === 'READY_TO_ISSUE';

  const statusLabel = isIssued ? 'ACTIVE' : isReady ? 'READY' : 'PENDING';
  const statusBadgeCls = isIssued
    ? 'bg-green-50 text-green-700 border border-green-200'
    : isReady
    ? 'bg-blue-50 text-blue-700 border border-blue-200'
    : 'bg-amber-50 text-amber-700 border border-amber-300';
  const cardCls = isIssued
    ? 'border-green-200 bg-green-50/30'
    : isReady
    ? 'border-blue-200 bg-blue-50/30'
    : 'border-amber-200 bg-amber-50/30';
  const iconCls  = isIssued ? 'text-green-600' : isReady ? 'text-blue-600' : 'text-amber-600';
  const titleCls = isIssued ? 'text-green-800' : isReady ? 'text-blue-800' : 'text-amber-800';

  const openReqs = requirements.filter(
    r => r.isMintGating && r.status !== 'CLOSED' && r.status !== 'WAIVED' && r.status !== 'CANCELLED',
  );

  return (
    <div className={cn('rounded-2xl border px-5 py-4 flex flex-col gap-4', cardCls)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock className={cn('size-4 shrink-0', iconCls)} />
          <span className={cn('text-sm font-semibold', titleCls)}>Master policy status</span>
          <span className={cn(
            'inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold tracking-wide',
            statusBadgeCls,
          )}>
            {statusLabel}
          </span>
        </div>
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {bookingType}
        </span>
      </div>

      {/* Info grid */}
      <div className="grid grid-cols-4 gap-2">
        {([
          { label: 'Policy Number',  value: policyRef ?? <span className="text-muted-foreground font-normal text-xs">Pending issuance</span> },
          { label: 'Effective Date', value: effectiveDate },
          { label: 'Insurer',        value: insurer },
          { label: 'Lives on Cover', value: `${pricedLives} / ${totalLives}` },
        ] as { label: string; value: React.ReactNode }[]).map(({ label, value }) => (
          <div key={label} className="rounded-lg border border-border/30 bg-background/70 px-3 py-2.5 flex flex-col gap-0.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
            <p className="text-sm font-semibold text-foreground leading-snug">{value}</p>
          </div>
        ))}
      </div>

      {/* Blocked by */}
      {openReqs.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground shrink-0">Blocked by</span>
          {openReqs.map(r => (
            <span key={r.id} className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-amber-200 bg-background/70 text-xs font-medium text-amber-800">
              {r.label}
            </span>
          ))}
        </div>
      )}

      {/* Description */}
      {openReqs.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Master policy was minted with <span className="font-bold">{pricedLives} lives</span>.
          {' '}Use the sub-flow rail on the left to work through the remaining gates.
        </p>
      )}
    </div>
  );
}

// ─── Readiness gate ───────────────────────────────────────────────────────────

function ReadinessGate({ reqs, mintReadiness }: { reqs: RequirementRow[]; mintReadiness: { closed: number; total: number } }) {
  const allClosed = mintReadiness.closed === mintReadiness.total && mintReadiness.total > 0;
  const gatingReqs = reqs.filter(r => r.isMintGating);

  const STATUS_CFG: Record<string, { label: string; cls: string; dot: string }> = {
    CLOSED:   { label: 'Closed',     cls: 'text-green-700',  dot: 'bg-green-500'  },
    WAIVED:   { label: 'Waived',     cls: 'text-violet-700', dot: 'bg-violet-400' },
    IN_PROGRESS: { label: 'In Progress', cls: 'text-amber-700', dot: 'bg-amber-400' },
    OPEN:     { label: 'Open',       cls: 'text-muted-foreground', dot: 'bg-muted-foreground/40' },
    BLOCKED:  { label: 'Blocked',    cls: 'text-red-700',    dot: 'bg-red-500'    },
    CANCELLED:{ label: 'Cancelled',  cls: 'text-muted-foreground/50', dot: 'bg-muted/50' },
    EVIDENCE_SUBMITTED: { label: 'Submitted', cls: 'text-blue-700', dot: 'bg-blue-400' },
    APPROVED: { label: 'Approved',   cls: 'text-green-700',  dot: 'bg-green-500'  },
  };

  return (
    <div className={cn(
      'rounded-xl border overflow-hidden',
      allClosed ? 'border-green-200' : 'border-amber-200',
    )}>
      <div className={cn(
        'px-4 py-3 border-b flex items-center justify-between',
        allClosed ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200',
      )}>
        <div className="flex items-center gap-2">
          {allClosed
            ? <CircleCheck className="size-4 text-green-600 shrink-0" />
            : <Clock className="size-4 text-amber-600 shrink-0" />
          }
          <p className={cn('text-sm font-semibold', allClosed ? 'text-green-800' : 'text-amber-800')}>
            {allClosed ? 'All mint-gate requirements closed — ready to issue' : 'Mint gate requirements pending'}
          </p>
        </div>
        <span className={cn('font-mono text-xs font-semibold tabular-nums', allClosed ? 'text-green-700' : 'text-amber-700')}>
          {mintReadiness.closed}/{mintReadiness.total}
        </span>
      </div>
      <div className="divide-y divide-border/20">
        {gatingReqs.map(r => {
          const cfg = STATUS_CFG[r.status] ?? STATUS_CFG.OPEN;
          const isDone = r.status === 'CLOSED' || r.status === 'WAIVED';
          return (
            <div key={r.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className={cn('size-2 rounded-full shrink-0', cfg.dot)} />
              <p className={cn('text-xs flex-1', isDone ? 'text-foreground/60 line-through' : 'text-foreground')}>{r.label}</p>
              <span className={cn('text-[10px] font-medium', cfg.cls)}>{cfg.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MasterPolicyTab({
  proposalId, employerName, status, schemeType, lob, mintReadiness,
  requirements, configTab, fundsTab, documentsTab, partiesTab,
  quoteSnapshotTab, census, completionSummary, censusTab,
  onGoToCensus, onGoToMembers,
}: MasterPolicyTabProps) {
  const mph    = partiesTab?.mph;
  const config = configTab?.proposalConfig;
  const f      = config?.fields;
  const signers = config?.signers ?? [];

  const totalReceived = (fundsTab?.reconciliation ?? [])
    .filter(e => e.isRealized).reduce((s, e) => s + e.amount, 0);

  const approvedDocs = (documentsTab?.documents ?? []).filter(d => d.status === 'APPROVED');

  const policyRef = completionSummary?.policyRef
    ?? (status === 'ISSUED' || status === 'READY_TO_ISSUE' ? 'Pending issuance' : '—');

  return (
    <div className="flex flex-col h-full">
      {/* Fixed header */}
      <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Master Policy Issuance</h3>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5 text-muted-foreground">
            <Download className="size-3" /> Master Policy
          </Button>
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5 text-muted-foreground">
            <Download className="size-3" /> COI Bundle
          </Button>
        </div>
      </div>

      {/* Scrollable two-column body */}
      <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="flex gap-0 items-start">

        {/* Left: main sections */}
        <div className="flex-1 min-w-0 px-4 py-4 flex flex-col gap-8 border-r border-border/40">

        {/* ── Master Policy Status ────────────────────────────────────────── */}
        <MasterPolicyStatusCard
          status={status}
          configTab={configTab}
          quoteSnapshotTab={quoteSnapshotTab}
          census={census}
          requirements={requirements}
          completionSummary={completionSummary}
          fundsTab={fundsTab}
        />

        {/* ── Requirements (collapsible) ───────────────────────────────────── */}
        <RequirementsCard
          documentsTab={documentsTab}
          quoteSnapshotTab={quoteSnapshotTab}
          configTab={configTab}
          census={census}
          fundsTab={fundsTab}
        />

        {/* ── UW Review ─────────────────────────────────────────────────── */}
        <UWReviewSection
          censusTab={censusTab}
          censusReady={requirements.some(r => r.typeKey === 'CENSUS_PRICING' && (r.status === 'CLOSED' || r.status === 'WAIVED'))}
          status={status}
          onGoToCensus={onGoToCensus}
          onGoToMembers={onGoToMembers}
        />

        </div>{/* end left column */}

        {/* Right: premium + collection panel */}
        <div className="w-[30%] shrink-0 px-4 py-4">
          <div className="sticky top-0">
            {fundsTab && fundsTab.billedAmount > 0 && (
              <PolicyPremiumPanel fundsTab={fundsTab} quoteSnapshotTab={quoteSnapshotTab} />
            )}
          </div>
        </div>

      </div>
      </div>
    </div>
  );
}
