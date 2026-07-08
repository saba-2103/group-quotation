'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  RefreshCw, Search, AlertCircle, AlertTriangle, Clock,
  XCircle, CheckCircle2, FileCheck2, Ban, CircleDot,
  Loader2, ChevronLeft, ChevronRight, ChevronsUpDown,
  ArrowUp, ArrowDown, Archive,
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
  INITIATED:        { label: 'Initiated',       Icon: CircleDot,    cls: 'bg-blue-50 text-blue-700 border-blue-200'           },
  UNDER_PROCESSING: { label: 'Processing',      Icon: Loader2,      cls: 'bg-blue-50 text-blue-600 border-blue-200'           },
  READY_TO_ISSUE:   { label: 'Ready to Issue',  Icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200'  },
  ISSUED:           { label: 'Issued',          Icon: FileCheck2,   cls: 'bg-teal-50 text-teal-700 border-teal-200'            },
  COMPLETED:        { label: 'Completed',       Icon: Archive,      cls: 'bg-stone-100 text-stone-500 border-stone-200'        },
  WITHDRAWN:        { label: 'Withdrawn',       Icon: XCircle,      cls: 'bg-muted text-muted-foreground border-border'        },
  REJECTED:         { label: 'Rejected',        Icon: XCircle,      cls: 'bg-muted text-muted-foreground border-border'        },
  EXPIRED:          { label: 'Expired',         Icon: AlertTriangle,cls: 'bg-red-50 text-red-700 border-red-200'               },
  CANCELLED:        { label: 'Cancelled',       Icon: Ban,          cls: 'bg-red-50 text-red-700 border-red-200'               },
};

const ALL_STATUSES: ProposalStatus[] = [
  'INITIATED', 'UNDER_PROCESSING', 'READY_TO_ISSUE', 'ISSUED',
  'COMPLETED', 'WITHDRAWN', 'REJECTED', 'EXPIRED', 'CANCELLED',
];

function ProposalStatusChip({ status }: { status: ProposalStatus }) {
  const { label, Icon, cls } = STATUS_CONFIG[status];
  return (
    <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap', cls)}>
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
  return { text: `${d}d ${Math.floor(h % 24)}h`, cls: 'text-emerald-700' };
}

// ─── Tab / filter types ───────────────────────────────────────────────────────

type TabFilter = 'ALL' | 'MINE' | 'NEEDS_ACTION' | 'EXPIRING';

const TABS: { value: TabFilter; label: string }[] = [
  { value: 'ALL',          label: 'All' },
  { value: 'MINE',         label: 'My Proposals' },
  { value: 'NEEDS_ACTION', label: 'Needs Action' },
  { value: 'EXPIRING',     label: 'Expiring' },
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
  const active = sortCol === col;
  const Icon = active ? (sortDir === 'desc' ? ArrowDown : ArrowUp) : ChevronsUpDown;
  return (
    <button onClick={() => onSort(col)} className="flex items-center gap-1 text-xs font-medium text-foreground whitespace-nowrap">
      {label}
      <Icon className={cn('size-3 shrink-0', !active && 'opacity-40')} />
    </button>
  );
}

function PlainHead({ children }: { children: React.ReactNode }) {
  return <span className="text-xs font-medium text-foreground whitespace-nowrap">{children}</span>;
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
      if (tab === 'MINE' && p.owner !== CURRENT_USER) return false;
      if (tab === 'NEEDS_ACTION' && !IN_FLIGHT.has(p.status)) return false;
      if (tab === 'EXPIRING' && !isExpiring(p)) return false;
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
          subtitle={loading ? undefined : `${proposals.length} proposal${proposals.length !== 1 ? 's' : ''}`}
          actions={
            <Button size="sm" variant="outline" onClick={load} disabled={loading} className="gap-1.5">
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          }
        />

        {/* Tab bar */}
        <div className="flex items-center px-4 pb-3">
          <div className="flex items-center bg-muted rounded-xl p-1">
            {TABS.map(({ value, label }) => (
              <button
                key={value}
                onClick={() => setTab(value)}
                className={cn(
                  'flex items-center gap-1 px-3 py-1.5 rounded-[10px] text-sm font-medium transition-all whitespace-nowrap',
                  tab === value ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
                {value === 'NEEDS_ACTION' && needsActionCount > 0 && (
                  <span className="text-[10px] bg-amber-100 text-amber-700 rounded-full px-1.5 font-semibold leading-4">
                    {needsActionCount}
                  </span>
                )}
                {value === 'EXPIRING' && expiringCount > 0 && (
                  <span className="text-[10px] bg-red-100 text-red-700 rounded-full px-1.5 font-semibold leading-4">
                    {expiringCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Search / Filter row ────────────────────────────────────────────── */}
      <div className="shrink-0 flex items-center gap-2 px-4 py-2 border-b border-border/30">
        <div className="relative w-60">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search proposal, company…"
            className="pl-8 h-8 text-xs"
          />
        </div>

        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as ProposalStatus | 'ALL')}>
          <SelectTrigger className="w-40 h-8 text-xs">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL" className="text-xs">All statuses</SelectItem>
            {ALL_STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="text-xs">{STATUS_CONFIG[s].label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={lobFilter} onValueChange={(v) => setLobFilter(v as typeof lobFilter)}>
          <SelectTrigger className="w-28 h-8 text-xs">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL"      className="text-xs">All types</SelectItem>
            <SelectItem value="GTL"      className="text-xs">GTL</SelectItem>
            <SelectItem value="GCL"      className="text-xs">GCL</SelectItem>
            <SelectItem value="GH"       className="text-xs">GH</SelectItem>
            <SelectItem value="AFFINITY" className="text-xs">Affinity</SelectItem>
          </SelectContent>
        </Select>

        <button
          onClick={() => setAssignedToMe((v) => !v)}
          className={cn(
            'ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors',
            assignedToMe
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-background text-muted-foreground border-border hover:text-foreground',
          )}
        >
          Assigned to me
        </button>
      </div>

      {/* ── Summary strip ─────────────────────────────────────────────────── */}
      {!loading && !error && (
        <div className="shrink-0 flex items-center gap-3 px-4 py-1.5 border-b border-border/20 text-xs text-muted-foreground bg-muted/20">
          <span>
            <span className="font-semibold text-foreground">{filtered.length}</span> proposals
          </span>
          <span className="text-border/60">·</span>
          <span>
            <span className={cn('font-semibold', needsActionCount > 0 ? 'text-amber-600' : 'text-foreground')}>
              {needsActionCount}
            </span> need action
          </span>
          <span className="text-border/60">·</span>
          <span>
            <span className={cn('font-semibold', expiringCount > 0 ? 'text-red-600' : 'text-foreground')}>
              {expiringCount}
            </span> expiring
          </span>
          <span className="text-border/60">·</span>
          <span>
            <span className={cn('font-semibold', mintReadyCount > 0 ? 'text-emerald-600' : 'text-foreground')}>
              {mintReadyCount}
            </span> at mint-ready
          </span>
        </div>
      )}

      {/* ── Error banner ──────────────────────────────────────────────────── */}
      {error && (
        <div className="shrink-0 mx-4 mt-2 flex items-center gap-2 px-3 py-2 rounded-lg border border-destructive/30 bg-destructive/5 text-xs text-destructive">
          <AlertCircle className="size-3.5 shrink-0" />
          <span>{error}</span>
          <button onClick={load} className="ml-auto underline font-medium">Retry</button>
        </div>
      )}

      {/* ── Table ──────────────────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-auto">
        {loading ? (
          <div className="px-4 pt-2 flex flex-col gap-0.5">
            {/* Skeleton header */}
            <div className="flex gap-4 py-2 border-b border-border/30">
              {[140, 180, 64, 130, 150, 120, 100, 100].map((w, i) => (
                <Skeleton key={i} className="h-3.5 rounded" style={{ width: w }} />
              ))}
            </div>
            {Array.from({ length: 10 }).map((_, i) => (
              <div
                key={i}
                className="flex gap-4 items-center border-l-4 border-l-muted pl-2"
                style={{ height: 32 }}
              >
                {[140, 180, 64, 130, 150, 120, 100, 100].map((w, j) => (
                  <Skeleton key={j} className="h-3 rounded" style={{ width: w }} />
                ))}
              </div>
            ))}
          </div>
        ) : paged.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[28vh] gap-2 text-center px-4">
            {proposals.length === 0 ? (
              <>
                <p className="text-sm font-medium text-foreground">No proposals yet</p>
                <p className="text-xs text-muted-foreground max-w-sm">
                  Proposals arrive automatically when a quote version is handed off from Quotation.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No proposals match the current filters.</p>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader className="sticky top-0 z-20 bg-background shadow-[0_1px_0_0_hsl(var(--border)/0.4)]">
              <TableRow className="hover:bg-transparent border-0">
                {/* Proposal # — sticky */}
                <TableHead className="sticky left-0 z-20 bg-background h-9 w-[148px] min-w-[148px] pl-5">
                  <ColHead col="proposalId" label="Proposal #" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                </TableHead>
                <TableHead className="h-9 w-[200px]">
                  <ColHead col="employer" label="Company" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                </TableHead>
                <TableHead className="h-9 w-[72px]">
                  <PlainHead>Type</PlainHead>
                </TableHead>
                <TableHead className="h-9 w-[148px]">
                  <PlainHead>Status</PlainHead>
                </TableHead>
                <TableHead className="h-9 w-[180px]">
                  <ColHead col="mintReadiness" label="Mint Readiness" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                </TableHead>
                <TableHead className="h-9 w-[148px]">
                  <PlainHead>Member Drain</PlainHead>
                </TableHead>
                <TableHead className="h-9 w-[128px]">
                  <ColHead col="slaDate" label="SLA / TTL" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                </TableHead>
                <TableHead className="h-9 w-[120px]">
                  <PlainHead>Owner</PlainHead>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.map((p) => {
                const sla         = p.slaDate ? fmtSla(p.slaDate) : null;
                const mintPct     = p.mintReadiness.total > 0
                  ? Math.round((p.mintReadiness.closed / p.mintReadiness.total) * 100)
                  : 0;
                const showDrain   = (p.status === 'ISSUED' || p.status === 'COMPLETED') && p.memberDrain;

                return (
                  <TableRow
                    key={p.proposalId}
                    style={{ height: 32 }}
                    className={cn(
                      'cursor-pointer border-l-4 hover:bg-muted/40 transition-colors',
                      rowBorderCls(p),
                    )}
                    onClick={() => router.push(`/policy/proposals/${p.proposalId}`)}
                  >
                    {/* Proposal # — frozen */}
                    <TableCell className="sticky left-0 z-10 bg-background py-0 pl-3 pr-3 font-mono text-xs font-semibold text-primary whitespace-nowrap">
                      {p.proposalId}
                    </TableCell>

                    {/* Company */}
                    <TableCell className="py-0 px-3 text-xs font-medium text-foreground">
                      <span className="block max-w-[190px] truncate">{p.employerName}</span>
                    </TableCell>

                    {/* Type chip */}
                    <TableCell className="py-0 px-3">
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 tracking-wide">
                        {p.lob}
                      </span>
                    </TableCell>

                    {/* Status */}
                    <TableCell className="py-0 px-3">
                      <ProposalStatusChip status={p.status} />
                    </TableCell>

                    {/* Mint readiness */}
                    <TableCell className="py-0 px-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs text-foreground whitespace-nowrap shrink-0">
                          {p.mintReadiness.closed}/{p.mintReadiness.total} closed
                        </span>
                        <div className="w-12 h-1 rounded-full bg-muted overflow-hidden shrink-0">
                          <div
                            className={cn('h-full rounded-full', mintPct === 100 ? 'bg-emerald-500' : 'bg-blue-400')}
                            style={{ width: `${mintPct}%` }}
                          />
                        </div>
                      </div>
                    </TableCell>

                    {/* Member drain */}
                    <TableCell className="py-0 px-3 text-xs">
                      {showDrain && p.memberDrain ? (
                        <span className="text-foreground">
                          {p.memberDrain.resolved.toLocaleString()}/{p.memberDrain.total.toLocaleString()} resolved
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>

                    {/* SLA / TTL */}
                    <TableCell className="py-0 px-3">
                      {sla ? (
                        <span className={cn('inline-flex items-center gap-1 text-xs', sla.cls)}>
                          <Clock className="size-3 shrink-0" aria-hidden />
                          {sla.text}
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>

                    {/* Owner */}
                    <TableCell className="py-0 px-3 text-xs text-muted-foreground">
                      <span className="block max-w-[110px] truncate">{p.owner ?? '—'}</span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* ── Pagination ────────────────────────────────────────────────────── */}
      {!loading && sorted.length > 0 && (
        <div className="shrink-0 flex items-center justify-between px-4 py-2 border-t border-border/40 bg-background text-xs">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Rows per page</span>
            <Select
              value={String(pageSize)}
              onValueChange={(v) => { setPageSize(Number(v) as PageSize); setPage(1); }}
            >
              <SelectTrigger className="w-20 h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZES.map((s) => (
                  <SelectItem key={s} value={String(s)} className="text-xs">{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <span className="text-muted-foreground">
            {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, sorted.length)} of {sorted.length}
          </span>

          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="size-7" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="size-3.5" />
            </Button>
            {pageBtns(page, totalPages).map((pg, i) =>
              pg === '…' ? (
                <span key={`e${i}`} className="px-1 text-muted-foreground">…</span>
              ) : (
                <Button
                  key={pg}
                  variant={pg === page ? 'default' : 'ghost'}
                  size="icon"
                  className="size-7 text-xs"
                  onClick={() => setPage(pg as number)}
                >
                  {pg}
                </Button>
              ),
            )}
            <Button variant="outline" size="icon" className="size-7" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

