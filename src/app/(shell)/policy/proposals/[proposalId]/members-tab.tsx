'use client';

import { useState, useMemo } from 'react';
import { Search, X, Filter, Download, Minus, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import type { CensusTabData, CensusMember } from './census-tab';

// ─── Types ────────────────────────────────────────────────────────────────────

type MemberFilter = 'ALL' | 'STP' | 'NSTP' | 'ABOVE_FCL' | 'UW_DECIDED' | 'HELD' | 'COI_READY';

export interface MembersTabProps {
  censusTab?: CensusTabData;
  proposalId?: string;
  onGoToCensus?: () => void;
  /** True only when CENSUS_PRICING requirement is CLOSED/WAIVED — gates the member table */
  censusReady?: boolean;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function routeLabel(m: CensusMember): { label: string; cls: string } {
  if (m.route === 'RESOLVED' && m.classification === 'STP')
    return { label: 'Auto-issued',    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  if (m.route === 'RESOLVED' && m.classification === 'NSTP')
    return { label: 'UW resolved',    cls: 'bg-teal-50 text-teal-700 border-teal-200' };
  if (m.route === 'RESOLVED_AT_BASE')
    return { label: 'At base',        cls: 'bg-teal-50 text-teal-700 border-teal-200' };
  if (m.route === 'IN_ASSESSMENT')
    return { label: 'In Assessment',  cls: 'bg-blue-50 text-blue-700 border-blue-200' };
  if (m.route === 'REPAIR')
    return { label: 'Repair',         cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  if (m.route === 'REJECTED')
    return { label: 'Rejected',       cls: 'bg-red-50 text-red-700 border-red-200' };
  if (m.route === 'FAILED')
    return { label: 'Failed',         cls: 'bg-rose-100 text-rose-800 border-rose-200' };
  return { label: m.route,            cls: 'bg-muted text-muted-foreground border-border/40' };
}

function uwDecisionBadge(m: CensusMember): { label: string; cls: string } | null {
  if (!m.uwDisposition) return null;
  const map: Record<string, { label: string; cls: string }> = {
    APPROVED:               { label: 'Accepted',        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    APPROVED_WITH_LOADING:  { label: 'Loaded',          cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    APPROVED_WITH_EXCLUSION:{ label: 'With exclusion',  cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    DECLINED:               { label: 'Declined',        cls: 'bg-red-50 text-red-700 border-red-200' },
    COUNTER_OFFER:          { label: 'Counter offer',   cls: 'bg-violet-50 text-violet-700 border-violet-200' },
    POSTPONED:              { label: 'Postponed',       cls: 'bg-muted text-muted-foreground border-border/40' },
  };
  return map[m.uwDisposition] ?? { label: m.uwDisposition, cls: 'bg-muted text-muted-foreground border-border/40' };
}

function policyStatus(m: CensusMember): { label: string; cls: string } | null {
  const isResolved = m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE';
  if (!isResolved) return null;
  if (m.excessStatus === 'REVIEW_EXCESS')   return { label: 'Covered · Top-up pending', cls: 'text-amber-700' };
  if (m.excessStatus === 'EXCESS_BOUND')    return { label: 'Covered · Excess bound',   cls: 'text-teal-700' };
  if (m.excessStatus === 'REJECTED_EXCESS') return { label: 'Covered · Excess rejected', cls: 'text-red-700' };
  if (m.route === 'RESOLVED_AT_BASE')       return { label: 'Covered · At base SA',     cls: 'text-teal-700' };
  return { label: 'Covered', cls: 'text-emerald-700' };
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
    case 'STP':        return m.classification === 'STP';
    case 'NSTP':       return m.classification === 'NSTP';
    case 'ABOVE_FCL':  return !!m.excessStatus;
    case 'UW_DECIDED': return !!m.uwDisposition;
    case 'HELD':       return !!m.blockingDependency;
    case 'COI_READY':  return (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && !m.excessStatus;
  }
}

// ─── Members tab ──────────────────────────────────────────────────────────────

export function MembersTab({ censusTab, proposalId, onGoToCensus, censusReady = false }: MembersTabProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MemberFilter>('ALL');
  const allMembers = censusTab?.members ?? [];

  // Show empty state if census hasn't been priced yet
  const showEmpty = !censusReady || allMembers.length === 0;

  const counts = useMemo(() => ({
    ALL:        allMembers.length,
    STP:        allMembers.filter(m => applyFilter(m, 'STP')).length,
    NSTP:       allMembers.filter(m => applyFilter(m, 'NSTP')).length,
    ABOVE_FCL:  allMembers.filter(m => applyFilter(m, 'ABOVE_FCL')).length,
    UW_DECIDED: allMembers.filter(m => applyFilter(m, 'UW_DECIDED')).length,
    HELD:       allMembers.filter(m => applyFilter(m, 'HELD')).length,
    COI_READY:  allMembers.filter(m => applyFilter(m, 'COI_READY')).length,
  }), [allMembers]);

  const filterDefs: { key: MemberFilter; label: string }[] = [
    { key: 'ALL',        label: `All (${counts.ALL})` },
    { key: 'STP',        label: `STP (${counts.STP})` },
    { key: 'NSTP',       label: `NSTP (${counts.NSTP})` },
    { key: 'ABOVE_FCL',  label: `Above FCL (${counts.ABOVE_FCL})` },
    { key: 'UW_DECIDED', label: `UW decided (${counts.UW_DECIDED})` },
    { key: 'HELD',       label: `Held · low funds (${counts.HELD})` },
    { key: 'COI_READY',  label: `COI ready (${counts.COI_READY})` },
  ].filter(f => f.key === 'ALL' || counts[f.key as MemberFilter] > 0);

  const displayMembers = useMemo(() => {
    let list = allMembers.filter(m => applyFilter(m, filter));
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(m => m.name.toLowerCase().includes(q) || m.memberRef.toLowerCase().includes(q));
    }
    return list;
  }, [allMembers, filter, search]);

  if (showEmpty) {
    return (
      <div className="flex flex-col h-full">
        <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">Members</h3>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center gap-4 text-center py-16 px-6">
          <div className="size-14 rounded-full bg-muted flex items-center justify-center">
            <Users className="size-6 text-muted-foreground" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">No members yet</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">
              Upload and price a census first. Once members are priced, they'll appear here.
            </p>
          </div>
          {onGoToCensus && (
            <Button size="sm" variant="outline" onClick={onGoToCensus} className="gap-1.5">
              Go to Census &amp; Members →
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Fixed header */}
      <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Members</h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">{allMembers.length}</span> members
        </span>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 flex flex-col gap-4">

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Search name, member ref or employee ID..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="h-9 w-full rounded-full border border-input bg-background pl-9 pr-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {/* Filter chips + action buttons */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
              <Filter className="size-3" /> Filter
            </div>
            {filterDefs.map(f => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={cn(
                  'px-3 py-1 rounded-full text-xs font-medium border transition-colors whitespace-nowrap',
                  filter === f.key
                    ? 'bg-foreground text-background border-foreground'
                    : 'bg-background text-foreground border-border/60 hover:border-foreground/40',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5 text-muted-foreground">
              <Download className="size-3" /> COI pack
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5 text-muted-foreground">
              <Download className="size-3" /> UW referral CSV
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="rounded-2xl border border-border/40 bg-background overflow-hidden flex flex-col shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
          <div className="overflow-x-auto">
            <div className="flex items-center gap-0 bg-muted border-b border-border/40 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground min-w-max">
              <div className="px-3 py-2.5 w-24 shrink-0 sticky left-0 z-20 bg-muted">Ref</div>
              <div className="px-3 py-2.5 w-44 shrink-0 sticky left-24 z-20 bg-muted border-r border-border/40">Name / Identity</div>
              <div className="px-3 py-2.5 w-24 shrink-0">Plan</div>
              <div className="px-3 py-2.5 w-16 shrink-0 text-center">Class</div>
              <div className="px-3 py-2.5 w-32 shrink-0">Route</div>
              <div className="px-3 py-2.5 w-32 shrink-0">UW Decision</div>
              <div className="px-3 py-2.5 w-28 shrink-0 text-right">Covered SI</div>
              <div className="px-3 py-2.5 w-28 shrink-0 text-right">Above FCL</div>
              <div className="px-3 py-2.5 w-24 shrink-0 text-right">Premium</div>
              <div className="px-3 py-2.5 w-44 shrink-0">Policy</div>
              <div className="px-3 py-2.5 w-16 shrink-0 text-center">COI</div>
              <div className="px-3 py-2.5 w-14 shrink-0 text-center">Open</div>
            </div>
            <div className="divide-y divide-border/30 min-w-max">
              {displayMembers.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">No members match the filter</div>
              ) : displayMembers.map((m, i) => {
                const rt  = routeLabel(m);
                const uw  = uwDecisionBadge(m);
                const pol = policyStatus(m);
                const coi = coiStatus(m);
                const empId = `E-${String(1000 + i + 1).padStart(4, '0')}`;
                return (
                  <div key={m.memberRef} className="group flex items-center gap-0 hover:bg-muted/30 transition-colors cursor-pointer">
                    <div className="px-3 py-3 w-24 shrink-0 sticky left-0 z-10 bg-background group-hover:bg-muted/30">
                      <span className="font-mono text-[11px] text-muted-foreground">{m.memberRef}</span>
                    </div>
                    <div className="px-3 py-3 w-44 shrink-0 sticky left-24 z-10 bg-background group-hover:bg-muted/30 border-r border-border/40">
                      <p className="text-sm font-semibold text-foreground leading-snug">{m.name}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{m.gender} · {m.age}y · Self · {empId}</p>
                    </div>
                    <div className="px-3 py-3 w-24 shrink-0">
                      <span className="text-xs font-medium text-foreground">{m.planCode}</span>
                    </div>
                    <div className="px-3 py-3 w-16 shrink-0 flex justify-center">
                      <span className={cn(
                        'inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold tracking-wide',
                        m.classification === 'STP' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-amber-50 text-amber-700 border-amber-200',
                      )}>{m.classification}</span>
                    </div>
                    <div className="px-3 py-3 w-32 shrink-0">
                      <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap', rt.cls)}>{rt.label}</span>
                    </div>
                    <div className="px-3 py-3 w-32 shrink-0">
                      {uw ? <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap', uw.cls)}>{uw.label}</span>
                           : <Minus className="size-3 text-muted-foreground/40" />}
                    </div>
                    <div className="px-3 py-3 w-28 shrink-0 text-right">
                      {m.coverUnderReview
                        ? <p className="text-xs font-bold text-foreground tabular-nums">₹ {m.coverUnderReview.toLocaleString('en-IN')}</p>
                        : <Minus className="size-3 text-muted-foreground/40 ml-auto" />}
                    </div>
                    <div className="px-3 py-3 w-28 shrink-0 text-right">
                      {m.excessStatus && m.coverUnderReview
                        ? <p className="text-xs text-foreground tabular-nums">₹ {m.coverUnderReview.toLocaleString('en-IN')}</p>
                        : <Minus className="size-3 text-muted-foreground/40 ml-auto" />}
                    </div>
                    <div className="px-3 py-3 w-24 shrink-0 text-right">
                      {m.premium
                        ? <span className="text-xs font-medium text-foreground tabular-nums">₹ {m.premium.toLocaleString('en-IN')}</span>
                        : <Minus className="size-3 text-muted-foreground/40 ml-auto" />}
                    </div>
                    <div className="px-3 py-3 w-44 shrink-0">
                      {pol
                        ? <span className={cn('text-[10px] font-semibold uppercase tracking-wide leading-tight', pol.cls)}>{pol.label}</span>
                        : <Minus className="size-3 text-muted-foreground/40" />}
                    </div>
                    <div className="px-3 py-3 w-16 shrink-0 flex justify-center">
                      {coi
                        ? <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium',
                            coi === 'Sent' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-muted text-muted-foreground border-border/40',
                          )}>{coi}</span>
                        : <Minus className="size-3 text-muted-foreground/40" />}
                    </div>
                    <div className="px-3 py-3 w-14 shrink-0 flex justify-center">
                      {m.openItemsCount > 0
                        ? <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-semibold border border-red-200">{m.openItemsCount}</span>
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
