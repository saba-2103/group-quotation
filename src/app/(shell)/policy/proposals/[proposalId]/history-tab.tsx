'use client';

import { useState, useMemo } from 'react';
import {
  FileText, CheckCircle2, RefreshCw, XCircle, AlertTriangle,
  Lock, Upload, DollarSign, Unlock, Paperclip, FileCheck2,
  PenLine, Clock, ArrowRight, MessageSquare, Info, ListPlus, ShieldCheck,
  Search, ArrowUpNarrowWide, ArrowDownWideNarrow, User, Cpu,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

// ─── Types ────────────────────────────────────────────────────────────────────

export type HistoryEventType =
  | 'PROPOSAL_OPENED'
  | 'REQUIREMENT_OPENED'
  | 'REQUIREMENT_CLOSED'
  | 'REQUIREMENT_REOPENED'
  | 'MEMBER_EVALUATED'
  | 'CENSUS_UPLOADED'
  | 'CENSUS_PRICED'
  | 'BILL_RAISED'
  | 'FUNDS_CONFIRMED'
  | 'MINT_GATE_PASSED'
  | 'DOCUMENT_COLLECTED'
  | 'DOCUMENT_APPROVED'
  | 'SIGNATORY_DESIGNATED'
  | 'SNAPSHOT_FROZEN'
  | 'PROPOSAL_WITHDRAWN'
  | 'PROPOSAL_EXPIRED'
  | 'SHORTFALL_ACKNOWLEDGED'
  | 'STATUS_CHANGED'
  | 'NOTE_ADDED'
  | 'REQUIREMENT_WAIVER_REQUESTED'
  | 'REQUIREMENT_WAIVER_APPROVED'
  | 'REQUIREMENT_WAIVER_REJECTED'
  | 'PRICING_BYPASS_REQUESTED'
  | 'PRICING_BYPASS_APPROVED'
  | 'PRICING_BYPASS_REJECTED'
  | 'PROCEED_ON_SHORTFALL_REQUESTED'
  | 'PROCEED_ON_SHORTFALL_APPROVED'
  | 'PROCEED_ON_SHORTFALL_REJECTED';

export interface HistoryEntry {
  id: string;
  ts: string;
  event: HistoryEventType;
  actor: string;
  target?: string;
  detail: string;
}

export interface HistoryTabData {
  entries: HistoryEntry[];
  totalCount: number;
}

// ─── Event display config ─────────────────────────────────────────────────────

const EVENT_CFG: Record<HistoryEventType, {
  label: string;
  icon: React.FC<{ className?: string }>;
  iconCls: string;
  badgeCls: string;
  category: 'proposal' | 'requirements' | 'census' | 'funds' | 'documents' | 'signatories' | 'system';
}> = {
  PROPOSAL_OPENED:        { label: 'Proposal Opened',        icon: FileText,     iconCls: 'text-indigo-500',  badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',   category: 'proposal'      },
  REQUIREMENT_OPENED:     { label: 'Requirement Opened',     icon: ListPlus,     iconCls: 'text-blue-500',    badgeCls: 'bg-info-subtle text-info-emphasis border-info-border',         category: 'requirements'  },
  REQUIREMENT_CLOSED:     { label: 'Requirement Closed',     icon: CheckCircle2, iconCls: 'text-green-600',   badgeCls: 'bg-success-subtle text-success-emphasis border-success-border',      category: 'requirements'  },
  REQUIREMENT_REOPENED:   { label: 'Requirement Reopened',   icon: RefreshCw,    iconCls: 'text-amber-500',   badgeCls: 'bg-warning-subtle text-warning-emphasis border-warning-border',      category: 'requirements'  },
  MEMBER_EVALUATED:       { label: 'Member Evaluated',       icon: ArrowRight,   iconCls: 'text-blue-400',    badgeCls: 'bg-info-subtle text-info-emphasis border-info-border',         category: 'census'        },
  CENSUS_UPLOADED:        { label: 'Census Uploaded',        icon: Upload,       iconCls: 'text-blue-500',    badgeCls: 'bg-info-subtle text-info-emphasis border-info-border',         category: 'census'        },
  CENSUS_PRICED:          { label: 'Census Priced',          icon: DollarSign,   iconCls: 'text-teal-500',    badgeCls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border',         category: 'census'        },
  BILL_RAISED:            { label: 'Bill Raised',            icon: FileText,     iconCls: 'text-teal-600',    badgeCls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border',         category: 'funds'         },
  FUNDS_CONFIRMED:        { label: 'Funds Confirmed',        icon: CheckCircle2, iconCls: 'text-green-500',   badgeCls: 'bg-success-subtle text-success-emphasis border-success-border',      category: 'funds'         },
  MINT_GATE_PASSED:       { label: 'Mint Gate Passed',       icon: Unlock,       iconCls: 'text-violet-600',  badgeCls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border',   category: 'system'        },
  DOCUMENT_COLLECTED:     { label: 'Document Collected',     icon: Paperclip,    iconCls: 'text-blue-500',    badgeCls: 'bg-info-subtle text-info-emphasis border-info-border',         category: 'documents'     },
  DOCUMENT_APPROVED:      { label: 'Document Approved',      icon: FileCheck2,   iconCls: 'text-green-600',   badgeCls: 'bg-success-subtle text-success-emphasis border-success-border',      category: 'documents'     },
  SIGNATORY_DESIGNATED:   { label: 'Signatory Designated',   icon: PenLine,      iconCls: 'text-blue-500',    badgeCls: 'bg-info-subtle text-info-emphasis border-info-border',         category: 'signatories'   },
  SNAPSHOT_FROZEN:        { label: 'Snapshot Frozen',        icon: Lock,         iconCls: 'text-violet-600',  badgeCls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border',   category: 'signatories'   },
  PROPOSAL_WITHDRAWN:     { label: 'Proposal Withdrawn',     icon: XCircle,      iconCls: 'text-red-500',     badgeCls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border',            category: 'proposal'      },
  PROPOSAL_EXPIRED:       { label: 'Proposal Expired',       icon: Clock,        iconCls: 'text-amber-500',   badgeCls: 'bg-warning-subtle text-warning-emphasis border-warning-border',      category: 'proposal'      },
  SHORTFALL_ACKNOWLEDGED: { label: 'Shortfall Acknowledged', icon: AlertTriangle,iconCls: 'text-amber-500',   badgeCls: 'bg-warning-subtle text-warning-emphasis border-warning-border',      category: 'funds'         },
  STATUS_CHANGED:         { label: 'Status Changed',         icon: RefreshCw,    iconCls: 'text-muted-foreground', badgeCls: 'bg-muted text-muted-foreground border-border', category: 'system'        },
  NOTE_ADDED:             { label: 'Note Added',             icon: MessageSquare,iconCls: 'text-muted-foreground', badgeCls: 'bg-muted text-muted-foreground border-border', category: 'system'        },
  REQUIREMENT_WAIVER_REQUESTED:    { label: 'Waiver Requested',        icon: Clock,        iconCls: 'text-amber-500',  badgeCls: 'bg-warning-subtle text-warning-emphasis border-warning-border',    category: 'requirements'  },
  REQUIREMENT_WAIVER_APPROVED:     { label: 'Waiver Approved',         icon: ShieldCheck,  iconCls: 'text-violet-600', badgeCls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border', category: 'requirements'  },
  REQUIREMENT_WAIVER_REJECTED:     { label: 'Waiver Rejected',         icon: XCircle,      iconCls: 'text-red-500',    badgeCls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border',          category: 'requirements'  },
  PRICING_BYPASS_REQUESTED:        { label: 'Pricing Bypass Requested',icon: Clock,        iconCls: 'text-amber-500',  badgeCls: 'bg-warning-subtle text-warning-emphasis border-warning-border',    category: 'census'        },
  PRICING_BYPASS_APPROVED:         { label: 'Pricing Bypass Approved', icon: ShieldCheck,  iconCls: 'text-teal-600',   badgeCls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border',       category: 'census'        },
  PRICING_BYPASS_REJECTED:         { label: 'Pricing Bypass Rejected', icon: XCircle,      iconCls: 'text-red-500',    badgeCls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border',          category: 'census'        },
  PROCEED_ON_SHORTFALL_REQUESTED:  { label: 'Shortfall Proceed Reqd',  icon: Clock,        iconCls: 'text-amber-500',  badgeCls: 'bg-warning-subtle text-warning-emphasis border-warning-border',    category: 'funds'         },
  PROCEED_ON_SHORTFALL_APPROVED:   { label: 'Shortfall Proceed Appvd', icon: ShieldCheck,  iconCls: 'text-violet-600', badgeCls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border', category: 'funds'         },
  PROCEED_ON_SHORTFALL_REJECTED:   { label: 'Shortfall Proceed Rejd',  icon: XCircle,      iconCls: 'text-red-500',    badgeCls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border',          category: 'funds'         },
};

const CATEGORIES = ['all', 'proposal', 'requirements', 'census', 'funds', 'documents', 'signatories', 'system'] as const;
type Category = typeof CATEGORIES[number];

const CATEGORY_LABELS: Record<Category, string> = {
  all:          'All',
  proposal:     'Proposal',
  requirements: 'Requirements',
  census:       'Census',
  funds:        'Funds',
  documents:    'Documents',
  signatories:  'Signatories',
  system:       'System',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDateGroup(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function isoDateKey(iso: string): string {
  return iso.slice(0, 10); // YYYY-MM-DD
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyHistory({ filtered }: { filtered?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 py-16 text-center">
      <Info className="size-5 text-muted-foreground/40" />
      <p className="text-body font-medium text-muted-foreground">
        {filtered ? 'No events match your filters' : 'No activity yet'}
      </p>
      <p className="text-body-sm text-muted-foreground/60">
        {filtered
          ? 'Try adjusting the search or category filter.'
          : 'Events will appear here as the proposal moves through underwriting.'}
      </p>
    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

export function HistoryTabSkeleton() {
  return (
    <div className="flex flex-col h-full animate-pulse">
      <div className="shrink-0 h-14 bg-muted/40 border-b border-border/40" />
      <div className="flex-1 px-4 py-4 flex flex-col gap-3">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-16 rounded-xl bg-muted/40" />
        ))}
      </div>
    </div>
  );
}

// ─── Single event card ────────────────────────────────────────────────────────

function EventCard({ entry, isLast }: { entry: HistoryEntry; isLast: boolean }) {
  const cfg  = EVENT_CFG[entry.event];
  const Icon = cfg.icon;

  return (
    <div className="flex gap-3">
      {/* Timeline stem */}
      <div className="flex flex-col items-center shrink-0 w-8">
        <div className={cn(
          'size-7 rounded-full flex items-center justify-center shrink-0 border',
          'bg-background border-border/60',
        )}>
          <Icon className={cn('size-3.5', cfg.iconCls)} aria-hidden />
        </div>
        {!isLast && <div className="w-px flex-1 bg-border/30 mt-1" />}
      </div>

      {/* Content */}
      <div className={cn('flex-1 min-w-0 pb-4', isLast && 'pb-0')}>
        <div className="rounded-xl border border-border/40 bg-background px-4 py-3 flex flex-col gap-1.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={cn(
                'inline-flex items-center px-2 py-0.5 rounded-md border text-caption-sm font-semibold uppercase tracking-wide',
                cfg.badgeCls,
              )}>
                {cfg.label}
              </span>
              {entry.target && (
                <span className="font-mono text-caption-sm text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded border border-border/40">
                  {entry.target}
                </span>
              )}
            </div>
            <span className="font-mono text-caption-sm text-muted-foreground/60 shrink-0 mt-0.5">
              {fmtTime(entry.ts)}
            </span>
          </div>
          <p className="text-body-sm text-foreground leading-snug">{entry.detail}</p>
          <div className="flex items-center justify-between gap-2">
            {entry.actor === 'System' || entry.actor === 'AutoUW Engine' || entry.actor === 'Treasury' ? (
              <span className="inline-flex items-center gap-1 text-caption-sm font-medium px-1.5 py-0.5 rounded border bg-muted/50 text-muted-foreground/70 border-border/40">
                <Cpu className="size-2.5 shrink-0" />
                {entry.actor}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-caption-sm font-medium px-1.5 py-0.5 rounded border bg-muted/30 text-muted-foreground border-border/40">
                <User className="size-2.5 shrink-0" />
                {entry.actor}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Date group ───────────────────────────────────────────────────────────────

function DateGroup({ dateLabel, entries }: { dateLabel: string; entries: HistoryEntry[] }) {
  return (
    <div className="flex flex-col gap-0">
      <div className="flex items-center gap-3 mb-3">
        <span className="text-caption font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">
          {dateLabel}
        </span>
        <div className="flex-1 h-px bg-border/30" />
        <span className="text-caption-sm text-muted-foreground/50 shrink-0">
          {entries.length} event{entries.length !== 1 ? 's' : ''}
        </span>
      </div>
      <div className="flex flex-col">
        {entries.map((e, i) => (
          <EventCard key={e.id} entry={e} isLast={i === entries.length - 1} />
        ))}
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function HistoryTab({
  historyData,
  localEntries,
}: {
  historyData?: HistoryTabData;
  localEntries?: HistoryEntry[];
}) {
  const [query,    setQuery]    = useState('');
  const [category, setCategory] = useState<Category>('all');
  const [sort,     setSort]     = useState<'desc' | 'asc'>('desc');

  const allEntries = useMemo(() => {
    const base  = historyData?.entries ?? [];
    const local = localEntries ?? [];
    if (local.length === 0) return base;
    return [...base, ...local].sort(
      (a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime(),
    );
  }, [historyData?.entries, localEntries]);

  const filtered = useMemo(() => {
    let result = allEntries;
    if (category !== 'all') {
      result = result.filter(e => EVENT_CFG[e.event].category === category);
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      result = result.filter(e =>
        e.detail.toLowerCase().includes(q) ||
        e.actor.toLowerCase().includes(q) ||
        EVENT_CFG[e.event].label.toLowerCase().includes(q) ||
        (e.target?.toLowerCase().includes(q) ?? false),
      );
    }
    if (sort === 'asc') result = [...result].reverse();
    return result;
  }, [allEntries, category, query, sort]);

  // Group by date key
  const groups = useMemo(() => {
    const map = new Map<string, { label: string; entries: HistoryEntry[] }>();
    for (const e of filtered) {
      const key = isoDateKey(e.ts);
      if (!map.has(key)) map.set(key, { label: fmtDateGroup(e.ts), entries: [] });
      map.get(key)!.entries.push(e);
    }
    return Array.from(map.values());
  }, [filtered]);

  if (!historyData && (!localEntries || localEntries.length === 0)) return <HistoryTabSkeleton />;

  return (
    <div className="flex flex-col h-full">
      {/* ── Fixed header ──────────────────────────────────────────────────── */}
      <div className="shrink-0 bg-background border-b border-border/40 px-4 pt-4 pb-3 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-body font-semibold text-foreground">Activity Log</p>
          <span className="text-body-sm text-muted-foreground">
            {filtered.length} of {allEntries.length} event{allEntries.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Search + sort + filter row */}
        <div className="flex items-center gap-2">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
            <Input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search events, actors, details…"
              className="h-8 w-full pl-8 text-body"
            />
          </div>

          {/* Sort toggle */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSort(s => s === 'desc' ? 'asc' : 'desc')}
            className="h-8 gap-1.5 text-body"
          >
            {sort === 'desc'
              ? <ArrowDownWideNarrow className="size-3.5" />
              : <ArrowUpNarrowWide className="size-3.5" />
            }
            {sort === 'desc' ? 'Newest first' : 'Oldest first'}
          </Button>
        </div>

        {/* Category filter pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={cn(
                'px-2.5 py-0.5 rounded-full text-caption font-medium border transition-colors',
                category === cat
                  ? 'bg-foreground text-background border-foreground'
                  : 'bg-background text-muted-foreground border-border/60 hover:border-border hover:text-foreground',
              )}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {/* ── Scrollable timeline ───────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        {filtered.length === 0 ? (
          <EmptyHistory filtered={query.trim().length > 0 || category !== 'all'} />
        ) : (
          <div className="flex flex-col gap-6">
            {groups.map(g => (
              <DateGroup key={g.label} dateLabel={g.label} entries={g.entries} />
            ))}
            <p className="text-center text-caption-sm text-muted-foreground/40 pb-2">
              Append-only log — no events removed.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}


// ─── Types ────────────────────────────────────────────────────────────────────

export type HistoryEventType =
  | 'PROPOSAL_OPENED'
  | 'REQUIREMENT_OPENED'
  | 'REQUIREMENT_CLOSED'
  | 'REQUIREMENT_REOPENED'
  | 'MEMBER_EVALUATED'
  | 'CENSUS_UPLOADED'
  | 'CENSUS_PRICED'
  | 'BILL_RAISED'
  | 'FUNDS_CONFIRMED'
  | 'MINT_GATE_PASSED'
  | 'DOCUMENT_COLLECTED'
  | 'DOCUMENT_APPROVED'
  | 'SIGNATORY_DESIGNATED'
  | 'SNAPSHOT_FROZEN'
  | 'PROPOSAL_WITHDRAWN'
  | 'PROPOSAL_EXPIRED'
  | 'SHORTFALL_ACKNOWLEDGED'
  | 'STATUS_CHANGED'
  | 'NOTE_ADDED'
  | 'REQUIREMENT_WAIVER_REQUESTED'
  | 'REQUIREMENT_WAIVER_APPROVED'
  | 'REQUIREMENT_WAIVER_REJECTED'
  | 'PRICING_BYPASS_REQUESTED'
  | 'PRICING_BYPASS_APPROVED'
  | 'PRICING_BYPASS_REJECTED'
  | 'PROCEED_ON_SHORTFALL_REQUESTED'
  | 'PROCEED_ON_SHORTFALL_APPROVED'
  | 'PROCEED_ON_SHORTFALL_REJECTED';

export interface HistoryEntry {
  id: string;
  ts: string;
  event: HistoryEventType;
  actor: string;
  target?: string;
  detail: string;
}

export interface HistoryTabData {
  entries: HistoryEntry[];
  totalCount: number;
}
