'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  EllipsisVertical, ArrowLeft, Clock, User, Calendar,
  CheckCircle2, AlertTriangle, XCircle, FileCheck2, Ban,
  CircleDot, Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { OverviewTab, OverviewTabSkeleton } from './overview-tab';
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
  | 'overview'
  | 'config'
  | 'requirements'
  | 'census'
  | 'funds'
  | 'documents'
  | 'parties'
  | 'history';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'overview',      label: 'Overview / Readiness' },
  { key: 'config',        label: 'Proposal Config' },
  { key: 'requirements',  label: 'Requirements' },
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
  const activeTab: TabKey = VALID_TABS.has(tabParam) ? (tabParam as TabKey) : 'overview';

  function setTab(tab: TabKey) {
    const p = new URLSearchParams(searchParams.toString());
    p.set('tab', tab);
    router.replace(`?${p.toString()}`, { scroll: false });
  }

  const [proposal, setProposal] = useState<ProposalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
            <div className="flex items-center gap-1.5">
              <ProposalStatusChip status={proposal.status} />
              {proposal.finalPremiumInclGst != null && (
                <span className="text-sm font-semibold text-foreground tabular-nums">
                  {fmtINR(proposal.finalPremiumInclGst)}
                </span>
              )}
              <Button variant="outline" size="icon" className="size-9 shrink-0 shadow-sm">
                <EllipsisVertical className="size-4" />
              </Button>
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

      {/* ── Tab bar ────────────────────────────────────────────────────────── */}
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

      {/* ── Tab content ────────────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        {activeTab === 'overview'     && (
          <OverviewTab
            proposal={{
              proposalId:          proposal.proposalId,
              status:              proposal.status,
              mintReadiness:       proposal.mintReadiness,
              memberDrain:         proposal.memberDrain,
              memberDrainIsStalled: proposal.memberDrainIsStalled,
              requirements:        proposal.requirements ?? [],
              auditLog:            proposal.auditLog ?? [],
              domain:              proposal.domain ?? {
                requirements: { open: 0, total: 0 },
                census:       { priced: 0, total: 0 },
                funds:        { billed: null, received: null },
                documents:    { collected: 0, required: 0 },
                parties:      { signersDesignated: 0, snapshotFrozen: false },
              },
            }}
            onSwitchTab={setTab}
          />
        )}
        {activeTab === 'config'       && <ConfigTab configData={proposal.configTab} />}
        {activeTab === 'requirements' && (
          <RequirementsTab requirements={proposal.requirements ?? []} />
        )}
        {activeTab === 'census'       && <CensusTab censusData={proposal.censusTab} proposalId={proposal.proposalId} />}
        {activeTab === 'funds'        && <FundsTab fundsData={proposal.fundsTab} />}
        {activeTab === 'documents'    && <DocumentsTab documentsData={proposal.documentsTab} />}
        {activeTab === 'parties'      && <PartiesTab partiesData={proposal.partiesTab} configData={proposal.configTab} />}
        {activeTab === 'history'      && <HistoryTab historyData={proposal.historyTab} />}
      </div>
    </div>
  );
}
