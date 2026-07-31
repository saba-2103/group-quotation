'use client';

import React from 'react';
import { ArrowLeftRight, Plus, Send, Trash2, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useRfqBundle } from '@/context/RfqBundleContext';
import { VersionStatus } from '@/lib/types';
import type { Plan, QuoteVersion } from '@/lib/types';

type DeskTab = 'uw' | 'actuary';
type NoteTarget = 'all' | 'single';

interface NegotiationNote {
  id: string;
  versionId: string;
  desk: DeskTab;
  text: string;
  target: NoteTarget;
  planIds: string[];
  createdAt: string;
}

interface CartItem {
  id: string;
  versionId: string;
  desk: DeskTab;
  addedAt: string;
}

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function deskLabel(desk: DeskTab) {
  return desk === 'uw' ? 'UW' : 'Actuary';
}

const VERSION_STATUS_META: Record<VersionStatus, { label: string; className: string }> = {
  [VersionStatus.DRAFT]:             { label: 'Draft',             className: 'bg-slate-100 text-slate-700 border-slate-200' },
  [VersionStatus.UW_REFERRED]:       { label: 'UW Referred',       className: 'bg-amber-50 text-amber-700 border-amber-200' },
  [VersionStatus.EVALUATED]:         { label: 'Evaluated',         className: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.PRICING_REQUESTED]: { label: 'Pricing Requested', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  [VersionStatus.RATED]:             { label: 'Rated',             className: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.SUBMITTED]:         { label: 'Submitted',         className: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.SHARED]:            { label: 'Sent to Client',    className: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.SENT_TO_CLIENT]:    { label: 'Sent to Client',    className: 'bg-blue-50 text-blue-700 border-blue-200' },
  [VersionStatus.SELECTED]:          { label: 'Selected',          className: 'bg-amber-50 text-amber-700 border-amber-200' },
  [VersionStatus.FROZEN]:            { label: 'Frozen',            className: 'bg-green-50 text-green-700 border-green-200' },
  [VersionStatus.ARCHIVED]:          { label: 'Archived',          className: 'bg-gray-100 text-gray-500 border-gray-200' },
  [VersionStatus.WITHDRAWN]:         { label: 'Withdrawn',         className: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export function NegotiationTabContent({ rfqId, versionId: initialVersionId }: { rfqId: string; versionId: string }) {
  const { bundle } = useRfqBundle();
  const [activeDesk, setActiveDesk] = React.useState<DeskTab>('uw');
  const [activeVersionId, setActiveVersionId] = React.useState(initialVersionId);

  const [notes, setNotes] = React.useState<NegotiationNote[]>([]);
  const [cart, setCart] = React.useState<CartItem[]>([]);

  const [draftNote, setDraftNote] = React.useState('');
  const [target, setTarget] = React.useState<NoteTarget>('all');
  const [singlePlanId, setSinglePlanId] = React.useState('');

  const [sendNote, setSendNote] = React.useState('');
  const [lastSentSummary, setLastSentSummary] = React.useState<string | null>(null);

  const versions = React.useMemo(
    () => [...(bundle?.quoteVersions ?? [])].sort((a, b) => b.versionNo - a.versionNo),
    [bundle?.quoteVersions],
  );

  React.useEffect(() => {
    if (!versions.some((v) => v.id === activeVersionId)) {
      setActiveVersionId(versions[0]?.id ?? '');
    }
  }, [versions, activeVersionId]);

  if (!bundle) return null;

  const activeVersion = versions.find((v) => v.id === activeVersionId) ?? null;
  const activePlans = (bundle.plans ?? []).filter((p) => p.quoteVersionId === activeVersionId);

  const noteCountForVersion = (versionId: string, desk: DeskTab) => {
    return notes.filter((n) => n.versionId === versionId && n.desk === desk).length;
  };

  const activeNotes = notes
    .filter((n) => n.versionId === activeVersionId && n.desk === activeDesk)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const isInCart = (versionId: string, desk: DeskTab) => {
    return cart.some((c) => c.versionId === versionId && c.desk === desk);
  };

  const cartDetailed = cart.map((item) => {
    const version = versions.find((v) => v.id === item.versionId) ?? null;
    const count = noteCountForVersion(item.versionId, item.desk);
    return { item, version, count };
  });

  function addNote() {
    const text = draftNote.trim();
    if (!text || !activeVersionId) return;
    if (target === 'single' && !singlePlanId) return;

    const planIds = target === 'all' ? activePlans.map((p) => p.planId) : [singlePlanId];

    setNotes((prev) => [
      ...prev,
      {
        id: uid(),
        versionId: activeVersionId,
        desk: activeDesk,
        text,
        target,
        planIds,
        createdAt: new Date().toISOString(),
      },
    ]);
    setDraftNote('');
    if (target === 'single') setSinglePlanId('');
  }

  function removeNote(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }

  function addToCart(versionId: string) {
    if (!versionId || isInCart(versionId, activeDesk)) return;
    setCart((prev) => [
      ...prev,
      { id: uid(), versionId, desk: activeDesk, addedAt: new Date().toISOString() },
    ]);
  }

  function removeFromCart(id: string) {
    setCart((prev) => prev.filter((c) => c.id !== id));
  }

  function sendAll() {
    if (cart.length === 0) return;
    const count = cart.length;
    const desks = Array.from(new Set(cart.map((c) => c.desk))).map(deskLabel).join(', ');
    setLastSentSummary(`Sent ${count} version${count !== 1 ? 's' : ''} to ${desks}${sendNote.trim() ? ' with note' : ''}.`);
    setCart([]);
    setSendNote('');
  }

  const cardBase = 'rounded-xl border border-border bg-card';

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      <div className="shrink-0 w-[220px] border-r border-border/40 flex flex-col">
        <div className="h-11 px-4 border-b border-border/40 flex items-center justify-between">
          <p className="text-sm font-semibold text-foreground">Versions</p>
          <span className="text-[10px] font-medium text-muted-foreground">{versions.length}</span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2.5">
          {versions.map((version) => {
            const isActive = version.id === activeVersionId;
            const uwCount = noteCountForVersion(version.id, 'uw');
            const actuaryCount = noteCountForVersion(version.id, 'actuary');
            const added = isInCart(version.id, activeDesk);
            const vStatus = version.status;
            const statusMeta = VERSION_STATUS_META[vStatus];

            return (
              <button
                key={version.id}
                type="button"
                onClick={() => setActiveVersionId(version.id)}
                className={cn(
                  'rounded-lg border px-3 py-2 flex flex-col gap-1 w-full text-left cursor-pointer transition-shadow hover:shadow-sm',
                  isActive ? 'bg-accent border-border' : 'bg-card border-border/60',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className={cn(
                    'inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0',
                    isActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                  )}>V{version.versionNo}</span>
                  {statusMeta && (
                    <span className={cn('inline-flex items-center justify-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0', statusMeta.className)}>
                      {statusMeta.label}
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-foreground leading-tight truncate">{version.name}</p>

                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-[10px] text-muted-foreground tabular-nums">
                    UW ({uwCount}) · Actuary ({actuaryCount})
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant={added ? 'secondary' : 'outline'}
                    className="h-6 px-2 text-[10px]"
                    onClick={(e) => {
                      e.stopPropagation();
                      addToCart(version.id);
                    }}
                    disabled={added}
                  >
                    {added ? 'Added' : 'Add'}
                  </Button>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 min-w-0 border-r border-border/40 flex flex-col overflow-hidden">
        <div className="h-11 px-4 border-b border-border/40 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Versions details</p>
          <Button size="sm" variant="outline" className="h-7 text-xs" disabled>
            Freeze Version
          </Button>
        </div>

        <div className="px-4 py-3 border-b border-border/40">
          <div className="inline-flex items-center rounded-lg bg-muted p-1">
            <button
              type="button"
              className={cn(
                'h-7 px-3 rounded-md text-xs font-medium transition-colors',
                activeDesk === 'uw' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground',
              )}
              onClick={() => setActiveDesk('uw')}
            >
              UW
            </button>
            <button
              type="button"
              className={cn(
                'h-7 px-3 rounded-md text-xs font-medium transition-colors',
                activeDesk === 'actuary' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground',
              )}
              onClick={() => setActiveDesk('actuary')}
            >
              Actuary
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4">
          <div className={cn(cardBase, 'p-3.5 flex flex-col gap-3')}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">
                {activeVersion ? `V${activeVersion.versionNo} · ${activeVersion.name}` : 'No version selected'}
              </p>
              <span className="text-[10px] text-muted-foreground">{deskLabel(activeDesk)} discussion</span>
            </div>

            <Textarea
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder={`Add ${deskLabel(activeDesk)} note`}
              className="min-h-[78px] resize-none text-sm"
            />

            <div className="grid grid-cols-1 md:grid-cols-[auto_1fr_auto] gap-2 items-center">
              <div className="inline-flex items-center rounded-md border border-border bg-background p-1">
                <button
                  type="button"
                  className={cn(
                    'h-7 px-2.5 rounded text-xs font-medium',
                    target === 'all' ? 'bg-border text-foreground' : 'text-muted-foreground',
                  )}
                  onClick={() => setTarget('all')}
                >
                  All plans
                </button>
                <button
                  type="button"
                  className={cn(
                    'h-7 px-2.5 rounded text-xs font-medium',
                    target === 'single' ? 'bg-border text-foreground' : 'text-muted-foreground',
                  )}
                  onClick={() => setTarget('single')}
                >
                  Single plan
                </button>
              </div>

              {target === 'single' ? (
                <select
                  value={singlePlanId}
                  onChange={(e) => setSinglePlanId(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="">Select a plan</option>
                  {activePlans.map((plan) => (
                    <option key={plan.planId} value={plan.planId}>
                      {plan.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="h-8 flex items-center px-2 text-xs text-muted-foreground border border-dashed border-border rounded-md">
                  Note applies to all {activePlans.length} plan{activePlans.length !== 1 ? 's' : ''} in this version.
                </div>
              )}

              <Button
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={addNote}
                disabled={!draftNote.trim() || !activeVersionId || (target === 'single' && !singlePlanId)}
              >
                <Plus className="size-3" />
                Add Note
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {activeNotes.length === 0 ? (
              <div className={cn(cardBase, 'p-6 text-center text-xs text-muted-foreground')}>
                No notes yet for this version in {deskLabel(activeDesk)}.
              </div>
            ) : (
              activeNotes.map((note) => {
                const planNames = note.planIds
                  .map((id) => (bundle.plans ?? []).find((p) => p.planId === id)?.name)
                  .filter(Boolean) as string[];

                return (
                  <div key={note.id} className={cn(cardBase, 'p-3 flex flex-col gap-2')}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {deskLabel(note.desk)} · {note.target === 'all' ? 'All plans' : 'Single plan'}
                      </span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => removeNote(note.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <p className="text-sm text-foreground">{note.text}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {note.target === 'all'
                        ? `Tagged plans: ${note.planIds.length}`
                        : `Tagged plan: ${planNames[0] ?? 'Unknown plan'}`}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="shrink-0 w-[280px] flex flex-col overflow-hidden">
        <div className="h-11 px-4 border-b border-border/40 flex items-center">
          <p className="text-sm font-semibold text-foreground">Versions added</p>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-2.5">
          {cartDetailed.length > 0 && (
            cartDetailed.map(({ item, version, count }) => (
              <div key={item.id} className={cn(cardBase, 'p-3')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {version ? `V${version.versionNo} · ${version.name}` : item.versionId}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {deskLabel(item.desk)} · {count} note{count !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.id)}
                    className="text-muted-foreground hover:text-destructive"
                    title="Remove"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="shrink-0 border-t border-border/40 p-4 flex flex-col gap-2.5">
          <label className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Overall note</label>
          <Textarea
            value={sendNote}
            onChange={(e) => setSendNote(e.target.value)}
            placeholder="Optional note for UW/Actuary"
            className="min-h-[74px] resize-none text-xs"
          />

          <Button className="h-8 text-xs gap-1.5" onClick={sendAll} disabled={cart.length === 0}>
            <Send className="size-3.5" />
            {cart.length > 0 ? `Send (${cart.length})` : 'Send'}
          </Button>

          {lastSentSummary && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-700 flex items-start gap-1.5">
              <CheckCircle2 className="size-3.5 mt-0.5 shrink-0" />
              <span>{lastSentSummary}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
