'use client';

import { useMemo, useState, useEffect } from 'react';
import { useMintStore } from '@/stores/mintStore';
import { useDataFixStore } from '@/stores/dataFixStore';
import { useCensusPricingInputStore } from '@/stores/censusPricingInputStore';
import { useProposalInvoiceAmountStore } from '@/stores/proposalInvoiceAmountStore';
import { useProposalRaisedInvoiceStore } from '@/stores/proposalRaisedInvoiceStore';
import { useRole } from '@/hooks/useRole';
import {
  CheckCircle2, Clock, XCircle, ShieldCheck, ShieldAlert, ShieldX,
  Building2, FileText, Users, CreditCard, Lock, AlertTriangle,
  BookOpen, Hash, Calendar, Zap, CircleCheck, Download, ChevronDown, ChevronUp, Search, ChevronRight, Send,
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
  policyStartDate?: string;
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
  onIssued?: () => void;
  onAllocationChange?: (remainingFloat: number) => void;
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
        <p className="text-body font-semibold text-foreground">{title}</p>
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
      <p className="text-caption-sm text-muted-foreground">{label}</p>
      <div className="text-body font-semibold text-foreground">{value}</div>
    </div>
  );
}

// ─── Members in Policy section ────────────────────────────────────────────────

function MembersInPolicySection({
  proposalId,
  censusTab,
  censusReady,
  requirements,
  documentsTab,
  quoteSnapshotTab,
  configTab,
  policyStartDate,
  fundsTab,
  census,
  status,
  onGoToMembers,
  addedToPolicyProp,
  readyToAddProp,
}: {
  proposalId: string;
  censusTab?: CensusTabData;
  censusReady: boolean;
  requirements: RequirementRow[];
  documentsTab: MasterPolicyTabProps['documentsTab'];
  quoteSnapshotTab: MasterPolicyTabProps['quoteSnapshotTab'];
  configTab: MasterPolicyTabProps['configTab'];
  policyStartDate?: string;
  fundsTab: MasterPolicyTabProps['fundsTab'];
  census: MasterPolicyTabProps['census'];
  status: string;
  onGoToMembers?: () => void;
  addedToPolicyProp?: number;
  readyToAddProp?: number;
}) {
  const members = censusReady ? (censusTab?.members ?? []) : [];
  const memberOverrides = useDataFixStore((s) => s.memberOverrides);
  const effectiveMembers = useMemo(() => {
    if (!members.length || Object.keys(memberOverrides).length === 0) return members;
    return members.map((m) => {
      const ov = memberOverrides[m.memberRef];
      if (!ov) return m;
      return {
        ...m,
        route: ov.route,
        classification: ov.classification ?? m.classification,
        premium: ov.premium ?? m.premium,
        openItemsCount: ov.openItemsCount,
      };
    });
  }, [members, memberOverrides]);

  const totalLives    = effectiveMembers.length;
  const isIssued      = status === 'ISSUED' || status === 'COMPLETED';
  const resolvedCount = effectiveMembers.filter(m => m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE').length;
  // Use externally computed values when provided (fund-based allocation), else fall back to simple logic
  const addedToPolicy = addedToPolicyProp !== undefined ? addedToPolicyProp : (isIssued ? resolvedCount : 0);
  const readyToAdd    = readyToAddProp    !== undefined ? readyToAddProp    : (isIssued ? 0 : resolvedCount);
  const pendingUw = effectiveMembers.filter(m => m.route === 'IN_ASSESSMENT').length;
  const pendingRepair = effectiveMembers.filter(m => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED').length;

  // Requirements data (mirrored from RequirementsCard)
  const requiredPack  = documentsTab?.requiredPack ?? [];
  const documents     = documentsTab?.documents ?? [];
  const docsCollected = requiredPack.filter(item =>
    documents.some(d => d.typeKey === item.typeKey && (d.status === 'COLLECTED' || d.status === 'APPROVED'))
  ).length;
  const docsTotal  = requiredPack.length;
  const docsOk     = docsTotal > 0 && docsCollected === docsTotal;

  const minGroupSize = quoteSnapshotTab?.minGroupSizeRequired;
  const currentSize  = census?.total ?? 0;
  const groupSizeOk  = minGroupSize != null ? currentSize >= minGroupSize : true;

  const effectiveDate = policyStartDate ?? configTab?.proposalConfig.fields?.effectiveDate;
  const lastPayment   = (fundsTab?.reconciliation ?? [])
    .filter(e => e.isRealized)
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0];
  const effDateOk = !!(effectiveDate &&
    (!lastPayment || new Date(lastPayment.receivedAt) <= new Date(effectiveDate)));

  function fmtShort(iso: string): string {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });
  }

  const mintGates   = requirements.filter(r => r.isMintGating && r.status !== 'CANCELLED' && r.typeKey !== 'SIGNATORIES' && r.typeKey !== 'DOCUMENT_COLLECTION');
  const mintGatesOk  = mintGates.length > 0 && mintGates.every(r => r.status === 'CLOSED' || r.status === 'WAIVED');
  const mintOpen     = mintGates.filter(r => r.status !== 'CLOSED' && r.status !== 'WAIVED').length;

  const reqItems = [
    { key: 'docs',    ok: docsOk,      label: 'Documents',       value: docsTotal > 0 ? `${docsCollected}/${docsTotal}` : 'None',                    badge: docsTotal > 0 ? `Docs ${docsCollected}/${docsTotal}` : 'Docs' },
    { key: 'group',   ok: groupSizeOk, label: 'Group Size',       value: minGroupSize != null ? `${currentSize} / ${minGroupSize}` : '—',              badge: minGroupSize != null ? `${currentSize}/${minGroupSize}` : 'Size' },
    { key: 'effdate', ok: effDateOk,   label: 'Eff. Date',        value: effectiveDate ? fmtDate(effectiveDate) : '—',                                 badge: effectiveDate ? fmtShort(effectiveDate) : '—' },
    { key: 'policy',  ok: mintGatesOk, label: 'Policy Issuance',  value: mintGatesOk ? 'Ready' : `${mintOpen} gate${mintOpen !== 1 ? 's' : ''} open`, badge: mintGatesOk ? 'Ready' : `${mintOpen} open` },
  ];

  const allReqsOk = reqItems.every(r => r.ok);
  const [reqOpen, setReqOpen] = useState(!allReqsOk);

  const isReady    = allReqsOk && censusReady && isIssued;
  const statusLabel = isReady ? 'READY' : 'PENDING';
  const statusCls   = isReady
    ? 'bg-info-subtle text-info-emphasis border border-info-border'
    : 'bg-warning-subtle text-warning-emphasis border border-amber-300';

  const metrics = [
    { label: 'Total Lives',      value: censusReady ? totalLives.toString()    : '—', cls: 'text-foreground' },
    { label: 'Added to Policy',  value: censusReady ? addedToPolicy.toString() : '—', cls: censusReady && addedToPolicy > 0 ? 'text-success-emphasis' : 'text-foreground' },
    { label: 'Ready to Add',     value: censusReady ? readyToAdd.toString()    : '—', cls: censusReady && readyToAdd > 0 ? 'text-info-emphasis' : 'text-muted-foreground' },
    { label: 'Pending UW',       value: censusReady ? pendingUw.toString()     : '—', cls: censusReady && pendingUw > 0 ? 'text-warning-emphasis' : 'text-muted-foreground' },
    { label: 'Pending Repair',   value: censusReady ? pendingRepair.toString() : '—', cls: censusReady && pendingRepair > 0 ? 'text-accent-3-emphasis' : 'text-muted-foreground' },
  ];

  const closedReqs = reqItems.filter(r => r.ok).length;
  const totalReqs  = reqItems.length;

  return (
    <div className="flex flex-col bg-muted/30 rounded-2xl">
      {/* Top card — mirrors Master policy card */}
      <div className="rounded-2xl border px-5 py-4 flex flex-col gap-4 border-border/40 bg-background">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="text-body font-semibold text-foreground">Members in Policy</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-md text-caption font-bold tracking-wide', statusCls)}>
              {statusLabel}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {metrics.map(({ label, value, cls }) => (
            <div key={label} className="rounded-lg border border-border/30 bg-background/70 px-3 py-2.5 min-h-[72px] flex flex-col justify-between">
              <p className="text-caption-sm font-semibold uppercase tracking-wider text-muted-foreground leading-tight line-clamp-2">{label}</p>
              <p className={cn('text-body font-semibold leading-snug', cls)}>{value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Collapsible requirements — mirrors gates section */}
      <div className="rounded-xl rounded-t-none border border-t-0 border-border/40 bg-muted/30">
        <button
          type="button"
          onClick={() => setReqOpen(o => !o)}
          className="w-full flex items-center justify-between px-4 py-2.5 text-left"
        >
          <span className="text-caption-sm font-semibold uppercase tracking-[0.15em] text-muted-foreground/70">
            Member requirements
          </span>
          <div className="flex items-center gap-2">
            <span className={cn(
              'inline-flex items-center gap-1 text-caption-sm font-semibold px-2 py-0.5 rounded-full border',
              allReqsOk
                ? 'bg-success-subtle text-success-emphasis border-success-border'
                : 'bg-warning-subtle text-warning-emphasis border-warning-border',
            )}>
              {allReqsOk
                ? <CheckCircle2 className="size-2.5" aria-hidden="true" />
                : <AlertTriangle className="size-2.5" aria-hidden="true" />}
              {closedReqs}/{totalReqs}
            </span>
            <ChevronDown className={cn('size-3.5 text-muted-foreground/50 transition-transform', reqOpen && 'rotate-180')} aria-hidden="true" />
          </div>
        </button>

        {reqOpen && (
          <div className="px-4 pb-3 bg-muted/30">
            <div className="grid grid-cols-4 gap-2">
              {reqItems.map(item => {
                const tabByItemKey: Record<string, string> = {
                  docs: 'documents',
                  group: 'census',
                  effdate: 'config',
                  policy: 'policy',
                };
                const targetTab = tabByItemKey[item.key];
                const href = targetTab ? `/policy/proposals/${proposalId}?tab=${targetTab}` : undefined;
                const CardEl = href ? 'a' : 'div';
                const circleCls = item.ok ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600';
                const badgeCls  = item.ok ? 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border' : 'bg-warning-subtle text-warning-emphasis border-warning-border';
                return (
                  <CardEl
                    key={item.key}
                    {...(href
                      ? {
                        href,
                        className: 'flex flex-col gap-2 rounded-lg border p-3 bg-background border-border/40 cursor-pointer hover:bg-muted/20 transition-colors',
                      }
                      : {
                        className: 'flex flex-col gap-2 rounded-lg border p-3 bg-background border-border/40',
                      })}
                  >
                    <div className={cn('size-7 rounded-full flex items-center justify-center', circleCls)}>
                      {item.ok ? <CheckCircle2 className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
                    </div>
                    <p className="text-caption font-medium leading-tight line-clamp-2 text-foreground">{item.label}</p>
                    <div className="flex items-center justify-between gap-1">
                      <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium', badgeCls)}>
                        {item.ok ? 'Done' : item.value}
                      </span>
                      <ChevronRight className="size-3 text-muted-foreground/40 shrink-0" aria-hidden="true" />
                    </div>
                  </CardEl>
                );
              })}
            </div>
          </div>
        )}
      </div>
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
  const memberOverrides = useDataFixStore((s) => s.memberOverrides);

  const effectiveMembers = useMemo(() => {
    const members = censusReady ? (censusTab?.members ?? []) : [];
    if (!members.length || Object.keys(memberOverrides).length === 0) return members;
    return members.map((m) => {
      const ov = memberOverrides[m.memberRef];
      if (!ov) return m;
      return {
        ...m,
        route: ov.route,
        classification: ov.classification ?? m.classification,
        premium: ov.premium ?? m.premium,
        openItemsCount: ov.openItemsCount,
      };
    });
  }, [censusReady, censusTab?.members, memberOverrides]);

  // Source of truth: members actually in the UW review lane (IN_ASSESSMENT), matching census tab
  const nstp = effectiveMembers.filter(m => m.route === 'IN_ASSESSMENT');

  const uwDoneCount     = nstp.filter(m => m.uwDisposition != null).length;
  const pendingCount    = nstp.filter(m => m.uwDisposition == null).length;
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
    'pending':   m => m.uwDisposition == null,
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
        <p className="text-body font-semibold text-foreground">UW Review</p>
        {(() => {
          const isIssued = status === 'ISSUED' || status === 'COMPLETED';
          if (isIssued) return (
            <button type="button" onClick={onGoToMembers}
              className="flex items-center gap-1 text-body-sm text-muted-foreground hover:text-foreground transition-colors">
              View members <ChevronRight className="size-3.5" />
            </button>
          );
          if (censusReady) return (
            <button type="button" onClick={onGoToCensus}
              className="flex items-center gap-1 text-body-sm text-muted-foreground hover:text-foreground transition-colors">
              View census <ChevronRight className="size-3.5" />
            </button>
          );
          return (
            <button type="button" onClick={onGoToCensus}
              className="flex items-center gap-1 text-body-sm text-muted-foreground hover:text-foreground transition-colors">
              Upload census <ChevronRight className="size-3.5" />
            </button>
          );
        })()}
      </div>

      {/* Metric strip */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: 'Referred Lives',  value: censusReady ? nstp.length.toString() : '—',                              cls: 'text-foreground' },
          { label: 'Completed by UW', value: censusReady ? `${uwDoneCount} / ${nstp.length}` : '—',                  cls: censusReady && uwDoneCount > 0 ? 'text-success-emphasis' : 'text-foreground' },
          { label: 'Pending with UW', value: censusReady ? pendingCount.toString() : '—',                             cls: censusReady && pendingCount > 0 ? 'text-warning-emphasis' : 'text-muted-foreground' },
          { label: 'Medicals Pending', value: censusReady ? medPendingCount.toString() : '—',                         cls: censusReady && medPendingCount > 0 ? 'text-accent-3-emphasis' : 'text-muted-foreground' },
        ].map(({ label, value, cls }) => (
          <div key={label} className="rounded-lg border border-border/40 bg-background px-3 py-2.5">
            <p className="text-caption-sm font-semibold uppercase tracking-wider text-muted-foreground leading-tight mb-0.5">{label}</p>
            <p className={cn('text-heading-sm font-bold tabular-nums leading-tight', cls)}>{value}</p>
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
                'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-body-sm font-medium whitespace-nowrap transition-all',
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
            className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-body-sm focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>

        {/* Header */}
        <p className="text-caption-sm font-semibold uppercase tracking-wider text-muted-foreground px-1">
          Employee-level UW Status
        </p>

        {/* Rows */}
        <div className="flex flex-col gap-2">
          {filtered.length === 0 ? (
            <p className="text-body-sm text-muted-foreground text-center py-4">No members match</p>
          ) : filtered.map(m => {
            const tags: { label: string; cls: string }[] = [];
            if (m.excessStatus === 'REVIEW_EXCESS' || m.excessStatus === 'EXCESS_BOUND')
              tags.push({ label: 'Above FCL',    cls: 'bg-warning-subtle text-warning-emphasis border-warning-border' });
            if (m.blockingDependency === 'MEDICAL_EVIDENCE')
              tags.push({ label: 'Medical',      cls: 'bg-info-subtle text-info-emphasis border-info-border' });
            if (m.blockingDependency === 'ADDITIONAL_INFO')
              tags.push({ label: 'Add-info',     cls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border' });
            if (m.authorityBand === 'MANAGER' || m.authorityBand === 'REINSURANCE_REFERRAL')
              tags.push({ label: 'Ex-review lane', cls: 'bg-muted text-muted-foreground border-border/60' });

            const statusCls = m.uwDisposition != null
              ? 'bg-success-subtle text-success-emphasis border-success-border'
              : m.blockingDependency === 'MEDICAL_EVIDENCE'
              ? 'bg-accent-3-subtle text-accent-3-emphasis border-accent-3-border'
              : m.route === 'REJECTED'
              ? 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'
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
                    <span className="text-body-sm font-semibold text-foreground">{m.name}</span>
                    <span className="font-mono text-caption-sm text-muted-foreground">{m.memberRef}</span>
                    <span className="text-caption-sm text-muted-foreground">{m.gender} · {m.age}y · {m.planLabel}</span>
                  </div>
                  {tags.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                      {tags.map(t => (
                        <span key={t.label} className={cn(
                          'inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium uppercase tracking-wide',
                          t.cls,
                        )}>{t.label}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-4 shrink-0 mt-0.5">
                  {m.coverUnderReview != null && (
                    <div className="text-right">
                      <p className="text-caption-sm text-muted-foreground uppercase tracking-wider">Sum Insured</p>
                      <p className="text-body-sm font-semibold text-foreground tabular-nums">{fmtINR(m.coverUnderReview)}</p>
                    </div>
                  )}
                  <span className={cn(
                    'inline-flex items-center px-2 py-0.5 rounded-full border text-caption-sm font-semibold whitespace-nowrap',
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
  const effDateOk     = !!(effectiveDate &&
    (!lastPayment || new Date(lastPayment.receivedAt) <= new Date(effectiveDate)));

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
        <span className="text-body font-semibold text-foreground">Requirements</span>
        <div className="flex items-center gap-2">
          {items.map(item => (
            <span key={item.key} className={cn(
              'inline-flex items-center gap-1 text-caption-sm font-medium px-2 py-0.5 rounded-full border whitespace-nowrap',
              item.ok
                ? 'bg-success-subtle text-success-emphasis border-success-border'
                : 'bg-warning-subtle text-warning-emphasis border-warning-border',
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
                ? 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border'
                : 'bg-warning-subtle text-warning-emphasis border-warning-border';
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
                  <p className="text-caption font-medium leading-tight text-foreground">{item.label}</p>
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className={cn(
                      'inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium',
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
  const shortfall     = Math.max(0, totalGWP - totalReceived);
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
        <h3 className="text-body font-semibold text-foreground">Premium Bifurcation</h3>

        <div className="flex flex-col gap-1 mb-1">
          <span className="text-display font-bold tabular-nums text-foreground leading-none">
            {fmtINR(totalGWP)}
          </span>
          <p className="text-caption-sm text-muted-foreground leading-snug mt-0.5">
            {totalLives > 0 ? `${totalLives.toLocaleString('en-IN')} lives` : '—'}
            {' · GST @ 18% incl.'}
          </p>
        </div>

        {fundsTab.laneBreakdown && fundsTab.laneBreakdown.length > 0 && (
          <div className="border-t border-border/30 pt-2.5 flex flex-col gap-1.5">
            {stpLane && (
              <div className="flex items-start justify-between gap-2">
                <span className="text-caption text-muted-foreground flex items-start gap-1.5">
                  <CheckCircle2 className="size-3 text-green-600 shrink-0 mt-0.5" />
                  <span>STP<br />{stpLane.lives.toLocaleString('en-IN')} lives</span>
                </span>
                <span className="text-caption tabular-nums font-medium text-foreground">{fmtINR(stpLane.premium)}</span>
              </div>
            )}
            {nstpLane && nstpBelowFclLives > 0 && (
              <div className="flex items-start justify-between gap-2">
                <span className="text-caption text-muted-foreground flex items-start gap-1.5">
                  <Clock className="size-3 text-amber-500 shrink-0 mt-0.5" />
                  <span>NSTP · Up to FCL<br />{nstpBelowFclLives.toLocaleString('en-IN')} lives</span>
                </span>
                <span className="text-caption tabular-nums font-medium text-foreground">{fmtINR(nstpBelowFclPremium)}</span>
              </div>
            )}
            {nstpLane && nstpAboveFclLives > 0 && (
              <div className="flex items-start justify-between gap-2">
                <span className="text-caption text-muted-foreground flex items-start gap-1.5">
                  <AlertTriangle className="size-3 text-orange-500 shrink-0 mt-0.5" />
                  <span>NSTP · Above FCL<br />{nstpAboveFclLives.toLocaleString('en-IN')} lives</span>
                </span>
                <span className="text-caption tabular-nums font-medium text-foreground">{fmtINR(nstpAboveFclPremium)}</span>
              </div>
            )}
          </div>
        )}

        <div className="border-t border-dashed border-border/40 mt-1 pt-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-caption font-semibold text-foreground">Base premium</span>
            <span className="text-caption tabular-nums font-semibold text-foreground">{fmtINR(basePremium)}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-caption text-muted-foreground">GST @ 18%</span>
            <span className="text-caption tabular-nums text-muted-foreground">{fmtINR(gst)}</span>
          </div>
        </div>

        <div className="border-t border-border/30 mt-1 pt-2.5 flex items-center justify-between gap-2">
          <span className="text-body-sm font-semibold text-foreground">Final GWP</span>
          <span className="text-body font-bold tabular-nums text-foreground">{fmtINR(totalGWP)}</span>
        </div>

        <div className="border-t border-border/30 mt-1 pt-3 flex flex-col gap-2">
          <Button variant="outline" className="w-full h-9 text-body-sm gap-1.5 text-muted-foreground">
            <Download className="size-3.5" /> GWP Breakdown (.xlsx)
          </Button>
          <Button className="w-full h-9 text-body-sm gap-1.5">
            <FileText className="size-3.5" /> Raise Premium Invoice
          </Button>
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
  status, configTab, policyStartDate, quoteSnapshotTab, census, requirements, completionSummary, fundsTab, proposalId,
  showForm, isPending, isSeniorOps, mintRequest, submissionNote, onSubmissionNoteChange, onSubmit, onApprove, onReject,
}: Pick<MasterPolicyTabProps, 'status' | 'configTab' | 'policyStartDate' | 'quoteSnapshotTab' | 'census' | 'requirements' | 'completionSummary' | 'fundsTab' | 'proposalId'> & {
  showForm?: boolean;
  isPending?: boolean;
  isSeniorOps?: boolean;
  mintRequest?: import('@/stores/mintStore').MintRequest;
  submissionNote?: string;
  onSubmissionNoteChange?: (v: string) => void;
  onSubmit?: () => void;
  onApprove?: () => void;
  onReject?: (reason: string) => void;
}) {
  const [mintRejectOpen, setMintRejectOpen] = useState(false);
  const [mintRejectReason, setMintRejectReason] = useState('');
  const f             = configTab?.proposalConfig.fields;
  const effectiveDate = fmtDate(policyStartDate ?? f?.effectiveDate);
  const insurer       = INSURER_MAP[quoteSnapshotTab?.schemeFamily ?? ''] ?? `Group ${quoteSnapshotTab?.schemeFamily ?? '—'}`;
  const pricedLives   = census?.priced ?? 0;
  const totalLives    = census?.total  ?? 0;
  const policyRef     = completionSummary?.policyRef ?? null;
  const isIssued = status === 'ISSUED' || status === 'COMPLETED';
  const isReady  = status === 'READY_TO_ISSUE';

  const statusLabel = isIssued ? 'ACTIVE' : isReady ? 'READY FOR ISSUANCE' : 'PENDING';
  const statusBadgeCls = isIssued
    ? 'bg-success-subtle text-success-emphasis border border-success-border'
    : isReady
    ? 'bg-info-subtle text-info-emphasis border border-info-border'
    : 'bg-warning-subtle text-warning-emphasis border border-amber-300';
  // Card always neutral — only the badge carries colour
  const cardCls = 'border-border/40 bg-background';
  const iconCls  = 'text-muted-foreground';
  const titleCls = 'text-foreground';

  const openReqs   = requirements.filter(r => r.isMintGating && r.status !== 'CANCELLED' && r.typeKey !== 'SIGNATORIES' && r.typeKey !== 'DOCUMENT_COLLECTION');
  const allGating  = openReqs;
  const hasOpen    = allGating.some(r => r.status !== 'CLOSED' && r.status !== 'WAIVED');
  const [gatesOpen, setGatesOpen] = useState(hasOpen);

  // Map typeKey → proposal tab
  const GATE_TAB: Record<string, string> = {
    KYC_VERIFICATION:    'parties',
    PROPOSAL_CONFIG:     'config',
    CENSUS_PRICING:      'census',
    FUNDS_RECEIPT:       'funds',
    DOCUMENT_COLLECTION: 'documents',
  };

  return (
    <div className="flex flex-col bg-muted/30 rounded-2xl">
    <div className={cn(
      'rounded-2xl border px-5 py-4 flex flex-col gap-4',
      cardCls,
    )}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock className={cn('size-4 shrink-0', iconCls)} />
          <span className={cn('text-body font-semibold', titleCls)}>Master policy</span>
          <span className={cn(
            'inline-flex items-center px-2 py-0.5 rounded-md text-caption-sm font-bold tracking-wide',
            statusBadgeCls,
          )}>
            {statusLabel}
          </span>
        </div>

        {/* Card-level CTAs */}
        {showForm && (
          <Button size="sm" className="h-7 text-body-sm gap-1.5"
            onClick={() => { onSubmit?.(); }}>
            <CheckCircle2 className="size-3" /> Issue Policy
          </Button>
        )}
      </div>

      {/* Info grid */}
      <div className="grid grid-cols-2 gap-2">
        {([
          { label: 'Policy Number',  value: policyRef ?? <span className="text-muted-foreground font-normal text-body-sm">Pending issuance</span> },
          { label: 'Effective Date', value: effectiveDate },
          { label: 'Insurer',        value: insurer },
          { label: 'Lives on Cover', value: `${pricedLives} / ${totalLives}` },
        ] as { label: string; value: React.ReactNode }[]).map(({ label, value }) => (
          <div key={label} className="rounded-lg border border-border/30 bg-background/70 px-3 py-2.5 flex flex-col gap-0.5">
            <p className="text-caption-sm font-semibold uppercase tracking-wider text-muted-foreground leading-tight line-clamp-2">{label}</p>
            <p className="text-body font-semibold text-foreground leading-snug">{value}</p>
          </div>
        ))}
      </div>

    </div>{/* end inner card */}

    {/* Issuance gates — requirements accordion */}
    {allGating.length > 0 && (
      <div className="rounded-xl rounded-t-none border border-t-0 border-border/40 bg-muted/30">
        <button
          type="button"
          onClick={() => setGatesOpen(o => !o)}
          className="w-full flex items-center justify-between px-4 py-2.5 text-left"
        >
          <span className="text-caption-sm font-semibold uppercase tracking-[0.15em] text-muted-foreground/70">
            Required to issue policy
          </span>
          <div className="flex items-center gap-2">
            {(() => {
              const closed = allGating.filter(r => r.status === 'CLOSED' || r.status === 'WAIVED').length;
              const total  = allGating.length;
              const allDone = closed === total;
              return (
                <span className={cn(
                  'inline-flex items-center gap-1 text-caption-sm font-semibold px-2 py-0.5 rounded-full border',
                  allDone ? 'bg-success-subtle text-success-emphasis border-success-border' : 'bg-warning-subtle text-warning-emphasis border-warning-border',
                )}>
                  {allDone ? <CheckCircle2 className="size-2.5" /> : <AlertTriangle className="size-2.5" />}
                  {closed}/{total}
                </span>
              );
            })()}
            <ChevronDown className={cn('size-3.5 text-muted-foreground/50 transition-transform', gatesOpen && 'rotate-180')} />
          </div>
        </button>
        {gatesOpen && (
          <div className="px-4 pb-3 bg-muted/30">
            <div className="grid grid-cols-4 gap-2">
              {allGating.map(r => {
                const isDone = r.status === 'CLOSED' || r.status === 'WAIVED';
                const tab    = GATE_TAB[r.typeKey];
                const href   = tab && proposalId ? `/policy/proposals/${proposalId}?tab=${tab}` : undefined;
                const CardEl = href ? 'a' : 'div';
                return (
                  <CardEl
                    key={r.id}
                    {...(href ? { href, className: 'flex flex-col gap-2 rounded-lg border p-3 bg-background border-border/40 cursor-pointer hover:bg-muted/20 transition-colors' } : { className: 'flex flex-col gap-2 rounded-lg border p-3 bg-background border-border/40' })}
                  >
                    <div className={cn('size-7 rounded-full flex items-center justify-center', isDone ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600')}>
                      {isDone ? <CheckCircle2 className="size-3.5" /> : <Clock className="size-3.5" />}
                    </div>
                    <p className="text-caption font-medium leading-tight line-clamp-2 text-foreground">{r.label}</p>
                    <div className="flex items-center justify-between gap-1">
                      {isDone
                        ? <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border">Done</span>
                        : <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-warning-subtle text-warning-emphasis border-warning-border">Open</span>
                      }
                      {href && <ChevronRight className="size-3 text-muted-foreground/40 shrink-0" />}
                    </div>
                  </CardEl>
                );
              })}
            </div>
          </div>
        )}
      </div>
    )}

    </div>
  );
}

// ─── Readiness gate ───────────────────────────────────────────────────────────

function ReadinessGate({ reqs, mintReadiness }: { reqs: RequirementRow[]; mintReadiness: { closed: number; total: number } }) {
  const allClosed = mintReadiness.closed === mintReadiness.total && mintReadiness.total > 0;
  const gatingReqs = reqs.filter(r => r.isMintGating);

  const STATUS_CFG: Record<string, { label: string; cls: string; dot: string }> = {
    CLOSED:   { label: 'Closed',     cls: 'text-success-emphasis',  dot: 'bg-green-500'  },
    WAIVED:   { label: 'Waived',     cls: 'text-accent-1-emphasis', dot: 'bg-violet-400' },
    IN_PROGRESS: { label: 'In Progress', cls: 'text-warning-emphasis', dot: 'bg-amber-400' },
    OPEN:     { label: 'Open',       cls: 'text-muted-foreground', dot: 'bg-muted-foreground/40' },
    BLOCKED:  { label: 'Blocked',    cls: 'text-destructive-emphasis',    dot: 'bg-red-500'    },
    CANCELLED:{ label: 'Cancelled',  cls: 'text-muted-foreground/50', dot: 'bg-muted/50' },
    EVIDENCE_SUBMITTED: { label: 'Submitted', cls: 'text-info-emphasis', dot: 'bg-blue-400' },
    APPROVED: { label: 'Approved',   cls: 'text-success-emphasis',  dot: 'bg-green-500'  },
  };

  return (
    <div className={cn(
      'rounded-xl border overflow-hidden',
      allClosed ? 'border-success-border' : 'border-warning-border',
    )}>
      <div className={cn(
        'px-4 py-3 border-b flex items-center justify-between',
        allClosed ? 'bg-success-subtle border-success-border' : 'bg-warning-subtle border-warning-border',
      )}>
        <div className="flex items-center gap-2">
          {allClosed
            ? <CircleCheck className="size-4 text-green-600 shrink-0" />
            : <Clock className="size-4 text-amber-600 shrink-0" />
          }
          <p className={cn('text-body font-semibold', allClosed ? 'text-green-800' : 'text-amber-800')}>
            {allClosed ? 'All mint-gate requirements closed — ready to issue' : 'Mint gate requirements pending'}
          </p>
        </div>
        <span className={cn('font-mono text-body-sm font-semibold tabular-nums', allClosed ? 'text-success-emphasis' : 'text-warning-emphasis')}>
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
              <p className={cn('text-body-sm flex-1', isDone ? 'text-foreground/60 line-through' : 'text-foreground')}>{r.label}</p>
              <span className={cn('text-caption-sm font-medium', cfg.cls)}>{cfg.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MasterPolicyTab({
  proposalId, employerName, status, policyStartDate, schemeType, lob, mintReadiness,
  requirements, configTab, fundsTab, documentsTab, partiesTab,
  quoteSnapshotTab, census, completionSummary, censusTab,
  onGoToCensus, onGoToMembers, onIssued, onAllocationChange,
}: MasterPolicyTabProps) {
  const mph    = partiesTab?.mph;
  const config = configTab?.proposalConfig;
  const f      = config?.fields;
  const signers = config?.signers ?? [];

  const mintRequest  = useMintStore((s) => s.getByProposal(proposalId));
  const mintSubmit   = useMintStore((s) => s.submit);
  const mintApprove  = useMintStore((s) => s.approve);
  const mintReject   = useMintStore((s) => s.reject);
  const setInvoiceAmountSnapshot = useProposalInvoiceAmountStore((s) => s.setSnapshot);
  const raisedInvoiceTotal = useProposalRaisedInvoiceStore((s) => s.totals[proposalId] ?? 0);
  const { userId, userName, role } = useRole();
  const [submissionNote, setSubmissionNote] = useState('');

  // ── Greedy member allocation based on available funds ───────────────────
  const memberOverrides = useDataFixStore((s) => s.memberOverrides);
  const censusReady = requirements.some(r => r.typeKey === 'CENSUS_PRICING' && (r.status === 'CLOSED' || r.status === 'WAIVED'));

  const { computedAddedToPolicy, computedReadyToAdd, remainingFloat } = useMemo(() => {
    const rawMembers = censusReady ? (censusTab?.members ?? []) : [];
    const eff = rawMembers.map((m) => {
      const ov = memberOverrides[m.memberRef];
      if (!ov) return m;
      return { ...m, route: ov.route, classification: ov.classification ?? m.classification, premium: ov.premium ?? m.premium, openItemsCount: ov.openItemsCount };
    });
    const isIssued = status === 'ISSUED' || status === 'COMPLETED';
    const resolved = eff.filter(m => m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE');
    const floatBal = (fundsTab?.floatBalance ?? 0) + raisedInvoiceTotal;
    if (!isIssued || resolved.length === 0) {
      return { computedAddedToPolicy: 0, computedReadyToAdd: 0, remainingFloat: floatBal };
    }
    const totalReceived = (fundsTab?.reconciliation ?? []).filter(e => e.isRealized).reduce((s, e) => s + e.amount, 0);
    const available = totalReceived + floatBal;
    // Sort ascending by premium to maximise the number of members added
    const sorted = [...resolved].sort((a, b) => (a.premium ?? 0) - (b.premium ?? 0));
    let spent = 0;
    let added = 0;
    for (const m of sorted) {
      const p = m.premium ?? 0;
      if (spent + p <= available + 0.01) { spent += p; added++; }
    }
    const floatUsed = Math.max(0, spent - totalReceived);
    return {
      computedAddedToPolicy: added,
      computedReadyToAdd: resolved.length - added,
      remainingFloat: Math.max(0, floatBal - floatUsed),
    };
  }, [censusReady, censusTab?.members, memberOverrides, status, fundsTab?.reconciliation, fundsTab?.floatBalance, raisedInvoiceTotal]);

  // Bubble up remaining float so page.tsx can pass it to the Funds tab
  useEffect(() => {
    onAllocationChange?.(remainingFloat);
  }, [remainingFloat, onAllocationChange]);

  // ── Live lane breakdown — same logic as FundsTab, driven by census overrides ──
  const repairInput = useCensusPricingInputStore((s) => s.inputs[proposalId]?.repairInput ?? '');
  const reviewInput = useCensusPricingInputStore((s) => s.inputs[proposalId]?.reviewInput ?? '');
  const repairAmt = useMemo(() => parseFloat(repairInput.replace(/,/g, '')) || 0, [repairInput]);
  const reviewAmt = useMemo(() => parseFloat(reviewInput.replace(/,/g, '')) || 0, [reviewInput]);

  const { liveLaneBreakdown, liveBasePremium } = useMemo(() => {
    const members = censusTab?.members;
    if (!members?.length) return { liveLaneBreakdown: undefined, liveBasePremium: undefined };
    const effective = members.map((m) => {
      const ov = memberOverrides[m.memberRef];
      if (!ov) return m;
      return { ...m, route: ov.route, classification: ov.classification ?? m.classification, premium: ov.premium ?? m.premium };
    });
    const stpM  = effective.filter(m => m.route === 'RESOLVED'         && m.premium != null);
    const nstpM = effective.filter(m => m.route === 'RESOLVED_AT_BASE' && m.premium != null);
    const repairM = effective.filter(m => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED');
    const reviewM = effective.filter(m => m.route === 'IN_ASSESSMENT');
    // Mirror Census: only include input amounts while those lanes still have members
    const effectiveRepairAmt = repairM.length > 0 ? repairAmt : 0;
    const effectiveReviewAmt = reviewM.length > 0 ? reviewAmt : 0;
    if (stpM.length === 0 && nstpM.length === 0 && effectiveRepairAmt === 0 && effectiveReviewAmt === 0) return { liveLaneBreakdown: undefined, liveBasePremium: undefined };
    const rows: { lane: 'STP' | 'NSTP'; label: string; lives: number; premium: number }[] = [];
    const stpPrem  = stpM .reduce((s, m) => s + (m.premium ?? 0), 0);
    const nstpPrem = nstpM.reduce((s, m) => s + (m.premium ?? 0), 0);
    if (stpM.length  > 0)       rows.push({ lane: 'STP',  label: 'Auto-priced (clean)', lives: stpM.length,  premium: stpPrem  });
    if (nstpM.length > 0)       rows.push({ lane: 'NSTP', label: 'Resolved at base',    lives: nstpM.length, premium: nstpPrem });
    if (effectiveRepairAmt > 0) rows.push({ lane: 'NSTP', label: 'Repair',              lives: repairM.length, premium: effectiveRepairAmt });
    if (effectiveReviewAmt > 0) rows.push({ lane: 'NSTP', label: 'Review',              lives: reviewM.length, premium: effectiveReviewAmt });
    return { liveLaneBreakdown: rows, liveBasePremium: stpPrem + nstpPrem + effectiveRepairAmt + effectiveReviewAmt };
  }, [censusTab?.members, memberOverrides, repairAmt, reviewAmt]);
  const isReady      = status === 'READY_TO_ISSUE';
  const showForm     = isReady && (!mintRequest || mintRequest.status === 'REJECTED');

  const totalReceived = (fundsTab?.reconciliation ?? [])
    .filter(e => e.isRealized).reduce((s, e) => s + e.amount, 0);

  const approvedDocs = (documentsTab?.documents ?? []).filter(d => d.status === 'APPROVED');

  useEffect(() => {
    const billed = Math.max(0, liveBasePremium ?? fundsTab?.billedAmount ?? 0);
    const gst = Math.round(billed * 0.18);
    const totalGwpInclGst = billed + gst;
    const toBeCollected = Math.max(0, totalGwpInclGst - totalReceived - remainingFloat);
    setInvoiceAmountSnapshot(proposalId, {
      toBeCollected,
      basePremium: billed,
      totalGwpInclGst,
      realizedAmount: totalReceived,
      floatAvailable: remainingFloat,
      updatedAt: new Date().toISOString(),
    });
  }, [proposalId, liveBasePremium, fundsTab?.billedAmount, totalReceived, remainingFloat, setInvoiceAmountSnapshot]);

  const policyRef = completionSummary?.policyRef
    ?? (status === 'ISSUED' || status === 'READY_TO_ISSUE' ? 'Pending issuance' : '—');

  const [floatBreakOpen, setFloatBreakOpen] = useState(false);
  const [realizedOpen, setRealizedOpen] = useState(false);
  const [bifurcOpen, setBifurcOpen] = useState(false);

  return (
    <div className="flex flex-col h-full">
      {/* Fixed header */}
      <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
        <h3 className="text-body font-semibold text-foreground">Master Policy Issuance</h3>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-7 text-body-sm gap-1.5 text-muted-foreground" disabled={status !== 'ISSUED' && status !== 'COMPLETED'}>
            <Download className="size-3" /> Master Policy
          </Button>
          <Button variant="outline" size="sm" className="h-7 text-body-sm gap-1.5 text-muted-foreground" disabled={status !== 'ISSUED' && status !== 'COMPLETED'}>
            <Download className="size-3" /> COI Bundle
          </Button>
        </div>
      </div>

      {/* Two-column body — each column scrolls independently */}
      <div className="flex flex-1 min-h-0 gap-0">

        {/* Left: scrollable column */}
        <div className="flex-1 min-w-0 overflow-y-auto px-4 py-4 flex flex-col gap-4 border-r border-border/40">

        {/* ── Master Policy Status (includes inline form + pending banner) ── */}
        <MasterPolicyStatusCard
          status={status}
          configTab={configTab}
          policyStartDate={policyStartDate}
          quoteSnapshotTab={quoteSnapshotTab}
          census={census}
          requirements={requirements}
          completionSummary={completionSummary}
          fundsTab={fundsTab}
          proposalId={proposalId}
          showForm={showForm}
          isPending={isReady && mintRequest?.status === 'PENDING'}
          isSeniorOps={role === 'SENIOR_OPS'}
          mintRequest={mintRequest ?? undefined}
          submissionNote={submissionNote}
          onSubmissionNoteChange={setSubmissionNote}
          onSubmit={() => {
            const req = mintSubmit({
              proposalId,
              proposalName: employerName,
              submissionNote: submissionNote.trim() || undefined,
              makerId: userId,
              makerName: userName,
              makerRole: role,
            });
            setSubmissionNote('');
            // Directly approve — no separate approval step
            mintApprove(req.id, { checkerId: userId, checkerName: userName, checkerRole: role });
            onIssued?.();
          }}
          onApprove={() => mintApprove(mintRequest!.id, { checkerId: userId, checkerName: userName, checkerRole: role })}
          onReject={(reason) => mintReject(mintRequest!.id, { checkerId: userId, checkerName: userName, checkerRole: role }, reason)}
        />

        {/* ── Members in Policy ─────────────────────────────────────────── */}
        <MembersInPolicySection
          proposalId={proposalId}
          censusTab={censusTab}
          censusReady={censusReady}
          requirements={requirements}
          documentsTab={documentsTab}
          quoteSnapshotTab={quoteSnapshotTab}
          configTab={configTab}
          policyStartDate={policyStartDate}
          fundsTab={fundsTab}
          census={census}
          status={status}
          onGoToMembers={onGoToMembers}
          addedToPolicyProp={computedAddedToPolicy}
          readyToAddProp={computedReadyToAdd}
        />

        {/* ── UW Review ─────────────────────────────────────────────────── */}
        <UWReviewSection
          censusTab={censusTab}
          censusReady={censusReady}
          status={status}
          onGoToCensus={onGoToCensus}
          onGoToMembers={onGoToMembers}
        />

        </div>{/* end left column */}

        {/* Right: scrollable column */}
        <div className="w-[30%] shrink-0 overflow-y-auto px-4 py-4">
          <div className="flex flex-col gap-3">
            {/* Float Account — vertical layout for narrow column */}
            {fundsTab && (() => {
              const received = (fundsTab.reconciliation ?? []).filter(e => e.isRealized).reduce((s, e) => s + e.amount, 0);
              const billed   = liveBasePremium ?? fundsTab.billedAmount;
              const float    = remainingFloat;
              return (
                <div className="rounded-xl border border-border/40" style={{ contain: 'paint' }}>
                  <div className="px-4 pt-3 pb-3 relative overflow-hidden"
                    style={{ background: 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 40%, #f1f3f5 70%, #dee2e6 100%)' }}
                  >
                    <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.04) 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
                    <div className="relative">
                      <p className="text-micro font-semibold uppercase tracking-widest text-zinc-500 mb-1">Float Account</p>
                      {partiesTab?.mph?.companyName && (
                        <p className="text-body-sm font-semibold text-zinc-800 leading-snug">{partiesTab.mph.companyName}</p>
                      )}
                      <p className="text-heading font-bold tracking-tight text-zinc-800 tabular-nums mt-2">{fmtINR(float)}</p>
                    </div>
                  </div>
                  {/* ── Premium Bifurcation style body ── */}
                  <div className="flex flex-col">
                    {(() => {
                      const gst      = Math.round(billed * 0.18);
                      const totalGWP = billed + gst;
                      return (
                        <>
                          {/* Final GWP — always visible, acts as toggle */}
                          <button
                            type="button"
                            onClick={() => setFloatBreakOpen(o => !o)}
                            className="px-4 py-2.5 flex items-center justify-between gap-2 border-t border-border/30 hover:bg-muted/20 transition-colors text-left w-full"
                          >
                            <span className="text-body-sm font-semibold text-foreground">Final GWP</span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-body font-bold tabular-nums text-foreground">{billed > 0 ? fmtINR(totalGWP) : '—'}</span>
                              <ChevronDown className={cn('size-3 text-muted-foreground/50 transition-transform shrink-0', floatBreakOpen && 'rotate-180')} />
                            </div>
                          </button>

                          {/* Collapsible: lane breakdown + Base + GST */}
                          {floatBreakOpen && (
                            <div className="px-4 pb-2 flex flex-col gap-3 border-b border-border/30 bg-muted/20">
                              {/* Lane breakdown — STP / NSTP ≤ FCL / NSTP > FCL */}
                              <div className="pt-2.5 flex flex-col gap-1.5">
                                {(() => {
                                  const activeLanes = liveLaneBreakdown ?? fundsTab.laneBreakdown;
                                  const stpLane  = activeLanes?.find(l => l.lane === 'STP');
                                  const nstpLane = activeLanes?.find(l => l.lane === 'NSTP');
                                  const nstpBelowLives   = nstpLane ? Math.round(nstpLane.lives   * 0.65) : 0;
                                  const nstpAboveLives   = nstpLane ? nstpLane.lives   - nstpBelowLives   : 0;
                                  const nstpBelowPremium = nstpLane ? Math.round(nstpLane.premium * 0.65) : 0;
                                  const nstpAbovePremium = nstpLane ? nstpLane.premium - nstpBelowPremium : 0;
                                  const rows = [
                                    stpLane  && { key: 'stp',         icon: <CheckCircle2 className="size-3 text-green-600 shrink-0 mt-0.5" />, label: 'STP',       lives: stpLane.lives,   premium: stpLane.premium },
                                    nstpLane && nstpBelowLives > 0 && { key: 'nstp-fcl',  icon: <Clock className="size-3 text-amber-500 shrink-0 mt-0.5" />,       label: 'NSTP ≤ FCL', lives: nstpBelowLives,  premium: nstpBelowPremium },
                                    nstpLane && nstpAboveLives > 0 && { key: 'nstp-above', icon: <AlertTriangle className="size-3 text-orange-500 shrink-0 mt-0.5" />, label: 'NSTP > FCL', lives: nstpAboveLives, premium: nstpAbovePremium },
                                  ].filter(Boolean) as { key: string; icon: React.ReactNode; label: string; lives: number; premium: number }[];
                                  if (rows.length === 0) return (
                                    <span className="text-caption text-muted-foreground/40">No breakdown available</span>
                                  );
                                  return rows.map(row => {
                                    const pct = billed > 0 ? Math.round((row.premium / billed) * 100) : 0;
                                    return (
                                      <div key={row.key} className="flex items-start justify-between gap-2">
                                        <span className="text-caption text-muted-foreground flex items-start gap-1.5">
                                          {row.icon}
                                          <span>{row.label}<br />{row.lives} lives</span>
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <span className="text-caption-sm text-muted-foreground tabular-nums">{pct}%</span>
                                          <span className="text-caption tabular-nums font-medium text-foreground">{fmtINR(row.premium)}</span>
                                        </div>
                                      </div>
                                    );
                                  });
                                })()}
                              </div>
                              {/* Base + GST */}
                              <div className="border-t border-dashed border-border/40 pt-2.5 pb-0.5 flex flex-col gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-caption font-semibold text-foreground">Base premium</span>
                                  <span className="text-caption tabular-nums font-semibold text-foreground">{billed > 0 ? fmtINR(billed) : '—'}</span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-caption text-muted-foreground">GST @ 18%</span>
                                  <span className="text-caption tabular-nums text-muted-foreground">{billed > 0 ? fmtINR(gst) : '—'}</span>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Realized — collapsible with entries */}
                          <button
                            type="button"
                            onClick={() => setRealizedOpen(o => !o)}
                            className="px-4 py-2.5 flex items-center justify-between gap-2 border-t border-border/30 hover:bg-muted/20 transition-colors text-left w-full"
                          >
                            <span className="text-body-sm font-semibold text-foreground">Realized</span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-body font-bold tabular-nums text-foreground">{received > 0 ? fmtINR(received) : '₹0'}</span>
                              {fundsTab.reconciliation && fundsTab.reconciliation.length > 0 && (
                                <ChevronDown className={cn('size-3 text-muted-foreground/50 transition-transform shrink-0', realizedOpen && 'rotate-180')} />
                              )}
                            </div>
                          </button>
                          {realizedOpen && fundsTab.reconciliation && fundsTab.reconciliation.length > 0 && (
                            <div className="px-4 pb-2 flex flex-col gap-2 bg-muted/20 border-b border-border/30">
                              {fundsTab.reconciliation.map(e => (
                                <div key={e.id} className="flex items-start justify-between gap-2 pt-2 first:pt-2">
                                  <div className="min-w-0">
                                    <p className="font-mono text-caption-sm font-medium text-foreground leading-tight">{e.utr}</p>
                                    {e.remarks && <p className="text-micro text-muted-foreground mt-0.5 truncate">{e.remarks}</p>}
                                    <p className="text-micro text-muted-foreground mt-0.5">{new Date(e.receivedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })}</p>
                                  </div>
                                  <span className={cn('text-caption tabular-nums font-semibold shrink-0', e.isRealized ? 'text-success-emphasis' : 'text-warning-emphasis')}>
                                    {fmtINR(e.amount)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Shortfall — separate row */}
                          {(() => {
                            const shortfall = Math.max(0, totalGWP - received);
                            return (
                              <div className="px-4 py-2.5 flex items-center justify-between gap-2 border-t border-border/30">
                                <span className="text-body-sm font-semibold text-foreground">Shortfall</span>
                                <span className={cn('text-body font-bold tabular-nums', shortfall > 0 ? 'text-red-600' : 'text-muted-foreground')}>
                                  {shortfall > 0 ? fmtINR(shortfall) : '—'}
                                </span>
                              </div>
                            );
                          })()}

                          {/* Float available — separate row */}
                          <div className="px-4 py-2.5 flex items-center justify-between gap-2 border-t border-border/30">
                            <span className="text-body-sm font-semibold text-foreground">Float available</span>
                            <span className="text-body font-bold tabular-nums text-blue-600">{fmtINR(float)}</span>
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  {/* To be collected — final box + CTA */}
                  {(() => {
                    const gst = Math.round(billed * 0.18);
                    const totalGWP = billed + gst;
                    const toCollect = Math.max(0, totalGWP - received - float);
                    return (
                      <>
                        <div className={cn(
                          'mx-3 mt-2 rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2',
                          toCollect > 0 ? 'bg-warning-subtle border-warning-border' : 'bg-success-subtle border-success-border',
                        )}>
                          <p className={cn('text-micro font-semibold uppercase tracking-wider', toCollect > 0 ? 'text-warning-emphasis' : 'text-success-emphasis')}>
                            To be collected
                          </p>
                          <p className={cn('text-body font-bold tabular-nums', toCollect > 0 ? 'text-warning-emphasis' : 'text-success-emphasis')}>
                            {toCollect > 0 ? fmtINR(toCollect) : '✓ Nil'}
                          </p>
                        </div>
                        {toCollect > 0 && proposalId && (
                          <a
                            href={`/policy/proposals/${proposalId}?tab=invoice&invAmountMode=remaining`}
                            className="mx-3 mb-3 mt-4 flex items-center justify-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-3 py-2 text-body-sm font-semibold hover:bg-primary/90 transition-colors"
                          >
                            <FileText className="size-3.5 shrink-0" />
                            Raise Invoice for {fmtINR(toCollect)}
                          </a>
                        )}
                        {!toCollect && <div className="mb-3" />}
                      </>
                    );
                  })()}
                </div>
              );
            })()}
          </div>
        </div>

      </div>
    </div>
  );
}
