'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X, Download, Minus, Users, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import type { CensusTabData, CensusMember } from './census-tab';

// ─── Types ────────────────────────────────────────────────────────────────────

type MemberFilter = 'ALL' | 'STP' | 'NSTP' | 'ABOVE_FCL' | 'UW_DECIDED' | 'HELD' | 'COI_READY';

export interface MembersTabProps {
  censusTab?: CensusTabData;
  proposalId?: string;
  onGoToCensus?: () => void;
  onGoToPolicy?: () => void;
  /** True only when CENSUS_PRICING requirement is CLOSED/WAIVED — gates the member table */
  censusReady?: boolean;
  /** Members can be viewed only after policy issuance */
  isPolicyIssued?: boolean;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function routeLabel(m: CensusMember): { label: string; cls: string } {
  if (m.route === 'RESOLVED' && m.classification === 'STP')
    return { label: 'Auto-issued',    cls: 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border' };
  if (m.route === 'RESOLVED' && m.classification === 'NSTP')
    return { label: 'UW resolved',    cls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border' };
  if (m.route === 'RESOLVED_AT_BASE')
    return { label: 'At base',        cls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border' };
  if (m.route === 'IN_ASSESSMENT')
    return { label: 'In Assessment',  cls: 'bg-info-subtle text-info-emphasis border-info-border' };
  if (m.route === 'REPAIR')
    return { label: 'Repair',         cls: 'bg-warning-subtle text-warning-emphasis border-warning-border' };
  if (m.route === 'REJECTED')
    return { label: 'Rejected',       cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border' };
  if (m.route === 'FAILED')
    return { label: 'Failed',         cls: 'bg-rose-100 text-rose-800 border-rose-200' };
  return { label: m.route,            cls: 'bg-muted text-muted-foreground border-border/40' };
}

function uwDecisionBadge(m: CensusMember): { label: string; cls: string } | null {
  if (!m.uwDisposition) return null;
  const map: Record<string, { label: string; cls: string }> = {
    APPROVED:               { label: 'Accepted',        cls: 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border' },
    APPROVED_WITH_LOADING:  { label: 'Loaded',          cls: 'bg-warning-subtle text-warning-emphasis border-warning-border' },
    APPROVED_WITH_EXCLUSION:{ label: 'With exclusion',  cls: 'bg-warning-subtle text-warning-emphasis border-warning-border' },
    DECLINED:               { label: 'Declined',        cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border' },
    COUNTER_OFFER:          { label: 'Counter offer',   cls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border' },
    POSTPONED:              { label: 'Postponed',       cls: 'bg-muted text-muted-foreground border-border/40' },
  };
  return map[m.uwDisposition] ?? { label: m.uwDisposition, cls: 'bg-muted text-muted-foreground border-border/40' };
}

function policyStatus(m: CensusMember): { label: string; cls: string } | null {
  const isResolved = m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE';
  if (!isResolved) return null;
  if (m.excessStatus === 'REVIEW_EXCESS')   return { label: 'Covered · Top-up pending', cls: 'text-warning-emphasis' };
  if (m.excessStatus === 'EXCESS_BOUND')    return { label: 'Covered · Excess bound',   cls: 'text-accent-2-emphasis' };
  if (m.excessStatus === 'REJECTED_EXCESS') return { label: 'Covered · Excess rejected', cls: 'text-destructive-emphasis' };
  if (m.route === 'RESOLVED_AT_BASE')       return { label: 'Covered · At base SA',     cls: 'text-accent-2-emphasis' };
  return { label: 'Covered', cls: 'text-success-alt-emphasis' };
}

function coiStatus(m: CensusMember): string | null {
  const isResolved = m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE';
  if (!isResolved) return null;
  const hash = m.memberRef.charCodeAt(m.memberRef.length - 1);
  return hash % 3 !== 0 ? 'Sent' : 'Pending';
}

function applyFilter(m: CensusMember, filter: MemberFilter): boolean {
  switch (filter) {
    case 'ALL':        return true;
    case 'STP':        return (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'STP';
    case 'NSTP':       return (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'NSTP';
    case 'ABOVE_FCL':  return !!m.excessStatus;
    case 'UW_DECIDED': return !!m.uwDisposition;
    case 'HELD':       return !!m.blockingDependency;
    case 'COI_READY':  return (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && !m.excessStatus;
  }
}

// ─── Members tab ──────────────────────────────────────────────────────────────

export function MembersTab({
  censusTab,
  proposalId,
  onGoToCensus,
  onGoToPolicy,
  censusReady = false,
  isPolicyIssued = false,
}: MembersTabProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MemberFilter>('ALL');
  const [routeFilter, setRouteFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<{ col: string; dir: 'asc' | 'desc' } | null>(null);
  const [showRouteMenu, setShowRouteMenu] = useState(false);
  const [showSortMenu, _setShowSortMenu] = useState(false); // kept to avoid lint error — sort is now column-header driven

  function toggleSort(col: string) {
    setSortBy(prev =>
      prev?.col === col
        ? prev.dir === 'asc' ? { col, dir: 'desc' } : null
        : { col, dir: 'asc' }
    );
  }
  const allMembers = censusTab?.members ?? [];

  // Mirror Census tab's lane counting logic so members-strip metrics stay aligned across proposals.
  const laneCounts = useMemo(() => {
    const rs = censusTab?.batch?.routeSummary;
    const total = censusTab?.batch?.rowsLoaded ?? allMembers.length;
    if (rs) {
      const repair = rs.repair + rs.failed + rs.pending;
      const stp = Math.max(0, total - (rs.resolvedAtBase + rs.inAssessment + repair + rs.rejected));
      return { total, stp, nstp: rs.resolvedAtBase };
    }
    const resolved = allMembers.filter(m => m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE');
    const stp = resolved.filter(m => m.classification === 'STP').length;
    const nstp = resolved.filter(m => m.classification === 'NSTP').length;
    return { total: allMembers.length, stp, nstp };
  }, [censusTab?.batch?.routeSummary, censusTab?.batch?.rowsLoaded, allMembers]);

  // Members are visible only once census is ready and policy is issued.
  const showTable = censusReady && isPolicyIssued && allMembers.length > 0;
  const showNoCensusEmpty = !censusReady;
  const showNotIssuedEmpty = censusReady && !isPolicyIssued;
  const showNoMembersEmpty = censusReady && isPolicyIssued && allMembers.length === 0;

  const counts = useMemo(() => ({
    ALL:        laneCounts.total,
    STP:        laneCounts.stp,
    NSTP:       laneCounts.nstp,
    ABOVE_FCL:  allMembers.filter(m => applyFilter(m, 'ABOVE_FCL')).length,
    UW_DECIDED: allMembers.filter(m => applyFilter(m, 'UW_DECIDED')).length,
    HELD:       allMembers.filter(m => applyFilter(m, 'HELD')).length,
    COI_READY:  allMembers.filter(m => applyFilter(m, 'COI_READY')).length,
  }), [allMembers, laneCounts]);

  const filterDefs: { key: MemberFilter; label: string; count: number }[] = [
    { key: 'ALL',        label: 'All members',      count: counts.ALL        },
    { key: 'STP',        label: 'STP',              count: counts.STP        },
    { key: 'NSTP',       label: 'NSTP',             count: counts.NSTP       },
    { key: 'ABOVE_FCL',  label: 'Above FCL',        count: counts.ABOVE_FCL  },
    { key: 'UW_DECIDED', label: 'UW decided',       count: counts.UW_DECIDED },
    { key: 'HELD',       label: 'Held · low funds', count: counts.HELD       },
    { key: 'COI_READY',  label: 'COI ready',        count: counts.COI_READY  },
  ].filter(f => f.key === 'ALL' || f.count > 0);

  const ROUTE_OPTIONS = [
    { value: 'all', label: 'All routes' },
    { value: 'RESOLVED',         label: 'Resolved' },
    { value: 'RESOLVED_AT_BASE', label: 'At base' },
    { value: 'IN_ASSESSMENT',    label: 'In assessment' },
    { value: 'REPAIR',           label: 'Repair' },
    { value: 'REJECTED',         label: 'Rejected' },
    { value: 'FAILED',           label: 'Failed' },
  ];

  const displayMembers = useMemo(() => {
    let list = allMembers.filter(m => applyFilter(m, filter));
    if (routeFilter !== 'all') list = list.filter(m => m.route === routeFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(m => m.name.toLowerCase().includes(q) || m.memberRef.toLowerCase().includes(q));
    }
    if (sortBy) {
      const dir = sortBy.dir === 'asc' ? 1 : -1;
      list = [...list].sort((a, b) => {
        switch (sortBy.col) {
          case 'ref':      return a.memberRef.localeCompare(b.memberRef) * dir;
          case 'name':     return a.name.localeCompare(b.name) * dir;
          case 'plan':     return a.planCode.localeCompare(b.planCode) * dir;
          case 'class':    return a.classification.localeCompare(b.classification) * dir;
          case 'route':    return a.route.localeCompare(b.route) * dir;
          case 'premium':  return ((a.premium ?? 0) - (b.premium ?? 0)) * dir;
          case 'si':       return ((a.coverUnderReview ?? a.requestedCover ?? 0) - (b.coverUnderReview ?? b.requestedCover ?? 0)) * dir;
          default: return 0;
        }
      });
    }
    return list;
  }, [allMembers, filter, routeFilter, search, sortBy]);

  if (!showTable) {
    return (
      <div className="flex flex-col h-full">
        <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
          <h3 className="text-body font-semibold text-foreground">Members</h3>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center gap-4 text-center py-16 px-6">
          <div className="size-14 rounded-full bg-muted flex items-center justify-center">
            <Users className="size-6 text-muted-foreground" />
          </div>
          <div>
            <p className="text-body font-semibold text-foreground">No members yet</p>
            {showNoCensusEmpty && (
              <p className="text-body-sm text-muted-foreground mt-1 max-w-xs">
                Upload and price a census first. Once members are priced, they'll appear here.
              </p>
            )}
            {showNotIssuedEmpty && (
              <p className="text-body-sm text-muted-foreground mt-1 max-w-xs">
                Census is uploaded. Members will appear here once the master policy is issued.
              </p>
            )}
            {showNoMembersEmpty && (
              <p className="text-body-sm text-muted-foreground mt-1 max-w-xs">
                No members are available for this policy yet.
              </p>
            )}
          </div>
          {showNoCensusEmpty && onGoToCensus && (
            <Button size="sm" variant="outline" onClick={onGoToCensus} className="gap-1.5">
              Go to Census &amp; Members →
            </Button>
          )}
          {showNotIssuedEmpty && onGoToPolicy && (
            <Button size="sm" variant="outline" onClick={onGoToPolicy} className="gap-1.5">
              Go to Master Policy Issuance →
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Fixed header — filter tabs replace the title */}
      <div className="shrink-0 bg-background px-4 pt-3 pb-3 border-b border-border/40 flex items-center justify-between gap-4">
        {/* Filter tab bar in header */}
        <div className="flex items-center gap-1 bg-muted rounded-lg p-1 overflow-x-auto scrollbar-none shrink-0">
          {filterDefs.map(f => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-body-sm font-medium whitespace-nowrap transition-all',
                filter === f.key
                  ? 'bg-background shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {f.label}
              <span className="tabular-nums">{f.count}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button size="sm" variant="outline" className="h-7 text-body-sm gap-1.5 text-muted-foreground">
            <Download className="size-3" /> COI Bundle
          </Button>
        </div>
      </div>

      {/* Body: search row → table */}
      <div className="flex-1 min-h-0 flex flex-col px-4 pt-3 pb-4 gap-2">

        {/* Toolbar: search + filters + sort */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Search — proposals list style */}
          <div className="relative w-72">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              placeholder="Search name or member ref…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-body-sm focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                <X className="size-3" />
              </button>
            )}
          </div>

          {/* Route filter dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => { setShowRouteMenu(v => !v); setShowSortMenu(false); }}
              className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-input bg-background text-body-sm text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
            >
              {ROUTE_OPTIONS.find(o => o.value === routeFilter)?.label ?? 'All routes'}
              <ChevronDown className="size-3" />
            </button>
            {showRouteMenu && (
              <div className="absolute top-full left-0 mt-1 z-50 w-44 bg-background border border-border/60 rounded-lg shadow-md overflow-hidden">
                {ROUTE_OPTIONS.map(opt => (
                  <button key={opt.value} type="button" onClick={() => { setRouteFilter(opt.value); setShowRouteMenu(false); }}
                    className={cn('w-full text-left px-3 py-1.5 text-body-sm hover:bg-muted/50 transition-colors',
                      routeFilter === opt.value ? 'text-foreground font-medium' : 'text-muted-foreground')}>
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sort: now inline on column headers */}
          {sortBy && (
            <button type="button" onClick={() => setSortBy(null)}
              className="ml-auto flex items-center gap-1 h-8 px-3 rounded-md border border-input bg-background text-body-sm text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap">
              Clear sort <X className="size-3" />
            </button>
          )}
        </div>

        {/* Table — flex-1 scroll container for both axes; header sticky within */}
        <div className="flex-1 min-h-0 rounded-2xl border border-border/40 bg-background overflow-auto shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
          <div className="min-w-max">
            {/* Sticky header */}
            <div className="sticky top-0 z-30 flex items-center gap-0 bg-muted border-b border-border/40 text-caption-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {/* Sort header helper */}
              {(() => {
                const H = ({ col, label, cls }: { col?: string; label: string; cls: string }) =>
                  col ? (
                    <button type="button" onClick={() => toggleSort(col)}
                      className={cn('flex items-center gap-1 shrink-0 h-full px-3 py-2.5 hover:text-foreground transition-colors', cls,
                        sortBy?.col === col && 'text-foreground')}>
                      {label}
                      <ChevronsUpDown className={cn('size-2.5 shrink-0',
                        sortBy?.col === col ? 'opacity-100' : 'opacity-30')} />
                    </button>
                  ) : <div className={cn('px-3 py-2.5 shrink-0', cls)}>{label}</div>;
                return (
                  <>
                    <H col="ref"   label="Ref"            cls="w-24 sticky left-0 z-30 bg-muted" />
                    <H col="name"  label="Name / Identity" cls="w-44 sticky left-24 z-30 bg-muted border-r border-border/40" />
                    <H col="plan"  label="Plan"            cls="w-24" />
                    <H col="class" label="Class"           cls="w-16 justify-center" />
                    <H col="route" label="Route"           cls="w-32" />
                    <H            label="UW Decision"      cls="w-32" />
                    <H col="si"    label="Covered SI"      cls="w-28 justify-end" />
                    <H            label="Above FCL"        cls="w-28 text-right" />
                    <H col="premium" label="Premium"       cls="w-24 justify-end" />
                    <H            label="Policy"           cls="w-44" />
                    <H            label="COI"              cls="w-16 text-center" />
                    <H            label="Open"             cls="w-14 text-center" />
                  </>
                );
              })()}
            </div>
            {/* Data rows */}
            <div className="divide-y divide-border/30">
              {displayMembers.length === 0 ? (
                <div className="px-4 py-8 text-center text-body-sm text-muted-foreground">No members match the filter</div>
              ) : displayMembers.map((m, i) => {
                const rt  = routeLabel(m);
                const uw  = uwDecisionBadge(m);
                const pol = policyStatus(m);
                const coi = coiStatus(m);
                const empId = `E-${String(1000 + i + 1).padStart(4, '0')}`;
                return (
                  <div
                    key={m.memberRef}
                    className="group flex items-center gap-0 hover:bg-[#f9f9fa] transition-colors cursor-pointer"
                    onClick={() => proposalId && router.push(`/policy/proposals/${proposalId}/members/${m.memberRef}?from=members`)}
                  >
                    <div className="px-3 py-3 w-24 shrink-0 sticky left-0 z-10 bg-background group-hover:bg-[#f9f9fa]">
                      <span className="font-mono text-caption text-muted-foreground">{m.memberRef}</span>
                    </div>
                    <div className="px-3 py-3 w-44 shrink-0 sticky left-24 z-10 bg-background group-hover:bg-[#f9f9fa] border-r border-border/40">
                      <p className="text-body font-semibold text-foreground leading-snug">{m.name}</p>
                      <p className="text-caption-sm text-muted-foreground mt-0.5">{m.gender} · {m.age}y · Self · {empId}</p>
                    </div>
                    <div className="px-3 py-3 w-24 shrink-0">
                      <span className="text-body-sm font-medium text-foreground">{m.planCode}</span>
                    </div>
                    <div className="px-3 py-3 w-16 shrink-0 flex justify-center">
                      <span className={cn(
                        'inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-bold tracking-wide',
                        m.classification === 'STP' ? 'bg-success-subtle text-success-emphasis border-success-border' : 'bg-warning-subtle text-warning-emphasis border-warning-border',
                      )}>{m.classification}</span>
                    </div>
                    <div className="px-3 py-3 w-32 shrink-0">
                      <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium whitespace-nowrap', rt.cls)}>{rt.label}</span>
                    </div>
                    <div className="px-3 py-3 w-32 shrink-0">
                      {uw ? <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium whitespace-nowrap', uw.cls)}>{uw.label}</span>
                           : <Minus className="size-3 text-muted-foreground/40" />}
                    </div>
                    <div className="px-3 py-3 w-28 shrink-0 text-right">
                      {m.coverUnderReview
                        ? <p className="text-body-sm font-bold text-foreground tabular-nums">₹ {m.coverUnderReview.toLocaleString('en-IN')}</p>
                        : <Minus className="size-3 text-muted-foreground/40 ml-auto" />}
                    </div>
                    <div className="px-3 py-3 w-28 shrink-0 text-right">
                      {m.excessStatus && m.coverUnderReview
                        ? <p className="text-body-sm text-foreground tabular-nums">₹ {m.coverUnderReview.toLocaleString('en-IN')}</p>
                        : <Minus className="size-3 text-muted-foreground/40 ml-auto" />}
                    </div>
                    <div className="px-3 py-3 w-24 shrink-0 text-right">
                      {m.premium
                        ? <span className="text-body-sm font-medium text-foreground tabular-nums">₹ {m.premium.toLocaleString('en-IN')}</span>
                        : <Minus className="size-3 text-muted-foreground/40 ml-auto" />}
                    </div>
                    <div className="px-3 py-3 w-44 shrink-0">
                      {pol
                        ? <span className={cn('text-caption-sm font-semibold uppercase tracking-wide leading-tight', pol.cls)}>{pol.label}</span>
                        : <Minus className="size-3 text-muted-foreground/40" />}
                    </div>
                    <div className="px-3 py-3 w-16 shrink-0 flex justify-center">
                      {coi
                        ? coi === 'Sent'
                          ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-caption-sm gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Download className="size-3" /> COI
                            </Button>
                          )
                          : (
                            <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-muted text-muted-foreground border-border/40')}>
                              {coi}
                            </span>
                          )
                        : <Minus className="size-3 text-muted-foreground/40" />}
                    </div>
                    <div className="px-3 py-3 w-14 shrink-0 flex justify-center">
                      {m.openItemsCount > 0
                        ? <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-100 text-destructive-emphasis text-caption-sm font-semibold border border-destructive-border">{m.openItemsCount}</span>
                        : <Minus className="size-3 text-muted-foreground/40" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
