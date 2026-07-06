'use client';

import { useState, useEffect, useRef } from 'react';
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
  Loader2,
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
import { cn } from '@/lib/utils';
import { RfqBundleProvider, useRfqBundle } from '@/context/RfqBundleContext';
import { useBreadcrumbStore } from '@/stores/breadcrumbStore';
import { useEscalationStore } from '@/stores/escalationStore';
import { useHandoffStore } from '@/stores/handoffStore';
import { useRole } from '@/hooks/useRole';
import { canAcceptNegotiation } from '@/lib/permissions';
import { updateRfq, updatePlan, createQuoteVersion } from '@/lib/api/quotation-client';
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
  type RateCardResult,
} from '@/lib/types';
import { RateCardTabContent } from './rate-card-tab';
import { PRODUCT_CATALOG, RATE_CARDS } from '@/lib/constants';
import type { QuoteVersion, Document, NegotiationRound, PriceRun, Plan, Subsidiary, ClaimsExperience, Member, HeadcountData, MphAppetite, RfqBundle, HandoffTask, Escalation } from '@/lib/types';
import type { Milestone } from '@/lib/computations';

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

// ─── Inner page ───────────────────────────────────────────────────────────────

function VersionDetailInner({ versionId }: { versionId: string }) {
  const { bundle, updateBundle } = useRfqBundle();
  const router = useRouter();
  const searchParams = useSearchParams();
  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const [sortAsc, setSortAsc] = useState(false);
  const [creatingVersion, setCreatingVersion] = useState(false);
  const [editName, setEditName] = useState<string | null>(null);
  const [editNote, setEditNote] = useState<string | null>(null);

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

  const activeVersion = quoteVersions.find((v) => v.id === versionId) ?? null;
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
    [VersionStatus.SHARED]: 'Shared',
    [VersionStatus.SELECTED]: 'Selected',
    [VersionStatus.FROZEN]: 'Frozen',
    [VersionStatus.ARCHIVED]: 'Archived',
  };
  const verStatusCls: Partial<Record<VersionStatus, string>> = {
    [VersionStatus.DRAFT]: 'bg-slate-100 border-slate-200 text-slate-600',
    [VersionStatus.SHARED]: 'bg-sky-50 border-sky-200 text-sky-700',
    [VersionStatus.SELECTED]: 'bg-indigo-50 border-indigo-200 text-indigo-700',
    [VersionStatus.FROZEN]: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    [VersionStatus.ARCHIVED]: 'bg-red-50 border-red-200 text-red-600',
  };

  // Breadcrumb label
  useEffect(() => {
    setLabel(rfqId, `${rfqId.toUpperCase()} · ${employerName}`);
    if (activeVersion) {
      setLabel(versionId, `V${activeVersion.versionNo} · ${activeVersion.name}`);
    }
  }, [rfqId, employerName, versionId, activeVersion, setLabel]);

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

            {/* ── Header ──────────────────────────────────────────────────────────────────── */}
      <div className="bg-background shrink-0">

        {/* Title block */}
        <div className="flex items-start gap-2 px-4 py-3">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {employerName}
              {activeVersion && (
                <span className="text-muted-foreground"> • V{activeVersion.versionNo}</span>
              )}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {rfqId.toUpperCase()}
              {bundle.lob && <>{' · '}{bundle.lob}</>}
              {bundle.businessType && <>{' · '}{labelForBusinessType(bundle.businessType)}</>}
            </p>
          </div>
          <div className="flex items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-1.5">
              {activeVersion && (() => {
                const sinceMs  = activeVersion.createdAt ? Date.now() - new Date(activeVersion.createdAt).getTime() : 0;
                const sinceDays = sinceMs / 86_400_000;
                const sinceLabel = sinceMs < 3_600_000
                  ? `${Math.floor(sinceMs / 60_000)}m`
                  : sinceMs < 86_400_000
                  ? `${Math.floor(sinceMs / 3_600_000)}h`
                  : `${Math.floor(sinceDays)}d`;
                const sinceCls = sinceDays < 1 ? 'text-emerald-600' : sinceDays < 3 ? 'text-amber-500' : 'text-red-500';
                const SinceTag = () => (
                  <span className={cn('text-[10px] font-semibold tabular-nums whitespace-nowrap', sinceCls)}>
                    since {sinceLabel}
                  </span>
                );
                const st = activeVersion.status;

                if (st === VersionStatus.DRAFT) {
                  if (versionPlans.length === 0) {
                    return (
                      <div className="flex items-center -space-x-px">
                        <Button size="sm" variant="outline" className="h-9 text-xs gap-1.5 rounded-r-none pr-2.5"
                          onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${versionId}`)}>
                          <Plus className="size-3" /> Add plan
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="sm" variant="outline" className="h-9 w-7 rounded-l-none px-0">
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
                    );
                  }
                  return <Button size="sm" className="h-9 text-xs gap-1.5"><Send className="size-3" /> Refer to UW</Button>;
                }

                if (st === VersionStatus.UW_REFERRED) return (
                  <div className="flex items-center gap-2">
                    <SinceTag />
                    <Button size="sm" variant="outline" className="h-9 text-xs gap-1.5 opacity-60" disabled><Clock className="size-3" /> Awaiting UW</Button>
                  </div>
                );

                if (st === VersionStatus.EVALUATED)
                  return <Button size="sm" className="h-9 text-xs gap-1.5"><Calculator className="size-3" /> Request Pricing</Button>;

                if (st === VersionStatus.PRICING_REQUESTED) return (
                  <div className="flex items-center gap-2">
                    <SinceTag />
                    <Button size="sm" variant="outline" className="h-9 text-xs gap-1.5 opacity-60" disabled><Clock className="size-3" /> Awaiting Pricing</Button>
                  </div>
                );

                if (st === VersionStatus.RATED)
                  return <Button size="sm" className="h-9 text-xs gap-1.5"><Send className="size-3" /> Mark as Sent to Client</Button>;

                if (st === VersionStatus.SUBMITTED) return (
                  <div className="flex items-center gap-2">
                    <SinceTag />
                    <Button size="sm" className="h-9 text-xs gap-1.5"><Send className="size-3" /> Mark as Sent to Client</Button>
                  </div>
                );

                if (st === VersionStatus.SHARED) return (
                  <div className="flex items-center gap-2">
                    <SinceTag />
                    <Button size="sm" className="h-9 text-xs gap-1.5"><Send className="size-3" /> Mark as Sent to Broker</Button>
                  </div>
                );

                if (st === VersionStatus.SENT_TO_CLIENT) return (
                  <div className="flex items-center gap-2">
                    <SinceTag />
                    <Button size="sm" className="h-9 text-xs gap-1.5"><CheckCircle2 className="size-3" /> Mark as Accepted by Client</Button>
                  </div>
                );

                if (st === VersionStatus.SELECTED)
                  return <Button size="sm" className="h-9 text-xs gap-1.5"><Lock className="size-3" /> Freeze Version</Button>;

                if (st === VersionStatus.FROZEN)
                  return activeVersion.validationReceipt
                    ? <Button size="sm" variant="outline" className="h-9 text-xs gap-1.5" onClick={() => router.push(`/policy/quotes/${rfqId}/${versionId}/proposal`)}><FileText className="size-3" /> View Proposal</Button>
                    : <Button size="sm" className="h-9 text-xs gap-1.5" onClick={() => router.push(`/policy/quotes/${rfqId}/${versionId}/proposal`)}>Move Version to Proposal <ArrowRight className="size-3" /></Button>;

                if (st === VersionStatus.ARCHIVED || st === VersionStatus.WITHDRAWN)
                  return <Button size="sm" variant="outline" className="h-9 text-xs gap-1.5"><Copy className="size-3" /> Duplicate</Button>;

                return null;
              })()}
              <Button variant="outline" size="icon" className="size-9 shrink-0 shadow-sm">
                <EllipsisVertical className="size-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Governance meta row */}
        <div className="flex items-center justify-between px-4 pb-3 gap-4 border-b border-border/40">
          <div className="flex items-center gap-2">
            {salesOwner && (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                <ShieldUser className="size-2.5 text-muted-foreground" />
                <span className="text-muted-foreground">Owner</span>
                <span className="font-medium text-foreground">{salesOwner.name}</span>
              </span>
            )}
            {brokerName && (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                <User className="size-2.5 text-muted-foreground" />
                <span className="text-muted-foreground">Broker</span>
                <span className="font-medium text-foreground">{brokerName}</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-5">
            <div className="flex items-center gap-1">
              <Calendar className="size-3 text-muted-foreground shrink-0" />
              <span className="text-[10px] text-muted-foreground">Created on</span>
              <span className="text-[10px] font-medium text-foreground">{bundle.createdAt ? new Date(bundle.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</span>
            </div>
            <div className="flex items-center gap-1">
              <Clock4 className="size-3 text-muted-foreground shrink-0" />
              <span className="text-[10px] text-muted-foreground">Expires in</span>
              <span className="text-[10px] font-medium text-foreground">{effectiveDate ? (() => { const d = Math.ceil((new Date(effectiveDate).getTime() - Date.now()) / 86400000); return d > 0 ? `${d}d` : 'Expired'; })() : '—'}</span>
            </div>
            <div className="flex items-center gap-1">
              <Clock className="size-3 text-muted-foreground shrink-0" />
              <span className="text-[10px] text-muted-foreground">Last updated</span>
              <span className="text-[10px] font-medium text-foreground">{bundle.updatedAt ? (() => { const s = Math.floor((Date.now() - new Date(bundle.updatedAt).getTime()) / 1000); if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s/60)}m ago`; if (s < 86400) return `${Math.floor(s/3600)}h ago`; return `${Math.floor(s/86400)}d ago`; })() : '—'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Body: left version list + right tabs ──────────────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* Left: version switcher */}
        <div className="w-56 shrink-0 border-r border-border/40 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 h-[56px] shrink-0 border-b border-border/40">
            <h3 className="text-sm font-semibold text-foreground">Versions</h3>
            <div className="flex items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="size-6 shrink-0"
                title="New version"
                disabled={creatingVersion}
                onClick={async () => {
                  setCreatingVersion(true);
                  try {
                    const newVersion = await createQuoteVersion(rfqId);
                    updateBundle({ quoteVersions: [...quoteVersions, newVersion] });
                    router.push(`/policy/quotes/${rfqId}/${newVersion.id}`);
                  } catch {
                    setCreatingVersion(false);
                  }
                }}
              >
                {creatingVersion ? <Loader2 className="size-3 animate-spin" /> : <Plus className="size-3" />}
              </Button>
              <Button variant="ghost" size="icon" className="size-6 shrink-0" title="Compare versions">
                <SquareSplitHorizontal className="size-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-6 shrink-0"
                onClick={() => setSortAsc((p) => !p)}
                title={sortAsc ? 'Oldest first' : 'Newest first'}
              >
                {sortAsc ? <ArrowDown01 className="size-3" /> : <ArrowDown10 className="size-3" />}
              </Button>
            </div>
          </div>

          <div ref={versionsScrollRef} className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
            {(() => {
              const pricedEntries = profitability.pricedVersions;
              const minPremVal = pricedEntries.length >= 2 ? Math.min(...pricedEntries.map((e) => e.finalPremiumInclGst)) : null;
              const maxPremVal = pricedEntries.length >= 2 ? Math.max(...pricedEntries.map((e) => e.finalPremiumInclGst)) : null;
              const minLRVal   = pricedEntries.length >= 2 ? Math.min(...pricedEntries.map((e) => e.modelFactor)) : null;
              const maxLRVal   = pricedEntries.length >= 2 ? Math.max(...pricedEntries.map((e) => e.modelFactor)) : null;

              return sortedVersions.map((v) => {
                const priceEntry = pricedEntries.find((p) => p.versionId === v.id);
                const rawRun = bundle.actuaryPricing?.byVersion?.[v.id];
                const discountPct = rawRun && rawRun.technicalPremium > 0
                  ? Math.round((1 - rawRun.negotiatedPremium / rawRun.technicalPremium) * 100)
                  : undefined;
                const vPlans = plans.filter((p) => p.quoteVersionId === v.id);
                return (
                  <CompactVersionCard
                    key={v.id}
                    version={v}
                    isActive={v.id === versionId}
                    isExpanded={expandedVersionIds.has(v.id)}
                    priceEntry={priceEntry}
                    discountPct={discountPct}
                    planCount={vPlans.length}
                    isMostCompetitive={minPremVal !== null && priceEntry?.finalPremiumInclGst === minPremVal}
                    isMostProfitable={maxLRVal !== null && priceEntry?.modelFactor === maxLRVal}
                    isHighestPremium={maxPremVal !== null && priceEntry?.finalPremiumInclGst === maxPremVal && minPremVal !== maxPremVal}
                    isLowestLR={minLRVal !== null && priceEntry?.modelFactor === minLRVal && minLRVal !== maxLRVal}
                    onSwitch={() => {
                      if (versionsScrollRef.current) {
                        sessionStorage.setItem(`policy-vs-scroll-${rfqId}`, String(versionsScrollRef.current.scrollTop));
                      }
                      router.push(`/policy/quotes/${rfqId}/${v.id}`);
                    }}
                    onToggleExpand={() => setExpandedVersionIds(prev => {
                      const s = new Set(prev);
                      s.has(v.id) ? s.delete(v.id) : s.add(v.id);
                      return s;
                    })}
                  />
                );
              });
            })()}
          </div>
        </div>

        {/* Right: tab bar + content */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Tab bar — pill style */}
          <div className="shrink-0 px-4 pt-3 pb-2 border-b border-border/40">
            <div className="flex items-center gap-1 bg-muted rounded-lg p-1 overflow-x-auto scrollbar-none">
              {VERSION_TABS.map(({ key, label }) => {
                const status = versionTabStatus[key];
                const isActive = versionTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setVersionTab(key)}
                    className={cn(
                      'px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-all inline-flex items-center gap-1',
                      isActive
                        ? 'bg-background shadow-sm text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {label}
                    {status === 'ok'   && <CheckCircle2  className={cn('size-3 shrink-0', isActive ? 'text-foreground' : 'text-muted-foreground')} />}
                    {status === 'warn' && <AlertTriangle  className={cn('size-3 shrink-0', isActive ? 'text-foreground' : 'text-muted-foreground')} />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab content */}
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {versionTab === 'version-summary'         && CockpitTab()}
            {versionTab === 'plans'           && (
              <PlansPanel
                rfqId={rfqId}
                versionId={versionId}
                versionNo={activeVersion?.versionNo ?? 0}
                plans={versionPlans}
                gradeAllocations={bundle.gradeAllocations?.[versionId] ?? {}}
                priceRun={priceRun}
                mphAppetite={bundle.mphAppetite}
                subsidiaries={bundle.subsidiaries}
                headcountData={bundle.headcountData}
                isFrozen={activeVersion?.status === VersionStatus.FROZEN}
              />
            )}
            {versionTab === 'plan-allocation' && (
              <PlanAllocationPanel
                rfqId={rfqId}
                versionId={versionId}
                plans={versionPlans}
                gradeAllocations={bundle.gradeAllocations?.[versionId] ?? {}}
                headcountData={bundle.headcountData}
                isFrozen={activeVersion?.status === VersionStatus.FROZEN}
              />
            )}
            {versionTab === 'uw-evaluation'              && <UwTabContent rfqId={rfqId} versionId={versionId} />}
            {versionTab === 'pricing'         && <PricingTabContent  rfqId={rfqId} versionId={versionId} />}
            {versionTab === 'dispatch'        && <DispatchTabContent rfqId={rfqId} versionId={versionId} />}
            {versionTab === 'negotiation'     && <NegotiationTabContent rfqId={rfqId} versionId={versionId} />}
            {versionTab === 'rate-card'       && <RateCardTabContent rfqId={rfqId} versionId={versionId} />}

          </div>
        </div>
      </div>
    </div>
  );
}

// ── VersionTriageStrip ────────────────────────────────────────────────────────

function VersionTriageStrip({
  rfqId,
  versionId,
  plans,
  onTabSwitch,
}: {
  rfqId: string;
  versionId: string;
  plans: Plan[];
  onTabSwitch: (tab: 'version-summary' | 'plans' | 'plan-allocation' | 'uw-evaluation' | 'pricing' | 'dispatch' | 'negotiation' | 'rate-card') => void;
}) {
  const { tasks, upsertTask, removeTask } = useHandoffStore();
  const { escalations, seed: seedEscs, getForVersion } = useEscalationStore();
  const [tier3Open, setTier3Open] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const hasSeedRef = useRef(false);

  // ── Demo seed ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (hasSeedRef.current || !rfqId || !versionId) return;
    if (plans.length === 0) return; // Case 1: no plans — don't seed
    const existingTriageTasks = tasks.filter(
      (t) => t.versionId === versionId && t.taskId.startsWith('HO-TRIAGE-'),
    );
    const existingTriageEscs = escalations.filter(
      (e) => e.id.startsWith('esc-triage-') && e.versionId === versionId,
    );
    if (existingTriageTasks.length > 0 || existingTriageEscs.length > 0) {
      hasSeedRef.current = true;
      return;
    }
    hasSeedRef.current = true;

    const now = Date.now();
    const p0 = plans[0];
    const p1 = plans[1];
    const p2 = plans[2];

    // HO-TRIAGE-A001: PUBLISHED pricing
    if (p0) {
      upsertTask({
        taskId: `HO-TRIAGE-A001-${versionId}`,
        rfqId,
        planId: p0.planId,
        planName: p0.name,
        versionId,
        kind: HandoffKind.ACTUARY,
        status: HandoffStatus.PUBLISHED,
        reason: 'Standard actuarial pricing',
        lives: 320,
        slaHours: 48,
        requestedAt: new Date(now - 72 * 3_600_000).toISOString(),
        startedAt:   new Date(now - 60 * 3_600_000).toISOString(),
        publishedAt: new Date(now - 48 * 3_600_000).toISOString(),
        publishedPremium: 1_842_000,
        publishedDiscountPct: 10,
        publishedNote: 'Priced at standard band. Model factor 0.90 applied.',
      });
    }

    // HO-TRIAGE-A002: RETURNED for rework
    if (p1) {
      upsertTask({
        taskId: `HO-TRIAGE-A002-${versionId}`,
        rfqId,
        planId: p1.planId,
        planName: p1.name,
        versionId,
        kind: HandoffKind.ACTUARY,
        status: HandoffStatus.RETURNED,
        reason: 'Comprehensive cover',
        lives: 156,
        slaHours: 48,
        requestedAt: new Date(now - 72 * 3_600_000).toISOString(),
        returnedAt:  new Date(now - 58 * 3_600_000).toISOString(),
        returnNote:
          'Sum assured basis inconsistent with census grade slab. Please revise SA table before re-dispatch.',
      });
    }

    // HO-TRIAGE-A003: IN_PROGRESS — 31h remaining
    if (p2) {
      upsertTask({
        taskId: `HO-TRIAGE-A003-${versionId}`,
        rfqId,
        planId: p2.planId,
        planName: p2.name,
        versionId,
        kind: HandoffKind.ACTUARY,
        status: HandoffStatus.IN_PROGRESS,
        reason: 'Re-pricing request',
        lives: 228,
        slaHours: 48,
        requestedAt: new Date(now - 17 * 3_600_000).toISOString(),
        startedAt:   new Date(now - 10 * 3_600_000).toISOString(),
      });
    }

    // HO-TRIAGE-U001: REQUESTED UW — overdue (24h SLA, 36h ago)
    upsertTask({
      taskId: `HO-TRIAGE-U001-${versionId}`,
      rfqId,
      planId: 'PLN-SUPPORT',
      planName: 'Grade D — Support Staff',
      versionId,
      kind: HandoffKind.UW,
      status: HandoffStatus.REQUESTED,
      reason: 'UW evaluation required',
      lives: 100,
      slaHours: 24,
      requestedAt: new Date(now - 36 * 3_600_000).toISOString(),
    });

    // Escalation seeds
    seedEscs([
      {
        id: `esc-triage-discount-${versionId}`,
        kind: EscalationKind.EXTRA_DISCOUNT,
        rfqId,
        versionId,
        subject: 'Extra discount request',
        askedPct: 14,
        approvedPct: 14,
        bufferPct: 10,
        requestedBy: 'Sana Mirza',
        requestedAt: new Date(now - 72 * 3_600_000).toISOString(),
        decidedBy: 'Ramesh Iyer',
        decidedAt: new Date(now - 48 * 3_600_000).toISOString(),
        status: EscalationStatus.APPROVED,
      },
      {
        id: `esc-triage-freeze-${versionId}`,
        kind: EscalationKind.FREEZE_VERSION,
        rfqId,
        versionId,
        subject: 'Freeze version',
        requestedBy: 'Sana Mirza',
        requestedAt: new Date(now - 36 * 3_600_000).toISOString(),
        decidedBy: 'Ramesh Iyer',
        decidedAt: new Date(now - 24 * 3_600_000).toISOString(),
        status: EscalationStatus.APPROVED,
      },
    ]);
  }, [versionId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Helpers ───────────────────────────────────────────────────────────────
  function relTime(iso: string | undefined): string {
    if (!iso) return '—';
    const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
    if (h < 1) return 'just now';
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    return d === 1 ? '1 day ago' : `${d} days ago`;
  }

  function slaInfo(task: HandoffTask): { text: string; overdue: boolean } {
    const due = new Date(
      new Date(task.requestedAt).getTime() + task.slaHours * 3_600_000,
    );
    const diffH = Math.round((due.getTime() - Date.now()) / 3_600_000);
    if (diffH > 0) return { text: `${diffH}h remaining`, overdue: false };
    return { text: `${Math.abs(diffH)}h overdue`, overdue: true };
  }

  function pName(planId: string, fallback?: string): string {
    return fallback ?? plans.find((p) => p.planId === planId)?.name ?? planId;
  }

  function dismiss(id: string) {
    setDismissed((prev) => new Set([...prev, id]));
  }

  // Case 1: no plans on this version — strip absent, no gap rendered
  if (plans.length === 0) return null;

  // ── Data slices ───────────────────────────────────────────────────────────
  const versionTasks = tasks.filter(
    (t) => t.versionId === versionId && !dismissed.has(t.taskId),
  );
  const versionEscs = getForVersion(rfqId, versionId).filter(
    (e) => !dismissed.has(e.id),
  );

  const t1Published = versionTasks.filter((t) => t.status === HandoffStatus.PUBLISHED);
  const t1Returned  = versionTasks.filter((t) => t.status === HandoffStatus.RETURNED);
  const t1AprDisc   = versionEscs.filter(
    (e) => e.kind === EscalationKind.EXTRA_DISCOUNT && e.status === EscalationStatus.APPROVED,
  );
  const t1AprFreeze = versionEscs.filter(
    (e) => e.kind === EscalationKind.FREEZE_VERSION && e.status === EscalationStatus.APPROVED,
  );

  const t2Tasks = versionTasks.filter(
    (t) =>
      t.status === HandoffStatus.IN_PROGRESS || t.status === HandoffStatus.REQUESTED,
  );
  const t2PendDisc = versionEscs.filter(
    (e) => e.kind === EscalationKind.EXTRA_DISCOUNT && e.status === EscalationStatus.PENDING,
  );
  const t2PendFreeze = versionEscs.filter(
    (e) => e.kind === EscalationKind.FREEZE_VERSION && e.status === EscalationStatus.PENDING,
  );

  const t3RejDisc = versionEscs.filter(
    (e) => e.kind === EscalationKind.EXTRA_DISCOUNT && e.status === EscalationStatus.REJECTED,
  );

  const tier1Count = t1Published.length + t1Returned.length + t1AprDisc.length + t1AprFreeze.length;
  const tier2Count = t2Tasks.length + t2PendDisc.length + t2PendFreeze.length;
  const tier3Count = t3RejDisc.length;
  const totalCount = tier1Count + tier2Count + tier3Count;

  // Category counts for header badges
  const actuaryCount = t1Published.length + t1Returned.length + t2Tasks.filter((t) => t.kind === HandoffKind.ACTUARY).length;
  const uwCount      = t2Tasks.filter((t) => t.kind === HandoffKind.UW).length;
  const discountCount = t1AprDisc.length + t2PendDisc.length + t3RejDisc.length;
  const freezeCount   = t1AprFreeze.length + t2PendFreeze.length;

  if (totalCount === 0) return null;

  async function acceptPricing(task: HandoffTask) {
    dismiss(task.taskId);
    removeTask(task.taskId);
    await updatePlan(rfqId, task.planId, {
      handoffStatus: PlanHandoffStatus.PRICED,
    }).catch(() => {});
  }

  function acknowledgeReturn(task: HandoffTask) {
    dismiss(task.taskId);
    removeTask(task.taskId);
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">Pending actions</h3>
          <span className="text-[10px] font-medium text-muted-foreground bg-muted rounded-full px-2 py-0.5 tabular-nums">
            {totalCount}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {actuaryCount > 0 && (
            <span className="flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground">
              ACTUARY <span className="font-bold tabular-nums">{actuaryCount}</span>
            </span>
          )}
          {uwCount > 0 && (
            <span className="flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground">
              UW <span className="font-bold tabular-nums">{uwCount}</span>
            </span>
          )}
          {discountCount > 0 && (
            <span className="flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground">
              DISCOUNT <span className="font-bold tabular-nums">{discountCount}</span>
            </span>
          )}
          {freezeCount > 0 && (
            <span className="flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground">
              FREEZE <span className="font-bold tabular-nums">{freezeCount}</span>
            </span>
          )}
        </div>
      </div>

      {/* ── Tier 1: ACTION REQUIRED ── */}
      {tier1Count > 0 && (
        <div className="flex flex-col gap-1.5">
          {t1Published.map((task) => (
            <div key={task.taskId} className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-2.5">
              {/* Top row: chip + status + time left, CTAs right */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground shrink-0">
                    ACTUARY
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                    Pricing published
                  </span>
                  <span className="text-[10px] text-muted-foreground truncate">{relTime(task.publishedAt)}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button size="sm" variant="outline" className="h-6 text-[11px] gap-1 px-2" onClick={() => void acceptPricing(task)}>
                    <CheckCircle2 className="size-3" /> Accept
                  </Button>
                  <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-muted-foreground" onClick={() => onTabSwitch('pricing')}>
                    <ArrowRight className="size-3" />
                  </Button>
                </div>
              </div>
              {/* Plan name + value on same row */}
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-semibold text-foreground leading-snug min-w-0 truncate">
                  {pName(task.planId, task.planName)}
                </p>
                {task.publishedPremium != null && (
                  <p className="text-sm font-bold tabular-nums text-foreground leading-none shrink-0">
                    {fmtINR(task.publishedPremium)} / yr
                    {task.publishedDiscountPct != null && (
                      <span className="text-xs font-normal text-muted-foreground">
                        {' · '}{task.publishedDiscountPct}% discount
                      </span>
                    )}
                  </p>
                )}
              </div>
              {/* Blockquote note */}
              {task.publishedNote && (
                <div className="flex gap-2.5 items-start">
                  <div className="w-px self-stretch bg-border/60 rounded-full shrink-0" />
                  <p className="text-[12px] italic text-muted-foreground leading-relaxed">
                    {task.publishedNote}
                  </p>
                </div>
              )}
            </div>
          ))}

          {t1Returned.map((task) => (
            <div key={task.taskId} className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-2.5">
              {/* Top row: chip + status + time left, CTAs right */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground shrink-0">
                    ACTUARY
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                    Returned for rework
                  </span>
                  <span className="text-[10px] text-muted-foreground truncate">{relTime(task.returnedAt)}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button size="sm" variant="outline" className="h-6 text-[11px] px-2" onClick={() => acknowledgeReturn(task)}>
                    Clear
                  </Button>
                  <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-muted-foreground" onClick={() => onTabSwitch('pricing')}>
                    <ArrowRight className="size-3" />
                  </Button>
                </div>
              </div>
              {/* Plan name */}
              <p className="text-[13px] font-semibold text-foreground leading-snug">
                {pName(task.planId, task.planName)}
              </p>
              {/* Blockquote note */}
              {task.returnNote && (
                <div className="flex gap-2.5 items-start">
                  <div className="w-px self-stretch bg-border/60 rounded-full shrink-0" />
                  <p className="text-[12px] italic text-muted-foreground leading-relaxed">
                    {task.returnNote}
                  </p>
                </div>
              )}
            </div>
          ))}

          {t1AprDisc.map((esc) => (
            <div key={esc.id} className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-2.5">
              {/* Top row: chip + status + time left, CTA right */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground shrink-0">
                    DISCOUNT
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                    Approved
                  </span>
                  <span className="text-[10px] text-muted-foreground truncate">
                    by {esc.decidedBy} · {relTime(esc.decidedAt)}
                  </span>
                </div>
                <Button size="sm" variant="outline" className="h-6 text-[11px] gap-1 px-2 shrink-0" onClick={() => onTabSwitch('negotiation')}>
                  Negotiate <ArrowRight className="size-3" />
                </Button>
              </div>
              {/* Title + value on same row */}
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-semibold text-foreground leading-snug">
                  Discount override approved
                </p>
                <p className="text-sm font-bold tabular-nums text-foreground leading-none shrink-0">
                  {esc.approvedPct ?? esc.askedPct}%
                  <span className="text-xs font-normal text-muted-foreground"> override</span>
                </p>
              </div>
              {/* Blockquote: buffer context */}
              <div className="flex gap-2.5 items-start">
                <div className="w-px self-stretch bg-border/60 rounded-full shrink-0" />
                <p className="text-[12px] italic text-muted-foreground leading-relaxed">
                  Preapproved buffer was {esc.bufferPct}%. Supervisor approved responding up to {esc.approvedPct ?? esc.askedPct}%.
                </p>
              </div>
            </div>
          ))}

          {t1AprFreeze.map((esc) => (
            <div key={esc.id} className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-2.5">
              {/* Top row: chip + status + time left, CTA right */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground shrink-0">
                    FREEZE
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                    Approved
                  </span>
                  <span className="text-[10px] text-muted-foreground truncate">
                    by {esc.decidedBy} · {relTime(esc.decidedAt)}
                  </span>
                </div>
                <Button size="sm" variant="outline" className="h-6 text-[11px] gap-1 px-2 shrink-0" onClick={() => dismiss(esc.id)}>
                  <Lock className="size-3" /> Freeze
                </Button>
              </div>
              {/* Title */}
              <p className="text-[13px] font-semibold text-foreground leading-snug">
                Freeze approved
              </p>
              {/* Blockquote: action context */}
              <div className="flex gap-2.5 items-start">
                <div className="w-px self-stretch bg-border/60 rounded-full shrink-0" />
                <p className="text-[12px] italic text-muted-foreground leading-relaxed">
                  Version is ready to freeze. This will lock the pricing and unlock policy creation.
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Tier 2: IN FLIGHT ── */}
      {tier2Count > 0 && (
        <div className="rounded-xl border border-border/40 overflow-hidden">
          <div className="flex flex-col divide-y divide-border/40">
            {t2Tasks.map((task) => {
              const sla = slaInfo(task);
              const isActuary = task.kind === HandoffKind.ACTUARY;
              return (
                <div key={task.taskId} className="px-4 py-2.5 flex items-center gap-3">
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground shrink-0">
                    {isActuary ? 'ACTUARY' : 'UW'}
                  </span>
                  <p className="text-[11px] text-muted-foreground flex-1 min-w-0 truncate">
                    <span className="font-medium text-foreground">
                      {pName(task.planId, task.planName)}
                    </span>
                    {' · '}
                    {task.status === HandoffStatus.IN_PROGRESS ? 'In progress' : 'Pending'}
                    {' · '}
                    <span className={cn(sla.overdue ? 'text-red-500 font-medium' : '')}>
                      {sla.text}
                    </span>
                  </p>
                  <Button size="sm" variant="ghost" className="size-6 p-0 shrink-0 text-muted-foreground" onClick={() => onTabSwitch(isActuary ? 'pricing' : 'uw-evaluation')}>
                    <ArrowRight className="size-3" />
                  </Button>
                </div>
              );
            })}
            {t2PendDisc.map((esc) => (
              <div key={esc.id} className="px-4 py-2.5 flex items-center gap-3">
                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground shrink-0">
                  DISCOUNT
                </span>
                <p className="text-[11px] text-muted-foreground flex-1 min-w-0 truncate">
                  {esc.askedPct}% override · with supervisor · {relTime(esc.requestedAt)}
                </p>
                <Button size="sm" variant="ghost" className="size-6 p-0 shrink-0 text-muted-foreground" onClick={() => onTabSwitch('negotiation')}>
                  <ArrowRight className="size-3" />
                </Button>
              </div>
            ))}
            {t2PendFreeze.map((esc) => (
              <div key={esc.id} className="px-4 py-2.5 flex items-center gap-3">
                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/40 text-muted-foreground shrink-0">
                  FREEZE
                </span>
                <p className="text-[11px] text-muted-foreground flex-1 min-w-0 truncate">
                  Freeze approval pending · with supervisor · {relTime(esc.requestedAt)}
                </p>
                <Button size="sm" variant="ghost" className="size-6 p-0 shrink-0 text-muted-foreground">
                  <ArrowRight className="size-3" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Tier 3: ATTENTION ── */}
      {tier3Count > 0 && (
        <div className="rounded-xl border border-border/40 overflow-hidden">
          <button
            className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-muted/30 transition-colors"
            onClick={() => setTier3Open((o) => !o)}
          >
            <p className="text-[11px] text-muted-foreground">
              {tier3Count} item{tier3Count !== 1 ? 's' : ''} need attention
            </p>
            <ChevronDown className={cn('size-3.5 text-muted-foreground transition-transform', tier3Open && 'rotate-180')} />
          </button>
          {tier3Open && (
            <div className="border-t border-border/40 flex flex-col divide-y divide-border/40">
              {t3RejDisc.map((esc) => (
                <div key={esc.id} className="px-4 py-3 flex flex-col gap-1.5">
                  <p className="text-[11px] text-muted-foreground">
                    <span className="text-foreground font-medium">{esc.askedPct}% discount override</span>
                    {' '}rejected · {relTime(esc.decidedAt)}
                  </p>
                  {esc.decisionNote && (
                    <p className="text-[11px] text-muted-foreground leading-snug">
                      {esc.decisionNote}
                    </p>
                  )}
                  <Button size="sm" variant="ghost" className="h-6 text-xs gap-1 px-0 text-muted-foreground hover:text-foreground w-fit" onClick={() => onTabSwitch('negotiation')}>
                    Re-request <ArrowRight className="size-3" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
// ── NegotiationTabContent ────────────────────────────────────────────────────

function NegotiationTabContent({ rfqId, versionId }: { rfqId: string; versionId: string }) {
  const router = useRouter();
  const { bundle, refetch } = useRfqBundle();
  const { role, salesLevel, userName } = useRole();
  const { raise: raiseEscalation, getForVersion, getApprovedOverride } = useEscalationStore();
  const { upsertTask, getTasksForRfq } = useHandoffStore();

  const [brokerDiscountPct, setBrokerDiscountPct] = useState('');
  const [brokerPremium, setBrokerPremium] = useState('');
  const [brokerNote, setBrokerNote] = useState('');
  const [formError, setFormError] = useState('');
  const [counterPct, setCounterPct] = useState('');
  const [counterNote, setCounterNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loggedRepricingIds, setLoggedRepricingIds] = useState<Set<string>>(new Set());

  if (!bundle) return null;

  // Non-null alias for use in closures (TS cannot narrow through closure boundaries)
  const b = bundle;
  const allRounds = b.negotiationLog ?? [];
  const versionRounds = allRounds.filter((r) => r.versionId === versionId);
  const activeVersion = b.quoteVersions.find((v) => v.id === versionId);
  const priceRun = b.actuaryPricing?.byVersion?.[versionId] ?? null;
  const appetite = b.mphAppetite;
  const canAccept = canAcceptNegotiation(role, salesLevel);

  const latestBrokerAsk = versionRounds
    .filter((r) => r.party === NegotiationParty.BROKER && r.kind === NegotiationKind.COUNTER)
    .at(-1) ?? null;

  const versionEscalations = getForVersion(rfqId, versionId).filter(
    (e) => e.kind === EscalationKind.EXTRA_DISCOUNT
  );
  const override = versionEscalations.at(-1) ?? null;
  const approvedOverride = getApprovedOverride(rfqId, versionId);

  const bufferPct = appetite?.maxDiscountPct ?? 0;
  const effectiveAuthority = Math.max(
    bufferPct,
    approvedOverride ? (approvedOverride.askedPct ?? 0) : 0
  );
  const latestAsk = latestBrokerAsk?.askDiscountPct ?? 0;
  const withinAuthority = latestBrokerAsk ? latestAsk <= effectiveAuthority : true;
  const loopOpen = !versionRounds.some(
    (r) => r.kind === NegotiationKind.ACCEPT || r.kind === NegotiationKind.DECLINE
  );

  const allTasks = getTasksForRfq(rfqId);
  const repricingTask = allTasks.find(
    (t) => t.versionId === versionId && t.kind === HandoffKind.ACTUARY && t.status !== HandoffStatus.RETURNED
  ) ?? null;
  const repricingPublished =
    repricingTask?.status === HandoffStatus.PUBLISHED &&
    !loggedRepricingIds.has(repricingTask.taskId);

  const authCap = Math.min(effectiveAuthority, latestAsk || effectiveAuthority);
  const l2Tip = 'Accepting requires quote-publish right (L2+)';

  function negLocalId() {
    return `neg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function formatRoundDate(iso: string) {
    return new Date(iso).toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }

  async function handleLogBrokerCounter() {
    if (!brokerDiscountPct.trim() && !brokerPremium.trim()) {
      setFormError('Enter the discount % or target premium to log this counter.');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      const newRound: NegotiationRound = {
        roundNo: allRounds.length + 1,
        party: NegotiationParty.BROKER,
        kind: NegotiationKind.COUNTER,
        versionId,
        askDiscountPct: brokerDiscountPct ? parseFloat(brokerDiscountPct) : undefined,
        askPremium: brokerPremium ? parseFloat(brokerPremium) : undefined,
        note: brokerNote || undefined,
        by: userName || 'Sales',
        at: new Date().toISOString(),
      };
      await updateRfq(rfqId, { negotiationLog: [...allRounds, newRound] });
      await refetch();
      setBrokerDiscountPct(''); setBrokerPremium(''); setBrokerNote('');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogRepricingAsCounter() {
    if (!repricingTask || !loopOpen) return;
    setSubmitting(true);
    try {
      const newRound: NegotiationRound = {
        roundNo: allRounds.length + 1,
        party: NegotiationParty.INSURER,
        kind: NegotiationKind.COUNTER,
        versionId,
        askDiscountPct: repricingTask.publishedDiscountPct,
        askPremium: repricingTask.publishedPremium,
        note: `Actuary repriced position — ${repricingTask.publishedNote ?? ''}`,
        by: userName || 'Sales',
        at: new Date().toISOString(),
      };
      await updateRfq(rfqId, { negotiationLog: [...allRounds, newRound] });
      setLoggedRepricingIds((prev) => new Set([...prev, repricingTask.taskId]));
      await refetch();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendCounter() {
    const pct = parseFloat(counterPct);
    if (!pct || pct <= 0 || pct > authCap) return;
    setSubmitting(true);
    try {
      const newRound: NegotiationRound = {
        roundNo: allRounds.length + 1,
        party: NegotiationParty.INSURER,
        kind: NegotiationKind.COUNTER,
        versionId,
        askDiscountPct: pct,
        note: counterNote || undefined,
        by: userName || 'Sales',
        at: new Date().toISOString(),
      };
      await updateRfq(rfqId, { negotiationLog: [...allRounds, newRound] });
      await refetch();
      setCounterPct(''); setCounterNote('');
    } finally {
      setSubmitting(false);
    }
  }

  function handleRequestOverride() {
    raiseEscalation({
      kind: EscalationKind.EXTRA_DISCOUNT,
      rfqId,
      versionId,
      subject: `Override requested for ${latestAsk}% discount on ${activeVersion?.name ?? versionId}`,
      askedPct: latestAsk,
      bufferPct,
      requestedBy: userName || 'Sales',
      requestedAt: new Date().toISOString(),
    });
  }

  function handleReferToActuary() {
    upsertTask({
      taskId: negLocalId(),
      rfqId,
      planId: 'NEG-REPRICE',
      versionId,
      kind: HandoffKind.ACTUARY,
      status: HandoffStatus.REQUESTED,
      reason: `Negotiation repricing — broker asking ${latestAsk}% / ₹${latestBrokerAsk?.askPremium ?? '—'}`,
      note: 'Negotiation repricing referral',
      lives: b.censusSummary?.totalLives ?? 0,
      slaHours: 48,
      requestedAt: new Date().toISOString(),
    });
  }

  const closedAccept = !loopOpen && versionRounds.some((r) => r.kind === NegotiationKind.ACCEPT);

  return (
    <div className="flex flex-col gap-4 p-4 overflow-auto">

      {/* P1 — Version context strip */}
      <div className="rounded-xl border border-border bg-card px-4 py-3 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm font-semibold">{activeVersion?.name ?? versionId}</span>
            {activeVersion && (
              <span className={cn(
                'text-[9px] font-semibold border rounded-full px-1.5 py-0.5 uppercase tracking-wide',
                activeVersion.status === VersionStatus.DRAFT    ? 'bg-slate-100 text-slate-600 border-slate-200' :
                activeVersion.status === VersionStatus.SHARED   ? 'bg-blue-50 text-blue-700 border-blue-200' :
                activeVersion.status === VersionStatus.SELECTED ? 'bg-amber-50 text-amber-700 border-amber-200' :
                activeVersion.status === VersionStatus.FROZEN   ? 'bg-green-50 text-green-700 border-green-200' :
                'bg-muted text-muted-foreground border-border'
              )}>
                {activeVersion.status}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {priceRun
              ? <>Priced premium: <span className="font-semibold text-foreground tabular-nums">{fmtINR(priceRun.finalPremiumInclGst)}</span></>
              : <span className="italic">Not priced yet</span>}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {appetite ? (
            <>
              <span className="text-[10px] font-medium bg-muted border border-border/40 rounded-full px-2 py-0.5">
                {appetite.category} · {appetite.uwAuthorityBand.replace(/_/g, ' ')}
              </span>
              <p className="text-[11px] text-muted-foreground">
                Buffer: <span className="font-semibold text-foreground">{bufferPct}%</span>
                {' · '}UW band: {appetite.uwAuthorityBand}
              </p>
            </>
          ) : (
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5">
              <AlertTriangle className="size-3 text-amber-600 shrink-0" />
              <p className="text-[11px] text-amber-700">No appetite on file — every ask requires escalation</p>
            </div>
          )}
        </div>
      </div>

      {/* P2 — Repricing return banner */}
      {repricingPublished && repricingTask && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-3.5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <p className="text-sm font-semibold text-teal-900">Actuary has published a repriced position</p>
              <div className="flex items-center gap-3 mt-1 text-xs text-teal-700 tabular-nums">
                {repricingTask.publishedPremium != null && <span>Premium: <span className="font-bold">{fmtINR(repricingTask.publishedPremium)}</span></span>}
                {repricingTask.publishedDiscountPct != null && <span>Discount: <span className="font-bold">{repricingTask.publishedDiscountPct}%</span></span>}
              </div>
              {repricingTask.publishedNote && <p className="text-[11px] text-teal-700/70 italic mt-0.5">{repricingTask.publishedNote}</p>}
            </div>
            {loopOpen ? (
              <Button size="sm" variant="outline"
                className="h-7 text-xs border-teal-300 text-teal-700 hover:bg-teal-100 shrink-0"
                disabled={submitting} onClick={handleLogRepricingAsCounter}>
                Log as my counter to the broker
              </Button>
            ) : (
              <p className="text-[11px] text-muted-foreground italic shrink-0">Loop is closed — {closedAccept ? 'Accepted' : 'Declined'}</p>
            )}
          </div>
        </div>
      )}

      {/* P3 — Rounds timeline */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border/40 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Negotiation Log</h3>
          {versionRounds.length > 0 && (
            <span className="text-[10px] text-muted-foreground">{versionRounds.length} round{versionRounds.length !== 1 ? 's' : ''}</span>
          )}
        </div>
        {versionRounds.length === 0 ? (
          <p className="px-4 py-8 text-sm text-muted-foreground italic text-center">No rounds yet — log the broker's first counter below.</p>
        ) : (
          <div className="divide-y divide-border/40">
            {[...versionRounds].sort((a, b) => a.roundNo - b.roundNo).map((r, i) => {
              const isBroker = r.party === NegotiationParty.BROKER;
              const isAccept = r.kind === NegotiationKind.ACCEPT;
              const isDecline = r.kind === NegotiationKind.DECLINE;
              return (
                <div key={r.roundNo} className={cn(
                  'flex gap-3 px-4 py-3',
                  isAccept ? 'bg-green-50/50' : isDecline ? 'bg-red-50/40' : ''
                )}>
                  <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0">
                    <span className="text-[10px] font-bold tabular-nums text-muted-foreground bg-muted border border-border/40 rounded px-1.5 py-0.5">#{i + 1}</span>
                    {i < versionRounds.length - 1 && (
                      <div className={cn('w-px flex-1 min-h-[16px]', isBroker ? 'bg-sky-200' : 'bg-slate-200')} />
                    )}
                  </div>
                  <div className={cn('flex-1 min-w-0', !isBroker && 'flex flex-col items-end text-right')}>
                    <div className={cn('flex items-center gap-1.5 mb-1 flex-wrap', !isBroker && 'justify-end')}>
                      <span className={cn('text-[9px] font-bold border rounded-full px-1.5 py-0.5 uppercase tracking-wide',
                        isBroker ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-slate-50 text-slate-700 border-slate-200')}>
                        {isBroker ? 'Broker' : 'Insurer'}
                      </span>
                      {isAccept && <span className="text-[9px] font-semibold bg-green-50 text-green-700 border border-green-200 rounded-full px-1.5 py-0.5">✓ Aligned</span>}
                      {isDecline && <span className="text-[9px] font-semibold bg-red-50 text-red-700 border border-red-200 rounded-full px-1.5 py-0.5">✗ Declined</span>}
                      {r.kind === NegotiationKind.COUNTER && r.askDiscountPct !== undefined && (
                        <span className={cn('text-xs font-black tabular-nums', isBroker ? 'text-sky-700' : 'text-slate-700')}>
                          {r.askDiscountPct}% discount
                        </span>
                      )}
                      {r.kind === NegotiationKind.COUNTER && r.askPremium !== undefined && (
                        <span className="text-[11px] text-muted-foreground tabular-nums">₹{r.askPremium.toLocaleString('en-IN')}</span>
                      )}
                    </div>
                    {r.note && <p className="text-[11px] text-muted-foreground italic leading-snug mb-1">"{r.note}"</p>}
                    <p className="text-[10px] text-muted-foreground/60">{r.by} · {formatRoundDate(r.at)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* P4 — Log broker counter */}
      {loopOpen ? (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border/40">
            <h3 className="text-sm font-semibold">Log Broker Counter</h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">Record the broker's latest position on this version.</p>
          </div>
          <div className="px-4 py-4 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-medium text-muted-foreground">Broker asking discount %</label>
                <Input type="number" min="0" max="100" step="0.1" placeholder="e.g. 14"
                  value={brokerDiscountPct}
                  onChange={(e) => { setBrokerDiscountPct(e.target.value); setFormError(''); }}
                  className="h-8 text-sm" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-medium text-muted-foreground">Broker's target premium (₹, incl GST)</label>
                <Input type="number" min="0" step="1000" placeholder="e.g. 980000"
                  value={brokerPremium}
                  onChange={(e) => { setBrokerPremium(e.target.value); setFormError(''); }}
                  className="h-8 text-sm" />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-muted-foreground">Note (optional)</label>
              <Textarea placeholder="Competing quote, budget cap, client pressure…"
                value={brokerNote} onChange={(e) => setBrokerNote(e.target.value)}
                className="resize-none text-sm min-h-[64px]" />
            </div>
            {formError && (
              <p className="text-[11px] text-destructive flex items-center gap-1">
                <AlertTriangle className="size-3 shrink-0" /> {formError}
              </p>
            )}
            <div className="flex justify-end">
              <Button size="sm" className="h-8 text-xs" disabled={submitting || (!brokerDiscountPct.trim() && !brokerPremium.trim())}
                onClick={handleLogBrokerCounter}>
                Log counter
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-border/40 bg-muted/20 px-4 py-3.5 flex items-center gap-2 text-sm text-muted-foreground">
          <Info className="size-4 shrink-0 text-muted-foreground/50" />
          Loop is closed — {closedAccept ? 'version aligned ✓' : 'broker declined ✗'}.
        </div>
      )}

      {/* P5 — Headroom read-back */}
      {latestBrokerAsk ? (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border/40">
            <h3 className="text-sm font-semibold">Headroom Analysis</h3>
          </div>
          <div className="px-4 py-4">
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Broker asking</p>
                {latestBrokerAsk.askDiscountPct !== undefined ? (
                  <p className="text-2xl font-black tabular-nums text-sky-700">{latestBrokerAsk.askDiscountPct}%</p>
                ) : (
                  <>
                    <p className="text-2xl font-black tabular-nums text-sky-700">₹{latestBrokerAsk.askPremium?.toLocaleString('en-IN') ?? '—'}</p>
                    <p className="text-[10px] text-muted-foreground">discount % not specified</p>
                  </>
                )}
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Your authority</p>
                <p className="text-2xl font-black tabular-nums text-foreground">{effectiveAuthority}%</p>
                <div className="text-[10px] text-muted-foreground mt-0.5 space-y-0.5">
                  <p>Buffer: {bufferPct}%</p>
                  {approvedOverride && (
                    <p className="text-green-700">+ Override: {approvedOverride.askedPct}% (by {approvedOverride.decidedBy ?? 'supervisor'})</p>
                  )}
                </div>
              </div>
            </div>
            {latestBrokerAsk.askDiscountPct !== undefined && (
              <>
                <div className="mb-3">
                  {(() => {
                    const scale = Math.max(latestAsk, effectiveAuthority, bufferPct) * 1.4 || 1;
                    return (
                      <div className="relative h-3 rounded-full bg-muted overflow-hidden">
                        <div className="absolute left-0 top-0 h-full rounded-l-full bg-green-200" style={{ width: `${Math.min((bufferPct / scale) * 100, 100)}%` }} />
                        <div className="absolute top-0 h-full w-0.5 bg-green-600" style={{ left: `${Math.min((effectiveAuthority / scale) * 100, 100)}%` }} />
                        <div className={cn('absolute top-0 h-full w-0.5', withinAuthority ? 'bg-sky-500' : 'bg-destructive')} style={{ left: `${Math.min((latestAsk / scale) * 100, 100)}%` }} />
                      </div>
                    );
                  })()}
                  <div className="flex justify-between mt-1 text-[9px] text-muted-foreground">
                    <span>0%</span>
                    <span className="text-green-600">Buffer {bufferPct}%</span>
                    <span className={withinAuthority ? 'text-sky-600' : 'text-destructive'}>Ask {latestAsk}%</span>
                  </div>
                </div>
                <div className={cn('rounded-lg px-4 py-3 text-center', withinAuthority ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200')}>
                  {withinAuthority
                    ? <p className="text-sm font-bold text-green-700">✓ Within authority — {effectiveAuthority - latestAsk} points to spare</p>
                    : <p className="text-sm font-bold text-destructive">✗ Over by {latestAsk - effectiveAuthority} points</p>
                  }
                </div>
              </>
            )}
          </div>
        </div>
      ) : loopOpen ? (
        <div className="rounded-xl border border-border/40 bg-muted/10 px-4 py-3.5 text-sm text-muted-foreground italic text-center">
          No broker counter on the table yet — log one above.
        </div>
      ) : null}

      {/* P6 — Response / Escalation */}
      {latestBrokerAsk && loopOpen && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border/40">
            <h3 className="text-sm font-semibold">Your Response</h3>
          </div>
          <div className="px-4 py-4">
            {withinAuthority ? (
              <div className="flex flex-col gap-3">
                <div className="rounded-lg bg-green-50 border border-green-200 px-3 py-2.5">
                  <p className="text-xs font-medium text-green-800">Within your authority — you can counter up to {effectiveAuthority}%</p>
                  {approvedOverride && <p className="text-[11px] text-green-700 mt-0.5">Override active — authority extended to {approvedOverride.askedPct}%</p>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Counter discount % <span className="text-muted-foreground/60">(max {authCap}%)</span>
                    </label>
                    <Input type="number" min="0.1" max={authCap} step="0.1" placeholder={`0–${authCap}`}
                      value={counterPct} onChange={(e) => setCounterPct(e.target.value)} className="h-8 text-sm" />
                    {counterPct && parseFloat(counterPct) > authCap && (
                      <p className="text-[10px] text-destructive">Exceeds your authority cap of {authCap}% — reduce the offer</p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-medium text-muted-foreground">Note (optional)</label>
                    <Input placeholder="Counter rationale…" value={counterNote} onChange={(e) => setCounterNote(e.target.value)} className="h-8 text-sm" />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button size="sm" className="h-8 text-xs"
                    disabled={submitting || !counterPct || parseFloat(counterPct) <= 0 || parseFloat(counterPct) > authCap}
                    onClick={handleSendCounter}>
                    Send counter
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5">
                  <p className="text-xs font-semibold text-amber-800">This ask exceeds your authority by {latestAsk - effectiveAuthority} points</p>
                </div>
                {/* B1 — Supervisor override */}
                <div className="rounded-lg border border-border px-4 py-3.5 flex flex-col gap-2">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5 text-muted-foreground" />
                    <p className="text-xs font-semibold">Request supervisor override</p>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    A supervisor (L4+) can approve responding up to {latestAsk}%. The decision happens on the Sales Cockpit.
                  </p>
                  {(!override || override.status === EscalationStatus.REJECTED) && (
                    <>
                      {override?.status === EscalationStatus.REJECTED && (
                        <p className="text-[11px] text-amber-700 italic">{override.decidedBy}: {override.decisionNote ?? 'Rejected'}</p>
                      )}
                      <Button size="sm" variant="outline" className="h-7 text-xs w-fit" onClick={handleRequestOverride}>
                        Request override ({latestAsk}%)
                      </Button>
                    </>
                  )}
                  {override?.status === EscalationStatus.PENDING && (
                    <div>
                      <p className="text-[11px] text-muted-foreground">Override requested by {override.requestedBy} — awaiting supervisor decision</p>
                      <p className="text-[10px] text-muted-foreground/60 mt-0.5">
                        Requested {new Date(override.requestedAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  )}
                  {override?.status === EscalationStatus.APPROVED && (override.askedPct ?? 0) < latestAsk && (
                    <>
                      <p className="text-[11px] text-amber-700">Override approved at {override.askedPct}% — this ask is {latestAsk}%, which exceeds the grant</p>
                      <Button size="sm" variant="outline" className="h-7 text-xs w-fit" onClick={handleRequestOverride}>
                        Request higher override ({latestAsk}%)
                      </Button>
                    </>
                  )}
                </div>
                {/* B2 — Actuary repricing */}
                <div className="rounded-lg border border-border px-4 py-3.5 flex flex-col gap-2">
                  <div className="flex items-center gap-1.5">
                    <Calculator className="size-3.5 text-muted-foreground" />
                    <p className="text-xs font-semibold">Refer to actuary for repricing</p>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    Ask the actuary to reprice this version. Their published result returns here to log as your counter.
                  </p>
                  {!repricingTask ? (
                    <Button size="sm" variant="outline" className="h-7 text-xs w-fit" onClick={handleReferToActuary}>
                      Refer to actuary for repricing
                    </Button>
                  ) : repricingTask.status === HandoffStatus.PUBLISHED ? (
                    <p className="text-[11px] text-teal-700 font-medium">Actuary has responded — log their position above ↑</p>
                  ) : (
                    <div>
                      <p className="text-[11px] text-muted-foreground">Repricing referral {repricingTask.status.toLowerCase()} — actuary has this version</p>
                      <Button size="sm" variant="outline" className="h-7 text-xs mt-1" disabled>Referral already open</Button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* P7 — Close-out */}
      {loopOpen ? (
        <div className="rounded-xl border border-border bg-card px-4 py-4 flex flex-col gap-3">
          <h3 className="text-sm font-semibold">Close out this negotiation</h3>
          <div className="flex items-center gap-3 flex-wrap">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button size="sm" className="h-8 text-xs gap-1.5"
                      disabled={!canAccept || !latestBrokerAsk || latestAsk > effectiveAuthority}
                      onClick={() => router.push(`/policy/quotes/${rfqId}/${versionId}/negotiation/accept`)}>
                      <CheckCircle2 className="size-3.5" /> Accept &amp; align
                    </Button>
                  </span>
                </TooltipTrigger>
                {!canAccept ? <TooltipContent>{l2Tip}</TooltipContent>
                  : !latestBrokerAsk ? <TooltipContent>No broker position on the table yet</TooltipContent>
                  : latestAsk > effectiveAuthority ? <TooltipContent>Cannot accept — ask exceeds your effective authority ({effectiveAuthority}%). Get an override or refer to actuary.</TooltipContent>
                  : null}
              </Tooltip>
            </TooltipProvider>
            <Button size="sm" variant="outline"
              className="h-8 text-xs gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/5"
              onClick={() => router.push(`/policy/quotes/${rfqId}/${versionId}/negotiation/decline`)}>
              <XCircle className="size-3.5" /> Broker declined — close
            </Button>
          </div>
        </div>
      ) : (
        <div className={cn('rounded-xl border px-4 py-4', closedAccept ? 'border-green-200 bg-green-50/50' : 'border-border/40 bg-muted/10')}>
          {closedAccept ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold text-green-800">✓ Aligned — go to Quote Versions to freeze this version and unlock policy creation</p>
              <Button size="sm" variant="outline" className="h-8 text-xs w-fit border-green-300 text-green-700"
                onClick={() => router.push(`/policy/quotes/${rfqId}`)}>
                Go to Quote Versions →
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Loop closed — broker declined. Reopen by advancing the stage manually.</p>
          )}
        </div>
      )}

    </div>
  );
}

// ── DispatchTimeline ─────────────────────────────────────────────────────────

function DispatchTimeline({ task }: { task: HandoffTask }) {
  const reqMs  = new Date(task.requestedAt).getTime();
  const slaMs  = reqMs + task.slaHours * 3_600_000;
  const pubMs  = task.publishedAt ? new Date(task.publishedAt).getTime() : null;
  const retMs  = task.returnedAt  ? new Date(task.returnedAt).getTime()  : null;
  const staMs  = task.startedAt   ? new Date(task.startedAt).getTime()   : null;
  const doneMs = pubMs ?? retMs;
  const now    = Date.now();

  const withinSla   = doneMs !== null && doneMs - slaMs <= 0;
  const breachedSla = doneMs !== null && doneMs - slaMs > 0;
  const pendingBad  = doneMs === null && now - slaMs > 0;

  type EvtKind = 'dispatch' | 'started' | 'sla' | 'published' | 'returned';
  interface Evt { ms: number; kind: EvtKind; label: string }
  const evts: Evt[] = [
    { ms: reqMs, kind: 'dispatch',  label: 'Dispatched'     },
    ...(staMs ? [{ ms: staMs, kind: 'started'  as const, label: 'In Review'      }] : []),
    { ms: slaMs, kind: 'sla',       label: `SLA ${task.slaHours}h` },
    ...(pubMs  ? [{ ms: pubMs,  kind: 'published' as const, label: 'Rate Published' }] : []),
    ...(retMs  ? [{ ms: retMs,  kind: 'returned'  as const, label: 'Returned'       }] : []),
  ].sort((a, b) => a.ms - b.ms);

  const slaIdx = evts.findIndex(e => e.kind === 'sla');
  const diff   = doneMs !== null ? Math.abs(doneMs - slaMs) : null;
  const diffH  = diff !== null ? Math.round(diff / 3_600_000) : null;

  const fmtTs = (ms: number) => {
    const d = new Date(ms);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
      + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  };

  const dotCls: Partial<Record<EvtKind, string>> = {
    dispatch:  'bg-sky-500',
    started:   'bg-blue-500',
    published: 'bg-teal-500',
    returned:  'bg-red-500',
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Dispatch Timeline</p>
        {diffH !== null && (
          <span className={cn(
            'text-[9px] font-bold px-2 py-0.5 rounded-full border',
            withinSla ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-red-50 border-red-200 text-red-600',
          )}>
            {withinSla ? `✓ ${diffH}h within SLA` : `⚠ ${diffH}h over SLA`}
          </span>
        )}
        {pendingBad && doneMs === null && (
          <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border bg-red-50 border-red-200 text-red-600">⚠ Overdue</span>
        )}
      </div>

      {/* Horizontal dot rail */}
      <div className="relative">
        {/* Segmented connector lines */}
        <div className="absolute top-[6px] left-0 right-0 flex z-0">
          {evts.map((_, i) => {
            if (i === evts.length - 1) return null;
            const segAfterSla = i >= slaIdx;
            return (
              <div key={i} className="flex-1" style={{ margin: '0 7px' }}>
                <div className={cn('h-px w-full', segAfterSla && (breachedSla || pendingBad) ? 'bg-red-300' : 'bg-border/60')} />
              </div>
            );
          })}
        </div>

        {/* Dots + labels */}
        <div className="relative z-10 flex items-start">
          {evts.map((evt, i) => {
            const afterSla = i > slaIdx;
            if (evt.kind === 'sla') {
              const slaBad = breachedSla || pendingBad;
              return (
                <div key={i} className="flex flex-col items-center flex-1 min-w-0">
                  <div className={cn(
                    'size-3 rotate-45 border shrink-0 mb-1',
                    slaBad ? 'bg-red-400 border-red-500' : withinSla ? 'bg-emerald-400 border-emerald-500' : 'bg-muted-foreground/30 border-border',
                  )} />
                  <p className={cn(
                    'text-[9px] font-bold text-center leading-tight uppercase tracking-wide',
                    slaBad ? 'text-red-600' : withinSla ? 'text-emerald-600' : 'text-muted-foreground',
                  )}>{evt.label}</p>
                  <p className="text-[9px] text-muted-foreground text-center leading-tight mt-0.5 tabular-nums">{fmtTs(evt.ms)}</p>
                </div>
              );
            }
            return (
              <div key={i} className="flex flex-col items-center flex-1 min-w-0">
                <span className={cn(
                  'size-3.5 rounded-full border-2 border-background shrink-0 shadow-sm mb-1',
                  afterSla && !withinSla ? 'bg-amber-500' : (dotCls[evt.kind] ?? 'bg-muted-foreground/30'),
                )} />
                <p className={cn('text-[10px] font-semibold text-center leading-tight', afterSla && !withinSla ? 'text-amber-700' : 'text-foreground')}>{evt.label}</p>
                <p className="text-[9px] text-muted-foreground text-center leading-tight mt-0.5 tabular-nums">{fmtTs(evt.ms)}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── PricingTabContent (plan-centric: left = plans, right = round chips + detail) ──

function PricingTabContent({ rfqId, versionId }: { rfqId: string; versionId: string }) {
  const { bundle }                     = useRfqBundle();
  const { upsertTask, getTasksForRfq } = useHandoffStore();
  const [selectedPlanId,   setSelectedPlanId]   = useState<string | null>(null);
  const [selectedRoundId,  setSelectedRoundId]  = useState<string | null>(null);
  const [showDispatchForm, setShowDispatchForm] = useState(false);
  const [dispatchNote,     setDispatchNote]     = useState('');
  const [submitting,       setSubmitting]       = useState(false);
  const hasSeedRef = useRef(false);

  // Seed mock rounds (idempotent — same guard as DispatchTabContent)
  useEffect(() => {
    if (hasSeedRef.current || !bundle) return;
    const plans = bundle.plans.filter(p => p.quoteVersionId === versionId);
    if (plans.length === 0) return;
    const existing = getTasksForRfq(rfqId).filter(
      t => t.versionId === versionId && t.kind === HandoffKind.ACTUARY,
    );
    if (existing.length > 0) { hasSeedRef.current = true; return; }
    hasSeedRef.current = true;
    const now = new Date();
    const p1  = plans[0];
    const p2  = plans[1] ?? null;
    const r1  = 'RND-BATCH-001';
    upsertTask({ taskId: `seed-${versionId}-p1`, rfqId, planId: p1.planId, versionId, roundId: r1, kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'New group business — standard actuarial pricing required', lives: 250, slaHours: 48, requestedAt: new Date(now.getTime() - 72 * 3600000).toISOString(), startedAt: new Date(now.getTime() - 60 * 3600000).toISOString(), publishedAt: new Date(now.getTime() - 12 * 3600000).toISOString(), publishedPremium: 4820000, publishedDiscountPct: 12, publishedNote: 'Standard pricing applied. LR model at 68%. Recommend acceptance.' });
    if (p2) {
      upsertTask({ taskId: `seed-${versionId}-p2`, rfqId, planId: p2.planId, versionId, roundId: r1, kind: HandoffKind.ACTUARY, status: HandoffStatus.RETURNED, reason: 'Comprehensive cover — requires detailed LR analysis', lives: 250, slaHours: 48, requestedAt: new Date(now.getTime() - 72 * 3600000).toISOString(), startedAt: new Date(now.getTime() - 60 * 3600000).toISOString(), returnedAt: new Date(now.getTime() - 24 * 3600000).toISOString(), returnNote: 'Insufficient claims data for this plan structure. Re-submit with updated member data.' });
      const r2 = 'RND-IND-002';
      upsertTask({ taskId: `seed-${versionId}-p3`, rfqId, planId: p2.planId, versionId, roundId: r2, kind: HandoffKind.ACTUARY, status: HandoffStatus.REQUESTED, reason: 'MPH profile now saved. Re-dispatching for pricing.', lives: 250, slaHours: 48, requestedAt: new Date(now.getTime() - 2 * 3600000).toISOString() });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle]);

  if (!bundle) return null;

  const activeVersion = bundle.quoteVersions.find(v => v.id === versionId) ?? null;
  const isFrozen      = activeVersion?.status === VersionStatus.FROZEN;
  const scopedPlans   = bundle.plans.filter(p => p.quoteVersionId === versionId);
  const actuaryTasks  = getTasksForRfq(rfqId).filter(
    t => t.versionId === versionId && t.kind === HandoffKind.ACTUARY,
  );

  // ── Derive all rounds ────────────────────────────────────────────────────
  interface PRound {
    roundId: string; dispatchedAt: string; planIds: string[];
    kind: 'BATCH' | 'INDIVIDUAL' | 'AUTO'; overallStatus: 'IN_FLIGHT' | 'ALL_RESOLVED';
  }
  const tasksByRound = actuaryTasks.reduce<Record<string, HandoffTask[]>>((acc, t) => {
    const rid = t.roundId ?? t.taskId;
    acc[rid] = acc[rid] ? [...acc[rid], t] : [t];
    return acc;
  }, {});
  const allRounds: PRound[] = Object.values(tasksByRound).map(tasks => {
    const dispatchedAt = tasks.reduce((min, t) => t.requestedAt < min ? t.requestedAt : min, tasks[0].requestedAt);
    const allResolved  = tasks.every(t => {
      const plan = scopedPlans.find(p => p.planId === t.planId);
      return (t.status === HandoffStatus.PUBLISHED || t.status === HandoffStatus.RETURNED ||
        plan?.handoffStatus === PlanHandoffStatus.PRICED || plan?.handoffStatus === PlanHandoffStatus.RETURNED);
    });
    return { roundId: tasks[0].roundId ?? tasks[0].taskId, dispatchedAt, planIds: tasks.map(t => t.planId), kind: tasks.length > 1 ? 'BATCH' : 'INDIVIDUAL', overallStatus: allResolved ? 'ALL_RESOLVED' : 'IN_FLIGHT' } as PRound;
  });

  // Synthesise AUTO rounds for plans with actuarial rate-card data but no dispatch task
  const autoRounds: PRound[] = scopedPlans.flatMap(plan => {
    const rc = bundle.actuaryPricing?.rateCards?.[versionId]?.[plan.planId] ?? null;
    if (!rc) return [];
    if (allRounds.some(r => r.planIds.includes(plan.planId))) return [];
    return [{ roundId: rc.roundId, dispatchedAt: rc.pricedAt, planIds: [plan.planId], kind: 'AUTO' as const, overallStatus: 'ALL_RESOLVED' as const }];
  });
  const allRoundsInc: PRound[] = [...allRounds, ...autoRounds];

  // Stable chronological R-numbers: oldest round = R1 (includes auto rounds)
  const roundNumberMap = new Map(
    [...allRoundsInc].sort((a, b) => a.dispatchedAt.localeCompare(b.dispatchedAt)).map((r, i) => [r.roundId, i + 1]),
  );

  // ── Selection ───────────────────────────────────────────────────────────
  const effectivePlanId = selectedPlanId ?? scopedPlans[0]?.planId ?? null;
  const selectedPlan    = scopedPlans.find(p => p.planId === effectivePlanId) ?? null;

  // Rounds containing the selected plan — displayed DESC (latest first, highest R-number shown first)
  const planRounds = allRoundsInc
    .filter(r => effectivePlanId ? r.planIds.includes(effectivePlanId) : false)
    .sort((a, b) => b.dispatchedAt.localeCompare(a.dispatchedAt));

  // Default selection = latest round for this plan
  const effectiveRoundId = (selectedRoundId && planRounds.some(r => r.roundId === selectedRoundId))
    ? selectedRoundId
    : planRounds[0]?.roundId ?? null;

  // Plan-local round numbers: oldest dispatch for THIS plan = R1, newest = Rn
  const planLocalRoundMap = new Map(
    [...planRounds].sort((a, b) => a.dispatchedAt.localeCompare(b.dispatchedAt)).map((r, i) => [r.roundId, i + 1]),
  );

  const roundTasks   = actuaryTasks.filter(t => (t.roundId ?? t.taskId) === effectiveRoundId);
  const selectedTask = roundTasks.find(t => t.planId === effectivePlanId) ?? null;

  // ── Display status ───────────────────────────────────────────────────────
  type PDisplayStatus = 'DRAFT' | 'REQUESTED' | 'IN_PROGRESS' | 'PUBLISHED' | 'RETURNED' | 'PRICED';
  function getPDisplayStatus(plan: Plan | null, task: HandoffTask | null): PDisplayStatus {
    if (task) {
      if (task.status === HandoffStatus.IN_PROGRESS) return 'IN_PROGRESS';
      if (task.status === HandoffStatus.PUBLISHED) return plan?.handoffStatus === PlanHandoffStatus.PRICED ? 'PRICED' : 'PUBLISHED';
      if (task.status === HandoffStatus.RETURNED)  return 'RETURNED';
      return 'REQUESTED';
    }
    if (!plan) return 'DRAFT';
    if (plan.handoffStatus === PlanHandoffStatus.PRICED)            return 'PRICED';
    if (plan.handoffStatus === PlanHandoffStatus.RETURNED)          return 'RETURNED';
    if (plan.handoffStatus === PlanHandoffStatus.PRICING_REQUESTED) return 'REQUESTED';
    return 'DRAFT';
  }
  const displayStatus = getPDisplayStatus(selectedPlan, selectedTask);

  const slaDue     = selectedTask ? new Date(new Date(selectedTask.requestedAt).getTime() + selectedTask.slaHours * 3600000) : null;
  const slaOverdue = slaDue ? (new Date() > slaDue && displayStatus !== 'PUBLISHED' && displayStatus !== 'PRICED') : false;

  function pRelTime(iso: string): string {
    const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
    if (h < 1)  return 'just now';
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    return d < 7 ? `${d}d ago` : formatDate(iso);
  }

  // ── Action handlers ──────────────────────────────────────────────────────
  async function pHandleDispatch() {
    if (!selectedPlan) return;
    setSubmitting(true);
    try {
      const roundId = `RND-${Date.now().toString(36).toUpperCase()}`;
      const task: HandoffTask = { taskId: `ho-${versionId.slice(-6)}-${selectedPlan.planId}-${Date.now()}`, rfqId, planId: selectedPlan.planId, versionId, roundId, kind: HandoffKind.ACTUARY, status: HandoffStatus.REQUESTED, reason: dispatchNote.trim() || 'Standard actuarial pricing request', lives: 0, slaHours: 48, requestedAt: new Date().toISOString() };
      upsertTask(task);
      setSelectedRoundId(roundId);
      await updatePlan(rfqId, selectedPlan.planId, { handoffStatus: PlanHandoffStatus.PRICING_REQUESTED }).catch(() => {});
      setShowDispatchForm(false);
      setDispatchNote('');
    } finally { setSubmitting(false); }
  }
  async function pHandleAccept()     { if (!selectedPlan) return; await updatePlan(rfqId, selectedPlan.planId, { handoffStatus: PlanHandoffStatus.PRICED }).catch(() => {}); }
  async function pHandleCancel()     { if (!selectedPlan) return; await updatePlan(rfqId, selectedPlan.planId, { handoffStatus: PlanHandoffStatus.DRAFT }).catch(() => {}); }
  async function pHandleRedispatch() { if (!selectedPlan) return; await updatePlan(rfqId, selectedPlan.planId, { handoffStatus: PlanHandoffStatus.DRAFT }).catch(() => {}); setShowDispatchForm(true); }

  if (scopedPlans.length === 0) {
    return (
      <div className="flex flex-col gap-3 p-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-3.5 text-amber-500 shrink-0" />
            <p className="text-[11px] font-semibold text-amber-800 tracking-wide flex-1">
              1 required field missing — actuary pricing can&apos;t be dispatched
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span title="Add plans in the Plans tab first" className="inline-flex items-center gap-1.5 rounded-full bg-white border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 cursor-default">
              <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
              Plans
            </span>
          </div>
        </div>
      </div>
    );
  }

  const unpricedCount = scopedPlans.filter((p) => p.handoffStatus !== PlanHandoffStatus.PRICED).length;

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">

      {/* ── Left: plans list ─────────────────────────────────────────── */}
      <div className="w-80 shrink-0 border-r border-border/40 flex flex-col overflow-hidden">
        {/* Missing data ribbon — shown at top when plans aren't all priced */}
        {unpricedCount > 0 && (
          <div className="mx-3 mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 flex flex-col gap-1.5 shrink-0">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-3 text-amber-500 shrink-0" />
              <p className="text-[10px] font-semibold text-amber-800 tracking-wide leading-snug flex-1">
                {unpricedCount} plan{unpricedCount !== 1 ? 's' : ''} unpriced — version can&apos;t be submitted
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-amber-200 px-2 py-0.5 text-[10px] font-medium text-amber-700 cursor-default">
                <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
                Pricing
              </span>
            </div>
          </div>
        )}
        {/* Plans subtitle row — py-2 + inner py-1.5 matches chip row height */}
        <div className="px-4 py-2 shrink-0 border-b border-border/40 flex items-center">
          <div className="py-1.5 min-w-0">
            <h3 className="text-sm font-semibold text-foreground leading-tight">Plans</h3>
            <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">
              {scopedPlans.length} plan{scopedPlans.length !== 1 ? 's' : ''} on this version
            </p>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3">
          {scopedPlans.map((plan) => {
            const isSelected  = plan.planId === effectivePlanId;
            const pRoundCount = allRoundsInc.filter(r => r.planIds.includes(plan.planId)).length;
            const sl = plan.handoffStatus === PlanHandoffStatus.PRICED
              ? { text: 'Priced',       cls: 'text-green-700 bg-green-50 border-green-200' }
              : plan.handoffStatus === PlanHandoffStatus.RETURNED
              ? { text: 'Returned',     cls: 'text-red-600 bg-red-50 border-red-200' }
              : plan.handoffStatus === PlanHandoffStatus.PRICING_REQUESTED
              ? { text: 'Pricing Req.', cls: 'text-amber-600 bg-amber-50 border-amber-200' }
              : plan.handoffStatus === PlanHandoffStatus.UW_REFERRED
              ? { text: 'With UW',      cls: 'text-orange-600 bg-orange-50 border-orange-200' }
              : { text: 'Draft',        cls: 'text-slate-500 bg-slate-50 border-slate-200' };
            return (
              <button
                key={plan.planId}
                onClick={() => { setSelectedPlanId(plan.planId); setSelectedRoundId(null); setShowDispatchForm(false); setDispatchNote(''); }}
                className={cn(
                  'w-full text-left rounded-xl border overflow-hidden flex flex-col transition-all shrink-0',
                  isSelected ? 'bg-muted border-border' : 'border-border/40 hover:bg-muted/50 hover:border-border/40',
                )}
              >
                <div className="px-4 pt-3.5 pb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      {plan.planNumber && <span className="text-[10px] font-mono text-muted-foreground">{plan.planNumber}</span>}
                      {plan.productCode && <span className="text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted border border-border/40 text-muted-foreground">{plan.productCode}</span>}
                    </div>
                    <p className="text-sm font-semibold text-foreground leading-snug line-clamp-2">{plan.name || plan.planId}</p>
                    <p className="text-[10px] text-muted-foreground mt-1.5">{pRoundCount} round{pRoundCount !== 1 ? 's' : ''}</p>
                  </div>
                  <span className={cn('text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 mt-0.5', sl.cls)}>{sl.text}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Right: round chips + detail ───────────────────────────────────── */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">

        {/* Round selector — DESC order (latest = highest R-number rendered first) */}
        <div className="px-4 py-2 border-b border-border/40 shrink-0 flex items-center justify-between gap-2 min-h-[46px]">
          {/* Chips */}
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            {planRounds.length === 0 ? (
              <p className="text-[11px] text-muted-foreground italic py-1">No rounds dispatched for this plan yet</p>
            ) : (
              planRounds.map((round) => {
                const roundNo   = planLocalRoundMap.get(round.roundId) ?? 1;
                const isSel     = round.roundId === effectiveRoundId;
                const rTask     = actuaryTasks.find(t => t.planId === effectivePlanId && (t.roundId ?? t.taskId) === round.roundId) ?? null;
                const rSt       = getPDisplayStatus(selectedPlan, rTask);
                const stLabel: Record<string, { text: string; cls: string }> = {
                  DRAFT:       { text: 'Draft',       cls: 'text-slate-400' },
                  REQUESTED:   { text: 'Queued',      cls: 'text-blue-500' },
                  IN_PROGRESS: { text: 'In Progress', cls: 'text-sky-600' },
                  PUBLISHED:   { text: 'Published',   cls: 'text-teal-600' },
                  RETURNED:    { text: 'Returned',    cls: 'text-red-500' },
                  PRICED:      { text: 'Priced',      cls: 'text-green-600' },
                };
                const sl = stLabel[rSt];
                return (
                  <button
                    key={round.roundId}
                    onClick={() => setSelectedRoundId(round.roundId)}
                    className={cn(
                      'w-[88px] shrink-0 flex flex-col items-start px-3 py-1.5 rounded-md border transition-all',
                      isSel
                        ? 'bg-muted border-border text-foreground'
                        : 'border-border/40 text-muted-foreground hover:bg-muted/50 hover:border-border/40',
                    )}
                  >
                    <span className="text-xs font-bold leading-tight">R{roundNo}</span>
                    <span className={cn('mt-0.5 text-[9px] font-semibold leading-tight whitespace-nowrap px-1.5 py-0.5 rounded border', sl.cls)}>{sl.text}</span>
                  </button>
                );
              })
            )}
          </div>
          {/* Contextual actions */}
          {!isFrozen && selectedPlan && (
            <div className="flex items-center gap-1.5 shrink-0">
              {displayStatus === 'DRAFT' && !showDispatchForm && (
                <Button size="sm" className="h-7 text-[11px] gap-1 px-2.5" onClick={() => setShowDispatchForm(true)}>
                  <Send className="size-3" /> Dispatch
                </Button>
              )}
              {(displayStatus === 'REQUESTED' || displayStatus === 'IN_PROGRESS') && (
                <Button size="sm" variant="outline" className="h-7 text-[11px] px-2.5" onClick={pHandleCancel}>
                  Cancel
                </Button>
              )}
              {displayStatus === 'PUBLISHED' && (
                <>
                  <Button size="sm" className="h-7 text-[11px] gap-1 px-2.5 bg-teal-600 hover:bg-teal-700 text-white" onClick={pHandleAccept}>
                    <CheckCircle2 className="size-3" /> Accept
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1 px-2.5" onClick={pHandleRedispatch}>
                    <RotateCcw className="size-3" /> Re-dispatch
                  </Button>
                </>
              )}
              {displayStatus === 'RETURNED' && (
                <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1 px-2.5" onClick={pHandleRedispatch}>
                  <RotateCcw className="size-3" /> Re-dispatch
                </Button>
              )}
              {displayStatus === 'PRICED' && (
                <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1 px-2.5" onClick={pHandleRedispatch}>
                  <RotateCcw className="size-3" /> Re-open for revision
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Detail panel */}
        {selectedPlan ? (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="flex flex-col">

              <div className="p-5 flex flex-col gap-6">

                {selectedTask && (() => {
                  const estimatedPremium = bundle.actuaryPricing?.byVersion?.[versionId]?.byPlan?.[effectivePlanId ?? '']?.premium ?? null;
                  const discPct = bundle.actuaryPricing?.byVersion?.[versionId]?.byPlan?.[effectivePlanId ?? '']?.effectiveDiscountPct ?? null;
                  const benefits = selectedPlan?.benefits ?? [];
                  const BenefitPills = benefits.length > 0 ? (
                    <div className="pt-3 border-t border-border/30">
                      <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground/60 mb-1.5">Benefits</p>
                      <div className="flex flex-wrap gap-1">
                        {benefits.map(b => (
                          <span key={b} className="text-[9px] font-medium px-1.5 py-0.5 rounded border border-border/50 bg-transparent text-muted-foreground">{b}</span>
                        ))}
                      </div>
                    </div>
                  ) : null;
                  const AcceptedBenefitPills = BenefitPills;
                  const ProposedBenefitPills = BenefitPills;
                  const hasActuaryPremium = selectedTask.publishedPremium != null;
                  const showSideBySide = displayStatus !== 'IN_PROGRESS' && displayStatus !== 'RETURNED';

                  // Left card: status-specific
                  const LeftCard = (() => {
                    if (hasActuaryPremium) {
                      // PUBLISHED or PRICED
                      return (
                        <div className={cn(
                          'flex-1 rounded-2xl border overflow-hidden',
                          displayStatus === 'PRICED' ? 'border-border bg-muted' : 'border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50/50',
                        )}>
                          <div className="px-5 pt-4 pb-5 flex flex-col h-full">
                            <div className="flex items-start justify-between gap-2">
                              <p className={cn('text-[9px] font-black uppercase tracking-[0.12em]',
                                displayStatus === 'PRICED' ? 'text-green-700' : 'text-teal-600',
                              )}>
                                {displayStatus === 'PRICED' ? 'Accepted Premium' : 'Proposed Premium'}
                              </p>
                              {selectedTask.publishedAt && (
                                <p className="text-[9px] text-muted-foreground/60 shrink-0 tabular-nums">{formatDate(selectedTask.publishedAt)}</p>
                              )}
                            </div>
                            <p className={cn('text-[32px] font-black tabular-nums leading-none tracking-tight mt-1',
                              displayStatus === 'PRICED' ? 'text-green-800' : 'text-teal-900',
                            )}>
                              {fmtINR(selectedTask.publishedPremium!)}
                            </p>
                            {selectedTask.publishedDiscountPct != null && selectedTask.publishedDiscountPct > 0 && (
                              <div className="mt-2 self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted border border-transparent">
                                <span className="text-[10px] font-bold text-muted-foreground tabular-nums">{selectedTask.publishedDiscountPct}% Discount</span>
                              </div>
                            )}
                            {selectedTask.publishedNote ? (
                              <div className="mt-4 flex-1 flex items-center">
                                <blockquote className="pl-3 border-l-2 border-border/30 text-[12px] font-semibold text-foreground/70 italic leading-relaxed">
                                  "{selectedTask.publishedNote}"
                                </blockquote>
                              </div>
                            ) : <div className="flex-1" />}
                            {benefits.length > 0 && <div className="mt-4">{AcceptedBenefitPills}</div>}
                          </div>
                        </div>
                      );
                    }
                    if (displayStatus === 'RETURNED') {
                      return (
                        <div className="flex-1 rounded-2xl border border-red-200 bg-gradient-to-br from-red-50 to-rose-50/50 overflow-hidden">
                          <div className="px-5 pt-4 pb-5 flex flex-col h-full">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-[9px] font-black uppercase tracking-[0.12em] text-red-600">Returned</p>
                              {selectedTask.returnedAt && (
                                <p className="text-[9px] text-muted-foreground/60 shrink-0 tabular-nums">{formatDate(selectedTask.returnedAt)}</p>
                              )}
                            </div>
                            <p className="text-[32px] font-black leading-none tracking-tight mt-1 text-red-700">—</p>
                            {selectedTask.returnNote ? (
                              <div className="mt-4 flex-1 flex items-center">
                                <blockquote className="pl-3 border-l-2 border-red-300 text-[12px] font-semibold text-red-900/80 italic leading-relaxed">
                                  "{selectedTask.returnNote}"
                                </blockquote>
                              </div>
                            ) : <div className="flex-1" />}
                          </div>
                        </div>
                      );
                    }
                    if (displayStatus === 'IN_PROGRESS' || displayStatus === 'REQUESTED') {
                      return (
                        <div className="flex-1 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/60 to-yellow-50/30 overflow-hidden">
                          <div className="px-5 pt-4 pb-5 flex flex-col h-full">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-[9px] font-black uppercase tracking-[0.12em] text-amber-600">
                                {displayStatus === 'IN_PROGRESS' ? 'In Review' : 'Awaiting Pricing'}
                              </p>
                              {selectedTask.requestedAt && (
                                <p className="text-[9px] text-muted-foreground/60 shrink-0 tabular-nums">{formatDate(selectedTask.requestedAt)}</p>
                              )}
                            </div>
                            <p className="text-[32px] font-black leading-none tracking-tight mt-1 text-amber-700/40">—</p>
                            <div className="mt-4 flex-1 flex flex-col justify-center gap-2">
                              {displayStatus === 'IN_PROGRESS' && (
                                <div className="flex items-center gap-2">
                                  <span className="size-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                                  <p className="text-[11px] font-semibold text-amber-800">Actuary is actively reviewing</p>
                                </div>
                              )}
                              <p className="text-[11px] text-amber-700/70 leading-snug">
                                Rate card will be available once actuary publishes pricing.
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  })();

                  return (
                    <div className={cn('flex gap-3 items-stretch', showSideBySide ? 'flex-row' : 'flex-col')}>
                      {LeftCard}
                      {/* Estimated (proposed at dispatch) card — always shown */}
                      <div className={cn(
                        'flex-1 rounded-2xl border overflow-hidden',
                        (displayStatus === 'IN_PROGRESS' || displayStatus === 'RETURNED') ? 'border-border bg-muted' : 'border-border/40 bg-card',
                      )}>
                        <div className="px-5 pt-4 pb-5 flex flex-col h-full">
                          <div className="flex items-start justify-between gap-2">
                            <p className={cn('text-[9px] font-black uppercase tracking-[0.12em]', displayStatus === 'PRICED' ? 'text-muted-foreground' : 'text-foreground/60')}>
                              {hasActuaryPremium ? 'Proposed Premium' : 'Est. Premium'}
                            </p>
                            {selectedTask.requestedAt && (
                              <p className="text-[9px] text-muted-foreground/60 shrink-0 tabular-nums">{formatDate(selectedTask.requestedAt)}</p>
                            )}
                          </div>
                          {estimatedPremium != null ? (
                            <>
                              <p className={cn('text-[32px] font-black tabular-nums leading-none tracking-tight mt-1', displayStatus === 'PRICED' ? 'text-muted-foreground' : 'text-foreground')}>
                                {fmtINR(estimatedPremium)}
                              </p>
                              {discPct != null && discPct > 0 && (
                                <div className="mt-2 self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border/60 bg-transparent">
                                  <span className={cn('text-[10px] font-bold tabular-nums', displayStatus === 'PRICED' ? 'text-muted-foreground' : 'text-foreground/70')}>Est. {discPct}% Discount</span>
                                </div>
                              )}
                            </>
                          ) : (
                            <p className="text-[32px] font-black leading-none tracking-tight mt-1 text-muted-foreground/25">—</p>
                          )}
                          {selectedTask.reason ? (
                            <div className="mt-4 flex-1 flex items-center">
                              <blockquote className={cn('pl-3 border-l-2 border-border/40 text-[12px] font-semibold italic leading-relaxed', displayStatus === 'PRICED' ? 'text-muted-foreground' : 'text-foreground/70')}>
                                "{selectedTask.reason}"
                              </blockquote>
                            </div>
                          ) : <div className="flex-1" />}
                          {benefits.length > 0 && <div className="mt-4">{ProposedBenefitPills}</div>}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* ── Actions ───────────────────────────────────────────── */}
                {!isFrozen && displayStatus !== 'PRICED' && (
                  <div>
                    {displayStatus === 'DRAFT' && !showDispatchForm && (
                      <Button size="sm" className="h-9 text-xs gap-2 w-full" onClick={() => setShowDispatchForm(true)}>
                        <Send className="size-3.5" /> Dispatch to Actuary
                      </Button>
                    )}
                    {displayStatus === 'DRAFT' && showDispatchForm && (
                      <div className="flex flex-col gap-2.5 p-4 rounded-xl border bg-muted/20">
                        <p className="text-[11px] font-semibold text-foreground">Dispatch note <span className="text-muted-foreground font-normal">(optional)</span></p>
                        <Textarea value={dispatchNote} onChange={e => setDispatchNote(e.target.value)} placeholder="Reason / notes for actuary…" className="text-xs resize-none h-[68px]" />
                        <div className="flex gap-2">
                          <Button size="sm" className="h-8 text-xs gap-1.5 flex-1" onClick={pHandleDispatch} disabled={submitting}>
                            <Send className="size-3" /> {submitting ? 'Dispatching…' : 'Confirm Dispatch'}
                          </Button>
                          <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => { setShowDispatchForm(false); setDispatchNote(''); }}>Cancel</Button>
                        </div>
                      </div>
                    )}
                    {displayStatus === 'REQUESTED' && (
                      <div className="flex items-center justify-between gap-3 p-4 rounded-xl border bg-amber-50/50 border-amber-100">
                        <div className="flex items-center gap-2 min-w-0">
                          <Clock className="size-3.5 text-amber-500 shrink-0 animate-pulse" />
                          <p className="text-[11px] text-amber-800 truncate">Queued with actuarial desk</p>
                        </div>
                        <Button size="sm" variant="outline" className="h-7 text-xs shrink-0" onClick={pHandleCancel}>Cancel</Button>
                      </div>
                    )}
                    {displayStatus === 'PUBLISHED' && (
                      <div className="flex gap-2">
                        <Button size="sm" className="h-9 text-xs gap-1.5 flex-1 bg-teal-600 hover:bg-teal-700 text-white" onClick={pHandleAccept}>
                          <CheckCircle2 className="size-3.5" /> Accept Pricing
                        </Button>
                        <Button size="sm" variant="outline" className="h-9 text-xs gap-1.5" onClick={pHandleRedispatch}>
                          <RotateCcw className="size-3.5" /> Re-dispatch
                        </Button>
                      </div>
                    )}
                  </div>
                )}
                {/* ── Dispatch timeline ─────────────────────────────────── */}
                {selectedTask && <DispatchTimeline task={selectedTask} />}
                {/* ── Rate card ─────────────────────────────────────────── */}
                {(displayStatus === 'PUBLISHED' || displayStatus === 'PRICED') && (() => {
                  const rcResult = bundle.actuaryPricing?.rateCards?.[versionId]?.[effectivePlanId ?? ''] ?? null;
                  if (!rcResult || rcResult.roundId !== effectiveRoundId) {
                    return <p className="text-[11px] text-muted-foreground italic">No pricing result for this round.</p>;
                  }
                  return <RateCardSection result={rcResult} rfqId={rfqId} />;
                })()}
                {(displayStatus === 'REQUESTED' || displayStatus === 'IN_PROGRESS') && (
                  <p className="text-[11px] text-muted-foreground italic">Rate card will be available once actuary publishes pricing.</p>
                )}
                {bundle.mphAppetite && (() => {
                  const max = bundle.mphAppetite.maxDiscountPct;
                  const actual = selectedTask?.publishedDiscountPct ?? bundle.actuaryPricing?.byVersion?.[versionId]?.byPlan?.[effectivePlanId ?? '']?.effectiveDiscountPct ?? 0;
                  const actualPct = Math.min((actual / max) * 100, 100);
                  const overConsumed = actual > max;
                  const remaining = Math.max(max - actual, 0);
                  return (
                    <div className="rounded-xl border border-border/40 bg-muted/20 overflow-hidden">
                      {/* Header row */}
                      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/30">
                        <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">MPH Appetite</p>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border bg-background border-border/40 text-muted-foreground">{bundle.mphAppetite.category}</span>
                          <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border bg-background border-border/40 text-muted-foreground">{bundle.mphAppetite.uwAuthorityBand}</span>
                          {bundle.mphAppetite.preapprovedCardRef && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border bg-emerald-50 border-emerald-200 text-emerald-700">{bundle.mphAppetite.preapprovedCardRef}</span>
                          )}
                        </div>
                      </div>
                      {/* Stats + gauge */}
                      <div className="px-4 py-3 flex flex-col gap-2.5">
                        {/* 3-col stat strip */}
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <p className="text-[9px] text-muted-foreground/60 mb-0.5">Max Discount</p>
                            <p className="text-sm font-bold text-foreground tabular-nums">{max}%</p>
                          </div>
                          <div>
                            <p className="text-[9px] text-muted-foreground/60 mb-0.5">Used</p>
                            <p className={cn('text-sm font-bold tabular-nums', overConsumed ? 'text-red-600' : actual > 0 ? 'text-foreground' : 'text-muted-foreground/40')}>
                              {actual > 0 ? `${actual}%` : '—'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[9px] text-muted-foreground/60 mb-0.5">Remaining</p>
                            <p className={cn('text-sm font-bold tabular-nums', overConsumed ? 'text-red-600' : 'text-emerald-600')}>
                              {overConsumed ? 'Over limit' : `${remaining}%`}
                            </p>
                          </div>
                        </div>
                        {/* Gauge track */}
                        <div className="relative h-1.5 rounded-full bg-border/30">
                          <div className="absolute right-0 top-[-2px] bottom-[-2px] w-0.5 bg-border/50 rounded-full" />
                          {actual > 0 && (
                            <div
                              className={cn('absolute left-0 top-0 h-full rounded-full transition-all duration-500', overConsumed ? 'bg-red-500' : 'bg-gradient-to-r from-emerald-400 to-green-500')}
                              style={{ width: `${Math.min(actualPct, 100)}%` }}
                            />
                          )}
                        </div>
                        {overConsumed && (
                          <p className="text-[9px] text-red-600 font-semibold">Exceeds MPH authority — override required</p>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* ── Previous rounds ───────────────────────────────────── */}
                {planRounds.length > 1 && (() => {
                  const currentIdx   = planLocalRoundMap.get(effectiveRoundId ?? '') ?? planRounds.length;
                  const olderRounds  = [...planRounds]
                    .sort((a, b) => a.dispatchedAt.localeCompare(b.dispatchedAt))
                    .filter((_, i) => i + 1 < currentIdx);
                  if (olderRounds.length === 0) return null;
                  return (
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-3">Previous Rounds</p>
                      <div className="flex flex-col gap-2">
                        {olderRounds.map((round) => {
                          const rNo    = planLocalRoundMap.get(round.roundId) ?? 0;
                          const rTask  = actuaryTasks.find(t => (t.roundId ?? t.taskId) === round.roundId && t.planId === effectivePlanId);
                          const rSt    = rTask
                            ? rTask.status === HandoffStatus.RETURNED   ? { label: 'Returned',  cls: 'bg-red-50 border-red-200 text-red-700' }
                            : rTask.status === HandoffStatus.PUBLISHED  ? { label: 'Published', cls: 'bg-teal-50 border-teal-200 text-teal-700' }
                            : rTask.status === HandoffStatus.IN_PROGRESS? { label: 'In review', cls: 'bg-sky-50 border-sky-200 text-sky-700' }
                            :                                             { label: 'Requested', cls: 'bg-amber-50 border-amber-200 text-amber-700' }
                            : round.kind === 'AUTO'
                            ? { label: 'Auto', cls: 'bg-violet-50 border-violet-200 text-violet-700' }
                            : { label: 'Unknown', cls: 'bg-muted border-border text-muted-foreground' };
                          return (
                            <button
                              key={round.roundId}
                              onClick={() => setSelectedRoundId(round.roundId)}
                              className="w-full text-left rounded-xl border border-border/50 bg-muted/20 px-4 py-2.5 flex items-center gap-3 hover:bg-muted/40 transition-colors"
                            >
                              <span className="text-[10px] font-black text-muted-foreground w-6 shrink-0">R{rNo}</span>
                              <span className={cn('text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0', rSt.cls)}>{rSt.label}</span>
                              <div className="flex-1 min-w-0">
                                {rTask?.returnNote && <p className="text-[10px] text-muted-foreground truncate italic">"{rTask.returnNote}"</p>}
                                {rTask?.publishedPremium != null && <p className="text-[10px] text-muted-foreground truncate tabular-nums">{fmtINR(rTask.publishedPremium)}{rTask.publishedDiscountPct ? ` · ${rTask.publishedDiscountPct}% disc.` : ''}</p>}
                                {!rTask?.returnNote && rTask?.publishedPremium == null && rTask?.reason && <p className="text-[10px] text-muted-foreground truncate italic">"{rTask.reason}"</p>}
                              </div>
                              <span className="text-[9px] text-muted-foreground shrink-0">{rTask?.requestedAt ? pRelTime(rTask.requestedAt) : '—'}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center px-6 text-center">
            <p className="text-sm text-muted-foreground">Select a plan to view pricing details</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── UwTabContent ──────────────────────────────────────────────────────────────

function UwTabContent({ rfqId, versionId }: { rfqId: string; versionId: string }) {
  const { bundle } = useRfqBundle();
  const { upsertTask, getTasksForRfq } = useHandoffStore();
  const [selectedPlanId,  setSelectedPlanId]  = useState<string | null>(null);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null);
  const [showReferForm,   setShowReferForm]   = useState(false);
  const [referNote,       setReferNote]       = useState('');
  const [submitting,      setSubmitting]      = useState(false);
  const hasSeedRef = useRef(false);

  useEffect(() => {
    if (hasSeedRef.current || !bundle) return;
    const plans = bundle.plans.filter(p => p.quoteVersionId === versionId);
    if (plans.length === 0) return;
    const existing = getTasksForRfq(rfqId).filter(t => t.versionId === versionId && t.kind === HandoffKind.UW);
    if (existing.length > 0) { hasSeedRef.current = true; return; }
    hasSeedRef.current = true;
    const now = new Date();
    // Seed a UW referral for the first UW_REFERRED plan
    const uwPlan = plans.find(p => p.handoffStatus === PlanHandoffStatus.UW_REFERRED);
    if (uwPlan) {
      upsertTask({
        taskId: `uw-seed-${versionId}-${uwPlan.planId}`, rfqId, planId: uwPlan.planId, versionId,
        roundId: 'RND-UW-001', kind: HandoffKind.UW, status: HandoffStatus.REQUESTED,
        reason: 'UW authority band requires review for this grade',
        lives: uwPlan.lives ?? 0, slaHours: 24,
        requestedAt: new Date(now.getTime() - 36 * 3600000).toISOString(),
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle]);

  if (!bundle) return null;

  const isFrozen    = bundle.quoteVersions.find(v => v.id === versionId)?.status === VersionStatus.FROZEN;
  const scopedPlans = bundle.plans.filter(p => p.quoteVersionId === versionId);
  const uwTasks     = getTasksForRfq(rfqId).filter(t => t.versionId === versionId && t.kind === HandoffKind.UW);

  // Derive UW rounds
  const uwByRound = uwTasks.reduce<Record<string, HandoffTask[]>>((acc, t) => {
    const rid = t.roundId ?? t.taskId;
    acc[rid] = acc[rid] ? [...acc[rid], t] : [t];
    return acc;
  }, {});
  const uwRounds = Object.values(uwByRound).map(tasks => {
    const dispatchedAt = tasks.reduce((min, t) => t.requestedAt < min ? t.requestedAt : min, tasks[0].requestedAt);
    const allDone = tasks.every(t => t.status === HandoffStatus.PUBLISHED || t.status === HandoffStatus.RETURNED);
    return { roundId: tasks[0].roundId ?? tasks[0].taskId, dispatchedAt, planIds: tasks.map(t => t.planId), overallStatus: allDone ? 'RESOLVED' : 'IN_FLIGHT' as const };
  });

  const effectivePlanId = selectedPlanId ?? scopedPlans.find(p => p.handoffStatus === PlanHandoffStatus.UW_REFERRED)?.planId ?? scopedPlans[0]?.planId ?? null;
  const selectedPlan    = scopedPlans.find(p => p.planId === effectivePlanId) ?? null;

  const planUwRounds = uwRounds.filter(r => effectivePlanId ? r.planIds.includes(effectivePlanId) : false)
    .sort((a, b) => b.dispatchedAt.localeCompare(a.dispatchedAt));

  const planRoundMap = new Map(
    [...planUwRounds].sort((a, b) => a.dispatchedAt.localeCompare(b.dispatchedAt)).map((r, i) => [r.roundId, i + 1]),
  );

  const effectiveRoundId = (selectedRoundId && planUwRounds.some(r => r.roundId === selectedRoundId))
    ? selectedRoundId : planUwRounds[0]?.roundId ?? null;

  const roundTasks = uwTasks.filter(t => (t.roundId ?? t.taskId) === effectiveRoundId);
  const selectedTask = roundTasks.find(t => t.planId === effectivePlanId) ?? null;

  type UwStatus = 'NOT_REFERRED' | 'QUEUED' | 'REVIEWING' | 'APPROVED' | 'CONDITIONS' | 'DECLINED' | 'RETURNED';
  function getUwStatus(task: HandoffTask | null): UwStatus {
    if (!task) return 'NOT_REFERRED';
    if (task.status === HandoffStatus.RETURNED) return 'RETURNED';
    if (task.status === HandoffStatus.IN_PROGRESS) return 'REVIEWING';
    if (task.status === HandoffStatus.PUBLISHED) {
      if (task.note?.toLowerCase().includes('declin')) return 'DECLINED';
      if (task.note?.toLowerCase().includes('condition')) return 'CONDITIONS';
      return 'APPROVED';
    }
    return 'QUEUED';
  }
  const uwStatus = getUwStatus(selectedTask);

  const slaDue = selectedTask ? new Date(new Date(selectedTask.requestedAt).getTime() + selectedTask.slaHours * 3600000) : null;
  const slaOverdue = slaDue ? (new Date() > slaDue && uwStatus !== 'APPROVED' && uwStatus !== 'CONDITIONS' && uwStatus !== 'DECLINED') : false;

  function relTime(iso: string) {
    const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
    if (h < 1) return 'just now';
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }

  async function handleRefer() {
    if (!selectedPlan) return;
    setSubmitting(true);
    try {
      const roundId = `RND-UW-${Date.now().toString(36).toUpperCase()}`;
      upsertTask({ taskId: `uw-${versionId.slice(-4)}-${selectedPlan.planId}-${Date.now()}`, rfqId, planId: selectedPlan.planId, versionId, roundId, kind: HandoffKind.UW, status: HandoffStatus.REQUESTED, reason: referNote.trim() || 'UW referral — authority band review required', lives: selectedPlan.lives ?? 0, slaHours: 24, requestedAt: new Date().toISOString() });
      await updatePlan(rfqId, selectedPlan.planId, { handoffStatus: PlanHandoffStatus.UW_REFERRED }).catch(() => {});
      setSelectedRoundId(roundId); setShowReferForm(false); setReferNote('');
    } finally { setSubmitting(false); }
  }

  if (scopedPlans.length === 0) return (
    <div className="flex flex-col gap-3 p-4">
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="size-3.5 text-amber-500 shrink-0" />
          <p className="text-[11px] font-semibold text-amber-800 tracking-wide flex-1">
            1 required field missing — UW evaluation can&apos;t be requested
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span title="Add plans in the Plans tab first" className="inline-flex items-center gap-1.5 rounded-full bg-white border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 cursor-default">
            <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
            Plans
          </span>
        </div>
      </div>
    </div>
  );

  const uwPendingCount = scopedPlans.filter((p) => p.handoffStatus === PlanHandoffStatus.UW_REFERRED).length;

  const STATUS_META: Record<UwStatus, { label: string; cardCls: string; labelCls: string; symbol: string }> = {
    NOT_REFERRED: { label: 'Not Referred',  cardCls: 'border-border/40 bg-card',                                          labelCls: 'text-muted-foreground',  symbol: '—' },
    QUEUED:       { label: 'Queued',        cardCls: 'border-amber-200 bg-gradient-to-br from-amber-50/60 to-yellow-50/30', labelCls: 'text-amber-600',         symbol: '—' },
    REVIEWING:    { label: 'Reviewing',     cardCls: 'border-amber-200 bg-gradient-to-br from-amber-50/60 to-yellow-50/30', labelCls: 'text-amber-600',         symbol: '—' },
    APPROVED:     { label: 'Approved ✓',   cardCls: 'border-green-200 bg-gradient-to-br from-green-50 to-emerald-50/60',   labelCls: 'text-green-700',         symbol: '✓' },
    CONDITIONS:   { label: 'Approved w/ Conditions', cardCls: 'border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50/50', labelCls: 'text-teal-700',      symbol: '~' },
    DECLINED:     { label: 'Declined ✗',   cardCls: 'border-red-200 bg-gradient-to-br from-red-50 to-rose-50/50',         labelCls: 'text-red-600',           symbol: '✗' },
    RETURNED:     { label: 'Returned',      cardCls: 'border-red-200 bg-gradient-to-br from-red-50 to-rose-50/50',         labelCls: 'text-red-600',           symbol: '—' },
  };
  const sm = STATUS_META[uwStatus];

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">

      {/* ── Left: plans ───────────────────────────────────────────── */}
      <div className="w-80 shrink-0 border-r border-border/40 flex flex-col overflow-hidden">
        <div className="px-4 py-2 shrink-0 border-b border-border/40 flex items-center">
          <div className="py-1.5 min-w-0">
            <h3 className="text-sm font-semibold text-foreground leading-tight">Plans</h3>
            <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">{scopedPlans.length} plan{scopedPlans.length !== 1 ? 's' : ''} on this version</p>
          </div>
        </div>
        {/* Missing data ribbon — UW pending */}
        {uwPendingCount > 0 && (
          <div className="mx-3 mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 flex flex-col gap-1.5 shrink-0">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-3 text-amber-500 shrink-0" />
              <p className="text-[10px] font-semibold text-amber-800 tracking-wide leading-snug flex-1">
                {uwPendingCount} plan{uwPendingCount !== 1 ? 's' : ''} pending UW clearance
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-amber-200 px-2 py-0.5 text-[10px] font-medium text-amber-700 cursor-default">
                <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
                UW Evaluation
              </span>
            </div>
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3">
          {scopedPlans.map(plan => {
            const isSelected = plan.planId === effectivePlanId;
            const planUwTask = uwTasks.find(t => t.planId === plan.planId);
            const pStatus = getUwStatus(planUwTask ?? null);
            const pMeta: Record<UwStatus, { text: string; cls: string }> = {
              NOT_REFERRED: { text: 'Not referred', cls: 'text-slate-500 bg-slate-50 border-slate-200' },
              QUEUED:       { text: 'Queued',       cls: 'text-amber-600 bg-amber-50 border-amber-200' },
              REVIEWING:    { text: 'Reviewing',    cls: 'text-amber-600 bg-amber-50 border-amber-200' },
              APPROVED:     { text: 'Approved ✓',  cls: 'text-green-700 bg-green-50 border-green-200' },
              CONDITIONS:   { text: 'Conditions',   cls: 'text-teal-700 bg-teal-50 border-teal-200' },
              DECLINED:     { text: 'Declined ✗',  cls: 'text-red-700 bg-red-50 border-red-200' },
              RETURNED:     { text: 'Returned',     cls: 'text-red-600 bg-red-50 border-red-200' },
            };
            const pm = pMeta[pStatus];
            return (
              <button key={plan.planId}
                onClick={() => { setSelectedPlanId(plan.planId); setSelectedRoundId(null); setShowReferForm(false); }}
                className={cn('w-full text-left rounded-xl border overflow-hidden flex flex-col transition-all shrink-0', isSelected ? 'bg-muted border-border' : 'border-border/40 hover:bg-muted/50 hover:border-border/40')}>
                <div className="px-4 pt-3.5 pb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {plan.planNumber && <span className="text-[10px] font-mono text-muted-foreground block mb-0.5">{plan.planNumber}</span>}
                    <p className="text-sm font-semibold text-foreground leading-snug line-clamp-2">{plan.name}</p>
                    <p className="text-[10px] text-muted-foreground mt-1.5">{plan.lives ?? 0} lives · {plan.uwMethod ?? 'Full UW'}</p>
                  </div>
                  <span className={cn('text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 mt-0.5', pm.cls)}>{pm.text}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Right: UW round detail ────────────────────────────────── */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">

        {/* Round chips row */}
        <div className="px-4 py-2 border-b border-border/40 shrink-0 flex items-center justify-between gap-2 min-h-[46px]">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            {planUwRounds.length === 0
              ? <p className="text-[11px] text-muted-foreground italic py-1">No UW referrals for this plan yet</p>
              : planUwRounds.map(round => {
                  const rNo   = planRoundMap.get(round.roundId) ?? 1;
                  const isSel = round.roundId === effectiveRoundId;
                  const rTask = uwTasks.find(t => t.planId === effectivePlanId && (t.roundId ?? t.taskId) === round.roundId) ?? null;
                  const rSt   = getUwStatus(rTask);
                  const stLabel: Record<UwStatus, { text: string; cls: string }> = {
                    NOT_REFERRED: { text: 'Not Referred', cls: 'text-slate-400' },
                    QUEUED:       { text: 'Queued',       cls: 'text-amber-500' },
                    REVIEWING:    { text: 'Reviewing',    cls: 'text-amber-500' },
                    APPROVED:     { text: 'Approved',     cls: 'text-green-600' },
                    CONDITIONS:   { text: 'Conditions',   cls: 'text-teal-600' },
                    DECLINED:     { text: 'Declined',     cls: 'text-red-500' },
                    RETURNED:     { text: 'Returned',     cls: 'text-red-500' },
                  };
                  const sl = stLabel[rSt];
                  return (
                    <button key={round.roundId} onClick={() => setSelectedRoundId(round.roundId)}
                      className={cn('w-[88px] shrink-0 flex flex-col items-start px-3 py-1.5 rounded-md border transition-all',
                        isSel ? 'bg-muted border-border text-foreground' : 'border-border/40 text-muted-foreground hover:bg-muted/50 hover:border-border/40')}>
                      <span className="text-xs font-bold leading-tight">R{rNo}</span>
                      <span className={cn('mt-0.5 text-[9px] font-semibold leading-tight whitespace-nowrap px-1.5 py-0.5 rounded border', sl.cls)}>{sl.text}</span>
                    </button>
                  );
                })}
          </div>
          {/* Actions */}
          {!isFrozen && selectedPlan && (
            <div className="flex items-center gap-1.5 shrink-0">
              {uwStatus === 'NOT_REFERRED' && !showReferForm && (
                <Button size="sm" className="h-7 text-[11px] gap-1 px-2.5" onClick={() => setShowReferForm(true)}>
                  <ShieldCheck className="size-3" /> Refer to UW
                </Button>
              )}
              {(uwStatus === 'APPROVED' || uwStatus === 'CONDITIONS') && (
                <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1 px-2.5" onClick={() => setShowReferForm(true)}>
                  <RotateCcw className="size-3" /> Re-refer
                </Button>
              )}
              {(uwStatus === 'DECLINED' || uwStatus === 'RETURNED') && (
                <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1 px-2.5" onClick={() => setShowReferForm(true)}>
                  <RotateCcw className="size-3" /> Re-refer
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Detail */}
        {selectedPlan ? (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="p-5 flex flex-col gap-6">

              {/* Refer form */}
              {showReferForm && (
                <div className="flex flex-col gap-2.5 p-4 rounded-xl border bg-muted/20">
                  <p className="text-[11px] font-semibold text-foreground">Referral note <span className="text-muted-foreground font-normal">(optional)</span></p>
                  <Textarea value={referNote} onChange={e => setReferNote(e.target.value)} placeholder="Reason for UW referral…" className="text-xs resize-none h-[68px]" />
                  <div className="flex gap-2">
                    <Button size="sm" className="h-8 text-xs gap-1.5 flex-1" onClick={handleRefer} disabled={submitting}>
                      <ShieldCheck className="size-3" /> {submitting ? 'Submitting…' : 'Confirm Referral'}
                    </Button>
                    <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => { setShowReferForm(false); setReferNote(''); }}>Cancel</Button>
                  </div>
                </div>
              )}

              {/* UW Verdict cards */}
              <div className={cn('flex gap-3 items-stretch', uwStatus === 'QUEUED' || uwStatus === 'REVIEWING' || uwStatus === 'RETURNED' ? 'flex-col' : 'flex-row')}>
                {/* Left: verdict card */}
                <div className={cn('flex-1 rounded-2xl border overflow-hidden', sm.cardCls)}>
                  <div className="px-5 pt-4 pb-5 flex flex-col h-full">
                    <div className="flex items-start justify-between gap-2">
                      <p className={cn('text-[9px] font-black uppercase tracking-[0.12em]', sm.labelCls)}>{sm.label}</p>
                      {selectedTask?.requestedAt && <p className="text-[9px] text-muted-foreground/60 shrink-0 tabular-nums">{formatDate(selectedTask.requestedAt)}</p>}
                    </div>
                    <p className={cn('text-[32px] font-black leading-none tracking-tight mt-1', sm.labelCls, 'opacity-40')}>{sm.symbol}</p>
                    <div className="mt-4 flex-1 flex flex-col justify-center gap-2">
                      {uwStatus === 'REVIEWING' && (
                        <div className="flex items-center gap-2">
                          <span className="size-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                          <p className="text-[11px] font-semibold text-amber-800">Underwriter is actively reviewing</p>
                        </div>
                      )}
                      {uwStatus === 'QUEUED' && (
                        <div className="flex items-center gap-2">
                          <Clock className="size-3.5 text-amber-500 shrink-0" />
                          <p className="text-[11px] font-semibold text-amber-800">Queued with underwriting desk</p>
                        </div>
                      )}
                      {(uwStatus === 'QUEUED' || uwStatus === 'REVIEWING') && (
                        <p className="text-[11px] text-amber-700/70 leading-snug">UW decision will appear here once published.</p>
                      )}
                      {selectedTask?.note && uwStatus !== 'QUEUED' && uwStatus !== 'REVIEWING' && (
                        <div className="flex-1 flex items-center">
                          <blockquote className={cn('pl-3 border-l-2 text-[12px] font-semibold italic leading-relaxed',
                            uwStatus === 'APPROVED' ? 'border-green-300 text-green-900/80' :
                            uwStatus === 'CONDITIONS' ? 'border-teal-300 text-teal-900/80' :
                            'border-red-300 text-red-900/80')}>
                            "{selectedTask.note}"
                          </blockquote>
                        </div>
                      )}
                      {selectedTask?.returnNote && uwStatus === 'RETURNED' && (
                        <div className="flex-1 flex items-center">
                          <blockquote className="pl-3 border-l-2 border-red-300 text-[12px] font-semibold text-red-900/80 italic leading-relaxed">
                            "{selectedTask.returnNote}"
                          </blockquote>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: plan risk profile card */}
                <div className={cn('flex-1 rounded-2xl border overflow-hidden', uwStatus === 'QUEUED' || uwStatus === 'REVIEWING' ? 'border-border bg-muted' : 'border-border/40 bg-card')}>
                  <div className="px-5 pt-4 pb-5 flex flex-col h-full">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Risk Profile</p>
                      <p className="text-[9px] text-muted-foreground/60 shrink-0">{selectedPlan.planNumber}</p>
                    </div>
                    <p className="text-[32px] font-black tabular-nums leading-none tracking-tight text-foreground mt-1">
                      {(selectedPlan.lives ?? 0).toLocaleString('en-IN')}
                      <span className="text-base font-semibold text-muted-foreground ml-1">lives</span>
                    </p>
                    <div className="mt-3 flex flex-col gap-1.5">
                      {[
                        ['UW Method',   selectedPlan.uwMethod ?? 'Full UW'],
                        ['SA Basis',    selectedPlan.sumAssuredBasis?.replace(/_/g, ' ') ?? '—'],
                        ['Cover',       selectedPlan.coverPattern ?? '—'],
                        ['FCL',         '—'],
                      ].map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between">
                          <span className="text-[10px] text-muted-foreground">{k}</span>
                          <span className="text-[10px] font-semibold text-foreground">{v}</span>
                        </div>
                      ))}
                    </div>
                    {slaOverdue && (
                      <div className="mt-3 flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full bg-red-50 border border-red-200">
                        <AlertTriangle className="size-3 text-red-600" />
                        <span className="text-[9px] font-bold text-red-600">SLA Breached</span>
                      </div>
                    )}
                    {slaDue && !slaOverdue && uwStatus !== 'APPROVED' && uwStatus !== 'CONDITIONS' && uwStatus !== 'DECLINED' && (
                      <div className="mt-3 flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full bg-muted border border-border/40">
                        <Clock className="size-3 text-muted-foreground" />
                        <span className="text-[9px] font-medium text-muted-foreground">
                          Due {slaDue.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* UW Timeline */}
              {selectedTask && (
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-3">UW Timeline</p>
                  <div className="relative flex items-start gap-0">
                    <div className="absolute left-[7px] right-[7px] top-[7px] h-px bg-border/50 z-0" />
                    {([
                      { label: 'Referred',   sub: relTime(selectedTask.requestedAt), done: true,  color: 'bg-orange-400', warn: false },
                      ...(selectedTask.startedAt ? [{ label: 'In Review', sub: relTime(selectedTask.startedAt), done: true, color: 'bg-amber-500', warn: false }] : []),
                      ...(slaDue ? [{ label: slaOverdue ? 'SLA Breached' : `SLA ${selectedTask.slaHours}h`, sub: relTime(slaDue.toISOString()), done: uwStatus !== 'QUEUED' && uwStatus !== 'REVIEWING', color: slaOverdue ? 'bg-red-500' : 'bg-muted-foreground/30', warn: slaOverdue }] : []),
                      ...(selectedTask.publishedAt ? [{ label: uwStatus === 'APPROVED' ? 'Approved' : uwStatus === 'CONDITIONS' ? 'Conditions' : 'Declined', sub: relTime(selectedTask.publishedAt), done: true, color: uwStatus === 'APPROVED' ? 'bg-green-500' : uwStatus === 'CONDITIONS' ? 'bg-teal-500' : 'bg-red-500', warn: false }] : []),
                    ] as { label: string; sub: string; done: boolean; color: string; warn: boolean }[]).map((step, i) => (
                      <div key={i} className="relative z-10 flex flex-col items-center flex-1 min-w-0">
                        <span className={cn('size-3.5 rounded-full border-2 border-background shrink-0 shadow-sm mb-1.5', step.done ? step.color : 'bg-muted border-border/60')} />
                        <p className={cn('text-[10px] font-semibold leading-snug text-center', step.warn ? 'text-red-600' : 'text-foreground')}>{step.label}</p>
                        <p className="text-[9px] text-muted-foreground text-center leading-tight mt-0.5">{step.sub}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Exclusions */}
              {selectedPlan.excludedClauses.length > 0 && (
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-2">Exclusions</p>
                  <div className="flex flex-col gap-1.5">
                    {selectedPlan.excludedClauses.map(c => (
                      <div key={c.code} className="flex items-start gap-2 rounded-lg border border-border/40 bg-muted/20 px-3 py-2">
                        <span className="size-1.5 rounded-full bg-orange-400 shrink-0 mt-1.5" />
                        <div>
                          <p className="text-[11px] font-semibold text-foreground">{c.label}</p>
                          <p className="text-[10px] font-mono text-muted-foreground">{c.code}</p>
                          {c.reason && <p className="text-[10px] text-muted-foreground italic mt-0.5">"{c.reason}"</p>}
                        </div>
                        <span className="ml-auto text-[9px] font-bold px-1.5 py-0.5 rounded border bg-muted border-border/40 text-muted-foreground shrink-0">{c.byDesk}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center px-6 text-center">
            <p className="text-sm text-muted-foreground">Select a plan to view UW details</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── DispatchTabContent ─────────────────────────────────────────────────────────

/** Derive a short unique ID for new rounds */
function newRoundId() {
  return `RND-${Date.now().toString(36).toUpperCase()}`;
}

function DispatchTabContent({ rfqId, versionId }: { rfqId: string; versionId: string }) {
  const { bundle } = useRfqBundle();
  const { upsertTask, getTasksForRfq } = useHandoffStore();
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null);
  const [selectedPlanId,  setSelectedPlanId]  = useState<string | null>(null);
  const [sortRoundsAsc,   setSortRoundsAsc]   = useState(false);
  const [planFilter,      setPlanFilter]      = useState<string | null>(null);
  const [roundExpandOverride, setRoundExpandOverride] = useState<Map<string, boolean>>(new Map());
  const [showDispatchForm, setShowDispatchForm] = useState(false);
  const [dispatchNote, setDispatchNote] = useState('');
  const [submitting, setSubmitting]     = useState(false);
  const hasSeedRef = useRef(false);

  // ── Seed 2 rounds of mock tasks on first bundle load ───────────────────
  useEffect(() => {
    if (hasSeedRef.current || !bundle) return;
    const plans = bundle.plans.filter(p => p.quoteVersionId === versionId);
    if (plans.length === 0) return;
    const existing = getTasksForRfq(rfqId).filter(
      t => t.versionId === versionId && t.kind === HandoffKind.ACTUARY,
    );
    if (existing.length > 0) { hasSeedRef.current = true; return; }
    hasSeedRef.current = true;

    const now  = new Date();
    const p1   = plans[0];
    const p2   = plans[1] ?? null;

    // Round 1 — batch (p1 PUBLISHED + p2 RETURNED), dispatched 72 h ago
    const r1 = 'RND-BATCH-001';
    upsertTask({
      taskId:      `seed-${versionId}-p1`,
      rfqId,
      planId:      p1.planId,
      versionId,
      roundId:     r1,
      kind:        HandoffKind.ACTUARY,
      status:      HandoffStatus.PUBLISHED,
      reason:      'New group business — standard actuarial pricing required',
      lives:       250,
      slaHours:    48,
      requestedAt: new Date(now.getTime() - 72 * 3600000).toISOString(),
      startedAt:   new Date(now.getTime() - 60 * 3600000).toISOString(),
      publishedAt: new Date(now.getTime() - 12 * 3600000).toISOString(),
      publishedPremium:     4820000,
      publishedDiscountPct: 12,
      publishedNote: 'Standard pricing applied. LR model at 68%. Recommend acceptance.',
    });
    if (p2) {
      upsertTask({
        taskId:      `seed-${versionId}-p2`,
        rfqId,
        planId:      p2.planId,
        versionId,
        roundId:     r1,
        kind:        HandoffKind.ACTUARY,
        status:      HandoffStatus.RETURNED,
        reason:      'Comprehensive cover — requires detailed LR analysis',
        lives:       250,
        slaHours:    48,
        requestedAt: new Date(now.getTime() - 72 * 3600000).toISOString(),
        startedAt:   new Date(now.getTime() - 60 * 3600000).toISOString(),
        returnedAt:  new Date(now.getTime() - 24 * 3600000).toISOString(),
        returnNote:  'Insufficient claims data for this plan structure. Re-submit with updated member data.',
      });

      // Round 2 — individual re-dispatch of p2, 2 h ago
      const r2 = 'RND-IND-002';
      upsertTask({
        taskId:      `seed-${versionId}-p3`,
        rfqId,
        planId:      p2.planId,
        versionId,
        roundId:     r2,
        kind:        HandoffKind.ACTUARY,
        status:      HandoffStatus.REQUESTED,
        reason:      'MPH profile now saved. Re-dispatching for pricing.',
        lives:       250,
        slaHours:    48,
        requestedAt: new Date(now.getTime() - 2 * 3600000).toISOString(),
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle]);

  if (!bundle) return null;

  const activeVersion = bundle.quoteVersions.find(v => v.id === versionId) ?? null;
  const isFrozen      = activeVersion?.status === VersionStatus.FROZEN;
  const scopedPlans   = bundle.plans.filter(p => p.quoteVersionId === versionId);
  const actuaryTasks  = getTasksForRfq(rfqId).filter(
    t => t.versionId === versionId && t.kind === HandoffKind.ACTUARY,
  );

  // ── Derive PricingRound[] ───────────────────────────────────────────────
  interface PricingRound {
    roundId:       string;
    dispatchedAt:  string;
    planIds:       string[];
    kind:          'BATCH' | 'INDIVIDUAL';
    overallStatus: 'IN_FLIGHT' | 'ALL_RESOLVED';
  }

  const tasksByRound = actuaryTasks.reduce<Record<string, HandoffTask[]>>((acc, t) => {
    const rid = t.roundId ?? t.taskId;
    acc[rid] = acc[rid] ? [...acc[rid], t] : [t];
    return acc;
  }, {});

  const rounds: PricingRound[] = Object.values(tasksByRound)
    .map(tasks => {
      const dispatchedAt = tasks.reduce(
        (min, t) => (t.requestedAt < min ? t.requestedAt : min),
        tasks[0].requestedAt,
      );
      const allResolved = tasks.every(t => {
        const plan = scopedPlans.find(p => p.planId === t.planId);
        return (
          t.status === HandoffStatus.PUBLISHED ||
          t.status === HandoffStatus.RETURNED  ||
          plan?.handoffStatus === PlanHandoffStatus.PRICED   ||
          plan?.handoffStatus === PlanHandoffStatus.RETURNED
        );
      });
      return {
        roundId:       tasks[0].roundId ?? tasks[0].taskId,
        dispatchedAt,
        planIds:       tasks.map(t => t.planId),
        kind:          tasks.length > 1 ? 'BATCH' : 'INDIVIDUAL',
        overallStatus: allResolved ? 'ALL_RESOLVED' : 'IN_FLIGHT',
      } as PricingRound;
    })
    .sort((a, b) => sortRoundsAsc
      ? a.dispatchedAt.localeCompare(b.dispatchedAt)
      : b.dispatchedAt.localeCompare(a.dispatchedAt),
    );

  const inFlightCount = rounds.filter(r => r.overallStatus === 'IN_FLIGHT').length;
  const noRoundsYet   = rounds.length === 0;

  // Apply plan filter — null = show all
  const visibleRounds = planFilter === null
    ? rounds
    : rounds.filter(r => r.planIds.includes(planFilter));

  // Stable chronological round numbers (oldest dispatch = Round 1) regardless of display sort
  const roundNumberMap = new Map(
    [...rounds].sort((a, b) => a.dispatchedAt.localeCompare(b.dispatchedAt))
      .map((r, i) => [r.roundId, i + 1]),
  );

  // ── Selection ───────────────────────────────────────────────────────────
  // Default to most recent round; default plan to first enabled in that round
  // Default to the most-recently-dispatched round; stable regardless of display sort order
  const latestRoundId    = rounds.reduce<string | null>(
    (latest, r) => !latest || r.dispatchedAt > (rounds.find(x => x.roundId === latest)?.dispatchedAt ?? '') ? r.roundId : latest,
    null,
  );
  const effectiveRoundId = selectedRoundId ?? latestRoundId ?? null;
  const activeRound      = rounds.find(r => r.roundId === effectiveRoundId) ?? null;
  const roundTasks       = actuaryTasks.filter(
    t => (t.roundId ?? t.taskId) === effectiveRoundId,
  );
  const enabledPlanIds   = new Set(activeRound?.planIds ?? []);

  // ── Default-open rounds: the most recent round each plan appears in ────
  const defaultOpenRoundIds = new Set<string>();
  for (const plan of scopedPlans) {
    const planRounds = rounds.filter(r => r.planIds.includes(plan.planId));
    if (planRounds.length === 0) continue;
    const latest = planRounds.reduce((a, b) => a.dispatchedAt > b.dispatchedAt ? a : b);
    defaultOpenRoundIds.add(latest.roundId);
  }

  const effectivePlanId  = noRoundsYet
    ? (selectedPlanId ?? scopedPlans[0]?.planId ?? null)
    : (selectedPlanId && enabledPlanIds.has(selectedPlanId))
      ? selectedPlanId
      : (activeRound?.planIds[0] ?? null);

  const selectedPlan = scopedPlans.find(p => p.planId === effectivePlanId) ?? null;
  const selectedTask = roundTasks.find(t => t.planId === effectivePlanId) ?? null;

  // ── Display status (round-task-first, then plan fallback) ───────────────
  type DisplayStatus = 'DRAFT' | 'REQUESTED' | 'IN_PROGRESS' | 'PUBLISHED' | 'RETURNED' | 'PRICED';
  function getDisplayStatus(plan: Plan | null, task: HandoffTask | null): DisplayStatus {
    if (task) {
      if (task.status === HandoffStatus.IN_PROGRESS) return 'IN_PROGRESS';
      if (task.status === HandoffStatus.PUBLISHED) {
        return plan?.handoffStatus === PlanHandoffStatus.PRICED ? 'PRICED' : 'PUBLISHED';
      }
      if (task.status === HandoffStatus.RETURNED)    return 'RETURNED';
      return 'REQUESTED';
    }
    if (!plan) return 'DRAFT';
    if (plan.handoffStatus === PlanHandoffStatus.PRICED)             return 'PRICED';
    if (plan.handoffStatus === PlanHandoffStatus.RETURNED)           return 'RETURNED';
    if (plan.handoffStatus === PlanHandoffStatus.PRICING_REQUESTED)  return 'REQUESTED';
    return 'DRAFT';
  }
  const displayStatus = getDisplayStatus(selectedPlan, selectedTask);

  // SLA
  const slaDue     = selectedTask
    ? new Date(new Date(selectedTask.requestedAt).getTime() + selectedTask.slaHours * 3600000)
    : null;
  const slaOverdue = slaDue
    ? (new Date() > slaDue && displayStatus !== 'PUBLISHED' && displayStatus !== 'PRICED')
    : false;

  // Dot colour for a plan chip inside a round (task-based)
  function roundDotCls(task: HandoffTask | null, plan: Plan | null): string {
    if (!task) return 'bg-slate-300';
    if (plan?.handoffStatus === PlanHandoffStatus.PRICED) return 'bg-green-500';
    if (task.status === HandoffStatus.PUBLISHED)          return 'bg-green-500';
    if (task.status === HandoffStatus.RETURNED)           return 'bg-amber-400';
    // REQUESTED / IN_PROGRESS
    return 'bg-blue-400 animate-pulse';
  }

  // Relative-time helper
  function relTime(iso: string): string {
    const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
    if (h < 1)  return 'just now';
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    if (d < 7)  return `${d}d ago`;
    return formatDate(iso);
  }

  // ── Action handlers ─────────────────────────────────────────────────────
  async function handleDispatch() {
    if (!selectedPlan) return;
    setSubmitting(true);
    try {
      const roundId = newRoundId();
      const task: HandoffTask = {
        taskId:      `ho-${versionId.slice(-6)}-${selectedPlan.planId}-${Date.now()}`,
        rfqId,
        planId:      selectedPlan.planId,
        versionId,
        roundId,
        kind:        HandoffKind.ACTUARY,
        status:      HandoffStatus.REQUESTED,
        reason:      dispatchNote.trim() || 'Standard actuarial pricing request',
        lives:       0,
        slaHours:    48,
        requestedAt: new Date().toISOString(),
      };
      upsertTask(task);
      setSelectedRoundId(roundId);
      setSelectedPlanId(selectedPlan.planId);
      await updatePlan(rfqId, selectedPlan.planId, { handoffStatus: PlanHandoffStatus.PRICING_REQUESTED }).catch(() => {});
      setShowDispatchForm(false);
      setDispatchNote('');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAccept() {
    if (!selectedPlan) return;
    await updatePlan(rfqId, selectedPlan.planId, { handoffStatus: PlanHandoffStatus.PRICED }).catch(() => {});
  }

  async function handleCancel() {
    if (!selectedPlan) return;
    await updatePlan(rfqId, selectedPlan.planId, { handoffStatus: PlanHandoffStatus.DRAFT }).catch(() => {});
  }

  async function handleRedispatch() {
    if (!selectedPlan) return;
    await updatePlan(rfqId, selectedPlan.planId, { handoffStatus: PlanHandoffStatus.DRAFT }).catch(() => {});
    setShowDispatchForm(true);
  }

  // ── No-plans edge case ──────────────────────────────────────────────────
  if (scopedPlans.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-16 text-center px-5">
        <Calculator className="size-8 text-muted-foreground/30" />
        <p className="text-sm font-medium text-muted-foreground">No plans on this version</p>
        <p className="text-xs text-muted-foreground/60">Add plans in the Plans tab to request actuary pricing.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">

      {/* ── Left: dispatch rounds list (320px fixed) ───────────────────── */}
      <div className="w-80 shrink-0 border-r border-border/40 flex flex-col overflow-hidden">

        {/* header — matches versions column style */}
        <div className="flex items-center justify-between px-4 h-[56px] shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">Dispatch rounds</h3>
            <p className="text-[10px] text-muted-foreground leading-none mt-0.5">
              {rounds.length} round{rounds.length !== 1 ? 's' : ''} · {inFlightCount} in flight
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-6 shrink-0"
            onClick={() => setSortRoundsAsc(p => !p)}
            title={sortRoundsAsc ? 'Oldest first' : 'Newest first'}
          >
            {sortRoundsAsc ? <ArrowDown01 className="size-3" /> : <ArrowDown10 className="size-3" />}
          </Button>
        </div>

        {/* Plan filter dropdown — full width */}
        <div className="px-3 py-2 border-b border-border/40 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="w-full flex items-center justify-between gap-2 rounded-lg border border-border/40 bg-background px-3 py-2 text-xs text-left hover:bg-muted/50 transition-colors">
                <span className="font-medium text-foreground">
                  {planFilter === null
                    ? `All plans (${scopedPlans.length})`
                    : (scopedPlans.find(p => p.planId === planFilter)?.name ?? planFilter)}
                </span>
                <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72">
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setPlanFilter(null)}
                className={cn(planFilter === null && 'font-semibold text-foreground')}
              >
                <span>All plans</span>
                <span className="ml-auto text-[10px] text-muted-foreground tabular-nums">{scopedPlans.length}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {scopedPlans.map(plan => (
                <DropdownMenuItem
                  key={plan.planId}
                  onClick={() => setPlanFilter(plan.planId)}
                  className={cn(planFilter === plan.planId && 'font-semibold text-foreground')}
                >
                  <span className="truncate">{plan.name || plan.planId}</span>
                  {plan.planNumber && <span className="ml-auto text-[10px] font-mono text-muted-foreground shrink-0">{plan.planNumber}</span>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* body */}
        <div className="flex-1 overflow-y-auto">
          {noRoundsYet ? (
            <div className="px-4 py-10 text-center flex flex-col items-center gap-2">
              <Calculator className="size-7 text-muted-foreground/25" />
              <p className="text-[11px] text-muted-foreground italic">No dispatch rounds yet.</p>
            </div>
          ) : visibleRounds.length === 0 ? (
            <div className="px-4 py-10 text-center flex flex-col items-center gap-2">
              <p className="text-[11px] text-muted-foreground italic">No rounds match the selected plan filter.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4 p-4">
              {visibleRounds.map((round) => {
                const isSelected = round.roundId === effectiveRoundId;
                const roundNo    = roundNumberMap.get(round.roundId) ?? 1;
                const override   = roundExpandOverride.get(round.roundId);
                const isExpanded = override !== undefined ? override : defaultOpenRoundIds.has(round.roundId);

                // Per-plan status within this round
                const planRows = round.planIds.map(planId => {
                  const plan = scopedPlans.find(p => p.planId === planId) ?? null;
                  const task = actuaryTasks.find(
                    t => t.planId === planId && (t.roundId ?? t.taskId) === round.roundId,
                  ) ?? null;
                  const st = getDisplayStatus(plan, task);
                  return { planId, plan, task, st };
                });

                const lineColor: Record<DisplayStatus, string> = {
                  PRICED:      'bg-teal-600',
                  PUBLISHED:   'bg-teal-600',
                  RETURNED:    'bg-amber-400',
                  IN_PROGRESS: 'bg-blue-400',
                  REQUESTED:   'bg-blue-300',
                  DRAFT:       'bg-border/60',
                };
                const statusLabel: Record<DisplayStatus, { text: string; cls: string }> = {
                  DRAFT:       { text: 'Draft',       cls: 'text-slate-400' },
                  REQUESTED:   { text: 'Queued',      cls: 'text-blue-500' },
                  IN_PROGRESS: { text: 'In Progress', cls: 'text-amber-500' },
                  PUBLISHED:   { text: 'Published',   cls: 'text-teal-600' },
                  RETURNED:    { text: 'Returned',    cls: 'text-red-500' },
                  PRICED:      { text: 'Priced ✓',    cls: 'text-green-600' },
                };

                return (
                  <button
                    key={round.roundId}
                    onClick={() => {
                      setSelectedRoundId(round.roundId);
                      setSelectedPlanId(round.planIds[0]);
                      setShowDispatchForm(false);
                      // auto-expand on select
                      setRoundExpandOverride(prev => { const m = new Map(prev); m.set(round.roundId, true); return m; });
                    }}
                    className={cn(
                      'w-full text-left rounded-xl border overflow-hidden transition-all',
                      isSelected
                        ? 'bg-muted border-border'
                        : 'border-border/40 hover:bg-muted/50 hover:border-border/40',
                    )}
                  >
                    {/* ── Card header ── */}
                    <div className="px-4 pt-3.5 pb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-semibold text-foreground leading-none">
                            Round {roundNo}
                          </span>
                          <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
                            {round.kind}
                          </span>
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-1">{relTime(round.dispatchedAt)}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                        {round.overallStatus === 'IN_FLIGHT' ? (
                          <span className="inline-flex items-center gap-1.5 text-[9px] font-bold px-2 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                            <span className="size-1.5 rounded-full bg-blue-500 animate-pulse" />
                            IN FLIGHT
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[9px] font-bold px-2 py-1 rounded-full bg-green-50 text-green-700 border border-green-200">
                            <span className="size-1.5 rounded-full bg-green-500" />
                            RESOLVED
                          </span>
                        )}
                        {/* Expand / collapse chevron */}
                        <span
                          role="button"
                          aria-label={isExpanded ? 'Collapse' : 'Expand'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setRoundExpandOverride(prev => {
                              const m = new Map(prev);
                              const current = m.get(round.roundId) ?? defaultOpenRoundIds.has(round.roundId);
                              m.set(round.roundId, !current);
                              return m;
                            });
                          }}
                          className="p-0.5 rounded hover:bg-muted-foreground/10 text-muted-foreground transition-colors"
                        >
                          <ChevronDown className={cn('size-3.5 transition-transform duration-200', isExpanded && 'rotate-180')} />
                        </span>
                      </div>
                    </div>

                    {/* ── Plan rows — only shown when expanded ── */}
                    {isExpanded && (
                      <div className="px-3 pb-3 pt-2 flex flex-col gap-1.5">
                      {planRows.map(({ planId, plan, task, st }, pIdx) => {
                        const sl = statusLabel[st];
                        return (
                          <div
                            key={planId}
                            className="rounded-lg border border-border/40 bg-background pl-2 pr-3 py-2 flex gap-2 items-stretch"
                          >
                            {/* Interior vertical line — colour coded by status */}
                            <div className={cn('w-0.5 shrink-0 self-stretch rounded-full', lineColor[st])} />
                            {/* Text */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-[11px] font-semibold text-foreground leading-tight flex-1 min-w-0 line-clamp-1">
                                  {plan?.name ?? planId}
                                </p>
                                <span className={cn('text-[9px] font-bold uppercase tracking-wide shrink-0', sl.cls)}>
                                  {sl.text}
                                </span>
                              </div>
                              {task?.publishedPremium != null && (
                                <p className="text-[10px] text-teal-600 font-semibold tabular-nums mt-0.5">
                                  {fmtINR(task.publishedPremium)}{task.publishedDiscountPct != null ? ` · ${task.publishedDiscountPct}% disc` : ''}
                                </p>
                              )}
                              {st === 'RETURNED' && task?.returnNote && (
                                <p className="text-[10px] text-muted-foreground italic mt-0.5 line-clamp-1">{task.returnNote}</p>
                              )}
                              {(st === 'REQUESTED' || st === 'IN_PROGRESS') && (
                                <p className="text-[10px] text-muted-foreground mt-0.5">
                                  {st === 'IN_PROGRESS' ? 'Actuary reviewing…' : 'Queued with actuary desk'}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Right: plan selector (round-scoped) + detail ───────────────── */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">

        {/* Plan selector chips — round-scoped */}
        <div className="px-4 py-2 border-b shrink-0 flex gap-1">
          {scopedPlans.map((plan, idx) => {
            const inRound    = noRoundsYet || enabledPlanIds.has(plan.planId);
            const isSelected = plan.planId === effectivePlanId;
            const chipTask   = roundTasks.find(t => t.planId === plan.planId) ?? null;
            return (
              <button
                key={plan.planId}
                disabled={!inRound}
                title={!inRound ? 'Not dispatched in this round' : undefined}
                onClick={() => {
                  if (!inRound) return;
                  setSelectedPlanId(plan.planId);
                  setShowDispatchForm(false);
                  setDispatchNote('');
                }}
                className={cn(
                  'flex-1 min-w-0 px-2.5 py-2 rounded-md text-left transition-all flex flex-col gap-0.5 border',
                  !inRound  && 'opacity-50 cursor-not-allowed border-border/40',
                  inRound   && isSelected  && 'bg-muted border-border',
                  inRound   && !isSelected && 'hover:bg-muted/50 border-border/40 hover:border-border/40',
                )}
              >
                <div className="flex items-center justify-between gap-1 min-w-0">
                  <span className={cn(
                    'text-xs font-semibold leading-tight truncate',
                    isSelected ? 'text-foreground' : 'text-muted-foreground',
                  )}>
                    {plan.planNumber ?? `Plan ${idx + 1}`}
                  </span>
                  <span className={cn(
                    'text-[9px] font-semibold shrink-0 leading-none',
                    plan.handoffStatus === PlanHandoffStatus.PRICED           ? 'text-green-600'
                    : plan.handoffStatus === PlanHandoffStatus.UW_REFERRED    ? 'text-orange-600'
                    : plan.handoffStatus === PlanHandoffStatus.RETURNED       ? 'text-red-600'
                    : plan.handoffStatus === PlanHandoffStatus.PRICING_REQUESTED ? 'text-amber-600'
                    : 'text-muted-foreground',
                  )}>
                    {plan.handoffStatus === PlanHandoffStatus.PRICED              ? 'Priced'
                    : plan.handoffStatus === PlanHandoffStatus.UW_REFERRED        ? 'With UW'
                    : plan.handoffStatus === PlanHandoffStatus.RETURNED           ? 'Returned'
                    : plan.handoffStatus === PlanHandoffStatus.PRICING_REQUESTED  ? 'Pricing Req.'
                    : 'Draft'}
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground leading-tight line-clamp-2">
                  {plan.name || plan.planId}
                </p>
              </button>
            );
          })}
        </div>

        {/* Plan detail */}
        {selectedPlan ? (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="p-4 flex flex-col gap-4">

            {/* Frozen banner */}
            {isFrozen && (
              <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-2.5 flex items-center gap-2">
                <Lock className="size-3.5 text-green-600 shrink-0" />
                <p className="text-xs text-green-700 font-medium">Version is frozen — pricing is locked and read-only.</p>
              </div>
            )}

            {/* Priced banner */}
            {displayStatus === 'PRICED' && (
              <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 flex items-center gap-3">
                <CheckCircle2 className="size-4 text-green-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-green-800">Pricing accepted</p>
                  {selectedTask?.publishedPremium != null && (
                    <p className="text-[11px] text-green-700 mt-0.5 tabular-nums">
                      Final: <span className="font-bold">{fmtINR(selectedTask.publishedPremium)}</span>
                      {selectedTask.publishedDiscountPct != null && ` · ${selectedTask.publishedDiscountPct}% discount`}
                    </p>
                  )}
                </div>
                {!isFrozen && (
                  <Button size="sm" variant="outline" className="h-7 text-[11px] shrink-0" onClick={handleRedispatch}>
                    <RotateCcw className="size-3 mr-1" /> Re-open
                  </Button>
                )}
              </div>
            )}

            {/* Plan Identity */}
            <div className="rounded-xl border bg-card overflow-hidden">
              <div className="px-4 py-2.5 bg-muted/30 border-b border-border/40">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Plan Identity</p>
              </div>
              {[
                { label: 'Plan ID',      value: selectedPlan.planId },
                { label: 'Name',         value: selectedPlan.name || '—' },
                { label: 'Rate Card',    value: selectedPlan.rateCardRef ?? '—' },
                { label: 'Completeness', value: `${selectedPlan.completeness}%` },
              ].map(r => (
                <div key={r.label} className="flex items-center justify-between px-4 py-2 border-t border-border/40">
                  <span className="text-[11px] text-muted-foreground">{r.label}</span>
                  <span className="text-[12px] font-semibold text-foreground tabular-nums">{r.value}</span>
                </div>
              ))}
            </div>

            {/* Pricing Status */}
            <div className="rounded-xl border bg-card overflow-hidden">
              <div className="px-4 py-2.5 bg-muted/30 border-b border-border/40">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Pricing Status</p>
              </div>
              <div className="flex items-center justify-between px-4 py-2 border-t border-border/40">
                <span className="text-muted-foreground">Status</span>
                <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full border', {
                  'bg-slate-50 text-slate-500 border-slate-200':   displayStatus === 'DRAFT',
                  'bg-sky-50 text-sky-700 border-sky-200':          displayStatus === 'REQUESTED',
                  'bg-amber-50 text-amber-700 border-amber-200':    displayStatus === 'IN_PROGRESS',
                  'bg-teal-50 text-teal-700 border-teal-200':       displayStatus === 'PUBLISHED',
                  'bg-red-50 text-red-700 border-red-200':          displayStatus === 'RETURNED',
                  'bg-green-50 text-green-700 border-green-200':    displayStatus === 'PRICED',
                })}>
                  {{ DRAFT: 'Draft', REQUESTED: 'Queued', IN_PROGRESS: 'In Progress', PUBLISHED: 'Awaiting Acceptance', RETURNED: 'Returned', PRICED: 'Priced ✓' }[displayStatus]}
                </span>
              </div>
              {selectedTask && [
                { label: 'Dispatched',    value: formatDate(selectedTask.requestedAt) as React.ReactNode },
                {
                  label: 'SLA Due',
                  value: slaDue
                    ? <span className={cn('tabular-nums', slaOverdue ? 'text-red-600 font-semibold' : '')}>{formatDate(slaDue.toISOString())}{slaOverdue ? ' ⚠' : ''}</span>
                    : ('—' as React.ReactNode),
                },
                { label: 'Assigned Desk', value: 'Actuarial Desk' as React.ReactNode },
              ].map((r, i) => (
                <div key={i} className="flex items-center justify-between px-4 py-2 border-t border-border/40">
                  <span className="text-[11px] text-muted-foreground">{r.label}</span>
                  <span className="text-[12px] font-semibold text-foreground">{r.value}</span>
                </div>
              ))}
            </div>

            {/* Latest Response */}
            {selectedTask && (displayStatus === 'PUBLISHED' || displayStatus === 'RETURNED') && (
              <div className={cn(
                'rounded-xl border overflow-hidden',
                displayStatus === 'PUBLISHED' ? 'bg-teal-50/40 border-teal-200' : 'bg-red-50/30 border-red-200',
              )}>
                <div className="px-4 py-2.5 bg-muted/20 border-b border-border/40">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Latest Response</p>
                </div>
                {displayStatus === 'PUBLISHED' ? (
                  <div className="px-4 pb-4 flex flex-col gap-1.5">
                    {selectedTask.publishedPremium != null && (
                      <p className="text-2xl font-black text-foreground tabular-nums leading-none">
                        {fmtINR(selectedTask.publishedPremium)}
                      </p>
                    )}
                    {selectedTask.publishedDiscountPct != null && (
                      <p className="text-[11px] text-muted-foreground">{selectedTask.publishedDiscountPct}% discount applied</p>
                    )}
                    {selectedTask.publishedNote && (
                      <p className="text-[11px] text-teal-800/80 italic leading-snug">{selectedTask.publishedNote}</p>
                    )}
                    <p className="text-[10px] text-muted-foreground">
                      Returned by Actuarial Desk · {formatDate(selectedTask.publishedAt)}
                    </p>
                  </div>
                ) : (
                  <div className="px-4 pb-4 flex flex-col gap-1.5">
                    <p className="text-[11px] font-semibold text-red-700">Plan returned without pricing</p>
                    {selectedTask.returnNote && (
                      <p className="text-[11px] text-muted-foreground italic leading-snug">{selectedTask.returnNote}</p>
                    )}
                    <p className="text-[10px] text-muted-foreground">
                      Returned by Actuarial Desk · {formatDate(selectedTask.returnedAt)}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Appetite Context */}
            {bundle.mphAppetite && (
              <div className="rounded-xl border bg-card overflow-hidden">
                <div className="px-4 py-2.5 bg-muted/30 border-b border-border/40">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Appetite Context</p>
              </div>
                {[
                  { label: 'Category',         value: bundle.mphAppetite.category },
                  { label: 'Max Discount',     value: `${bundle.mphAppetite.maxDiscountPct}%` },
                  { label: 'UW Authority',     value: bundle.mphAppetite.uwAuthorityBand },
                  { label: 'Pre-approv. Card', value: bundle.mphAppetite.preapprovedCardRef ?? '—' },
                  { label: 'Evaluated',        value: formatDate(bundle.mphAppetite.evaluatedAt) },
                ].map(r => (
                  <div key={r.label} className="flex items-center justify-between px-4 py-2 border-t border-border/40">
                    <span className="text-[11px] text-muted-foreground">{r.label}</span>
                    <span className="text-[12px] font-semibold text-foreground max-w-[55%] text-right truncate">{r.value}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Actions */}
            {!isFrozen && displayStatus !== 'PRICED' && (
              <div className="rounded-xl border bg-card p-4 flex flex-col gap-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Actions</p>

                {displayStatus === 'DRAFT' && !showDispatchForm && (
                  <Button size="sm" className="h-8 text-xs gap-1.5 self-start" onClick={() => setShowDispatchForm(true)}>
                    <ArrowRight className="size-3" /> Dispatch to Actuary
                  </Button>
                )}
                {displayStatus === 'DRAFT' && showDispatchForm && (
                  <div className="flex flex-col gap-2.5">
                    <Textarea
                      value={dispatchNote}
                      onChange={e => setDispatchNote(e.target.value)}
                      placeholder="Reason / notes for actuary (optional)…"
                      className="text-xs resize-none h-[72px]"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" className="h-7 text-xs gap-1.5" onClick={handleDispatch} disabled={submitting}>
                        <ArrowRight className="size-3" /> {submitting ? 'Dispatching…' : 'Confirm Dispatch'}
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setShowDispatchForm(false); setDispatchNote(''); }}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {(displayStatus === 'REQUESTED' || displayStatus === 'IN_PROGRESS') && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Clock className="size-3.5 text-amber-500 shrink-0" />
                      <p className="text-[11px] text-muted-foreground truncate">
                        {displayStatus === 'IN_PROGRESS' ? 'Actuary is reviewing this plan' : 'Queued with the actuarial desk'}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" className="h-7 text-xs shrink-0" onClick={handleCancel}>Cancel</Button>
                  </div>
                )}

                {displayStatus === 'PUBLISHED' && (
                  <div className="flex gap-2 flex-wrap">
                    <Button size="sm" className="h-8 text-xs gap-1.5 bg-teal-600 hover:bg-teal-700 text-white" onClick={handleAccept}>
                      <CheckCircle2 className="size-3" /> Accept Pricing
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={handleRedispatch}>
                      <RotateCcw className="size-3" /> Re-dispatch
                    </Button>
                  </div>
                )}

                {displayStatus === 'RETURNED' && (
                  <div className="flex gap-2 flex-wrap">
                    <Button size="sm" className="h-8 text-xs gap-1.5" onClick={handleRedispatch}>
                      <RotateCcw className="size-3" /> Re-dispatch
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleCancel}>Close</Button>
                  </div>
                )}
              </div>
            )}

            {/* ── Rate Card ── */}
            {(displayStatus === 'PUBLISHED' || displayStatus === 'PRICED') && (() => {
              const rcResult = bundle.actuaryPricing?.rateCards?.[versionId]?.[effectivePlanId ?? ''] ?? null;
              if (!rcResult || rcResult.roundId !== effectiveRoundId) {
                return (
                  <div className="rounded-xl border bg-card overflow-hidden">
                    <div className="px-4 py-2.5 bg-muted/30 border-b border-border/40">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Rate Card</p>
                    </div>
                    <p className="px-4 py-4 text-[11px] text-muted-foreground italic">No pricing result for this round.</p>
                  </div>
                );
              }
              return <RateCardSection result={rcResult} rfqId={rfqId} />;
            })()}

            {(displayStatus === 'REQUESTED' || displayStatus === 'IN_PROGRESS') && (
              <div className="rounded-xl border bg-card overflow-hidden">
                <div className="px-4 py-2.5 bg-muted/30 border-b border-border/40">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Rate Card</p>
                </div>
                <p className="px-4 py-4 text-[11px] text-muted-foreground italic">
                  Rate card available once actuary publishes pricing.
                </p>
              </div>
            )}
            </div>{/* end inner content wrapper */}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center px-6 text-center">
            <p className="text-sm text-muted-foreground">
              {noRoundsYet
                ? 'Dispatch plans from the Plans tab to start a round.'
                : 'Select a plan above to view pricing details'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── RateCardSection ──────────────────────────────────────────────────────────

function RateCardSection({ result, rfqId }: { result: RateCardResult; rfqId: string }) {
  const [waterfallOpen, setWaterfallOpen] = useState(true);

  function fmtINRLocal(n: number) {
    if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
    if (n >= 100_000)    return `₹${(n / 100_000).toFixed(2)}L`;
    return `₹${n.toLocaleString('en-IN')}`;
  }

  function fmtDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function relTimeLocal(iso: string) {
    const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
    if (h < 1)  return 'just now';
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    if (d < 7)  return `${d}d ago`;
    return fmtDate(iso);
  }

  const { card, perPlan, waterfall, waterfallPickers } = result;

  const identityRows: { label: string; value: string }[] = [
    { label: 'Card ref',    value: card.ref },
    { label: 'Insurer',     value: card.insurer },
    { label: 'Product UIN', value: card.productUIN },
    { label: 'Filing',      value: `${card.filingYear} ${card.version}` },
    { label: 'Effective',   value: `${fmtDate(card.effectiveFrom)} – ${fmtDate(card.effectiveTo)}` },
    { label: 'Rate basis',  value: card.rateBasis },
  ];

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 bg-muted/30 border-b border-border/40 flex items-center justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Rate Card</p>
        <div className="flex items-center gap-2">
          <span className={cn(
            'text-[9px] font-bold px-1.5 py-0.5 rounded-full border',
            result.isLiveRun
              ? 'bg-green-50 text-green-700 border-green-200'
              : 'bg-amber-50 text-amber-700 border-amber-200',
          )}>
            {result.isLiveRun ? 'LIVE RUN' : 'SEED DATA'}
          </span>
          <span className="text-[10px] text-muted-foreground">Priced {relTimeLocal(result.pricedAt)}</span>
        </div>
      </div>

      {/* 3A — Card Identity */}
      <div className="border-b border-border/40">
        {card.isAllocated && (
          <div className="px-4 py-2 bg-emerald-50/60 border-b border-emerald-100 flex flex-wrap gap-x-3 gap-y-0.5">
            <span className="text-[10px] font-semibold text-emerald-700">Allocated card</span>
            <span className="text-[10px] text-emerald-600">Gross-up ×{card.grossUpFactor}</span>
            <span className="text-[10px] text-emerald-600">GST {card.gstPct}%</span>
            <span className="text-[10px] text-emerald-600">MPH blended {card.mphBlendedPermille}‰</span>
            {card.allocatedAt && (
              <span className="text-[10px] text-emerald-500">Allocated {relTimeLocal(card.allocatedAt)}</span>
            )}
          </div>
        )}
        <div className="grid grid-cols-2">
          {identityRows.map((r, i) => (
            <div key={r.label} className={cn(
              'flex flex-col px-4 py-2 border-border/40',
              i % 2 === 0 ? 'border-r' : '',
              i < identityRows.length - 2 ? 'border-b' : '',
            )}>
              <span className="text-[10px] text-muted-foreground">{r.label}</span>
              <span className="text-[11px] font-medium text-foreground leading-snug">{r.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 3B — Per-Plan Output */}
      <div className="border-b border-border/40">
        <div className="grid grid-cols-4 divide-x divide-border/40">
          {[
            { label: 'Technical',   value: fmtINRLocal(perPlan.technicalPremium),  sub: null },
            { label: 'Negotiated',  value: fmtINRLocal(perPlan.negotiatedPremium), sub: `MF: ${perPlan.modelFactor.toFixed(2)}` },
            { label: 'Final + GST', value: fmtINRLocal(perPlan.finalInclGST),      sub: null },
            { label: 'Per Life',    value: `₹${perPlan.perLife.toLocaleString('en-IN')}`, sub: `${perPlan.lives} lives` },
          ].map(t => (
            <div key={t.label} className="px-3 py-2.5 flex flex-col gap-0.5">
              <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{t.label}</span>
              <span className="text-sm font-bold text-foreground tabular-nums leading-tight">{t.value}</span>
              {t.sub && <span className="text-[10px] text-muted-foreground">{t.sub}</span>}
            </div>
          ))}
        </div>
        <div className="px-4 py-2 border-t border-border/40 flex items-center gap-3">
          {perPlan.feasibility === 'FEASIBLE' ? (
            <span className="text-[10px] font-semibold text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">FEASIBLE ✓</span>
          ) : (
            <span className="text-[10px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-full px-2 py-0.5">BELOW FLOOR ✗</span>
          )}
          <span className="text-[10px] text-muted-foreground">
            Floor: {fmtINRLocal(perPlan.breakEvenFloor)}
            {' '}(factor {(perPlan.breakEvenFloor / perPlan.technicalPremium).toFixed(2)})
          </span>
        </div>
      </div>

      {/* 3C — Waterfall */}
      <div>
        <button
          className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-muted/20 transition-colors"
          onClick={() => setWaterfallOpen(o => !o)}
        >
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Rate build-up · per representative life
          </span>
          <ChevronDown className={cn('size-3.5 text-muted-foreground transition-transform', waterfallOpen && 'rotate-180')} />
        </button>

        {waterfallOpen && (
          <div className="border-t border-border/40">
            {/* Pickers */}
            <div className="px-4 py-2 flex flex-wrap gap-x-4 gap-y-1 bg-muted/10 border-b border-border/40">
              {[
                { label: 'Age band',    value: waterfallPickers.ageBand },
                { label: 'Gender',      value: waterfallPickers.gender },
                { label: 'Hazard',      value: waterfallPickers.hazardClass },
                { label: 'Sum assured', value: `₹${waterfallPickers.sumAssured.toLocaleString('en-IN')}` },
              ].map(p => (
                <span key={p.label} className="text-[10px] text-muted-foreground">
                  {p.label}: <span className="font-medium text-foreground">{p.value}</span>
                </span>
              ))}
            </div>

            {/* Table */}
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-border/40 bg-muted/10">
                  <th className="text-left px-4 py-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Layer</th>
                  <th className="text-right px-3 py-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">/mille</th>
                  <th className="text-right px-4 py-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">₹ Premium</th>
                  <th className="text-left px-3 py-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Note</th>
                </tr>
              </thead>
              <tbody>
                {waterfall.map((row, i) => (
                  <tr key={i} className={cn(
                    'border-b border-border/10 last:border-0',
                    row.isFinal ? 'bg-muted/30 font-semibold' : 'hover:bg-muted/10',
                  )}>
                    <td className={cn('px-4 py-2 text-foreground leading-snug', row.isFinal && 'font-bold')}>{row.layer}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{row.permille.toFixed(2)}</td>
                    <td className={cn('px-4 py-2 text-right tabular-nums', row.isFinal ? 'text-foreground font-bold' : 'text-muted-foreground')}>
                      ₹{row.premium.toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground italic text-[10px]">{row.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Footer link */}
      <div className="px-4 py-2.5 border-t border-border/40">
        <a
          href={`/rfqs/${rfqId}/commercial-rate-card`}
          className="text-[11px] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
        >
          View full rate card <ArrowRight className="size-3" />
        </a>
      </div>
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
