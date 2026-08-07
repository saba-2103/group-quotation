'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  EllipsisVertical,
  Plus,
  Building2,
  Calendar,
  User,
  Tag,
  ArrowDown01,
  ArrowDown10,
  Lock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  FileText,
  Upload,
  Cpu,
  Check,
  ChevronRight,
  ChevronDown,
  Copy,
  PlusCircle,
  Send,
  Calculator,
  MessageSquare,
  Handshake,
  Archive,
  ShieldCheck,
  Layers,
  TrendingUp,
  Banknote,
  LayoutList,
  GitMerge,
  BarChart3,
  Building,
  Users,
  Activity,
  FlaskConical,
  Scale,
  Pencil,
  GitPullRequest,
  ArrowRight,
  ShieldUser,
  LayoutDashboard,
  Clock,
  Briefcase,
  Clock4,
  RotateCcw,
  CreditCard,
  Trash2,
  SquareSplitHorizontal,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  Loader2,
  Settings2,
  FileSpreadsheet,
  ArrowLeftRight,
  Clipboard,
  History,
  NotebookPen,
  Shield,
  Crown,
  CirclePlus,
  Wrench,
  Sparkles,
  Search,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  avgSIBasisLabel,
  avgSIIsDerived,
  priceVersion,
  resolveAvgSI,
} from '@/lib/pricing/premium';
import { RfqBundleProvider, useRfqBundle } from '@/context/RfqBundleContext';
import { useBreadcrumbStore } from '@/stores/breadcrumbStore';
import { useEscalationStore } from '@/stores/escalationStore';
import { useHandoffStore } from '@/stores/handoffStore';
import { useRole } from '@/hooks/useRole';
import { canAcceptNegotiation } from '@/lib/permissions';
import { updateRfq, updatePlan, createQuoteVersion, createPlan } from '@/lib/api/quotation-client';
import {
  computeVersionProfitability,
  computeReadinessGates,
  computeMilestoneSpine,
} from '@/lib/computations';
import {
  VersionStatus,
  GateStatus,
  MilestoneState,
  DocumentType,
  DocumentStatus,
  NegotiationParty,
  NegotiationKind,
  PlanHandoffStatus,
  RfqStatus,
  BusinessType,
  EscalationKind,
  EscalationStatus,
  HandoffKind,
  HandoffStatus,
  SumAssuredBasis,
  CensusQuality,
  type RateCardResult,
} from '@/lib/types';
import { RateCardTabContent } from './rate-card-tab';
import { PRODUCT_CATALOG, RATE_CARDS } from '@/lib/constants';
import { riderDef } from '@/lib/data/gtl-products';
import type { QuoteVersion, Document, NegotiationRound, PriceRun, Plan, Subsidiary, ClaimsExperience, Member, HeadcountData, MphAppetite, RfqBundle, HandoffTask, Escalation } from '@/lib/types';
import type { Milestone } from '@/lib/computations';
import {
  useQuoteSetupState,
  quoteSetupStatus,
  useCensusStatusState,
  computeCensusStatus,
} from '../quote-status-stores';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDate(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function labelForBusinessType(t: BusinessType) {
  const map: Record<BusinessType, string> = {
    [BusinessType.NEW]: 'New Business',
    [BusinessType.RENEWAL]: 'Renewal',
    [BusinessType.TAKEOVER]: 'Takeover',
  };
  return map[t] ?? t;
}

function MetaInline({ icon: Icon, label, value }: { icon: React.FC<{ className?: string }>; label: string; value: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <Icon className="size-3.5 text-muted-foreground shrink-0" />
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs font-medium text-foreground">{value}</span>
    </div>
  );
}

function fmtINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function GovernancePill({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <Icon className="size-3 text-muted-foreground shrink-0" />
      <span className="text-[11px] text-muted-foreground whitespace-nowrap">{label}:</span>
      <span className="text-[11px] font-medium text-foreground whitespace-nowrap">{value}</span>
    </div>
  );
}

function MilestoneDot({ state }: { state: MilestoneState }) {
  if (state === MilestoneState.DONE)
    return <span className="size-2.5 rounded-full bg-primary shrink-0" />;
  if (state === MilestoneState.IN_PROGRESS)
    return <span className="size-2.5 rounded-full border-2 border-primary bg-primary/20 shrink-0" />;
  if (state === MilestoneState.WARNING)
    return <span className="size-2.5 rounded-full bg-amber-400 shrink-0" />;
  if (state === MilestoneState.BLOCKED)
    return <span className="size-2.5 rounded-full bg-destructive/60 shrink-0" />;
  return <span className="size-2.5 rounded-full border border-muted-foreground/30 bg-muted shrink-0" />;
}

function MilestonesStrip({ milestones }: { milestones: Milestone[] }) {
  return (
    <div className="flex items-center overflow-x-auto py-1 px-0.5">
      {milestones.map((m, idx) => {
        const isLast = idx === milestones.length - 1;
        const isDone = m.state === MilestoneState.DONE;
        const isNow = m.state === MilestoneState.IN_PROGRESS;
        const isWarning = m.state === MilestoneState.WARNING;
        const isBlocked = m.state === MilestoneState.BLOCKED;

        const circleCls = isDone
          ? 'bg-green-600 ring-green-600 text-white'
          : isNow
          ? 'bg-white ring-yellow-400 text-yellow-600'
          : isWarning
          ? 'bg-white ring-amber-500 text-amber-600'
          : isBlocked
          ? 'bg-white ring-red-400 text-red-500'
          : 'bg-muted ring-border text-muted-foreground';

        const labelCls = isDone
          ? 'text-green-600'
          : isNow
          ? 'text-yellow-600 font-semibold'
          : isWarning
          ? 'text-amber-600'
          : isBlocked
          ? 'text-red-500'
          : 'text-muted-foreground';

        const connectorCls = isDone ? 'bg-green-400' : 'bg-border';

        return (
          <div key={m.milestoneNo} className="flex flex-1 items-center min-w-0">
            <div
              className="flex items-center gap-1.5 shrink-0"
              title={`M${m.milestoneNo}: ${m.label}`}
            >
              <div
                className={cn(
                  'flex size-4 items-center justify-center rounded-full text-[9px] font-semibold ring-2 transition-colors shrink-0',
                  circleCls
                )}
              >
                {isDone ? <Check className="size-2" /> : m.milestoneNo}
              </div>
              <span className={cn('whitespace-nowrap text-[10px]', labelCls)}>
                {m.label}
              </span>
            </div>
            {!isLast && (
              <div className={cn('h-0.5 flex-1 min-w-[6px] mx-1.5', connectorCls)} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function GateIcon({ status }: { status: GateStatus }) {
  if (status === GateStatus.PASS)
    return <CheckCircle2 className="size-3 text-green-600 shrink-0" />;
  if (status === GateStatus.WARN)
    return <AlertTriangle className="size-3 text-amber-500 shrink-0" />;
  return <XCircle className="size-3 text-destructive shrink-0" />;
}

const BUCKET_FIX_ROUTES: Record<number, string> = {
  1: 'key-data',
  2: 'census-workbench',
  3: 'plans',
  4: 'sales-dispatch',
  5: 'commercial-rate-card',
};

function ReadinessPanel({
  report,
  rfqId,
}: {
  report: ReturnType<typeof computeReadinessGates>;
  rfqId: string;
}) {
  const base = `/rfqs/${rfqId}`;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        {report.failingCount > 0 ? (
          <span className="text-[11px] font-medium text-destructive">
            {report.failingCount} bucket{report.failingCount !== 1 ? 's' : ''} failing
          </span>
        ) : (
          <span className="text-[11px] font-medium text-green-600 flex items-center gap-1">
            <CheckCircle2 className="size-3" /> All gates passing
          </span>
        )}
        {report.issuanceReady && (
          <span className="text-[9px] bg-green-50 text-green-700 border border-green-200 rounded-full px-1.5 py-0.5">
            Ready to issue
          </span>
        )}
      </div>
      {report.buckets.map((bucket) => {
        const fixRoute = `${base}/${BUCKET_FIX_ROUTES[bucket.bucketNo] ?? 'key-data'}`;
        return (
          <div key={bucket.bucketNo} className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <GateIcon status={bucket.overall} />
              <span className="text-[11px] font-semibold text-foreground flex-1">
                {bucket.label}
              </span>
              <Link href={fixRoute} className="text-[10px] text-primary hover:underline shrink-0">
                Open →
              </Link>
            </div>
            <div className="flex flex-col gap-0.5 pl-4">
              {bucket.gates.map((g) => (
                <div key={g.key} className="flex items-start gap-1.5">
                  <GateIcon status={g.status} />
                  <div className="flex flex-col min-w-0 flex-1">
                    <div className="flex items-start gap-1">
                      <span
                        className={cn(
                          'text-[10px] leading-4 flex-1',
                          g.status === GateStatus.PASS ? 'text-muted-foreground' : 'text-foreground'
                        )}
                      >
                        {g.label}
                      </span>
                      {g.status === GateStatus.FAIL && (
                        <Link href={fixRoute} className="text-[10px] text-primary hover:underline shrink-0 leading-4">
                          Fix
                        </Link>
                      )}
                    </div>
                    {g.status !== GateStatus.PASS && g.detail && (
                      <span className="text-[9px] text-muted-foreground">{g.detail}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const DOC_TYPE_LABEL: Record<DocumentType, string> = {
  [DocumentType.SIGNED_PROPOSAL]: 'Signed Proposal',
  [DocumentType.QUOTE_ACCEPTANCE]: 'Quote Acceptance',
  [DocumentType.BOARD_RESOLUTION]: 'Board Resolution',
  [DocumentType.FINAL_PLACEMENT_LETTER]: 'Placement Letter',
  [DocumentType.OTHER]: 'Other',
};

const DOC_STATUS_META: Record<DocumentStatus, { label: string; className: string }> = {
  [DocumentStatus.DRAFT]:    { label: 'Draft',    className: 'text-amber-700 bg-amber-50 border-amber-200' },
  [DocumentStatus.SIGNED]:   { label: 'Signed',   className: 'text-green-700 bg-green-50 border-green-200' },
  [DocumentStatus.APPROVED]: { label: 'Approved', className: 'text-blue-700 bg-blue-50 border-blue-200' },
};

function DocumentsPanel({ documents }: { documents: Document[] }) {
  if (documents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
        <FileText className="size-8 text-muted-foreground/40" />
        <p className="text-[11px] text-muted-foreground">No documents yet.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {documents.map((doc) => {
        const meta = DOC_STATUS_META[doc.status];
        const isUploaded = doc.source === 'upload';
        return (
          <div key={doc.documentId} className="rounded-lg border border-border bg-card px-3 py-2 flex flex-col gap-1">
            <div className="flex items-start gap-2">
              <div className="mt-0.5 shrink-0">
                {isUploaded
                  ? <Upload className="size-3 text-muted-foreground" />
                  : <Cpu className="size-3 text-violet-400" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium leading-tight truncate">{doc.name}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{DOC_TYPE_LABEL[doc.type]}</p>
              </div>
              <span className={cn('shrink-0 text-[9px] font-medium border rounded-full px-1.5 py-0.5', meta.className)}>
                {meta.label}
              </span>
            </div>
            <p className="text-[9px] text-muted-foreground pl-5">
              {new Date(doc.uploadedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            </p>
          </div>
        );
      })}
    </div>
  );
}

const STATUS_META: Record<VersionStatus, { label: string; className: string }> = {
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

// Active version number colour matches status
const STATUS_NUMBER_COLOR: Partial<Record<VersionStatus, string>> = {
  [VersionStatus.DRAFT]:             'text-slate-600',
  [VersionStatus.UW_REFERRED]:       'text-amber-600',
  [VersionStatus.EVALUATED]:         'text-blue-600',
  [VersionStatus.PRICING_REQUESTED]: 'text-amber-600',
  [VersionStatus.RATED]:             'text-blue-600',
  [VersionStatus.SUBMITTED]:         'text-blue-600',
  [VersionStatus.SHARED]:            'text-blue-600',
  [VersionStatus.SENT_TO_CLIENT]:    'text-blue-600',
  [VersionStatus.SELECTED]:          'text-amber-600',
  [VersionStatus.FROZEN]:            'text-green-600',
  [VersionStatus.ARCHIVED]:          'text-gray-500',
  [VersionStatus.WITHDRAWN]:         'text-rose-600',
};

function CompactVersionCard({
  version,
  isActive,
  isExpanded,
  priceEntry,
  discountPct,
  planCount,
  isMostCompetitive,
  isMostProfitable,
  isHighestPremium,
  isLowestLR,
  onSwitch,
  onToggleExpand,
}: {
  version: QuoteVersion;
  isActive: boolean;
  isExpanded: boolean;
  priceEntry?: { finalPremiumInclGst: number; modelFactor: number };
  discountPct?: number;
  planCount: number;
  isMostCompetitive: boolean;
  isMostProfitable: boolean;
  isHighestPremium: boolean;
  isLowestLR: boolean;
  onSwitch: () => void;
  onToggleExpand: () => void;
}) {
  const meta = STATUS_META[version.status];
  const isFrozen = version.status === VersionStatus.FROZEN;

  // Collapsed metrics description
  const metricParts: string[] = [];
  if (priceEntry) metricParts.push(`₹${(priceEntry.finalPremiumInclGst / 100000).toFixed(1)}L`);
  if (planCount > 0) metricParts.push(`${planCount} plan${planCount !== 1 ? 's' : ''}`);
  if (priceEntry) metricParts.push(`${(priceEntry.modelFactor * 100).toFixed(0)}% LR`);
  if (discountPct != null) metricParts.push(`${discountPct}% disc.`);

  const hasBadge = isMostCompetitive || isMostProfitable;
  const boxCls = isMostCompetitive
    ? 'rounded-xl bg-emerald-50 pt-1.5 px-0.5 pb-0.5 flex flex-col gap-1.5'
    : 'rounded-xl bg-indigo-50 pt-1.5 px-0.5 pb-0.5 flex flex-col gap-1.5';

  return (
    <div className={cn('w-full shrink-0 transition-all', hasBadge && boxCls)}>

      {/* ── Badge label(s) outside the card, inside the coloured box ── */}
      {hasBadge && (
        <div className="px-1.5 flex items-center gap-2">
          {isMostCompetitive && (
            <span className="text-[9px] font-bold text-emerald-700 uppercase tracking-wide">↓ Lowest Premium</span>
          )}
          {isMostCompetitive && isMostProfitable && (
            <span className="text-[9px] text-emerald-400">&middot;</span>
          )}
          {isMostProfitable && (
            <span className={cn('text-[9px] font-bold uppercase tracking-wide', isMostCompetitive ? 'text-emerald-700' : 'text-indigo-700')}>↑ Max Profit</span>
          )}
        </div>
      )}

      {/* ── Card body ── */}
      <div className={cn(
        'w-full rounded-xl border overflow-hidden flex flex-col',
        isActive ? 'bg-muted border-border' : 'border-border/40 bg-card',
      )}>

        {/* ── Header (always visible, clicking selects the version) ── */}
      <div
        role="button"
        tabIndex={0}
        onClick={onSwitch}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSwitch(); }}
        className={cn('w-full text-left px-3 pt-2.5 pb-2 hover:bg-black/[0.02] transition-colors cursor-pointer', !isExpanded && 'pb-2.5')}
      >
        <div className="flex items-start justify-between gap-1.5 mb-1">
          <div className="flex items-center gap-1 min-w-0">
            <span className={cn('text-base font-semibold tabular-nums leading-none shrink-0', isActive ? 'text-foreground' : 'text-muted-foreground')}>
              V{version.versionNo}
            </span>
            {isFrozen && <Lock className="size-3 text-muted-foreground shrink-0" />}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {meta && (
              <span className={cn('text-[9px] font-semibold border rounded-full px-1.5 py-0.5 uppercase tracking-wide leading-none', meta.className)}>
                {meta.label}
              </span>
            )}
            {/* Expand / collapse toggle — stops propagation so it doesn't select */}
            <button
              type="button"
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
              onClick={(e) => { e.stopPropagation(); onToggleExpand(); }}
              className="p-0.5 rounded hover:bg-muted-foreground/10 text-muted-foreground/50 hover:text-muted-foreground transition-colors"
            >
              <ChevronDown className={cn('size-3.5 transition-transform duration-200', isExpanded && 'rotate-180')} />
            </button>
          </div>
        </div>
        <p className={cn('text-[12px] font-semibold line-clamp-2 leading-snug', isActive ? 'text-foreground' : 'text-muted-foreground')}>{version.name}</p>
        {/* Collapsed metrics strip */}
        {!isExpanded && metricParts.length > 0 && (
          <p className="text-[10px] text-muted-foreground mt-1 leading-snug">{metricParts.join(' · ')}</p>
        )}
      </div>{/* end header div */}

      {/* ── Metrics 2×2 grid (expanded only) ── */}
      {isExpanded && (
        <div className="grid grid-cols-2 border-t border-border/40">
          <div className="px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground mb-1 whitespace-nowrap">Premium</p>
            {priceEntry ? (
              <p className={cn('text-[12px] font-semibold tabular-nums leading-none', isMostCompetitive ? 'text-emerald-600' : isHighestPremium ? 'text-red-500' : isActive ? 'text-foreground' : 'text-muted-foreground')}>
                ₹{(priceEntry.finalPremiumInclGst / 100000).toFixed(1)}L
              </p>
            ) : <p className="text-[11px] text-muted-foreground">—</p>}
          </div>
          <div className="px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground mb-1 whitespace-nowrap">Plans</p>
            {planCount > 0 ? (
              <p className={cn('text-[12px] font-semibold tabular-nums leading-none', isActive ? 'text-foreground' : 'text-muted-foreground')}>{planCount}</p>
            ) : <p className="text-[11px] text-muted-foreground">—</p>}
          </div>
          <div className="px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground mb-1 whitespace-nowrap">LR</p>
            {priceEntry ? (
              <p className={cn('text-[12px] font-semibold tabular-nums leading-none', isMostProfitable ? 'text-emerald-600' : isLowestLR ? 'text-red-500' : isActive ? 'text-foreground' : 'text-muted-foreground')}>
                {(priceEntry.modelFactor * 100).toFixed(0)}%
              </p>
            ) : <p className="text-[11px] text-muted-foreground">—</p>}
          </div>
          <div className="px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground mb-1 whitespace-nowrap">Discount</p>
            {discountPct != null ? (
              <p className={cn('text-[12px] font-semibold tabular-nums leading-none', isActive ? 'text-foreground' : 'text-muted-foreground')}>{discountPct}%</p>
            ) : <p className="text-[11px] text-muted-foreground">—</p>}
          </div>
        </div>
      )}
      </div>{/* end card body */}
    </div>
  );
}

// ─── Journey panels ───────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2 mt-4 first:mt-0">
      {children}
    </p>
  );
}

function KVRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-border/40 last:border-0 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground text-right max-w-[55%] truncate">{value ?? '—'}</span>
    </div>
  );
}

function EmptyState({ icon: Icon, message }: { icon: React.ElementType; message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
      <Icon className="size-8 text-muted-foreground/30" />
      <p className="text-xs text-muted-foreground">{message}</p>
    </div>
  );
}

// ── 1. Policy Details ────────────────────────────────────────────────────────

function PolicyDetailsPanel({ bundle }: { bundle: { policyConfig: import('@/lib/types').PolicyConfig; defaultPlanStructure: import('@/lib/types').DefaultPlanStructure; policyDetails?: import('@/lib/types').PolicyDetails; finalPlacement?: import('@/lib/types').FinalPlacement; livesCovered: string; lob: string; sumAssuredBasis: string; coverPattern: string; termBasis: string; masterPolicyNumber?: string; issuedAt?: string; effectiveDate?: string } }) {
  const { policyConfig, defaultPlanStructure, policyDetails, finalPlacement, livesCovered, lob, sumAssuredBasis, coverPattern, termBasis, masterPolicyNumber, issuedAt, effectiveDate } = bundle;
  return (
    <div className="flex flex-col">
      <SectionLabel>Policy Configuration</SectionLabel>
      <div className="rounded-xl border border-border bg-card px-3 overflow-hidden">
        <KVRow label="LOB" value={lob} />
        <KVRow label="Effective Date" value={effectiveDate ?? '—'} />
        <KVRow label="Lives Covered" value={livesCovered} />
        <KVRow label="Sum Assured Basis" value={sumAssuredBasis} />
        <KVRow label="Cover Pattern" value={coverPattern} />
        <KVRow label="Term Basis" value={termBasis} />
        <KVRow label="Billing Frequency" value={policyConfig.billingFrequency} />
        <KVRow label="Collection Method" value={policyConfig.collectionMethod} />
        <KVRow label="Grace Period" value={`${policyConfig.gracePeriodDays} days`} />
        <KVRow label="Subsidiaries Enabled" value={policyConfig.subsidiariesEnabled ? 'Yes' : 'No'} />
        {policyConfig.policyYearStart && <KVRow label="Policy Year Start" value={policyConfig.policyYearStart} />}
        {policyConfig.policyYearEnd && <KVRow label="Policy Year End" value={policyConfig.policyYearEnd} />}
      </div>

      <SectionLabel>Plan Structure</SectionLabel>
      <div className="rounded-xl border border-border bg-card px-3 overflow-hidden">
        <KVRow label="Plan Structure" value={defaultPlanStructure.planStructure} />
        <KVRow label="Grade Mapping" value={defaultPlanStructure.gradeMapping ? 'Yes' : 'No'} />
        {defaultPlanStructure.defaultPlanCount != null && (
          <KVRow label="Default Plan Count" value={defaultPlanStructure.defaultPlanCount} />
        )}
        <KVRow label="Pricing Basis" value={defaultPlanStructure.pricingBasis} />
      </div>

      {(masterPolicyNumber || issuedAt) && (
        <>
          <SectionLabel>Issuance</SectionLabel>
          <div className="rounded-xl border border-border bg-card px-3 overflow-hidden">
            {masterPolicyNumber && <KVRow label="Master Policy No." value={masterPolicyNumber} />}
            {issuedAt && <KVRow label="Issued At" value={new Date(issuedAt).toLocaleDateString('en-GB')} />}
          </div>
        </>
      )}

      {policyDetails && Object.values(policyDetails).some(Boolean) && (
        <>
          <SectionLabel>Policy Details</SectionLabel>
          <div className="rounded-xl border border-border bg-card px-3 overflow-hidden">
            {policyDetails.reinsuranceMethod && <KVRow label="Reinsurance Method" value={policyDetails.reinsuranceMethod} />}
            {policyDetails.signingDate && <KVRow label="Signing Date" value={policyDetails.signingDate} />}
            {policyDetails.specialTerms && <KVRow label="Special Terms" value={policyDetails.specialTerms} />}
            {policyDetails.renewalTerms && <KVRow label="Renewal Terms" value={policyDetails.renewalTerms} />}
            {policyDetails.endorsementSchedule && <KVRow label="Endorsement Schedule" value={policyDetails.endorsementSchedule} />}
          </div>
        </>
      )}

      {finalPlacement && Object.values(finalPlacement).some(Boolean) && (
        <>
          <SectionLabel>Final Placement</SectionLabel>
          <div className="rounded-xl border border-border bg-card px-3 overflow-hidden">
            {finalPlacement.placementDate && <KVRow label="Placement Date" value={finalPlacement.placementDate} />}
            {finalPlacement.broker && <KVRow label="Broker" value={finalPlacement.broker} />}
            {finalPlacement.commissionPct != null && <KVRow label="Commission" value={`${finalPlacement.commissionPct}%`} />}
            {finalPlacement.finalPremiumConfirmed != null && <KVRow label="Confirmed Premium" value={fmtINRPanel(finalPlacement.finalPremiumConfirmed)} />}
            {finalPlacement.policyDeliveredDate && <KVRow label="Policy Delivered" value={finalPlacement.policyDeliveredDate} />}
            {finalPlacement.placementNotes && <KVRow label="Notes" value={finalPlacement.placementNotes} />}
          </div>
        </>
      )}
    </div>
  );
}

// ── 2. Subsidiaries ──────────────────────────────────────────────────────────

function SubsidiariesPanel({ subsidiaries }: { subsidiaries: Subsidiary[] }) {
  if (subsidiaries.length === 0) {
    return <EmptyState icon={Building} message="No subsidiaries linked to this RFQ." />;
  }
  const activeSubs = subsidiaries.filter((s) => s.status === 'ACTIVE').length;
  return (
    <div className="flex flex-col">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="rounded-xl border border-border bg-card px-4 py-3">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Subsidiaries</p>
          <p className="text-xl font-semibold tabular-nums mt-0.5">{subsidiaries.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-3">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Active</p>
          <p className="text-xl font-semibold tabular-nums mt-0.5">{activeSubs}</p>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="grid grid-cols-[auto_1fr_auto_auto] px-4 py-1.5 text-[10px] font-semibold text-muted-foreground border-b border-border/40 uppercase tracking-wide">
          <span className="mr-3">Code</span>
          <span>Name</span>
          <span className="text-right mr-4">Split</span>
          <span className="text-right">Status</span>
        </div>
        {subsidiaries.map((s, i) => (
          <div key={s.subsidiaryId} className={cn('grid grid-cols-[auto_1fr_auto_auto] items-center px-4 py-2.5 text-xs', i !== subsidiaries.length - 1 && 'border-b border-border/40')}>
            <div className="flex items-center gap-2 min-w-0 mr-3">
              <span className="font-mono font-semibold text-foreground">{s.code}</span>
            </div>
            <span className="font-medium truncate">{s.name}</span>
            <span className="text-muted-foreground text-[10px] font-mono mr-4">{s.billingSplitRule}</span>
            <span className="font-semibold tabular-nums text-right">{s.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── 3. Member Mapping ────────────────────────────────────────────────────────

function MemberMappingPanel({
  members,
  censusSummary,
  headcountData,
  gradeAllocations,
  versionId,
  plans,
}: {
  members: Member[];
  censusSummary?: import('@/lib/types').CensusSummary;
  headcountData?: HeadcountData;
  gradeAllocations: Record<string, Record<string, string>>;
  versionId: string;
  plans: Plan[];
}) {
  const gradeMap = gradeAllocations[versionId] ?? {};
  const totalLives = censusSummary?.totalLives ?? headcountData?.totalLives ?? members.length;
  const quality = censusSummary?.quality?.trafficLight;
  const qualityMeta = quality === 'Good'
    ? { label: 'Good', className: 'bg-green-50 text-green-700 border-green-200' }
    : quality === 'Average'
    ? { label: 'Average', className: 'bg-amber-50 text-amber-700 border-amber-200' }
    : quality
    ? { label: 'Poor', className: 'bg-red-50 text-red-700 border-red-200' }
    : null;

  return (
    <div className="flex flex-col">
      {/* Summary bar */}
      <div className="rounded-xl border border-border bg-card px-3 mb-4 overflow-hidden">
        <KVRow label="Total Lives" value={totalLives.toLocaleString('en-IN')} />
        {qualityMeta && (
          <KVRow label="Census Quality" value={
            <span className={cn('text-[10px] font-medium border rounded-full px-2 py-0.5', qualityMeta.className)}>{qualityMeta.label}</span>
          } />
        )}
      </div>

      {/* Grade ↔ Plan mapping */}
      {Object.keys(gradeMap).length > 0 && (
        <>
          <SectionLabel>Grade → Plan Mapping</SectionLabel>
          <div className="rounded-xl border border-border bg-card px-3 mb-4 overflow-hidden">
            {Object.entries(gradeMap).map(([grade, planId]) => {
              const planName = plans.find((p) => p.planId === planId)?.name ?? planId;
              return <KVRow key={grade} label={grade} value={planName} />;
            })}
          </div>
        </>
      )}

      {/* Headcount by grade */}
      {headcountData && headcountData.grades.length > 0 && (
        <>
          <SectionLabel>Headcount by Grade</SectionLabel>
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="grid grid-cols-4 gap-0 px-3 py-1.5 text-[10px] font-semibold text-muted-foreground border-b border-border/40">
              <span>Grade</span>
              <span className="text-right">Lives</span>
              <span className="text-right">Avg Salary</span>
              <span className="text-right">Avg SA</span>
            </div>
            {headcountData.grades.map((row) => (
              <div key={row.grade} className="grid grid-cols-4 gap-0 px-3 py-1.5 text-xs border-b border-border/40 last:border-0">
                <span className="font-medium">{row.grade}</span>
                <span className="text-right tabular-nums">{row.lives}</span>
                <span className="text-right tabular-nums text-muted-foreground">{fmtINRPanel(row.avgSalary)}</span>
                <span className="text-right tabular-nums text-muted-foreground">{fmtINRPanel(row.avgSumAssured)}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Member list */}
      {members.length > 0 && (
        <>
          <SectionLabel>Members ({members.length})</SectionLabel>
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            {members.slice(0, 50).map((m, i) => (
              <div key={m.memberNumber} className={cn('flex items-center gap-3 px-3 py-2 text-xs', i !== 0 && 'border-t border-border/40')}>
                <div className="size-6 rounded-full bg-muted flex items-center justify-center shrink-0 text-[9px] font-semibold text-muted-foreground">
                  {m.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{m.name}</p>
                  <p className="text-[10px] text-muted-foreground">{m.grade} · {m.gender} · {new Date(m.dateOfBirth).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                </div>
                <span className="text-right tabular-nums text-muted-foreground shrink-0">{fmtINRPanel(m.sumAssured)}</span>
              </div>
            ))}
            {members.length > 50 && (
              <p className="text-center text-[10px] text-muted-foreground py-2">+{members.length - 50} more</p>
            )}
          </div>
        </>
      )}

      {members.length === 0 && !headcountData && (
        <EmptyState icon={Users} message="No member data uploaded yet." />
      )}
    </div>
  );
}

// ── 4. Claims Experience ─────────────────────────────────────────────────────

function ClaimsPanel({ claimsExperience }: { claimsExperience?: ClaimsExperience }) {
  if (!claimsExperience || claimsExperience.years.length === 0) {
    return <EmptyState icon={Activity} message="No claims experience data available." />;
  }
  const { years, largeLosses } = claimsExperience;
  const avgLR = years.reduce((s, y) => s + y.lossRatio, 0) / years.length;
  return (
    <div className="flex flex-col">
      <SectionLabel>Year-on-Year Experience</SectionLabel>
      <div className="rounded-xl border border-border bg-card overflow-hidden mb-4">
        <div className="grid grid-cols-5 px-3 py-1.5 text-[10px] font-semibold text-muted-foreground border-b border-border/40">
          <span>Year</span>
          <span className="text-right">Lives</span>
          <span className="text-right">Premium</span>
          <span className="text-right">Claims</span>
          <span className="text-right">LR</span>
        </div>
        {years.map((y) => (
          <div key={y.year} className="grid grid-cols-5 px-3 py-2 text-xs border-b border-border/40 last:border-0">
            <span className="font-medium">{y.year}</span>
            <span className="text-right tabular-nums">{y.lives.toLocaleString('en-IN')}</span>
            <span className="text-right tabular-nums text-muted-foreground">{fmtINRPanel(y.premium)}</span>
            <span className="text-right tabular-nums text-muted-foreground">{fmtINRPanel(y.claims)}</span>
            <span className={cn('text-right tabular-nums font-semibold', y.lossRatio >= 0.85 ? 'text-red-600' : y.lossRatio >= 0.7 ? 'text-amber-600' : 'text-green-600')}>
              {(y.lossRatio * 100).toFixed(0)}%
            </span>
          </div>
        ))}
        <div className="grid grid-cols-5 px-3 py-1.5 text-[10px] font-semibold bg-muted/40 border-t border-border/40">
          <span className="col-span-4 text-muted-foreground">Avg Loss Ratio</span>
          <span className={cn('text-right tabular-nums', avgLR >= 0.85 ? 'text-red-600' : avgLR >= 0.7 ? 'text-amber-600' : 'text-green-600')}>
            {(avgLR * 100).toFixed(0)}%
          </span>
        </div>
      </div>

      {largeLosses.length > 0 && (
        <>
          <SectionLabel>Large Losses ({largeLosses.length})</SectionLabel>
          <div className="flex flex-col gap-2">
            {largeLosses.map((ll) => (
              <div key={ll.id} className="rounded-xl border border-amber-200 bg-amber-50/40 px-4 py-3 flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-800">{ll.cause}</span>
                  <span className="text-xs font-bold tabular-nums text-amber-700">{fmtINRPanel(ll.amount)}</span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-amber-600">
                  <span>{ll.year}</span>
                  {ll.note && <span>· {ll.note}</span>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── 5a. Plans tab panel (spec-compliant, 4-panel layout) ─────────────────────

type RoutingVerdict =
  | 'PRE_APPROVED_STP'
  | 'NEEDS_PRICING'
  | 'NEEDS_UW'
  | 'PRICING_REQUESTED'
  | 'UW_REFERRED';

function deriveRoutingVerdict(
  plan: Plan,
  appetite?: import('@/lib/types').MphAppetite,
): RoutingVerdict {
  if (plan.handoffStatus === PlanHandoffStatus.PRICING_REQUESTED) return 'PRICING_REQUESTED';
  if (plan.handoffStatus === PlanHandoffStatus.UW_REFERRED) return 'UW_REFERRED';
  if (appetite?.preapprovedCardRef && plan.rateCardRef === appetite.preapprovedCardRef)
    return 'PRE_APPROVED_STP';
  if (!plan.rateCardRef) return 'NEEDS_PRICING';
  return 'NEEDS_UW';
}

const ROUTING_META: Record<RoutingVerdict, { label: string; cls: string }> = {
  PRE_APPROVED_STP:  { label: 'Pre-approved · STP', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  NEEDS_PRICING:     { label: 'Needs pricing',       cls: 'bg-amber-50  text-amber-700  border-amber-200'  },
  NEEDS_UW:          { label: 'Needs UW',            cls: 'bg-amber-50  text-amber-700  border-amber-200'  },
  PRICING_REQUESTED: { label: 'Pricing requested',   cls: 'bg-sky-50    text-sky-700    border-sky-200'    },
  UW_REFERRED:       { label: 'UW referred',         cls: 'bg-orange-50 text-orange-700 border-orange-200' },
};

const HANDOFF_META: Record<PlanHandoffStatus, { label: string; className: string }> = {
  [PlanHandoffStatus.DRAFT]:             { label: 'Draft',        className: 'bg-muted text-muted-foreground' },
  [PlanHandoffStatus.PRICING_REQUESTED]: { label: 'Pricing Req.', className: 'bg-amber-50 text-amber-700 border border-amber-200' },
  [PlanHandoffStatus.UW_REFERRED]:       { label: 'UW Referred',  className: 'bg-orange-50 text-orange-700 border border-orange-200' },
  [PlanHandoffStatus.PRICED]:            { label: 'Priced',       className: 'bg-green-50 text-green-700 border border-green-200' },
  [PlanHandoffStatus.RETURNED]:          { label: 'Returned',     className: 'bg-red-50 text-red-700 border border-red-200' },
};

const PLAN_TEMPLATES = [
  {
    id: 'GTL_GRADE_SLAB',
    name: 'Grade Slab Cover',
    description: '3-grade structure seeded from census data',
    tags: ['Grade-slab', 'Census-aware'],
    censusAware: true,
    custom: false,
  },
  {
    id: 'GTL_SALARY_MULT',
    name: 'Salary Multiple',
    description: 'Sum assured = N × annual salary for all members',
    tags: ['Salary Multiple'],
    censusAware: false,
    custom: false,
  },
  {
    id: 'GTL_FLAT',
    name: 'Flat Cover',
    description: 'Fixed sum assured — same for all eligible members',
    tags: ['Flat SI'],
    censusAware: false,
    custom: false,
  },
];

// ── PlanAllocationPanel ───────────────────────────────────────────────────────

function PlanAllocationPanel({
  rfqId,
  versionId,
  plans,
  gradeAllocations,
  headcountData,
  isFrozen,
}: {
  rfqId: string;
  versionId: string;
  plans: Plan[];
  gradeAllocations: Record<string, string>;
  headcountData?: import('@/lib/types').HeadcountData;
  isFrozen: boolean;
}) {
  const { bundle, updateBundle } = useRfqBundle();
  const router = useRouter();

  const gradeRows: { grade: string; lives: number; avgSalary: number; avgSI: number; allocatedTo: string }[] = (() => {
    if (headcountData?.grades?.length) {
      return headcountData.grades.map((g) => ({
        grade: g.grade, lives: g.lives, avgSalary: g.avgSalary, avgSI: g.avgSumAssured,
        allocatedTo: gradeAllocations[g.grade] ?? 'UNALLOCATED',
      }));
    }
    const keys = Object.keys(gradeAllocations);
    if (keys.length) {
      return keys.map((grade) => ({ grade, lives: 0, avgSalary: 0, avgSI: 0, allocatedTo: gradeAllocations[grade] ?? 'UNALLOCATED' }));
    }
    return [];
  })();

  const unallocatedCount = gradeRows.filter((r) => r.allocatedTo === 'UNALLOCATED').length;
  const hasCensus        = gradeRows.length > 0;
  const totalCensusLives = headcountData?.totalLives ?? gradeRows.reduce((s, r) => s + r.lives, 0);

  function fmtINR(n: number) {
    if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(1)}Cr`;
    if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
    return `₹${n.toLocaleString('en-IN')}`;
  }

  async function handleGradeAlloc(grade: string, planId: string) {
    if (!bundle || isFrozen) return;
    const newVersionAlloc = { ...gradeAllocations, [grade]: planId };
    const newFullAlloc    = { ...bundle.gradeAllocations, [versionId]: newVersionAlloc };
    updateBundle({ gradeAllocations: newFullAlloc });
    try {
      await fetch(`/api/rfqs/${rfqId}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gradeAllocations: newFullAlloc }),
      });
    } catch { /* optimistic */ }
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="flex flex-col gap-4 p-4">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-sm font-semibold text-foreground">Plan Allocation</h3>
          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1.5 px-2 text-muted-foreground"
            onClick={() => router.push(`/policy/quotes/${rfqId}?tab=headcount`)}>
            Headcount &amp; Grades <ArrowRight className="size-3" />
          </Button>
        </div>

        {/* Prerequisite checklist ribbon */}
        {(() => {
          const hasPlans     = plans.length > 0;
          const hasHeadcount = !!(headcountData && headcountData.totalLives > 0);
          const hasGrades    = !!(headcountData?.grades?.length);
          if (hasPlans && hasHeadcount && hasGrades) return null;
          const checks = [
            { chip: 'Plans',     title: 'At least 1 plan added to this version', ok: hasPlans },
            { chip: 'Headcount', title: 'Headcount data defined',                ok: hasHeadcount },
            { chip: 'Grades',    title: 'Grade structure defined',               ok: hasGrades },
          ];
          const failCount = checks.filter((c) => !c.ok).length;
          return (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-3.5 shrink-0 text-amber-600" />
                <p className="text-[11px] font-semibold text-amber-800 tracking-wide flex-1">
                  {failCount} required field{failCount > 1 ? 's' : ''} missing — allocation can&apos;t be completed
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {checks.map((c) => (
                  <span
                    key={c.chip}
                    title={c.title}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-default',
                      c.ok
                        ? 'bg-white border-emerald-200 text-emerald-700'
                        : 'bg-white border-amber-200 text-amber-700',
                    )}
                  >
                    <span className={cn('size-1.5 rounded-full shrink-0', c.ok ? 'bg-emerald-500' : 'bg-amber-400')} />
                    {c.chip}
                  </span>
                ))}
              </div>
            </div>
          );
        })()}

        {!hasCensus ? (
          <div className="rounded-xl border border-dashed border-border bg-card px-4 py-12 text-center">
            <Users className="size-5 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-xs font-medium text-muted-foreground">No headcount data yet</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Add employee grades and headcount to allocate lives to plans</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: 'Total Lives', value: totalCensusLives ? totalCensusLives.toLocaleString('en-IN') : '—', amber: false },
                { label: 'Grades',      value: String(gradeRows.length), amber: false },
                { label: 'Allocated',   value: `${gradeRows.length - unallocatedCount}/${gradeRows.length}`, amber: false },
                { label: 'Unallocated', value: String(unallocatedCount), amber: unallocatedCount > 0 },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl border border-border bg-card px-4 py-3.5 text-center">
                  <p className={cn('text-2xl font-black tabular-nums leading-none', kpi.amber ? 'text-amber-600' : kpi.value === '—' ? 'text-muted-foreground/40' : 'text-foreground')}>{kpi.value}</p>
                  <p className="text-[10px] font-semibold text-muted-foreground mt-2 uppercase tracking-widest">{kpi.label}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="grid grid-cols-[1fr_1fr_1fr_1fr_2fr] gap-3 px-5 py-2.5 border-b border-border/40 bg-muted/20">
                {['Grade','Lives','Avg Salary','Avg SI','Allocated to'].map((h) => (
                  <p key={h} className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">{h}</p>
                ))}
              </div>
              <div className="px-5 pt-3 pb-4 flex flex-col gap-1.5">
                {gradeRows.map((row) => {
                  const maxLives  = Math.max(...gradeRows.map((r) => r.lives), 1);
                  const pct       = totalCensusLives > 0 ? parseFloat(((row.lives / totalCensusLives) * 100).toFixed(1)) : 0;
                  const barW      = Math.round((row.lives / maxLives) * 100);
                  const isUnalloc = row.allocatedTo === 'UNALLOCATED';
                  const allocName = plans.find((p) => p.planId === row.allocatedTo)?.name;
                  return (
                    <div key={row.grade} className={cn('rounded-lg border bg-muted/10 px-3 py-2.5', isUnalloc && plans.length > 0 ? 'border-amber-200' : 'border-border/40')}>
                      <div className="grid grid-cols-[1fr_1fr_1fr_1fr_2fr] gap-3 items-center">
                        <span className="font-mono font-bold text-sm">{row.grade || '—'}</span>
                        <div>
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="text-xs font-medium tabular-nums">{row.lives.toLocaleString()}</span>
                            <span className="text-[10px] text-muted-foreground">{pct}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-foreground/25 transition-all" style={{ width: `${barW}%` }} />
                          </div>
                        </div>
                        <p className="text-xs font-medium">{row.avgSalary ? fmtINR(row.avgSalary) : '—'}</p>
                        <p className="text-xs font-medium">{row.avgSI ? fmtINR(row.avgSI) : '—'}</p>
                        <div>
                          {plans.length === 0 ? (
                            <span className="text-[10px] text-muted-foreground/70 italic">No plans yet</span>
                          ) : isFrozen ? (
                            <span className={cn('text-xs', isUnalloc ? 'text-amber-600 italic' : 'text-foreground')}>
                              {isUnalloc ? 'Unallocated' : allocName ?? row.allocatedTo}
                            </span>
                          ) : (
                            <select
                              value={row.allocatedTo}
                              onChange={(e) => handleGradeAlloc(row.grade, e.target.value)}
                              className="w-full text-xs rounded border border-border bg-background px-2 py-1 text-foreground focus:ring-1 focus:ring-ring"
                            >
                              <option value="UNALLOCATED">— Unallocated —</option>
                              {plans.map((p) => <option key={p.planId} value={p.planId}>{p.name}</option>)}
                            </select>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── PlansPanel ────────────────────────────────────────────────────────────────

function PlansPanel({
  rfqId,
  versionId,
  versionNo,
  plans,
  gradeAllocations,
  priceRun,
  mphAppetite,
  subsidiaries,
  headcountData,
  isFrozen,
}: {
  rfqId: string;
  versionId: string;
  versionNo: number;
  plans: Plan[];
  gradeAllocations: Record<string, string>;
  priceRun: PriceRun | null;
  mphAppetite?: import('@/lib/types').MphAppetite;
  subsidiaries: Subsidiary[];
  headcountData?: import('@/lib/types').HeadcountData;
  isFrozen: boolean;
}) {
  const router = useRouter();
  const [lobFilter, setLobFilter]         = useState<'ALL' | 'GTL'>('ALL');
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(plans[0]?.planId ?? null);
  const summaryScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { summaryScrollRef.current?.scrollTo({ top: 0 }); }, [selectedPlanId]);

  const filteredPlans = lobFilter === 'ALL' ? plans : plans.filter((p) => (p.productCode ?? '').startsWith('GTL'));

  const gradeRows: { grade: string; lives: number; allocatedTo: string }[] = (() => {
    if (headcountData?.grades?.length) {
      return headcountData.grades.map((g) => ({
        grade: g.grade, lives: g.lives, allocatedTo: gradeAllocations[g.grade] ?? 'UNALLOCATED',
      }));
    }
    return Object.keys(gradeAllocations).map((grade) => ({ grade, lives: 0, allocatedTo: gradeAllocations[grade] ?? 'UNALLOCATED' }));
  })();

  function fmtINR(n: number) {
    if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(1)}Cr`;
    if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
    return `₹${n.toLocaleString('en-IN')}`;
  }

  const selectedPlan = plans.find((p) => p.planId === selectedPlanId) ?? plans[0] ?? null;
  const rateCard     = selectedPlan ? RATE_CARDS.find((c) => c.ref === selectedPlan.rateCardRef) : null;
  const product      = selectedPlan ? PRODUCT_CATALOG.find((p) => p.id === selectedPlan.productCode) : null;
  const livesForPlan = gradeRows.filter((g) => g.allocatedTo === (selectedPlan?.planId ?? '')).reduce((s, g) => s + g.lives, 0);
  const planPrice    = selectedPlan ? priceRun?.byPlan?.[selectedPlan.planId] : null;

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">

      {/* ── Left: plans list ──────────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">

        {/* Subtitle row */}
        <div className="px-4 border-b border-border/40 shrink-0 flex items-center justify-between gap-2 min-h-[46px]">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground leading-none">Plans</h3>
            <p className="text-[10px] text-muted-foreground leading-none mt-0.5">
              {filteredPlans.length} plan{filteredPlans.length !== 1 ? 's' : ''} on this version
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isFrozen ? (
              <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground bg-muted rounded-md px-2.5 py-1 border border-border/40">
                <Lock className="size-3 shrink-0" /><span>Frozen</span>
              </div>
            ) : (
              <div className="flex items-center -space-x-px">
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5 rounded-r-none pr-2.5"
                  onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}`)}>
                  <Plus className="size-3" /> Add plan
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="outline" className="h-7 w-6 rounded-l-none px-0">
                      <ChevronDown className="size-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <DropdownMenuLabel className="text-xs text-muted-foreground font-medium">Start from a template</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {PLAN_TEMPLATES.map((t) => (
                      <DropdownMenuItem key={t.id} className="flex flex-col items-start gap-0.5 py-2.5 cursor-pointer"
                        onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}&template=${t.id}`)}>
                        <span className="text-xs font-semibold text-foreground">{t.name}</span>
                        <span className="text-[11px] text-muted-foreground leading-snug">{t.description}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable plan cards */}
        <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="flex flex-col gap-4 p-4">

          {/* ── Missing data ribbon: no plans yet ── */}
          {plans.length === 0 && (
            <div
              className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex flex-col gap-2 cursor-pointer hover:bg-amber-100/60 hover:border-amber-300 transition-colors"
              onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}`)}
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-3.5 text-amber-500 shrink-0" />
                <p className="text-[11px] font-semibold text-amber-800 tracking-wide flex-1">
                  1 required field missing — pricing can&apos;t be dispatched
                </p>
                <ChevronRight className="size-3.5 text-amber-500 shrink-0" />
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span title="Add at least one plan to this version" className="inline-flex items-center gap-1.5 rounded-full bg-white border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 cursor-default">
                  <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
                  Plans
                </span>
              </div>
            </div>
          )}

          {/* Plan cards */}
          <div className="flex flex-col gap-2">
            {filteredPlans.map((plan) => {
              const verdict  = deriveRoutingVerdict(plan, mphAppetite);
              const routeMeta = ROUTING_META[verdict];
              const livesFor  = gradeRows.filter((g) => g.allocatedTo === plan.planId).reduce((s, g) => s + g.lives, 0);
              const planPriceItem = priceRun?.byPlan?.[plan.planId];
              const subName  = plan.subsidiaryScope && plan.subsidiaryScope !== 'WHOLE_GROUP'
                ? (subsidiaries.find((s) => s.subsidiaryId === plan.subsidiaryScope)?.name ?? plan.subsidiaryScope)
                : 'Whole group';
              const completenessColor = plan.completeness >= 80 ? 'bg-green-500' : plan.completeness >= 40 ? 'bg-amber-400' : 'bg-red-400';
              const isSelected = plan.planId === selectedPlan?.planId;

              return (
                <div
                  key={plan.planId}
                  className={cn(
                    'rounded-xl border overflow-hidden transition-all flex flex-col cursor-pointer shrink-0',
                    isSelected ? 'bg-muted border-border' : 'border-border/40 bg-card hover:bg-muted/50 hover:border-border/40',
                  )}
                  onClick={() => setSelectedPlanId(plan.planId)}
                >
                  <div className="grid grid-cols-[1fr_min-content_72px_116px_72px] items-stretch">
                    {/* Identity */}
                    <div className="px-5 py-3.5 border-r border-border/40 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        {plan.planNumber && <span className="text-[10px] font-mono text-muted-foreground/50">{plan.planNumber}</span>}
                        <span className={cn('text-[9px] font-semibold rounded-full px-2 py-0.5 border', routeMeta.cls)}>{routeMeta.label}</span>
                      </div>
                      <p className="text-sm font-bold text-foreground leading-tight">{plan.name}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {subName}{plan.productCode ? ` · ${plan.productCode}` : ''}
                      </p>
                    </div>
                    {/* Badges */}
                    <div className="px-3 py-3.5 border-r border-border/40 flex flex-col items-start justify-center gap-1.5">
                      <span className="text-[9px] font-medium bg-muted border border-border/40 rounded px-1.5 py-0.5 text-muted-foreground whitespace-nowrap leading-tight">{plan.coverPattern}</span>
                      <span className="text-[9px] font-medium bg-muted border border-border/40 rounded px-1.5 py-0.5 text-muted-foreground whitespace-nowrap leading-tight">{plan.sumAssuredBasis.replace(/_/g, ' ')}</span>
                    </div>
                    {/* Lives */}
                    <div className="px-4 py-3.5 border-r border-border/40 flex flex-col justify-center gap-1">
                      <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Lives</p>
                      <p className={cn('text-base font-black tabular-nums leading-none', livesFor ? 'text-foreground' : 'text-muted-foreground/25')}>{livesFor ? livesFor.toLocaleString() : '—'}</p>
                    </div>
                    {/* Est. Premium */}
                    <div className="px-4 py-3.5 flex flex-col justify-center gap-1">
                      <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground whitespace-nowrap">Est. Premium</p>
                      <p className={cn('text-base font-black tabular-nums leading-none', planPriceItem ? 'text-foreground' : 'text-muted-foreground/25')}>{planPriceItem ? fmtINR(planPriceItem.premium) : '—'}</p>
                    </div>
                    {/* Actions */}
                    <div className="border-l border-border/40 flex flex-row items-center justify-center gap-1 px-1.5">
                      <button type="button" title="Duplicate plan"
                        onClick={(e) => { e.stopPropagation(); router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}&cloneFrom=${plan.planId}`); }}
                        className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                        <Copy className="size-3.5" />
                      </button>
                      <button type="button" title={isFrozen ? 'Version is frozen' : 'Edit plan'} disabled={isFrozen}
                        onClick={(e) => { e.stopPropagation(); router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}&planId=${plan.planId}`); }}
                        className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors disabled:opacity-30 disabled:cursor-not-allowed">
                        <Pencil className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  {plan.completeness < 100 && (
                    <div className="h-0.5 bg-muted/60">
                      <div className={cn('h-full transition-all', completenessColor)} style={{ width: `${plan.completeness}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
            {filteredPlans.length === 0 && (
              <div className="rounded-xl border border-dashed border-border bg-card/50 px-4 py-12 flex flex-col items-center justify-center text-center">
                <Layers className="size-8 text-muted-foreground/20 mb-3" />
                <p className="text-sm font-medium text-muted-foreground">No plans yet</p>
                <p className="text-[11px] text-muted-foreground/60 mt-1">Use the Add plan button above to get started</p>
              </div>
            )}
          </div>
        </div>
        </div>
      </div>

      {/* ── Right: plan summary (hidden when no plans) ───────────────────── */}
      {filteredPlans.length > 0 && (
      <div ref={summaryScrollRef} className="w-72 shrink-0 border-l border-border/40 bg-muted/5 overflow-y-auto">
        {/* Subtitle row */}
        <div className="flex items-center justify-between px-4 py-3 shrink-0 border-b border-border/40 sticky top-0 bg-background z-10">
          <h3 className="text-sm font-semibold text-foreground">Plan Details</h3>
          {selectedPlan && (
            <div className="flex items-center gap-0.5">
              <button type="button" title="Duplicate plan"
                onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}&cloneFrom=${selectedPlan.planId}`)}
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                <Copy className="size-3.5" />
              </button>
              <button type="button" title={isFrozen ? 'Version is frozen' : 'Edit plan'} disabled={isFrozen}
                onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}&planId=${selectedPlan.planId}`)}
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors disabled:opacity-30 disabled:cursor-not-allowed">
                <Pencil className="size-3.5" />
              </button>
            </div>
          )}
        </div>
        <div className="px-3 py-4">
        {selectedPlan ? (
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            {/* Identity */}
            <div className="px-5 pt-5 pb-4 bg-gradient-to-b from-muted/40 to-transparent">
              <h2 className="text-lg font-bold leading-snug text-foreground break-words">{selectedPlan.name}</h2>
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {selectedPlan.planNumber && <span className="inline-flex items-center rounded border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground/80">{selectedPlan.planNumber}</span>}
                {selectedPlan.productCode && <span className="inline-flex items-center rounded border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground/80">{selectedPlan.productCode}</span>}
              </div>
              {(selectedPlan.effectiveFrom || selectedPlan.effectiveTo) && (
                <div className="mt-3 flex items-center gap-2">
                  {selectedPlan.effectiveFrom && (
                    <div className="flex-1 rounded-xl border bg-muted/20 px-3 py-2">
                      <span className="text-[9px] uppercase tracking-wider text-muted-foreground/60 block mb-1">From</span>
                      <div className="flex items-baseline gap-1 leading-none">
                        <span className="text-2xl font-bold tabular-nums text-foreground">{new Date(selectedPlan.effectiveFrom).toLocaleDateString('en-GB', { day: '2-digit' })}</span>
                        <span className="text-xs font-medium text-muted-foreground">{new Date(selectedPlan.effectiveFrom).toLocaleDateString('en-GB', { month: 'short' })}</span>
                      </div>
                      <span className="text-[10px] text-muted-foreground/70 block mt-0.5">{new Date(selectedPlan.effectiveFrom).toLocaleDateString('en-GB', { year: 'numeric' })}</span>
                    </div>
                  )}
                  <span className="text-muted-foreground/30 text-base shrink-0">→</span>
                  {selectedPlan.effectiveTo ? (
                    <div className="flex-1 rounded-xl border bg-muted/20 px-3 py-2">
                      <span className="text-[9px] uppercase tracking-wider text-muted-foreground/60 block mb-1">To</span>
                      <div className="flex items-baseline gap-1 leading-none">
                        <span className="text-2xl font-bold tabular-nums text-foreground">{new Date(selectedPlan.effectiveTo).toLocaleDateString('en-GB', { day: '2-digit' })}</span>
                        <span className="text-xs font-medium text-muted-foreground">{new Date(selectedPlan.effectiveTo).toLocaleDateString('en-GB', { month: 'short' })}</span>
                      </div>
                      <span className="text-[10px] text-muted-foreground/70 block mt-0.5">{new Date(selectedPlan.effectiveTo).toLocaleDateString('en-GB', { year: 'numeric' })}</span>
                    </div>
                  ) : <span className="text-xl font-bold text-muted-foreground/30">—</span>}
                </div>
              )}
            </div>

            <div className="h-px bg-border/40" />

            {/* Coverage */}
            <div className="px-5 py-4">
              <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2.5">Coverage</p>
              <div className="flex items-center gap-2.5 mb-3">
                <div className="rounded-lg border bg-muted/30 p-1.5 shrink-0">
                  {selectedPlan.sumAssuredBasis === SumAssuredBasis.FLAT
                    ? <Banknote className="size-4 text-foreground/70" />
                    : selectedPlan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE
                    ? <TrendingUp className="size-4 text-foreground/70" />
                    : <LayoutList className="size-4 text-foreground/70" />}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground">
                    {selectedPlan.sumAssuredBasis === SumAssuredBasis.FLAT ? 'Flat SI'
                      : selectedPlan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE ? 'Salary multiple'
                      : 'Grade slab'}
                  </p>
                  <p className="text-[10px] text-muted-foreground">{selectedPlan.coverPattern?.replace(/_/g, ' ')}</p>
                </div>
              </div>
              {selectedPlan.sumAssuredBasis === SumAssuredBasis.FLAT && selectedPlan.flatSi && (
                <div className="rounded-xl bg-muted/30 px-3 py-2 mb-2.5">
                  <p className="text-[9px] uppercase tracking-widest text-muted-foreground/70 mb-0.5">Default cover</p>
                  <p className="text-3xl font-bold tabular-nums tracking-tight text-foreground leading-none">₹{Number(selectedPlan.flatSi).toLocaleString('en-IN')}</p>
                </div>
              )}
              {selectedPlan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE && selectedPlan.salaryMultiple && (
                <div className="rounded-xl bg-muted/30 px-3 py-2 mb-2.5">
                  <p className="text-[9px] uppercase tracking-widest text-muted-foreground/70 mb-0.5">Salary multiple</p>
                  <p className="text-3xl font-bold tabular-nums tracking-tight text-foreground leading-none">
                    {selectedPlan.salaryMultiple}×<span className="text-base font-normal text-muted-foreground ml-1.5">salary</span>
                  </p>
                </div>
              )}
              {(selectedPlan.benefits?.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-1">
                  {selectedPlan.benefits!.slice(0, 3).map((b) => (
                    <span key={b} className="text-[9px] rounded-full bg-muted border px-2 py-0.5 text-muted-foreground">{b}</span>
                  ))}
                  {selectedPlan.benefits!.length > 3 && (
                    <span className="text-[9px] text-muted-foreground/60">+{selectedPlan.benefits!.length - 3} more</span>
                  )}
                </div>
              )}
            </div>

            <div className="h-px bg-border/40" />

            {/* Eligibility */}
            <div className="px-5 py-4">
              <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2.5">Eligibility</p>
              <div className="rounded-xl border border-dashed border-border/60 bg-muted/25 p-2.5">
                <div className="grid grid-cols-2 gap-x-2 gap-y-2">
                  {([
                    ['Entry age', selectedPlan.minEntryAge && selectedPlan.maxEntryAge ? `${selectedPlan.minEntryAge}–${selectedPlan.maxEntryAge}` : '—'],
                    ['Cessation', selectedPlan.cessationAge ? String(selectedPlan.cessationAge) : '—'],
                    ['Lives', selectedPlan.livesCovered?.replace(/_/g, ' ') ?? '—'],
                    ['Employment', selectedPlan.allowedEmploymentTypes?.length ? `${selectedPlan.allowedEmploymentTypes.length} types` : '—'],
                  ] as const).map(([k, v]) => (
                    <div key={k}>
                      <p className="text-[9px] uppercase tracking-wider text-muted-foreground/60">{k}</p>
                      <p className="text-[11px] font-semibold text-foreground">{v}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-px bg-border/40" />

            {/* UW & Rate card */}
            <div className="px-5 py-4">
              <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2.5">UW & Rate card</p>
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[10px] text-muted-foreground shrink-0">UW method</p>
                  <p className="text-xs font-semibold">{selectedPlan.uwMethod ?? '—'}</p>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[10px] text-muted-foreground shrink-0">FCL</p>
                  <p className="text-xs font-semibold">{selectedPlan.fclInherited ? 'Inherited' : (selectedPlan.fclPatternOverride?.replace(/_/g, ' ') ?? '—')}</p>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[10px] text-muted-foreground shrink-0">Evidence</p>
                  <p className="text-xs font-semibold text-right truncate max-w-[110px]">{selectedPlan.evidencePack?.replace(/_/g, ' ') ?? '—'}</p>
                </div>
                {rateCard && (
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[10px] text-muted-foreground shrink-0">Rate card</p>
                    <p className="text-xs font-semibold text-right truncate max-w-[110px]">{rateCard.name}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Pricing summary */}
            {(planPrice || livesForPlan > 0) && (
              <>
                <div className="h-px bg-border/40" />
                <div className="px-5 py-4">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2.5">Pricing</p>
                  <div className="space-y-2">
                    {livesForPlan > 0 && (
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[10px] text-muted-foreground shrink-0">Allocated lives</p>
                        <p className="text-xs font-semibold tabular-nums">{livesForPlan.toLocaleString('en-IN')}</p>
                      </div>
                    )}
                    {planPrice && (
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[10px] text-muted-foreground shrink-0">Est. premium</p>
                        <p className="text-xs font-semibold tabular-nums">{fmtINR(planPrice.premium)}</p>
                      </div>
                    )}
                    {planPrice?.effectiveDiscountPct != null && (
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[10px] text-muted-foreground shrink-0">Discount</p>
                        <p className="text-xs font-semibold tabular-nums">{planPrice.effectiveDiscountPct}%</p>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-40 text-center px-4">
            <p className="text-xs text-muted-foreground">Select a plan to see its summary</p>
          </div>
        )}
        </div>
      </div>
      )}
    </div>
  );
}

function fmtINRPanel(n: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
}

function PricingPanel({
  plans,
  priceRun,
  finalRateCard,
  mphAppetite,
  fclPolicy,
  versionId,
}: {
  plans: Plan[];
  priceRun: PriceRun | null;
  finalRateCard?: import('@/lib/types').FinalRateCard;
  mphAppetite?: import('@/lib/types').MphAppetite;
  fclPolicy: import('@/lib/types').FclPolicy;
  versionId: string;
}) {
  return (
    <div className="flex flex-col">
      {/* Plans */}
      <SectionLabel>Plans ({plans.length})</SectionLabel>
      {plans.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground italic">No plans in this version.</div>
      ) : (
        <div className="flex flex-col gap-2 mb-4">
          {plans.map((plan) => {
            const meta = HANDOFF_META[plan.handoffStatus];
            return (
              <div key={plan.planId} className="rounded-xl border border-border bg-card px-4 py-3 flex flex-col gap-2">
                <div className="flex items-start gap-2">
                  <span className="flex-1 text-sm font-medium leading-tight">{plan.name}</span>
                  <span className={cn('shrink-0 text-[10px] font-medium rounded-full px-2 py-0.5', meta.className)}>{meta.label}</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                    <div className={cn('h-full rounded-full', plan.completeness >= 100 ? 'bg-green-500' : plan.completeness >= 60 ? 'bg-amber-400' : 'bg-red-400')} style={{ width: `${plan.completeness}%` }} />
                  </div>
                  <span className="text-[10px] text-muted-foreground w-8 text-right">{plan.completeness}%</span>
                </div>
                {plan.benefits.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {plan.benefits.map((b) => <span key={b} className="text-[10px] bg-muted text-muted-foreground rounded px-1.5 py-0.5">{b}</span>)}
                  </div>
                )}
                {plan.excludedClauses.length > 0 && (
                  <p className="text-[10px] text-amber-600">{plan.excludedClauses.length} exclusion{plan.excludedClauses.length > 1 ? 's' : ''}: {plan.excludedClauses.map((e) => e.label).join(', ')}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Actuary pricing run */}
      <SectionLabel>Actuary Pricing Run</SectionLabel>
      {!priceRun ? (
        <div className="rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground italic mb-4">No pricing run published for this version.</div>
      ) : (
        <div className="flex flex-col gap-4 mb-4">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            {([
              { label: 'Technical Premium', value: fmtINRPanel(priceRun.technicalPremium) },
              { label: 'Break-even Floor', value: fmtINRPanel(priceRun.breakEvenFloor) },
              { label: 'Negotiated Premium', value: fmtINRPanel(priceRun.negotiatedPremium) },
              { label: 'Final (incl. GST)', value: fmtINRPanel(priceRun.finalPremiumInclGst), hi: true },
              { label: 'Per Life Premium', value: fmtINRPanel(priceRun.perLifePremium) },
              { label: 'Model Factor (LR)', value: `${(priceRun.modelFactor * 100).toFixed(1)}%` },
              { label: 'Total Lives', value: priceRun.lives.toLocaleString('en-IN') },
              { label: 'Feasible', value: priceRun.feasible ? 'Yes' : 'No' },
              { label: 'Priced At', value: new Date(priceRun.pricedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) },
            ] as const).map((row, i, arr) => (
              <div key={row.label} className={cn('flex items-center justify-between px-4 py-2 text-xs', i !== arr.length - 1 && 'border-b border-border/40', 'hi' in row && row.hi && 'bg-indigo-50/60 font-semibold text-indigo-700')}>
                <span className="text-muted-foreground">{row.label}</span>
                <span className="font-medium tabular-nums">{row.value}</span>
              </div>
            ))}
          </div>
          {Object.keys(priceRun.byPlan).length > 0 && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">By Plan</p>
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                {Object.entries(priceRun.byPlan).map(([planId, entry], i, arr) => {
                  const planName = plans.find((p) => p.planId === planId)?.name ?? planId;
                  return (
                    <div key={planId} className={cn('flex items-center gap-3 px-4 py-2 text-xs', i !== arr.length - 1 && 'border-b border-border/40')}>
                      <span className="flex-1 text-foreground truncate">{planName}</span>
                      <span className="text-muted-foreground tabular-nums">{entry.lives} lives</span>
                      <span className="text-green-700 font-medium tabular-nums">−{entry.effectiveDiscountPct}%</span>
                      <span className="font-semibold tabular-nums">{fmtINRPanel(entry.premium)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* FCL policy */}
      {(() => {
        const vFcl = fclPolicy.byVersion[versionId] ?? fclPolicy.quoteDefault;
        return (
          <>
            <SectionLabel>FCL Policy</SectionLabel>
            <div className="rounded-xl border border-border bg-card px-3 mb-4 overflow-hidden">
              <KVRow label="Default Pattern" value={fclPolicy.quoteDefault} />
              <KVRow label="This Version" value={vFcl} />
            </div>
          </>
        );
      })()}

      {/* MPH appetite */}
      {mphAppetite && (
        <>
          <SectionLabel>MPH Appetite</SectionLabel>
          <div className="rounded-xl border border-border bg-card px-3 mb-4 overflow-hidden">
            <KVRow label="Category" value={mphAppetite.category} />
            <KVRow label="Max Discount" value={`${mphAppetite.maxDiscountPct}%`} />
            <KVRow label="UW Authority Band" value={mphAppetite.uwAuthorityBand} />
            {mphAppetite.preapprovedCardRef && <KVRow label="Pre-approved Card" value={mphAppetite.preapprovedCardRef} />}
          </div>
        </>
      )}

      {/* Final rate card */}
      {finalRateCard && (
        <>
          <SectionLabel>Final Rate Card</SectionLabel>
          <div className="rounded-xl border border-border bg-card px-3 overflow-hidden">
            <KVRow label="Ref" value={finalRateCard.ref} />
            <KVRow label="Insurer" value={finalRateCard.insurer} />
            <KVRow label="Blended Rate (‰)" value={finalRateCard.blendedRatePermille.toFixed(2)} />
            <KVRow label="Gross-up Factor" value={finalRateCard.grossUpFactor.toFixed(3)} />
            <KVRow label="GST" value={`${finalRateCard.gstPct}%`} />
            <KVRow label="Schedule Cells" value={finalRateCard.scheduleCellCount} />
            <KVRow label="Allocated At" value={new Date(finalRateCard.allocatedAt).toLocaleDateString('en-GB')} />
          </div>
        </>
      )}
    </div>
  );
}

// ── 6. Scenarios ─────────────────────────────────────────────────────────────

function ScenariosPanel({
  versions,
  actuaryPricing,
  activeVersionId,
}: {
  versions: QuoteVersion[];
  actuaryPricing: import('@/lib/types').ActuaryPricing;
  activeVersionId: string;
}) {
  const pricedVersions = versions.filter((v) => actuaryPricing.byVersion[v.id]);
  if (pricedVersions.length === 0) {
    return <EmptyState icon={FlaskConical} message="No priced versions to compare yet." />;
  }
  // Use first priced version as reference
  const refPriceRun = actuaryPricing.byVersion[pricedVersions[0].id];
  const refFinal = refPriceRun.finalPremiumInclGst;

  return (
    <div className="flex flex-col">
      <SectionLabel>Version Comparison</SectionLabel>
      <div className="rounded-xl border border-border bg-card overflow-hidden mb-4">
        <div className="grid grid-cols-4 px-3 py-1.5 text-[10px] font-semibold text-muted-foreground border-b border-border/40">
          <span className="col-span-2">Version</span>
          <span className="text-right">Final Premium</span>
          <span className="text-right">vs Ref</span>
        </div>
        {pricedVersions.map((v) => {
          const run = actuaryPricing.byVersion[v.id];
          const delta = run.finalPremiumInclGst - refFinal;
          const isActive = v.id === activeVersionId;
          return (
            <div key={v.id} className={cn('grid grid-cols-4 px-3 py-2 text-xs border-b border-border/40 last:border-0', isActive && 'bg-primary/5')}>
              <div className="col-span-2 flex items-center gap-1.5 min-w-0">
                {isActive && <span className="size-1.5 rounded-full bg-primary shrink-0" />}
                <span className={cn('truncate', isActive ? 'font-semibold text-primary' : 'text-foreground')}>V{v.versionNo} — {v.name}</span>
              </div>
              <span className="text-right tabular-nums font-medium">{fmtINRPanel(run.finalPremiumInclGst)}</span>
              <span className={cn('text-right tabular-nums font-semibold', delta === 0 ? 'text-muted-foreground' : delta > 0 ? 'text-red-600' : 'text-green-600')}>
                {delta === 0 ? 'Ref' : `${delta > 0 ? '+' : ''}${fmtINRPanel(delta)}`}
              </span>
            </div>
          );
        })}
      </div>

      <SectionLabel>Per-Life Premium Comparison</SectionLabel>
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {pricedVersions.map((v, i, arr) => {
          const run = actuaryPricing.byVersion[v.id];
          const maxPLP = Math.max(...arr.map((vv) => actuaryPricing.byVersion[vv.id].perLifePremium));
          const barPct = maxPLP > 0 ? (run.perLifePremium / maxPLP) * 100 : 0;
          const isActive = v.id === activeVersionId;
          return (
            <div key={v.id} className={cn('px-3 py-2 border-b border-border/40 last:border-0', isActive && 'bg-primary/5')}>
              <div className="flex items-center justify-between mb-1">
                <span className={cn('text-xs truncate', isActive ? 'font-semibold text-primary' : 'text-foreground')}>V{v.versionNo} — {v.name}</span>
                <span className="text-xs tabular-nums font-medium shrink-0 ml-2">{fmtINRPanel(run.perLifePremium)}</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div className={cn('h-full rounded-full', isActive ? 'bg-primary' : 'bg-border')} style={{ width: `${barPct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── 7. Negotiation ───────────────────────────────────────────────────────────

function NegotiationPanel({ rounds }: { rounds: NegotiationRound[] }) {
  if (rounds.length === 0) {
    return <EmptyState icon={Scale} message="No negotiation rounds recorded for this version." />;
  }

  const allRounds = [...rounds].sort((a, b) => a.roundNo - b.roundNo);

  return (
    <div className="flex flex-col gap-3">
      {allRounds.map((round) => {
        const isBroker = round.party === NegotiationParty.BROKER;
        const kindMeta = {
          [NegotiationKind.COUNTER]: { label: 'Counter Offer', className: 'bg-blue-50 text-blue-700 border-blue-200', icon: MessageSquare },
          [NegotiationKind.ACCEPT]: { label: 'Accepted', className: 'bg-green-50 text-green-700 border-green-200', icon: Handshake },
          [NegotiationKind.DECLINE]: { label: 'Declined', className: 'bg-red-50 text-red-700 border-red-200', icon: XCircle },
        }[round.kind];
        const Icon = kindMeta.icon;
        return (
          <div key={round.roundNo} className="rounded-xl border border-border bg-card px-4 py-3 flex flex-col gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-semibold text-muted-foreground">Round {round.roundNo}</span>
              <span className={cn('text-[10px] font-medium border rounded-full px-2 py-0.5 flex items-center gap-1', kindMeta.className)}>
                <Icon className="size-2.5" />{kindMeta.label}
              </span>
              <span className="ml-auto text-[10px] text-muted-foreground/60">{new Date(round.at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className={cn('font-medium', isBroker ? 'text-sky-600' : 'text-violet-600')}>{isBroker ? 'Broker' : 'Insurer'}</span>
              <span className="text-muted-foreground truncate">{round.by}</span>
              {round.askDiscountPct != null && (
                <span className="ml-auto shrink-0 font-semibold tabular-nums">{round.askDiscountPct}% discount</span>
              )}
              {round.askPremium != null && (
                <span className="ml-auto shrink-0 font-semibold tabular-nums">{fmtINRPanel(round.askPremium)}</span>
              )}
            </div>
            {round.note && <p className="text-[11px] text-muted-foreground leading-snug">{round.note}</p>}
          </div>
        );
      })}
    </div>
  );
}

// ─── Version Journey ─────────────────────────────────────────────────────────

type JourneyStageState = 'done' | 'current' | 'pending' | 'skipped';

interface JourneyStage {
  key: string;
  label: string;
  sublabel?: string;
  state: JourneyStageState;
  icon: React.ElementType;
  detail?: string;
}

function buildVersionJourney(
  version: QuoteVersion | null,
  priceRun: PriceRun | null,
  negotiationRounds: NegotiationRound[],
  plans: Plan[],
): JourneyStage[] {
  if (!version) return [];

  const status = version.status;
  const hasPricing = priceRun != null;
  const hasUwReferral = plans.some((p) => p.handoffStatus === PlanHandoffStatus.UW_REFERRED);
  const hasNegotiation = negotiationRounds.length > 0;
  const isArchived = status === VersionStatus.ARCHIVED;

  // Derive which stage we're currently in
  const currentStageKey = (() => {
    if (isArchived) return 'archived';
    if (status === VersionStatus.FROZEN || status === VersionStatus.SELECTED) return 'resolved';
    if (hasNegotiation || status === VersionStatus.SHARED) return 'negotiation';
    if (hasUwReferral) return 'uw';
    if (hasPricing) return 'pricing';
    return 'draft';
  })();

  const stageOrder = ['draft', 'pricing', 'uw', 'shared', 'negotiation', 'resolved'];
  const currentIdx = stageOrder.indexOf(currentStageKey);

  function stageState(key: string): JourneyStageState {
    if (isArchived) return 'skipped';
    const idx = stageOrder.indexOf(key);
    if (idx < currentIdx) return 'done';
    if (idx === currentIdx) return 'current';
    return 'pending';
  }

  const planSummary = plans.length > 0
    ? `${plans.length} plan${plans.length > 1 ? 's' : ''} · ${plans.filter(p => p.handoffStatus === PlanHandoffStatus.PRICED).length} priced`
    : undefined;

  const negSummary = hasNegotiation
    ? `${negotiationRounds.length} round${negotiationRounds.length > 1 ? 's' : ''}`
    : undefined;

  const priceSummary = priceRun
    ? `${fmtINRPanel(priceRun.finalPremiumInclGst)} · LR ${(priceRun.modelFactor * 100).toFixed(0)}%`
    : undefined;

  const resolvedMeta = (() => {
    if (status === VersionStatus.SELECTED) return { label: 'Selected', sub: 'Client accepted this version' };
    if (status === VersionStatus.FROZEN) return { label: 'Frozen', sub: 'Version locked for issuance' };
    return { label: 'Resolved', sub: undefined };
  })();

  return [
    {
      key: 'draft',
      label: 'Draft Created',
      sublabel: version.note ?? new Date(version.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      state: stageState('draft'),
      icon: PlusCircle,
      detail: `V${version.versionNo} — ${version.name}`,
    },
    {
      key: 'pricing',
      label: 'Actuary Pricing',
      sublabel: hasPricing ? priceSummary : 'Not yet priced',
      state: stageState('pricing'),
      icon: Calculator,
      detail: planSummary,
    },
    {
      key: 'uw',
      label: 'UW Review',
      sublabel: hasUwReferral ? 'Referred to underwriter' : 'Not referred',
      state: hasUwReferral ? stageState('uw') : (stageState('uw') === 'pending' ? 'pending' : 'skipped'),
      icon: ShieldCheck,
    },
    {
      key: 'shared',
      label: 'Shared with Broker',
      sublabel: status === VersionStatus.SHARED || hasNegotiation || status === VersionStatus.SELECTED || status === VersionStatus.FROZEN
        ? 'Sent to broker for review'
        : 'Not yet shared',
      state: (status === VersionStatus.SHARED || hasNegotiation || status === VersionStatus.SELECTED || status === VersionStatus.FROZEN)
        ? (currentIdx > stageOrder.indexOf('shared') ? 'done' : 'current')
        : stageState('shared'),
      icon: Send,
    },
    {
      key: 'negotiation',
      label: 'Negotiation',
      sublabel: hasNegotiation ? negSummary : 'No rounds yet',
      state: hasNegotiation ? stageState('negotiation') : (stageState('negotiation') === 'pending' ? 'pending' : 'skipped'),
      icon: Scale,
    },
    {
      key: 'resolved',
      label: resolvedMeta.label,
      sublabel: resolvedMeta.sub ?? (isArchived ? 'Version archived' : 'Pending resolution'),
      state: isArchived ? 'skipped' : stageState('resolved'),
      icon: status === VersionStatus.SELECTED ? Handshake : status === VersionStatus.FROZEN ? Lock : CheckCircle2,
    },
  ];
}

function VersionJourney({
  version,
  priceRun,
  negotiationRounds,
  plans,
}: {
  version: QuoteVersion | null;
  priceRun: PriceRun | null;
  negotiationRounds: NegotiationRound[];
  plans: Plan[];
}) {
  const stages = buildVersionJourney(version, priceRun, negotiationRounds, plans);

  const stageStyle: Record<JourneyStageState, { dot: string; label: string; connector: string }> = {
    done:    { dot: 'bg-primary border-primary text-primary-foreground', label: 'text-muted-foreground', connector: 'bg-primary' },
    current: { dot: 'bg-background border-primary text-primary ring-4 ring-primary/15', label: 'text-foreground font-semibold', connector: 'bg-border' },
    pending: { dot: 'bg-background border-border text-muted-foreground', label: 'text-muted-foreground', connector: 'bg-border' },
    skipped: { dot: 'bg-muted border-border text-muted-foreground opacity-40', label: 'text-muted-foreground opacity-40', connector: 'bg-border opacity-30' },
  };

  if (!version) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center gap-2 px-4">
        <Info className="size-8 text-muted-foreground/30" />
        <p className="text-xs text-muted-foreground">No version selected.</p>
      </div>
    );
  }

  return (
    <div className="px-4 py-4">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-4">Version Journey</p>
      <div className="flex flex-col">
        {stages.map((stage, idx) => {
          const isLast = idx === stages.length - 1;
          const style = stageStyle[stage.state];
          const Icon = stage.icon;
          return (
            <div key={stage.key} className="flex gap-3">
              {/* Spine */}
              <div className="flex flex-col items-center">
                <div className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-all',
                  style.dot,
                )}>
                  {stage.state === 'done'
                    ? <Check className="size-3" />
                    : <Icon className="size-3" />
                  }
                </div>
                {!isLast && <div className={cn('w-0.5 flex-1 my-1 min-h-[20px]', style.connector)} />}
              </div>
              {/* Content */}
              <div className={cn('flex-1 min-w-0 pb-4', isLast && 'pb-0')}>
                <p className={cn('text-xs leading-tight', style.label)}>{stage.label}</p>
                {stage.sublabel && (
                  <p className={cn('text-[10px] mt-0.5 leading-snug', stage.state === 'current' ? 'text-primary' : 'text-muted-foreground')}>
                    {stage.sublabel}
                  </p>
                )}
                {stage.detail && stage.state !== 'pending' && (
                  <p className="text-[10px] text-muted-foreground/70 mt-0.5 leading-snug">{stage.detail}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Status badge */}
      <div className="mt-4 pt-3 border-t border-border/40">
        <div className={cn(
          'rounded-lg px-3 py-2 text-xs font-medium flex items-center gap-2',
          version.status === VersionStatus.SELECTED ? 'bg-green-50 text-green-700 border border-green-200' :
          version.status === VersionStatus.FROZEN ? 'bg-violet-50 text-violet-700 border border-violet-200' :
          version.status === VersionStatus.SHARED ? 'bg-blue-50 text-blue-700 border border-blue-200' :
          version.status === VersionStatus.ARCHIVED ? 'bg-muted text-muted-foreground border border-border' :
          'bg-muted/60 text-muted-foreground border border-border',
        )}>
          {version.status === VersionStatus.SELECTED ? <Handshake className="size-3.5" /> :
           version.status === VersionStatus.FROZEN ? <Lock className="size-3.5" /> :
           version.status === VersionStatus.SHARED ? <Send className="size-3.5" /> :
           version.status === VersionStatus.ARCHIVED ? <Archive className="size-3.5" /> :
           <Info className="size-3.5" />}
          Current status: {version.status.charAt(0) + version.status.slice(1).toLowerCase()}
        </div>
      </div>
    </div>
  );
}

// ─── Version lifecycle ────────────────────────────────────────────────────────

type LifecycleEvent = {
  key: string;
  icon: React.ElementType;
  iconClass: string;
  title: string;
  subtitle?: string;
  timestamp: string;
  badge?: { label: string; className: string };
};

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

function fmtINRLifecycle(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0,
  }).format(n);
}

function buildLifecycleEvents(
  version: QuoteVersion | null,
  priceRun: PriceRun | null,
  negotiationRounds: NegotiationRound[],
  plans: Plan[],
): LifecycleEvent[] {
  if (!version) return [];
  const events: LifecycleEvent[] = [];

  // 1. Version created
  events.push({
    key: 'created',
    icon: PlusCircle,
    iconClass: 'text-muted-foreground',
    title: 'Version created',
    subtitle: version.note ?? undefined,
    timestamp: version.createdAt,
  });

  // 2. Pricing published (if priceRun exists)
  if (priceRun) {
    events.push({
      key: 'priced',
      icon: Calculator,
      iconClass: 'text-indigo-500',
      title: 'Pricing published',
      subtitle: `${fmtINRLifecycle(priceRun.finalPremiumInclGst)} incl. GST · LR ${(priceRun.modelFactor * 100).toFixed(1)}%`,
      timestamp: priceRun.pricedAt,
      badge: { label: 'Actuary', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    });
  }

  // 3. Plan handoffs
  for (const plan of plans) {
    if (plan.handoffStatus === 'UW_REFERRED' || plan.handoffStatus === 'PRICED') {
      events.push({
        key: `plan-${plan.planId}`,
        icon: plan.handoffStatus === 'PRICED' ? CheckCircle2 : AlertTriangle,
        iconClass: plan.handoffStatus === 'PRICED' ? 'text-green-600' : 'text-amber-500',
        title: plan.handoffStatus === 'PRICED' ? `${plan.name} — Priced` : `${plan.name} — UW referred`,
        subtitle: plan.handoffStatus === 'PRICED'
          ? `${Math.round(plan.completeness)}% complete`
          : 'Awaiting underwriter decision',
        timestamp: version.createdAt, // best approximation without a separate timestamp
        badge: plan.handoffStatus === 'UW_REFERRED'
          ? { label: 'UW', className: 'bg-amber-50 text-amber-700 border-amber-200' }
          : undefined,
      });
    }
  }

  // 4. Negotiation rounds
  for (const round of negotiationRounds) {
    const isBroker = round.party === NegotiationParty.BROKER;
    const kindLabel = round.kind === NegotiationKind.COUNTER
      ? 'Counter offer'
      : round.kind === NegotiationKind.ACCEPT
      ? 'Accepted'
      : 'Declined';
    const discountStr = round.askDiscountPct != null ? ` · ${round.askDiscountPct}% discount asked` : '';
    events.push({
      key: `neg-${round.roundNo}`,
      icon: round.kind === NegotiationKind.ACCEPT
        ? Handshake
        : round.kind === NegotiationKind.DECLINE
        ? XCircle
        : MessageSquare,
      iconClass: round.kind === NegotiationKind.ACCEPT
        ? 'text-green-600'
        : round.kind === NegotiationKind.DECLINE
        ? 'text-destructive'
        : 'text-blue-500',
      title: `${isBroker ? 'Broker' : 'Insurer'} — ${kindLabel}`,
      subtitle: (round.note ?? '') + discountStr || undefined,
      timestamp: round.at,
      badge: { label: `Round ${round.roundNo}`, className: 'bg-slate-100 text-slate-700 border-slate-200' },
    });
  }

  // 5. Shared / Selected / Frozen / Archived terminal state
  if (version.status === VersionStatus.SHARED) {
    events.push({
      key: 'shared',
      icon: Send,
      iconClass: 'text-blue-500',
      title: 'Shared with broker',
      timestamp: version.createdAt,
      badge: { label: 'Shared', className: 'bg-blue-50 text-blue-700 border-blue-200' },
    });
  } else if (version.status === VersionStatus.SELECTED) {
    events.push({
      key: 'selected',
      icon: CheckCircle2,
      iconClass: 'text-green-600',
      title: 'Selected by client',
      timestamp: version.createdAt,
      badge: { label: 'Selected', className: 'bg-green-50 text-green-700 border-green-200' },
    });
  } else if (version.status === VersionStatus.FROZEN) {
    events.push({
      key: 'frozen',
      icon: ShieldCheck,
      iconClass: 'text-violet-500',
      title: 'Version frozen',
      timestamp: version.createdAt,
      badge: { label: 'Frozen', className: 'bg-violet-50 text-violet-700 border-violet-200' },
    });
  } else if (version.status === VersionStatus.ARCHIVED) {
    events.push({
      key: 'archived',
      icon: Archive,
      iconClass: 'text-muted-foreground',
      title: 'Archived',
      timestamp: version.createdAt,
    });
  }

  // Sort by timestamp ascending
  events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  return events;
}

function VersionLifecycle({
  version,
  priceRun,
  negotiationRounds,
  plans,
}: {
  version: QuoteVersion | null;
  priceRun: PriceRun | null;
  negotiationRounds: NegotiationRound[];
  plans: Plan[];
}) {
  const events = buildLifecycleEvents(version, priceRun, negotiationRounds, plans);

  return (
    <div className="px-6 py-5 flex flex-col gap-1">
      <h2 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-4">
        Version Lifecycle
      </h2>

      {events.length === 0 && (
        <p className="text-xs text-muted-foreground">No events recorded yet.</p>
      )}

      <div className="flex flex-col">
        {events.map((ev, idx) => {
          const Icon = ev.icon;
          const isLast = idx === events.length - 1;
          return (
            <div key={ev.key} className="flex gap-4">
              {/* Timeline spine */}
              <div className="flex flex-col items-center">
                <div className={cn('flex size-7 shrink-0 items-center justify-center rounded-full bg-background border border-border', ev.iconClass)}>
                  <Icon className="size-3.5" />
                </div>
                {!isLast && <div className="w-px flex-1 bg-border/60 my-1" />}
              </div>

              {/* Content */}
              <div className={cn('flex-1 min-w-0 pb-5', isLast && 'pb-0')}>
                <div className="flex items-start gap-2 flex-wrap">
                  <span className="text-sm font-medium text-foreground leading-tight flex-1">
                    {ev.title}
                  </span>
                  {ev.badge && (
                    <span className={cn('shrink-0 text-[9px] font-medium border rounded-full px-1.5 py-0.5', ev.badge.className)}>
                      {ev.badge.label}
                    </span>
                  )}
                </div>
                {ev.subtitle && (
                  <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{ev.subtitle}</p>
                )}
                <p className="text-[10px] text-muted-foreground/60 mt-1">{fmtDateTime(ev.timestamp)}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Version detail session store (persists across tab switches / navigation) ─
// avgSalary rides alongside avgSA because a salary-multiple plan rates on pay, not on the
// group's own sum assured — see resolveAvgSI in @/lib/pricing/premium.
type LocalGroup = { key: string; name: string; lives: number; avgSA: number; avgSalary?: number; customValues?: Record<string, string> };
type GroupingMode = 'flat' | 'age' | 'grade' | 'custom' | null;

import { getVersionCache, setVersionCache } from '../version-detail-store';
import { duplicateVersion, deleteVersion } from '../version-actions';

// ─── Inner page ───────────────────────────────────────────────────────────────

function VersionDetailInner({ versionId }: { versionId: string }) {
  const { bundle, updateBundle } = useRfqBundle();
  const router = useRouter();
  const searchParams = useSearchParams();
  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const setHref  = useBreadcrumbStore((s) => s.setHref);
  const clearHref = useBreadcrumbStore((s) => s.clearHref);
  const [sortAsc, setSortAsc] = useState(false);
  const [creatingVersion, setCreatingVersion] = useState(false);
  const [editName, setEditName] = useState<string | null>(null);
  const [editNote, setEditNote] = useState<string | null>(null);
  const [showPlanModal, setShowPlanModal] = useState<string | false>(false);
  const [tplSearch, setTplSearch] = useState('');
  const [tplFilter, setTplFilter] = useState<'all' | 'flat' | 'salary' | 'grade'>('all');
  const _cacheKey = `${bundle?.rfqId ?? ''}-${versionId}`;
  const _cached = getVersionCache(_cacheKey);
  const [localGroups, setLocalGroups] = useState<LocalGroup[]>(_cached?.localGroups ?? []);

  // Headcount declaration carries no member-level data, so groups must be defined by hand —
  // never derived from a census file that is no longer the chosen source.
  const _censusState = useCensusStatusState(bundle?.rfqId ?? '');
  const headcountOnly = _censusState?.mode === 'headcount';
  const censusMembers = headcountOnly ? [] : (bundle?.members ?? []);

  // Blended per-member SI from the headcount declaration. Used to prefill Avg SI
  // for groups that have no census rows to average over, so the column starts
  // from the declared position instead of zero.
  const declaredAvgSI = useMemo(() => {
    const gradeRows = bundle?.headcountData?.grades ?? [];
    const lives = gradeRows.reduce((s, g) => s + (g.lives ?? 0), 0);
    const totalSI = gradeRows.reduce((s, g) => s + (g.lives ?? 0) * (g.avgSumAssured ?? 0), 0);
    return lives > 0 ? Math.round(totalSI / lives) : 0;
  }, [bundle?.headcountData]);

  /** Blended per-member salary from the declaration, for rating salary-multiple plans. */
  const declaredAvgSalary = useMemo(() => {
    const gradeRows = bundle?.headcountData?.grades ?? [];
    const lives = gradeRows.reduce((s, g) => s + (g.lives ?? 0), 0);
    const totalPay = gradeRows.reduce((s, g) => s + (g.lives ?? 0) * (g.avgSalary ?? 0), 0);
    return lives > 0 ? Math.round(totalPay / lives) : 0;
  }, [bundle?.headcountData]);

  // Group definition state
  const DEFAULT_MODES: Record<string, GroupingMode> = { 'rfq-d001': 'flat', 'rfq-d002': 'grade', 'rfq-d003': 'age', 'rfq-d004': 'grade', 'rfq-d005': 'flat', 'rfq-d006': 'age' };
  const [groupingMode, setGroupingMode] = useState<GroupingMode>(_cached?.groupingMode ?? DEFAULT_MODES[bundle?.rfqId ?? ''] ?? 'age');

  // Age mode
  const DEFAULT_AGE_BANDS = ['18-25', '26-35', '36-45', '46-55', '56-65', '65+'];
  const [ageBands, setAgeBands] = useState<string[]>(_cached?.ageBands ?? DEFAULT_AGE_BANDS);
  const [newAgeBand, setNewAgeBand] = useState('');

  // Grade mode
  const CENSUS_GROUPABLE_COLUMNS = [
    { key: 'grade',       label: 'Grade' },
    { key: 'gender',      label: 'Gender' },
    { key: 'dateOfBirth', label: 'Age' },
    { key: 'salary',      label: 'Salary' },
    { key: 'location',    label: 'Location' },
    { key: 'name',        label: 'Name' },
    { key: 'custom',      label: 'Define manually' },
  ] as const;
  const [gradeSourceColumn, setGradeSourceColumn] = useState<string>(_cached?.gradeSourceColumn ?? 'grade');
  const [customColumn, setCustomColumn] = useState<string>(_cached?.customColumn ?? 'location');
  const [selectedGrades, setSelectedGrades] = useState<string[]>(_cached?.selectedGrades ?? []);
  const [newGrade, setNewGrade] = useState('');

  // Custom mode
  const CENSUS_COLUMNS = ['grade', 'gender', 'dateOfBirth', 'salary', 'location', 'name'] as const;
  const CENSUS_COLUMN_LABELS: Record<string, string> = { grade: 'Grade', gender: 'Gender', dateOfBirth: 'Age', salary: 'Salary', location: 'Location', name: 'Name' };
  const [selectedColumns, setSelectedColumns] = useState<string[]>(_cached?.selectedColumns ?? []);

  type VersionTab = 'version-summary' | 'plans' | 'plan-allocation' | 'uw-evaluation' | 'pricing' | 'dispatch' | 'negotiation' | 'rate-card';
  const VALID_VERSION_TABS = new Set<string>(['version-summary', 'plans', 'plan-allocation', 'uw-evaluation', 'pricing', 'dispatch', 'negotiation', 'rate-card']);
  const tabParam = searchParams.get('tab') ?? '';
  const versionTab: VersionTab = VALID_VERSION_TABS.has(tabParam) ? (tabParam as VersionTab) : 'version-summary';
  const setVersionTab = (tab: VersionTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', tab);
    router.replace(`?${params.toString()}`, { scroll: false });
  };
  const versionsScrollRef = useRef<HTMLDivElement>(null);
  const [expandedVersionIds, setExpandedVersionIds] = useState<Set<string>>(() => new Set([versionId]));

  // Shared status hooks — same stores as quote detail page sidebar
  const qsStateForSidebar = useQuoteSetupState(bundle?.rfqId ?? '');
  const censusStateForSidebar = _censusState;

  if (!bundle) return null;

  const {
    rfqId,
    employerName,
    effectiveDate,
    brokerName,
    channel,
    salesOwner,
    quoteVersions,
    plans,
    documents,
    negotiationLog,
  } = bundle;

  const profitability = computeVersionProfitability(bundle);

  const sortedVersions = [...quoteVersions].sort((a, b) =>
    sortAsc ? a.versionNo - b.versionNo : b.versionNo - a.versionNo,
  );

  // Apply any session-cached name/note edit over the refetched bundle copy. Read live
  // rather than from the mount-time snapshot, so a save in this session shows immediately.
  const _metaCache = getVersionCache(_cacheKey);
  const _activeVersionRaw = quoteVersions.find((v) => v.id === versionId) ?? null;
  const activeVersion = _activeVersionRaw && (_metaCache?.versionName !== undefined || _metaCache?.versionNote !== undefined)
    ? {
        ..._activeVersionRaw,
        name: _metaCache.versionName ?? _activeVersionRaw.name,
        note: _metaCache.versionNote !== undefined
          ? (_metaCache.versionNote || undefined)
          : _activeVersionRaw.note,
      }
    : _activeVersionRaw;
  const isFrozen      = activeVersion?.status === VersionStatus.FROZEN;
  const versionPlans = plans.filter((p) => p.quoteVersionId === versionId);
  const priceRun = bundle.actuaryPricing?.byVersion?.[versionId] ?? null;
  const allPriced = versionPlans.length > 0 && versionPlans.every((p) => p.handoffStatus === PlanHandoffStatus.PRICED);
  const anyUwPending = versionPlans.some((p) => p.handoffStatus === PlanHandoffStatus.UW_REFERRED);
  const versionNegRounds = negotiationLog.filter((r) => r.versionId === versionId);
  const versionDocs = documents.filter((d) =>
    (d as unknown as { versionId?: string }).versionId === versionId,
  );

  const verStatusLabel: Partial<Record<VersionStatus, string>> = {
    [VersionStatus.DRAFT]: 'Draft',
    [VersionStatus.SHARED]: 'Sent',
    [VersionStatus.SENT_TO_CLIENT]: 'Sent',
    [VersionStatus.SUBMITTED]: 'Sent',
    [VersionStatus.SELECTED]: 'Accepted',
    [VersionStatus.FROZEN]: 'Finalized',
    [VersionStatus.ARCHIVED]: 'Archived',
  };
  const verStatusCls: Partial<Record<VersionStatus, string>> = {
    [VersionStatus.DRAFT]: 'bg-slate-100 border-slate-200 text-slate-600',
    [VersionStatus.SHARED]: 'bg-sky-50 border-sky-200 text-sky-700',
    [VersionStatus.SENT_TO_CLIENT]: 'bg-sky-50 border-sky-200 text-sky-700',
    [VersionStatus.SUBMITTED]: 'bg-sky-50 border-sky-200 text-sky-700',
    [VersionStatus.SELECTED]: 'bg-indigo-50 border-indigo-200 text-indigo-700',
    [VersionStatus.FROZEN]: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    [VersionStatus.ARCHIVED]: 'bg-red-50 border-red-200 text-red-600',
  };

  // Breadcrumb label
  useEffect(() => {
    setLabel(rfqId, `${rfqId.toUpperCase()} · ${employerName}`);
    setHref(rfqId, `/policy/quotes/${rfqId}?tab=versions`);
    if (activeVersion) {
      setLabel(versionId, `V${activeVersion.versionNo} · ${activeVersion.name}`);
    }
    return () => { clearHref(rfqId); };
  }, [rfqId, employerName, versionId, activeVersion, setLabel, setHref, clearHref]);

  // Sync localGroups from bundle headcount on mount / version change
  const memberCount = censusMembers.length;
  const gradeCount = headcountOnly ? 0 : (bundle?.headcountData?.grades ?? []).length;
  useEffect(() => {
    if (!bundle) return;
    // Anything already cached for this version is the user's own work — never re-seed over it.
    // It only clears on a full app reload, or when the census source itself changes (below).
    if (_cached && _cached.localGroups.length > 0) return;

    const hasCensus = memberCount > 0 || gradeCount > 1;

    // If no census data, default to flat with one empty row
    if (!hasCensus) {
      const lives = bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;
      setGroupingMode('flat');
      setLocalGroups([{ key: 'all', name: 'All employees', lives: lives || 0, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary }]);
      return;
    }

    // Determine default grouping mode per quote for variety
    const defaultModes: Record<string, GroupingMode> = {
      'rfq-d001': 'flat',
      'rfq-d002': 'grade',
      'rfq-d003': 'age',
      'rfq-d004': 'grade',
      'rfq-d005': 'flat',
      'rfq-d006': 'age',
    };
    const initialMode = defaultModes[rfqId] ?? 'age';
    if (localGroups.length === 0) {
      applyGrouping(initialMode);
      return;
    }
    // Only set defaults when groupingMode hasn't been chosen yet
    if (groupingMode !== null) return;
    const grades = bundle.headcountData?.grades ?? [];
    if (grades.length > 1) {
      setLocalGroups(grades.map(g => ({ key: g.grade, name: g.grade, lives: g.lives, avgSA: g.avgSumAssured, avgSalary: g.avgSalary })));
    } else {
      const totalLives = bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;
      setLocalGroups([{ key: 'all', name: 'All employees', lives: totalLives, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary }]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versionId, bundle?.rfqId, memberCount, gradeCount]);

  // Cache key for a mode's groups. Custom mode is per-column, since the groups it produces
  // depend entirely on which census column is being sliced.
  function groupsKeyFor(mode: GroupingMode, col: string) {
    return mode === 'custom' ? `custom:${col}` : String(mode);
  }

  // Persist version detail state to module-level cache
  useEffect(() => {
    setVersionCache(_cacheKey, { localGroups });
    if (!groupingMode) return;
    const prev = getVersionCache(_cacheKey)?.groupsByMode ?? {};
    setVersionCache(_cacheKey, {
      groupsByMode: { ...prev, [groupsKeyFor(groupingMode, gradeSourceColumn)]: localGroups },
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [_cacheKey, localGroups, groupingMode, gradeSourceColumn]);
  useEffect(() => { setVersionCache(_cacheKey, { groupingMode }); }, [_cacheKey, groupingMode]);
  useEffect(() => { setVersionCache(_cacheKey, { gradeSourceColumn }); }, [_cacheKey, gradeSourceColumn]);
  useEffect(() => { setVersionCache(_cacheKey, { customColumn }); }, [_cacheKey, customColumn]);
  useEffect(() => { setVersionCache(_cacheKey, { ageBands }); }, [_cacheKey, ageBands]);
  useEffect(() => { setVersionCache(_cacheKey, { selectedGrades }); }, [_cacheKey, selectedGrades]);
  useEffect(() => { setVersionCache(_cacheKey, { selectedColumns }); }, [_cacheKey, selectedColumns]);

  // Recompute groups when the quote switches between headcount declaration and census upload.
  // Cached groups were derived under the old source, so they no longer apply.
  const _censusSourceRef = useRef<'headcount' | 'upload' | null>(_cached?.censusSource ?? null);
  useEffect(() => {
    const source = _censusState?.mode ?? null;
    if (source === null || _censusSourceRef.current === source) return;
    const previous = _censusSourceRef.current;
    _censusSourceRef.current = source;
    setVersionCache(_cacheKey, { censusSource: source });
    // First time we observe a source there is nothing stale to discard.
    if (previous === null) return;
    setVersionCache(_cacheKey, { groupsByMode: {} });
    applyGrouping(groupingMode);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [_censusState?.mode, _cacheKey]);

  // Helper: compute age from DOB
  function ageFromDob(dob: string): number {
    const d = new Date(dob);
    const diff = Date.now() - d.getTime();
    return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
  }

  // Helper: get age band for a member given bands
  function ageBandFor(age: number, bands: string[]): string {
    for (const b of bands) {
      const plus = b.match(/^(\d+)\+$/);
      if (plus && age >= parseInt(plus[1])) return b;
      const range = b.match(/^(\d+)\s*[-–]\s*(\d+)$/);
      if (range && age >= parseInt(range[1]) && age <= parseInt(range[2])) return b;
    }
    return bands[bands.length - 1] ?? 'Unknown';
  }

  // Helper: salary band label
  function salaryBandFor(salary: number): string {
    if (salary < 500_000) return '< 5L';
    if (salary < 1_000_000) return '5L – 10L';
    if (salary < 2_000_000) return '10L – 20L';
    if (salary < 5_000_000) return '20L – 50L';
    return '50L+';
  }

  // Switch grouping mode, restoring the groups the user last had for it. Only computes from
  // census when that mode has never been visited, so switching tabs never discards edits.
  function selectGrouping(mode: GroupingMode, col: string) {
    const remembered = getVersionCache(_cacheKey)?.groupsByMode?.[groupsKeyFor(mode, col)];
    if (mode === 'custom') setCustomColumn(col);
    if (remembered && remembered.length > 0) {
      setGroupingMode(mode);
      setGradeSourceColumn(col);
      setLocalGroups(remembered);
      return;
    }
    setGradeSourceColumn(col);
    applyGrouping(mode, col);
  }

  // Apply grouping mode → compute localGroups from members
  function applyGrouping(mode: GroupingMode, colOverride?: string) {
    setGroupingMode(mode);
    const members = censusMembers;
    const totalLives = bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? members.length;
    const hasCensus = !headcountOnly && (members.length > 0 || (bundle.headcountData?.grades ?? []).length > 1);

    if (mode === 'flat') {
      const totalSA = members.reduce((s, m) => s + m.sumAssured, 0);
      // No census rows to average over (headcount-only) — fall back to the
      // blended SI from the headcount declaration rather than showing zero.
      const avgSA = members.length > 0 && totalLives > 0 ? totalSA / totalLives : declaredAvgSI;
      const totalPay = members.reduce((s, m) => s + (m.salary ?? 0), 0);
      const avgSalary = members.length > 0 ? totalPay / members.length : declaredAvgSalary;
      setLocalGroups([{ key: 'all', name: 'All employees', lives: totalLives || 0, avgSA, avgSalary }]);
    } else if (mode === 'age') {
      if (!hasCensus) { setLocalGroups([]); return; }
      if (members.length > 0) {
        const grouped = new Map<string, { lives: number; totalSA: number; totalSalary: number }>();
        ageBands.forEach(b => grouped.set(b, { lives: 0, totalSA: 0, totalSalary: 0 }));
        members.forEach(m => {
          const age = ageFromDob(m.dateOfBirth);
          const band = ageBandFor(age, ageBands);
          const cur = grouped.get(band) ?? { lives: 0, totalSA: 0, totalSalary: 0 };
          grouped.set(band, { lives: cur.lives + 1, totalSA: cur.totalSA + m.sumAssured, totalSalary: cur.totalSalary + (m.salary ?? 0) });
        });
        setLocalGroups(Array.from(grouped.entries()).map(([band, data]) => ({
          key: `age-${band}`, name: band, lives: data.lives, avgSA: data.lives > 0 ? data.totalSA / data.lives : 0,
          avgSalary: data.lives > 0 ? data.totalSalary / data.lives : 0,
        })).filter(g => g.lives > 0));
      } else {
        const perBand = Math.floor(totalLives / ageBands.length);
        setLocalGroups(ageBands.map((b, i) => ({
          key: `age-${b}`, name: b, lives: i === ageBands.length - 1 ? totalLives - perBand * (ageBands.length - 1) : perBand, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary,
        })));
      }
    } else if (mode === 'grade') {
      if (!hasCensus) { setLocalGroups([]); return; }
      // Use gradeSourceColumn to determine which member field to group by
      const col = colOverride ?? gradeSourceColumn;
      if (col === 'custom') {
        // Manual mode — use selectedGrades as-is
        const gradeList = selectedGrades.length > 0 ? selectedGrades : (bundle.headcountData?.grades ?? []).map(g => g.grade);
        if (members.length > 0 && gradeList.length > 0) {
          const grouped = new Map<string, { lives: number; totalSA: number; totalSalary: number }>();
          gradeList.forEach(g => grouped.set(g, { lives: 0, totalSA: 0, totalSalary: 0 }));
          members.forEach(m => {
            const g = gradeList.includes(m.grade) ? m.grade : 'Other';
            if (!grouped.has(g)) grouped.set(g, { lives: 0, totalSA: 0, totalSalary: 0 });
            const cur = grouped.get(g)!;
            grouped.set(g, { lives: cur.lives + 1, totalSA: cur.totalSA + m.sumAssured, totalSalary: cur.totalSalary + (m.salary ?? 0) });
          });
          setLocalGroups(Array.from(grouped.entries()).map(([grade, data]) => ({
            key: `grade-${grade}`, name: grade, lives: data.lives, avgSA: data.lives > 0 ? data.totalSA / data.lives : 0,
          avgSalary: data.lives > 0 ? data.totalSalary / data.lives : 0,
          })).filter(g => g.lives > 0));
        } else {
          setLocalGroups(gradeList.map(g => ({ key: `grade-${g}`, name: g, lives: 0, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary })));
        }
      } else if (members.length > 0) {
        // Group by the selected census column
        const valueOf = (m: typeof members[number]) => {
          if (col === 'dateOfBirth') return ageBandFor(ageFromDob(m.dateOfBirth), DEFAULT_AGE_BANDS);
          if (col === 'salary') return salaryBandFor(m.salary);
          return (m as Record<string, unknown>)[col]?.toString() || 'Unknown';
        };
        // Only honour the selected-grade filter when it belongs to this column — otherwise a
        // stale selection from a previous column would collapse every member into "Other".
        const applyFilter = selectedGrades.length > 0 && members.some(m => selectedGrades.includes(valueOf(m)));
        const grouped = new Map<string, { lives: number; totalSA: number; totalSalary: number }>();
        members.forEach(m => {
          let val = valueOf(m);
          if (applyFilter && !selectedGrades.includes(val)) { val = 'Other'; }
          if (!grouped.has(val)) grouped.set(val, { lives: 0, totalSA: 0, totalSalary: 0 });
          const cur = grouped.get(val)!;
          grouped.set(val, { lives: cur.lives + 1, totalSA: cur.totalSA + m.sumAssured, totalSalary: cur.totalSalary + (m.salary ?? 0) });
        });
        setLocalGroups(Array.from(grouped.entries()).map(([name, data]) => ({
          key: `grade-${name}`, name, lives: data.lives, avgSA: data.lives > 0 ? data.totalSA / data.lives : 0,
          avgSalary: data.lives > 0 ? data.totalSalary / data.lives : 0,
        })).filter(g => g.lives > 0));
      } else if (bundle.headcountData?.grades?.length && col === 'grade') {
        const filtered = bundle.headcountData.grades.filter(g => selectedGrades.length === 0 || selectedGrades.includes(g.grade));
        setLocalGroups(filtered.map(g => ({ key: `grade-${g.grade}`, name: g.grade, lives: g.lives, avgSA: g.avgSumAssured, avgSalary: g.avgSalary })));
      } else {
        // No members — use censusGrades, headcount grades, or fallback defaults
        const vals = selectedGrades.length > 0
          ? selectedGrades
          : censusGrades.length > 0
            ? censusGrades
            : (bundle.headcountData?.grades ?? []).map(g => g.grade);
        if (vals.length > 0) {
          setLocalGroups(vals.map(g => ({ key: `grade-${g}`, name: g, lives: 0, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary })));
        } else {
          // Absolute fallback: create sample grade groups
          const defaults = ['EXEC', 'MGR', 'VP', 'CXO'];
          setLocalGroups(defaults.map(g => ({ key: `grade-${g}`, name: g, lives: 0, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary })));
        }
      }
    } else if (mode === 'custom') {
      if (!hasCensus) { setLocalGroups([]); return; }
      const col = colOverride ?? gradeSourceColumn;
      if (members.length > 0 && col) {
        // Group by the selected single column
        const grouped = new Map<string, { lives: number; totalSA: number; totalSalary: number }>();
        members.forEach(m => {
          let val: string;
          if (col === 'dateOfBirth') val = ageBandFor(ageFromDob(m.dateOfBirth), DEFAULT_AGE_BANDS);
          else if (col === 'salary') val = salaryBandFor(m.salary);
          else val = (m as Record<string, unknown>)[col]?.toString() || 'Unknown';
          if (!grouped.has(val)) grouped.set(val, { lives: 0, totalSA: 0, totalSalary: 0 });
          const cur = grouped.get(val)!;
          grouped.set(val, { lives: cur.lives + 1, totalSA: cur.totalSA + m.sumAssured, totalSalary: cur.totalSalary + (m.salary ?? 0) });
        });
        setLocalGroups(Array.from(grouped.entries()).map(([key, data]) => ({
          key: `custom-${key}`, name: key, lives: data.lives, avgSA: data.lives > 0 ? data.totalSA / data.lives : 0,
          avgSalary: data.lives > 0 ? data.totalSalary / data.lives : 0,
        })).filter(g => g.lives > 0));
      } else if (members.length > 0 && selectedColumns.length > 0) {
        const grouped = new Map<string, { lives: number; totalSA: number; totalSalary: number }>();
        members.forEach(m => {
          const keyParts = selectedColumns.map(c => {
            if (c === 'dateOfBirth') return ageBandFor(ageFromDob(m.dateOfBirth), DEFAULT_AGE_BANDS);
            if (c === 'salary') return salaryBandFor(m.salary);
            return (m as Record<string, unknown>)[c]?.toString() ?? '—';
          });
          const k = keyParts.join(' × ');
          const cur = grouped.get(k) ?? { lives: 0, totalSA: 0, totalSalary: 0 };
          grouped.set(k, { lives: cur.lives + 1, totalSA: cur.totalSA + m.sumAssured, totalSalary: cur.totalSalary + (m.salary ?? 0) });
        });
        setLocalGroups(Array.from(grouped.entries()).map(([key, data]) => ({
          key: `custom-${key}`, name: key, lives: data.lives, avgSA: data.lives > 0 ? data.totalSA / data.lives : 0,
          avgSalary: data.lives > 0 ? data.totalSalary / data.lives : 0,
        })).filter(g => g.lives > 0));
      } else {
        // No members loaded — provide column-specific default groups
        const COLUMN_DEFAULTS: Record<string, string[]> = {
          grade: ['EXEC', 'MGR', 'VP', 'CXO'],
          gender: ['M', 'F'],
          location: ['Bengaluru', 'Chennai', 'Hyderabad', 'Mumbai', 'Pune'],
          salary: ['< 5L', '5L – 10L', '10L – 20L', '20L – 50L', '50L+'],
          dateOfBirth: DEFAULT_AGE_BANDS,
        };
        const defaults = col ? (COLUMN_DEFAULTS[col] ?? ['Group 1', 'Group 2']) : ['All employees'];
        setLocalGroups(defaults.map(g => ({ key: `custom-${g}`, name: g, lives: 0, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary })));
      }
    } else {
      // Reset to default
      const grades = bundle.headcountData?.grades ?? [];
      if (grades.length > 1) {
        setLocalGroups(grades.map(g => ({ key: g.grade, name: g.grade, lives: g.lives, avgSA: g.avgSumAssured, avgSalary: g.avgSalary })));
      } else {
        setLocalGroups([{ key: 'all', name: 'All employees', lives: totalLives, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary }]);
      }
    }
  }

  // Distinct values observed in census members for an arbitrary column — used to populate
  // the per-group dropdowns when Custom mode has more than one column selected.
  function distinctValuesFor(col: string): string[] {
    if (censusMembers.length === 0) return [];
    if (col === 'dateOfBirth') return [...new Set(censusMembers.map(m => ageBandFor(ageFromDob(m.dateOfBirth), DEFAULT_AGE_BANDS)))];
    if (col === 'salary') return [...new Set(censusMembers.map(m => salaryBandFor(m.salary)))];
    return [...new Set(censusMembers.map(m => (m as Record<string, unknown>)[col]?.toString()).filter(Boolean))] as string[];
  }

  // Toggle a column in/out of Custom mode's multiselect.
  // - 0 columns: clear groups.
  // - 1 column: fall back to the existing single-column grouping (group name = the field value).
  // - 2+ columns: collapse to one editable "Group N" row per group, with a dropdown/input per
  //   selected column instead of baking the combination into the group name.
  function toggleCustomColumn(col: string, checked: boolean) {
    if (checked && selectedColumns.length >= 3) return;
    const next = checked ? [...selectedColumns, col] : selectedColumns.filter(c => c !== col);
    setSelectedColumns(next);

    if (next.length === 0) {
      setLocalGroups([]);
      return;
    }
    if (next.length === 1) {
      setGradeSourceColumn(next[0]);
      setCustomColumn(next[0]);
      applyGrouping('custom', next[0]);
      return;
    }

    const wasMulti = selectedColumns.length > 1;
    if (!wasMulti || localGroups.length === 0) {
      const values: Record<string, string> = {};
      next.forEach(c => { values[c] = censusMembers.length > 0 ? (distinctValuesFor(c)[0] ?? '') : `${CENSUS_COLUMN_LABELS[c] ?? c} 1`; });
      setLocalGroups([{ key: `group-${Date.now()}`, name: 'Group 1', lives: 0, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary, customValues: values }]);
    } else if (checked) {
      setLocalGroups(prev => prev.map((g, i) => ({
        ...g,
        customValues: {
          ...g.customValues,
          [col]: censusMembers.length > 0 ? (distinctValuesFor(col)[0] ?? '') : `${CENSUS_COLUMN_LABELS[col] ?? col} ${i + 1}`,
        },
      })));
    } else {
      setLocalGroups(prev => prev.map(g => {
        const { [col]: _drop, ...rest } = g.customValues ?? {};
        return { ...g, customValues: rest };
      }));
    }
  }

  // Extract unique values from census members for the selected grade source column
  const censusGrades = useMemo(() => {
    const members = censusMembers;
    if (members.length === 0) return [] as string[];
    if (gradeSourceColumn === 'custom') return [] as string[];
    if (gradeSourceColumn === 'dateOfBirth') {
      // Bucket ages into bands
      const bands = new Set<string>();
      members.forEach(m => {
        const age = ageFromDob(m.dateOfBirth);
        if (age < 26) bands.add('18-25');
        else if (age < 36) bands.add('26-35');
        else if (age < 46) bands.add('36-45');
        else if (age < 56) bands.add('46-55');
        else if (age < 66) bands.add('56-65');
        else bands.add('65+');
      });
      return Array.from(bands).sort();
    }
    if (gradeSourceColumn === 'salary') {
      const bands = new Set<string>();
      members.forEach(m => {
        if (m.salary < 500_000) bands.add('< 5L');
        else if (m.salary < 1_000_000) bands.add('5L – 10L');
        else if (m.salary < 2_000_000) bands.add('10L – 20L');
        else if (m.salary < 5_000_000) bands.add('20L – 50L');
        else bands.add('50L+');
      });
      return Array.from(bands);
    }
    const vals = [...new Set(members.map(m => (m as Record<string, unknown>)[gradeSourceColumn]?.toString()).filter(Boolean))] as string[];
    return vals.sort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [censusMembers.length, gradeSourceColumn]);
  // Initialize selectedGrades from census if empty
  useEffect(() => {
    if (selectedGrades.length === 0 && censusGrades.length > 0) {
      setSelectedGrades(censusGrades);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [censusGrades.length]);

  // Restore scroll
  useEffect(() => {
    const saved = sessionStorage.getItem(`policy-vs-scroll-${rfqId}`);
    if (saved && versionsScrollRef.current) {
      versionsScrollRef.current.scrollTop = Number(saved);
    }
  }, [rfqId]);

  // const tabCls removed — using pill style below

  const saveVersionMeta = (name: string, note: string) => {
    const trimmedName = name.trim();
    const trimmedNote = note.trim();
    // Mirror into the session cache — bundle state alone does not survive navigation.
    setVersionCache(_cacheKey, {
      versionName: trimmedName || undefined,
      versionNote: trimmedNote,
    });
    updateBundle({
      quoteVersions: quoteVersions.map((v) =>
        v.id === versionId
          ? { ...v, name: trimmedName || v.name, note: trimmedNote || undefined }
          : v,
      ),
    });
  };

  // ── Overview tab content ────────────────────────────────────────────────

  function OverviewTab() {
    return (
      <div className="flex gap-5 p-4 overflow-auto">
        {/* Left: version journey */}
        <div className="w-56 shrink-0">
          <VersionJourney
            version={activeVersion}
            priceRun={priceRun}
            negotiationRounds={versionNegRounds}
            plans={versionPlans}
          />
        </div>

        {/* Right: stats + plan quick-view */}
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          {/* Version info card */}
          <div className="rounded-xl border bg-card p-5">
            {activeVersion ? (
              <>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-3xl font-black text-foreground tabular-nums leading-none">
                        V{activeVersion.versionNo}
                      </span>
                      {editName !== null ? (
                        <input
                          autoFocus
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onBlur={() => { saveVersionMeta(editName, editNote ?? activeVersion.note ?? ''); setEditName(null); }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') { saveVersionMeta(editName, editNote ?? activeVersion.note ?? ''); setEditName(null); }
                            if (e.key === 'Escape') setEditName(null);
                          }}
                          className="text-base font-semibold text-foreground bg-transparent border-b border-primary outline-none min-w-0 flex-1"
                        />
                      ) : (
                        <span
                          className="text-base font-semibold text-foreground cursor-text hover:text-primary transition-colors"
                          onClick={() => setEditName(activeVersion.name)}
                          title="Click to edit name"
                        >
                          {activeVersion.name}
                        </span>
                      )}
                    </div>
                    {editNote !== null ? (
                      <textarea
                        autoFocus
                        value={editNote}
                        rows={2}
                        onChange={(e) => setEditNote(e.target.value)}
                        onBlur={() => { saveVersionMeta(editName ?? activeVersion.name, editNote); setEditNote(null); }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditNote(null);
                        }}
                        className="text-sm text-muted-foreground bg-transparent border-b border-primary outline-none w-full resize-none italic mt-1 leading-snug"
                        placeholder="Add a note…"
                      />
                    ) : (
                      <p
                        className="text-sm italic mt-1 leading-snug cursor-text transition-colors hover:text-foreground"
                        style={{ color: activeVersion.note ? undefined : 'var(--muted-foreground)', opacity: activeVersion.note ? 1 : 0.5 }}
                        onClick={() => setEditNote(activeVersion.note ?? '')}
                        title="Click to edit note"
                      >
                        {activeVersion.note || 'Add a note…'}
                      </p>
                    )}
                  </div>
                  {activeVersion.status && (
                    <span className={cn(
                      'inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold shrink-0',
                      verStatusCls[activeVersion.status] ?? 'bg-muted text-muted-foreground',
                    )}>
                      {verStatusLabel[activeVersion.status] ?? activeVersion.status}
                    </span>
                  )}
                </div>

                {/* Stats grid */}
                <div className="grid grid-cols-3 gap-4 pt-3 border-t border-border/40">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Lives</p>
                    <p className="text-xl font-black text-foreground tabular-nums leading-none">
                      {bundle.censusSummary?.totalLives?.toLocaleString() ?? '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Annual Premium</p>
                    <p className="text-xl font-black text-foreground tabular-nums leading-none">
                      {priceRun ? `₹${(priceRun.finalPremiumInclGst / 100000).toFixed(1)}L` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Per Life</p>
                    <p className="text-xl font-black text-foreground tabular-nums leading-none">
                      {priceRun ? `₹${priceRun.perLifePremium.toLocaleString('en-IN')}` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Plans</p>
                    <p className="text-xl font-black text-foreground tabular-nums leading-none">
                      {versionPlans.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Neg. Rounds</p>
                    <p className="text-xl font-black text-foreground tabular-nums leading-none">
                      {versionNegRounds.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Loss Ratio</p>
                    <p className="text-xl font-black text-foreground tabular-nums leading-none">
                      {priceRun ? `${(priceRun.modelFactor * 100).toFixed(0)}%` : '—'}
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-8 text-center">
                <Info className="size-7 text-muted-foreground/30 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">Version not found.</p>
              </div>
            )}
          </div>

          {/* Plans — horizontal tri-panel cards */}
          {versionPlans.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Plans</p>
                <button
                  onClick={() => setVersionTab('plans')}
                  className="text-[10px] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-0.5"
                >
                  All plans <ChevronRight className="size-2.5" />
                </button>
              </div>
              <div className="flex flex-col gap-2.5">
                {versionPlans.map((plan) => {
                  const planPrice  = priceRun?.byPlan[plan.planId];
                  const richPrice  = priceRun?.byPlanRich?.[plan.planId];
                  const hasPricing = !!planPrice;
                  const lossRatio  = richPrice?.modelFactor ?? null;
                  const meta       = HANDOFF_META[plan.handoffStatus];

                  const uwStatusCls =
                    plan.handoffStatus === PlanHandoffStatus.PRICED             ? 'text-green-600'
                    : plan.handoffStatus === PlanHandoffStatus.UW_REFERRED      ? 'text-orange-600'
                    : plan.handoffStatus === PlanHandoffStatus.RETURNED         ? 'text-red-600'
                    : plan.handoffStatus === PlanHandoffStatus.PRICING_REQUESTED ? 'text-amber-600'
                    : 'text-muted-foreground';

                  return (
                    <div key={plan.planId} className="rounded-xl border border-border/40 bg-card overflow-hidden flex divide-x divide-border/40">

                      {/* ── Part 1: Plan detail ── */}
                      <button
                        type="button"
                        onClick={() => setVersionTab('plans')}
                        className="flex-[2] min-w-0 px-4 py-3.5 text-left hover:bg-muted/30 transition-colors flex flex-col justify-center gap-1 group"
                      >
                        {plan.planNumber && (
                          <span className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-wider leading-none">
                            {plan.planNumber}
                          </span>
                        )}
                        <p className="text-[13px] font-bold text-foreground leading-snug group-hover:text-foreground">
                          {plan.name}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] text-muted-foreground capitalize">
                            {plan.sumAssuredBasis.replace(/_/g, ' ').toLowerCase()}
                          </span>
                          {planPrice && (
                            <>
                              <span className="text-[10px] text-border">·</span>
                              <span className="text-[10px] text-muted-foreground tabular-nums">
                                {planPrice.lives.toLocaleString('en-IN')} lives
                              </span>
                            </>
                          )}
                        </div>
                      </button>

                      {/* ── Part 2: Underwriting ── */}
                      <button
                        type="button"
                        onClick={() => setVersionTab('pricing')}
                        className="flex-[1.2] min-w-0 px-4 py-3.5 text-left hover:bg-muted/30 transition-colors flex flex-col justify-center gap-1.5"
                      >
                        <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground leading-none">
                          Underwriting
                        </p>
                        <span className={cn('text-[11px] font-semibold leading-none', uwStatusCls)}>
                          {meta.label}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={cn(
                            'text-[10px] tabular-nums',
                            plan.completeness >= 80 ? 'text-muted-foreground'
                            : plan.completeness >= 40 ? 'text-amber-600'
                            : 'text-red-500',
                          )}>
                            {plan.completeness}% complete
                          </span>
                          {plan.excludedClauses.length > 0 && (
                            <>
                              <span className="text-[10px] text-border">·</span>
                              <span className="text-[10px] text-amber-600">
                                {plan.excludedClauses.length} excl.
                              </span>
                            </>
                          )}
                        </div>
                      </button>

                      {/* ── Part 3: Pricing ── */}
                      <button
                        type="button"
                        onClick={() => setVersionTab('pricing')}
                        className="flex-[1.2] min-w-0 px-4 py-3.5 text-left hover:bg-muted/30 transition-colors flex flex-col justify-center gap-1.5"
                      >
                        <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground leading-none">
                          Pricing
                        </p>
                        {hasPricing ? (
                          <>
                            <p className="text-[15px] font-black text-foreground tabular-nums leading-none">
                              ₹{(planPrice.premium / 100000).toFixed(1)}L
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {lossRatio !== null && (
                                <span className="text-[10px] text-muted-foreground tabular-nums">
                                  LR {(lossRatio * 100).toFixed(0)}%
                                </span>
                              )}
                              {(planPrice.effectiveDiscountPct ?? 0) > 0 && (
                                <>
                                  <span className="text-[10px] text-border">·</span>
                                  <span className="text-[10px] text-muted-foreground tabular-nums">
                                    −{planPrice.effectiveDiscountPct}% disc.
                                  </span>
                                </>
                              )}
                            </div>
                          </>
                        ) : (
                          <p className="text-[11px] text-muted-foreground italic">Not yet priced</p>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Validation receipt */}
          {activeVersion?.validationReceipt && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 flex items-center gap-3">
              <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-emerald-800">Validated</p>
                <p className="text-[10px] text-emerald-700 font-mono truncate">
                  {activeVersion.validationReceipt.configHash}
                </p>
              </div>
              <p className="text-[10px] text-emerald-600 shrink-0">
                {formatDate(activeVersion.validationReceipt.validatedAt)}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── UW Evaluation tab ───────────────────────────────────────────────────

  function UwTab() {
    const uwGroups: Record<string, { label: string; cls: string; plans: typeof versionPlans }> = {
      [PlanHandoffStatus.PRICED]:             { label: 'Priced',              cls: 'bg-emerald-50 border-emerald-200 text-emerald-700', plans: [] },
      [PlanHandoffStatus.UW_REFERRED]:        { label: 'With Underwriter',    cls: 'bg-amber-50 border-amber-200 text-amber-700',    plans: [] },
      [PlanHandoffStatus.PRICING_REQUESTED]:  { label: 'Pricing Requested',   cls: 'bg-indigo-50 border-indigo-200 text-indigo-700',  plans: [] },
      [PlanHandoffStatus.RETURNED]:           { label: 'Returned',            cls: 'bg-slate-100 border-slate-200 text-slate-600',    plans: [] },
      [PlanHandoffStatus.DRAFT]:              { label: 'Not Submitted',       cls: 'bg-muted border-border text-muted-foreground',    plans: [] },
    };
    for (const p of versionPlans) {
      if (uwGroups[p.handoffStatus]) uwGroups[p.handoffStatus].plans.push(p);
    }

    return (
      <div className="p-4 flex flex-col gap-4 overflow-auto">
        {versionPlans.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <ShieldCheck className="size-8 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">No plans in this version yet.</p>
          </div>
        ) : (
          Object.entries(uwGroups)
            .filter(([, g]) => g.plans.length > 0)
            .map(([key, group]) => (
              <div key={key}>
                <div className="flex items-center gap-2 mb-2">
                  <span className={cn(
                    'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold',
                    group.cls,
                  )}>
                    {group.label}
                  </span>
                  <span className="text-[10px] text-muted-foreground">{group.plans.length} plan{group.plans.length !== 1 ? 's' : ''}</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {group.plans.map((plan) => (
                    <div key={plan.planId} className="rounded-xl border border-border bg-card px-4 py-3 flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <Layers className="size-3.5 text-muted-foreground shrink-0" />
                        <p className="text-[13px] font-semibold text-foreground flex-1 truncate">{plan.name}</p>
                        {plan.productCode && (
                          <span className="text-[10px] font-mono text-muted-foreground shrink-0">{plan.productCode}</span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <span className="text-muted-foreground">UW Method: </span>
                          <span className="font-medium">{plan.uwMethod ?? '—'}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Completeness: </span>
                          <span className={cn('font-semibold', plan.completeness >= 80 ? 'text-emerald-600' : plan.completeness >= 40 ? 'text-amber-600' : 'text-red-500')}>
                            {plan.completeness}%
                          </span>
                        </div>
                      </div>
                      {plan.excludedClauses.length > 0 && (
                        <p className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                          {plan.excludedClauses.length} exclusion{plan.excludedClauses.length !== 1 ? 's' : ''}
                          {plan.excludedClauses.slice(0, 2).map((c) => ` · ${c.label}`).join('')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))
        )}
      </div>
    );
  }

  // ── Pricing tab — delegated to top-level component ─────────────────────

  // ── Negotiation tab — delegated to top-level component ─────────────────


  // ── (Documents tab removed) ────────────────────────────────────────────

  // ── Cockpit tab content ──────────────────────────────────────────────────
  // ── Cockpit tab content ──────────────────────────────────────────────────
  function CockpitTab() {
    if (!activeVersion) return null;

    const appetite    = bundle.mphAppetite;
    const routing: 'STP' | 'REFER' | null = appetite
      ? appetite.uwAuthorityBand.toUpperCase().includes('SALES') ? 'STP' : 'REFER'
      : null;

    const allPriced   = versionPlans.length > 0 && versionPlans.every((p) => p.handoffStatus === PlanHandoffStatus.PRICED);
    const anyUwRef    = versionPlans.some((p) => p.handoffStatus === PlanHandoffStatus.UW_REFERRED);
    const lives       = priceRun?.lives
      ?? bundle.censusSummary?.totalLives
      ?? (bundle as any).headcountData?.totalLives
      ?? versionPlans.reduce((s, p) => s + (p.lives ?? 0), 0);
    const discPct     = priceRun?.technicalPremium
      ? Math.round((1 - priceRun.negotiatedPremium / priceRun.technicalPremium) * 100)
      : null;
    const versionNegCount = versionNegRounds.length;

    // Cross-version comparisons for metric badge/colour — on a tie show only the best badge (lowest premium, max profit)
    const pricedEntries = profitability.pricedVersions;
    const minPremiumVal = pricedEntries.length >= 2 ? Math.min(...pricedEntries.map((e) => e.finalPremiumInclGst)) : null;
    const maxPremiumVal = pricedEntries.length >= 2 ? Math.max(...pricedEntries.map((e) => e.finalPremiumInclGst)) : null;
    const minLRVal      = pricedEntries.length >= 2 ? Math.min(...pricedEntries.map((e) => e.modelFactor)) : null;
    const maxLRVal      = pricedEntries.length >= 2 ? Math.max(...pricedEntries.map((e) => e.modelFactor)) : null;
    const isLowestPremium  = minPremiumVal !== null && priceRun !== null && priceRun.finalPremiumInclGst === minPremiumVal;
    const isHighestPremium = maxPremiumVal !== null && priceRun !== null && priceRun.finalPremiumInclGst === maxPremiumVal && minPremiumVal !== maxPremiumVal;
    const isHighestLR      = maxLRVal !== null && priceRun !== null && priceRun.modelFactor === maxLRVal;
    const isLowestLR       = minLRVal !== null && priceRun !== null && priceRun.modelFactor === minLRVal && minLRVal !== maxLRVal;

    const handoffCls: Partial<Record<PlanHandoffStatus, string>> = {
      [PlanHandoffStatus.PRICED]:            'bg-emerald-50 text-emerald-700 border-emerald-200',
      [PlanHandoffStatus.PRICING_REQUESTED]: 'bg-amber-50  text-amber-700  border-amber-200',
      [PlanHandoffStatus.UW_REFERRED]:       'bg-sky-50    text-sky-700    border-sky-200',
      [PlanHandoffStatus.RETURNED]:          'bg-purple-50 text-purple-700 border-purple-200',
      [PlanHandoffStatus.DRAFT]:             'bg-muted     text-muted-foreground border-border',
    };
    const handoffLabel: Partial<Record<PlanHandoffStatus, string>> = {
      [PlanHandoffStatus.PRICED]:            'Priced',
      [PlanHandoffStatus.PRICING_REQUESTED]: 'Pricing Req.',
      [PlanHandoffStatus.UW_REFERRED]:       'With UW',
      [PlanHandoffStatus.RETURNED]:          'Returned',
      [PlanHandoffStatus.DRAFT]:             'Draft',
    };

    const readiness = [
      { label: 'Plans',      ok: versionPlans.length > 0,  tab: 'plans'   as const },
      { label: 'All Priced', ok: allPriced,                 tab: 'plans'   as const },
      { label: 'UW Ready',   ok: !!appetite,               tab: 'uw-evaluation' as const },
      { label: 'Census',     ok: !!bundle.censusSummary,   tab: 'plans'   as const },
      { label: 'Validated',  ok: !!activeVersion.validationReceipt, tab: 'version-summary' as const },
    ];
    const readinessScore = readiness.filter((r) => r.ok).length;

    return (
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* ── Main content ───────────────────────────────────────────────── */}
        <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">

          {/* Version title row */}
          {(() => {
            const isEditing = editName !== null || editNote !== null;
            const doSave = () => {
              saveVersionMeta(editName ?? activeVersion.name, editNote ?? activeVersion.note ?? '');
              setEditName(null);
              setEditNote(null);
            };
            const doCancel = () => { setEditName(null); setEditNote(null); };
            return (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {editName !== null ? (
                      <input
                        autoFocus
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Escape') doCancel(); }}
                        className="text-lg font-bold text-foreground bg-background border border-border rounded-md outline-none leading-snug w-full px-2 py-0.5 focus:border-border/80"
                      />
                    ) : (
                      <h2
                        className="text-lg font-bold text-foreground leading-snug cursor-text hover:text-primary transition-colors"
                        onClick={() => setEditName(activeVersion.name)}
                        title="Click to edit"
                      >
                        {activeVersion.name}
                      </h2>
                    )}
                    {!isEditing && isLowestPremium  && <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 uppercase tracking-wide"><ArrowDown className="size-2.5" />Lowest Premium</span>}
                    {!isEditing && isHighestPremium && <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-600 uppercase tracking-wide"><ArrowUp className="size-2.5" />Highest Premium</span>}
                    {!isEditing && isHighestLR      && <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 uppercase tracking-wide"><ArrowUp className="size-2.5" />Max Profit</span>}
                    {!isEditing && isLowestLR       && <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-600 uppercase tracking-wide"><ArrowDown className="size-2.5" />Min Profit</span>}
                  </div>
                  {editNote !== null ? (
                    <textarea
                      autoFocus
                      value={editNote}
                      rows={1}
                      onChange={(e) => setEditNote(e.target.value)}
                      onInput={(e) => {
                        const el = e.currentTarget;
                        el.style.height = 'auto';
                        el.style.height = `${el.scrollHeight}px`;
                      }}
                      onKeyDown={(e) => { if (e.key === 'Escape') doCancel(); }}
                      className="text-sm text-muted-foreground bg-background border border-border rounded-md outline-none w-full resize-none overflow-hidden mt-0.5 leading-snug px-2 py-1 focus:border-border/80"
                      placeholder="Add a note…"
                    />
                  ) : (
                    <p
                      className="text-sm mt-0.5 leading-snug cursor-text hover:text-foreground transition-colors"
                      style={{ color: 'var(--muted-foreground)', opacity: activeVersion.note ? 1 : 0.4 }}
                      onClick={() => setEditNote(activeVersion.note ?? '')}
                      title="Click to edit note"
                    >
                      {activeVersion.note || 'Add a note…'}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isEditing ? (
                    <>
                      <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={doCancel}>
                        Cancel
                      </Button>
                      <Button size="sm" className="h-8 text-xs" onClick={doSave}>
                        Save
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5">
                        <SquareSplitHorizontal className="size-3" />
                        Compare
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" className="h-8 w-8 p-0">
                            <EllipsisVertical className="size-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Version actions</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="gap-2 text-sm">
                            <PlusCircle className="size-3.5 text-muted-foreground" />
                            New version
                          </DropdownMenuItem>
                          <DropdownMenuItem className="gap-2 text-sm">
                            <Pencil className="size-3.5 text-muted-foreground" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem className="gap-2 text-sm">
                            <Copy className="size-3.5 text-muted-foreground" />
                            Duplicate
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="gap-2 text-sm">
                            <Archive className="size-3.5 text-muted-foreground" />
                            Archive
                          </DropdownMenuItem>
                          <DropdownMenuItem className="gap-2 text-sm text-red-600 focus:text-red-600 focus:bg-red-50">
                            <Trash2 className="size-3.5" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ── Data-required pending actions (mirrors tab ribbons) ── */}
          {(() => {
            const unpricedCount = versionPlans.filter((p) => p.handoffStatus !== PlanHandoffStatus.PRICED).length;
            type DataAction = { tab: VersionTab; tabLabel: string; title: string; description: string; ctaLabel: string; icon: React.ReactNode; onAction: () => void };
            const dataActions: DataAction[] = [];
            if (versionPlans.length === 0) {
              dataActions.push({
                tab: 'plans', tabLabel: 'PLANS',
                title: 'Add Plans to This Version',
                description: 'At least one plan is required before pricing can be dispatched or UW evaluated.',
                ctaLabel: 'Add Plan',
                icon: <Activity className="size-3.5 text-muted-foreground" />,
                onAction: () => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}`),
              });
            }
            if (versionPlans.length > 0 && !allPriced) {
              dataActions.push({
                tab: 'pricing', tabLabel: 'PRICING',
                title: 'Dispatch Plans for Pricing',
                description: `${unpricedCount} plan${unpricedCount !== 1 ? 's' : ''} haven't been priced yet — dispatch to the actuary desk to generate premium quotes.`,
                ctaLabel: 'Go to Pricing',
                icon: <BarChart3 className="size-3.5 text-muted-foreground" />,
                onAction: () => setVersionTab('pricing'),
              });
            }
            if (anyUwPending) {
              dataActions.push({
                tab: 'uw-evaluation', tabLabel: 'UW EVALUATION',
                title: 'UW Referral Pending',
                description: 'Plans with UW referral status need underwriting evaluation before the version can be finalised.',
                ctaLabel: 'Review UW',
                icon: <ShieldCheck className="size-3.5 text-muted-foreground" />,
                onAction: () => setVersionTab('uw-evaluation'),
              });
            }
            if (dataActions.length === 0) return null;
            return (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">Data Required</h3>
                  <span className="inline-flex items-center justify-center min-w-[1rem] h-4 px-1 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold">
                    {dataActions.length}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {dataActions.map((action) => (
                    <div
                      key={action.tab}
                      className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-2.5 cursor-pointer hover:bg-accent/40 hover:border-border/80 transition-colors"
                      onClick={() => action.onAction()}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border border-transparent bg-secondary text-secondary-foreground shrink-0">{action.tabLabel}</span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 shrink-0">Data required</span>
                        </div>
                        <Button variant="secondary" size="xs" onClick={(e) => { e.stopPropagation(); action.onAction(); }}>
                          {action.ctaLabel} <ArrowRight />
                        </Button>
                      </div>
                      <div className="flex items-start gap-3">
                        <span className="size-7 rounded-lg bg-secondary flex items-center justify-center shrink-0 mt-0.5">
                          {action.icon}
                        </span>
                        <div className="flex flex-col gap-1 min-w-0">
                          <p className="text-[13px] font-semibold text-foreground leading-snug">{action.title}</p>
                          <p className="text-[12px] text-muted-foreground leading-relaxed">{action.description}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Metric strip */}
          <div className="grid grid-cols-4 gap-2">
            {/* Premium */}
            <div className="rounded-xl border border-border bg-card px-4 py-3 flex flex-col h-24">
              <div className="flex items-center justify-between">
                <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground whitespace-nowrap">Total Premium</p>
                {isLowestPremium  && <span className="text-[8px] font-bold bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full px-1.5 py-0.5 uppercase tracking-wide">Lowest</span>}
                {isHighestPremium && <span className="text-[8px] font-bold bg-red-50 border border-red-200 text-red-600 rounded-full px-1.5 py-0.5 uppercase tracking-wide">Highest</span>}
              </div>
              <div className="flex-1 flex items-center">
                <p className={cn('text-xl font-black tabular-nums',
                  !priceRun ? 'text-muted-foreground' : isLowestPremium ? 'text-emerald-600' : isHighestPremium ? 'text-red-500' : 'text-foreground'
                )}>
                  {priceRun ? `₹${(priceRun.finalPremiumInclGst / 100000).toFixed(1)}L` : '—'}
                </p>
              </div>
              <p className="text-[10px] text-muted-foreground">/ year, incl. GST</p>
            </div>
            {/* Lives */}
            <div className="rounded-xl border border-border bg-card px-4 py-3 flex flex-col h-24">
              <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground whitespace-nowrap">Total Lives</p>
              <div className="flex-1 flex items-center">
                <p className="text-xl font-black tabular-nums text-foreground">{lives > 0 ? lives.toLocaleString('en-IN') : '—'}</p>
              </div>
              <p className="text-[10px] text-muted-foreground">total covered</p>
            </div>
            {/* LR */}
            <div className="rounded-xl border border-border bg-card px-4 py-3 flex flex-col h-24">
              <div className="flex items-center justify-between">
                <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground whitespace-nowrap">Loss Ratio</p>
                {isHighestLR && <span className="text-[8px] font-bold bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full px-1.5 py-0.5 uppercase tracking-wide">Max</span>}
                {isLowestLR  && <span className="text-[8px] font-bold bg-red-50 border border-red-200 text-red-600 rounded-full px-1.5 py-0.5 uppercase tracking-wide">Min</span>}
              </div>
              <div className="flex-1 flex items-center">
                <p className={cn('text-xl font-black tabular-nums',
                  !priceRun ? 'text-muted-foreground' : isHighestLR ? 'text-emerald-600' : isLowestLR ? 'text-red-500' : 'text-foreground'
                )}>
                  {priceRun ? `${(priceRun.modelFactor * 100).toFixed(1)}%` : '—'}
                </p>
              </div>
              {priceRun ? (
                <p className={cn('text-[10px]', priceRun.feasible ? 'text-emerald-600' : 'text-red-500')}>
                  {priceRun.feasible ? '✓ Feasible' : '✗ Not feasible'}
                </p>
              ) : (
                <p className="text-[10px] text-muted-foreground">model factor</p>
              )}
            </div>
            {/* Discount */}
            <div className="rounded-xl border border-border bg-card px-4 py-3 flex flex-col h-24">
              <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground whitespace-nowrap">Discount</p>
              <div className="flex-1 flex items-center">
                <p className="text-xl font-black tabular-nums text-foreground">{discPct !== null ? `${discPct}%` : '—'}</p>
              </div>
              {priceRun?.pricedAt ? (
                <p className="text-[10px] text-muted-foreground">
                  Priced {new Date(priceRun.pricedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                </p>
              ) : (
                <p className="text-[10px] text-muted-foreground">off technical</p>
              )}
            </div>
          </div>

          {/* Pending actions triage strip */}
          <VersionTriageStrip
            rfqId={rfqId}
            versionId={versionId}
            plans={versionPlans}
            onTabSwitch={setVersionTab}
          />

          {/* Plans — horizontal tri-panel cards */}
          {/* Plans subtitle row — always visible */}
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-bold text-foreground leading-snug">Plans</h3>
            {!isFrozen && (
              <div className="flex items-center -space-x-px">
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5 rounded-r-none pr-2.5"
                  onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}`)}>
                  <Plus className="size-3" /> Add plan
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="outline" className="h-7 w-6 rounded-l-none px-0">
                      <ChevronDown className="size-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <DropdownMenuLabel className="text-xs text-muted-foreground font-medium">Start from a template</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {PLAN_TEMPLATES.map((t) => (
                      <DropdownMenuItem key={t.id} className="flex flex-col items-start gap-0.5 py-2.5 cursor-pointer"
                        onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}&template=${t.id}`)}>
                        <span className="text-xs font-semibold text-foreground">{t.name}</span>
                        <span className="text-[11px] text-muted-foreground leading-snug">{t.description}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>
          {versionPlans.length > 0 ? (
            <div>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-1.5">
                  {/* UW badge */}
                  {anyUwRef ? (
                    <span className="text-[10px] font-semibold border border-sky-200 bg-sky-50 text-sky-700 rounded-full px-2 py-0.5">UW: Referred</span>
                  ) : appetite ? (
                    <span className="text-[10px] font-semibold border border-emerald-200 bg-emerald-50 text-emerald-700 rounded-full px-2 py-0.5">UW: STP</span>
                  ) : null}
                  {/* Pricing badge */}
                  {routing === 'STP' ? (
                    <span className="text-[10px] font-semibold border border-emerald-200 bg-emerald-50 text-emerald-700 rounded-full px-2 py-0.5">Pricing: Auto</span>
                  ) : routing === 'REFER' ? (
                    <span className="text-[10px] font-semibold border border-amber-200 bg-amber-50 text-amber-700 rounded-full px-2 py-0.5">Pricing: Manual</span>
                  ) : null}
                  <Button variant="ghost" size="sm" className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-foreground" onClick={() => setVersionTab('plans')}>
                    All plans <ArrowRight className="size-3" />
                  </Button>
                </div>
              </div>
              <div className="flex flex-col gap-2.5">
                {versionPlans.map((p) => {
                  const richPrice = priceRun?.byPlanRich?.[p.planId];

                  // Formatted sum assured label
                  const saLabel = p.salaryMultiple
                    ? `${p.salaryMultiple}× salary`
                    : p.flatSi
                    ? `₹${p.flatSi >= 100000 ? (p.flatSi / 100000).toFixed(0) + 'L' : (p.flatSi / 1000).toFixed(0) + 'K'} flat`
                    : p.sumAssuredBasis.replace(/_/g, ' ').toLowerCase();

                  // Submitted premium (tech) for in-flight/returned states
                  const submittedPrem = richPrice?.technicalPremium
                    ? `₹${(richPrice.technicalPremium / 100000).toFixed(2)}L`
                    : null;

                  return (
                    <div key={p.planId} className="relative rounded-xl border border-border/40 bg-card overflow-hidden flex divide-x divide-border/40">

                      {/* Deviation badge */}
                      {p.hasDeviation && (
                        <span className="absolute top-2 right-2 z-10 text-[8px] font-bold uppercase tracking-wider border border-amber-300 text-amber-700 bg-amber-50 rounded px-1.5 py-0.5">
                          Deviation
                        </span>
                      )}

                      {/* ── Part 1: Plan detail ── */}
                      <button
                        type="button"
                        onClick={() => setVersionTab('plans')}
                        className="flex-[2] min-w-0 px-4 py-3.5 text-left hover:bg-muted/30 transition-colors flex flex-col justify-center gap-1"
                      >
                        {p.planNumber && (
                          <span className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-wider leading-none">
                            {p.planNumber}
                          </span>
                        )}
                        <p className="text-[13px] font-bold text-foreground leading-snug">{p.name}</p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] text-muted-foreground">{saLabel}</span>
                          <span className="text-[10px] text-border">·</span>
                          <span className="text-[10px] text-muted-foreground">
                            {p.benefits.length} benefit{p.benefits.length !== 1 ? 's' : ''}
                          </span>
                          {(p.lives ?? 0) > 0 && (
                            <>
                              <span className="text-[10px] text-border">·</span>
                              <span className="text-[10px] text-muted-foreground tabular-nums">
                                {p.lives!.toLocaleString('en-IN')} lives
                              </span>
                            </>
                          )}
                        </div>
                      </button>

                      {/* ── Part 2: Underwriting ── */}
                      <button
                        type="button"
                        onClick={() => setVersionTab('uw-evaluation')}
                        className="flex-[1.2] min-w-0 px-4 py-3.5 text-left hover:bg-muted/30 transition-colors flex flex-col justify-center gap-1"
                      >
                        <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground leading-none mb-0.5">
                          Underwriting
                        </p>
                        {p.routingVerdict === 'PRE_APPROVED_STP' ? (
                          <span className="inline-flex items-center text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5 w-fit">
                            UW: STP
                          </span>
                        ) : p.uwHandoffStatus === 'APPROVED' ? (
                          <>
                            <span className="text-[11px] font-semibold text-green-600 leading-none">Approved ✓</span>
                            <span className="text-[10px] text-muted-foreground mt-0.5">Standard terms</span>
                          </>
                        ) : p.uwHandoffStatus === 'APPROVED_WITH_CONDITIONS' ? (
                          <>
                            <span className="text-[11px] font-semibold text-green-600 leading-none">Approved ✓</span>
                            <span className="text-[10px] text-amber-600 mt-0.5">With conditions</span>
                          </>
                        ) : p.uwHandoffStatus === 'DECLINED' ? (
                          <>
                            <span className="text-[11px] font-semibold text-red-600 leading-none">Declined ✗</span>
                            <span className="text-[10px] text-muted-foreground mt-0.5">See UW evaluation</span>
                          </>
                        ) : p.uwHandoffStatus === 'UW_REFERRED' ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-600">
                              <span className="size-1.5 rounded-full bg-blue-500 animate-pulse shrink-0" />
                              With underwriter
                            </span>
                            {p.uwProposedTerms && (
                              <span className="text-[10px] text-muted-foreground mt-0.5">
                                Proposed: {p.uwProposedTerms === 'STANDARD' ? 'Std. terms' : 'With conditions'}
                              </span>
                            )}
                          </>
                        ) : p.uwHandoffStatus === 'RETURNED' ? (
                          <span className="text-[11px] font-semibold text-amber-600">Rework needed</span>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">Not referred</span>
                        )}
                      </button>

                      {/* ── Part 3: Pricing ── */}
                      <button
                        type="button"
                        onClick={() => setVersionTab('pricing')}
                        className="flex-[1.2] min-w-0 px-4 py-3.5 text-left hover:bg-muted/30 transition-colors flex flex-col justify-center gap-1"
                      >
                        <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground leading-none mb-0.5">
                          Pricing
                        </p>
                        {p.handoffStatus === PlanHandoffStatus.PRICED && richPrice ? (
                          <>
                            <p className="text-[14px] font-black text-green-600 tabular-nums leading-none">
                              ₹{(richPrice.actuaryPremium / 100000).toFixed(2)}L
                              <span className="text-[10px] font-normal text-muted-foreground ml-1">/ yr</span>
                            </p>
                            <span className="text-[10px] text-muted-foreground">
                              Model factor {(richPrice.modelFactor * 100).toFixed(0)}%
                            </span>
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold text-green-700 bg-green-50 border border-green-200 rounded-full px-1.5 py-0.5 w-fit mt-0.5">
                              Priced ✓
                            </span>
                          </>
                        ) : p.handoffStatus === PlanHandoffStatus.PRICING_REQUESTED ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-600">
                              <span className="size-1.5 rounded-full bg-blue-500 animate-pulse shrink-0" />
                              With actuary
                            </span>
                            {submittedPrem && (
                              <span className="text-[10px] text-muted-foreground mt-0.5">Submitted: {submittedPrem} tech</span>
                            )}
                          </>
                        ) : p.handoffStatus === PlanHandoffStatus.RETURNED ? (
                          <>
                            <span className="text-[11px] font-semibold text-amber-600">Rework needed</span>
                            {submittedPrem && (
                              <span className="text-[10px] text-muted-foreground mt-0.5">Submitted: {submittedPrem} tech</span>
                            )}
                          </>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">Not dispatched</span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-muted/20 px-5 py-8 flex flex-col items-center gap-2 text-center">
              <Activity className="size-7 text-muted-foreground/30" />
              <p className="text-sm font-medium text-muted-foreground">No plans yet</p>
            </div>
          )}

          {/* Metadata row */}
          <div className="flex items-center gap-4 flex-wrap text-xs text-muted-foreground pb-2">
            <span><span className="font-semibold text-foreground">{formatDate(activeVersion.createdAt)}</span> created</span>
            <span className="text-border">·</span>
            <span><span className="font-semibold text-foreground">{versionPlans.length}</span> plan{versionPlans.length !== 1 ? 's' : ''}</span>
            <span className="text-border">·</span>
            <span><span className="font-semibold text-foreground">{versionNegCount}</span> neg. round{versionNegCount !== 1 ? 's' : ''}</span>
            <span className="text-border">·</span>
            <span><span className="font-semibold text-foreground">{lives.toLocaleString()}</span> lives</span>
            {activeVersion.validationReceipt && (
              <>
                <span className="text-border">·</span>
                <span className="text-emerald-600 font-semibold">Validated {formatDate(activeVersion.validationReceipt.validatedAt)}</span>
              </>
            )}
          </div>

        </div>

      </div>
    );
  }

  const VERSION_TABS = [
    { key: 'version-summary' as const,  label: 'Version Summary',  icon: LayoutDashboard },
    { key: 'plans' as const,            label: 'Plans',            icon: Activity },
    { key: 'plan-allocation' as const,  label: 'Plan Allocation',  icon: Users },
    { key: 'uw-evaluation' as const,    label: 'UW Evaluation',    icon: ShieldCheck },
    { key: 'pricing' as const,          label: 'Pricing',          icon: BarChart3 },
    { key: 'dispatch' as const,         label: 'Dispatch',         icon: Send },
    { key: 'negotiation' as const,      label: 'Negotiation',      icon: Scale },
    { key: 'rate-card' as const,        label: 'Rate Card',        icon: CreditCard },
  ];

  // Tab completion status for indicator icons
  const versionTabStatus: Partial<Record<VersionTab, 'ok' | 'warn'>> = {
    plans:           versionPlans.length === 0 ? 'warn' : 'ok',
    pricing:         versionPlans.length > 0 && !allPriced ? 'warn' : allPriced ? 'ok' : undefined,
    'uw-evaluation': anyUwPending ? 'warn' : undefined,
  };


  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* ── Page-level header — matches quote detail page ─────────── */}
      <div className="bg-background shrink-0">
        {/* Title block */}
        <div className="flex items-start gap-2 px-4 py-3">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{employerName}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {rfqId.toUpperCase()}
              {bundle.lob && <>{' · '}{bundle.lob}</>}
              {bundle.businessType && <>{' · '}{labelForBusinessType(bundle.businessType)}</>}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" className="gap-1.5"
                onClick={() => router.push(`/policy/quotes/${rfqId}?tab=frozen-versions`)}>
                Quote Package <ArrowRight className="size-3.5" />
              </Button>
              <Button variant="outline" size="icon" className="size-9 shrink-0 shadow-sm">
                <EllipsisVertical className="size-4" />
              </Button>
            </div>
          </div>
        </div>
        {/* Metadata strip */}
        <div className="flex items-center justify-between px-4 pb-3 gap-4 border-b border-border/40">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
              <ShieldUser className="size-2.5 text-muted-foreground" />
              <span className="text-muted-foreground">Sales RM</span>
              <span className="font-medium text-foreground">{qsStateForSidebar?.salesPerson || salesOwner?.name || '—'}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
              <ShieldUser className="size-2.5 text-muted-foreground" />
              <span className="text-muted-foreground">Servicing RM</span>
              <span className="font-medium text-foreground">{qsStateForSidebar?.servicingRm || '—'}</span>
            </span>
            {qsStateForSidebar?.chain === 'direct' ? (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                <Building2 className="size-2.5 text-muted-foreground" />
                <span className="font-medium text-foreground">Direct</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                <Handshake className="size-2.5 text-muted-foreground" />
                <span className="text-muted-foreground">Broker</span>
                <span className="font-medium text-foreground">{qsStateForSidebar?.intSearch || brokerName || '—'}</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-5">
            <div className="flex items-center gap-1">
              <Calendar className="size-3 text-muted-foreground shrink-0" />
              <span className="text-[10px] text-muted-foreground">Created on</span>
              <span className="text-[10px] font-medium text-foreground">
                {bundle.createdAt ? new Date(bundle.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Clock4 className="size-3 text-muted-foreground shrink-0" />
              <span className="text-[10px] text-muted-foreground">Expires in</span>
              <span className="text-[10px] font-medium text-foreground">
                {effectiveDate ? (() => { const d = Math.ceil((new Date(effectiveDate).getTime() - Date.now()) / 86400000); return d > 0 ? `${d}d` : 'Expired'; })() : '—'}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Clock className="size-3 text-muted-foreground shrink-0" />
              <span className="text-[10px] text-muted-foreground">Last updated</span>
              <span className="text-[10px] font-medium text-foreground">
                {bundle.updatedAt ? (() => { const s = Math.floor((Date.now() - new Date(bundle.updatedAt).getTime()) / 1000); if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s/60)}m ago`; if (s < 86400) return `${Math.floor(s/3600)}h ago`; return `${Math.floor(s/86400)}d ago`; })() : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Main split layout ──────────────────────────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* Nav sidebar — mirrors the quote detail page left nav */}
        <div className="shrink-0 w-[220px] border-r border-border/40 flex flex-col gap-2 overflow-y-auto scrollbar-none px-3 py-4">
          {(() => {
            // Use same shared status hooks as quote detail page
            const qsState = qsStateForSidebar;
            const censusState = censusStateForSidebar;

            // Census status: first check module-level registry, then fallback to bundle data
            const censusStatus: 'ok' | 'warn' | undefined = (() => {
              const fromRegistry = computeCensusStatus(censusState);
              if (fromRegistry) return fromRegistry;
              const hasMembers = (bundle.members?.length ?? 0) > 0;
              const hasLives = (bundle.censusSummary?.totalLives ?? 0) > 0;
              const hasHeadcount = (bundle.headcountData?.totalLives ?? 0) > 0;
              if (!hasMembers && !hasLives && !hasHeadcount) return undefined;
              if (hasMembers && bundle.censusSummary?.quality?.trafficLight === CensusQuality.G) return 'ok';
              return 'warn';
            })();

            const tabStatus: Record<string, 'ok' | 'warn' | undefined> = {
              'quote-setup':  quoteSetupStatus(qsState),
              'census':       censusStatus,
              'versions':     quoteVersions.some(v => v.status !== VersionStatus.DRAFT) ? 'ok' : 'warn',
              'negotiation':  undefined,
              'documents':    (bundle.documents?.length ?? 0) > 0 ? 'ok' : undefined,
            };

            const NAV_TABS: Record<string, { label: string; icon: React.FC<{ className?: string }>; description?: string }> = {
              'deal-summary':    { label: 'Overview',       icon: LayoutDashboard                             },
              'quote-setup':     { label: 'Quote Setup',    icon: Settings2,      description: 'Deal configuration'  },
              'census':          { label: 'Census',         icon: FileSpreadsheet,description: 'Member data'         },
              'versions':        { label: 'Versions',       icon: GitPullRequest, description: 'Rates & revisions'   },
              'negotiation':     { label: 'Negotiation',    icon: ArrowLeftRight, description: 'Broker counters'     },
              'documents':       { label: 'Documents',      icon: Clipboard,      description: 'Supporting docs'     },
              'history':         { label: 'History',        icon: History                                            },
              'notes':           { label: 'Notes',          icon: NotebookPen                                        },
              'frozen-versions': { label: 'Quote Package',icon: Lock                                               },
            };

            return ([
              { label: 'Dashboard', keys: ['deal-summary', 'documents'],                               isWorkflow: false },
              { label: 'Workflow',   keys: ['quote-setup', 'census', 'versions', 'negotiation'],        isWorkflow: true  },
              { label: 'Proposal',   keys: ['frozen-versions'],                                         isWorkflow: false },
              { label: 'Others',     keys: ['history', 'notes'],                                        isWorkflow: false },
            ] as { label: string; keys: string[]; isWorkflow: boolean }[]).map(({ label: groupLabel, keys, isWorkflow }) => (
              <div key={groupLabel} className="flex flex-col mb-1">
                <p className="px-3 pt-0 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 select-none">
                  {groupLabel}
                </p>
                {keys.map((key) => {
                  const tab = NAV_TABS[key];
                  if (!tab) return null;
                  const isActive = key === 'versions';
                  const status = tabStatus[key];
                  const milestone = status === 'ok' ? 'COMPLETED' : status === 'warn' ? 'IN_PROGRESS' : undefined;
                  const iconBadgeCls = isActive
                    ? 'bg-foreground text-background'
                    : milestone === 'COMPLETED' ? 'bg-emerald-100 text-emerald-600'
                    : milestone === 'IN_PROGRESS' ? 'bg-amber-100 text-amber-600'
                    : 'bg-muted/60 text-muted-foreground';
                  return (
                    <button key={key} type="button"
                      onClick={() => router.push(`/policy/quotes/${rfqId}?tab=${key}`)}
                      className={cn(
                        'relative flex items-center gap-2 px-3 py-2 rounded-sm text-xs transition-colors text-left w-full',
                        isActive
                          ? 'text-foreground font-medium bg-border'
                          : 'text-foreground/60 hover:bg-sidebar-accent hover:text-foreground',
                      )}>
                      {isWorkflow && tab.icon ? (
                        <span className={cn('size-6 rounded-full flex items-center justify-center shrink-0 transition-colors', iconBadgeCls)}>
                          <tab.icon className="size-3 shrink-0" aria-hidden />
                        </span>
                      ) : tab.icon ? (
                        <tab.icon className="size-4 shrink-0" aria-hidden />
                      ) : null}
                      {isWorkflow && tab.description ? (
                        <span className="flex-1 min-w-0 flex flex-col gap-0">
                          <span className="truncate leading-tight">{tab.label}</span>
                          <span className="truncate text-[10px] text-muted-foreground leading-tight font-normal">{tab.description}</span>
                        </span>
                      ) : (
                        <span className="flex-1 truncate">{tab.label}</span>
                      )}
                      {isWorkflow && milestone === 'COMPLETED' && <CheckCircle2 className="size-3 shrink-0 text-emerald-500" />}
                      {isWorkflow && milestone === 'IN_PROGRESS' && <Clock className="size-3 shrink-0 text-amber-500" />}
                      {isWorkflow && !milestone && (
                        <svg className="size-3 shrink-0 text-muted-foreground/30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round">
                          <circle cx="12" cy="12" r="9" />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
            ));
          })()}
        </div>

        {/* Right: version detail */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">

      {/* ── Version tabs ───────────────────────────────────────────── */}
      <div className="shrink-0 border-b border-border/40 px-4 py-2 bg-background flex items-center justify-between">
        <div className="flex items-center bg-muted rounded-xl p-1 w-fit">
          {sortedVersions.map((v) => {
            const isActive = v.id === versionId;
            return (
              <button
                key={v.id}
                onClick={() => router.push(`/policy/quotes/${rfqId}/${v.id}`)}
                className={cn(
                  'flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-sm font-medium transition-all whitespace-nowrap',
                  isActive ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Version {v.versionNo}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="gap-1.5"
            disabled={sortedVersions.length < 2}
            title={sortedVersions.length < 2 ? 'Need at least 2 versions to compare' : undefined}
            onClick={() => router.push(`/policy/quotes/${rfqId}?tab=versions&compare=1`)}>
            <SquareSplitHorizontal className="size-3.5" /> Compare
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5"
            onClick={async () => {
              setCreatingVersion(true);
              const newVersion = await createQuoteVersion(rfqId);
              updateBundle({ quoteVersions: [...quoteVersions, newVersion] });
              setCreatingVersion(false);
              router.push(`/policy/quotes/${rfqId}/${newVersion.id}`);
            }}>
            <Plus className="size-3.5" /> New version
          </Button>
        </div>
      </div>

      {/* ── Version header ─────────────────────────────────────────── */}
      <div className="shrink-0 border-b border-border/40 px-4 py-3 bg-background">
        {activeVersion ? (() => {
          const pricedEntries = profitability.pricedVersions;
          const priceRunH = pricedEntries.find((e) => e.versionId === versionId) ?? null;
          const minP = pricedEntries.length >= 2 ? Math.min(...pricedEntries.map((e) => e.finalPremiumInclGst)) : null;
          const maxP = pricedEntries.length >= 2 ? Math.max(...pricedEntries.map((e) => e.finalPremiumInclGst)) : null;
          const isLowestPremium  = minP !== null && priceRunH !== null && priceRunH.finalPremiumInclGst === minP;
          const isHighestPremium = maxP !== null && priceRunH !== null && priceRunH.finalPremiumInclGst === maxP && minP !== maxP;
          const isEditing = editName !== null || editNote !== null;
          const doSave = () => {
            saveVersionMeta(editName ?? activeVersion.name, editNote ?? activeVersion.note ?? '');
            setEditName(null); setEditNote(null);
          };
          const doCancel = () => { setEditName(null); setEditNote(null); };
          return (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {editName !== null ? (
                    <input autoFocus value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={() => { saveVersionMeta(editName, editNote ?? activeVersion.note ?? ''); setEditName(null); }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { saveVersionMeta(editName, editNote ?? activeVersion.note ?? ''); setEditName(null); }
                        if (e.key === 'Escape') doCancel();
                      }}
                      className="text-lg font-bold text-foreground bg-background border border-border rounded-md outline-none leading-snug w-full px-2 py-0.5 focus:border-border/80" />
                  ) : (
                    <h2 className="text-lg font-bold text-foreground leading-snug cursor-text hover:text-primary transition-colors"
                      onClick={() => setEditName(activeVersion.name)} title="Click to edit">
                      {activeVersion.name}
                    </h2>
                  )}
                  {!isEditing && isLowestPremium  && <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 uppercase tracking-wide"><ArrowDown className="size-2.5" />Lowest Premium</span>}
                  {!isEditing && isHighestPremium && <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-600 uppercase tracking-wide"><ArrowUp className="size-2.5" />Highest Premium</span>}
                  {!isEditing && activeVersion.status && (
                    <span className={cn('inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold',
                      verStatusCls[activeVersion.status] ?? 'bg-muted text-muted-foreground')}>
                      {verStatusLabel[activeVersion.status] ?? activeVersion.status}
                    </span>
                  )}
                </div>
                {editNote !== null ? (
                  <textarea autoFocus value={editNote} rows={1}
                    onChange={(e) => setEditNote(e.target.value)}
                    onInput={(e) => { const el = e.currentTarget; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }}
                    onBlur={() => { saveVersionMeta(editName ?? activeVersion.name, editNote); setEditNote(null); }}
                    onKeyDown={(e) => { if (e.key === 'Escape') doCancel(); }}
                    className="text-sm text-muted-foreground bg-background border border-border rounded-md outline-none w-full resize-none overflow-hidden mt-0.5 leading-snug px-2 py-1 focus:border-border/80"
                    placeholder="Add a note…" />
                ) : (
                  <p className="text-sm mt-0.5 leading-snug cursor-text hover:text-foreground transition-colors"
                    style={{ color: 'var(--muted-foreground)', opacity: activeVersion.note ? 1 : 0.4 }}
                    onClick={() => setEditNote(activeVersion.note ?? '')} title="Click to edit note">
                    {activeVersion.note || 'Add a note…'}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {isEditing ? (
                  <>
                    <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={doCancel}>Cancel</Button>
                    <Button size="sm" className="h-8 text-xs gap-1" onClick={doSave}><Check className="size-3.5" />Save changes</Button>
                  </>
                ) : (
                  <>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {activeVersion.createdAt ? (() => { const s = Math.floor((Date.now() - new Date(activeVersion.createdAt).getTime()) / 1000); if (s < 60) return 'Updated just now'; if (s < 3600) return `Updated ${Math.floor(s/60)}m ago`; if (s < 86400) return `Updated ${Math.floor(s/3600)}h ago`; return `Updated ${Math.floor(s/86400)}d ago`; })() : ''}
                    </span>
                    <div className="flex items-center bg-muted rounded-xl p-1 w-fit">
                      {(['Flat', 'Grade', 'Age', 'Custom'] as const).map((tab) => {
                        const tabKey = tab === 'Flat' ? 'flat' : tab === 'Age' ? 'age' : tab === 'Grade' ? 'grade' : 'custom';
                        const isActive = groupingMode === tabKey;
                        return (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => {
                              if (tabKey === 'flat') selectGrouping('flat', gradeSourceColumn);
                              else if (tabKey === 'age') selectGrouping('age', 'dateOfBirth');
                              else if (tabKey === 'grade') selectGrouping('grade', 'grade');
                              else selectGrouping('custom', customColumn);
                            }}
                            className={cn(
                              'px-2.5 py-1 rounded-[10px] text-[11px] font-medium transition-all whitespace-nowrap',
                              isActive ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            {tab}
                          </button>
                        );
                      })}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="sm" className="h-8 w-8 p-0">
                          <EllipsisVertical className="size-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Version actions</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="gap-2 text-sm"
                          onClick={() => {
                            const copy = duplicateVersion(bundle, updateBundle, activeVersion);
                            router.push(`/policy/quotes/${rfqId}/${copy.id}`);
                          }}>
                          <Copy className="size-3.5" /> Duplicate version
                        </DropdownMenuItem>
                        <DropdownMenuItem className="gap-2 text-sm text-destructive focus:text-destructive"
                          onClick={() => {
                            deleteVersion(bundle, updateBundle, versionId);
                            router.push(`/policy/quotes/${rfqId}?tab=versions`);
                          }}>
                          <Trash2 className="size-3.5" /> Delete version
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </>
                )}
              </div>
            </div>
          );
        })() : null}
      </div>

      {/* ── Body ───────────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        {activeVersion ? (() => {
          const vPlans = plans.filter((p) => p.quoteVersionId === versionId);
          const prRun  = bundle.actuaryPricing?.byVersion?.[versionId] ?? null;
          const versionGradeAlloc: Record<string, string> = bundle.gradeAllocations?.[versionId] ?? {};
          const rCards = bundle.actuaryPricing?.rateCards?.[versionId] ?? {};

          const hasCensus = !!bundle.censusSummary;
          const source = hasCensus ? 'from census' : bundle.headcountData ? 'from headcount' : 'from manual';

          // Use localGroups state (supports Add group)
          // Only show plans explicitly allocated via gradeAllocations
          const groups = localGroups.map(g => ({
            ...g,
            plan: (() => {
              const planId = versionGradeAlloc[g.key];
              return planId ? (vPlans.find((p) => p.planId === planId) ?? null) : null;
            })(),
          }));

          const groupsWithPlan = groups.filter((g) => g.plan !== null).length;

          // Premium = (Avg SI × Lives × blended rate ‰) / 1000, per group, summed for the
          // version. Priced live off the group rows so editing lives or Avg SI moves the
          // figures immediately instead of waiting on an actuary run.
          const pricing = priceVersion(groups, rCards);
          const premiumByGroup = new Map(pricing.rows.map((r) => [r.groupKey!, r]));

          const hCls: Partial<Record<PlanHandoffStatus, string>> = {
            [PlanHandoffStatus.DRAFT]:             'bg-muted text-muted-foreground border-border',
            [PlanHandoffStatus.PRICING_REQUESTED]: 'bg-amber-50 text-amber-700 border-amber-200',
            [PlanHandoffStatus.UW_REFERRED]:       'bg-orange-50 text-orange-700 border-orange-200',
            [PlanHandoffStatus.PRICED]:            'bg-emerald-50 text-emerald-700 border-emerald-200',
            [PlanHandoffStatus.RETURNED]:          'bg-red-50 text-red-700 border-red-200',
          };
          const hLabel: Partial<Record<PlanHandoffStatus, string>> = {
            [PlanHandoffStatus.DRAFT]:             'Draft',
            [PlanHandoffStatus.PRICING_REQUESTED]: 'Pricing Req.',
            [PlanHandoffStatus.UW_REFERRED]:       'UW Referred',
            [PlanHandoffStatus.PRICED]:            'Priced',
            [PlanHandoffStatus.RETURNED]:          'Returned',
          };

          function fmtSA(lives: number, avgSA: number) {
            const t = lives * avgSA;
            if (t <= 0) return '—';
            if (t >= 10_000_000) return `₹${(t / 10_000_000).toFixed(1)} Cr`;
            if (t >= 100_000) return `₹${(t / 100_000).toFixed(1)} L`;
            return `₹${t.toLocaleString('en-IN')}`;
          }
          function fmtPrem(n?: number) {
            if (n == null) return '—';
            if (n >= 100_000) return `₹${(n / 100_000).toFixed(2)} L`;
            return `₹${n.toLocaleString('en-IN')}`;
          }

          return (
            <div className="flex flex-col gap-4">

              {/* ── Group Definition Card (hidden for now) ── */}
              <div className="rounded-xl border border-border bg-card overflow-hidden hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/40">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Group Definition</p>
                  {groupingMode && (
                    <Button variant="ghost" size="xs" className="h-6 text-[10px] text-muted-foreground" onClick={() => { setGroupingMode(null); applyGrouping(null); }}>
                      <RotateCcw className="size-2.5 mr-1" /> Reset
                    </Button>
                  )}
                </div>
                <div className="p-4 space-y-3">
                  {/* Mode selector */}
                  <div className="flex items-center gap-3">
                    <p className="text-[11px] font-medium text-muted-foreground shrink-0">Group by</p>
                    <Tabs value={groupingMode ?? ''} onValueChange={(v) => { const mode = v as GroupingMode; setGroupingMode(mode); if (mode === 'age') applyGrouping('age'); }}>
                      <TabsList className="h-8">
                        <TabsTrigger value="age" className="text-[11px] px-3">Age Band</TabsTrigger>
                        <TabsTrigger value="grade" className="text-[11px] px-3">Grade / Designation</TabsTrigger>
                        <TabsTrigger value="custom" className="text-[11px] px-3">Custom Columns</TabsTrigger>
                      </TabsList>
                    </Tabs>
                  </div>

                  {/* ── Age Mode Config ── */}
                  {groupingMode === 'age' && (
                    <div className="rounded-lg border border-border/60 p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground">Age Bands</p>
                        <span className="text-[10px] text-muted-foreground">{ageBands.length} bands</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {ageBands.map((band) => (
                          <span key={band} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-muted/30 text-[11px] font-medium text-foreground">
                            {band}
                            <button
                              type="button"
                              onClick={() => {
                                const next = ageBands.filter(b => b !== band);
                                setAgeBands(next);
                                setTimeout(() => applyGrouping('age'), 0);
                              }}
                              className="size-3.5 rounded-sm flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer ml-0.5"
                            >
                              <X className="size-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="e.g. 66-75 or 75+"
                          className="h-7 w-32 text-[11px] rounded border border-border bg-background px-2 focus:outline-none focus:ring-1 focus:ring-ring"
                          value={newAgeBand}
                          onChange={(e) => setNewAgeBand(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && newAgeBand.trim()) {
                              setAgeBands(prev => [...prev, newAgeBand.trim()]);
                              setNewAgeBand('');
                              setTimeout(() => applyGrouping('age'), 0);
                            }
                          }}
                        />
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={!newAgeBand.trim()}
                          onClick={() => {
                            if (newAgeBand.trim()) {
                              setAgeBands(prev => [...prev, newAgeBand.trim()]);
                              setNewAgeBand('');
                              setTimeout(() => applyGrouping('age'), 0);
                            }
                          }}
                        >
                          <Plus className="size-2.5 mr-0.5" /> Add
                        </Button>
                        <Button variant="ghost" size="xs" className="text-muted-foreground" onClick={() => { setAgeBands(DEFAULT_AGE_BANDS); setTimeout(() => applyGrouping('age'), 0); }}>
                          Reset to default
                        </Button>
                      </div>
                      {/* Preview */}
                      {(bundle.members ?? []).length > 0 && (
                        <div className="rounded-md border border-border/40 bg-muted/20 overflow-hidden">
                          <div className="grid px-3 py-1.5 border-b border-border/30 bg-muted/30" style={{ gridTemplateColumns: '1fr 0.5fr 0.5fr' }}>
                            <span className="text-[9px] uppercase font-semibold tracking-widest text-muted-foreground/60">Band</span>
                            <span className="text-[9px] uppercase font-semibold tracking-widest text-muted-foreground/60 text-right">Lives</span>
                            <span className="text-[9px] uppercase font-semibold tracking-widest text-muted-foreground/60 text-right">Avg SA</span>
                          </div>
                          {localGroups.map(g => (
                            <div key={g.key} className="grid px-3 py-1.5 border-b border-border/20 last:border-0" style={{ gridTemplateColumns: '1fr 0.5fr 0.5fr' }}>
                              <span className="text-[11px] font-medium text-foreground">{g.name}</span>
                              <span className="text-[11px] tabular-nums text-foreground text-right">{g.lives.toLocaleString('en-IN')}</span>
                              <span className="text-[11px] tabular-nums text-muted-foreground text-right">{g.avgSA > 0 ? `₹${(g.avgSA / 100_000).toFixed(1)}L` : '—'}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── Grade Mode Config ── */}
                  {groupingMode === 'grade' && (
                    <div className="rounded-lg border border-border/60 p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground">Grades / Designations</p>
                        {censusGrades.length > 0 && (
                          <span className="text-[10px] text-muted-foreground">{censusGrades.length} found in census</span>
                        )}
                      </div>
                      {/* Source selector */}
                      <div className="flex items-center gap-2">
                        <p className="text-[10px] text-muted-foreground shrink-0">Source column:</p>
                        <Select value={gradeSourceColumn} onValueChange={(v) => { setGradeSourceColumn(v); setSelectedGrades([]); }}>
                          <SelectTrigger className="h-7 w-48 text-[11px] [&>svg]:size-3">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CENSUS_GROUPABLE_COLUMNS.map(col => (
                              <SelectItem key={col.key} value={col.key} className="text-[11px]">{col.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {/* Grade chips */}
                      <div className="flex flex-wrap gap-1.5">
                        {(gradeSourceColumn === 'grade' && censusGrades.length > 0 ? censusGrades : selectedGrades).map((grade) => (
                          <span key={grade} className={cn(
                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium',
                            selectedGrades.includes(grade) ? 'border-primary/40 bg-primary/5 text-primary' : 'border-border bg-muted/30 text-foreground',
                          )}>
                            <button
                              type="button"
                              onClick={() => setSelectedGrades(prev => prev.includes(grade) ? prev.filter(g => g !== grade) : [...prev, grade])}
                              className={cn('size-3.5 rounded-sm flex items-center justify-center transition-colors cursor-pointer',
                                selectedGrades.includes(grade) ? 'text-primary' : 'text-muted-foreground/40',
                              )}
                            >
                              {selectedGrades.includes(grade) ? <Check className="size-2.5" /> : <Plus className="size-2.5" />}
                            </button>
                            {grade}
                            {gradeSourceColumn === 'custom' && (
                              <button
                                type="button"
                                onClick={() => { setSelectedGrades(prev => prev.filter(g => g !== grade)); }}
                                className="size-3.5 rounded-sm flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer ml-0.5"
                              >
                                <X className="size-2.5" />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                      {/* Manual add */}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Add grade name..."
                          className="h-7 w-40 text-[11px] rounded border border-border bg-background px-2 focus:outline-none focus:ring-1 focus:ring-ring"
                          value={newGrade}
                          onChange={(e) => setNewGrade(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && newGrade.trim()) {
                              setSelectedGrades(prev => prev.includes(newGrade.trim()) ? prev : [...prev, newGrade.trim()]);
                              setNewGrade('');
                            }
                          }}
                        />
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={!newGrade.trim()}
                          onClick={() => {
                            if (newGrade.trim()) {
                              setSelectedGrades(prev => prev.includes(newGrade.trim()) ? prev : [...prev, newGrade.trim()]);
                              setNewGrade('');
                            }
                          }}
                        >
                          <Plus className="size-2.5 mr-0.5" /> Add
                        </Button>
                      </div>
                      {/* Apply */}
                      <div className="flex items-center gap-2 pt-1">
                        <Button size="xs" onClick={() => applyGrouping('grade')}>
                          Apply grade grouping
                        </Button>
                        {selectedGrades.length > 0 && (
                          <span className="text-[10px] text-muted-foreground">{selectedGrades.length} grade{selectedGrades.length !== 1 ? 's' : ''} selected</span>
                        )}
                      </div>
                      {/* Preview */}
                      {localGroups.length > 0 && groupingMode === 'grade' && (
                        <div className="rounded-md border border-border/40 bg-muted/20 overflow-hidden mt-1">
                          <div className="grid px-3 py-1.5 border-b border-border/30 bg-muted/30" style={{ gridTemplateColumns: '1fr 0.5fr 0.5fr' }}>
                            <span className="text-[9px] uppercase font-semibold tracking-widest text-muted-foreground/60">{CENSUS_GROUPABLE_COLUMNS.find(c => c.key === gradeSourceColumn)?.label ?? 'Group'}</span>
                            <span className="text-[9px] uppercase font-semibold tracking-widest text-muted-foreground/60 text-right">Lives</span>
                            <span className="text-[9px] uppercase font-semibold tracking-widest text-muted-foreground/60 text-right">Avg SA</span>
                          </div>
                          {localGroups.map(g => (
                            <div key={g.key} className="grid px-3 py-1.5 border-b border-border/20 last:border-0" style={{ gridTemplateColumns: '1fr 0.5fr 0.5fr' }}>
                              <span className="text-[11px] font-medium text-foreground">{g.name}</span>
                              <span className="text-[11px] tabular-nums text-foreground text-right">{g.lives.toLocaleString('en-IN')}</span>
                              <span className="text-[11px] tabular-nums text-muted-foreground text-right">{g.avgSA > 0 ? `₹${(g.avgSA / 100_000).toFixed(1)}L` : '—'}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── Custom Mode Config ── */}
                  {groupingMode === 'custom' && (
                    <div className="rounded-lg border border-border/60 p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground">Select Census Columns</p>
                        <span className="text-[10px] text-muted-foreground">{selectedColumns.length} column{selectedColumns.length !== 1 ? 's' : ''} selected</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        Pick one or more columns to create groups. Single column = simple grouping (e.g. by location). Multiple = cross-product groups (e.g. location × age × grade).
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {CENSUS_COLUMNS.map((col) => {
                          const isSelected = selectedColumns.includes(col);
                          return (
                            <button
                              key={col}
                              type="button"
                              onClick={() => setSelectedColumns(prev => isSelected ? prev.filter(c => c !== col) : [...prev, col])}
                              className={cn(
                                'inline-flex items-center gap-1.5 h-7 px-3 rounded-md border text-[11px] font-medium transition-colors cursor-pointer',
                                isSelected
                                  ? 'border-primary/40 bg-primary/10 text-primary'
                                  : 'border-border bg-background text-muted-foreground hover:bg-muted/50',
                              )}
                            >
                              {isSelected ? <Check className="size-2.5" /> : <Plus className="size-2.5" />}
                              {CENSUS_COLUMN_LABELS[col] ?? col}
                            </button>
                          );
                        })}
                      </div>
                      {/* Apply */}
                      <div className="flex items-center gap-2 pt-1">
                        <Button size="xs" disabled={selectedColumns.length === 0} onClick={() => applyGrouping('custom')}>
                          Apply custom grouping
                        </Button>
                      </div>
                      {/* Preview */}
                      {localGroups.length > 0 && localGroups[0]?.key !== 'all' && (
                        <div className="rounded-md border border-border/40 bg-muted/20 overflow-hidden mt-1 max-h-[200px] overflow-y-auto">
                          <div className="grid px-3 py-1.5 border-b border-border/30 bg-muted/30 sticky top-0" style={{ gridTemplateColumns: '1.5fr 0.5fr 0.5fr' }}>
                            <span className="text-[9px] uppercase font-semibold tracking-widest text-muted-foreground/60">Group</span>
                            <span className="text-[9px] uppercase font-semibold tracking-widest text-muted-foreground/60 text-right">Lives</span>
                            <span className="text-[9px] uppercase font-semibold tracking-widest text-muted-foreground/60 text-right">Avg SA</span>
                          </div>
                          {localGroups.map(g => (
                            <div key={g.key} className="grid px-3 py-1.5 border-b border-border/20 last:border-0" style={{ gridTemplateColumns: '1.5fr 0.5fr 0.5fr' }}>
                              <span className="text-[11px] font-medium text-foreground truncate">{g.name}</span>
                              <span className="text-[11px] tabular-nums text-foreground text-right">{g.lives.toLocaleString('en-IN')}</span>
                              <span className="text-[11px] tabular-nums text-muted-foreground text-right">{g.avgSA > 0 ? `₹${(g.avgSA / 100_000).toFixed(1)}L` : '—'}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {(bundle.members ?? []).length === 0 && (
                        <div className="rounded-md border border-amber-200 bg-amber-50/50 px-3 py-2">
                          <p className="text-[11px] text-amber-700">No census data available. Upload census first to use custom column grouping.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* No mode selected hint */}
                  {!groupingMode && (
                    <p className="text-[11px] text-muted-foreground/60">Select a grouping method above to define employee groups for this version.</p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="size-3.5 text-muted-foreground shrink-0" />
                  <h3 className="text-sm font-semibold text-foreground">Member Groups</h3>
                </div>
                {(() => {
                  const hasCensusData = censusMembers.length > 0;
                  const hasAnyCensusSource = hasCensusData || headcountOnly;
                  if (groupingMode === 'custom' && !hasAnyCensusSource) {
                    return (
                      <input
                        type="text"
                        placeholder="Type group column (e.g. Location, Department)"
                        className="w-40 h-10 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                        value={gradeSourceColumn}
                        onChange={(e) => { setGradeSourceColumn(e.target.value); setCustomColumn(e.target.value); }}
                      />
                    );
                  }
                  if (groupingMode === 'custom') {
                    const customCols = CENSUS_GROUPABLE_COLUMNS.filter(c => c.key !== 'custom' && c.key !== 'name');
                    const atCap = selectedColumns.length >= 3;
                    return (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" className="w-56 h-10 justify-between font-normal text-sm px-3">
                            <span className="truncate">
                              {selectedColumns.length === 0
                                ? 'Select column'
                                : selectedColumns.map(c => CENSUS_COLUMN_LABELS[c] ?? c).join(', ')}
                            </span>
                            <ChevronDown className="size-3.5 opacity-50 shrink-0" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuLabel className="text-[10px] font-normal text-muted-foreground">Up to 3 columns</DropdownMenuLabel>
                          {customCols.map(col => (
                            <DropdownMenuCheckboxItem
                              key={col.key}
                              checked={selectedColumns.includes(col.key)}
                              disabled={!selectedColumns.includes(col.key) && atCap}
                              onCheckedChange={(checked) => toggleCustomColumn(col.key, checked)}
                            >
                              {col.label}
                            </DropdownMenuCheckboxItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    );
                  }
                  return (
                <Select
                  value={groupingMode === 'flat' ? 'flat' : groupingMode === 'age' ? 'age' : 'grade'}
                  onValueChange={(v) => { if (v === 'flat') selectGrouping('flat', gradeSourceColumn); else selectGrouping('custom', v); }}
                  disabled={groupingMode === 'flat' || groupingMode === 'age' || groupingMode === 'grade'}
                >
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Select column" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="flat">Flat</SelectItem>
                    <SelectItem value="grade">Grade</SelectItem>
                    <SelectItem value="age">Age</SelectItem>
                  </SelectContent>
                </Select>
                  );
                })()}
              </div>

              {/* ── Lives allocation — how the declared headcount is split across groups ── */}
              {(() => {
                const splitTotal = localGroups.reduce((s, g) => s + g.lives, 0);
                const declaredLives = bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;
                if (declaredLives === 0 && splitTotal === 0) return null;

                const sourceLabel = bundle.headcountData?.totalLives != null
                  ? 'Headcount declaration'
                  : bundle.censusSummary?.totalLives != null ? 'Census file' : 'Declared';
                const remaining = declaredLives - splitTotal;
                const isOver = remaining < 0;
                const isExact = remaining === 0 && declaredLives > 0;
                // Scale to the larger figure so an over-allocation still renders inside the track.
                const scale = Math.max(declaredLives, splitTotal) || 1;
                const SEGMENT_COLORS = [
                  'bg-sky-500', 'bg-indigo-500', 'bg-violet-500', 'bg-emerald-500',
                  'bg-amber-500', 'bg-rose-500', 'bg-teal-500', 'bg-fuchsia-500',
                ];
                const filled = localGroups.filter((g) => g.lives > 0);

                return (
                  <div className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-foreground">Lives allocation</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {sourceLabel}: <strong className="text-foreground/80">{declaredLives.toLocaleString('en-IN')}</strong> lives
                          {' · '}allocated across {filled.length} {filled.length === 1 ? 'group' : 'groups'}
                        </p>
                      </div>
                      <span className={cn(
                        'shrink-0 text-[11px] font-medium px-2.5 py-1 rounded-full border whitespace-nowrap',
                        isExact ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : isOver ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200',
                      )}>
                        {isExact ? 'Fully allocated'
                          : isOver ? `${Math.abs(remaining).toLocaleString('en-IN')} over`
                          : `${remaining.toLocaleString('en-IN')} unallocated`}
                      </span>
                    </div>

                    {/* Split bar — one segment per group, remainder left as empty track */}
                    <div className="h-2.5 rounded-full bg-muted overflow-hidden flex">
                      {filled.map((g, i) => (
                        <div
                          key={g.key}
                          className={cn('h-full transition-all', SEGMENT_COLORS[i % SEGMENT_COLORS.length])}
                          style={{ width: `${(g.lives / scale) * 100}%` }}
                          title={`${g.name || `Group ${i + 1}`} — ${g.lives} lives`}
                        />
                      ))}
                    </div>

                    {/* Legend */}
                    {filled.length > 0 ? (
                      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                        {filled.map((g, i) => (
                          <span key={g.key} className="inline-flex items-center gap-1.5 text-[11px]">
                            <span className={cn('size-2 rounded-full shrink-0', SEGMENT_COLORS[i % SEGMENT_COLORS.length])} />
                            <span className="font-medium text-foreground">{g.name || `Group ${i + 1}`}</span>
                            <span className="text-muted-foreground tabular-nums">
                              {g.lives.toLocaleString('en-IN')}
                              {declaredLives > 0 && ` · ${Math.round((g.lives / declaredLives) * 100)}%`}
                            </span>
                          </span>
                        ))}
                        {remaining > 0 && (
                          <span className="inline-flex items-center gap-1.5 text-[11px]">
                            <span className="size-2 rounded-full shrink-0 bg-muted border border-border" />
                            <span className="font-medium text-muted-foreground">Unallocated</span>
                            <span className="text-muted-foreground tabular-nums">{remaining.toLocaleString('en-IN')}</span>
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        No lives assigned yet — enter lives against a group below to split the declared headcount.
                      </p>
                    )}
                  </div>
                );
              })()}

              {(() => {
              const isMultiCustom = groupingMode === 'custom' && selectedColumns.length > 1;
              return (
              <div className="rounded-xl border border-border overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-border/40 bg-muted/10">
                      {[
                        { label: 'Group',     cls: isMultiCustom ? 'w-[14%]' : 'w-[20%]' },
                        ...(isMultiCustom ? selectedColumns.map(col => ({ label: CENSUS_COLUMN_LABELS[col] ?? col, cls: 'w-[11%]' })) : []),
                        { label: 'Plan',      cls: 'w-[16%]' },
                        { label: 'Lives',     cls: 'w-[7%] text-right' },
                        { label: 'Avg SI',    cls: 'w-[10%] text-right' },
                        { label: 'Status',    cls: 'w-[12%]' },
                        { label: 'Premium',   cls: 'w-[9%] text-right' },
                        { label: 'Action',    cls: '' },
                      ].map(({ label, cls }) => (
                        <th key={label} className={cn('px-3 py-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70 whitespace-nowrap', cls)}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                  {groups.map((g) => {
                    const plan = g.plan;
                    const priced = premiumByGroup.get(g.key) ?? null;
                    const ratedAvgSI = resolveAvgSI(plan, g);
                    const rCard = plan ? (rCards?.[plan.planId] ?? null) : null;
                    const statusLabel = plan ? (hLabel[plan.handoffStatus] ?? 'Draft') : null;
                    const statusCls   = plan ? (hCls[plan.handoffStatus] ?? 'bg-muted text-muted-foreground border-border') : '';
                    return (
                      <tr key={g.key} className="hover:bg-muted/5 transition-colors">
                        <td className="px-3 py-2.5">
                          {censusMembers.length > 0 && groupingMode && groupingMode !== 'age' && !(groupingMode === 'custom' && gradeSourceColumn === 'salary') && !isMultiCustom ? (
                            <span className="inline-block h-7 px-1.5 text-[12px] font-semibold text-foreground leading-7">{g.name}</span>
                          ) : (
                            <input
                              key={`name-${g.key}-${versionId}`}
                              defaultValue={g.name}
                              onBlur={(e) => {
                                const val = e.target.value.trim() || g.name;
                                setLocalGroups(prev => prev.map(r => r.key === g.key ? { ...r, name: val } : r));
                              }}
                              className="w-full h-7 rounded-md border border-input bg-background px-1.5 text-[12px] font-semibold text-foreground outline-none focus:border-ring focus:ring-[2px] focus:ring-ring/30 transition-colors"
                              placeholder="Group name" />
                          )}
                        </td>
                        {isMultiCustom && selectedColumns.map(col => {
                          const options = distinctValuesFor(col);
                          const alwaysInline = col === 'salary' || col === 'dateOfBirth';
                          return (
                            <td key={col} className="px-3 py-2.5">
                              {!alwaysInline && censusMembers.length > 0 ? (
                                <Select
                                  value={g.customValues?.[col] ?? ''}
                                  onValueChange={(v) => setLocalGroups(prev => prev.map(r => r.key === g.key ? { ...r, customValues: { ...r.customValues, [col]: v } } : r))}
                                >
                                  <SelectTrigger className="h-7 text-[12px] px-1.5">
                                    <SelectValue placeholder={CENSUS_COLUMN_LABELS[col] ?? col} />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {options.map(v => (
                                      <SelectItem key={v} value={v} className="text-[12px]">{v}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : (
                                <input
                                  key={`custom-${col}-${g.key}-${versionId}`}
                                  defaultValue={g.customValues?.[col] ?? ''}
                                  onBlur={(e) => {
                                    const val = e.target.value.trim();
                                    setLocalGroups(prev => prev.map(r => r.key === g.key ? { ...r, customValues: { ...r.customValues, [col]: val } } : r));
                                  }}
                                  className="w-full h-7 rounded-md border border-input bg-background px-1.5 text-[12px] text-foreground outline-none focus:border-ring focus:ring-[2px] focus:ring-ring/30 transition-colors"
                                  placeholder={CENSUS_COLUMN_LABELS[col] ?? col} />
                              )}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2.5">
                          {plan ? (
                            <>
                              <p className="text-[12px] font-medium text-foreground truncate leading-tight">{plan.name}</p>
                              <p className="text-[10px] text-muted-foreground/60 truncate">{plan.planId}</p>
                            </>
                          ) : <span className="text-[12px] text-muted-foreground">—</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <input key={`lives-${g.key}-${versionId}`} type="number" min="0" defaultValue={g.lives}
                            onBlur={(e) => {
                              const n = parseInt(e.target.value) || 0;
                              setLocalGroups(prev => prev.map(r => r.key === g.key ? { ...r, lives: n } : r));
                            }}
                            className="w-full h-7 rounded-md border border-input bg-background px-1.5 text-[12px] tabular-nums text-foreground outline-none text-right focus:border-ring focus:ring-[2px] focus:ring-ring/30 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            placeholder="0" />
                        </td>
                        {/* Avg SI — per-member sum insured, and half of the premium formula,
                            so it always shows a concrete rupee figure. Where the plan pins it
                            (flat SI) or derives it from pay (salary multiple) the field is
                            read-only with the basis named; otherwise it is editable. */}
                        <td className="px-3 py-2.5 text-right">
                          {plan && avgSIIsDerived(plan) ? (
                            <div className="flex flex-col items-end leading-tight">
                              <span className="text-[12px] tabular-nums text-foreground">{fmtSA(1, ratedAvgSI)}</span>
                              <span className="text-[9px] text-muted-foreground">{avgSIBasisLabel(plan)}</span>
                            </div>
                          ) : (
                            // Keyed on the value so a re-derivation (switching grouping mode or
                            // census source) remounts this uncontrolled input.
                            <input key={`avgsa-${g.key}-${versionId}-${Math.round(g.avgSA)}`} type="number" min="0" step="10000"
                              defaultValue={g.avgSA ? Math.round(g.avgSA) : ''}
                              onBlur={(e) => {
                                const n = parseInt(e.target.value) || 0;
                                setLocalGroups(prev => prev.map(r => r.key === g.key ? { ...r, avgSA: n } : r));
                              }}
                              className="w-full h-7 rounded-md border border-input bg-background px-1.5 text-[12px] tabular-nums text-foreground outline-none text-right focus:border-ring focus:ring-[2px] focus:ring-ring/30 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              placeholder="0" />
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {plan ? (
                            <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap', statusCls)}>
                              {statusLabel}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border bg-indigo-50 text-indigo-600 border-indigo-200 uppercase tracking-wide whitespace-nowrap">
                              No plan yet
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[12px] tabular-nums text-foreground">
                          {priced && priced.premium > 0 ? (
                            <div className="flex flex-col items-end leading-tight">
                              <span>{fmtPrem(priced.premium)}</span>
                              <span className="text-[9px] text-muted-foreground tabular-nums" title="Blended rate applied">
                                @ {priced.blendedPermille.toFixed(3)}‰{priced.rateFromCard ? '' : ' est.'}
                              </span>
                            </div>
                          ) : '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                          {plan ? (
                            <>
                              <Button variant="outline" size="sm"
                                className="h-7 text-[11px] gap-1 px-2.5 whitespace-nowrap"
                                onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}&planId=${plan.planId}`)}>
                                <Pencil className="size-2.5" /> Edit plan
                              </Button>
                              <Button variant="outline" size="sm" className="h-7 w-7 p-0"
                                title="Pick a different plan template"
                                aria-label="Pick a different plan template"
                                onClick={() => setShowPlanModal(g.key)}>
                                <RotateCcw className="size-3" />
                              </Button>
                            </>
                          ) : (
                            <Button size="sm" className="h-7 text-[11px] gap-1 px-2.5 whitespace-nowrap"
                              onClick={() => setShowPlanModal(g.key)}>
                              <Plus className="size-3" /> Add plan
                            </Button>
                          )}
                          {(
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                              onClick={() => setLocalGroups(prev => prev.filter(r => r.key !== g.key))}>
                              <Trash2 className="size-3" />
                            </Button>
                          )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {/* Version total — Σ of the group premiums above. */}
                  {pricing.base > 0 && (
                    <tr className="border-t-2 border-border bg-muted/20">
                      <td className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                          colSpan={isMultiCustom ? 2 + selectedColumns.length : 2}>
                        Version total
                      </td>
                      <td className="px-3 py-2.5 text-right text-[12px] tabular-nums font-semibold text-foreground">{pricing.lives}</td>
                      <td className="px-3 py-2.5 text-right text-[11px] tabular-nums text-muted-foreground">{fmtSA(1, pricing.totalSI)}</td>
                      <td className="px-3 py-2.5 text-[10px] text-muted-foreground tabular-nums">@ {pricing.blendedPermille.toFixed(3)}‰ blended</td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex flex-col items-end leading-tight">
                          <span className="text-[12px] tabular-nums font-semibold text-foreground">{fmtPrem(pricing.base)}</span>
                          <span className="text-[9px] text-muted-foreground tabular-nums">{fmtPrem(pricing.total)} incl. GST</span>
                        </div>
                      </td>
                      <td />
                    </tr>
                  )}
                  </tbody>
                </table>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/40 bg-muted/5">
                  {(true) ? (
                    <Button size="sm" variant="ghost" className="h-7 text-[11px] gap-1 text-muted-foreground hover:text-foreground px-2"
                      onClick={() => {
                        const newKey = `group-${Date.now()}`;
                        if (isMultiCustom) {
                          const idx = localGroups.length + 1;
                          const values: Record<string, string> = {};
                          selectedColumns.forEach(c => { values[c] = censusMembers.length > 0 ? (distinctValuesFor(c)[0] ?? '') : `${CENSUS_COLUMN_LABELS[c] ?? c} ${idx}`; });
                          setLocalGroups(prev => [...prev, { key: newKey, name: `Group ${idx}`, lives: 0, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary, customValues: values }]);
                          return;
                        }
                        const hasCensusData = censusMembers.length > 0;
                        const prefix = (!hasCensusData && groupingMode === 'custom' && gradeSourceColumn) ? gradeSourceColumn : '';
                        const existingCount = localGroups.filter(g => prefix ? g.name.startsWith(prefix) : true).length;
                        const name = prefix ? `${prefix} ${existingCount + 1}` : '';
                        setLocalGroups(prev => [...prev, { key: newKey, name, lives: 0, avgSA: declaredAvgSI, avgSalary: declaredAvgSalary }]);
                      }}>
                      <Plus className="size-3" /> Add group
                    </Button>
                  ) : <div />}
                  {(() => {
                    const splitTotal = localGroups.reduce((s, g) => s + g.lives, 0);
                    const totalLives = bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;
                    return splitTotal > 0 || totalLives > 0 ? (
                      <span className={cn(
                        'text-[11px] font-medium px-2.5 py-1 rounded-full border',
                        splitTotal === totalLives && totalLives > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200',
                      )}>
                        Split total <strong>{splitTotal.toLocaleString('en-IN')}</strong> / {totalLives.toLocaleString('en-IN')} lives
                      </span>
                    ) : null;
                  })()}
                </div>
              </div>
              );
              })()}

              {/* ── Deviations to Actuary / UW ── */}
              {(() => {
                const versionPlanIds = vPlans.map(p => p.planId);
                const vDeviations = (bundle.deviations ?? []).filter(d => versionPlanIds.includes(d.planId));
                if (vDeviations.length === 0) return null;
                const byPlan = vPlans
                  .map(p => ({ plan: p, devs: vDeviations.filter(d => d.planId === p.planId) }))
                  .filter(g => g.devs.length > 0);
                const severityForKind = (k: string) => {
                  if (k === 'EXCLUSION' || k === 'BENEFIT') return 'HIGH';
                  if (k === 'SI_CAP' || k === 'ELIGIBILITY_OVERRIDE' || k === 'PRICING') return 'MEDIUM';
                  return 'LOW';
                };
                const severityCls = (s: string) =>
                  s === 'HIGH' ? 'bg-rose-500/15 text-rose-700' : s === 'MEDIUM' ? 'bg-amber-500/15 text-amber-800' : 'bg-blue-500/15 text-blue-700';
                const kindLabel = (k: string) => {
                  const map: Record<string, string> = { SI_CAP: 'FCL', EXCLUSION: 'COVERAGE', BENEFIT: 'COVERAGE', ELIGIBILITY_OVERRIDE: 'ELIGIBILITY', PRICING: 'PRICING', WAITING_PERIOD: 'WAITING', OTHER: 'OTHER' };
                  return map[k] ?? k;
                };
                const stageCls = (s: string) =>
                  s === 'APPROVED' ? 'text-emerald-700' : s === 'REJECTED' ? 'text-rose-700' : 'text-muted-foreground';
                const stageLabel = (s: string) =>
                  s === 'PENDING_UW' ? 'PENDING' : s;

                return (
                  <div className="rounded-xl border border-border overflow-hidden mt-4">
                    <div className="px-4 py-3 border-b border-border/40 bg-muted/10 flex items-center gap-2">
                      <AlertTriangle className="size-4 text-amber-600 shrink-0" />
                      <h3 className="text-sm font-semibold text-foreground">Deviations to Actuary / UW</h3>
                      <span className="ml-auto text-[11px] text-muted-foreground">{vDeviations.length} raised across this version</span>
                    </div>
                    <div className="divide-y divide-border/40">
                      {byPlan.map(({ plan, devs }) => (
                        <div key={plan.planId} className="px-4 py-3">
                          <p className="text-[12px] font-semibold mb-2">
                            {plan.name} <span className="text-[11px] text-muted-foreground font-normal">· {devs.length} deviation{devs.length !== 1 ? 's' : ''}</span>
                          </p>
                          <ul className="space-y-1.5">
                            {devs.map(d => {
                              const sev = severityForKind(d.kind);
                              return (
                                <li key={d.id} className="flex items-start gap-2 text-[12px]">
                                  <span className={cn('text-[9.5px] uppercase font-bold px-1.5 py-0.5 rounded shrink-0', severityCls(sev))}>{sev}</span>
                                  <span className="text-[10.5px] uppercase font-bold tracking-wide text-muted-foreground shrink-0 mt-0.5">{kindLabel(d.kind)}</span>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-foreground">{d.itemLabel}</p>
                                    {d.reason && <p className="text-[11px] text-muted-foreground italic mt-0.5">&ldquo;{d.reason}&rdquo;</p>}
                                  </div>
                                  <span className={cn('ml-auto text-[10.5px] shrink-0 font-medium uppercase', stageCls(d.approvalStage))}>{stageLabel(d.approvalStage)}</span>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

            </div>
          );
        })() : (
          <div className="py-8 text-center">
            <p className="text-sm text-muted-foreground">Version not found.</p>
          </div>
        )}
      </div>
        </div>{/* end right panel */}
      </div>{/* end main split layout */}

      {/* ── Plan template modal ──────────────────────────────────────── */}
      {showPlanModal && (() => {
        const PLAN_TEMPLATES = [
          {
            id: 'GTL_FLAT_10L',
            icon: Shield,
            title: 'Flat ₹10 L — Employer Paid',
            sa: '₹10,00,000 flat',
            saBasis: 'Flat',
            lives: 'Member only',
            uw: 'STP',
            benefits: ['Death Benefit', 'Terminal Illness'],
            fcl: '₹50 L (Overall)',
            ages: '18–65 entry, 70 cessation',
            tags: ['Most common', 'Flat cover', 'Employer-paid'],
            category: 'flat',
            variantId: 'VARIANT_2',
            riders: ['ADR'],
            fclInherited: false,
            fclPattern: 'OVERALL',
            evidencePack: 'WITHIN_FCL_MINIMAL',
            flatFcl: 5000000,
          },
          {
            id: 'GTL_3X_SALARY',
            icon: TrendingUp,
            title: '3× Annual Salary',
            sa: '3× CTC',
            saBasis: 'Salary multiple',
            lives: 'Member only',
            uw: 'STP',
            benefits: ['Death Benefit', 'Terminal Illness'],
            fcl: '₹50 L (Overall)',
            ages: '18–65 entry, 70 cessation',
            tags: ['Popular', 'Salary-linked'],
            category: 'salary',
            variantId: 'VARIANT_2',
            riders: ['ADR'],
            fclInherited: false,
            fclPattern: 'OVERALL',
            evidencePack: 'WITHIN_FCL_MINIMAL',
            flatFcl: 5000000,
          },
          {
            id: 'GTL_5X_EXECUTIVE',
            icon: Crown,
            title: '5× Salary — Executive',
            sa: '5× CTC',
            saBasis: 'Salary multiple',
            lives: 'Member only',
            uw: 'NSTP (UW referred)',
            benefits: ['Death Benefit', 'Terminal Illness', 'Waiver of Premium'],
            fcl: '₹1 Cr (By grade)',
            ages: '21–60 entry, 65 cessation',
            tags: ['Executive', 'Salary-linked', 'NSTP'],
            category: 'salary',
            variantId: 'VARIANT_3',
            riders: ['ADR','ADPTD','CI','WP'],
            fclInherited: false,
            fclPattern: 'BY_GRADE',
            evidencePack: 'EOI_STANDARD',
            flatFcl: 10000000,
          },
          {
            id: 'GTL_GRADE_SLAB',
            icon: Layers,
            title: 'Grade Slab — by band',
            sa: 'Per grade: Mgmt ₹25L / Officer ₹15L / Staff ₹10L',
            saBasis: 'Grade slab',
            lives: 'Member only',
            uw: 'STP',
            benefits: ['Death Benefit'],
            fcl: '₹50 L (Overall)',
            ages: '18–65 entry, 70 cessation',
            tags: ['Census-based', 'Grade slab'],
            category: 'grade',
            variantId: 'VARIANT_1',
            riders: [],
            fclInherited: false,
            fclPattern: 'OVERALL',
            evidencePack: 'WITHIN_FCL_MINIMAL',
            flatFcl: 5000000,
          },
          {
            id: 'GTL_FAMILY_5L',
            icon: Users,
            title: 'Family Cover — Flat ₹5 L',
            sa: '₹5,00,000 flat',
            saBasis: 'Flat',
            lives: 'Member + Spouse + Children',
            uw: 'STP',
            benefits: ['Death Benefit'],
            fcl: '₹50 L (Overall)',
            ages: '18–65 entry, 70 cessation',
            tags: ['Family', 'Flat cover'],
            category: 'flat',
            variantId: 'VARIANT_1',
            riders: [],
            fclInherited: false,
            fclPattern: 'OVERALL',
            evidencePack: 'WITHIN_FCL_MINIMAL',
            flatFcl: 5000000,
          },
          {
            id: 'GTL_VOLUNTARY',
            icon: CirclePlus,
            title: 'Voluntary Top-up (Member Paid)',
            sa: '2× CTC (opt-in)',
            saBasis: 'Salary multiple',
            lives: 'Member only',
            uw: 'STP',
            benefits: ['Death Benefit'],
            fcl: 'Inherit from base',
            ages: '18–65 entry, 70 cessation',
            tags: ['Voluntary', 'Member-paid', 'Opt-in'],
            category: 'salary',
            variantId: 'VARIANT_1',
            riders: [],
            fclInherited: true,
            fclPattern: 'OVERALL',
            evidencePack: 'WITHIN_FCL_MINIMAL',
            flatFcl: 5000000,
          },
        ];

        const filtered = PLAN_TEMPLATES.filter(t => {
          if (tplFilter !== 'all' && t.category !== tplFilter) return false;
          if (tplSearch && !t.title.toLowerCase().includes(tplSearch.toLowerCase()) && !t.tags.some(tag => tag.toLowerCase().includes(tplSearch.toLowerCase()))) return false;
          return true;
        });

        return (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setShowPlanModal(false)}>
          <div className="w-full max-w-3xl h-[80vh] flex flex-col bg-background rounded-xl border-2 border-border shadow-xl" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="shrink-0 border-b border-border px-5 py-3 flex items-center justify-between">
              <div>
                <p className="font-semibold text-base leading-tight">Add plan to this version</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{activeVersion?.name ?? ''}</p>
              </div>
              <button type="button" onClick={() => setShowPlanModal(false)} className="p-1.5 rounded hover:bg-muted transition-colors">
                <X className="size-4" />
              </button>
            </div>

            {/* Sticky top area: Build your own + search */}
            <div className="shrink-0 px-5 pt-4 pb-3 flex flex-col gap-3 border-b border-border/40">
              {/* Build your own — first */}
              <button type="button"
                onClick={() => { setShowPlanModal(false); router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}`); }}
                className="w-full text-left rounded-lg border-2 border-dashed border-primary/40 bg-primary/5 p-3.5 hover:border-primary hover:bg-primary/10 transition-colors flex items-center gap-3">
                <div className="h-9 w-9 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Wrench className="size-4" />
                </div>
                <div>
                  <p className="text-[13px] font-semibold text-foreground">Build your own plan</p>
                  <p className="text-[11px] text-muted-foreground">Start with a blank wizard — full control over every field.</p>
                </div>
              </button>

              {/* Search + filters */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search templates..."
                    value={tplSearch}
                    onChange={e => setTplSearch(e.target.value)}
                    className="w-full h-8 rounded-md border border-input bg-transparent pl-8 pr-3 text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {(['all', 'flat', 'salary', 'grade'] as const).map(f => (
                    <button key={f} type="button"
                      onClick={() => setTplFilter(f)}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors',
                        tplFilter === f ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground',
                      )}>
                      {f === 'all' ? 'All' : f === 'flat' ? 'Flat' : f === 'salary' ? 'Salary' : 'Grade'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scrollable templates list */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
              <div className="flex flex-col gap-2">
                {filtered.map((tpl) => (
                  <button key={tpl.id} type="button"
                    onClick={async () => {
                      const groupKey = showPlanModal;
                      setShowPlanModal(false);
                      const payload: Partial<import('@/lib/types').Plan> = {
                        quoteVersionId: versionId,
                        name: tpl.title,
                        productCode: 'GTL-EMP-001',
                        sumAssuredBasis: tpl.saBasis === 'Flat' ? 'FLAT' as any : tpl.saBasis === 'Salary multiple' ? 'SALARY_MULTIPLE' as any : 'GRADE_SLAB' as any,
                        flatSi: tpl.id === 'GTL_FLAT_10L' ? 1000000 : tpl.id === 'GTL_FAMILY_5L' ? 500000 : undefined,
                        salaryMultiple: tpl.id === 'GTL_3X_SALARY' ? 3 : tpl.id === 'GTL_5X_EXECUTIVE' ? 5 : tpl.id === 'GTL_VOLUNTARY' ? 2 : undefined,
                        benefits: tpl.benefits,
                        minEntryAge: tpl.id === 'GTL_5X_EXECUTIVE' ? 21 : 18,
                        maxEntryAge: tpl.id === 'GTL_5X_EXECUTIVE' ? 60 : 65,
                        cessationAge: tpl.id === 'GTL_5X_EXECUTIVE' ? 65 : 70,
                        livesCovered: tpl.lives === 'Member only' ? 'MEMBER_ONLY' as any : 'MEMBER_SPOUSE_CHILDREN' as any,
                        uwMethod: tpl.uw.includes('NSTP') ? 'NSTP' : 'STP',
                        coverPattern: 'LEVEL' as any,
                        // Everything the plan wizard hydrates must be set here, or a
                        // template-created plan opens with blank steps.
                        variantId: tpl.variantId,
                        riders: tpl.riders.map((code) => {
                          const def = riderDef(code);
                          return {
                            code,
                            label: def?.label ?? code,
                            trigger: def?.trigger ?? '',
                            funding: 'EMPLOYER_PAID' as const,
                            saBasis: (tpl.saBasis === 'Flat' ? 'FLAT' : tpl.saBasis === 'Salary multiple' ? 'SALARY_MULTIPLE' : 'GRADE_SLAB') as any,
                          };
                        }),
                        planNumber: `PLN-${String((bundle.plans?.length ?? 0) + 1).padStart(3, '0')}`,
                        effectiveFrom: activeVersion?.effectiveFrom ?? bundle.effectiveDate ?? '',
                        effectiveTo: activeVersion?.effectiveTo ?? '',
                        allowedEmploymentTypes: ['PERMANENT'],
                        fclInherited: tpl.fclInherited,
                        fclPatternOverride: tpl.fclInherited ? undefined : (tpl.fclPattern as any),
                        flatFclAmount: tpl.flatFcl,
                        terminalIllnessBenefit: tpl.benefits.includes('Terminal Illness'),
                        evidencePack: tpl.evidencePack as any,
                        rateCardRef: RATE_CARDS[0]?.ref,
                        excludedClauses: [],
                        handoffStatus: 'DRAFT' as any,
                        completeness: 80,
                      };
                      try {
                        const created = await createPlan(rfqId, payload);
                        // Combine both updates in a single call to avoid stale closure
                        const newPlans = [...(bundle.plans ?? []), created];
                        const newAlloc = groupKey && typeof groupKey === 'string'
                          ? { ...(bundle.gradeAllocations ?? {}), [versionId]: { ...(bundle.gradeAllocations?.[versionId] ?? {}), [groupKey]: created.planId } }
                          : bundle.gradeAllocations;
                        updateBundle({ plans: newPlans, gradeAllocations: newAlloc });
                      } catch { /* silently fail for demo */ }
                    }}
                    className="w-full text-left rounded-lg border border-border p-4 hover:border-primary hover:bg-primary/5 transition-colors flex gap-4">
                    <div className="h-9 w-9 rounded-md bg-muted text-primary flex items-center justify-center shrink-0 mt-0.5">
                      <tpl.icon className="size-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <p className="text-[13px] font-semibold leading-tight">{tpl.title}</p>
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-muted text-muted-foreground shrink-0">{tpl.uw}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-x-4 gap-y-1 text-[11px]">
                        <div><span className="text-muted-foreground">Sum Assured:</span> <span className="font-medium">{tpl.sa}</span></div>
                        <div><span className="text-muted-foreground">SA Basis:</span> <span className="font-medium">{tpl.saBasis}</span></div>
                        <div><span className="text-muted-foreground">Lives:</span> <span className="font-medium">{tpl.lives}</span></div>
                        <div><span className="text-muted-foreground">FCL:</span> <span className="font-medium">{tpl.fcl}</span></div>
                        <div><span className="text-muted-foreground">Ages:</span> <span className="font-medium">{tpl.ages}</span></div>
                        <div><span className="text-muted-foreground">Benefits:</span> <span className="font-medium">{tpl.benefits.slice(0, 2).join(', ')}{tpl.benefits.length > 2 ? ` +${tpl.benefits.length - 2}` : ''}</span></div>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {tpl.tags.map(tag => (
                          <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-muted text-muted-foreground">{tag}</span>
                        ))}
                      </div>
                    </div>
                  </button>
                ))}
                {filtered.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-6">No templates match your search.</p>
                )}
              </div>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}

export default function VersionDetailPage() {
  const { rfqId, versionId } = useParams<{ rfqId: string; versionId: string }>();

  return (
    <RfqBundleProvider rfqId={rfqId}>
      <VersionDetailInner versionId={versionId} />
    </RfqBundleProvider>
  );
}
