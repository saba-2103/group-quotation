'use client';

import { useState } from 'react';
import {
  FileText, CheckCircle2, RefreshCw, XCircle, AlertTriangle,
  Lock, Upload, DollarSign, Unlock, Paperclip, FileCheck2,
  PenLine, Clock, ArrowRight, MessageSquare, Info, ListPlus,
} from 'lucide-react';
import { cn } from '@/lib/utils';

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
  | 'NOTE_ADDED';

export interface HistoryEntry {
  id: string;
  ts: string;
  event: HistoryEventType;
  actor: string;
  target?: string;
  detail: string;
}

export interface HistoryTabData {
  entries: HistoryEntry[];   // pre-sorted reverse-chronological
  totalCount: number;        // total events on server (may exceed entries.length)
}

// ─── Event display config ─────────────────────────────────────────────────────

const EVENT_CFG: Record<HistoryEventType, {
  label: string;
  icon: React.FC<{ className?: string }>;
  iconCls: string;
}> = {
  PROPOSAL_OPENED:        { label: 'Proposal Opened',        icon: FileText,     iconCls: 'text-indigo-500'         },
  REQUIREMENT_OPENED:     { label: 'Requirement Opened',     icon: ListPlus,     iconCls: 'text-blue-500'           },
  REQUIREMENT_CLOSED:     { label: 'Requirement Closed',     icon: CheckCircle2, iconCls: 'text-green-600'          },
  REQUIREMENT_REOPENED:   { label: 'Requirement Reopened',   icon: RefreshCw,    iconCls: 'text-amber-500'          },
  MEMBER_EVALUATED:       { label: 'Member Evaluated',       icon: ArrowRight,   iconCls: 'text-blue-400'           },
  CENSUS_UPLOADED:        { label: 'Census Uploaded',        icon: Upload,       iconCls: 'text-blue-500'           },
  CENSUS_PRICED:          { label: 'Census Priced',          icon: DollarSign,   iconCls: 'text-teal-500'           },
  BILL_RAISED:            { label: 'Bill Raised',            icon: FileText,     iconCls: 'text-teal-600'           },
  FUNDS_CONFIRMED:        { label: 'Funds Confirmed',        icon: CheckCircle2, iconCls: 'text-green-500'          },
  MINT_GATE_PASSED:       { label: 'Mint Gate Passed',       icon: Unlock,       iconCls: 'text-violet-600'         },
  DOCUMENT_COLLECTED:     { label: 'Document Collected',     icon: Paperclip,    iconCls: 'text-blue-500'           },
  DOCUMENT_APPROVED:      { label: 'Document Approved',      icon: FileCheck2,   iconCls: 'text-green-600'          },
  SIGNATORY_DESIGNATED:   { label: 'Signatory Designated',   icon: PenLine,      iconCls: 'text-blue-500'           },
  SNAPSHOT_FROZEN:        { label: 'Snapshot Frozen',        icon: Lock,         iconCls: 'text-violet-600'         },
  PROPOSAL_WITHDRAWN:     { label: 'Proposal Withdrawn',     icon: XCircle,      iconCls: 'text-red-500'            },
  PROPOSAL_EXPIRED:       { label: 'Proposal Expired',       icon: Clock,        iconCls: 'text-amber-500'          },
  SHORTFALL_ACKNOWLEDGED: { label: 'Shortfall Acknowledged', icon: AlertTriangle,iconCls: 'text-amber-500'          },
  STATUS_CHANGED:         { label: 'Status Changed',         icon: RefreshCw,    iconCls: 'text-muted-foreground'   },
  NOTE_ADDED:             { label: 'Note Added',             icon: MessageSquare,iconCls: 'text-muted-foreground'   },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyHistory() {
  return (
    <div className="rounded-xl border border-dashed border-border bg-muted/10 py-12 flex flex-col items-center gap-2 text-center">
      <Info className="size-5 text-muted-foreground/40" />
      <p className="text-sm font-medium text-muted-foreground">No activity yet</p>
      <p className="text-xs text-muted-foreground/60">
        Events will appear here as the proposal moves through underwriting.
      </p>
    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

export function HistoryTabSkeleton() {
  return (
    <div className="rounded-xl border border-border overflow-hidden animate-pulse">
      <div className="h-11 bg-muted/50 border-b border-border" />
      {[...Array(8)].map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4 border-b border-border/50 last:border-b-0">
          <div className="w-20 h-3 rounded bg-muted/60" />
          <div className="w-36 h-3 rounded bg-muted/60" />
          <div className="w-24 h-3 rounded bg-muted/50" />
          <div className="w-20 h-3 rounded bg-muted/40" />
          <div className="flex-1 h-3 rounded bg-muted/40" />
        </div>
      ))}
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

const BATCH = 100;

export function HistoryTab({ historyData }: { historyData?: HistoryTabData }) {
  const [visible, setVisible] = useState(BATCH);

  if (!historyData) return <HistoryTabSkeleton />;
  if (historyData.entries.length === 0) return <EmptyHistory />;

  const shown   = historyData.entries.slice(0, visible);
  const hasMore = visible < historyData.entries.length;

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      {/* Panel header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
          Activity Log
        </p>
        <span className="text-xs text-muted-foreground">
          {historyData.entries.length} event{historyData.entries.length !== 1 ? 's' : ''}
          {historyData.totalCount > historyData.entries.length && (
            <span className="text-muted-foreground/60"> of {historyData.totalCount}</span>
          )}
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/10">
              <th className="px-5 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                Timestamp
              </th>
              <th className="px-4 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                Event
              </th>
              <th className="px-4 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                Actor
              </th>
              <th className="px-4 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                Target
              </th>
              <th className="px-5 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                Detail
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((entry, i) => {
              const cfg  = EVENT_CFG[entry.event];
              const Icon = cfg.icon;

              return (
                <tr
                  key={entry.id}
                  className={cn(
                    'border-b border-border/50 last:border-b-0',
                    i % 2 === 1 && 'bg-muted/5',
                  )}
                >
                  {/* Timestamp — slightly more comfortable row height */}
                  <td className="px-5 py-3.5 whitespace-nowrap align-top">
                    <p className="text-xs font-medium text-foreground">{fmtDate(entry.ts)}</p>
                    <p className="font-mono text-[10px] text-muted-foreground mt-0.5">{fmtTime(entry.ts)}</p>
                  </td>

                  {/* Event with icon */}
                  <td className="px-4 py-3.5 whitespace-nowrap align-top">
                    <div className="flex items-center gap-2">
                      <Icon className={cn('size-3.5 shrink-0', cfg.iconCls)} />
                      <span className="text-sm text-foreground">{cfg.label}</span>
                    </div>
                  </td>

                  {/* Actor */}
                  <td className="px-4 py-3.5 text-sm text-foreground/70 whitespace-nowrap align-top">
                    {entry.actor}
                  </td>

                  {/* Target */}
                  <td className="px-4 py-3.5 align-top">
                    {entry.target
                      ? <span className="font-mono text-xs text-muted-foreground">{entry.target}</span>
                      : <span className="text-muted-foreground/30 text-sm">—</span>
                    }
                  </td>

                  {/* Detail */}
                  <td className="px-5 py-3.5 text-sm text-muted-foreground align-top leading-relaxed">
                    {entry.detail}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Load more */}
      {hasMore ? (
        <div className="px-5 py-4 border-t border-border/50 text-center">
          <button
            onClick={() => setVisible(v => v + BATCH)}
            className="text-xs font-medium text-primary hover:underline"
          >
            Load {Math.min(BATCH, historyData.entries.length - visible)} more events
          </button>
        </div>
      ) : (
        <div className="px-5 py-3 border-t border-border/50 bg-muted/10 text-center">
          <p className="text-[10px] text-muted-foreground/50">
            Showing all {historyData.entries.length} events — append-only log, no events removed.
          </p>
        </div>
      )}
    </div>
  );
}
