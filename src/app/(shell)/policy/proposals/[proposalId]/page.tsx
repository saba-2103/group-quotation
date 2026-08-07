'use client';

import { useEffect, useState, useMemo, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  EllipsisVertical, ArrowLeft, ArrowRight, Clock, User, Calendar,
  CheckCircle2, AlertTriangle, XCircle, FileCheck2, Ban,
  CircleDot, Loader2, ChevronRight, Zap, Lock, ArrowUpRight, BookOpen,
  Bookmark, LayoutDashboard, Settings2, Users, CreditCard,
  FileText, Building2, History, Receipt, Send, AlertCircle, NotebookPen,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { OverviewTab, OverviewTabSkeleton } from './overview-tab';
import type { RequirementRow, AuditEntry, DomainSummary } from './overview-tab';
import { ProposalSideNav } from './side-nav';
import type { TabKey as SideNavTabKey } from './side-nav';
import type { ConfigTabData, ConsentSection } from './config-tab';
import { ConfigTab, ConsentSectionPanel, useConfigCheckerAction, useConsentDraft, ConfigSummaryPanel, useConfigSummaryState, isConfigSummaryComplete, seedConfigSummaryFromFields } from './config-tab';
import { RequirementsTab } from './requirements-tab';
import { CensusTab } from './census-tab';
import type { CensusTabData } from './census-tab';
import { FundsTab } from './funds-tab';
import type { FundsTabData } from './funds-tab';
import { DocumentsTab } from './documents-tab';
import type { DocumentsTabData } from './documents-tab';
import { PartiesTab, PartyEmailPreview, useLinkedParty } from './parties-tab';
import type { PartiesTabData } from './parties-tab';
import { HistoryTab } from './history-tab';
import type { HistoryTabData } from './history-tab';
import { NotesTab } from './notes-tab';
import { InvoicePreview, InvoiceEditingCol } from './invoice-tab';
import { QuoteSnapshotTab } from './quote-snapshot-tab';
import type { QuoteSnapshotTabData } from './quote-snapshot-tab';
import { MasterPolicyTab } from './master-policy-tab';
import { MembersTab } from './members-tab';
import { useProposalConfigStore } from '@/stores/proposalConfigStore';
import { useWaiverStore } from '@/stores/waiverStore';
import { useDocCollectionStore } from '@/stores/docCollectionStore';
import { usePartyVerifStore } from '@/stores/partyVerifStore';
import { usePricingBypassStore } from '@/stores/pricingBypassStore';
import { useShortfallStore } from '@/stores/shortfallStore';
import { useMintStore } from '@/stores/mintStore';
import { useRole } from '@/hooks/useRole';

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
  INITIATED:        { label: 'Initiated',       Icon: CircleDot,     cls: 'bg-info-subtle text-info-emphasis border-info-border' },
  UNDER_PROCESSING: { label: 'Processing',      Icon: Loader2,       cls: 'bg-info-subtle text-blue-600 border-info-border' },
  READY_TO_ISSUE:   { label: 'Ready to Issue',  Icon: CheckCircle2,  cls: 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border' },
  ISSUED:           { label: 'Issued',          Icon: FileCheck2,    cls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border' },
  COMPLETED:        { label: 'Completed',       Icon: CheckCircle2,  cls: 'bg-success-subtle text-success-emphasis border-success-border' },
  WITHDRAWN:        { label: 'Withdrawn',       Icon: XCircle,       cls: 'bg-muted text-muted-foreground border-border' },
  REJECTED:         { label: 'Rejected',        Icon: XCircle,       cls: 'bg-muted text-muted-foreground border-border' },
  EXPIRED:          { label: 'Expired',         Icon: AlertTriangle, cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border' },
  CANCELLED:        { label: 'Cancelled',       Icon: Ban,           cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border' },
};

function ProposalStatusChip({ status }: { status: ProposalStatus }) {
  const { label, Icon, cls } = STATUS_CONFIG[status];
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-caption font-medium', cls)}>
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
  return { text: `${Math.floor(h / 24)}d left`, cls: 'text-success-alt-emphasis' };
}

// ─── Tabs config ──────────────────────────────────────────────────────────────

type TabKey =
  | 'snapshot'
  | 'overview'
  | 'config'
  | 'declarations'
  | 'requirements'
  | 'census'
  | 'funds'
  | 'documents'
  | 'parties'
  | 'history'
  | 'notes'
  | 'invoice'
  | 'policy'
  | 'members';

const TABS: { key: TabKey; label: string; icon: React.FC<{ className?: string }>; description?: string }[] = [
  { key: 'snapshot',     label: 'Quote Snapshot',  icon: Bookmark        },
  { key: 'overview',     label: 'Overview',         icon: LayoutDashboard },
  { key: 'config',       label: 'Proposal Setup',   icon: Settings2,      description: 'Deal config & signatories' },
  { key: 'census',       label: 'Census & Members', icon: Users,          description: 'Upload & price members'    },
  { key: 'funds',        label: 'Payments',         icon: CreditCard,     description: 'Funds & payments'          },
  { key: 'documents',    label: 'Documents',        icon: FileText,       description: 'Closed / required docs'     },
  { key: 'parties',      label: 'Party Details',    icon: Building2,      description: 'KYC, VAN & parties'        },
  { key: 'history',      label: 'History',          icon: History         },
  { key: 'notes',        label: 'Notes',            icon: NotebookPen     },
  { key: 'invoice',      label: 'Invoice',          icon: Receipt,        description: 'Billing & premium'         },
  { key: 'policy',       label: 'Master Policy',    icon: BookOpen,       description: 'Policy terms & readiness'  },
  { key: 'members',      label: 'Members',           icon: Users,          description: 'Member roster & status'    },
];

// Maps each tab to the requirement typeKey(s) that represent its milestone status
const TAB_REQ_KEYS: Partial<Record<TabKey, string[]>> = {
  config:    ['PROPOSAL_CONFIG'],
  census:    ['CENSUS_PRICING'],
  funds:     ['FUNDS_RECEIPT'],
  documents: ['DOCUMENT_COLLECTION'],
  parties:       [],
};

type MilestoneStatus = 'COMPLETED' | 'IN_PROGRESS' | 'LOCKED' | 'NOT_STARTED';

function deriveMilestone(reqs: RequirementRow[], keys: string[]): MilestoneStatus {
  const matching = reqs.filter((r) => keys.includes(r.typeKey));
  if (matching.length === 0) return 'NOT_STARTED';
  if (matching.every((r) => r.status === 'CLOSED' || r.status === 'WAIVED')) return 'COMPLETED';
  if (matching.some((r) => r.status === 'BLOCKED')) return 'LOCKED';
  if (matching.some((r) => r.status === 'IN_PROGRESS' || r.status === 'CLOSED' || r.status === 'WAIVED')) return 'IN_PROGRESS';
  return 'NOT_STARTED';
}

function MilestoneIndicator({ status }: { status: MilestoneStatus | null }) {
  if (!status) return null;
  if (status === 'COMPLETED')  return <CheckCircle2 className="size-3 shrink-0 text-emerald-500" />;
  if (status === 'IN_PROGRESS') return <Clock className="size-3 shrink-0 text-amber-500" />;
  if (status === 'LOCKED') return <Lock className="size-2.5 shrink-0 text-muted-foreground/40" />;
  return <svg className="size-3 shrink-0 text-muted-foreground/30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round"><circle cx="12" cy="12" r="9" /></svg>;
}

const MILESTONE_ICON_CLS: Record<MilestoneStatus, string> = {
  COMPLETED:   'bg-emerald-100 text-emerald-600',
  IN_PROGRESS: 'bg-amber-100 text-amber-600',
  NOT_STARTED: 'bg-muted/60 text-muted-foreground',
  LOCKED:      'bg-muted/30 text-muted-foreground/40',
};
const MILESTONE_ICON_ACTIVE = 'bg-foreground text-background';

const TAB_GROUPS: { label: string; keys: TabKey[] }[] = [
  { label: 'Dashboard',  keys: ['overview', 'snapshot', 'invoice'] },
  { label: 'Workflow',   keys: ['parties', 'config', 'census', 'funds', 'documents'] },
  { label: 'Issuance',   keys: ['policy', 'members'] },
  { label: 'Others',     keys: ['history', 'notes'] },
];

const VALID_TABS = new Set<string>(TABS.map((t) => t.key));

// ─── Empty tab placeholder ────────────────────────────────────────────────────

function EmptyTab({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full min-h-[40vh] gap-2 text-center">
      <p className="text-body font-medium text-foreground">{label}</p>
      <p className="text-body-sm text-muted-foreground">Content coming soon.</p>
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
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Reset scroll to top on every tab switch
  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  function setTab(tab: TabKey) {
    const p = new URLSearchParams(searchParams.toString());
    p.set('tab', tab);
    router.replace(`?${p.toString()}`, { scroll: false });
  }

  const [proposal, setProposal] = useState<ProposalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showVanEmail, setShowVanEmail] = useState(false);

  // Subscribe to the proposal config store to merge approval status into requirements
  const configStoreItem = useProposalConfigStore((s) =>
    proposal ? s.items[proposal.proposalId] : undefined
  );
  const configSummaryState = useConfigSummaryState(proposal?.proposalId);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  // Consent/declarations draft — drives the Declarations tab milestone
  const consentDraft = useConsentDraft(proposal?.proposalId ?? '');
  // Party link cache — persists across tab switches, used for nav milestone + tab data
  const cachedLinkedParty = useLinkedParty(proposal?.proposalId);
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
  const mintApprove  = useMintStore((s) => s.approve);
  const mintReject   = useMintStore((s) => s.reject);
  const { userId, userName, role } = useRole();
  const isSeniorOps = role === 'SENIOR_OPS';
  const [mintRejectOpen, setMintRejectOpen] = useState(false);
  const [mintRejectReason, setMintRejectReason] = useState('');

  // Re-fetch proposal after mint approval to pick up ISSUED status + policy number
  const refetchProposal = () => {
    if (!proposalId) return;
    // Small delay to let the server-side in-memory store commit the PATCH before reading
    setTimeout(() => {
      fetch(`/api/proposals/${proposalId}`)
        .then(async (res) => { if (res.ok) setProposal(await res.json() as ProposalSummary); })
        .catch(() => {});
    }, 200);
  };
  const handleIssued = () => {
    setProposal(prev => prev ? { ...prev, status: 'ISSUED' } : prev);
    if (proposalId !== 'PRO-2026-0097') {
      refetchProposal();
    }
  };
  // Census phase — drives milestone override
  const [censusPhase, setCensusPhase] = useState<'empty' | 'column-mapping' | 'streaming' | 'populated'>('empty');
  const [configSimulateEntryToken, setConfigSimulateEntryToken] = useState(0);
  // Float remaining after greedy member allocation (set by MasterPolicyTab, consumed by FundsTab)
  const [allocatedFloat, setAllocatedFloat] = useState<number | undefined>(undefined);

  function handleGoToPayments() { setTab('funds'); }
  function handleGoToCensus()   { setTab('census'); }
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
          return localDocsAllClosed
            ? { ...r, status: 'CLOSED' as const }
            : { ...r, status: 'IN_PROGRESS' as const };
        }
        // Fallback for initial render (before DocumentsTab mounts): strict closure only.
        // CLOSED only when every required doc is effectively closed:
        // - approved explicitly, or
        // - auto-approved flow (approvalPolicy='none') with collected/uploaded evidence.
        if (proposal.documentsTab) {
          const localUploads = docUploads[r.id] ?? [];
          const pack  = proposal.documentsTab.requiredPack;
          const docs  = proposal.documentsTab.documents;
          if (pack.length > 0) {
            const allStrictlyClosed = pack.every((item) => {
              const policy = item.approvalPolicy ?? 'senior_ops';
              const seededApproved = item.status === 'APPROVED';
              const hasApprovedDoc = docs.some((d) => d.typeKey === item.typeKey && d.status === 'APPROVED');

              if (seededApproved || hasApprovedDoc) return true;

              if (policy === 'none') {
                const seededCollected = item.status === 'COLLECTED';
                const hasCollectedDoc = docs.some((d) => d.typeKey === item.typeKey && d.status === 'COLLECTED');
                const hasLocalUpload = localUploads.some((u) => u.docTypeKey === item.typeKey);
                return seededCollected || hasCollectedDoc || hasLocalUpload;
              }

              return false;
            });
            return allStrictlyClosed
              ? { ...r, status: 'CLOSED' as const }
              : { ...r, status: 'IN_PROGRESS' as const };
          } else if (localUploads.length > 0) {
            return { ...r, status: 'IN_PROGRESS' as const };
          }
          return { ...r, status: 'IN_PROGRESS' as const };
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
        const data = await res.json() as ProposalSummary;
        setProposal(data);
        // Eagerly seed config summary so the nav shows correct colour without needing ConfigTab to mount
        if (data.configTab?.proposalConfig?.fields) {
          const f = data.configTab.proposalConfig.fields;
          seedConfigSummaryFromFields(data.proposalId, f, f.servicingConfig);
        }
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load.'))
      .finally(() => setLoading(false));
  }, [proposalId]);

  if (loading) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
        <span className="text-body-sm">Loading proposal…</span>
      </div>
    );
  }

  if (error || !proposal) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3 text-center">
        <AlertTriangle className="size-6 text-destructive" />
        <p className="text-body font-medium text-foreground">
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

  // ── Gate statuses (mirrors PolicyGates in overview-tab) ─────────────────
  const _reqByType = new Map(requirements.map(r => [r.typeKey, r]));
  function _gateStatus(typeKey: string): 'CLOSED' | 'WAIVED' | 'IN_PROGRESS' | 'OPEN' | 'BLOCKED' {
    const r = _reqByType.get(typeKey);
    if (!r) return 'OPEN';
    if (r.status === 'CLOSED') return 'CLOSED';
    if (r.status === 'WAIVED') return 'WAIVED';
    if (r.status === 'IN_PROGRESS' || r.status === 'EVIDENCE_SUBMITTED' || r.status === 'APPROVED') return 'IN_PROGRESS';
    if (r.status === 'BLOCKED') return 'BLOCKED';
    return 'OPEN';
  }
  const _billed = proposal.domain?.funds?.billed ?? 0;
  // Derive KYC gate status from domain sub-statuses (mirrors overview-tab PolicyGates)
  const _kycFromReq = _gateStatus('KYC_VERIFICATION');
  const _kycGate = (() => {
    if (_kycFromReq === 'CLOSED' || _kycFromReq === 'WAIVED' || _kycFromReq === 'BLOCKED') return _kycFromReq;
    const p = proposal.domain?.parties;
    const allDone = p?.kycStatus === 'VERIFIED' && p?.sanctionStatus === 'CLEAN' && p?.vanStatus === 'ADDED';
    const anyDone = p?.kycStatus === 'VERIFIED' || p?.sanctionStatus === 'CLEAN' || p?.vanStatus === 'ADDED';
    if (allDone) return 'CLOSED' as const;
    if (anyDone) return 'IN_PROGRESS' as const;
    return _kycFromReq;
  })();
  // Keep metadata row Proposal Setup gate aligned with Overview/left-nav strict completeness.
  const _configGateStrict = configSummaryState && isConfigSummaryComplete(configSummaryState)
    ? 'CLOSED'
    : 'IN_PROGRESS';
  const _gateStatuses = [
    _kycGate,
    _configGateStrict,
    _gateStatus('CENSUS_PRICING'),
    _gateStatus('FUNDS_RECEIPT'),
    _gateStatus('DOCUMENT_COLLECTION'),
  ];
  const _gatesClosed = _gateStatuses.filter(s => s === 'CLOSED' || s === 'WAIVED').length;

  // Open requirements = actionable (not yet closed/cancelled/waived)
  const openReqCount = requirements.filter(
    (r) => r.status === 'OPEN' || r.status === 'IN_PROGRESS' || r.status === 'EVIDENCE_SUBMITTED'
  ).length;

  // Proposal Setup remains amber/in-progress until the full page is complete.
  const configAllComplete = configSummaryState ? isConfigSummaryComplete(configSummaryState) : false;
  const configMilestone = configAllComplete ? 'COMPLETED' : 'IN_PROGRESS';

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
            <h1 className="text-heading-lg font-semibold tracking-tight text-foreground">
              {proposal.employerName}
            </h1>
            <p className="text-body text-muted-foreground mt-0.5">
              {proposal.proposalId}
              {proposal.lob && <>{' · '}{proposal.lob}</>}
              {proposal.rfqId && <>{' · '}Linked to{' '}<span className="font-medium text-foreground">{proposal.rfqId.toUpperCase()}</span></>}
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-2">
              {/* Single Master Policy CTA for all states */}
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-body-sm gap-1.5"
                onClick={() => setTab('policy')}
              >
                Master Policy <ArrowRight className="size-3.5" />
              </Button>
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
                      <DropdownMenuItem className="text-warning-emphasis focus:text-amber-800 focus:bg-warning-subtle text-body-sm">
                        Withdraw Proposal
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive-emphasis focus:text-red-800 focus:bg-destructive-subtle text-body-sm">
                        Reject Proposal
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  <DropdownMenuItem className="text-body-sm">View audit log</DropdownMenuItem>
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
              <span className="inline-flex items-center gap-1 text-caption-sm px-2 py-0.5 rounded-full border border-border/40">
                <User className="size-2.5 text-muted-foreground" />
                <span className="text-muted-foreground">Owner</span>
                <span className="font-medium text-foreground">{proposal.owner}</span>
              </span>
            )}
            {sla && (
              <span className={cn('inline-flex items-center gap-1 text-caption-sm px-2 py-0.5 rounded-full border', 
                sla.cls === 'text-red-600' ? 'border-destructive-border bg-destructive-subtle' :
                sla.cls === 'text-amber-600' ? 'border-warning-border bg-warning-subtle' :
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
            <button
              type="button"
              className="flex items-center gap-2 rounded-md px-1.5 py-0.5 hover:bg-muted/60 transition-colors"
              onClick={() => {
                setTab('overview');
                setTimeout(() => {
                  document.getElementById('requirements-section')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }, 80);
              }}
            >
              <span className="text-caption-sm text-muted-foreground">Requirements for policy issuance</span>
              <div className="flex items-center gap-0.5">
                {_gateStatuses.map((s, i) => (
                  <div
                    key={i}
                    className={cn('w-3 h-1.5 rounded-sm transition-all',
                      s === 'CLOSED' || s === 'WAIVED' ? 'bg-emerald-500'
                      : s === 'IN_PROGRESS'            ? 'bg-amber-400'
                      : s === 'BLOCKED'                ? 'bg-red-400'
                      : 'bg-muted',
                    )}
                  />
                ))}
              </div>
              <span className="text-caption-sm font-medium text-foreground tabular-nums">
                {_gatesClosed}/{_gateStatuses.length}
              </span>
            </button>

            <div className="flex items-center gap-1">
              <Calendar className="size-3 text-muted-foreground shrink-0" />
              <span className="text-caption-sm text-muted-foreground">Created</span>
              <span className="text-caption-sm font-medium text-foreground">{fmtDate(proposal.createdAt)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Left nav + content ─────────────────────────────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* Fixed left milestone nav */}
        <ProposalSideNav
          activeTab={activeTab}
          onTabChange={(key) => setTab(key as SideNavTabKey)}
          requirements={requirements}
          partiesMilestone={(() => {
            const profileComplete = proposal.status !== 'INITIATED' || proposal.proposalId === 'PRO-2026-0147';
            const kycReqId   = proposal.requirements?.find(r => r.typeKey === 'KYC_VERIFICATION')?.id;
            const override   = kycReqId ? partyOverrides[kycReqId] : undefined;
            const kycOk      = (override?.kycStatus      ?? proposal.partiesTab?.mph.kycStatus)      === 'VERIFIED';
            const sanctionOk = (override?.sanctionStatus ?? proposal.partiesTab?.mph.sanctionStatus) === 'CLEAN';
            if (kycOk && sanctionOk) return 'COMPLETED';
            if (kycOk || sanctionOk || profileComplete) return 'IN_PROGRESS';
            return 'NOT_STARTED';
          })()}
          overrides={{
            config: configMilestone,
            census: censusPhase !== 'empty'
              ? (censusPhase === 'populated' && requirements.every(r => !['CENSUS_PRICING'].includes(r.typeKey) || r.status === 'CLOSED' || r.status === 'WAIVED')
                  ? 'COMPLETED' : 'IN_PROGRESS')
              : undefined,
          }}
        />

        {/* Content */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">

          {/* Tab content */}
          {activeTab === 'parties' ? (
            <div className="flex flex-1 min-h-0 overflow-hidden">
              <div className="flex flex-col min-h-0" style={{ flex: showVanEmail ? '0 0 60%' : '1 1 100%', width: showVanEmail ? '60%' : '100%' }}>
                <PartiesTab
                  partiesData={proposal.partiesTab}
                  configData={proposal.configTab}
                  proposalId={proposal.proposalId}
                  employerName={proposal.employerName}
                  quoteSnapshot={proposal.quoteSnapshotTab ? {
                    quoteId: proposal.quoteSnapshotTab.quoteId,
                    quoteVersionId: proposal.quoteSnapshotTab.quoteVersionId,
                    handoffAt: proposal.quoteSnapshotTab.handoffAt,
                    broker: proposal.quoteSnapshotTab.broker,
                    intermediaries: proposal.quoteSnapshotTab.intermediaries,
                    subsidiaries: proposal.quoteSnapshotTab.subsidiaries,
                    locations: proposal.quoteSnapshotTab.locations,
                    insurer: proposal.quoteSnapshotTab.insurer,
                    tpa: proposal.quoteSnapshotTab.tpa,
                    productName: proposal.quoteSnapshotTab.productName,
                    salesRM: proposal.quoteSnapshotTab.salesRM,
                    servicingRM: proposal.quoteSnapshotTab.servicingRM,
                  } : undefined}
                  onShowVanEmail={() => setShowVanEmail(true)}
                  kycRequirementId={requirements.find(r => r.typeKey === 'KYC_VERIFICATION')?.id}
                />
              </div>
              {proposal.partiesTab?.van && showVanEmail && (
                <div className="shrink-0 border-l border-border/40 bg-muted/5 overflow-hidden flex flex-col" style={{ flex: '0 0 40%', width: '40%' }}>
                  <PartyEmailPreview mph={proposal.partiesTab.mph} van={proposal.partiesTab.van} onClose={() => setShowVanEmail(false)} />
                </div>
              )}
            </div>
          ) : activeTab === 'invoice' ? (
            <div className="flex flex-1 min-h-0 overflow-hidden">
              <InvoiceEditingCol
                proposalId={proposal.proposalId}
                partyLinked={!!proposal.partiesTab || !!cachedLinkedParty}
                quoteSnapshot={proposal.quoteSnapshotTab ? {
                  quoteId:        proposal.quoteSnapshotTab.quoteId,
                  quoteVersionId: proposal.quoteSnapshotTab.quoteVersionId,
                  quotedPremium:  proposal.quoteSnapshotTab.quotedPremium,
                  quotedLives:    proposal.quoteSnapshotTab.quotedLives ?? proposal.quoteSnapshotTab.aggregateLives,
                } : undefined}
                census={proposal.domain?.census?.priced ? {
                  priced: proposal.domain.census.priced,
                  total:  proposal.domain.census.total,
                } : undefined}
                billedAmount={proposal.fundsTab?.billedAmount}
                receivedAmount={proposal.fundsTab?.legs
                  ?.filter((l: { status: string }) => l.status === 'REALIZED' || l.status === 'PARTIAL')
                  ?.reduce((s: number, l: { collectedAmount?: number }) => s + (l.collectedAmount ?? 0), 0)}
                floatBalance={proposal.fundsTab?.floatBalance}
                mph={proposal.partiesTab?.mph ? {
                  companyName:       proposal.partiesTab.mph.companyName,
                  gstin:             proposal.partiesTab.mph.gstin,
                  registeredAddress: proposal.partiesTab.mph.registeredAddress,
                } : undefined}
                van={proposal.partiesTab?.van ? {
                  primary: {
                    bankName:         proposal.partiesTab.van.primary.bankName,
                    accountName:      proposal.partiesTab.van.primary.accountName,
                    virtualAccountNo: proposal.partiesTab.van.primary.virtualAccountNo,
                    ifsc:             proposal.partiesTab.van.primary.ifsc,
                  },
                } : undefined}
                onGoToParties={() => setTab('parties')}
                onGoToCensus={() => setTab('census')}
              />
              <InvoicePreview
                proposalId={proposal.proposalId}
                employerName={proposal.employerName}
                premium={proposal.finalPremiumInclGst}
                billedAmount={proposal.fundsTab?.billedAmount}
                inceptionDate={proposal.createdAt}
                mph={proposal.partiesTab?.mph ? {
                  companyName:       proposal.partiesTab.mph.companyName,
                  gstin:             proposal.partiesTab.mph.gstin,
                  pan:               proposal.partiesTab.mph.pan,
                  registeredAddress: proposal.partiesTab.mph.registeredAddress,
                } : undefined}
                van={proposal.partiesTab?.van ? {
                  primary: {
                    bankName:         proposal.partiesTab.van.primary.bankName,
                    accountName:      proposal.partiesTab.van.primary.accountName,
                    virtualAccountNo: proposal.partiesTab.van.primary.virtualAccountNo,
                    ifsc:             proposal.partiesTab.van.primary.ifsc,
                  },
                } : undefined}
              />
            </div>
          ) : activeTab === 'funds' ? (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <FundsTab
                fundsData={proposal.fundsTab}
                proposalId={proposal.proposalId}
                clientName={proposal.partiesTab?.mph?.companyName ?? proposal.employerName}
                partyRef={proposal.partiesTab?.mph?.partyRef}
                floatOverride={allocatedFloat}
                censusTabData={proposal.censusTab}
              />
            </div>
          ) : activeTab === 'history' ? (
            <HistoryTab historyData={proposal.historyTab} localEntries={localHistoryEntries} />
          ) : activeTab === 'notes' ? (
            <NotesTab proposalId={proposal.proposalId} />
          ) : activeTab === 'policy' ? (
            <MasterPolicyTab
              proposalId={proposal.proposalId}
              employerName={proposal.employerName}
              status={proposal.status}
              policyStartDate={configSummaryState?.effectiveDate ?? proposal.configTab?.proposalConfig.fields?.effectiveDate}
              schemeType={proposal.schemeType}
              lob={proposal.lob}
              mintReadiness={proposal.mintReadiness}
              requirements={requirements.map((r) =>
                r.typeKey === 'PROPOSAL_CONFIG'
                  ? { ...r, status: (configAllComplete ? 'CLOSED' : 'IN_PROGRESS') as RequirementRow['status'] }
                  : r,
              )}
              configTab={proposal.configTab}
              fundsTab={proposal.fundsTab}
              documentsTab={proposal.documentsTab}
              partiesTab={proposal.partiesTab}
              quoteSnapshotTab={proposal.quoteSnapshotTab as any}
              census={proposal.domain?.census}
              censusTab={proposal.censusTab}
              completionSummary={proposal.completionSummary ? {
                policyRef: proposal.completionSummary.policyRef,
                completedAt: proposal.completionSummary.completedAt,
              } : undefined}
              onGoToCensus={() => setTab('census')}
              onGoToMembers={() => setTab('members')}
              onIssued={handleIssued}
              onAllocationChange={(v) => setAllocatedFloat(v)}
            />
          ) : activeTab === 'members' ? (
            <MembersTab
              censusTab={proposal.censusTab}
              proposalId={proposal.proposalId}
              onGoToCensus={() => setTab('census')}
              onGoToPolicy={() => setTab('policy')}
              censusReady={requirements.some(r => r.typeKey === 'CENSUS_PRICING' && (r.status === 'CLOSED' || r.status === 'WAIVED'))}
              isPolicyIssued={proposal.status === 'ISSUED' || proposal.status === 'COMPLETED'}
            />
          ) : activeTab === 'config' ? (
            <div className="flex flex-1 min-h-0 overflow-hidden">
              <div className="flex flex-col flex-1 min-h-0">
                {/* Fixed header */}
                <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
                  <p className="text-body font-semibold text-foreground">Proposal Setup</p>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-body-sm"
                    onClick={() => setConfigSimulateEntryToken((n) => n + 1)}
                  >
                    Simulate Entry
                  </Button>
                </div>
                {/* Scrollable content */}
                <div ref={scrollContainerRef} className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
                  <ConfigTab
                    configData={proposal.configTab}
                    requirements={requirements}
                    proposalId={proposal.proposalId}
                    proposalName={proposal.employerName}
                    hideHeader
                    simulateEntryToken={configSimulateEntryToken}
                  />
                </div>
              </div>
              <ConfigSummaryPanel proposalId={proposal.proposalId} proposalName={proposal.employerName} />
            </div>
          ) : (
          <>
          {/* Shared scroll container — hidden when census is active */}
          <div
            ref={scrollContainerRef}
            className={`flex-1 min-h-0 overflow-y-auto${activeTab === 'documents' ? '' : ' px-4 py-4'}${activeTab === 'census' ? ' hidden' : ''}`}
          >
        {activeTab === 'overview'     && (
          <>
            {/* Mint rejection banner — shown when last mint request was rejected */}
            {mintRequest?.status === 'REJECTED' && (
              <div className="mb-4 flex items-start gap-3 px-4 py-3 rounded-xl border border-destructive-border bg-destructive-subtle">
                <XCircle className="size-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-body font-semibold text-red-800">Mint &amp; Handoff request rejected</p>
                  <p className="text-body-sm text-destructive-emphasis mt-0.5">
                    <span className="font-medium">{mintRequest.checkerName}</span>
                    {mintRequest.rejectionReason && (
                      <> — &ldquo;{mintRequest.rejectionReason}&rdquo;</>
                    )}
                  </p>
                </div>
                <button
                  onClick={() => router.push(`/policy/proposals/${proposalId}/mint`)}
                  className="shrink-0 text-body-sm text-destructive-emphasis font-medium underline underline-offset-2 hover:text-red-900 whitespace-nowrap"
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
              requirements:        requirements.map((r) =>
                r.typeKey === 'PROPOSAL_CONFIG'
                  ? { ...r, status: (configAllComplete ? 'CLOSED' : 'IN_PROGRESS') as RequirementRow['status'] }
                  : r,
              ),
              auditLog:            proposal.auditLog ?? [],
              domain: {
                ...(proposal.domain ?? {
                  requirements: { open: 0, total: 0 },
                  census:       { priced: 0, total: 0 },
                  funds:        { billed: null, received: null },
                  documents:    { collected: 0, required: 0 },
                  parties:      { signersDesignated: 0, snapshotFrozen: false },
                }),
                funds: {
                  billed:       proposal.domain?.funds.billed  ?? null,
                  received:     proposal.domain?.funds.received ?? null,
                  floatBalance: proposal.fundsTab?.floatBalance,
                },
                deal: {
                  schemeFamily:  proposal.quoteSnapshotTab?.schemeFamily ?? '—',
                  planCount:     proposal.quoteSnapshotTab?.planTerms.length ?? 0,
                  configLocked:  proposal.configTab?.proposalConfig.snapshotFrozen ?? false,
                  consentSigned: proposal.configTab?.consent.esign?.status === 'SIGNED',
                },
              },
              completionSummary: proposal.completionSummary,
              quoteId: proposal.quoteSnapshotTab?.quoteId,
              quoteSnapshot: proposal.quoteSnapshotTab ? {
                versionId:     proposal.quoteSnapshotTab.quoteVersionId,
                lives:         proposal.quoteSnapshotTab.aggregateLives,
                planCount:     proposal.quoteSnapshotTab.planTerms.length,
                quotedPremium: proposal.quoteSnapshotTab.quotedPremium,
              } : undefined,
              documentsTab: proposal.documentsTab,
              employerName: proposal.partiesTab?.mph?.companyName ?? proposal.employerName,
              policyPeriod: proposal.quoteSnapshotTab?.policyPeriod,
              broker: proposal.quoteSnapshotTab?.broker,
            }}
            onSwitchTab={setTab}
            onEntryPaymentFirst={handleGoToPayments}
            onEntryCensusFirst={handleGoToCensus}

          />
          </>
        )}
        {activeTab === 'snapshot'     && (
          <QuoteSnapshotTab
            snapshotData={proposal.quoteSnapshotTab}
            proposalId={proposal.proposalId}
            clientName={proposal.partiesTab?.mph?.companyName}
            onSwitchToRequirements={() => setTab('requirements')}
          />
        )}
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
        {activeTab === 'parties'      && <PartiesTab partiesData={proposal.partiesTab} configData={proposal.configTab} proposalId={proposal.proposalId} employerName={proposal.employerName} quoteSnapshot={proposal.quoteSnapshotTab ? { quoteId: proposal.quoteSnapshotTab.quoteId, quoteVersionId: proposal.quoteSnapshotTab.quoteVersionId, handoffAt: proposal.quoteSnapshotTab.handoffAt, broker: proposal.quoteSnapshotTab.broker, intermediaries: proposal.quoteSnapshotTab.intermediaries, subsidiaries: proposal.quoteSnapshotTab.subsidiaries, locations: proposal.quoteSnapshotTab.locations, insurer: proposal.quoteSnapshotTab.insurer, tpa: proposal.quoteSnapshotTab.tpa, productName: proposal.quoteSnapshotTab.productName } : undefined} onGoToConfig={() => setTab('config')} kycRequirementId={requirements.find(r => r.typeKey === 'KYC_VERIFICATION')?.id} proposalStatus={proposal.status} />}
          </div>
          {/* Census — stays mounted, own fixed-header layout, CSS-hidden when not active */}
          <div className={`flex-1 min-h-0 flex flex-col${activeTab !== 'census' ? ' hidden' : ''}`}>
            <CensusTab censusData={proposal.censusTab} proposalId={proposal.proposalId} quoteSnapshot={proposal.quoteSnapshotTab ? { quoteCensusFile: (proposal.quoteSnapshotTab as { quoteCensusFile?: { fileName: string; rowCount: number; uploadedAt: string; uploadedBy: string } }).quoteCensusFile } : undefined} onPhaseChange={setCensusPhase} />
          </div>
          </>
          )}{/* end tab content */}

          {/* ── Workflow footer nav ─────────────────────────────────────────── */}
          {(() => {
            const WORKFLOW_TABS: TabKey[] = ['parties', 'config', 'census', 'funds', 'documents'];
            const wIdx = WORKFLOW_TABS.indexOf(activeTab as TabKey);
            if (wIdx === -1) return null;
            const prevTab = wIdx > 0 ? WORKFLOW_TABS[wIdx - 1] : null;
            const nextTab = wIdx < WORKFLOW_TABS.length - 1 ? WORKFLOW_TABS[wIdx + 1] : null;
            const prevLabel = TABS.find(t => t.key === prevTab)?.label;
            const nextLabel = TABS.find(t => t.key === nextTab)?.label;
            return (
              <div className="shrink-0 bg-background border-t border-border/40 px-4 py-2.5 flex items-center justify-between">
                <div>
                  {prevTab && (
                    <Button variant="secondary" size="sm" onClick={() => setTab(prevTab)} className="gap-1.5">
                      <ArrowLeft className="size-3.5" />
                      {prevLabel}
                    </Button>
                  )}
                </div>
                <div>
                  {nextTab && (
                    <Button variant="secondary" size="sm" onClick={() => setTab(nextTab)} className="gap-1.5">
                      {nextLabel}
                      <ArrowRight className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })()}
        </div>{/* end left column */}


      </div>
    </div>
  );
}
