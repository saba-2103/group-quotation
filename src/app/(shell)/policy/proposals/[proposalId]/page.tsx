'use client';

import { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  EllipsisVertical, ArrowLeft, Clock, User, Calendar,
  CheckCircle2, AlertTriangle, XCircle, FileCheck2, Ban,
  CircleDot, Loader2, ChevronRight, Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { OverviewTab, OverviewTabSkeleton, MintGateChecklist } from './overview-tab';
import type { RequirementRow, AuditEntry, DomainSummary } from './overview-tab';
import { ConfigTab } from './config-tab';
import type { ConfigTabData } from './config-tab';
import { RequirementsTab } from './requirements-tab';
import { CensusTab } from './census-tab';
import type { CensusTabData } from './census-tab';
import { FundsTab } from './funds-tab';
import type { FundsTabData } from './funds-tab';
import { DocumentsTab } from './documents-tab';
import type { DocumentsTabData } from './documents-tab';
import { PartiesTab } from './parties-tab';
import type { PartiesTabData } from './parties-tab';
import { HistoryTab } from './history-tab';
import type { HistoryTabData } from './history-tab';
import { QuoteSnapshotTab } from './quote-snapshot-tab';
import type { QuoteSnapshotTabData } from './quote-snapshot-tab';
import { useProposalConfigStore } from '@/stores/proposalConfigStore';
import { useWaiverStore } from '@/stores/waiverStore';
import { useDocCollectionStore } from '@/stores/docCollectionStore';
import { usePartyVerifStore } from '@/stores/partyVerifStore';
import { usePricingBypassStore } from '@/stores/pricingBypassStore';
import { useShortfallStore } from '@/stores/shortfallStore';
import { useMintStore } from '@/stores/mintStore';
import type { HistoryEntry, HistoryEventType } from './history-tab';

// ─── Types ────────────────────────────────────────────────────────────────────

type ProposalStatus =
  | 'INITIATED' | 'UNDER_PROCESSING' | 'READY_TO_ISSUE' | 'ISSUED'
  | 'COMPLETED' | 'WITHDRAWN' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

interface ProposalSummary {
  proposalId: string;
  rfqId: string;
  versionId: string;
  employerName: string;
  lob: string;
  schemeType: string;
  status: ProposalStatus;
  mintReadiness: { closed: number; total: number };
  memberDrain: { resolved: number; total: number } | null;
  slaDate?: string;
  owner?: string;
  finalPremiumInclGst?: number;
  createdAt: string;
  // Extended detail fields (populated by GET /api/proposals/:id)
  requirements: RequirementRow[];
  auditLog: AuditEntry[];
  domain: DomainSummary;
  memberDrainIsStalled?: boolean;
  configTab?: ConfigTabData;
  censusTab?: CensusTabData;
  fundsTab?: FundsTabData;
  documentsTab?: DocumentsTabData;
  partiesTab?: PartiesTabData;
  historyTab?: HistoryTabData;
  quoteSnapshotTab?: QuoteSnapshotTabData;
  // Completion summary (only present when status = COMPLETED)
  completionSummary?: {
    policyRef: string;
    totalCensus: number;
    resolved: number;
    resolvedAtBase: number;
    rejected: number;
    failed: number;
    completedAt: string;
  };
}

// ─── Status config ─────────────────────────────────────────────────────────────

type StatusConfig = {
  label: string;
  Icon: React.FC<{ className?: string }>;
  cls: string;
};

const STATUS_CONFIG: Record<ProposalStatus, StatusConfig> = {
  INITIATED:        { label: 'Initiated',       Icon: CircleDot,     cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  UNDER_PROCESSING: { label: 'Processing',      Icon: Loader2,       cls: 'bg-blue-50 text-blue-600 border-blue-200' },
  READY_TO_ISSUE:   { label: 'Ready to Issue',  Icon: CheckCircle2,  cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ISSUED:           { label: 'Issued',          Icon: FileCheck2,    cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  COMPLETED:        { label: 'Completed',       Icon: CheckCircle2,  cls: 'bg-green-50 text-green-700 border-green-200' },
  WITHDRAWN:        { label: 'Withdrawn',       Icon: XCircle,       cls: 'bg-muted text-muted-foreground border-border' },
  REJECTED:         { label: 'Rejected',        Icon: XCircle,       cls: 'bg-muted text-muted-foreground border-border' },
  EXPIRED:          { label: 'Expired',         Icon: AlertTriangle, cls: 'bg-red-50 text-red-700 border-red-200' },
  CANCELLED:        { label: 'Cancelled',       Icon: Ban,           cls: 'bg-red-50 text-red-700 border-red-200' },
};

function ProposalStatusChip({ status }: { status: ProposalStatus }) {
  const { label, Icon, cls } = STATUS_CONFIG[status];
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium', cls)}>
      <Icon className="size-3 shrink-0" />
      {label}
    </span>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtSlaShort(iso: string): { text: string; cls: string } {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms < 0) {
    const h = Math.abs(Math.floor(ms / 3_600_000));
    const d = Math.floor(h / 24);
    return { text: d > 0 ? `${d}d overdue` : `${h}h overdue`, cls: 'text-red-600' };
  }
  const h = ms / 3_600_000;
  if (h < 48) return { text: `${Math.floor(h)}h left`, cls: 'text-amber-600' };
  return { text: `${Math.floor(h / 24)}d left`, cls: 'text-emerald-700' };
}

// ─── Tabs config ──────────────────────────────────────────────────────────────

type TabKey =
  | 'snapshot'
  | 'overview'
  | 'config'
  | 'requirements'
  | 'census'
  | 'funds'
  | 'documents'
  | 'parties'
  | 'history';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'snapshot',      label: 'Quote Snapshot' },
  { key: 'overview',      label: 'Overview' },
  { key: 'config',        label: 'Proposal Config' },
  { key: 'census',        label: 'Census & Members' },
  { key: 'funds',         label: 'Funds' },
  { key: 'documents',     label: 'Documents' },
  { key: 'parties',       label: 'Parties & Signers' },
  { key: 'history',       label: 'History' },
];

const VALID_TABS = new Set<string>(TABS.map((t) => t.key));

// ─── Empty tab placeholder ────────────────────────────────────────────────────

function EmptyTab({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full min-h-[40vh] gap-2 text-center">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <p className="text-xs text-muted-foreground">Content coming soon.</p>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProposalDetailPage() {
  const { proposalId } = useParams<{ proposalId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get('tab') ?? '';
  // Default to 'overview' regardless of tab order — Quote Snapshot is first visually
  // but Overview / Readiness is the intended landing tab.
  const activeTab: TabKey = VALID_TABS.has(tabParam) ? (tabParam as TabKey) : 'overview';

  function setTab(tab: TabKey) {
    const p = new URLSearchParams(searchParams.toString());
    p.set('tab', tab);
    router.replace(`?${p.toString()}`, { scroll: false });
  }

  const [proposal, setProposal] = useState<ProposalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Subscribe to the proposal config store to merge approval status into requirements
  const configStoreItem = useProposalConfigStore((s) =>
    proposal ? s.items[proposal.proposalId] : undefined
  );
  // Subscribe to waiver store — merge APPROVED waivers into requirements
  const waiverItems = useWaiverStore((s) => s.requests);
  const waiverHistoryEvents = useWaiverStore((s) => s.historyEvents);
  // Subscribe to doc collection store — auto-close DOCUMENT_COLLECTION when complete
  const docUploads = useDocCollectionStore((s) => s.uploads);
  // Live closed-state from new DocumentsTab state machine
  const [localDocsAllClosed, setLocalDocsAllClosed] = useState<boolean | null>(null);
  // Subscribe to party verif store — auto-close KYC_VERIFICATION when all-clear
  const partyOverrides = usePartyVerifStore((s) => s.overrides);
  // Subscribe to pricing bypass store — auto-close CENSUS_PRICING when bypass approved
  const pricingBypassRequests = usePricingBypassStore((s) => s.requests);
  const pricingBypassHistory  = usePricingBypassStore((s) => s.historyEvents);
  // Subscribe to shortfall store — auto-waive FUNDS_RECEIPT when proceed-on-shortfall approved
  const shortfallRequests = useShortfallStore((s) => s.requests);
  const shortfallHistory  = useShortfallStore((s) => s.historyEvents);
  // Subscribe to mint store — for button state + rejection banner
  const mintRequest = useMintStore((s) => s.getByProposal(proposalId));

  const censusPricingClosed = useMemo(
    () => Object.values(pricingBypassRequests).some(
      r => r.proposalId === proposalId && r.status === 'APPROVED',
    ),
    [pricingBypassRequests, proposalId],
  );
  const fundsReceiptWaived = useMemo(
    () => Object.values(shortfallRequests).some(
      r => r.proposalId === proposalId && r.status === 'APPROVED',
    ),
    [shortfallRequests, proposalId],
  );
  const requirements = useMemo(() => {
    if (!proposal) return [];
    const raw = proposal.requirements ?? [];
    return raw.map((r) => {
      // Config store override
      if (r.typeKey === 'PROPOSAL_CONFIG' && configStoreItem) {
        const overrideStatus =
          configStoreItem.status === 'APPROVED'       ? 'CLOSED'      :
          configStoreItem.status === 'AWAITING_CHECK' ? 'IN_PROGRESS' :
          /* REJECTED */                                'OPEN';
        return { ...r, status: overrideStatus as RequirementRow['status'] };
      }
      // Waiver store override — approved waiver transitions requirement to WAIVED
      const waiver = Object.values(waiverItems).find(
        (w) => w.requirementId === r.id && w.status === 'APPROVED' && w.proposalId === proposal.proposalId
      );
      if (waiver) return { ...r, status: 'WAIVED' as const };

      // Document collection auto-close
      if (r.typeKey === 'DOCUMENT_COLLECTION') {
        // Prefer live UI state from DocumentsTab's row state machine
        if (localDocsAllClosed !== null) {
          return localDocsAllClosed ? { ...r, status: 'CLOSED' as const } : r;
        }
        // Fallback for initial render (before DocumentsTab mounts): use seeded data
        if (proposal.documentsTab) {
          const localUploads = docUploads[r.id] ?? [];
          const pack  = proposal.documentsTab.requiredPack;
          const docs  = proposal.documentsTab.documents;
          if (pack.length > 0) {
            const allCovered = pack.every((item) =>
              docs.some((d) => d.typeKey === item.typeKey && (d.status === 'COLLECTED' || d.status === 'APPROVED'))
              || localUploads.some((u) => u.docTypeKey === item.typeKey)
            );
            if (allCovered) return { ...r, status: 'CLOSED' as const };
          } else if (localUploads.length > 0) {
            return { ...r, status: 'CLOSED' as const };
          }
        }
      }

      // KYC / party verification auto-close
      if (r.typeKey === 'KYC_VERIFICATION' && proposal.partiesTab) {
        const override  = partyOverrides[r.id];
        const effective = override ?? {
          kycStatus:      proposal.partiesTab.mph.kycStatus,
          sanctionStatus: proposal.partiesTab.mph.sanctionStatus,
          active:         proposal.partiesTab.mph.active,
        };
        if (effective.kycStatus === 'VERIFIED' && effective.sanctionStatus === 'CLEAN' && effective.active) {
          return { ...r, status: 'CLOSED' as const };
        }
      }

      // Pricing bypass override — approved bypass closes CENSUS_PRICING
      if (r.typeKey === 'CENSUS_PRICING' && censusPricingClosed) {
        return { ...r, status: 'CLOSED' as const };
      }

      // Shortfall override — approved proceed-on-shortfall waives FUNDS_RECEIPT
      if (r.typeKey === 'FUNDS_RECEIPT' && fundsReceiptWaived) {
        return { ...r, status: 'WAIVED' as const };
      }

      return r;
    });
  }, [proposal, configStoreItem, waiverItems, docUploads, partyOverrides, censusPricingClosed, fundsReceiptWaived, localDocsAllClosed]);

  // Map waiver + bypass + shortfall history events to HistoryEntry for the history tab
  const localHistoryEntries = useMemo<HistoryEntry[]>(() => {
    const pid = proposal?.proposalId ?? '';
    type RawEvent = { id: string; ts: string; event: string; actor: string; target: string; detail: string; proposalId: string };
    const toEntries = (events: RawEvent[]) =>
      events
        .filter((e) => e.proposalId === pid)
        .map((e) => ({
          id:     e.id,
          ts:     e.ts,
          event:  e.event as HistoryEventType,
          actor:  e.actor,
          target: e.target,
          detail: e.detail,
        }));
    const all = [
      ...toEntries(waiverHistoryEvents),
      ...toEntries(pricingBypassHistory),
      ...toEntries(shortfallHistory),
    ];
    return all.sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime());
  }, [waiverHistoryEvents, pricingBypassHistory, shortfallHistory, proposal?.proposalId]);

  useEffect(() => {
    if (!proposalId) return;
    setLoading(true);
    setError(null);
    fetch(`/api/proposals/${proposalId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setProposal(await res.json() as ProposalSummary);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load.'))
      .finally(() => setLoading(false));
  }, [proposalId]);

  if (loading) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
        <span className="text-xs">Loading proposal…</span>
      </div>
    );
  }

  if (error || !proposal) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3 text-center">
        <AlertTriangle className="size-6 text-destructive" />
        <p className="text-sm font-medium text-foreground">
          {error ?? 'Proposal not found'}
        </p>
        <Button variant="outline" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="size-3.5 mr-1.5" /> Back
        </Button>
      </div>
    );
  }

  const sla = proposal.slaDate ? fmtSlaShort(proposal.slaDate) : null;
  const mintPct = proposal.mintReadiness.total > 0
    ? Math.round((proposal.mintReadiness.closed / proposal.mintReadiness.total) * 100)
    : 0;

  // Open requirements = actionable (not yet closed/cancelled/waived)
  const openReqCount = requirements.filter(
    (r) => r.status === 'OPEN' || r.status === 'IN_PROGRESS' || r.status === 'EVIDENCE_SUBMITTED'
  ).length;

  // Pre-issued = can still be withdrawn or rejected
  const isPreIssued = proposal.status === 'INITIATED'
    || proposal.status === 'UNDER_PROCESSING'
    || proposal.status === 'READY_TO_ISSUE';

  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="bg-background shrink-0">

        {/* Title block */}
        <div className="flex items-start gap-2 px-4 py-3">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {proposal.employerName}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {proposal.proposalId}
              {proposal.lob && <>{' · '}{proposal.lob}</>}
              {proposal.rfqId && <>{' · '}Linked to{' '}<span className="font-medium text-foreground">{proposal.rfqId.toUpperCase()}</span></>}
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-2">
              {/* Stage-aware CTAs */}
              {proposal.status === 'UNDER_PROCESSING' && openReqCount > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs gap-1.5"
                  onClick={() => setTab('overview')}
                >
                  {openReqCount} Requirement{openReqCount !== 1 ? 's' : ''} Open
                  <ChevronRight className="size-3.5" />
                </Button>
              )}
              {(proposal.status === 'READY_TO_ISSUE') && proposal.status !== 'ISSUED' && proposal.status !== 'COMPLETED' && (
                <Button
                  size="sm"
                  className="h-8 text-xs gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white"
                  onClick={() => router.push(`/policy/proposals/${proposalId}/mint`)}
                >
                  <Zap className="size-3.5" />
                  {mintRequest?.status === 'PENDING' ? 'Mint Pending…' : 'Mint & Handoff'}
                </Button>
              )}
              {/* Quiet completion badge replaces the CTA area for settled proposals */}
              {proposal.status === 'COMPLETED' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-stone-100 border border-stone-200 text-[11px] font-medium text-stone-600">
                  <CheckCircle2 className="size-3" />
                  {proposal.completionSummary?.policyRef ?? 'Completed'}
                </span>
              )}
              {proposal.finalPremiumInclGst != null && (
                <span className="text-sm font-semibold text-foreground tabular-nums">
                  {fmtINR(proposal.finalPremiumInclGst)}
                </span>
              )}
              {/* More menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" className="size-9 shrink-0 shadow-sm">
                    <EllipsisVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  {isPreIssued && (
                    <>
                      <DropdownMenuItem className="text-amber-700 focus:text-amber-800 focus:bg-amber-50 text-xs">
                        Withdraw Proposal
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-red-700 focus:text-red-800 focus:bg-red-50 text-xs">
                        Reject Proposal
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  <DropdownMenuItem className="text-xs">View audit log</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>

        {/* Meta row */}
        <div className="flex items-center justify-between px-4 pb-3 gap-4 border-b border-border/40">
          {/* Left: owner + SLA */}
          <div className="flex items-center gap-2">
            {proposal.owner && (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                <User className="size-2.5 text-muted-foreground" />
                <span className="text-muted-foreground">Owner</span>
                <span className="font-medium text-foreground">{proposal.owner}</span>
              </span>
            )}
            {sla && (
              <span className={cn('inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border', 
                sla.cls === 'text-red-600' ? 'border-red-200 bg-red-50' :
                sla.cls === 'text-amber-600' ? 'border-amber-200 bg-amber-50' :
                'border-border/40'
              )}>
                <Clock className={cn('size-2.5', sla.cls)} />
                <span className={cn('font-medium', sla.cls)}>{sla.text}</span>
              </span>
            )}
          </div>

          {/* Right: mint readiness + created date */}
          <div className="flex items-center gap-5">
            {/* Mint readiness pill */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground">Mint</span>
              <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  className={cn('h-full rounded-full transition-all', mintPct === 100 ? 'bg-emerald-500' : 'bg-blue-400')}
                  style={{ width: `${mintPct}%` }}
                />
              </div>
              <span className="text-[10px] font-medium text-foreground tabular-nums">
                {proposal.mintReadiness.closed}/{proposal.mintReadiness.total}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <Calendar className="size-3 text-muted-foreground shrink-0" />
              <span className="text-[10px] text-muted-foreground">Created</span>
              <span className="text-[10px] font-medium text-foreground">{fmtDate(proposal.createdAt)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Tab bar + content + persistent right column ────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* Left: tab bar + scrollable content */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">

          {/* Tab bar */}
          <div className="shrink-0 px-4 pt-3 pb-2 border-b border-border/40">
            <div className="flex items-center gap-1 bg-muted rounded-lg p-1 overflow-x-auto scrollbar-none">
              {TABS.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-all',
                    activeTab === key
                      ? 'bg-background shadow-sm text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Tab content */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        {activeTab === 'overview'     && (
          <>
            {/* Mint rejection banner — shown when last mint request was rejected */}
            {mintRequest?.status === 'REJECTED' && (
              <div className="mb-4 flex items-start gap-3 px-4 py-3 rounded-xl border border-red-200 bg-red-50">
                <XCircle className="size-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-red-800">Mint &amp; Handoff request rejected</p>
                  <p className="text-xs text-red-700 mt-0.5">
                    <span className="font-medium">{mintRequest.checkerName}</span>
                    {mintRequest.rejectionReason && (
                      <> — &ldquo;{mintRequest.rejectionReason}&rdquo;</>
                    )}
                  </p>
                </div>
                <button
                  onClick={() => router.push(`/policy/proposals/${proposalId}/mint`)}
                  className="shrink-0 text-xs text-red-700 font-medium underline underline-offset-2 hover:text-red-900 whitespace-nowrap"
                >
                  Re-submit →
                </button>
              </div>
            )}
          <OverviewTab
            proposal={{
              proposalId:          proposal.proposalId,
              status:              proposal.status,
              mintReadiness:       proposal.mintReadiness,
              memberDrain:         proposal.memberDrain,
              memberDrainIsStalled: proposal.memberDrainIsStalled,
              requirements:        requirements,
              auditLog:            proposal.auditLog ?? [],
              domain:              proposal.domain ?? {
                requirements: { open: 0, total: 0 },
                census:       { priced: 0, total: 0 },
                funds:        { billed: null, received: null },
                documents:    { collected: 0, required: 0 },
                parties:      { signersDesignated: 0, snapshotFrozen: false },
              },
              completionSummary: proposal.completionSummary,
            }}
            onSwitchTab={setTab}
          />
          </>
        )}
        {activeTab === 'snapshot'     && (
          <QuoteSnapshotTab
            snapshotData={proposal.quoteSnapshotTab}
            proposalId={proposal.proposalId}
            onSwitchToRequirements={() => setTab('requirements')}
          />
        )}
        {activeTab === 'config'       && <ConfigTab configData={proposal.configTab} requirements={requirements} proposalId={proposal.proposalId} proposalName={proposal.employerName} />}
        {activeTab === 'requirements' && (
          <RequirementsTab
            requirements={requirements}
            proposalId={proposal.proposalId}
            configData={proposal.configTab}
            documentsData={proposal.documentsTab}
            partiesData={proposal.partiesTab}
          />
        )}
        {/* CensusTab stays mounted across tab switches so the ingest stream
            continues running in the background. CSS-hidden, not unmounted. */}
        <div className={activeTab !== 'census' ? 'hidden' : ''}>
          <CensusTab censusData={proposal.censusTab} proposalId={proposal.proposalId} />
        </div>
        {activeTab === 'funds'        && <FundsTab fundsData={proposal.fundsTab} proposalId={proposal.proposalId} />}
        {activeTab === 'documents'    && (
          <DocumentsTab
            documentsData={proposal.documentsTab}
            proposalId={proposal.proposalId}
            signers={
              proposal.configTab?.proposalConfig?.signers?.length
                ? proposal.configTab.proposalConfig.signers.map(s => ({ id: s.id, name: s.name, role: s.role }))
                : undefined
            }
            onPackClosedChange={setLocalDocsAllClosed}
          />
        )}
        {activeTab === 'parties'      && <PartiesTab partiesData={proposal.partiesTab} configData={proposal.configTab} proposalId={proposal.proposalId} />}
        {activeTab === 'history'      && <HistoryTab historyData={proposal.historyTab} localEntries={localHistoryEntries} />}
          </div>{/* end tab content */}
        </div>{/* end left column */}

        {/* Right: Mint-gate readiness — always visible */}
        <div className="w-72 shrink-0 border-l border-border/40 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 h-[46px] shrink-0 border-b border-border/40">
            <span className="text-sm font-semibold text-foreground">Mint-gate</span>
            <span className={cn(
              'text-xs px-2 py-0.5 rounded-full font-medium',
              proposal.mintReadiness.closed === proposal.mintReadiness.total
                ? 'bg-green-100 text-green-700'
                : 'bg-muted text-muted-foreground',
            )}>
              {proposal.mintReadiness.closed}/{proposal.mintReadiness.total}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto">
            <MintGateChecklist
              requirements={requirements}
              onSwitchTab={setTab}
              compact
            />
          </div>
        </div>

      </div>
    </div>
  );
}
