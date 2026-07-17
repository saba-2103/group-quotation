'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search, FolderOpen, LayoutList, FileText, CheckCircle2, Clock, XCircle,
  ChevronLeft, ChevronRight, ChevronsUpDown, ArrowUp, ArrowDown,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

// ─── Types ────────────────────────────────────────────────────────────────────

type TabFilter = 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'ISSUED' | 'REJECTED';

type IssuanceStatus = Exclude<TabFilter, 'ALL'>;

interface IssuanceRecord {
  id: string;
  policyNo: string;
  client: string;
  proposalId: string;
  status: IssuanceStatus;
  premium: number;
  inceptionDate: string;
  assignedTo: string;
}

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_ISSUANCE: IssuanceRecord[] = [
  {
    id: 'ISS-2026-0089',
    policyNo: 'GTL-NV-2026-4521',
    client: 'Navratna Steel Works Ltd',
    proposalId: 'PRO-2026-0089',
    status: 'ISSUED',
    premium: 12450000,
    inceptionDate: '2026-07-04T10:00:00Z',
    assignedTo: 'Anjali Sinha',
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

const STATUS_CONFIG: Record<IssuanceStatus, { label: string; cls: string }> = {
  PENDING:     { label: 'Pending',     cls: 'bg-muted text-muted-foreground border-border/40' },
  IN_PROGRESS: { label: 'In Progress', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  ISSUED:      { label: 'Issued',      cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  REJECTED:    { label: 'Rejected',    cls: 'bg-red-50 text-red-700 border-red-200' },
};

function StatusChip({ status }: { status: IssuanceStatus }) {
  const { label, cls } = STATUS_CONFIG[status];
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium', cls)}>
      {label}
    </span>
  );
}

const TABS: { value: TabFilter; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { value: 'ALL',         label: 'All',         Icon: LayoutList   },
  { value: 'PENDING',     label: 'Pending',      Icon: Clock        },
  { value: 'IN_PROGRESS', label: 'In Progress',  Icon: FileText     },
  { value: 'ISSUED',      label: 'Issued',       Icon: CheckCircle2 },
  { value: 'REJECTED',    label: 'Rejected',     Icon: XCircle      },
];

type SortCol = 'policyNo' | 'client' | 'premium';
type SortDir = 'asc' | 'desc';

function ColHead({ col, label, sortCol, sortDir, onSort, align = 'left' }: {
  col: SortCol; label: string; sortCol: SortCol | null; sortDir: SortDir;
  onSort: (col: SortCol) => void; align?: 'left' | 'right';
}) {
  const active = sortCol === col;
  const Icon = active ? (sortDir === 'desc' ? ArrowDown : ArrowUp) : ChevronsUpDown;
  return (
    <button
      className={cn(
        'flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-foreground whitespace-nowrap w-full transition-colors',
        align === 'right' ? 'justify-end' : 'justify-start',
      )}
      onClick={() => onSort(col)}
    >
      <span>{label}</span>
      <Icon className={cn('size-3.5 shrink-0', !active && 'opacity-40')} />
    </button>
  );
}

function PlainHead({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center px-2 py-2 text-sm font-medium text-foreground whitespace-nowrap">
      {children}
    </div>
  );
}

const PAGE_SIZE = 10;

export default function IssuancePage() {
  const router = useRouter();
  const [search, setSearch]       = useState('');
  const [tabFilter, setTabFilter] = useState<TabFilter>('ALL');
  const [page, setPage]           = useState(1);
  const [sortCol, setSortCol]     = useState<SortCol | null>(null);
  const [sortDir, setSortDir]     = useState<SortDir>('desc');

  function handleSort(col: SortCol) {
    if (sortCol === col) {
      if (sortDir === 'desc') setSortDir('asc');
      else { setSortCol(null); setSortDir('desc'); }
    } else {
      setSortCol(col);
      setSortDir('desc');
    }
  }

  const filtered = useMemo(() => {
    let data = MOCK_ISSUANCE;
    if (tabFilter !== 'ALL') data = data.filter((r) => r.status === tabFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      data = data.filter((r) =>
        r.policyNo.toLowerCase().includes(q) ||
        r.client.toLowerCase().includes(q) ||
        r.proposalId.toLowerCase().includes(q)
      );
    }
    if (sortCol) {
      data = [...data].sort((a, b) => {
        if (sortCol === 'premium') {
          return sortDir === 'desc' ? b.premium - a.premium : a.premium - b.premium;
        }
        const va = sortCol === 'policyNo' ? a.policyNo : a.client;
        const vb = sortCol === 'policyNo' ? b.policyNo : b.client;
        return sortDir === 'desc' ? vb.localeCompare(va) : va.localeCompare(vb);
      });
    }
    return data;
  }, [tabFilter, search, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  function getPaginationPages(current: number, total: number): (number | '...')[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages: (number | '...')[] = [1];
    if (current > 3) pages.push('...');
    for (let p = Math.max(2, current - 1); p <= Math.min(total - 1, current + 1); p++) pages.push(p);
    if (current < total - 2) pages.push('...');
    pages.push(total);
    return pages;
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="shrink-0 border-b border-border/40">
        <PageHeader
          title="Issuance"
          subtitle="Track and manage policy issuance requests."
        />

        {/* Tab bar */}
        <div className="flex items-center px-4 pb-3">
          <div className="flex items-center bg-muted rounded-xl p-1">
            {TABS.map(({ value, label, Icon }) => (
              <button
                key={value}
                onClick={() => setTabFilter(value)}
                className={cn(
                  'flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-sm font-medium transition-all whitespace-nowrap',
                  tabFilter === value
                    ? 'bg-background shadow-sm text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-4" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Search / filter row */}
      <div className="shrink-0 flex items-center justify-between px-4 py-3">
        <div className="flex-1 min-w-0 flex items-center gap-3 mr-2">
          <div className="relative flex-1 min-w-0 max-w-md">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search by policy number, client, or proposal ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-full min-w-[140px] pl-8 text-sm"
            />
          </div>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {filtered.length} record{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Table */}
      <div className="flex-1 min-h-0 overflow-hidden px-4 pb-4">
        <div className="h-full flex flex-col rounded-2xl border border-border/20 bg-background overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
          <div className="flex-1 min-h-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-border/30 bg-muted/30 hover:bg-muted/30">
                  <TableHead className="w-[160px] p-0 pl-2">
                    <ColHead col="policyNo" label="Policy No." sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  </TableHead>
                  <TableHead className="p-0">
                    <ColHead col="client" label="Client" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  </TableHead>
                  <TableHead className="w-[160px] p-0">
                    <PlainHead>Proposal</PlainHead>
                  </TableHead>
                  <TableHead className="w-[120px] p-0">
                    <PlainHead>Status</PlainHead>
                  </TableHead>
                  <TableHead className="w-[130px] p-0">
                    <ColHead col="premium" label="Premium" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} align="right" />
                  </TableHead>
                  <TableHead className="w-[140px] p-0">
                    <PlainHead>Inception Date</PlainHead>
                  </TableHead>
                  <TableHead className="w-[140px] p-0">
                    <PlainHead>Assigned To</PlainHead>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
                        <FolderOpen className="size-6" />
                        No issuance records found.
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => (
                    <TableRow
                      key={row.id}
                      className="cursor-pointer border-l-4 border-l-teal-500 hover:bg-muted/40 transition-colors duration-150"
                      onClick={() => router.push(`/policy/issuance/${row.id}`)}
                    >
                      <TableCell className="sticky left-0 z-10 bg-background py-0 pl-3 pr-3 font-mono text-xs font-semibold text-primary whitespace-nowrap">
                        {row.policyNo}
                      </TableCell>
                      <TableCell className="py-2 text-sm font-medium text-foreground">{row.client}</TableCell>
                      <TableCell className="py-2 font-mono text-xs text-muted-foreground">{row.proposalId}</TableCell>
                      <TableCell className="py-2"><StatusChip status={row.status} /></TableCell>
                      <TableCell className="py-2 text-sm font-medium text-foreground text-right tabular-nums">{fmtINR(row.premium)}</TableCell>
                      <TableCell className="py-2 text-sm text-muted-foreground">{fmtDate(row.inceptionDate)}</TableCell>
                      <TableCell className="py-2 text-sm text-muted-foreground">{row.assignedTo}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer / pagination */}
          <div className="shrink-0 flex items-center justify-between px-4 py-2.5 border-t border-border/20 bg-muted/10">
            <span className="text-xs text-muted-foreground">
              {filtered.length} record{filtered.length !== 1 ? 's' : ''}
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled
                className="size-7 flex items-center justify-center rounded border border-border/40 text-muted-foreground opacity-30 pointer-events-none"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              {getPaginationPages(page, totalPages).map((p, i) =>
                p === '...' ? (
                  <span key={`ellipsis-${i}`} className="size-7 flex items-center justify-center text-xs text-muted-foreground">…</span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={cn(
                      'size-7 flex items-center justify-center rounded border text-xs font-medium transition-colors',
                      page === p
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border/40 text-muted-foreground hover:text-foreground hover:bg-muted',
                    )}
                  >
                    {p}
                  </button>
                )
              )}
              <button
                disabled
                className="size-7 flex items-center justify-center rounded border border-border/40 text-muted-foreground opacity-30 pointer-events-none"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

