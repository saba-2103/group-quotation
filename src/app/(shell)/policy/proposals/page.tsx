'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  RefreshCw, Search, AlertCircle, AlertTriangle, Clock,
  XCircle, CheckCircle2, FileCheck2, Ban, CircleDot,
  Loader2, ChevronLeft, ChevronRight, ChevronsUpDown,
  ArrowUp, ArrowDown, Archive,
  LayoutList, FilePlus, FileText, FileX2, Columns3, FolderOpen,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/layout/PageHeader';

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
  brokerName?: string;
  finalPremiumInclGst?: number;
  createdAt: string;
}

// ─── Status config ─────────────────────────────────────────────────────────────

const IN_FLIGHT = new Set<ProposalStatus>(['INITIATED', 'UNDER_PROCESSING', 'READY_TO_ISSUE', 'ISSUED']);
const TERMINAL_VOID_RED = new Set<ProposalStatus>(['EXPIRED', 'CANCELLED']);
const TERMINAL_VOID_GREY = new Set<ProposalStatus>(['WITHDRAWN', 'REJECTED']);

type StatusConfig = {
  label: string;
  Icon: React.FC<{ className?: string }>;
  cls: string;
};

const STATUS_CONFIG: Record<ProposalStatus, StatusConfig> = {
  INITIATED:        { label: 'Initiated',       Icon: CircleDot,    cls: 'bg-info-subtle text-info-emphasis border-info-border'           },
  UNDER_PROCESSING: { label: 'Processing',      Icon: Loader2,      cls: 'bg-warning-subtle text-warning-emphasis border-warning-border'           },
  READY_TO_ISSUE:   { label: 'Ready to Issue',  Icon: CheckCircle2, cls: 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border'  },
  ISSUED:           { label: 'Issued',          Icon: FileCheck2,   cls: 'bg-emerald-600 text-white border-emerald-700'           },
  COMPLETED:        { label: 'Completed',       Icon: Archive,      cls: 'bg-emerald-600 text-white border-emerald-700'           },
  WITHDRAWN:        { label: 'Withdrawn',       Icon: XCircle,      cls: 'bg-muted text-muted-foreground border-border'        },
  REJECTED:         { label: 'Rejected',        Icon: XCircle,      cls: 'bg-muted text-muted-foreground border-border'        },
  EXPIRED:          { label: 'Expired',         Icon: AlertTriangle,cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'               },
  CANCELLED:        { label: 'Cancelled',       Icon: Ban,          cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'               },
};

const ALL_STATUSES: ProposalStatus[] = [
  'INITIATED', 'UNDER_PROCESSING', 'READY_TO_ISSUE', 'ISSUED',
  'COMPLETED', 'WITHDRAWN', 'REJECTED', 'EXPIRED', 'CANCELLED',
];

function ProposalStatusChip({ status }: { status: ProposalStatus }) {
  const { label, Icon, cls } = STATUS_CONFIG[status];
  return (
    <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-caption-sm font-medium whitespace-nowrap', cls)}>
      <Icon className="size-2.5 shrink-0" />
      {label}
    </span>
  );
}

// ─── Row-border colour ────────────────────────────────────────────────────────

function rowBorderCls(p: ProposalSummary): string {
  if (p.status === 'COMPLETED')              return 'border-l-stone-300';
  if (TERMINAL_VOID_RED.has(p.status))       return 'border-l-red-400';
  if (TERMINAL_VOID_GREY.has(p.status))      return 'border-l-zinc-300';
  // In-flight: amber if SLA overdue or ≤48h
  if (p.slaDate && new Date(p.slaDate).getTime() - Date.now() < 48 * 3_600_000) return 'border-l-amber-400';
  return 'border-l-blue-500';
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isExpiring(p: ProposalSummary): boolean {
  if (!p.slaDate) return false;
  return new Date(p.slaDate).getTime() - Date.now() < 48 * 3_600_000;
}

function fmtSla(iso: string): { text: string; cls: string } {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms < 0) {
    const h = Math.abs(Math.floor(ms / 3_600_000));
    const d = Math.floor(h / 24);
    return { text: d > 0 ? `${d}d ${h % 24}h overdue` : `${h}h overdue`, cls: 'text-red-600' };
  }
  const h = ms / 3_600_000;
  if (h < 48) return { text: `${Math.floor(h)}h`, cls: 'text-amber-600' };
  const d = Math.floor(h / 24);
  return { text: `${d}d ${Math.floor(h % 24)}h`, cls: 'text-success-alt-emphasis' };
}

// ─── Tab / filter types ───────────────────────────────────────────────────────

type TabFilter = 'ALL' | 'NEW' | 'ACTIVE' | 'ISSUED' | 'TERMINATED';

const TAB_STATUSES: Record<TabFilter, Set<ProposalStatus> | null> = {
  ALL:        null,
  NEW:        new Set(['INITIATED']),
  ACTIVE:     new Set(['UNDER_PROCESSING', 'READY_TO_ISSUE']),
  ISSUED:     new Set(['ISSUED', 'COMPLETED']),
  TERMINATED: new Set(['WITHDRAWN', 'REJECTED', 'EXPIRED', 'CANCELLED']),
};

const TABS: { value: TabFilter; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { value: 'ALL',        label: 'All',        Icon: LayoutList  },
  { value: 'NEW',        label: 'New',        Icon: FilePlus    },
  { value: 'ACTIVE',     label: 'Active',     Icon: FileText    },
  { value: 'ISSUED',     label: 'Issued',     Icon: FileCheck2  },
  { value: 'TERMINATED', label: 'Terminated', Icon: FileX2      },
];

type SortCol = 'proposalId' | 'employer' | 'slaDate' | 'mintReadiness';
type SortDir = 'asc' | 'desc';
const PAGE_SIZES = [50, 100, 200] as const;
type PageSize = typeof PAGE_SIZES[number];

// ─── ColHead helper (defined outside to avoid re-creation) ───────────────────

function ColHead({
  col, label, sortCol, sortDir, onSort,
}: {
  col: SortCol; label: string;
  sortCol: SortCol | null; sortDir: SortDir;
  onSort: (c: SortCol) => void;
}) {
  return (
    <button onClick={() => onSort(col)} className="flex items-center gap-1.5 px-2 py-2 text-body font-medium text-foreground whitespace-nowrap w-full transition-colors justify-start">
      <span>{label}</span>
      <ChevronsUpDown className="size-3.5 shrink-0 opacity-40" />
    </button>
  );
}

function PlainHead({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center px-2 py-2 text-body font-medium text-foreground whitespace-nowrap">{children}</div>;
}

// ─── Kanban board ────────────────────────────────────────────────────────────

interface KanbanColDef {
  id: string;
  label: string;
  statuses: Set<ProposalStatus>;
  headerCls: string;
  countCls: string;
  bgCls: string;
  muted?: boolean;
}

const KANBAN_COLS: KanbanColDef[] = [
  {
    id: 'new', label: 'New',
    statuses: new Set(['INITIATED']),
    headerCls: 'text-info-emphasis', countCls: 'bg-blue-100 text-info-emphasis',
    bgCls: 'bg-muted/10',
  },
  {
    id: 'active', label: 'Active',
    statuses: new Set(['UNDER_PROCESSING']),
    headerCls: 'text-warning-emphasis', countCls: 'bg-amber-100 text-warning-emphasis',
    bgCls: 'bg-muted/10',
  },
  {
    id: 'ready', label: 'Ready to Issue',
    statuses: new Set(['READY_TO_ISSUE']),
    headerCls: 'text-success-alt-emphasis', countCls: 'bg-emerald-100 text-success-alt-emphasis',
    bgCls: 'bg-muted/10',
  },
  {
    id: 'issued', label: 'Issued',
    statuses: new Set(['ISSUED', 'COMPLETED']),
    headerCls: 'text-accent-2-emphasis', countCls: 'bg-teal-100 text-accent-2-emphasis',
    bgCls: 'bg-muted/10',
  },
  {
    id: 'terminated', label: 'Terminated',
    statuses: new Set(['WITHDRAWN', 'REJECTED', 'EXPIRED', 'CANCELLED']),
    headerCls: 'text-muted-foreground', countCls: 'bg-muted text-muted-foreground',
    bgCls: 'bg-muted/5',
    muted: true,
  },
];

function ProposalKanbanBoard({ proposals, router }: { proposals: ProposalSummary[]; router: ReturnType<typeof useRouter> }) {
  return (
    <div className="h-full overflow-x-auto">
      <div className="flex gap-3 h-full px-4 pb-4" style={{ minWidth: `${KANBAN_COLS.length * 260}px` }}>
        {KANBAN_COLS.map((col) => {
          const cards = proposals.filter(p => col.statuses.has(p.status));
          return (
            <div key={col.id} className={cn('flex flex-col flex-1 min-w-[245px] rounded-2xl border border-border/40 overflow-hidden', col.bgCls, col.muted && 'opacity-70')}>
              <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-black/5">
                <span className={cn('text-body font-semibold', col.headerCls)}>{col.label}</span>
                <span className={cn('text-caption font-bold px-2 py-0.5 rounded-full', col.countCls)}>{cards.length}</span>
              </div>
              <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2.5">
                {cards.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <FolderOpen className="size-5 text-muted-foreground/30 mb-2" />
                    <p className="text-body-sm text-muted-foreground/50">No proposals</p>
                  </div>
                ) : (
                  cards.map((p) => {
                    const mintPct = p.mintReadiness.total > 0
                      ? Math.round((p.mintReadiness.closed / p.mintReadiness.total) * 100) : 0;
                    const sla = p.slaDate ? fmtSla(p.slaDate) : null;
                    return (
                      <div
                        key={p.proposalId}
                        onClick={() => router.push(`/policy/proposals/${p.proposalId}`)}
                        className="cursor-pointer rounded-xl border border-border/40 bg-background p-3 flex flex-col gap-2 hover:shadow-sm transition-shadow"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-body font-medium leading-tight line-clamp-2">{p.employerName}</p>
                            {p.brokerName && <p className="text-body-sm text-muted-foreground mt-0.5 truncate">{p.brokerName}</p>}
                          </div>
                          <ProposalStatusChip status={p.status} />
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-0.5">
                            {Array.from({ length: p.mintReadiness.total }).map((_, i) => (
                              <div key={i} className={cn('w-3 h-1.5 rounded-sm', i < p.mintReadiness.closed
                                ? (mintPct === 100 ? 'bg-emerald-500' : 'bg-amber-400')
                                : 'bg-muted'
                              )} />
                            ))}
                            <span className="text-caption-sm font-medium text-muted-foreground ml-1 tabular-nums">{p.mintReadiness.total > 0 ? `${p.mintReadiness.closed}/${p.mintReadiness.total}` : '—'}</span>
                          </div>
                          {sla && (
                            <span className={cn('inline-flex items-center gap-1 text-caption-sm', sla.cls)}>
                              <Clock className="size-3 shrink-0" />{sla.text}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const CURRENT_USER = 'Priya Mehta'; // would come from useRole() in production

export default function ProposalsPage() {
  const router = useRouter();

  const [proposals, setProposals] = useState<ProposalSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<TabFilter>('ALL');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProposalStatus | 'ALL'>('ALL');
  const [lobFilter, setLobFilter] = useState<'ALL' | 'GTL' | 'GCL' | 'GH' | 'AFFINITY'>('ALL');
  const [assignedToMe, setAssignedToMe] = useState(false);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(50);
  const [sortCol, setSortCol] = useState<SortCol | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/proposals');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setProposals(await res.json() as ProposalSummary[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load proposals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function handleSort(col: SortCol) {
    if (sortCol === col) {
      if (sortDir === 'desc') setSortDir('asc');
      else { setSortCol(null); setSortDir('desc'); }
    } else { setSortCol(col); setSortDir('desc'); }
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return proposals.filter((p) => {
      if (q && !p.proposalId.toLowerCase().includes(q) && !p.employerName.toLowerCase().includes(q)) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (lobFilter !== 'ALL' && p.lob !== lobFilter) return false;
      if (assignedToMe && p.owner !== CURRENT_USER) return false;
            const allowed = TAB_STATUSES[tab];
      if (allowed && !allowed.has(p.status)) return false;
      return true;
    });
  }, [proposals, search, statusFilter, lobFilter, assignedToMe, tab]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    const dir = sortDir === 'desc' ? -1 : 1;
    if (!sortCol) return arr.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return arr.sort((a, b) => {
      let cmp = 0;
      if (sortCol === 'proposalId')    cmp = a.proposalId.localeCompare(b.proposalId);
      else if (sortCol === 'employer') cmp = a.employerName.localeCompare(b.employerName);
      else if (sortCol === 'slaDate') {
        cmp = (a.slaDate ? new Date(a.slaDate).getTime() : Infinity) -
              (b.slaDate ? new Date(b.slaDate).getTime() : Infinity);
      } else if (sortCol === 'mintReadiness') {
        const ap = a.mintReadiness.total ? a.mintReadiness.closed / a.mintReadiness.total : 0;
        const bp = b.mintReadiness.total ? b.mintReadiness.closed / b.mintReadiness.total : 0;
        cmp = ap - bp;
      }
      return cmp * dir;
    });
  }, [filtered, sortCol, sortDir]);

  useEffect(() => { setPage(1); }, [search, tab, statusFilter, lobFilter, assignedToMe, sortCol]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const paged = sorted.slice((page - 1) * pageSize, page * pageSize);

  // Summary strip
  const needsActionCount  = useMemo(() => proposals.filter((p) => IN_FLIGHT.has(p.status)).length, [proposals]);
  const expiringCount     = useMemo(() => proposals.filter(isExpiring).length, [proposals]);
  const mintReadyCount    = useMemo(() => proposals.filter((p) => IN_FLIGHT.has(p.status) && p.mintReadiness.closed === p.mintReadiness.total && p.mintReadiness.total > 0).length, [proposals]);

  function pageBtns(cur: number, tot: number): (number | '…')[] {
    if (tot <= 7) return Array.from({ length: tot }, (_, i) => i + 1);
    const out: (number | '…')[] = [1];
    if (cur > 3) out.push('…');
    for (let p = Math.max(2, cur - 1); p <= Math.min(tot - 1, cur + 1); p++) out.push(p);
    if (cur < tot - 2) out.push('…');
    out.push(tot);
    return out;
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="shrink-0 border-b border-border/40">
        <PageHeader
          title="Proposals"
          subtitle={loading ? undefined : `Quotes handed off for minting · ${proposals.length} proposal${proposals.length !== 1 ? 's' : ''} active`}
          actions={
            <Button size="sm" variant="outline" onClick={load} disabled={loading} className="gap-1.5">
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          }
        />

        {/* Tab bar */}
        <div className="flex items-center justify-between px-4 pb-3">
          <div className="flex items-center bg-muted rounded-xl p-1">
            {TABS.map(({ value, label, Icon }) => {
              const allowed = TAB_STATUSES[value];
              const count = allowed ? proposals.filter(p => allowed.has(p.status)).length : proposals.length;
              return (
                <button
                  key={value}
                  onClick={() => setTab(value)}
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-body font-medium transition-all whitespace-nowrap',
                    tab === value ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="size-4" />
                  {label}
                  <span className="text-caption-sm font-semibold bg-muted text-muted-foreground rounded-full px-1.5 leading-4">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Search / Filter row ────────────────────────────────────────────── */}
      <div className="shrink-0 flex items-center gap-2 px-4 py-2">
        <div className="relative w-80">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search proposal, company…"
            className="pl-8 h-8 text-body-sm"
          />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as ProposalStatus | 'ALL')}>
            <SelectTrigger className="w-40 h-8 text-body-sm">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" className="text-body-sm">All statuses</SelectItem>
              {ALL_STATUSES.map((s) => (
                <SelectItem key={s} value={s} className="text-body-sm">{STATUS_CONFIG[s].label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={lobFilter} onValueChange={(v) => setLobFilter(v as typeof lobFilter)}>
            <SelectTrigger className="w-28 h-8 text-body-sm">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL"      className="text-body-sm">All types</SelectItem>
              <SelectItem value="GTL"      className="text-body-sm">GTL</SelectItem>
              <SelectItem value="GCL"      className="text-body-sm">GCL</SelectItem>
              <SelectItem value="GH"       className="text-body-sm">GH</SelectItem>
              <SelectItem value="AFFINITY" className="text-body-sm">Affinity</SelectItem>
            </SelectContent>
          </Select>

          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as 'list' | 'kanban')}>
            <TabsList variant="default">
              <TabsTrigger value="list" variant="default" className="w-8 px-0" title="List view">
                <LayoutList className="size-4" />
              </TabsTrigger>
              <TabsTrigger value="kanban" variant="default" className="w-8 px-0" title="Kanban view">
                <Columns3 className="size-4" />
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

      </div>

      {/* ── Error banner ──────────────────────────────────────────────────── */}
      {error && (
        <div className="shrink-0 mx-4 mt-2 flex items-center gap-2 px-3 py-2 rounded-lg border border-destructive/30 bg-destructive/5 text-body-sm text-destructive">
          <AlertCircle className="size-3.5 shrink-0" />
          <span>{error}</span>
          <button onClick={load} className="ml-auto underline font-medium">Retry</button>
        </div>
      )}

      {/* ── Kanban view ───────────────────────────────────────────────── */}
      {!loading && viewMode === 'kanban' && (
        <div className="flex-1 min-h-0 overflow-hidden pt-2">
          <ProposalKanbanBoard proposals={filtered} router={router} />
        </div>
      )}

      {/* ── Table card (list view) ───────────────────────────────────────── */}
      {viewMode === 'list' && (
      <div className="flex-1 min-h-0 overflow-hidden px-4 pb-4">
        <div className="h-full flex flex-col rounded-2xl border border-border/20 bg-background overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
          {loading ? (
            <div className="flex-1 overflow-auto px-4 pt-3 flex flex-col gap-1">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full rounded-lg" />
              ))}
            </div>
          ) : paged.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center px-4">
              {proposals.length === 0 ? (
                <>
                  <p className="text-body font-medium text-foreground">No proposals yet</p>
                  <p className="text-body-sm text-muted-foreground max-w-sm">
                    Proposals arrive automatically when a quote version is handed off from Quotation.
                  </p>
                </>
              ) : (
                <p className="text-body text-muted-foreground">No proposals match the current filters.</p>
              )}
            </div>
          ) : (
            <>
              <div className="flex-1 min-h-0 overflow-x-auto">
                <div className="flex flex-col h-full" style={{ minWidth: 900 }}>

                  {/* Header row */}
                  <div className="shrink-0 flex items-center bg-muted/30 border-b border-border/20 pl-2 pr-2">
                    <div className="min-w-[180px] flex-[3]">
                      <ColHead col="employer" label="Company" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    </div>
                    <div className="min-w-[148px] flex-[2]">
                      <ColHead col="proposalId" label="Proposal #" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    </div>
                    <div className="min-w-[80px] flex-1">
                      <PlainHead>Type</PlainHead>
                    </div>
                    <div className="min-w-[150px] flex-[2]">
                      <PlainHead>Status</PlainHead>
                    </div>
                    <div className="min-w-[180px] flex-[2]">
                      <ColHead col="mintReadiness" label="Mint Readiness" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    </div>
                    <div className="min-w-[120px] flex-1">
                      <ColHead col="slaDate" label="SLA / TTL" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    </div>
                  </div>

                  {/* Body rows */}
                  <div className="flex-1 min-h-0 overflow-y-auto">
                    {paged.map((p) => {
                      const sla    = p.slaDate ? fmtSla(p.slaDate) : null;
                      const mintPct = p.mintReadiness.total > 0
                        ? Math.round((p.mintReadiness.closed / p.mintReadiness.total) * 100)
                        : 0;

                      return (
                        <div
                          key={p.proposalId}
                          className="flex items-center min-h-[60px] cursor-pointer hover:bg-muted/40 transition-colors pl-2 pr-2 border-b border-border/20"
                          onClick={() => router.push(`/policy/proposals/${p.proposalId}`)}
                        >
                          {/* Proposal # */}
                          {/* Company */}
                          <div className="min-w-[180px] flex-[3] px-2 py-3">
                            <div className="flex items-start gap-1.5 flex-wrap">
                              <div className="text-body font-medium leading-tight line-clamp-2">{p.employerName}</div>
                              {p.status === 'INITIATED' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-micro font-bold uppercase tracking-wide bg-[#0070f3] text-white shrink-0 mt-0.5">New</span>
                              )}
                            </div>
                            {p.brokerName && <div className="text-body-sm text-muted-foreground truncate mt-0.5">{p.brokerName}</div>}
                          </div>

                          {/* Proposal # */}
                          <div className="min-w-[148px] flex-[2] px-2">
                            <div className="text-body-sm text-muted-foreground">{p.proposalId}</div>
                          </div>

                          {/* Type */}
                          <div className="min-w-[80px] flex-1 px-2">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-caption-sm font-bold bg-slate-100 text-slate-700 border border-slate-200 tracking-wide">
                              {p.lob}
                            </span>
                          </div>

                          {/* Status */}
                          <div className="min-w-[150px] flex-[2] px-2">
                            <ProposalStatusChip status={p.status} />
                          </div>

                          {/* Mint Readiness */}
                          <div className="min-w-[180px] flex-[2] px-2">
                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-0.5">
                                {Array.from({ length: p.mintReadiness.total }).map((_, i) => (
                                  <div
                                    key={i}
                                    className={cn('w-3 h-1.5 rounded-sm transition-all', i < p.mintReadiness.closed
                                      ? (mintPct === 100 ? 'bg-emerald-500' : 'bg-amber-400')
                                      : 'bg-muted'
                                    )}
                                  />
                                ))}
                              </div>
                              <span className="text-caption-sm font-medium text-foreground tabular-nums">
                                {p.mintReadiness.total > 0 ? `${p.mintReadiness.closed}/${p.mintReadiness.total}` : '—'}
                              </span>
                            </div>
                          </div>

                          {/* SLA / TTL */}
                          <div className="min-w-[120px] flex-1 px-2">
                            {sla ? (
                              <span className={cn('inline-flex items-center gap-1 text-body-sm', sla.cls)}>
                                <Clock className="size-3 shrink-0" />
                                {sla.text}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-body-sm">—</span>
                            )}
                          </div>

                          {/* Owner removed */}
                        </div>
                      );
                    })}
                  </div>

                </div>
              </div>

              {/* Pagination footer */}
              {sorted.length > 0 && (
                <div className="shrink-0 flex items-center justify-between border-t border-border/20 px-4 py-3">
                  <span className="text-body text-muted-foreground">
                    Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, sorted.length)} of {sorted.length}
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                      className="flex items-center justify-center size-9 rounded-lg hover:bg-muted disabled:opacity-40 transition-colors"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    {pageBtns(page, totalPages).map((pg, i) =>
                      pg === '…' ? (
                        <span key={`e${i}`} className="px-1 text-body text-muted-foreground">…</span>
                      ) : (
                        <button
                          key={pg}
                          onClick={() => setPage(pg as number)}
                          className={cn(
                            'flex items-center justify-center size-9 rounded-lg text-body font-medium transition-colors',
                            pg === page
                              ? 'border border-border bg-background shadow-sm text-foreground'
                              : 'hover:bg-muted text-muted-foreground',
                          )}
                        >
                          {pg}
                        </button>
                      ),
                    )}
                    <button
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="flex items-center justify-center size-9 rounded-lg hover:bg-muted disabled:opacity-40 transition-colors"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      )}
    </div>
  );
}

