"use client";
/**
 * src/dev/ComponentLibrary.tsx
 *
 * Component Library page — /dev/components
 * Shows all registered components with their visual states.
 */

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { COMPONENT_REGISTRY, type RegistryEntry } from './component-registry';

// ─── Constants ────────────────────────────────────────────────────────────────

const ALL_PAGES = [
  'global', 'version-summary', 'plans', 'pricing', 'uw-evaluation',
  'rate-card', 'negotiation', 'sales-dispatch', 'documents', 'versions',
];

const PAGE_LABELS: Record<string, string> = {
  'global':           'Global',
  'version-summary':  'Version Summary',
  'plans':            'Plans',
  'pricing':          'Pricing',
  'uw-evaluation':    'UW Evaluation',
  'rate-card':        'Rate Card',
  'negotiation':      'Negotiation',
  'sales-dispatch':   'Sales Dispatch',
  'documents':        'Documents',
  'versions':         'Versions',
};

const TYPE_OPTIONS = ['atom', 'molecule', 'organism'] as const;
type ComponentType = typeof TYPE_OPTIONS[number];

const TYPE_COLOR: Record<ComponentType, string> = {
  atom:      'bg-sky-50 text-sky-700 border-sky-200',
  molecule:  'bg-violet-50 text-violet-700 border-violet-200',
  organism:  'bg-amber-50 text-amber-700 border-amber-200',
};

// ─── StatePreview ─────────────────────────────────────────────────────────────

function StatePreview({ label, dark, children }: { label: string; dark?: boolean; children: React.ReactNode }) {
  const [localDark, setLocalDark] = useState(dark ?? false);
  return (
    <div className="flex flex-col items-start gap-1.5 shrink-0">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-semibold text-muted-foreground">{label}</span>
        <button
          type="button"
          title="Toggle dark background"
          onClick={() => setLocalDark(d => !d)}
          className="p-0.5 rounded hover:bg-muted transition-colors text-muted-foreground/50 hover:text-muted-foreground"
        >
          {localDark ? <Sun className="size-3" /> : <Moon className="size-3" />}
        </button>
      </div>
      <div className={cn(
        'rounded-xl border border-border/40 p-4 flex items-center justify-center',
        localDark ? 'bg-zinc-900' : 'bg-muted/30',
      )}>
        {children}
      </div>
    </div>
  );
}

// ─── ComponentEntry ───────────────────────────────────────────────────────────

function ComponentEntry({ entry }: { entry: RegistryEntry }) {
  const [open, setOpen] = useState(true);

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden">
      {/* Header */}
      <button
        type="button"
        className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-muted/30 transition-colors text-left"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-semibold text-foreground">{entry.name}</span>
          <span className="text-[10px] text-muted-foreground">{entry.states.length} state{entry.states.length !== 1 ? 's' : ''}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={cn('text-[9px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wide', TYPE_COLOR[entry.type])}>
            {entry.type}
          </span>
          <div className="flex gap-1">
            {entry.pages.map(p => (
              <span key={p} className="text-[9px] font-medium px-1.5 py-0.5 rounded border border-border/40 bg-muted/50 text-muted-foreground">
                {PAGE_LABELS[p] ?? p}
              </span>
            ))}
          </div>
          <span className="text-muted-foreground/50 text-sm ml-2">{open ? '−' : '+'}</span>
        </div>
      </button>

      {/* States row */}
      {open && (
        <div className="border-t border-border/40 px-5 py-4">
          <div className="flex gap-4 overflow-x-auto pb-1">
            {entry.states.map((state, i) => (
              <StatePreview key={i} label={state.label} dark={state.dark}>
                {state.render()}
              </StatePreview>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── ComponentLibrary ─────────────────────────────────────────────────────────

export function ComponentLibrary() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [pageFilter, setPageFilter] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<ComponentType | null>(null);

  const filtered = useMemo<RegistryEntry[]>(() => {
    return COMPONENT_REGISTRY.filter(entry => {
      if (search && !entry.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (pageFilter && !entry.pages.includes(pageFilter)) return false;
      if (typeFilter && entry.type !== typeFilter) return false;
      return true;
    });
  }, [search, pageFilter, typeFilter]);

  const counts = useMemo(() => ({
    atom:     COMPONENT_REGISTRY.filter(e => e.type === 'atom').length,
    molecule: COMPONENT_REGISTRY.filter(e => e.type === 'molecule').length,
    organism: COMPONENT_REGISTRY.filter(e => e.type === 'organism').length,
  }), []);

  return (
    <div className="h-full overflow-y-auto bg-background">
      {/* ── Top bar ── */}
      <div className="sticky top-0 z-10 bg-background border-b border-border">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center gap-4">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors shrink-0"
          >
            <ArrowLeft className="size-4" />
            Back
          </button>

          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-semibold text-foreground leading-none">Component Library</h1>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {COMPONENT_REGISTRY.length} components · {counts.atom} atoms · {counts.molecule} molecules · {counts.organism} organisms
            </p>
          </div>

          {/* Search */}
          <div className="relative w-56 shrink-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search components…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-8 h-8 text-sm"
            />
          </div>
        </div>

        {/* Filter rows */}
        <div className="max-w-7xl mx-auto px-6 pb-3 flex flex-col gap-2">
          {/* Page filter */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-semibold text-muted-foreground/60 uppercase tracking-widest mr-1">Page</span>
            <FilterChip active={pageFilter === null} onClick={() => setPageFilter(null)}>All</FilterChip>
            {ALL_PAGES.map(p => (
              <FilterChip key={p} active={pageFilter === p} onClick={() => setPageFilter(pageFilter === p ? null : p)}>
                {PAGE_LABELS[p]}
              </FilterChip>
            ))}
          </div>
          {/* Type filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold text-muted-foreground/60 uppercase tracking-widest mr-1">Type</span>
            <FilterChip active={typeFilter === null} onClick={() => setTypeFilter(null)}>All</FilterChip>
            {TYPE_OPTIONS.map(t => (
              <FilterChip key={t} active={typeFilter === t} onClick={() => setTypeFilter(typeFilter === t ? null : t)}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
                <span className="ml-1 text-[9px] opacity-60">
                  ({counts[t]})
                </span>
              </FilterChip>
            ))}
          </div>
        </div>
      </div>

      {/* ── Component list ── */}
      <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col gap-4">
        {filtered.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-sm text-muted-foreground">No components match your filters.</p>
          </div>
        ) : (
          filtered.map(entry => (
            <ComponentEntry key={entry.name} entry={entry} />
          ))
        )}
      </div>
    </div>
  );
}

// ─── FilterChip ───────────────────────────────────────────────────────────────

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'text-[11px] font-medium px-2.5 py-1 rounded-md border transition-all',
        active
          ? 'bg-foreground text-background border-foreground'
          : 'border-border/50 text-muted-foreground hover:border-border hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
