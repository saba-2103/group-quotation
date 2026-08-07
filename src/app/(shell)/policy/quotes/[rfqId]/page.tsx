'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  EllipsisVertical,
  Plus,
  ArrowUpDown,
  SquareSplitHorizontal,
  Pencil,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Building2,
  Calendar,
  CalendarDays,
  User,
  Tag,
  ArrowDown01,
  ArrowDown10,
  Lock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ClipboardList,
  Users,
  Package,
  Truck,
  BarChart2,
  Info,
  FileText,
  Upload,
  Cpu,
  Check,
  ShieldUser,
  GitPullRequest,
  Briefcase,
  Clock4,
  Clock,
  Trash2,
  Copy,
  Gift,
  Loader2,
  ToggleLeft,
  Wrench,
  FileSpreadsheet,
  Clipboard,
  Download,
  ArrowLeftRight,
  ChevronDown as ChevronDownIcon,
  Search,
  LayoutDashboard,
  History,
  NotebookPen,
  Settings2,
  Link2,
  AlertCircle,
  Sparkles,
  Mail,
  Eye,
  Printer,
  ShieldCheck,
  ListChecks,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { HistoryTab } from '../../proposals/[proposalId]/history-tab';
import type { HistoryTabData, HistoryEntry } from '../../proposals/[proposalId]/history-tab';
import { NotesTab } from '../../proposals/[proposalId]/notes-tab';
import { NegotiationTabContent } from './negotiation-tab';
import { uploadStore } from '@/lib/upload-store';
import { RfqBundleProvider, useRfqBundle } from '@/context/RfqBundleContext';
import { useBreadcrumbStore } from '@/stores/breadcrumbStore';
import {
  computeVersionProfitability,
  computeReadinessGates,
  computeMilestoneSpine,
} from '@/lib/computations';
import {
  BusinessType,
  RfqStatus,
  VersionStatus,
  LivesCovered,
  GateStatus,
  MilestoneState,
  CensusQuality,
  PlanHandoffStatus,
  SchemeType,
  IntermediaryType,
  SumAssuredBasis,
  DeviationApprovalStage,
  CoverPattern,
  TermBasis,
  RiskTermClassification,
  ParticipationType,
  SchemeUsage,
  PricingBasis,
} from '@/lib/types';
import type { QuoteVersion, RfqBundle, Document, Subsidiary, QuoteLocation, MphProfile, MphAppetite, PriorPolicy, GradeRow } from '@/lib/types';
import { INDIAN_CITIES, searchCities } from '@/lib/data/indian-cities';
import { GTL_PRODUCTS } from '@/lib/data/gtl-products';
import { DocumentType, DocumentStatus } from '@/lib/types';
import { createSubsidiary, updateSubsidiary, deleteSubsidiary, updateRfq, updateHeadcount, updateCensusSummary, bulkImportMembers, createQuoteVersion, createPlan } from '@/lib/api/quotation-client';
import type { Milestone } from '@/lib/computations';

// ─── History seed data by RFQ stage ───────────────────────────────────────────

function seedQuoteHistory(rfqId: string, statusStage: string, employerName: string, versions: QuoteVersion[]): HistoryEntry[] {
  const base = '2026-06-';
  const t = (day: number, h: number, m: number) =>
    `${base}${String(day).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`;

  const entries: HistoryEntry[] = [];
  let id = 1;
  const e = (ts: string, event: HistoryEntry['event'], actor: string, detail: string, target?: string) => {
    entries.push({ id: `${rfqId}-h${id++}`, ts, event, actor, detail, target });
  };

  // All RFQs start with creation
  e(t(15, 9, 0), 'STATUS_CHANGED', 'System', `RFQ created for ${employerName}`, rfqId);

  if (statusStage === 'DATA_PENDING') return entries;

  // Setup complete
  e(t(16, 10, 30), 'STATUS_CHANGED', 'System', 'Quote setup completed — scheme type, plan structure, and benefits configured');
  e(t(16, 11, 15), 'NOTE_ADDED', 'Priya Mehta', 'Initial quote parameters locked per broker requirement');

  // Census
  e(t(17, 9, 0), 'CENSUS_UPLOADED', 'Priya Mehta', `Census file uploaded — ${versions.length > 0 ? '312' : '150'} members`, 'census.xlsx');
  e(t(17, 9, 45), 'STATUS_CHANGED', 'System', 'Census validation passed — 0 errors, 2 warnings');
  e(t(17, 14, 20), 'CENSUS_PRICED', 'AutoUW Engine', 'Auto-underwriting completed — risk class assigned to all members');

  if (statusStage === 'CENSUS_CLEANED' || statusStage === 'EXPERIENCE_NORMALIZED') return entries;

  // Versions
  const vCount = Math.min(versions.length, 3);
  for (let i = 0; i < vCount; i++) {
    const v = versions[i];
    e(t(18 + i, 10, 0), 'STATUS_CHANGED', 'Priya Mehta', `Version ${v.versionNo} "${v.name}" created`, v.id);
  }

  if (statusStage === 'BENEFITS_READY') return entries;

  // Pricing
  e(t(22, 9, 0), 'STATUS_CHANGED', 'System', 'Pricing requested — versions submitted to actuary desk');
  e(t(22, 9, 5), 'NOTE_ADDED', 'System', 'UW referral triggered — sum assured exceeds FCL threshold for Version 1');

  if (statusStage === 'PRICING_REQUESTED' || statusStage === 'PRICING' || statusStage === 'PRICING_IN_PROGRESS') return entries;

  // UW Review
  e(t(23, 11, 0), 'STATUS_CHANGED', 'Rahul Kapoor', 'UW review started — risk assessment in progress');
  e(t(23, 15, 30), 'NOTE_ADDED', 'Rahul Kapoor', 'Occupational hazard loading applied to warehouse employee segment');
  e(t(24, 10, 0), 'STATUS_CHANGED', 'Rahul Kapoor', 'UW review completed — approved with conditions');

  if (statusStage === 'UW_REVIEW') return entries;

  // Actuary pricing done
  e(t(25, 9, 0), 'CENSUS_PRICED', 'Actuarial Desk', 'Final premium rates calculated for all versions');
  e(t(25, 10, 0), 'STATUS_CHANGED', 'System', 'Quote generated — ready for negotiation');

  if (statusStage === 'QUOTE_GENERATED') return entries;

  // Negotiation (for SHARED, NEGOTIATION, FINAL, ISSUED)
  e(t(26, 9, 0), 'STATUS_CHANGED', 'Priya Mehta', 'Rate card sent to broker for review');
  e(t(26, 14, 0), 'NOTE_ADDED', 'Priya Mehta', 'Broker requested 5% discount on GTL premium — escalated to UW');

  if (statusStage === 'SHARED' || statusStage === 'NEGOTIATION') return entries;

  // Final / Issued
  e(t(27, 11, 0), 'STATUS_CHANGED', 'Rahul Kapoor', 'Counter-offer approved — 3% discount applied');
  e(t(27, 15, 0), 'STATUS_CHANGED', 'Priya Mehta', 'Broker accepted final terms');
  e(t(28, 9, 0), 'SNAPSHOT_FROZEN', 'System', `Version ${versions[0]?.versionNo ?? 1} frozen for proposal handoff`, versions[0]?.id);
  e(t(28, 9, 30), 'STATUS_CHANGED', 'System', 'RFQ finalized — proposal created');

  if (statusStage === 'FINAL') return entries;

  e(t(29, 10, 0), 'DOCUMENT_COLLECTED', 'System', 'Policy schedule generated and attached', 'policy-schedule.pdf');
  e(t(29, 14, 0), 'STATUS_CHANGED', 'System', 'Policy issued');

  return entries;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function relTime(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 60)   return `${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24)    return `${hrs}h`;
  const days = Math.round(hrs / 24);
  if (days < 30)   return `${days}d`;
  return `${Math.round(days / 30)}mo`;
}

function labelForBusinessType(t: BusinessType) {
  const map: Record<BusinessType, string> = {
    [BusinessType.NEW]: 'New Business',
    [BusinessType.RENEWAL]: 'Renewal',
    [BusinessType.TAKEOVER]: 'Takeover',
  };
  return map[t] ?? t;
}

function stateAgeColor(iso: string, active: boolean): string {
  if (!active) return 'text-muted-foreground/60';
  const days = Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 7)  return 'text-emerald-600';
  if (days <= 30) return 'text-amber-600';
  return 'text-rose-600';
}

function fmtFclPattern(p?: string): string {
  const map: Record<string, string> = {
    NONE: 'None',
    OVERALL: 'Overall',
    BY_GRADE: 'By Grade',
    BY_AGE_BAND: 'By Age Band',
    BY_GENDER: 'By Gender',
    BY_CATEGORY: 'By Category',
  };
  return p ? (map[p] ?? p) : '—';
}

function labelForSchemeType(t: SchemeType) {
  const map: Record<SchemeType, string> = {
    [SchemeType.EMPLOYER_OBLIGATORY]: 'Employer Obligatory',
    [SchemeType.EMPLOYER_VOLUNTARY]: 'Employer Voluntary',
    [SchemeType.AFFINITY]: 'Affinity',
    [SchemeType.MICRO]: 'Micro',
    [SchemeType.LENDER_BORROWER]: 'Lender–Borrower',
  };
  return map[t] ?? t;
}

function labelForLivesCovered(l: LivesCovered) {
  const map: Record<LivesCovered, string> = {
    [LivesCovered.MEMBER_ONLY]: 'Employee Only',
    [LivesCovered.MEMBER_SPOUSE]: 'Member + Spouse',
    [LivesCovered.FAMILY_VARIANTS]: 'Family',
  };
  return map[l] ?? l;
}

// Stage tracker configuration
const STAGES = [
  { key: RfqStatus.DATA_PENDING, label: 'Draft' },
  { key: RfqStatus.PRICING, label: 'Evaluated' },
  { key: RfqStatus.UW_REVIEW, label: 'Rated' },
  { key: RfqStatus.QUOTE_GENERATED, label: 'Submitted' },
  { key: RfqStatus.SHARED, label: 'Sent' },
] as const;

const STAGE_ORDER = [
  RfqStatus.DATA_PENDING,
  RfqStatus.CENSUS_CLEANED,
  RfqStatus.EXPERIENCE_NORMALIZED,
  RfqStatus.BENEFITS_READY,
  RfqStatus.PRICING,
  RfqStatus.PRICING_IN_PROGRESS,
  RfqStatus.UW_REVIEW,
  RfqStatus.QUOTE_GENERATED,
  RfqStatus.SHARED,
  RfqStatus.NEGOTIATION,
  RfqStatus.FINAL,
  RfqStatus.ISSUED,
  RfqStatus.REJECTED,
];

function getStageIndex(status: RfqStatus) {
  return STAGE_ORDER.indexOf(status);
}
const BUCKET_FIX_ROUTES: Record<number, string> = {
  1: 'quote-info',
  2: 'census-workbench',
  3: 'plans',
  4: 'sales-dispatch',
  5: 'commercial-rate-card',
};

// ─── Readiness & Milestone sub-components ────────────────────────────────────

function GateIcon({ status }: { status: GateStatus }) {
  if (status === GateStatus.PASS)
    return <CheckCircle2 className="size-3 text-green-600 shrink-0" />;
  if (status === GateStatus.WARN)
    return <AlertTriangle className="size-3 text-amber-500 shrink-0" />;
  return <XCircle className="size-3 text-destructive shrink-0" />;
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

function ReadinessPanel({
  report,
  rfqId,
}: {
  report: ReturnType<typeof computeReadinessGates>;
  rfqId: string;
}) {
  const base = `/rfqs/${rfqId}`;

  return (
    <div className="flex flex-col gap-3 p-4">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <p className="text-base font-semibold text-foreground">Readiness Checklist</p>
        <div className="flex items-center gap-1.5">
          {report.failingCount > 0 ? (
            <>
              <AlertTriangle className="size-3.5 text-amber-500 shrink-0" />
              <span className="text-xs font-medium text-amber-600">
                {report.failingCount} bucket{report.failingCount !== 1 ? 's' : ''} failing
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="size-3.5 text-green-600 shrink-0" />
              <span className="text-xs font-medium text-green-600">All gates passing</span>
            </>
          )}
        </div>
      </div>

      {/* Bucket cards */}
      <div className="flex flex-col gap-2">
        {report.buckets.map((bucket) => {
          const fixRoute = `${base}/${BUCKET_FIX_ROUTES[bucket.bucketNo] ?? 'quote-info'}`;
          const isPass = bucket.overall === GateStatus.PASS;
          const isFail = bucket.overall === GateStatus.FAIL;
          const BucketIcon = isPass ? CheckCircle2 : isFail ? XCircle : AlertTriangle;
          const bucketIconCls = isPass ? 'text-green-600' : isFail ? 'text-destructive' : 'text-amber-500';
          return (
            <div key={bucket.bucketNo} className="rounded-xl border border-border overflow-hidden">
              {/* Bucket header */}
              <div className="flex items-center justify-between pl-3 pr-2 py-2 border-b border-border/40">
                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                  <BucketIcon className={cn('size-3.5 shrink-0', bucketIconCls)} />
                  <span className="text-[11px] font-medium text-foreground uppercase tracking-wide truncate">
                    {bucket.label}
                  </span>
                </div>
                <Link href={fixRoute} className="p-1 rounded hover:bg-muted shrink-0">
                  <ChevronRight className="size-3.5 text-muted-foreground" />
                </Link>
              </div>
              {/* Gate items */}
              <div className="flex flex-col gap-2 pl-3 pr-2 py-2">
                {bucket.gates.map((g) => {
                  const isGatePass = g.status === GateStatus.PASS;
                  const isGateFail = g.status === GateStatus.FAIL;
                  const GIcon = isGatePass ? CheckCircle2 : isGateFail ? XCircle : AlertTriangle;
                  const gIconCls = isGatePass ? 'text-green-600' : isGateFail ? 'text-destructive' : 'text-amber-500';
                  return (
                    <div key={g.key} className="flex items-start justify-between gap-2 pl-2">
                      <div className="flex items-start gap-1.5 flex-1 min-w-0">
                        <GIcon className={cn('size-3.5 shrink-0 mt-px', gIconCls)} />
                        <span className={cn(
                          'text-[11px] leading-4',
                          isGatePass ? 'text-muted-foreground' : 'text-foreground',
                        )}>
                          {g.label}
                        </span>
                      </div>
                      {isGateFail && (
                        <Link
                          href={fixRoute}
                          className="text-[11px] font-medium text-foreground hover:underline shrink-0 leading-4"
                        >
                          Fix
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Horizontal milestone strip — shown below the header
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
            {/* Badge + label side-by-side */}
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
            {/* Connector */}
            {!isLast && (
              <div className={cn('h-0.5 flex-1 min-w-[6px] mx-1.5', connectorCls)} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// Documents panel — shown in the right column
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
          <div
            key={doc.documentId}
            className="rounded-lg border border-border bg-card px-3 py-2 flex flex-col gap-1"
          >
            <div className="flex items-start gap-2">
              <div className="mt-0.5 shrink-0">
                {isUploaded
                  ? <Upload className="size-3 text-muted-foreground" />
                  : <Cpu className="size-3 text-violet-400" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium leading-tight truncate">{doc.name}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {DOC_TYPE_LABEL[doc.type]}
                </p>
              </div>
              <span
                className={cn(
                  'shrink-0 text-[9px] font-medium border rounded-full px-1.5 py-0.5',
                  meta.className
                )}
              >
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

function MilestonesPanel({ milestones }: { milestones: Milestone[] }) {
  const PIM_BOUNDARY = 10;
  return (
    <div className="flex flex-col">
      {milestones.map((m, idx) => {
        const isBoundary = m.milestoneNo === PIM_BOUNDARY;
        const isLast = idx === milestones.length - 1;
        const connectorDone = m.state === MilestoneState.DONE;
        return (
          <div key={m.milestoneNo}>
            {isBoundary && (
              <div className="flex items-center gap-1.5 my-2">
                <div className="h-px flex-1 bg-border" />
                <span className="text-[9px] text-muted-foreground whitespace-nowrap">
                  Quotation / PIM
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>
            )}
            <div className="flex items-start gap-2 py-0.5">
              {/* Dot + connector */}
              <div className="flex flex-col items-center mt-1 shrink-0">
                <MilestoneDot state={m.state} />
                {!isLast && (
                  <div
                    className={cn(
                      'w-px flex-1 min-h-[14px]',
                      connectorDone ? 'bg-primary/40' : 'bg-border'
                    )}
                  />
                )}
              </div>
              {/* Label row */}
              <div className="flex items-center gap-1.5 pb-1 min-w-0 flex-1">
                <span className="text-[10px] text-muted-foreground w-5 shrink-0">
                  M{m.milestoneNo}
                </span>
                <span
                  className={cn(
                    'text-[11px] truncate',
                    m.state === MilestoneState.DONE
                      ? 'text-foreground'
                      : m.state === MilestoneState.IN_PROGRESS
                        ? 'text-foreground font-semibold'
                        : 'text-muted-foreground'
                  )}
                >
                  {m.label}
                </span>
                {m.state === MilestoneState.IN_PROGRESS && (
                  <Badge
                    variant="default"
                    className="text-[8px] h-3.5 px-1 shrink-0"
                  >
                    Now
                  </Badge>
                )}
                {m.milestoneNo >= PIM_BOUNDARY && (
                  <Badge
                    variant="secondary"
                    className="text-[8px] h-3.5 px-1 shrink-0"
                  >
                    PIM
                  </Badge>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}// ─── Workbench tile config ───────────────────────────────────────────────────────────

const LAUNCHPAD_TILES = [
  { label: 'Quote Setup',         route: 'quote-info',             bucketNo: 1, icon: ClipboardList, countKey: 'versions'  as const },
  { label: 'Census & Members',    route: 'census-workbench',     bucketNo: 2, icon: Users,         countKey: 'members'   as const },
  { label: 'Plans',               route: 'plans',                bucketNo: 3, icon: Package,       countKey: 'plans'     as const },
  { label: 'Underwriting',        route: 'sales-dispatch',       bucketNo: 4, icon: Truck,         countKey: null },
  { label: 'Pricing & Quote Pack',route: 'commercial-rate-card', bucketNo: 5, icon: BarChart2,     countKey: 'documents' as const },
];

function tileTone(pct: number) {
  if (pct === 100) return 'text-green-700 bg-green-50 border-green-200';
  if (pct >= 50)  return 'text-amber-700 bg-amber-50 border-amber-200';
  if (pct > 0)    return 'text-orange-700 bg-orange-50 border-orange-200';
  return 'text-muted-foreground bg-muted/30 border-border';
}

function tileToneLabel(pct: number) {
  if (pct === 100) return 'On Track';
  if (pct >= 50)  return 'In Progress';
  if (pct > 0)    return 'Started';
  return 'Pending';
}

// ─── Deal profile helpers ───────────────────────────────────────────────────────────

function ProfileSection({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-xl border border-border bg-card px-3 pt-2.5 pb-3', className)}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 border-b border-border/40 pb-1">
        {title}
      </p>
      {children}
    </div>
  );
}

function ProfileRow({
  label,
  value,
}: {
  label: string;
  value: string | number | undefined | null;
}) {
  return (
    <div className="flex justify-between py-1 border-b border-border/40 last:border-0">
      <span className="text-[10px] text-muted-foreground shrink-0 w-28">{label}</span>
      <span className="text-[10px] font-medium text-right truncate">{value ?? '—'}</span>
    </div>
  );
}

function QualityChip({ q }: { q: CensusQuality }) {
  if (q === CensusQuality.G)
    return (
      <span className="inline-flex items-center gap-1 text-[9px] font-medium text-green-700 bg-green-50 border border-green-200 rounded-full px-1.5 py-0.5">
        <CheckCircle2 className="size-2.5" /> Good
      </span>
    );
  if (q === CensusQuality.A)
    return (
      <span className="inline-flex items-center gap-1 text-[9px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-1.5 py-0.5">
        <AlertTriangle className="size-2.5" /> Average
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-[9px] font-medium text-destructive bg-destructive/5 border border-destructive/20 rounded-full px-1.5 py-0.5">
      <XCircle className="size-2.5" /> Poor
    </span>
  );
}
// ─── Version card helpers ────────────────────────────────────────────────────

const STATUS_META: Record<VersionStatus, { label: string; className: string }> = {
  [VersionStatus.DRAFT]:             { label: 'Draft',             className: 'bg-neutral-600 text-white' },
  [VersionStatus.UW_REFERRED]:       { label: 'UW Referred',       className: 'bg-amber-500 text-white' },
  [VersionStatus.EVALUATED]:         { label: 'Evaluated',         className: 'bg-blue-500 text-white' },
  [VersionStatus.PRICING_REQUESTED]: { label: 'Pricing Requested', className: 'bg-amber-500 text-white' },
  [VersionStatus.RATED]:             { label: 'Rated',             className: 'bg-blue-600 text-white' },
  [VersionStatus.SUBMITTED]:         { label: 'Submitted',         className: 'bg-blue-600 text-white' },
  [VersionStatus.SHARED]:            { label: 'Sent to Client',    className: 'bg-blue-600 text-white' },
  [VersionStatus.SENT_TO_CLIENT]:    { label: 'Sent to Client',    className: 'bg-blue-600 text-white' },
  [VersionStatus.SELECTED]:          { label: 'Selected',          className: 'bg-amber-500 text-white' },
  [VersionStatus.FROZEN]:            { label: 'Active',            className: 'bg-emerald-600 text-white' },
  [VersionStatus.ARCHIVED]:          { label: 'Archived',          className: 'bg-gray-400 text-white' },
  [VersionStatus.WITHDRAWN]:         { label: 'Withdrawn',         className: 'bg-rose-500 text-white' },
};

function fmtINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

// ─── Member Groups Tab (M2P) ─────────────────────────────────────────────────

import { M2PRow, getM2PRows, setM2PRows, useM2PRows } from './m2p-store';
import { ColumnMappingPanel } from '@/components/census/ColumnMappingPanel';
import { VirtualizedRoster, validateInlineRepairValue } from '@/components/census/roster';
import type { CensusMember } from '@/components/census/roster';
import {
  blendedGroupAverages,
  getVersionCache,
  resolveVersionMeta,
  resolveVersionCensus,
  resolveVersionGroups,
  useVersionCacheSync,
} from './version-detail-store';
import {
  priceVersion,
  pricePlans,
  type VersionPricing,
} from '@/lib/pricing/premium';
import { duplicateVersion, deleteVersion } from './version-actions';
import { setActiveVersionInSession, setVersionStatusInSession } from '@/lib/version-session-store';

const DEFAULT_AGE_BANDS = ['18–30', '31–40', '41–50', '51–60', '61–65'];
const GENDER_OPTIONS = ['Any', 'Male', 'Female'];

function MemberGroupsTab() {
  const { bundle } = useRfqBundle();
  const rfqId = bundle.rfqId;
  const rows = useM2PRows(rfqId);

  // Derive available locations from the quote's own location list, falling back
  // to the MPH's registered city when nothing has been captured in Quote Setup yet.
  const locations: string[] = React.useMemo(() => {
    const locs = new Set<string>();
    for (const loc of bundle.locations ?? []) locs.add(loc.city);
    if (locs.size === 0) {
      const party = QUOTE_PARTY_REGISTRY.find(p => p.companyName === bundle.employerName);
      if (party?.city) locs.add(party.city);
    }
    if (locs.size === 0) return ['All locations'];
    return ['All locations', ...Array.from(locs)];
  }, [bundle.employerName, bundle.locations]);

  const totalLives = bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;

  function addRow() {
    const newRow: M2PRow = {
      id: `m2p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      location: locations[0] ?? 'All',
      ageBand: 'Any',
      gender: 'Any',
      groupName: `Group ${rows.length + 1}`,
    };
    setM2PRows(rfqId, [...rows, newRow]);
    forceUpdate();
  }

  function updateRow(id: string, patch: Partial<M2PRow>) {
    setM2PRows(rfqId, rows.map(r => r.id === id ? { ...r, ...patch } : r));
    forceUpdate();
  }

  function removeRow(id: string) {
    setM2PRows(rfqId, rows.filter(r => r.id !== id));
    forceUpdate();
  }

  // Group view: pivot rows by groupName
  const groups = React.useMemo(() => {
    const map = new Map<string, M2PRow[]>();
    for (const r of rows) {
      const existing = map.get(r.groupName) ?? [];
      existing.push(r);
      map.set(r.groupName, existing);
    }
    return Array.from(map.entries()).map(([name, groupRows]) => ({
      name,
      rows: groupRows,
      description: groupRows.map(r => {
        const parts: string[] = [];
        if (r.location !== 'All locations' && r.location !== 'Any') parts.push(r.location);
        if (r.ageBand !== 'Any') parts.push(r.ageBand);
        if (r.gender !== 'Any') parts.push(r.gender);
        return parts.length ? parts.join(', ') : 'All';
      }).join(' | '),
    }));
  }, [rows]);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
        <div>
          <p className="text-body font-semibold text-foreground">Member Groups</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Define member-to-plan mapping rules. Each row assigns a dimension slice to a group.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {totalLives > 0 && (
            <span className="text-[11px] text-muted-foreground px-2 py-1 rounded-md border border-border/40 bg-muted/30">
              {totalLives.toLocaleString('en-IN')} total lives
            </span>
          )}
          <Button size="sm" className="gap-1.5" onClick={addRow}>
            <Plus className="size-3" /> Add Rule
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        <div className="flex flex-col gap-6">

          {/* ── M2P Grid (flat rules table) ── */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <h3 className="text-sm font-semibold text-foreground">Mapping Rules</h3>
              <span className="text-[10px] text-muted-foreground">{rows.length} rule{rows.length !== 1 ? 's' : ''} → {groups.length} group{groups.length !== 1 ? 's' : ''}</span>
            </div>

            {rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border/40 bg-muted/10 p-10 flex flex-col items-center gap-3 text-center">
                <Users className="size-7 text-muted-foreground/30" />
                <div>
                  <p className="text-sm font-medium text-foreground">No mapping rules yet</p>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Add rules to define how members are sliced into groups. Each group will map to one plan.
                  </p>
                </div>
                <Button size="sm" onClick={addRow} className="gap-1.5 mt-1">
                  <Plus className="size-3" /> Add first rule
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-border overflow-hidden">
                {/* Header */}
                <div className="grid items-center px-4 py-2 border-b border-border/40 bg-muted/10"
                  style={{ gridTemplateColumns: '2.5rem 1.5fr 1.2fr 1fr 1.5fr auto' }}>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">#</span>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">Location</span>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">Age Band</span>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">Gender</span>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">→ Group</span>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70"></span>
                </div>
                {/* Rows */}
                <div className="divide-y divide-border/40">
                  {rows.map((row, idx) => (
                    <div key={row.id} className="grid items-center px-4 py-2.5 hover:bg-muted/5 transition-colors"
                      style={{ gridTemplateColumns: '2.5rem 1.5fr 1.2fr 1fr 1.5fr auto' }}>
                      <span className="text-[11px] font-mono text-muted-foreground">{idx + 1}</span>
                      <select
                        value={row.location}
                        onChange={(e) => updateRow(row.id, { location: e.target.value })}
                        className="h-7 rounded border border-border/60 bg-background px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring w-[95%]">
                        {locations.map(l => <option key={l} value={l}>{l}</option>)}
                        <option value="Any">Any</option>
                      </select>
                      <select
                        value={row.ageBand}
                        onChange={(e) => updateRow(row.id, { ageBand: e.target.value })}
                        className="h-7 rounded border border-border/60 bg-background px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring w-[95%]">
                        <option value="Any">Any</option>
                        {DEFAULT_AGE_BANDS.map(b => <option key={b} value={b}>{b}</option>)}
                      </select>
                      <select
                        value={row.gender}
                        onChange={(e) => updateRow(row.id, { gender: e.target.value })}
                        className="h-7 rounded border border-border/60 bg-background px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring w-[95%]">
                        {GENDER_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                      </select>
                      <input
                        value={row.groupName}
                        onChange={(e) => updateRow(row.id, { groupName: e.target.value })}
                        className="h-7 rounded border border-border/60 bg-background px-2 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-ring w-[95%]"
                        placeholder="Group name"
                      />
                      <button
                        type="button"
                        onClick={() => removeRow(row.id)}
                        className="p-1 rounded hover:bg-muted text-muted-foreground/50 hover:text-destructive transition-colors">
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
                {/* Footer */}
                <div className="flex items-center px-4 py-2 border-t border-border/40 bg-muted/5">
                  <Button size="sm" variant="ghost" className="h-7 text-[11px] gap-1 text-muted-foreground hover:text-foreground px-2" onClick={addRow}>
                    <Plus className="size-3" /> Add rule
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* ── Group Summary (pivoted view) ── */}
          {groups.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-sm font-semibold text-foreground">Group Summary</h3>
                <span className="text-[10px] text-muted-foreground">{groups.length} group{groups.length !== 1 ? 's' : ''} · 1 plan per group</span>
              </div>
              <div className="rounded-xl border border-border overflow-hidden">
                <div className="grid items-center px-4 py-2 border-b border-border/40 bg-muted/10"
                  style={{ gridTemplateColumns: '1.5fr 2fr 0.7fr' }}>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">Group</span>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">Rules</span>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70 text-right">Rows</span>
                </div>
                <div className="divide-y divide-border/40">
                  {groups.map((g) => (
                    <div key={g.name} className="grid items-center px-4 py-3 hover:bg-muted/5 transition-colors"
                      style={{ gridTemplateColumns: '1.5fr 2fr 0.7fr' }}>
                      <div>
                        <p className="text-[12px] font-semibold text-foreground">{g.name}</p>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">{g.description}</p>
                      <span className="text-[12px] tabular-nums text-foreground text-right font-medium">{g.rows.length}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

// ─── Proposal Handoff Session Store ──────────────────────────────────────────

interface HandoffProposal {
  proposalId: string;
  rfqId: string;
  versionId: string;
  versionNo: number;
  versionName: string;
  employerName: string;
  totalPremium: number | null;
  perLifePremium: number | null;
  lives: number;
  planCount: number;
  planNames: string[];
  createdAt: string;
}

const _handoffProposals: HandoffProposal[] = [];

function getHandoffProposals() { return _handoffProposals; }
function addHandoffProposal(p: HandoffProposal) { _handoffProposals.push(p); }

// ─── Quote → proposal snapshot ───────────────────────────────────────────────
// Builds the Quote Snapshot payload the proposal detail page renders, from the real
// quote bundle. Fields the quote has no source for (insurer, TPA, rate-card tables,
// benefit narratives) are left undefined rather than filled with placeholders.

function buildQuoteSnapshot(args: {
  proposalId: string;
  rfqId: string;
  bundle: RfqBundle;
  frozenVersion: QuoteVersion;
  plans: import('@/lib/types').Plan[];
  totalPremium: number | null;
  perLifePremium: number | null;
  lives: number;
  handoffAt: string;
}) {
  const { proposalId, rfqId, bundle, frozenVersion, plans, totalPremium, perLifePremium, lives, handoffAt } = args;
  const members = bundle.members ?? [];

  const pct = (n: number) => (members.length > 0 ? Math.round((n / members.length) * 100) : 0);
  const distribution = (key: (m: import('@/lib/types').Member) => string | undefined) => {
    const counts = new Map<string, number>();
    members.forEach((m) => {
      const v = key(m);
      if (!v) return;
      counts.set(v, (counts.get(v) ?? 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  };

  const ageOf = (dob: string) => Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 3600 * 1000));
  const ageBandOf = (age: number) => (age <= 30 ? '18–30' : age <= 45 ? '31–45' : age <= 55 ? '46–55' : '56+');

  const genders = distribution((m) => (m.gender === 'M' ? 'M' : m.gender === 'F' ? 'F' : undefined));
  const maleCount = genders.find(([g]) => g === 'M')?.[1] ?? 0;
  const femaleCount = genders.find(([g]) => g === 'F')?.[1] ?? 0;

  // Cohorts follow the grade split the version was priced on, falling back to census grades.
  const gradeRows = bundle.headcountData?.grades ?? [];
  const cohorts = gradeRows.length > 0
    ? gradeRows.map((g) => ({ label: g.grade, count: g.lives }))
    : distribution((m) => m.grade).map(([label, count]) => ({ label, count }));

  const fclPattern = bundle.fclPolicy?.byVersion?.[frozenVersion.id] ?? bundle.fclPolicy?.quoteDefault;
  const FCL_LABEL: Record<string, string> = {
    NONE: 'No free cover limit', OVERALL: 'Overall', BY_GRADE: 'By grade',
    BY_AGE_BAND: 'By age band', BY_GENDER: 'By gender', BY_CATEGORY: 'By category',
  };

  const siValue = (p: import('@/lib/types').Plan) =>
    p.flatSi != null ? `₹${p.flatSi.toLocaleString('en-IN')} flat`
      : p.salaryMultiple != null ? `${p.salaryMultiple}× Annual CTC`
      : p.gradeSlabs?.length ? `By grade (${p.gradeSlabs.length} slabs)`
      : '—';

  const SI_BASIS_LABEL: Record<string, string> = {
    FLAT: 'Flat sum assured', SALARY_MULTIPLE: 'Multiple of CTC', GRADE_SLAB: 'Grade slab',
  };

  const schemeFamily = (['GTL', 'GCL', 'GMC', 'GPA'] as const).includes(bundle.lob as 'GTL')
    ? (bundle.lob as 'GTL' | 'GCL' | 'GMC' | 'GPA')
    : 'GTL';

  return {
    quoteId: rfqId,
    quoteVersionId: frozenVersion.id,
    handoffId: `HO-${proposalId.replace(/^PRO-/, '')}`,
    // Not a cryptographic digest — the prototype has no decision-bundle hashing.
    decisionBundleHash: frozenVersion.id,
    handoffAt,
    schemeFamily,
    salesRM: bundle.salesOwner ? { empId: bundle.salesOwner.userId, name: bundle.salesOwner.name } : undefined,
    broker: bundle.brokerName,
    imCode: bundle.intermediaryCode,
    productCode: plans[0]?.productCode,
    productName: plans[0]?.name,
    policyPeriod: bundle.policyConfig?.policyYearStart && bundle.policyConfig?.policyYearEnd
      ? { from: bundle.policyConfig.policyYearStart, to: bundle.policyConfig.policyYearEnd }
      : undefined,
    gracePeriodDays: bundle.policyConfig?.gracePeriodDays,
    paymentMode: bundle.policyConfig?.billingFrequency,
    familyDefinition: bundle.livesCovered === 'MEMBER_ONLY' ? 'Employee only' : 'Employee + family',
    genderMix: members.length > 0 ? { malePercent: pct(maleCount), femalePercent: pct(femaleCount) } : undefined,
    ageBandMix: members.length > 0
      ? distribution((m) => (m.dateOfBirth ? ageBandOf(ageOf(m.dateOfBirth)) : undefined))
          .map(([band, count]) => ({ band, percent: pct(count) }))
      : undefined,
    locationMix: members.some((m) => m.location)
      ? distribution((m) => m.location).map(([city, count]) => ({ city, percent: pct(count) }))
      : undefined,
    planTerms: plans.map((p) => ({
      planRef: `PLN-${p.planId}`,
      productName: p.name,
      sumInsuredBasis: SI_BASIS_LABEL[p.sumAssuredBasis] ?? String(p.sumAssuredBasis),
      sumInsuredValue: siValue(p),
      noEvidenceLimit: fclPattern ? (FCL_LABEL[fclPattern] ?? String(fclPattern)) : '—',
      rateCardRef: p.planId,
      contentHash: p.planId,
      productsCovered: p.benefits?.length ? p.benefits : undefined,
      riders: p.riders?.length ? p.riders.map((r) => r.label || r.code) : undefined,
    })),
    mappingRuleRef: bundle.defaultPlanStructure?.gradeMapping ? 'Grade-mapped allocation' : 'Single allocation',
    aggregateLives: lives,
    aggregateByCohort: cohorts,
    censusEffectiveDate: bundle.effectiveDate ?? handoffAt.slice(0, 10),
    minGroupSizeRequired: plans[0]?.minGroupSize ?? 0,
    // Nothing has reconciled the roster against the quote yet at handoff time.
    reconcileStatus: 'PENDING' as const,
    reconcileCheckedAt: null,
    quotedPremium: totalPremium ?? undefined,
    quotedPerLifePremium: perLifePremium ?? undefined,
    quotedLives: lives,
    quoteCensusFile: members.length > 0
      ? { fileName: `${rfqId}-census.csv`, rowCount: members.length, uploadedAt: handoffAt, uploadedBy: bundle.salesOwner?.name ?? 'Quote handoff' }
      : undefined,
    subsidiaries: (bundle.subsidiaries ?? []).map((s) => ({
      name: s.name, code: s.code,
      billingSplit: s.billingSplitRule,
    })),
    locations: (bundle.locations ?? []).map((l) => ({ city: l.city, state: l.state })),
  };
}

// ─── HandoffToProposalModal ──────────────────────────────────────────────────

function HandoffToProposalModal({
  open,
  onOpenChange,
  rfqId,
  bundle,
  frozenVersion,
  plans,
  priceRun,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  rfqId: string;
  bundle: RfqBundle;
  frozenVersion: QuoteVersion;
  plans: import('@/lib/types').Plan[];
  priceRun: { finalPremiumInclGst: number; perLifePremium: number; lives: number } | null;
}) {
  const router = useRouter();
  const [phase, setPhase] = React.useState<'preview' | 'success'>('preview');
  const [createdProposal, setCreatedProposal] = React.useState<HandoffProposal | null>(null);

  React.useEffect(() => {
    if (open) { setPhase('preview'); setCreatedProposal(null); }
  }, [open]);

  const planNames = plans.map(p => p.name);
  const totalPremium = priceRun?.finalPremiumInclGst ?? null;
  const perLifePremium = priceRun?.perLifePremium ?? null;
  const lives = priceRun?.lives ?? bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;

  function handleConfirm() {
    const proposal: HandoffProposal = {
      proposalId: `PRO-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`,
      rfqId,
      versionId: frozenVersion.id,
      versionNo: frozenVersion.versionNo,
      versionName: frozenVersion.name,
      employerName: bundle.employerName,
      totalPremium,
      perLifePremium,
      lives,
      planCount: plans.length,
      planNames,
      createdAt: new Date().toISOString(),
    };
    // Register in the server-side store so the detail page resolves
    fetch('/api/proposals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        proposalId: proposal.proposalId,
        rfqId: proposal.rfqId,
        versionId: proposal.versionId,
        employerName: proposal.employerName,
        lob: 'GTL',
        schemeType: bundle.schemeType || 'EMPLOYER_OBLIGATORY',
        status: 'INITIATED',
        mintReadiness: { closed: 0, total: 5 },
        memberDrain: null,
        owner: bundle.salesOwner?.name || undefined,
        brokerName: bundle.brokerName,
        finalPremiumInclGst: proposal.totalPremium ?? undefined,
        createdAt: proposal.createdAt,
        quoteSnapshot: buildQuoteSnapshot({
          proposalId: proposal.proposalId,
          rfqId,
          bundle,
          frozenVersion,
          plans,
          totalPremium,
          perLifePremium,
          lives,
          handoffAt: proposal.createdAt,
        }),
      }),
    }).catch(() => {});
    addHandoffProposal(proposal);
    setCreatedProposal(proposal);
    setPhase('success');
  }

  const fmtINRShort = (n: number) => {
    if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)} Cr`;
    if (n >= 100_000) return `₹${(n / 100_000).toFixed(1)}L`;
    return `₹${n.toLocaleString('en-IN')}`;
  };

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        {phase === 'preview' ? (
          <>
            <DialogHeader>
              <DialogTitle>Handoff to Proposal</DialogTitle>
              <DialogDescription>
                Review the quote snapshot below. Confirming will create a proposal entry from this frozen version.
              </DialogDescription>
            </DialogHeader>
            <div className="flex-1 min-h-0 overflow-y-auto py-4 flex flex-col gap-4">
              {/* Employer + Version */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-foreground">{bundle.employerName}</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-medium">
                    <Lock className="size-2.5" /> V{frozenVersion.versionNo} · Frozen
                  </span>
                </div>
              </div>

              {/* KPI bar */}
              <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
                <div className="grid grid-cols-4 divide-x divide-border/30">
                  <div className="px-4 py-3 flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase tracking-wide font-semibold text-muted-foreground">Total Premium</span>
                    <span className="text-lg font-bold tabular-nums text-foreground leading-none">
                      {totalPremium != null ? fmtINRShort(totalPremium) : '—'}
                    </span>
                    {perLifePremium != null && <span className="text-[10px] text-muted-foreground">{fmtINRShort(perLifePremium)} / life</span>}
                  </div>
                  <div className="px-4 py-3 flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase tracking-wide font-semibold text-muted-foreground">Lives</span>
                    <span className="text-lg font-bold tabular-nums text-foreground leading-none">{lives.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="px-4 py-3 flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase tracking-wide font-semibold text-muted-foreground">Plans</span>
                    <span className="text-lg font-bold tabular-nums text-foreground leading-none">{plans.length}</span>
                    <span className="text-[10px] text-muted-foreground truncate">{planNames.join(' · ')}</span>
                  </div>
                  <div className="px-4 py-3 flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase tracking-wide font-semibold text-muted-foreground">Version</span>
                    <span className="text-lg font-bold tabular-nums text-foreground leading-none">V{frozenVersion.versionNo}</span>
                    <span className="text-[10px] text-muted-foreground truncate">{frozenVersion.name}</span>
                  </div>
                </div>
              </div>

              {/* Policy details */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
                  <div className="bg-muted/50 border-b border-border/40 px-3 py-1.5">
                    <span className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground/70">Policy Details</span>
                  </div>
                  <div className="px-3 py-2 text-[11px] flex flex-col gap-1">
                    {[
                      { l: 'Product', v: bundle.productName || '—' },
                      { l: 'Scheme Type', v: bundle.schemeType || '—' },
                      { l: 'Business Type', v: bundle.businessType || '—' },
                      { l: 'Effective Date', v: bundle.effectiveDate ? fmtDate(bundle.effectiveDate) : '—' },
                      { l: 'Broker', v: bundle.brokerName || 'Direct' },
                    ].map(({ l, v }) => (
                      <div key={l} className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">{l}</span>
                        <span className="font-medium text-foreground text-right">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
                  <div className="bg-muted/50 border-b border-border/40 px-3 py-1.5">
                    <span className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground/70">Reference IDs</span>
                  </div>
                  <div className="px-3 py-2 text-[11px] flex flex-col gap-1">
                    {[
                      { l: 'Quote ID', v: rfqId },
                      { l: 'Version', v: frozenVersion.id },
                      { l: 'Version No', v: `V${frozenVersion.versionNo}` },
                    ].map(({ l, v }) => (
                      <div key={l} className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">{l}</span>
                        <span className="font-mono font-medium text-foreground text-right">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Plans list */}
              {plans.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground/70">
                    Plan Terms · {plans.length} plan{plans.length !== 1 ? 's' : ''}
                  </span>
                  {plans.map((p) => (
                    <div key={p.planId} className="rounded-lg border border-border/40 px-3 py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold text-foreground truncate">{p.name}</p>
                        <p className="text-[10px] font-mono text-muted-foreground">{p.planId}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 text-[11px]">
                        <div className="text-center">
                          <p className="text-muted-foreground">SA Basis</p>
                          <p className="font-medium text-foreground">{p.sumAssuredBasis}</p>
                        </div>
                        {p.flatSi && (
                          <div className="text-center">
                            <p className="text-muted-foreground">SI</p>
                            <p className="font-medium text-foreground">{fmtINRShort(p.flatSi)}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={handleConfirm} className="gap-1.5">
                <Check className="size-3.5" /> Confirm Handoff
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Proposal Created</DialogTitle>
              <DialogDescription>
                The quote has been handed off successfully. A new proposal entry has been created.
              </DialogDescription>
            </DialogHeader>
            <div className="py-6 flex flex-col items-center gap-4">
              {/* Success icon */}
              <div className="size-14 rounded-full bg-emerald-50 flex items-center justify-center">
                <CheckCircle2 className="size-7 text-emerald-600" />
              </div>

              {/* Proposal card */}
              {createdProposal && (
                <div className="w-full rounded-xl border border-border bg-card p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-foreground">{createdProposal.proposalId}</p>
                      <p className="text-[11px] text-muted-foreground">{createdProposal.employerName}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                      Created
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div>
                      <p className="text-[9px] uppercase text-muted-foreground">Premium</p>
                      <p className="text-sm font-bold tabular-nums">{createdProposal.totalPremium != null ? fmtINRShort(createdProposal.totalPremium) : '—'}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase text-muted-foreground">Lives</p>
                      <p className="text-sm font-bold tabular-nums">{createdProposal.lives.toLocaleString('en-IN')}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase text-muted-foreground">Plans</p>
                      <p className="text-sm font-bold tabular-nums">{createdProposal.planCount}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase text-muted-foreground">Version</p>
                      <p className="text-sm font-bold tabular-nums">V{createdProposal.versionNo}</p>
                    </div>
                  </div>
                  <div className="text-[10px] text-muted-foreground border-t border-border/40 pt-2">
                    From quote {createdProposal.rfqId} · {fmtDate(createdProposal.createdAt)}
                  </div>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
              <Button onClick={() => { onOpenChange(false); router.push(`/policy/proposals/${createdProposal?.proposalId}`); }} className="gap-1.5">
                Open Proposal <ArrowRight className="size-3.5" />
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── VersionOverviewCard ─────────────────────────────────────────────────────

function VersionOverviewCard({
  version,
  rfqId,
  isActive,
  versionPlans,
  priceRun,
  fclLabel,
  bufferPct,
  isCreating,
  onOpen,
  onDuplicate,
  onDelete,
  acceptanceLetterUploaded,
  onUploadLetter,
  onHandoff,
}: {
  version: QuoteVersion;
  rfqId: string;
  isActive: boolean;
  versionPlans: import('@/lib/types').Plan[];
  priceRun?: { finalPremiumInclGst: number; perLifePremium: number; breakEvenFloor: number; lives: number };
  fclLabel: string;
  bufferPct: number;
  isCreating: boolean;
  onOpen: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  acceptanceLetterUploaded?: boolean;
  onUploadLetter?: () => void;
  onHandoff?: () => void;
}) {
  const { bundle, updateBundle } = useRfqBundle();
  const versionMeta = resolveVersionMeta(rfqId, version.id, version.name, version.note);
  const isFrozen = version.status === VersionStatus.FROZEN;
  const productCount = new Set(versionPlans.map((p) => p.productCode).filter(Boolean)).size;
  const benefitCount = new Set(versionPlans.flatMap((p) => p.benefits ?? [])).size;
  const [fclOption, setFclOption] = React.useState('INHERIT');

  const STATUS_OPTIONS: { value: VersionStatus; label: string }[] = [
    { value: VersionStatus.DRAFT,          label: 'DRAFT'     },
    { value: VersionStatus.SENT_TO_CLIENT, label: 'SENT'      },
    { value: VersionStatus.SELECTED,       label: 'ACCEPTED'  },
    { value: VersionStatus.FROZEN,         label: 'FINALIZED' },
    { value: VersionStatus.ARCHIVED,       label: 'ARCHIVED'  },
  ];

  const STATUS_SELECT_CLS: Partial<Record<VersionStatus, string>> = {
    [VersionStatus.DRAFT]:          'border-slate-300/60 bg-slate-100 text-slate-700',
    [VersionStatus.SUBMITTED]:      'border-blue-300/60 bg-blue-50 text-blue-700',
    [VersionStatus.SHARED]:         'border-blue-300/60 bg-blue-50 text-blue-700',
    [VersionStatus.SENT_TO_CLIENT]: 'border-blue-300/60 bg-blue-50 text-blue-700',
    [VersionStatus.SELECTED]:       'border-amber-300/60 bg-amber-50 text-amber-700',
    [VersionStatus.FROZEN]:         'border-emerald-400/60 bg-emerald-50/80 text-emerald-700',
    [VersionStatus.ARCHIVED]:       'border-gray-300/60 bg-gray-50 text-gray-500',
  };

  function fmtSA(plan: import('@/lib/types').Plan): string {
    if (plan.sumAssuredBasis === SumAssuredBasis.FLAT && plan.flatSi) {
      const v = plan.flatSi;
      return v >= 10_000_000 ? `Flat ₹${(v / 10_000_000).toFixed(0)} Cr` : `Flat ₹${(v / 100_000).toFixed(0)} L`;
    }
    if (plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE && plan.salaryMultiple) {
      return `${plan.salaryMultiple}× Salary`;
    }
    if (plan.sumAssuredBasis === SumAssuredBasis.GRADE_SLAB) return 'Grade Slab';
    return '—';
  }

  return (
    <div className={cn(
      'rounded-2xl border flex flex-col overflow-hidden bg-card shadow-sm',
      isActive ? 'border-primary/40 ring-1 ring-primary/10' : 'border-border/60',
    )}>
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-border/40">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono text-muted-foreground">v{version.versionNo}</span>
          </div>
          <Select
            value={version.status}
            disabled={isFrozen}
            onValueChange={(val) => {
              if (!bundle) return;
              // Recorded in the session overlay as well — bundle state alone is refetched
              // away on the next navigation.
              setVersionStatusInSession(rfqId, version.id, val as VersionStatus);
              updateBundle({
                quoteVersions: bundle.quoteVersions.map((v) =>
                  v.id === version.id ? { ...v, status: val as VersionStatus } : v
                ),
              });
            }}
          >
            <SelectTrigger
              title={isFrozen ? 'Frozen version can\'t change status' : undefined}
              className={cn(
                'h-8 px-2.5 text-[10px] font-bold uppercase tracking-wider rounded-md border focus:outline-none cursor-pointer w-auto gap-1',
                STATUS_SELECT_CLS[version.status] ?? 'border-slate-300/60 bg-slate-100 text-slate-700',
                isFrozen && 'cursor-not-allowed opacity-90',
              )}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map(o => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1.5">
          <p className="text-base font-bold text-foreground leading-snug">{versionMeta.name}</p>
          <Pencil className="size-3 text-muted-foreground/40" />
        </div>
        {versionMeta.note && <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{versionMeta.note}</p>}
      </div>

      {/* Metrics: PLANS | GROUPS | LIVES */}
      {(() => {
        const vCache = getVersionCache(`${rfqId}-${version.id}`);
        const groups = vCache?.localGroups ?? [];
        const totalLives = groups.reduce((s, g) => s + g.lives, 0);
        const modeLabel = vCache?.groupingMode === 'flat' ? 'Flat' : vCache?.groupingMode === 'age' ? 'Age' : vCache?.groupingMode === 'grade' ? 'Grade' : vCache?.groupingMode === 'custom' ? 'Custom' : '—';
        return (
          <div className="grid grid-cols-3 divide-x divide-border/40 border-b border-border/40">
            <div className="px-3 py-2.5 text-center">
              <p className="text-lg font-black tabular-nums text-foreground">{versionPlans.length}</p>
              <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground">Plans</p>
            </div>
            <div className="px-3 py-2.5 text-center">
              <p className="text-lg font-black tabular-nums text-foreground">{groups.length || '—'}</p>
              <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground">Groups</p>
            </div>
            <div className="px-3 py-2.5 text-center">
              <p className="text-lg font-black tabular-nums text-foreground">{totalLives || '—'}</p>
              <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground">Lives</p>
            </div>
          </div>
        );
      })()}

      {/* Member groups summary */}
      {(() => {
        const vCache = getVersionCache(`${rfqId}-${version.id}`);
        const groups = vCache?.localGroups ?? [];
        const modeLabel = vCache?.groupingMode === 'flat' ? 'Flat' : vCache?.groupingMode === 'age' ? 'Age band' : vCache?.groupingMode === 'grade' ? 'Grade' : vCache?.groupingMode === 'custom' ? 'Custom' : null;
        if (groups.length === 0) return null;
        return (
          <div className="px-4 py-2.5 border-b border-border/40">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Member Groups</span>
              {modeLabel && <span className="text-[9px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">{modeLabel}</span>}
            </div>
            <div className="flex flex-col gap-0.5">
              {groups.slice(0, 4).map(g => (
                <div key={g.key} className="flex items-center justify-between text-[11px]">
                  <span className="text-foreground font-medium">{g.name}</span>
                  <span className="text-muted-foreground tabular-nums">{g.lives} lives</span>
                </div>
              ))}
              {groups.length > 4 && <span className="text-[10px] text-muted-foreground">+{groups.length - 4} more</span>}
            </div>
          </div>
        );
      })()}

      {/* Pricing */}
      <div className="px-4 py-3 border-b border-border/40">
        {priceRun ? (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Premium (incl GST)</span>
              <span className="text-[12px] font-semibold text-foreground tabular-nums">₹{(priceRun.finalPremiumInclGst / 100000).toFixed(1)} L</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Per life</span>
              <span className="text-[12px] font-semibold text-foreground tabular-nums">₹{Math.round(priceRun.perLifePremium).toLocaleString('en-IN')}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Floor · {bufferPct}% buffer</span>
              <span className="text-[12px] font-semibold text-foreground tabular-nums">₹{(priceRun.breakEvenFloor / 100000).toFixed(1)} L</span>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-muted-foreground italic">Not actuary-priced yet — use &ldquo;Price all versions&rdquo;.</p>
        )}
      </div>

      {/* Primary actions */}
      <div className="px-4 pt-3 pb-2 flex items-center gap-2 border-t border-border/40">
        <Button size="sm" className="flex-1 gap-1.5 rounded-xl h-9" onClick={onOpen}>
          Open <ArrowRight className="size-3.5" />
        </Button>
        <Button size="icon" variant="outline" className="size-9 rounded-xl shrink-0" title="Duplicate" disabled={isCreating} onClick={onDuplicate}>
          <Copy className="size-3.5" />
        </Button>
        <Button size="icon" variant="outline" className="size-9 rounded-xl shrink-0 text-destructive/70 hover:text-destructive hover:border-destructive/40" title="Delete" onClick={onDelete}>
          <Trash2 className="size-3.5" />
        </Button>
      </div>
      {/* Freeze */}
      <div className="px-4 pb-4">
        <Button variant="outline" size="sm" className="w-full h-9 rounded-xl gap-1.5 text-primary border-primary/30 hover:bg-primary/5" disabled={isFrozen}>
          <Lock className="size-3.5" /> Freeze version — broker aligned
        </Button>
      </div>
      {/* Handoff — only once the version is frozen */}
      {isFrozen && onUploadLetter && onHandoff && (
        <div className="px-4 pb-4 flex items-center gap-2">
          <Button variant="outline" size="sm" className="flex-1 h-9 rounded-xl gap-1.5 text-xs" onClick={onUploadLetter}>
            <Upload className="size-3.5" /> {acceptanceLetterUploaded ? 'Uploaded' : 'Upload letter'}
          </Button>
          <Button size="sm" className="flex-1 h-9 rounded-xl gap-1.5 text-xs" disabled={!acceptanceLetterUploaded} onClick={onHandoff}>
            Handoff <ArrowRight className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}

function CompactVersionCard({
  version,
  isActive,
  priceEntry,
  planNames,
  isMostCompetitive,
  isMostProfitable,
  onSwitch,
}: {
  version: QuoteVersion;
  isActive: boolean;
  priceEntry?: { finalPremiumInclGst: number; modelFactor: number };
  planNames: string[];
  isMostCompetitive: boolean;
  isMostProfitable: boolean;
  onSwitch: () => void;
}) {
  const { rfqId } = useParams<{ rfqId: string }>();
  const versionMeta = resolveVersionMeta(rfqId, version.id, version.name, version.note);
  const meta = STATUS_META[version.status];
  const isFrozen = version.status === VersionStatus.FROZEN;
  const visiblePlans = planNames.slice(0, 4);
  const overflow = planNames.length - 4;

  return (
    <div
      className={cn(
        'rounded-xl border overflow-hidden flex flex-col shrink-0 cursor-pointer transition-shadow hover:shadow-sm',
        isActive ? 'bg-accent border-border' : 'bg-card border-border',
      )}
      onClick={onSwitch}
    >
      {/* ── Identity ── */}
      <div className="px-2 pt-2">
        {/* Badge row */}
        <div className="flex items-center justify-between px-1 pt-1 pb-0.5">
          <span className={cn(
            'inline-flex items-center justify-center px-2 py-0.5 rounded-lg text-[11px] font-semibold',
            isActive ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground',
          )}>
            V{version.versionNo}
          </span>
          <div className="flex items-center gap-1.5">
            <span className={cn('inline-flex items-center justify-center px-2 py-0.5 rounded-lg text-[11px] font-semibold', meta.className)}>
              {meta.label}
            </span>
            {isFrozen && <Lock className="size-3 text-violet-500 shrink-0" />}
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center justify-center size-6 rounded hover:bg-muted"
            >
              <EllipsisVertical className="size-3.5 text-muted-foreground" />
            </button>
          </div>
        </div>
        {/* Name + note */}
        <div className="flex flex-col gap-1 px-1 py-2">
          <p className="text-sm font-semibold text-foreground leading-tight truncate">{versionMeta.name}</p>
          {versionMeta.note && (
            <p className="text-xs text-muted-foreground line-clamp-1">{versionMeta.note}</p>
          )}
          {(isMostCompetitive || isMostProfitable) && (
            <div className="flex gap-1 flex-wrap mt-0.5">
              {isMostCompetitive && (
                <span className="text-[10px] bg-green-50 border border-green-200 text-green-700 rounded-md px-1.5 py-0.5">Competitive</span>
              )}
              {isMostProfitable && (
                <span className="text-[10px] bg-blue-50 border border-blue-200 text-blue-700 rounded-md px-1.5 py-0.5">Profitable</span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-border/40 mx-2" />

      {/* ── Pricing ── */}
      <div className="flex flex-col gap-2 p-3">
        <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Pricing</p>
        {priceEntry ? (
          <>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Premium (GST)</span>
              <span className="text-xs font-semibold text-foreground tabular-nums">{fmtINR(priceEntry.finalPremiumInclGst)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Loss ratio</span>
              <span className="text-xs font-semibold text-foreground tabular-nums">{(priceEntry.modelFactor * 100).toFixed(1)}%</span>
            </div>
          </>
        ) : (
          <p className="text-xs text-muted-foreground italic">Not priced yet</p>
        )}
      </div>

      <div className="border-t border-border/40 mx-2" />

      {/* ── Plans ── */}
      <div className="flex flex-col gap-2 p-3">
        <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Plans</p>
        {visiblePlans.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">No plans yet</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {visiblePlans.map((name) => (
              <span key={name} className="text-[11px] border border-border rounded-lg px-2 py-0.5 truncate max-w-full">
                {name}
              </span>
            ))}
            {overflow > 0 && (
              <span className="text-[11px] text-muted-foreground px-1 py-0.5">+{overflow}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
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

function FieldValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-1 flex-col min-w-0 gap-0.5">
      <span className="text-xs text-muted-foreground truncate">{label}</span>
      <span className="text-sm text-foreground truncate">{value}</span>
    </div>
  );
}

function MetaCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col min-w-0">
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <span className="text-xs font-medium text-foreground truncate">{value}</span>
    </div>
  );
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

function StatusRow({ label, value, pass }: { label: string; value: string; pass?: boolean }) {
  return (
    <div className="flex justify-between items-center py-0.5">
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <span className={cn('text-[10px] font-medium', pass === true ? 'text-green-600' : pass === false ? 'text-destructive' : 'text-foreground')}>
        {value}
      </span>
    </div>
  );
}

function MilestonesSidebar({ milestones }: { milestones: Milestone[] }) {
  const PIM_BOUNDARY = 10;
  return (
    <div className="flex flex-col">
      {milestones.map((m, idx) => {
        const isBoundary = m.milestoneNo === PIM_BOUNDARY;
        const isLast = idx === milestones.length - 1;
        const connectorDone = m.state === MilestoneState.DONE;
        const isNow = m.state === MilestoneState.IN_PROGRESS;
        const isDone = m.state === MilestoneState.DONE;
        const isWarning = m.state === MilestoneState.WARNING;
        const isBlocked = m.state === MilestoneState.BLOCKED;
        return (
          <div key={m.milestoneNo}>
            {isBoundary && (
              <div className="flex items-center gap-1.5 my-2">
                <div className="h-px flex-1 bg-border" />
                <span className="text-[9px] text-muted-foreground whitespace-nowrap">Post-Issuance</span>
                <div className="h-px flex-1 bg-border" />
              </div>
            )}
            <div className="flex items-start gap-2 py-1">
              {/* Dot + connector */}
              <div className="flex flex-col items-center mt-1 shrink-0">
                <MilestoneDot state={m.state} />
                {!isLast && (
                  <div className={cn('w-px flex-1 min-h-[14px]', connectorDone ? 'bg-primary/40' : 'bg-border')} />
                )}
              </div>
              {/* Content */}
              <div className="flex flex-col min-w-0 flex-1 pb-1">
                <div className="flex items-center gap-1.5">
                  <span className={cn(
                    'text-[11px] truncate',
                    isDone ? 'text-foreground' :
                    isNow ? 'text-foreground font-semibold' :
                    'text-muted-foreground'
                  )}>
                    {m.label}
                  </span>
                  {isNow && (
                    <Badge variant="default" className="text-[8px] h-3.5 px-1 shrink-0">Now</Badge>
                  )}
                  {isWarning && (
                    <Badge variant="outline" className="text-[8px] h-3.5 px-1 shrink-0 text-amber-600 border-amber-300">Warn</Badge>
                  )}
                  {isBlocked && (
                    <Badge variant="outline" className="text-[8px] h-3.5 px-1 shrink-0 text-destructive border-destructive/30">Blocked</Badge>
                  )}
                </div>
                <span className="text-[9px] text-muted-foreground mt-0.5">M{m.milestoneNo}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── RFQ version display helpers ─────────────────────────────────────────────

const RFQ_VER_STATUS_CLS: Record<VersionStatus, string> = {
  [VersionStatus.DRAFT]:             'bg-slate-100 text-slate-600',
  [VersionStatus.UW_REFERRED]:       'bg-amber-100 text-amber-700',
  [VersionStatus.EVALUATED]:         'bg-blue-50 text-blue-700',
  [VersionStatus.PRICING_REQUESTED]: 'bg-amber-100 text-amber-700',
  [VersionStatus.RATED]:             'bg-blue-50 text-blue-700',
  [VersionStatus.SUBMITTED]:         'bg-blue-50 text-blue-700',
  [VersionStatus.SHARED]:            'bg-blue-50 text-blue-700',
  [VersionStatus.SENT_TO_CLIENT]:    'bg-blue-50 text-blue-700',
  [VersionStatus.SELECTED]:          'bg-emerald-50 text-emerald-700',
  [VersionStatus.FROZEN]:            'bg-emerald-600 text-white',
  [VersionStatus.ARCHIVED]:          'bg-slate-100 text-slate-500',
  [VersionStatus.WITHDRAWN]:         'bg-rose-50 text-rose-700',
};

const RFQ_VER_STATUS_LABEL: Record<VersionStatus, string> = {
  [VersionStatus.DRAFT]:             'Draft',
  [VersionStatus.UW_REFERRED]:       'UW Referred',
  [VersionStatus.EVALUATED]:         'Evaluated',
  [VersionStatus.PRICING_REQUESTED]: 'Pricing Requested',
  [VersionStatus.RATED]:             'Rated',
  [VersionStatus.SUBMITTED]:         'Submitted',
  [VersionStatus.SHARED]:            'Sent to Client',
  [VersionStatus.SENT_TO_CLIENT]:    'Sent to Client',
  [VersionStatus.SELECTED]:          'Selected',
  [VersionStatus.FROZEN]:            'Active',
  [VersionStatus.ARCHIVED]:          'Archived',
  [VersionStatus.WITHDRAWN]:         'Withdrawn',
};

const RFQ_PROGRESS_STEPS: { key: string; label: string }[] = [
  { key: 'created',   label: 'Created' },
  { key: 'evaluated', label: 'Evaluated' },
  { key: 'rated',     label: 'Rated' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'sent',      label: 'Sent' },
  { key: 'accepted',  label: 'Accepted' },
  { key: 'finalized', label: 'Finalized' },
];

function rfqStepIndex(s: VersionStatus): number {
  switch (s) {
    case VersionStatus.DRAFT:             return 0; // Created
    case VersionStatus.UW_REFERRED:       return 0; // Created — no evaluation yet
    case VersionStatus.EVALUATED:         return 1; // Evaluated
    case VersionStatus.PRICING_REQUESTED: return 1; // Evaluated — pricing in flight
    case VersionStatus.RATED:             return 2; // Rated
    case VersionStatus.SUBMITTED:         return 3; // Submitted
    case VersionStatus.SHARED:            return 4; // Sent
    case VersionStatus.SENT_TO_CLIENT:    return 4; // Sent
    case VersionStatus.SELECTED:          return 5; // Accepted
    case VersionStatus.FROZEN:            return 6; // Finalized
    default:                              return 0;
  }
}

function getRfqVersionHeadline(v: QuoteVersion): { text: string; color: string } {
  switch (v.status) {
    case VersionStatus.FROZEN:
      return { text: `V${v.versionNo} is active · Ready for policy issuance`, color: 'text-emerald-600' };
    case VersionStatus.SELECTED:
      return { text: `V${v.versionNo} was selected by the client · Prepare for issuance`, color: 'text-emerald-600' };
    case VersionStatus.SHARED:
      return { text: `V${v.versionNo} has been sent to client · Awaiting selection`, color: 'text-blue-600' };
    default:
      return { text: `V${v.versionNo} is in draft · Add plans to progress`, color: 'text-muted-foreground' };
  }
}

function getRfqStatusBanner(v: QuoteVersion): {
  text: string; Icon: React.ElementType; bg: string; border: string; textCls: string; iconCls: string;
} {
  switch (v.status) {
    case VersionStatus.FROZEN:
      return { text: `V${v.versionNo} frozen · Ready for policy issuance`, Icon: Lock, bg: 'bg-emerald-50', border: 'border-emerald-200/80', textCls: 'text-emerald-800', iconCls: 'text-emerald-600' };
    case VersionStatus.SELECTED:
      return { text: `V${v.versionNo} selected by client · Prepare for issuance`, Icon: CheckCircle2, bg: 'bg-emerald-50', border: 'border-emerald-200/80', textCls: 'text-emerald-800', iconCls: 'text-emerald-600' };
    case VersionStatus.SHARED:
    case VersionStatus.SENT_TO_CLIENT:
      return { text: `V${v.versionNo} shared with client · Awaiting selection`, Icon: ArrowRight, bg: 'bg-blue-50', border: 'border-blue-200/80', textCls: 'text-blue-800', iconCls: 'text-blue-600' };
    case VersionStatus.UW_REFERRED:
      return { text: `V${v.versionNo} referred to underwriter · Awaiting review`, Icon: AlertTriangle, bg: 'bg-amber-50', border: 'border-amber-200/80', textCls: 'text-amber-800', iconCls: 'text-amber-600' };
    case VersionStatus.PRICING_REQUESTED:
      return { text: `V${v.versionNo} pricing requested · Awaiting rate`, Icon: Cpu, bg: 'bg-amber-50', border: 'border-amber-200/80', textCls: 'text-amber-800', iconCls: 'text-amber-600' };
    case VersionStatus.RATED:
      return { text: `V${v.versionNo} rated · Ready for submission`, Icon: BarChart2, bg: 'bg-blue-50', border: 'border-blue-200/80', textCls: 'text-blue-800', iconCls: 'text-blue-600' };
    case VersionStatus.SUBMITTED:
      return { text: `V${v.versionNo} submitted · Awaiting evaluation`, Icon: FileText, bg: 'bg-blue-50', border: 'border-blue-200/80', textCls: 'text-blue-800', iconCls: 'text-blue-600' };
    case VersionStatus.EVALUATED:
      return { text: `V${v.versionNo} evaluated · Ready for pricing`, Icon: Check, bg: 'bg-blue-50', border: 'border-blue-200/80', textCls: 'text-blue-800', iconCls: 'text-blue-600' };
    case VersionStatus.ARCHIVED:
      return { text: `V${v.versionNo} archived`, Icon: XCircle, bg: 'bg-slate-50', border: 'border-slate-200/80', textCls: 'text-slate-600', iconCls: 'text-slate-400' };
    case VersionStatus.WITHDRAWN:
      return { text: `V${v.versionNo} withdrawn`, Icon: XCircle, bg: 'bg-rose-50', border: 'border-rose-200/80', textCls: 'text-rose-800', iconCls: 'text-rose-600' };
    default:
      return { text: `V${v.versionNo} in draft · Add plans and progress`, Icon: GitPullRequest, bg: 'bg-slate-50', border: 'border-slate-200/80', textCls: 'text-slate-700', iconCls: 'text-slate-500' };
  }
}

function getRfqPrimaryAction(v: QuoteVersion): { label: string; cls: string } {
  switch (v.status) {
    case VersionStatus.FROZEN:
      return { label: 'Issue Policy', cls: 'bg-emerald-600 hover:bg-emerald-700 text-white' };
    case VersionStatus.SELECTED:
      return { label: 'Freeze Version', cls: 'bg-emerald-600 hover:bg-emerald-700 text-white' };
    case VersionStatus.SHARED:
      return { label: 'Mark Selected', cls: 'border border-emerald-500 text-emerald-700 hover:bg-emerald-50' };
    default:
      return { label: `Open V${v.versionNo}`, cls: 'border border-border text-foreground hover:bg-muted' };
  }
}

function RfqMetricPair({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">{label}</p>
      <p className="text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

const RFQ_VER_HEADER_CLS: Record<VersionStatus, string> = {
  [VersionStatus.DRAFT]:             'bg-slate-50',
  [VersionStatus.UW_REFERRED]:       'bg-amber-50',
  [VersionStatus.EVALUATED]:         'bg-blue-50',
  [VersionStatus.PRICING_REQUESTED]: 'bg-amber-50',
  [VersionStatus.RATED]:             'bg-blue-50',
  [VersionStatus.SUBMITTED]:         'bg-blue-50',
  [VersionStatus.SHARED]:            'bg-blue-50',
  [VersionStatus.SENT_TO_CLIENT]:    'bg-blue-50',
  [VersionStatus.SELECTED]:          'bg-emerald-50',
  [VersionStatus.FROZEN]:            'bg-emerald-50',
  [VersionStatus.ARCHIVED]:          'bg-slate-50',
  [VersionStatus.WITHDRAWN]:         'bg-rose-50',
};

function RfqActiveVersionCard({
  version: v,
  priceEntry,
  planNames,
  uwPath,
  pricingPath,
  onOpen,
}: {
  version: QuoteVersion;
  priceEntry?: { finalPremiumInclGst: number; modelFactor: number };
  planNames: string[];
  uwPath?: string;
  pricingPath?: string;
  onOpen: () => void;
}) {
  const currentStep = rfqStepIndex(v.status);
  return (
    <div
      className="rounded-xl border border-border bg-card overflow-hidden cursor-pointer hover:bg-muted/10 transition-colors"
      onClick={onOpen}
    >
      {/* ── Header ── */}
      <div className={cn('flex items-start gap-4 px-4 pt-4 pb-3 border-b border-border/40', RFQ_VER_HEADER_CLS[v.status])}>
        <span className="text-2xl font-black text-foreground shrink-0 pt-0.5">V{v.versionNo}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-semibold text-foreground leading-tight truncate">{v.name}</p>
            <span className={cn('text-[11px] font-semibold rounded-md px-2 py-0.5 shrink-0', RFQ_VER_STATUS_CLS[v.status])}>
              {RFQ_VER_STATUS_LABEL[v.status]}
            </span>
          </div>
          {v.note && (
            <p className="text-xs text-muted-foreground mt-1 leading-snug line-clamp-1">{v.note}</p>
          )}
        </div>
        <span className={cn('text-xs font-medium shrink-0', stateAgeColor(v.createdAt, true))}>Since {relTime(v.createdAt)}</span>
      </div>

      {/* ── Body ── */}
      <div className="p-4 flex items-start gap-4">
        <div className="flex-1 flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-4">
            <RfqMetricPair label="UW Path" value={uwPath ?? '—'} />
            <RfqMetricPair label="Pricing Path" value={pricingPath ?? '—'} />
            <RfqMetricPair
              label="Loss Ratio"
              value={priceEntry ? `${(priceEntry.modelFactor * 100).toFixed(1)}%` : '—'}
            />
          </div>
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">Plans</p>
            {planNames.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {planNames.map((n) => (
                  <span key={n} className="text-[11px] border border-border bg-muted/30 rounded-lg px-2.5 py-0.5">{n}</span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground/60 italic">No plans added</p>
            )}
          </div>
        </div>
        {priceEntry && (
          <div className="text-right shrink-0 rounded-xl border border-border bg-muted/30 px-4 py-3 min-w-[120px]">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Premium</p>
            <p className="text-2xl font-bold text-foreground tabular-nums leading-none">{fmtINR(priceEntry.finalPremiumInclGst)}</p>
            <p className="text-[11px] text-muted-foreground mt-1">per year · incl. GST</p>
          </div>
        )}
      </div>

      {/* ── Pipeline stepper ── */}
      <div className="border-t border-border/40" />
      <div className="px-4 py-3 flex items-center">
        {RFQ_PROGRESS_STEPS.map((step, idx) => {
          const past    = idx < currentStep;
          const current = idx === currentStep;
          return (
            <React.Fragment key={step.key}>
              <div className={cn(
                'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors shrink-0',
                past    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                current ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                          'bg-slate-100 text-slate-500 border border-slate-200',
              )}>
                {past
                  ? <Check className="size-3 shrink-0" />
                  : <span className={cn('size-1.5 rounded-full shrink-0 inline-block', current ? 'bg-blue-500' : 'bg-foreground/20')} />
                }
                {step.label}
              </div>
              {idx < RFQ_PROGRESS_STEPS.length - 1 && (
                <div className={cn('h-0.5 flex-1 mx-1', past ? 'bg-emerald-200' : 'bg-border/50')} />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

function RfqSecondaryVersionCard({
  version: v,
  priceEntry,
  planNames,
  onOpen,
}: {
  version: QuoteVersion;
  priceEntry?: { finalPremiumInclGst: number; modelFactor: number };
  planNames: string[];
  onOpen: () => void;
}) {
  const isGrayed =
    v.status === VersionStatus.DRAFT ||
    v.status === VersionStatus.UW_REFERRED ||
    v.status === VersionStatus.PRICING_REQUESTED ||
    v.status === VersionStatus.ARCHIVED ||
    v.status === VersionStatus.WITHDRAWN;
  return (
    <div
      className="rounded-xl border border-border bg-card px-4 py-3.5 flex items-start gap-4 cursor-pointer hover:bg-muted/20 transition-colors"
      onClick={onOpen}
    >
      <div className={cn('text-xl font-black shrink-0 pt-0.5', isGrayed ? 'text-muted-foreground/50' : 'text-foreground')}>V{v.versionNo}</div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={cn('text-sm font-semibold', isGrayed ? 'text-muted-foreground' : 'text-foreground')}>{v.name}</span>
          <span className={cn('text-[11px] font-semibold rounded-md px-2 py-0.5', RFQ_VER_STATUS_CLS[v.status])}>
            {RFQ_VER_STATUS_LABEL[v.status]}
          </span>
        </div>
        <div className="flex items-center gap-1.5 mt-1.5">
          <span className="inline-flex items-center gap-1 rounded-md border border-border/40 bg-muted/40 px-2 py-0.5 text-xs">
            <span className={cn('font-medium', isGrayed ? 'text-muted-foreground' : 'text-foreground')}>Plans</span>
            <span className="text-muted-foreground">{planNames.length}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-border/40 bg-muted/40 px-2 py-0.5 text-xs">
            <span className={cn('font-medium', isGrayed ? 'text-muted-foreground' : 'text-foreground')}>Premium</span>
            <span className="text-muted-foreground">
              {priceEntry ? fmtINR(priceEntry.finalPremiumInclGst) : 'yet to be calculated'}
            </span>
          </span>
        </div>
      </div>
      <span className={cn('text-xs font-medium shrink-0', stateAgeColor(v.createdAt, !isGrayed))}>Since {relTime(v.createdAt)}</span>
    </div>
  );
}

function RfqTerminalVersionRow({ version: v, onOpen }: { version: QuoteVersion; onOpen: () => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-muted/20 transition-colors" onClick={onOpen}>
      <span className="text-sm font-black text-muted-foreground/50 shrink-0 w-7">V{v.versionNo}</span>
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <span className="text-sm font-normal text-muted-foreground truncate">{v.name}</span>
        <span className={cn('text-[11px] font-semibold rounded-md px-2 py-0.5 shrink-0', RFQ_VER_STATUS_CLS[v.status])}>
          {RFQ_VER_STATUS_LABEL[v.status]}
        </span>
      </div>
      <span className="text-xs font-medium text-muted-foreground/50 shrink-0">since {relTime(v.createdAt)}</span>
    </div>
  );
}

// ─── Subsidiaries tab ────────────────────────────────────────────────────────

// ─── MPH rule-engine mirror ───────────────────────────────────────────────────

type HazardClass = 'LOW' | 'MEDIUM' | 'HIGH' | 'SPECIAL';
type MphSegmentBand = 'SME' | 'MID_CORPORATE' | 'CORPORATE';

interface MphPreviewResult {
  category: string;
  maxDiscountPct: number;
  uwAuthorityBand: string;
  preapprovedCardRef: string;
  routing: 'STP' | 'REFER';
  referralReasons: string[];
}

function evaluateMphAppetite(p: {
  lives?: number; whiteCollarPct?: number; zones?: number;
  hazardClass?: HazardClass; hazardousRoles?: boolean; businessType?: string;
}): MphPreviewResult {
  const lives = p.lives ?? 0;
  const wc = p.whiteCollarPct ?? 100;
  const zones = p.zones ?? 1;
  const hc = p.hazardClass ?? 'LOW';
  const hr = p.hazardousRoles ?? false;
  const bt = p.businessType ?? '';
  const reasons: string[] = [];
  if (hc === 'HIGH' || hc === 'SPECIAL') reasons.push('High or special hazard class');
  if (hr) reasons.push('Hazardous roles present');
  if (lives > 500) reasons.push('Lives exceed 500');
  if (zones > 5) reasons.push('More than 5 zones');
  if (bt === 'TAKEOVER') reasons.push('Takeover review required');
  if (wc < 50) reasons.push('Blue-collar majority');
  const band: MphSegmentBand = lives < 100 ? 'SME' : lives <= 500 ? 'MID_CORPORATE' : 'CORPORATE';
  const cat = reasons.length > 0 ? 'Special — refer' : band === 'SME' ? 'SME · straight-through' : band === 'MID_CORPORATE' ? 'Mid-market' : 'Large group';
  const disc = reasons.length > 0 ? 0 : band === 'SME' ? 8 : band === 'MID_CORPORATE' ? 10 : 12;
  let uwBand = 'Underwriting L1';
  if (hc === 'HIGH' || hc === 'SPECIAL') uwBand = 'Underwriting L2 (senior)';
  else if (hr) uwBand = 'Actuary referral';
  else if (reasons.length === 0 && band === 'SME') uwBand = 'Sales (straight-through)';
  const routing: 'STP' | 'REFER' = reasons.length === 0 && uwBand.startsWith('Sales') ? 'STP' : 'REFER';
  return { category: cat, maxDiscountPct: disc, uwAuthorityBand: uwBand, preapprovedCardRef: 'GTL-CARD-2024-LG-001', routing, referralReasons: reasons };
}

// ─── MPH Categorization sub-helpers ──────────────────────────────────────────

function MphAdvisory({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-medium text-amber-700 mt-1.5">
      <AlertTriangle className="size-2.5 shrink-0" /> {children}
    </span>
  );
}

function MphSection({ title, badge, children }: { title: string; badge?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 pb-2 border-b border-border/40">
        <p className="text-xs font-semibold text-foreground">{title}</p>
        {badge && (
          <span className="rounded-full bg-muted border border-border/40 px-2 py-0 text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
            {badge}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

// ─── Quote Setup & Census status — shared stores ─────────────────────────────
import {
  setQuoteSetupField,
  seedQuoteSetupIfEmpty,
  hydrateQuoteSetupMissing,
  useQuoteSetupState,
  quoteSetupStatus,
  setCensusStatusField,
  getCensusState,
  useCensusStatusState,
  computeCensusStatus,
} from './quote-status-stores';
import type { QuoteSetupFields, CensusStatusFields } from './quote-status-stores';

// ─── QuoteSetupMphSection ─────────────────────────────────────────────────────

const QUOTE_PARTY_REGISTRY = [
  { partyRef: 'PTY-1001', companyName: 'Atlas Infrastructure Ltd',         gstin: '07AABCA1234F1ZP', industry: 'Infrastructure', city: 'Delhi'     },
  { partyRef: 'PTY-1002', companyName: 'Meridian Pharma India Ltd',        gstin: '27AABCM9012J1ZS', industry: 'Pharma',         city: 'Mumbai'    },
  { partyRef: 'PTY-1003', companyName: 'Pinnacle Freight Corp',            gstin: '27AABCP2345K1ZB', industry: 'Logistics',      city: 'Mumbai'    },
  { partyRef: 'PTY-1004', companyName: 'Vertex Steelworks Pvt Ltd',        gstin: '24AABCV8901K1ZT', industry: 'Steel',          city: 'Surat'     },
  { partyRef: 'PTY-1005', companyName: 'Meridian Textiles Ltd',            gstin: '24AABCM4567H1ZQ', industry: 'Textiles',       city: 'Surat'     },
  { partyRef: 'PTY-1006', companyName: 'Meridian Financial Services',      gstin: '27AABCM4012J1ZS', industry: 'Finance',        city: 'Mumbai'    },
  { partyRef: 'PTY-1007', companyName: 'Orion Technocraft Ltd',            gstin: '29AABCO3456L1ZU', industry: 'Technology',     city: 'Bengaluru' },
  { partyRef: 'PTY-1008', companyName: 'Brightstar Logistics Pvt Ltd',     gstin: '27AABCB2345M1ZV', industry: 'Logistics',      city: 'Mumbai'    },
  { partyRef: 'PTY-1009', companyName: 'TechNova Systems India Ltd',       gstin: '36AABCT6789N1ZW', industry: 'Technology',     city: 'Hyderabad' },
  { partyRef: 'PTY-1010', companyName: 'Envirocare Solutions Pvt Ltd',     gstin: '33AABCE1234P1ZX', industry: 'Environment',    city: 'Chennai'   },
  { partyRef: 'PTY-1011', companyName: 'Novus Retail Pvt Ltd',              gstin: '27AABCN5678G1ZR', industry: 'Retail',          city: 'Mumbai'    },
];
type QuotePartyEntry = typeof QUOTE_PARTY_REGISTRY[0];

// Module-level MPH state (survives tab switches)
type MphMode = 'idle' | 'new-pending' | 'new-created' | 'linked';
interface MphState { mode: MphMode; party?: QuotePartyEntry; newName?: string; newGstin?: string; createdRef?: string }
const _mphStateStore = new Map<string, MphState>();
const _mphStateListeners = new Set<() => void>();
function setMphState(rfqId: string, s: MphState) { _mphStateStore.set(rfqId, s); _mphStateListeners.forEach(fn => fn()); }
function useMphState(rfqId: string): [MphState, (s: MphState) => void] {
  const [state, setState] = React.useState<MphState>(() => _mphStateStore.get(rfqId) ?? { mode: 'idle' });
  React.useEffect(() => {
    const handler = () => setState(_mphStateStore.get(rfqId) ?? { mode: 'idle' });
    _mphStateListeners.add(handler);
    return () => { _mphStateListeners.delete(handler); };
  }, [rfqId]);
  const set = (s: MphState) => setMphState(rfqId, s);
  return [state, set];
}

function QuoteSetupMphSection({ rfqId: _rfqId, employerName: _employerName }: { rfqId: string; employerName: string }) {
  // Auto-link if employerName matches a party in the registry
  const autoLinked = React.useMemo(() => {
    if (!_employerName) return null;
    return QUOTE_PARTY_REGISTRY.find(p => p.companyName === _employerName) ?? null;
  }, [_employerName]);

  const [mode, setMode] = React.useState<'idle' | 'new-pending' | 'new-created' | 'linked'>(() => autoLinked ? 'linked' : _employerName ? 'new-created' : 'idle');
  const [linkedParty, setLinkedParty] = React.useState<QuotePartyEntry | null>(autoLinked);
  const [query, setQuery] = React.useState('');
  const [dropdownOpen, setDropdownOpen] = React.useState(false);

  // Write MPH linked status to quote-setup registry
  React.useEffect(() => {
    setQuoteSetupField(_rfqId, 'mphLinked', mode === 'linked' || mode === 'new-created');
  }, [_rfqId, mode]);

  // Sync when employerName arrives after initial mount (async bundle fetch)
  React.useEffect(() => {
    if (autoLinked && mode === 'idle') {
      setLinkedParty(autoLinked);
      setMode('linked');
    } else if (!autoLinked && _employerName && mode === 'idle') {
      setNewName(_employerName);
      setCreatedRef(`PTY-${Math.floor(2000 + Math.random() * 7000)}`);
      setMode('new-created');
    }
  }, [autoLinked, _employerName]);

  // Simulate entry: auto-link client from bundle (skip if already linked/created)
  React.useEffect(() => {
    const handler = (e: Event) => {
      // Don't overwrite if user already linked or created a client
      if (mode === 'linked' || mode === 'new-created') return;
      const { bundle } = (e as CustomEvent).detail;
      const name = bundle?.employerName;
      if (!name) return;
      const match = QUOTE_PARTY_REGISTRY.find(p => p.companyName === name);
      if (match) { setLinkedParty(match); setMode('linked'); }
      else { setNewName(name); setMode('new-pending'); }
    };
    window.addEventListener('simulate-quote-setup', handler);
    return () => window.removeEventListener('simulate-quote-setup', handler);
  }, [mode]);

  const [newName, setNewName] = React.useState(() => (!autoLinked && _employerName) ? _employerName : '');
  const [newGstin, setNewGstin] = React.useState('');
  const [newLocation, setNewLocation] = React.useState('');
  const [creating, setCreating] = React.useState(false);
  const [createdRef, setCreatedRef] = React.useState(() => (!autoLinked && _employerName) ? `PTY-${Math.floor(2000 + Math.random() * 7000)}` : '');
  const inputRef = React.useRef<HTMLInputElement>(null);

  const matches = query.length >= 2
    ? QUOTE_PARTY_REGISTRY.filter(p => p.companyName.toLowerCase().includes(query.toLowerCase())).slice(0, 7)
    : [];

  const handleSelect = (p: QuotePartyEntry) => {
    setLinkedParty(p);
    setMode('linked');
    setDropdownOpen(false);
  };

  const handleUseNew = () => {
    setNewName(query);
    setMode('new-pending');
    setDropdownOpen(false);
  };

  const handleCreate = async () => {
    setCreating(true);
    await new Promise(r => setTimeout(r, 700));
    const ref = `PTY-${Math.floor(2000 + Math.random() * 7000)}`;
    setCreatedRef(ref);
    setMode('new-created');
    setCreating(false);
  };

  const handleReset = () => {
    setMode('idle');
    setQuery('');
    setLinkedParty(null);
    setNewName('');
    setNewGstin('');
    setNewLocation('');
    setCreatedRef('');
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  // ── Linked / New party / Created — all share the same card layout ──
  if (mode === 'linked' || mode === 'new-pending' || mode === 'new-created') {
    const isLinked = mode === 'linked';
    const isNewPending = mode === 'new-pending';
    const isCreated = mode === 'new-created';

    const displayName = isLinked ? (linkedParty?.companyName ?? '') : newName;
    const displayGstin = isLinked ? (linkedParty?.gstin ?? '') : newGstin;
    const ref = isLinked ? linkedParty?.partyRef : createdRef;

    const canCreate = newName.trim().length > 0 && newGstin.length === 15;

    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-3">
          {/* Header row */}
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Client / Master Policy Holder (MPH)</h3>
            {isNewPending ? (
              <Button
                variant="outline" size="sm"
                className="h-7 text-xs gap-1.5"
                disabled={!canCreate || creating}
                onClick={handleCreate}
              >
                {creating && <Loader2 className="size-3 animate-spin" />}
                Create
              </Button>
            ) : (
              <div className="flex items-center gap-1">
                <Button variant="secondary" size="sm" className="h-7 text-xs gap-1.5">
                  <Pencil className="size-3" /> Edit
                </Button>
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground" onClick={handleReset}>
                  Change <ArrowRight className="size-3" />
                </Button>
              </div>
            )}
          </div>

          {/* Status indicator */}
          {(isLinked || isCreated) && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-emerald-200 bg-emerald-50/60">
              <Link2 className="size-3.5 text-emerald-600 shrink-0" />
              <span className="text-sm font-medium text-emerald-800 flex-1">
                {isLinked ? 'Linked to Party' : 'Created'}
              </span>
              <span className="font-mono text-xs text-emerald-700 bg-white border border-emerald-200 px-1.5 py-0.5 rounded">{ref}</span>
            </div>
          )}
          {isNewPending && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-amber-200 bg-amber-50/60">
              <AlertCircle className="size-3.5 text-amber-600 shrink-0" />
              <span className="text-sm font-medium text-amber-800 flex-1">New Party</span>
              <span className="text-xs text-amber-600">No Party record yet — fill GSTIN to create</span>
            </div>
          )}

          {/* Client Name + GSTIN fields */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Client Name {isNewPending && <span className="text-destructive">*</span>}
              </label>
              {isNewPending ? (
                <input
                  type="text" value={newName} onChange={e => setNewName(e.target.value)}
                  className="h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow]"
                />
              ) : (
                <div className="h-9 rounded-md border border-input bg-muted/30 px-3 flex items-center text-sm text-foreground select-all">
                  {displayName}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                GSTIN {isNewPending && <span className="text-destructive">*</span>}
              </label>
              {isNewPending ? (
                <>
                  <input
                    type="text" value={newGstin} onChange={e => setNewGstin(e.target.value.toUpperCase())}
                    placeholder="15-character GSTIN" maxLength={15}
                    className="h-9 rounded-md border border-input bg-transparent px-3 text-sm font-mono tracking-wider focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow]"
                  />
                  {newGstin.length > 0 && newGstin.length < 15 && (
                    <p className="text-[10px] text-muted-foreground">{15 - newGstin.length} more characters</p>
                  )}
                </>
              ) : (
                <div className="h-9 rounded-md border border-input bg-muted/30 px-3 flex items-center text-sm font-mono text-foreground select-all tracking-wide">
                  {displayGstin || <span className="text-muted-foreground italic font-sans font-normal tracking-normal">—</span>}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── New client create form ──
  const createForm = null;

  return (
    <div className="flex flex-col gap-4">
      {/* Search box — shown in idle mode */}
      {mode === 'idle' && (
        <div className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-3">
          {/* Title row inside the box */}
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Client / Master Policy Holder (MPH)</h3>
            <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground">
              View all clients <ArrowRight className="size-3" />
            </Button>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setDropdownOpen(true); }}
              onFocus={() => setDropdownOpen(true)}
              onBlur={() => setTimeout(() => setDropdownOpen(false), 150)}
              placeholder="e.g. TechNova, Meridian, Envirocare..."
              className="w-full h-9 rounded-md border border-input bg-transparent pl-8 pr-3 py-1 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow]"
            />
            {dropdownOpen && query.length >= 2 && (
              <div className="absolute top-full left-0 right-0 mt-1 rounded-md border border-border bg-popover shadow-md z-20 overflow-hidden">
                {matches.length > 0 ? (
                  matches.map(p => (
                    <button
                      key={p.partyRef} type="button" onMouseDown={() => handleSelect(p)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground transition-colors border-b border-border/30 last:border-0"
                    >
                      <Link2 className="size-3.5 text-muted-foreground shrink-0" />
                      <span className="font-medium text-foreground flex-1">{p.companyName}</span>
                      <span className="text-xs text-muted-foreground font-mono">{p.partyRef}</span>
                    </button>
                  ))
                ) : (
                  <button
                    type="button" onMouseDown={handleUseNew}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground transition-colors"
                  >
                    <Plus className="size-3.5 text-muted-foreground shrink-0" />
                    <span className="text-foreground">Use <strong>"{query}"</strong> as a new client</span>
                    <span className="text-xs text-muted-foreground ml-auto">no Party match</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {createForm}
    </div>
  );
}

// Census status registry imported from ./quote-status-stores

// ─── QuoteCensusRevamp ────────────────────────────────────────────────────────

const MOCK_CENSUS_MEMBERS = (() => {
  // 42 members with diversity to trigger STP / NSTP / Review / Repair lanes
  const rows: { empId: string; name: string; age: number; gender: string; grade: string; salary: number; city: string; sa: string; status: string }[] = [];
  const push = (id: number, name: string, age: number, gender: string, grade: string, salary: number, city: string, sa: string, status: string) =>
    rows.push({ empId: `TNV${String(id).padStart(4, '0')}`, name, age, gender, grade, salary, city, sa, status });

  // ── STP lane (24 members): clean data, standard ages, normal SA ──
  push(1,  'Arun Sharma',       34, 'M', 'EXEC',  650000,  'Bengaluru', '—', 'CLEAN');
  push(2,  'Priya Nair',        28, 'F', 'EXEC',  580000,  'Chennai',   '—', 'CLEAN');
  push(3,  'Rajesh Kumar',      41, 'M', 'MGR',   1250000, 'Hyderabad', '—', 'CLEAN');
  push(4,  'Suman Devi',        30, 'F', 'EXEC',  520000,  'Pune',      '—', 'CLEAN');
  push(5,  'Vikram Singh',      37, 'M', 'MGR',   1100000, 'Bengaluru', '—', 'CLEAN');
  push(6,  'Anjali Reddy',      26, 'F', 'EXEC',  490000,  'Hyderabad', '—', 'CLEAN');
  push(7,  'Manoj Pillai',      45, 'M', 'VP',    3200000, 'Chennai',   '—', 'CLEAN');
  push(8,  'Kavitha Iyer',      32, 'F', 'EXEC',  610000,  'Bengaluru', '—', 'CLEAN');
  push(9,  'Suresh Babu',       39, 'M', 'MGR',   1340000, 'Pune',      '—', 'CLEAN');
  push(10, 'Divya Menon',       27, 'F', 'EXEC',  470000,  'Chennai',   '—', 'CLEAN');
  push(11, 'Karthik Rajan',     35, 'M', 'EXEC',  720000,  'Hyderabad', '—', 'CLEAN');
  push(12, 'Rekha Patel',       29, 'F', 'EXEC',  550000,  'Pune',      '—', 'CLEAN');
  push(13, 'Ashok Verma',       43, 'M', 'MGR',   1420000, 'Bengaluru', '—', 'CLEAN');
  push(14, 'Meena Krishnan',    31, 'F', 'EXEC',  590000,  'Chennai',   '—', 'CLEAN');
  push(15, 'Ravi Shankar',      38, 'M', 'EXEC',  680000,  'Hyderabad', '—', 'CLEAN');
  push(16, 'Lakshmi Rao',       25, 'F', 'EXEC',  460000,  'Pune',      '—', 'CLEAN');
  push(17, 'Ganesh Murthy',     40, 'M', 'MGR',   1280000, 'Bengaluru', '—', 'CLEAN');
  push(18, 'Swetha Hegde',      33, 'F', 'EXEC',  640000,  'Chennai',   '—', 'CLEAN');
  push(19, 'Naresh Gupta',      36, 'M', 'EXEC',  710000,  'Hyderabad', '—', 'CLEAN');
  push(20, 'Bhavna Joshi',      28, 'F', 'EXEC',  530000,  'Pune',      '—', 'CLEAN');
  push(21, 'Prasad Yadav',      42, 'M', 'MGR',   1380000, 'Bengaluru', '—', 'CLEAN');
  push(22, 'Sneha Kulkarni',    30, 'F', 'EXEC',  570000,  'Chennai',   '—', 'CLEAN');
  push(23, 'Ramesh Bhat',       44, 'M', 'VP',    2800000, 'Hyderabad', '—', 'CLEAN');
  push(24, 'Nandini Kamath',    29, 'F', 'EXEC',  510000,  'Pune',      '—', 'CLEAN');

  // ── NSTP lane (8 members): high SA, CXO grade, large salary — needs manual UW ──
  push(25, 'Ajay Mittal',       52, 'M', 'CXO',  6200000, 'Bengaluru', '5,00,00,000', 'CLEAN');
  push(26, 'Sunita Agarwal',    48, 'F', 'CXO',  5800000, 'Chennai',   '4,50,00,000', 'CLEAN');
  push(27, 'Deepak Sinha',      55, 'M', 'VP',   4500000, 'Hyderabad', '3,00,00,000', 'CLEAN');
  push(28, 'Padma Venkatesh',   50, 'F', 'VP',   4100000, 'Pune',      '3,50,00,000', 'CLEAN');
  push(29, 'Mohan Kapoor',      58, 'M', 'CXO',  7200000, 'Bengaluru', '6,00,00,000', 'CLEAN');
  push(30, 'Revathi Subramanian', 53, 'F', 'VP', 3900000, 'Chennai',   '2,75,00,000', 'CLEAN');
  push(31, 'Sanjay Malhotra',   56, 'M', 'CXO',  6800000, 'Hyderabad', '5,50,00,000', 'CLEAN');
  push(32, 'Usha Ranganathan',  49, 'F', 'VP',   4300000, 'Pune',      '3,25,00,000', 'CLEAN');

  // ── Review lane (5 members): borderline age, pre-existing conditions flagged ──
  push(33, 'Balakrishnan T',    62, 'M', 'MGR',   1500000, 'Chennai',   '—', 'REVIEW');
  push(34, 'Sarojini Devi',     60, 'F', 'MGR',   1350000, 'Bengaluru', '—', 'REVIEW');
  push(35, 'Gopal Narayan',     19, 'M', 'EXEC',  380000,  'Hyderabad', '—', 'REVIEW');
  push(36, 'Fatima Begum',      61, 'F', 'VP',    2600000, 'Pune',      '—', 'REVIEW');
  push(37, 'Ratan Tiwari',      63, 'M', 'MGR',   1450000, 'Chennai',   '—', 'REVIEW');

  // ── Repair lane (5 members): data issues that need fixing ──
  push(38, 'Employee 38',       0,  'M', 'EXEC',  500000,  'Bengaluru', '—', '1 ISSUE');   // Invalid DOB (age=0)
  push(39, 'Employee 39',       73, 'M', 'MGR',   1200000, 'Pune',      '—', '1 ISSUE');   // Age out of 18–65
  push(40, 'Employee 40',       35, '',  'EXEC',  620000,  'Hyderabad', '—', '1 ISSUE');   // Missing gender
  push(41, 'Duplicate Singh',   34, 'M', 'EXEC',  650000,  'Bengaluru', '—', '1 ISSUE');   // Duplicate of emp 1
  push(42, 'Salary Error',      29, 'F', 'EXEC',  0,       'Chennai',   '—', '1 ISSUE');   // Invalid salary (0)

  return rows;
})();
const CENSUS_ISSUES = [
  { type: 'Invalid DOB',           empId: 'TNV0038', name: 'Employee 38',    dob: '',           age: '—' },
  { type: 'Age out of 18–65',      empId: 'TNV0039', name: 'Employee 39',    dob: '01/06/1953', age: '73' },
  { type: 'Missing gender',        empId: 'TNV0040', name: 'Employee 40',    dob: '15/03/1991', age: '35' },
  { type: 'Duplicate Employee ID', empId: 'TNV0041', name: 'Duplicate Singh', dob: '10/08/1992', age: '34' },
  { type: 'Invalid salary',        empId: 'TNV0042', name: 'Salary Error',   dob: '22/11/1997', age: '29' },
];

/**
 * The repair queue as roster rows, so the Repair step can use the same lane table as the
 * proposals census tab. Each issue names the field that needs fixing and why, which is what
 * drives the inline input's placeholder and its validation.
 */
const CENSUS_REPAIR_MEMBERS: CensusMember[] = (() => {
  const SPEC: Record<string, { field: string; reason: 'MISSING' | 'MALFORMED' | 'OUT_OF_RANGE'; blocks: 'PRICING' | 'CLASSIFICATION' | 'BOTH' }> = {
    'Invalid DOB':           { field: 'Date of birth', reason: 'MALFORMED',    blocks: 'CLASSIFICATION' },
    'Age out of 18–65':      { field: 'Date of birth', reason: 'OUT_OF_RANGE', blocks: 'CLASSIFICATION' },
    'Missing gender':        { field: 'Gender',        reason: 'MISSING',      blocks: 'CLASSIFICATION' },
    'Duplicate Employee ID': { field: 'Employee ID',   reason: 'MALFORMED',    blocks: 'BOTH'           },
    'Invalid salary':        { field: 'Annual salary', reason: 'MISSING',      blocks: 'PRICING'        },
  };
  return CENSUS_ISSUES.map((issue) => {
    const spec = SPEC[issue.type];
    const src = MOCK_CENSUS_MEMBERS.find(m => m.empId === issue.empId);
    const age = Number(issue.age);
    // Sum assured follows the quote's 3× salary convention; a zero salary leaves it unknown,
    // which is exactly what the lane should surface as "missing".
    const cover = src && src.salary > 0 ? src.salary * 3 : undefined;
    return {
      memberRef: issue.empId,
      name: issue.name,
      age: Number.isFinite(age) ? age : (undefined as unknown as number),
      gender: (src?.gender === 'F' ? 'F' : src?.gender === 'M' ? 'M' : 'OTHER') as 'M' | 'F' | 'OTHER',
      planCode: src?.grade ?? '—',
      planLabel: src?.grade ?? '—',
      classification: 'STP' as const,
      premium: null,
      route: 'REPAIR' as const,
      openItemsCount: 1,
      requestedCover: cover,
      df_requirementId: `${issue.empId}-${spec.field}`,
      df_fieldName: spec.field,
      df_reason: spec.reason,
      df_blocks: spec.blocks,
      df_currentValue: spec.field === 'Date of birth' ? issue.dob : '',
    } as CensusMember & { requestedCover?: number };
  });
})();

function QuoteCensusRevamp() {
  const { rfqId } = useParams<{ rfqId: string }>();
  const { bundle, updateBundle } = useRfqBundle();
  // Restore state from module-level store (survives tab switches)
  const stored = getCensusState(rfqId);
  // Auto-detect census mode from bundle data if not yet set in session
  const derivedMode = stored.mode ?? (
    (bundle?.members ?? []).length > 0 ? 'upload' :
    bundle?.headcountData ? 'headcount' : null
  );
  const [censusMode, setCensusMode] = React.useState<'headcount' | 'upload' | null>(derivedMode);
  const [uploadStep, setUploadStep] = React.useState<1|2|3|4>(stored.uploadStep || ((bundle?.members ?? []).length > 0 ? 4 : 1));
  const [totalLives, setTotalLives] = React.useState(stored.headcountLives || bundle?.headcountData?.totalLives || 0);
  const [declared, setDeclared] = React.useState(stored.headcountDeclared || !!bundle?.headcountData);

  // Write census status to module-level registry
  React.useEffect(() => { setCensusStatusField(rfqId, 'mode', censusMode); }, [rfqId, censusMode]);
  React.useEffect(() => { setCensusStatusField(rfqId, 'headcountLives', totalLives); }, [rfqId, totalLives]);
  React.useEffect(() => { setCensusStatusField(rfqId, 'headcountDeclared', declared); }, [rfqId, declared]);
  React.useEffect(() => { setCensusStatusField(rfqId, 'uploadStep', uploadStep); }, [rfqId, uploadStep]);
  React.useEffect(() => { setCensusStatusField(rfqId, 'uploadPublished', uploadStep === 4); }, [rfqId, uploadStep]);
  const [uploadedFile, setUploadedFile] = React.useState<string | null>(stored.uploadedFile);
  // Whether the shared column-mapping panel considers every required field mapped and
  // confirmed — gates the "Continue to Repair" action, mirroring the proposals census flow.
  const [mappingReady, setMappingReady] = React.useState(false);
  // Member refs whose issue has been repaired — they drop out of the repair lane.
  const [repaired, setRepaired] = React.useState(() => new Set<string>(stored.excluded));
  const [search, setSearch] = React.useState(stored.search);
  const [repairSearch, setRepairSearch] = React.useState('');
  const [repairBucket, setRepairBucket] = React.useState<'all' | 'missing' | 'malformed' | 'other'>('all');
  const [inlineRepairEdits, setInlineRepairEdits] = React.useState<Record<string, string>>({});
  const [inlineRepairErrors, setInlineRepairErrors] = React.useState<Record<string, string>>({});
  const repairUploadRef = React.useRef<HTMLInputElement>(null);

  // Persist all UI fields to module-level store
  React.useEffect(() => { setCensusStatusField(rfqId, 'uploadedFile', uploadedFile); }, [rfqId, uploadedFile]);
  React.useEffect(() => { setCensusStatusField(rfqId, 'excluded', [...repaired]); }, [rfqId, repaired]);
  React.useEffect(() => { setCensusStatusField(rfqId, 'search', search); }, [rfqId, search]);

  // ── Repair lane derivation ──
  const openRepairs = CENSUS_REPAIR_MEMBERS.filter(m => !repaired.has(m.memberRef));
  const repairCounts = {
    all: openRepairs.length,
    missing: openRepairs.filter(m => m.df_reason === 'MISSING').length,
    malformed: openRepairs.filter(m => m.df_reason === 'MALFORMED').length,
    other: openRepairs.filter(m => m.df_reason !== 'MISSING' && m.df_reason !== 'MALFORMED').length,
  };
  const repairRows = openRepairs
    .filter(m => repairBucket === 'all'
      || (repairBucket === 'missing' && m.df_reason === 'MISSING')
      || (repairBucket === 'malformed' && m.df_reason === 'MALFORMED')
      || (repairBucket === 'other' && m.df_reason !== 'MISSING' && m.df_reason !== 'MALFORMED'))
    .filter(m => !repairSearch
      || m.name.toLowerCase().includes(repairSearch.toLowerCase())
      || m.memberRef.toLowerCase().includes(repairSearch.toLowerCase()));

  function markRepaired(refs: string[]) {
    setRepaired(prev => { const next = new Set(prev); refs.forEach(r => next.add(r)); return next; });
    setInlineRepairEdits(prev => { const next = { ...prev }; refs.forEach(r => { delete next[r]; }); return next; });
    setInlineRepairErrors(prev => { const next = { ...prev }; refs.forEach(r => { delete next[r]; }); return next; });
  }

  function applyInlineRepair(member: CensusMember) {
    const value = (inlineRepairEdits[member.memberRef] ?? '').trim();
    if (!value) return; // nothing typed yet — don't nag on a passing blur
    const validation = validateInlineRepairValue(member.df_fieldName, value);
    if (!validation.ok) {
      setInlineRepairErrors(prev => ({ ...prev, [member.memberRef]: validation.message }));
      return;
    }
    markRepaired([member.memberRef]);
  }

  function downloadRepairCsv() {
    const header = ['member_ref', 'name', 'field', 'reason', 'current_value', 'corrected_value'];
    const rows = openRepairs.map(m => [
      m.memberRef, m.name, m.df_fieldName ?? '', m.df_reason ?? '',
      m.df_currentValue ?? '', inlineRepairEdits[m.memberRef] ?? '',
    ]);
    const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [header, ...rows].map(r => r.map(v => esc(String(v))).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repair_sheet_${rfqId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function uploadRepairCsv(file: File) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return;
    const parseRow = (line: string) => {
      const out: string[] = [];
      let cur = ''; let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = !inQ;
        } else if (ch === ',' && !inQ) { out.push(cur); cur = ''; }
        else cur += ch;
      }
      out.push(cur);
      return out.map(v => v.trim());
    };
    const headers = parseRow(lines[0]).map(h => h.toLowerCase());
    const refIdx = headers.findIndex(h => h === 'member_ref' || h === 'memberref' || h === 'member id');
    const valueIdx = headers.findIndex(h => h === 'corrected_value' || h === 'corrected value' || h === 'value' || h === 'fix_value');
    if (refIdx === -1 || valueIdx === -1) return;
    const next: Record<string, string> = {};
    for (let i = 1; i < lines.length; i++) {
      const cols = parseRow(lines[i]);
      const ref = cols[refIdx];
      if (ref && (cols[valueIdx] ?? '')) next[ref] = cols[valueIdx];
    }
    setInlineRepairEdits(prev => ({ ...prev, ...next }));
  }

  const filtered =MOCK_CENSUS_MEMBERS.filter(m => !search || [m.empId, m.name, m.grade, m.city].some(v => v.toLowerCase().includes(search.toLowerCase())));

  const thCls = 'text-left px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap';
  const tdCls = 'px-3 py-2.5 text-xs';

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-foreground">Census</h2>
        <p className="text-sm text-muted-foreground mt-0.5">Pick how you'll share member data — switch anytime.</p>
      </div>

      {/* Mode cards */}
      <div className="grid grid-cols-2 gap-3">
        {([
          { key: 'headcount' as const, icon: Users, title: 'Headcount declaration', sub: 'Fast · indicative pricing',
            bullets: ['Total lives + total Sum Assured only', 'Grade / age-band splits captured at version creation', 'Member data verified at issuance'] },
          { key: 'upload' as const, icon: Upload, title: 'Full census upload', sub: 'Recommended · exact pricing',
            bullets: ['Per-member premium', 'Unlocks age-band & salary-multiple SA', 'Best for issuance-ready quotes'] },
        ]).map(({ key, icon: Icon, title, sub, bullets }) => (
          <button key={key} type="button"
            onClick={() => {
              setCensusMode(key);
              if (key === 'upload') {
                setUploadStep(1);
                setTotalLives(0);
                setDeclared(false);
                updateBundle({ headcountData: undefined });
              }
            }}
            className={cn('relative rounded-xl border px-4 py-4 text-left flex flex-col gap-3 transition-colors',
              censusMode === key ? 'border-foreground/30 bg-muted/20' : 'border-border bg-card hover:bg-muted/10')}>
            {censusMode === key && (
              <span className="absolute top-3 right-3 text-[10px] font-semibold text-primary flex items-center gap-1">
                <Check className="size-3" /> Selected
              </span>
            )}
            <div className={cn('size-9 rounded-full flex items-center justify-center shrink-0',
              censusMode === key ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
              <Icon className="size-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
            </div>
            <ul className="flex flex-col gap-1">
              {bullets.map(b => (
                <li key={b} className="text-xs text-muted-foreground flex items-start gap-1.5">
                  <span className="mt-1.5 size-1 rounded-full bg-muted-foreground/40 shrink-0" />{b}
                </li>
              ))}
            </ul>
          </button>
        ))}
      </div>

      {/* Headcount mode */}
      {censusMode === 'headcount' && (
        <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
          <div>
            <p className="text-sm font-semibold text-foreground">Total lives</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Only the aggregate is captured here. Grade-level and age-band splits are collected at the <strong>version creation</strong> step, so each pricing strategy can slice the population differently.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-muted/5 p-3 grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Total Lives</label>
              <input type="number" min={0} value={totalLives || ''} onChange={e => setTotalLives(Number(e.target.value))}
                className="h-10 rounded-md border border-input bg-background px-3 text-right text-sm font-semibold tabular-nums focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" />
            </div>
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input type="checkbox" checked={declared} onChange={e => setDeclared(e.target.checked)} className="size-4 rounded border-input accent-primary" />
            <span className="text-sm text-foreground">Client declares that headcount above is accurate.</span>
          </label>
        </div>
      )}

      {/* Upload wizard */}
      {censusMode === 'upload' && (
        <div className="flex flex-col gap-4">
          {/* Step bar */}
          {uploadedFile && (
            <div className="rounded-xl border border-border bg-card px-4 py-3 flex items-center gap-2">
              {([{ n: 1, label: 'Upload' }, { n: 2, label: 'Map' }, { n: 3, label: 'Repair' }, { n: 4, label: 'Publish' }] as const).map(({ n, label }, i, arr) => (
                <React.Fragment key={n}>
                  <button type="button" onClick={() => setUploadStep(n)}
                    className={cn('flex items-center gap-1.5 shrink-0', uploadStep === n ? 'text-foreground font-semibold' : n < uploadStep ? 'text-primary' : 'text-muted-foreground/40')}>
                    <span className={cn('size-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0',
                      uploadStep === n ? 'bg-primary text-primary-foreground' : n < uploadStep ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground/40')}>
                      {n}
                    </span>
                    <span className="text-xs">{label}</span>
                  </button>
                  {i < arr.length - 1 && <div className={cn('flex-1 h-px', n < uploadStep ? 'bg-primary/30' : 'bg-border/40')} />}
                </React.Fragment>
              ))}
            </div>
          )}

          {/* Step 1 */}
          {uploadStep === 1 && (
            <div className="rounded-xl border border-border bg-card p-8 flex flex-col items-center gap-4 text-center">
              <div className="size-10 rounded-full border border-border flex items-center justify-center">
                <Upload className="size-5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Upload census (CSV / XLSX)</p>
                <p className="text-xs text-muted-foreground mt-0.5">We'll parse headers, then help you map columns and repair issues.</p>
              </div>
              <Button onClick={() => { setUploadedFile('census.csv'); setUploadStep(2); }} className="gap-1.5 rounded-full px-6">
                <Upload className="size-3.5" /> Choose CSV / XLSX
              </Button>
              <p className="text-xs text-muted-foreground">— or use a sample —</p>
              {[{ label: 'Sample: TechNova (42, no SA col)', file: 'technova_42.csv' }, { label: 'Sample: Meridian (50 + SA col)', file: 'meridian_50.csv' }].map(s => (
                <Button key={s.file} variant="outline" className="w-full max-w-xs rounded-full"
                  onClick={() => { setUploadedFile(s.file); setUploadStep(2); }}>
                  {s.label}
                </Button>
              ))}
            </div>
          )}

          {/* Step 2 — same column-mapping panel as the proposals census flow: required
              fields, auto-match/confirm workflow, and per-field format validation. */}
          {uploadStep === 2 && (
            <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
              <ColumnMappingPanel
                fileNames={[uploadedFile ?? 'census.csv']}
                onReadyChange={setMappingReady}
                onConfirm={() => setUploadStep(3)}
                onCancel={() => setUploadStep(1)}
              />
              <div className="flex gap-2">
                <Button disabled={!mappingReady} onClick={() => setUploadStep(3)}>Continue to Repair</Button>
                <Button variant="ghost" onClick={() => setUploadStep(1)}>Back</Button>
              </div>
            </div>
          )}

          {/* Step 3 */}
          {uploadStep === 3 && (
            <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
              {/* Lane header — same actions as the proposals repair lane */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <p className="text-body font-semibold text-foreground">Repair lane</p>
                  {repairCounts.all === 0 && (
                    <span className="inline-flex items-center gap-1 text-caption-sm font-semibold text-green-600">
                      <CheckCircle2 className="size-3.5" /> All clear
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  <Button size="sm" variant="ghost" className="h-8 shrink-0 text-body-sm"
                    disabled={repairCounts.all === 0}
                    onClick={() => markRepaired(openRepairs.map(m => m.memberRef))}>
                    Simulate Repair
                  </Button>
                  <Button size="sm" variant="outline" className="h-8 shrink-0 text-body-sm gap-1.5" onClick={downloadRepairCsv}>
                    <Download className="size-3.5" /> Download repair file
                  </Button>
                  <Button size="sm" variant="outline" className="h-8 shrink-0 text-body-sm gap-1.5" onClick={() => repairUploadRef.current?.click()}>
                    <Upload className="size-3.5" /> Upload repaired file
                  </Button>
                </div>
                <input ref={repairUploadRef} type="file" accept=".csv" className="sr-only"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) await uploadRepairCsv(f);
                    e.target.value = '';
                  }} />
              </div>

              {/* Search + issue-type filter */}
              <div className="flex items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                  <input type="text" placeholder="Search by member name or ID" value={repairSearch}
                    onChange={e => setRepairSearch(e.target.value)}
                    className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-body-sm focus:outline-none focus:ring-1 focus:ring-ring" />
                  {repairSearch && (
                    <button onClick={() => setRepairSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      <X className="size-3" />
                    </button>
                  )}
                </div>
                {(() => {
                  const opts = [
                    { value: 'all'       as const, label: 'All',                      count: repairCounts.all       },
                    { value: 'missing'   as const, label: 'Mandatory Fields Missing', count: repairCounts.missing   },
                    { value: 'malformed' as const, label: 'Wrong Format',             count: repairCounts.malformed },
                    { value: 'other'     as const, label: 'Other Issues',             count: repairCounts.other     },
                  ];
                  const active = opts.find(o => o.value === repairBucket) ?? opts[0];
                  return (
                    <Select value={repairBucket} onValueChange={v => setRepairBucket(v as typeof repairBucket)}>
                      <SelectTrigger className="h-8 w-44 text-body-sm shrink-0">
                        <SelectValue>{active.label} ({active.count})</SelectValue>
                      </SelectTrigger>
                      <SelectContent align="end">
                        {opts.map(o => <SelectItem key={o.value} value={o.value}>{o.label} ({o.count})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  );
                })()}
              </div>

              <VirtualizedRoster
                members={repairRows}
                totalRosterSize={CENSUS_REPAIR_MEMBERS.length}
                laneFilter="repair"
                inlineRepairEdits={inlineRepairEdits}
                inlineRepairErrors={inlineRepairErrors}
                onInlineRepairEdit={(memberRef, value) => {
                  setInlineRepairEdits(prev => ({ ...prev, [memberRef]: value }));
                  setInlineRepairErrors(prev => {
                    if (!prev[memberRef]) return prev;
                    const next = { ...prev };
                    delete next[memberRef];
                    return next;
                  });
                }}
                onInlineRepairSubmit={applyInlineRepair}
              />

              <div className="flex gap-2">
                <Button onClick={async () => {
                  setUploadStep(4);
                  const mems = MOCK_CENSUS_MEMBERS.map((m) => ({
                    memberNumber: m.empId, rfqId, name: m.name, dateOfBirth: `${new Date().getFullYear() - m.age}-01-15`,
                    gender: m.gender === 'M' ? 'M' as const : 'F' as const, grade: m.grade, location: m.city, salary: m.salary,
                    sumAssured: m.salary * 3, coverages: [] as never[],
                  }));
                  const summary = { totalLives: mems.length, quality: { trafficLight: CensusQuality.G } };
                  const gradeMap = new Map<string, { lives: number; totalSalary: number; totalSA: number }>();
                  mems.forEach(m => {
                    const cur = gradeMap.get(m.grade) ?? { lives: 0, totalSalary: 0, totalSA: 0 };
                    gradeMap.set(m.grade, { lives: cur.lives + 1, totalSalary: cur.totalSalary + m.salary, totalSA: cur.totalSA + m.sumAssured });
                  });
                  const grades = Array.from(gradeMap.entries()).map(([grade, d]) => ({
                    grade, lives: d.lives, avgSalary: Math.round(d.totalSalary / d.lives), avgSumAssured: Math.round(d.totalSA / d.lives),
                  }));
                  const hd = { totalLives: mems.length, grades };
                  try { await bulkImportMembers(rfqId, mems); } catch (e) { console.error('bulkImport failed', e); }
                  try { await updateCensusSummary(rfqId, summary); } catch (e) { console.error('censusSummary failed', e); }
                  try { await updateHeadcount(rfqId, hd); } catch (e) { console.error('headcount failed', e); }
                  updateBundle({ members: mems, censusSummary: summary, headcountData: hd });
                }}>Publish</Button>
                <Button variant="ghost" onClick={() => setUploadStep(2)}>Back</Button>
              </div>
            </div>
          )}

          {/* Step 4: Workbench */}
          {uploadStep === 4 && (
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border/40 flex items-center justify-between">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Users className="size-4 text-muted-foreground shrink-0" />
                  Member workbench
                  <span className="text-xs font-normal text-muted-foreground">— every life, searchable &amp; editable</span>
                </p>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <Download className="size-3.5" /> Download Excel
                </Button>
              </div>
              <div className="px-4 py-3 border-b border-border/40 flex items-center gap-3">
                <div className="relative flex-1 max-w-xs">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                  <input type="text" value={search} onChange={e => setSearch(e.target.value)}
                    placeholder="Search emp ID, name, grade or location..."
                    className="w-full h-8 rounded-md border border-input bg-transparent pl-8 pr-3 text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow]" />
                </div>
                <span className="text-xs text-muted-foreground">{filtered.length} of {MOCK_CENSUS_MEMBERS.length} members</span>
              </div>
              <div className="overflow-y-auto" style={{ maxHeight: 360 }}>
                <table className="w-full">
                  <thead className="sticky top-0 bg-muted/30 border-b border-border">
                    <tr>{['Emp ID', 'Name', 'Age', 'Gender', 'Grade', 'Salary', 'Location', 'SA', 'Status', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {filtered.map((m, i) => (
                      <tr key={`${m.empId}-${i}`} className="border-b border-border/30 last:border-0 hover:bg-muted/10">
                        <td className={cn(tdCls, 'font-mono')}>{m.empId}</td>
                        <td className={tdCls}>{m.name}</td>
                        <td className={cn(tdCls, 'tabular-nums')}>{m.age}</td>
                        <td className={tdCls}>{m.gender}</td>
                        <td className={tdCls}>{m.grade}</td>
                        <td className={cn(tdCls, 'tabular-nums')}>₹{m.salary.toLocaleString('en-IN')}</td>
                        <td className={tdCls}>{m.city}</td>
                        <td className={cn(tdCls, 'text-muted-foreground')}>—</td>
                        <td className={tdCls}>
                          <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full border',
                            m.status === 'CLEAN' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200')}>
                            {m.status}
                          </span>
                        </td>
                        <td className={tdCls}><button type="button" className="text-xs text-primary hover:underline">Edit</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Module-level field value cache (persists across tab switches) ────────────
// Survives unmount/remount; cleared only on full page reload.
const _fieldCache = new Map<string, Record<string, unknown>>();
function cacheField(rfqId: string, key: string, value: unknown) {
  const prev = _fieldCache.get(rfqId) ?? {};
  _fieldCache.set(rfqId, { ...prev, [key]: value });
}
function cached<T>(rfqId: string, key: string): T | undefined {
  return _fieldCache.get(rfqId)?.[key] as T | undefined;
}

// ─── QuoteSetupPolicySection ──────────────────────────────────────────────────

function QuoteSetupPolicySection() {
  const { rfqId } = useParams<{ rfqId: string }>();
  const { bundle } = useRfqBundle();
  const seededBundle = bundle as (RfqBundle & { productName?: string; policyTerm?: string }) | null;
  const [productType, setProductType] = React.useState(() => cached<string>(rfqId, 'productType') ?? 'GTL');
  const [productName, setProductName] = React.useState(() => cached<string>(rfqId, 'productName') ?? seededBundle?.productName ?? 'GTL_STANDARD');
  const [rtc, setRtc] = React.useState('GTL');
  const [schemeType, setSchemeType] = React.useState(() => cached<string>(rfqId, 'schemeType') ?? bundle?.schemeType ?? 'EMPLOYER_OBLIGATORY');
  const [participationType, setParticipationType] = React.useState(() => cached<string>(rfqId, 'participationType') ?? bundle?.participationType ?? 'COMPULSORY');
  const [businessType, setBusinessType] = React.useState(() => cached<string>(rfqId, 'businessType') ?? bundle?.businessType ?? 'NEW');
  const [psd, setPsd] = React.useState(() => cached<string>(rfqId, 'psd') ?? bundle?.effectiveDate ?? '');
  const [policyTerm, setPolicyTerm] = React.useState(() => cached<string>(rfqId, 'policyTerm') ?? seededBundle?.policyTerm ?? '1 year');

  // Persist to cache on every change
  React.useEffect(() => { cacheField(rfqId, 'productType', productType); }, [rfqId, productType]);
  React.useEffect(() => { cacheField(rfqId, 'productName', productName); }, [rfqId, productName]);
  React.useEffect(() => { cacheField(rfqId, 'schemeType', schemeType); }, [rfqId, schemeType]);
  React.useEffect(() => { cacheField(rfqId, 'participationType', participationType); }, [rfqId, participationType]);
  React.useEffect(() => { cacheField(rfqId, 'businessType', businessType); }, [rfqId, businessType]);
  React.useEffect(() => { cacheField(rfqId, 'psd', psd); }, [rfqId, psd]);
  React.useEffect(() => { cacheField(rfqId, 'policyTerm', policyTerm); }, [rfqId, policyTerm]);

  // Write to registry on every change
  React.useEffect(() => { setQuoteSetupField(rfqId, 'productName', productName); }, [rfqId, productName]);
  React.useEffect(() => { setQuoteSetupField(rfqId, 'schemeType', schemeType); }, [rfqId, schemeType]);
  React.useEffect(() => { setQuoteSetupField(rfqId, 'participationType', participationType); }, [rfqId, participationType]);
  React.useEffect(() => { setQuoteSetupField(rfqId, 'psd', psd); }, [rfqId, psd]);

  // Simulate entry: fill policy fields
  React.useEffect(() => {
    const handler = (e: Event) => {
      const { bundle: b } = (e as CustomEvent).detail;
      setProductType('GTL');              cacheField(rfqId, 'productType', 'GTL');
      setProductName('GTL_STANDARD');     cacheField(rfqId, 'productName', 'GTL_STANDARD');
      const st = b?.schemeType ?? 'EMPLOYER_OBLIGATORY';
      setSchemeType(st);                  cacheField(rfqId, 'schemeType', st);
      const pt = b?.participationType ?? 'COMPULSORY';
      setParticipationType(pt);           cacheField(rfqId, 'participationType', pt);
      const bt = b?.businessType ?? 'NEW';
      setBusinessType(bt);                cacheField(rfqId, 'businessType', bt);
      const date = b?.effectiveDate ?? '2026-08-01';
      setPsd(date);                       cacheField(rfqId, 'psd', date);
      setPolicyTerm('1 year');            cacheField(rfqId, 'policyTerm', '1 year');
    };
    window.addEventListener('simulate-quote-setup', handler);
    return () => window.removeEventListener('simulate-quote-setup', handler);
  }, [rfqId]);

  // Auto-compute policy end date: PSD + 12 months - 1 day
  const ped = React.useMemo(() => {
    if (!psd) return '';
    const d = new Date(psd);
    d.setFullYear(d.getFullYear() + 1);
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }, [psd]);

  const labelCls = 'text-[11px] font-semibold uppercase tracking-wide text-muted-foreground';
  const selectCls = 'w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/50 transition-[color,box-shadow]';
  const inputCls = 'w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow] placeholder:text-muted-foreground/50';

  return (
    <div className="flex flex-col gap-5">

      {/* Product card */}
      <div className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Package className="size-4 text-muted-foreground shrink-0" />
          <p className="text-sm font-semibold text-foreground">Product</p>
        </div>
        <p className="text-xs text-muted-foreground -mt-2">
          Pick a filed product — scheme usage and participation are restricted to what the product is filed for.
        </p>
        <div className="grid grid-cols-3 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className={labelCls}>Product Type <span className="text-destructive">*</span></label>
            <Select value={productType} onValueChange={setProductType}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="GTL">Group Term Life (GTL)</SelectItem>
                <SelectItem value="GCL">Group Credit Life (GCL)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={labelCls}>Product Name <span className="text-destructive">*</span></label>
            <Select value={productName} onValueChange={setProductName}>
              <SelectTrigger className="h-9"><SelectValue placeholder="— select —" /></SelectTrigger>
              <SelectContent>
                {GTL_PRODUCTS.map((p) => (
                  <SelectItem key={p.code} value={p.code}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={labelCls}>Scheme Type <span className="text-destructive">*</span></label>
            <Select value={schemeType} onValueChange={setSchemeType}>
              <SelectTrigger className="h-9"><SelectValue placeholder="— select —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="EMPLOYER_OBLIGATORY">Employer Obligatory</SelectItem>
                <SelectItem value="EMPLOYER_VOLUNTARY">Employer Voluntary</SelectItem>
                <SelectItem value="AFFINITY">Affinity</SelectItem>
                <SelectItem value="MICRO">Micro</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={labelCls}>Participation Type <span className="text-destructive">*</span></label>
            <Select value={participationType} onValueChange={setParticipationType}>
              <SelectTrigger className="h-9"><SelectValue placeholder="— select —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="COMPULSORY">Compulsory</SelectItem>
                <SelectItem value="VOLUNTARY">Voluntary</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={labelCls}>Business Type <span className="text-destructive">*</span></label>
            <Select value={businessType} onValueChange={setBusinessType}>
              <SelectTrigger className="h-9"><SelectValue placeholder="— select —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="NEW">New</SelectItem>
                <SelectItem value="TAKEOVER">Takeover</SelectItem>
                <SelectItem value="RENEWAL">Renewal</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Policy dates card */}
      <div className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <CalendarDays className="size-4 text-muted-foreground shrink-0" />
          <p className="text-sm font-semibold text-foreground">Policy dates</p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className={labelCls}>Policy Start Date (PSD) <span className="text-destructive">*</span></label>
            <input type="date" value={psd} onChange={e => setPsd(e.target.value)} className={inputCls} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={labelCls}>Policy End Date (Auto)</label>
            <input type="text" value={ped} readOnly placeholder="Auto-calculated"
              className="w-full h-9 rounded-md border border-input bg-muted/20 px-3 text-sm text-foreground placeholder:text-muted-foreground/50 cursor-default" />
            {ped && <p className="text-[10px] text-muted-foreground">PSD + 12 months − 1 day</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={labelCls}>Original Commencement Date (OCD)</label>
            <div className="h-9 rounded-md border border-input bg-muted/20 px-3 flex items-center text-sm text-muted-foreground italic">
              {businessType === 'NEW' || !businessType ? 'Not applicable for New business' : ''}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={labelCls}>Policy Term</label>
            <input type="text" value={policyTerm} onChange={e => setPolicyTerm(e.target.value)}
              className={inputCls} />
          </div>
        </div>
      </div>

    </div>
  );
}

// ─── QuoteSetupIntermediarySection ───────────────────────────────────────────

const INTERMEDIARY_REGISTRY = [
  { partyRef: 'IMD-1001', name: 'Marsh India Insurance Brokers',     imdCode: 'IMD10021', type: 'Broker',          city: 'Mumbai'    },
  { partyRef: 'IMD-1002', name: 'Willis Towers Watson India',        imdCode: 'IMD10034', type: 'Broker',          city: 'Mumbai'    },
  { partyRef: 'IMD-1003', name: 'Aon India Insurance Brokers',       imdCode: 'IMD10045', type: 'Broker',          city: 'Delhi'     },
  { partyRef: 'IMD-1004', name: 'Gallagher Insurance Brokers',       imdCode: 'IMD10058', type: 'Broker',          city: 'Bengaluru' },
  { partyRef: 'IMD-1005', name: 'Howden Insurance Brokers India',    imdCode: 'IMD10067', type: 'Broker',          city: 'Chennai'   },
  { partyRef: 'IMD-1006', name: 'ICICI Prudential Insurance',        imdCode: 'IMD20011', type: 'Corporate Agent', city: 'Mumbai'    },
  { partyRef: 'IMD-1007', name: 'HDFC Bank Insurance Desk',          imdCode: 'IMD30005', type: 'Bank',            city: 'Mumbai'    },
  { partyRef: 'IMD-1008', name: 'Tata AIA Life Agent Network',       imdCode: 'IMD40012', type: 'Agent',           city: 'Pune'      },
];
type IntermediaryEntry = typeof INTERMEDIARY_REGISTRY[0];

/**
 * Intermediary type label for the header badge — 'Broker' / 'Agent' / 'Corporate Agent' /
 * 'Bank'. A registry match wins (it carries the specific type a name was onboarded under);
 * otherwise falls back to the enum. Direct has no type — callers branch on chain first.
 */
function intermediaryTypeLabel(
  intermediaryType: IntermediaryType | undefined,
  brokerName: string | undefined,
): string {
  if (!intermediaryType || intermediaryType === IntermediaryType.DIRECT) return '';
  const registryMatch = INTERMEDIARY_REGISTRY.find((p) => p.name === brokerName);
  if (registryMatch) return registryMatch.type;
  switch (intermediaryType) {
    case IntermediaryType.BROKER: return 'Broker';
    case IntermediaryType.CORPORATE_AGENT: return 'Corporate Agent';
    case IntermediaryType.BANCASSURANCE: return 'Bank';
    case IntermediaryType.AGENT: return 'Agent';
    default: return 'Broker';
  }
}

const EMPLOYEE_REGISTRY = [
  { empId: 'EMP-10231', name: 'Priya Sharma',    designation: 'Senior Sales Manager',   department: 'Sales',          city: 'Mumbai'    },
  { empId: 'EMP-10455', name: 'Ankit Verma',     designation: 'Relationship Manager',    department: 'Servicing',      city: 'Delhi'     },
  { empId: 'EMP-10102', name: 'Rahul Kapoor',    designation: 'Lead Underwriter',        department: 'Underwriting',   city: 'Mumbai'    },
  { empId: 'EMP-10389', name: 'Sneha Iyer',      designation: 'Sales Executive',         department: 'Sales',          city: 'Bengaluru' },
  { empId: 'EMP-10540', name: 'Deepak Menon',    designation: 'Senior RM',               department: 'Servicing',      city: 'Chennai'   },
  { empId: 'EMP-10672', name: 'Ritu Agarwal',    designation: 'Regional Sales Head',     department: 'Sales',          city: 'Delhi'     },
  { empId: 'EMP-10718', name: 'Karan Malhotra',  designation: 'Sales Manager',           department: 'Sales',          city: 'Hyderabad' },
  { empId: 'EMP-10803', name: 'Meera Nair',      designation: 'Relationship Manager',    department: 'Servicing',      city: 'Mumbai'    },
  { empId: 'EMP-10295', name: 'Vikram Singh',    designation: 'Sales Executive',         department: 'Sales',          city: 'Pune'      },
  { empId: 'EMP-10961', name: 'Pooja Deshmukh',  designation: 'Senior RM',               department: 'Servicing',      city: 'Pune'      },
  { empId: 'EMP-10147', name: 'Arjun Reddy',     designation: 'Sales Manager',           department: 'Sales',          city: 'Hyderabad' },
  { empId: 'EMP-10588', name: 'Nisha Gupta',     designation: 'Relationship Manager',    department: 'Servicing',      city: 'Bengaluru' },
];

function QuoteSetupIntermediarySection() {
  const { rfqId } = useParams<{ rfqId: string }>();
  const { bundle } = useRfqBundle();
  const seededChain: 'direct' | 'intermediated' | null =
    bundle?.intermediaryType
      ? (bundle.intermediaryType === IntermediaryType.DIRECT ? 'direct' : 'intermediated')
      : null;

  // Auto-link if broker name from seed matches an intermediary in registry
  const autoLinkedInt = React.useMemo(() => {
    if (!bundle?.brokerName) return null;
    return INTERMEDIARY_REGISTRY.find(p => p.name === bundle.brokerName) ?? null;
  }, [bundle?.brokerName]);

  const [chain, setChain] = React.useState<'direct' | 'intermediated' | null>(() => cached<'direct' | 'intermediated' | null>(rfqId, 'chain') ?? seededChain);
  const [intMode, setIntMode] = React.useState<'idle' | 'new-pending' | 'new-created' | 'linked'>(() =>
    cached<string>(rfqId, 'intMode') as any ?? (seededChain === 'intermediated' && autoLinkedInt ? 'linked' : (seededChain === 'intermediated' && bundle?.brokerName ? 'linked' : 'idle'))
  );
  const [linkedInt, setLinkedInt] = React.useState<IntermediaryEntry | null>(autoLinkedInt);
  const [intType, setIntType] = React.useState(
    autoLinkedInt?.type || intermediaryTypeLabel(bundle?.intermediaryType, bundle?.brokerName) || 'Broker'
  );
  const [intSearch, setIntSearch] = React.useState('');
  const [intDropdownOpen, setIntDropdownOpen] = React.useState(false);
  const [intCode, setIntCode] = React.useState('');
  const [newIntName, setNewIntName] = React.useState('');
  const [newIntImd, setNewIntImd] = React.useState('');
  const [intCreating, setIntCreating] = React.useState(false);
  const [intCreatedRef, setIntCreatedRef] = React.useState('');
  const intInputRef = React.useRef<HTMLInputElement>(null);

  const [salesPerson, setSalesPerson] = React.useState(() => cached<string>(rfqId, 'salesPerson') ?? bundle?.salesOwner?.name ?? '');
  const [servicingRm, setServicingRm] = React.useState(() =>
    cached<string>(rfqId, 'servicingRm') ?? (bundle as (RfqBundle & { servicingRmName?: string }) | null)?.servicingRmName ?? ''
  );
  const [salesQuery, setSalesQuery] = React.useState('');
  const [rmQuery, setRmQuery] = React.useState('');
  const [salesDropdownOpen, setSalesDropdownOpen] = React.useState(false);
  const [rmDropdownOpen, setRmDropdownOpen] = React.useState(false);

  // Simulate entry: auto-fill intermediary from bundle
  React.useEffect(() => {
    const handler = (e: Event) => {
      const { bundle: b } = (e as CustomEvent).detail;
      if (!b) return;
      // Chain
      if (b.brokerName) {
        setChain('intermediated');
        cacheField(rfqId, 'chain', 'intermediated');
        const match = INTERMEDIARY_REGISTRY.find(p => p.name === b.brokerName);
        if (match) { setLinkedInt(match); setIntType(match.type); setIntCode(match.imdCode); setIntMode('linked'); cacheField(rfqId, 'intMode', 'linked'); }
        else { setNewIntName(b.brokerName); setIntMode('new-pending'); cacheField(rfqId, 'intMode', 'new-pending'); }
      } else {
        setChain('direct');
        cacheField(rfqId, 'chain', 'direct');
      }
      // Team
      if (b.salesOwner?.name) { setSalesPerson(b.salesOwner.name); cacheField(rfqId, 'salesPerson', b.salesOwner.name); }
      else { setSalesPerson('Priya Sharma (EMP-10231)'); cacheField(rfqId, 'salesPerson', 'Priya Sharma (EMP-10231)'); }
      setServicingRm('Ankit Verma (EMP-10455)');
      cacheField(rfqId, 'servicingRm', 'Ankit Verma (EMP-10455)');
    };
    window.addEventListener('simulate-quote-setup', handler);
    return () => window.removeEventListener('simulate-quote-setup', handler);
  }, []);

  // Write to registry on every change
  React.useEffect(() => { setQuoteSetupField(rfqId, 'chain', chain); }, [rfqId, chain]);
  React.useEffect(() => { setQuoteSetupField(rfqId, 'salesPerson', salesPerson); }, [rfqId, salesPerson]);
  React.useEffect(() => { setQuoteSetupField(rfqId, 'servicingRm', servicingRm); }, [rfqId, servicingRm]);
  React.useEffect(() => {
    setQuoteSetupField(rfqId, 'intSearch', chain === 'intermediated' ? (linkedInt?.name ?? newIntName ?? intSearch) : '');
  }, [rfqId, chain, linkedInt, newIntName, intSearch]);
  React.useEffect(() => {
    setQuoteSetupField(rfqId, 'intType', chain === 'intermediated' ? intType : '');
  }, [rfqId, chain, intType]);

  const intMatches = intSearch.length >= 2
    ? INTERMEDIARY_REGISTRY.filter(p =>
        p.name.toLowerCase().includes(intSearch.toLowerCase()) ||
        p.imdCode.toLowerCase().includes(intSearch.toLowerCase())
      ).slice(0, 6)
    : [];

  const handleIntSelect = (p: IntermediaryEntry) => {
    setLinkedInt(p);
    setIntType(p.type);
    setIntCode(p.imdCode);
    setIntMode('linked');
    setIntDropdownOpen(false);
  };

  const handleIntUseNew = () => {
    setNewIntName(intSearch);
    setIntMode('new-pending');
    setIntDropdownOpen(false);
  };

  const handleIntCreate = async () => {
    setIntCreating(true);
    await new Promise(r => setTimeout(r, 700));
    const ref = `IMD-${Math.floor(2000 + Math.random() * 7000)}`;
    setIntCreatedRef(ref);
    setIntMode('new-created');
    setIntCreating(false);
  };

  const handleIntReset = () => {
    setIntMode('idle');
    setIntSearch('');
    setLinkedInt(null);
    setNewIntName('');
    setNewIntImd('');
    setIntCode('');
    setIntCreatedRef('');
    setTimeout(() => intInputRef.current?.focus(), 50);
  };

  const labelCls = 'text-[11px] font-semibold uppercase tracking-wide text-muted-foreground';
  const inputCls = 'w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow] placeholder:text-muted-foreground/50';

  // ── Intermediary linked / new-pending / new-created card ──
  const renderIntermediaryLinkedCard = () => {
    const isLinked = intMode === 'linked';
    const isNewPending = intMode === 'new-pending';
    const isCreated = intMode === 'new-created';

    const displayName = isLinked ? (linkedInt?.name ?? bundle?.brokerName ?? '') : newIntName;
    const displayImd = isLinked ? (linkedInt?.imdCode ?? '') : newIntImd;
    const ref = isLinked ? (linkedInt?.partyRef ?? '') : intCreatedRef;
    // IMD code is mandatory for a new intermediary, so it gates Create too.
    const canCreate = newIntName.trim().length > 0 && newIntImd.trim().length > 0;

    return (
      <div className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-foreground">Intermediary details</p>
          {isNewPending ? (
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5"
              disabled={!canCreate || intCreating} onClick={handleIntCreate}>
              {intCreating && <Loader2 className="size-3 animate-spin" />}
              Create
            </Button>
          ) : (
            <div className="flex items-center gap-1">
              <Button variant="secondary" size="sm" className="h-7 text-xs gap-1.5">
                <Pencil className="size-3" /> Edit
              </Button>
              <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground" onClick={handleIntReset}>
                Change <ArrowRight className="size-3" />
              </Button>
            </div>
          )}
        </div>

        {/* Status indicator */}
        {(isLinked || isCreated) && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-emerald-200 bg-emerald-50/60">
            <Link2 className="size-3.5 text-emerald-600 shrink-0" />
            <span className="text-sm font-medium text-emerald-800 flex-1">
              {isLinked ? 'Linked to Party' : 'Created'}
            </span>
            <span className="font-mono text-xs text-emerald-700 bg-white border border-emerald-200 px-1.5 py-0.5 rounded">{ref}</span>
          </div>
        )}
        {isNewPending && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-amber-200 bg-amber-50/60">
            <AlertCircle className="size-3.5 text-amber-600 shrink-0" />
            <span className="text-sm font-medium text-amber-800 flex-1">New Intermediary</span>
            <span className="text-xs text-amber-600">Not in Party — name, type and IMD code required</span>
          </div>
        )}

        {/* Name leads — it is what was searched for; type and code follow below. */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Intermediary Name {isNewPending && <span className="text-destructive">*</span>}
          </label>
          {isNewPending ? (
            <input type="text" value={newIntName} onChange={e => setNewIntName(e.target.value)}
              className="h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow]" />
          ) : (
            <div className="h-9 rounded-md border border-input bg-muted/30 px-3 flex items-center text-sm text-foreground select-all">
              {displayName}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Intermediary Type {isNewPending && <span className="text-destructive">*</span>}
            </label>
            {isNewPending ? (
              <Select value={intType} onValueChange={setIntType}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['Broker', 'Agent', 'Corporate Agent', 'Bank'].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <div className="h-9 rounded-md border border-input bg-muted/30 px-3 flex items-center text-sm text-foreground">
                {isLinked ? (linkedInt?.type ?? intType) : intType}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              IMD Code {isNewPending && <span className="text-destructive">*</span>}
            </label>
            {isNewPending ? (
              <input type="text" value={newIntImd} onChange={e => setNewIntImd(e.target.value)}
                placeholder="e.g. IMD10021"
                className="h-9 rounded-md border border-input bg-transparent px-3 text-sm font-mono tracking-wider focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow]" />
            ) : (
              <div className="h-9 rounded-md border border-input bg-muted/30 px-3 flex items-center text-sm font-mono text-foreground tracking-wide">
                {displayImd || <span className="text-muted-foreground italic font-sans font-normal tracking-normal">—</span>}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ── Intermediary search (idle mode) ──
  const renderIntermediarySearch = () => (
    <div className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-foreground">Intermediary details</p>
        <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground">
          View all intermediaries <ArrowRight className="size-3" />
        </Button>
      </div>
      {/* Search first — type and IMD are established by the pick (or captured
          on the new-intermediary card), so neither is asked for up front. */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label className={labelCls}>Search by Name or IMD Code <span className="text-destructive">*</span></label>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
            <input
              ref={intInputRef}
              type="text" value={intSearch}
              onChange={e => { setIntSearch(e.target.value); setIntDropdownOpen(true); }}
              onFocus={() => setIntDropdownOpen(true)}
              onBlur={() => setTimeout(() => setIntDropdownOpen(false), 150)}
              placeholder="e.g. Marsh India / IMD10021"
              className={cn(inputCls, 'pl-8')} />
            {intDropdownOpen && intSearch.length >= 2 && (
              <div className="absolute top-full left-0 right-0 mt-1 rounded-md border border-border bg-popover shadow-md z-20 overflow-hidden">
                {intMatches.length > 0 ? (
                  intMatches.map(p => (
                    <button key={p.partyRef} type="button" onMouseDown={() => handleIntSelect(p)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground transition-colors border-b border-border/30 last:border-0">
                      <Link2 className="size-3.5 text-muted-foreground shrink-0" />
                      <span className="font-medium text-foreground flex-1">{p.name}</span>
                      <span className="text-xs text-muted-foreground font-mono">{p.imdCode}</span>
                    </button>
                  ))
                ) : (
                  <button type="button" onMouseDown={handleIntUseNew}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground transition-colors">
                    <Plus className="size-3.5 text-muted-foreground shrink-0" />
                    <span className="text-foreground">Use <strong>&quot;{intSearch}&quot;</strong> as new intermediary</span>
                    <span className="text-xs text-muted-foreground ml-auto">no Party match</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
        <Info className="size-3 shrink-0 mt-0.5" />
        Search the Party register — picking a match auto-fills its type and IMD code. No match? Capture the new intermediary&apos;s details instead.
      </p>
    </div>
  );

  return (
    <div className="flex flex-col gap-5">

      {/* Section 1: Distribution chain */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded">Section 1</span>
          <p className="text-sm font-semibold text-foreground">Distribution chain</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[
            { key: 'direct' as const,        title: 'Direct',        desc: 'No intermediary in the chain. No commission split.' },
            { key: 'intermediated' as const, title: 'Intermediary', desc: 'Broker / Agent / Corporate agent / Bank.' },
          ].map(({ key, title, desc }) => (
            <button
              key={key} type="button"
              onClick={() => setChain(key)}
              className={cn(
                'rounded-xl border px-4 py-3.5 text-left flex flex-col gap-1 transition-colors',
                chain === key
                  ? 'border-foreground/30 bg-muted/30'
                  : 'border-border bg-card hover:bg-muted/10',
              )}
            >
              <p className="text-sm font-semibold text-foreground">{title}</p>
              <p className="text-xs text-muted-foreground leading-snug">{desc}</p>
            </button>
          ))}
        </div>

        {/* Intermediary details — shown when Intermediated is selected */}
        {chain === 'intermediated' && (
          intMode === 'idle' ? renderIntermediarySearch() : renderIntermediaryLinkedCard()
        )}
      </div>

      {/* THEN divider */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-border/40" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/50 px-2">Then</span>
        <div className="flex-1 h-px bg-border/40" />
      </div>

      {/* Section 2: Insurer team */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">Section 2</span>
          <p className="text-sm font-semibold text-foreground">Insurer team</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
          <div>
            <p className="text-sm font-semibold text-foreground">Insurer team</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Owners for this quote — mandatory for audit and hand-offs. Search the employee directory; unlisted employees cannot be added here.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className={labelCls}>Sales Person <span className="text-destructive">*</span></label>
              <div className="relative">
                <User className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none z-10" />
                {salesPerson ? (
                  <div className="flex items-center justify-between h-9 rounded-md border border-input bg-muted/30 pl-8 pr-2 text-sm text-foreground">
                    <span className="truncate">{salesPerson}</span>
                    <button type="button" onClick={() => { setSalesPerson(''); setSalesQuery(''); setTimeout(() => setSalesDropdownOpen(true), 50); }}
                      className="size-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0 cursor-pointer">
                      <X className="size-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <input type="text" value={salesQuery} onChange={e => { setSalesQuery(e.target.value); setSalesDropdownOpen(true); }}
                      onFocus={() => setSalesDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setSalesDropdownOpen(false), 200)}
                      placeholder="Search by employee ID or name (e.g. EMP-10231 or Priya)"
                      className={cn(inputCls, 'pl-8')} />
                    {salesDropdownOpen && (() => {
                      const q = salesQuery.toLowerCase();
                      const filtered = q.length >= 1
                        ? EMPLOYEE_REGISTRY.filter(e => e.name.toLowerCase().includes(q) || e.empId.toLowerCase().includes(q)).slice(0, 6)
                        : EMPLOYEE_REGISTRY.slice(0, 6);
                      return (
                        <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-md border border-border bg-popover shadow-md overflow-hidden">
                          {filtered.length === 0 ? (
                            <p className="px-3 py-2 text-xs text-muted-foreground">No employees found</p>
                          ) : filtered.map(emp => (
                            <button key={emp.empId} type="button"
                              onMouseDown={e => e.preventDefault()}
                              onClick={() => { setSalesPerson(`${emp.name} (${emp.empId})`); setSalesQuery(''); setSalesDropdownOpen(false); }}
                              className="w-full px-3 py-2 flex items-center gap-3 hover:bg-accent text-left transition-colors cursor-pointer">
                              <div className="size-7 rounded-full bg-muted flex items-center justify-center shrink-0">
                                <User className="size-3.5 text-muted-foreground" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{emp.name}</p>
                                <p className="text-[11px] text-muted-foreground truncate">{emp.designation} · {emp.department} · {emp.city}</p>
                              </div>
                              <span className="text-[10px] font-mono text-muted-foreground shrink-0">{emp.empId}</span>
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={labelCls}>Servicing RM <span className="text-destructive">*</span></label>
              <div className="relative">
                <User className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none z-10" />
                {servicingRm ? (
                  <div className="flex items-center justify-between h-9 rounded-md border border-input bg-muted/30 pl-8 pr-2 text-sm text-foreground">
                    <span className="truncate">{servicingRm}</span>
                    <button type="button" onClick={() => { setServicingRm(''); setRmQuery(''); setTimeout(() => setRmDropdownOpen(true), 50); }}
                      className="size-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0 cursor-pointer">
                      <X className="size-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <input type="text" value={rmQuery} onChange={e => { setRmQuery(e.target.value); setRmDropdownOpen(true); }}
                      onFocus={() => setRmDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setRmDropdownOpen(false), 200)}
                      placeholder="Search by employee ID or name (e.g. EMP-10231 or Priya)"
                      className={cn(inputCls, 'pl-8')} />
                    {rmDropdownOpen && (() => {
                      const q = rmQuery.toLowerCase();
                      const filtered = q.length >= 1
                        ? EMPLOYEE_REGISTRY.filter(e => e.name.toLowerCase().includes(q) || e.empId.toLowerCase().includes(q)).slice(0, 6)
                        : EMPLOYEE_REGISTRY.slice(0, 6);
                      return (
                        <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-md border border-border bg-popover shadow-md overflow-hidden">
                          {filtered.length === 0 ? (
                            <p className="px-3 py-2 text-xs text-muted-foreground">No employees found</p>
                          ) : filtered.map(emp => (
                            <button key={emp.empId} type="button"
                              onMouseDown={e => e.preventDefault()}
                              onClick={() => { setServicingRm(`${emp.name} (${emp.empId})`); setRmQuery(''); setRmDropdownOpen(false); }}
                              className="w-full px-3 py-2 flex items-center gap-3 hover:bg-accent text-left transition-colors cursor-pointer">
                              <div className="size-7 rounded-full bg-muted flex items-center justify-center shrink-0">
                                <User className="size-3.5 text-muted-foreground" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{emp.name}</p>
                                <p className="text-[11px] text-muted-foreground truncate">{emp.designation} · {emp.department} · {emp.city}</p>
                              </div>
                              <span className="text-[10px] font-mono text-muted-foreground shrink-0">{emp.empId}</span>
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
            <Info className="size-3 shrink-0 mt-0.5" />
            Sales person owns the deal end-to-end. Servicing RM handles ongoing policy servicing after issuance.
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── QuoteSetupSubsidiariesSection ───────────────────────────────────────────

/**
 * `origin` records how a row was resolved: picked from the subsidiary register
 * ('existing') or captured fresh ('new'). Undefined means the name has been
 * typed but not yet resolved either way.
 */
type SubOrigin = 'existing' | 'new';
type SubRow = { id: string; name: string; code: string; origin?: SubOrigin };
type SubsidiaryOption = { id: string; name: string; code: string; isCustom?: boolean };

const SUBSIDIARY_REGISTRY: SubsidiaryOption[] = [
  { id: 'sub-001', name: 'Orion Technocraft - Bengaluru HQ', code: 'OTC-BLR' },
  { id: 'sub-002', name: 'Orion Technocraft - Hyderabad Centre', code: 'OTC-HYD' },
  { id: 'sub-003', name: 'Orion Technocraft - Pune Development', code: 'OTC-PUN' },
  { id: 'sub-004', name: 'Novus Retail - Mumbai HO', code: 'NRT-MUM' },
  { id: 'sub-005', name: 'Novus Retail - Ahmedabad Branch', code: 'NRT-AHM' },
  { id: 'sub-006', name: 'Atlas Infrastructure - Delhi HQ', code: 'ATL-DEL' },
  { id: 'sub-007', name: 'Atlas Infrastructure - Chennai Projects', code: 'ATL-CHE' },
  { id: 'sub-008', name: 'Vertex Steelworks - Surat Plant', code: 'VTX-SRT' },
];

function QuoteSetupSubsidiariesSection() {
  const [enabled, setEnabled] = React.useState(false);
  const [rows, setRows] = React.useState<SubRow[]>([
    { id: Math.random().toString(36).slice(2), name: '', code: '' },
  ]);
  const [activeSearchRowId, setActiveSearchRowId] = React.useState<string | null>(null);
  const [customSubsidiaries, setCustomSubsidiaries] = React.useState<SubsidiaryOption[]>([]);

  const addRow = () =>
    setRows(prev => [...prev, { id: Math.random().toString(36).slice(2), name: '', code: '' }]);

  const removeRow = (id: string) => {
    if (rows.length <= 1) {
      // Last row — clear data instead of removing
      setRows([{ id: rows[0].id, name: '', code: '' }]);
    } else {
      setRows(prev => prev.filter(r => r.id !== id));
    }
  };

  // Editing a resolved row's name un-resolves it — the badge must not claim the
  // row is still the register entry that was picked.
  const update = (id: string, field: keyof SubRow, value: string) =>
    setRows(prev => prev.map(r => r.id === id
      ? { ...r, [field]: value, ...(field === 'name' ? { origin: undefined } : {}) }
      : r));

  const searchableSubsidiaries = React.useMemo(
    () => [...SUBSIDIARY_REGISTRY, ...customSubsidiaries],
    [customSubsidiaries],
  );

  const norm = (v: string) => v.trim().toLowerCase();

  const suggestionsFor = (query: string): SubsidiaryOption[] => {
    const q = norm(query);
    if (!q) return [];
    return searchableSubsidiaries
      .filter((s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q)
      )
      .slice(0, 6);
  };

  const pickSuggestion = (rowId: string, picked: SubsidiaryOption) => {
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? { ...r, name: picked.name, code: picked.code, origin: picked.isCustom ? 'new' : 'existing' }
          : r
      )
    );
    setActiveSearchRowId(null);
  };

  const createSubsidiaryFromRow = (row: SubRow) => {
    const name = row.name.trim();
    if (!name) return;
    const code = row.code.trim() || `SUB-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const created: SubsidiaryOption = {
      id: `custom-${Math.random().toString(36).slice(2, 9)}`,
      name,
      code,
      isCustom: true,
    };
    setCustomSubsidiaries((prev) => [created, ...prev]);
    pickSuggestion(row.id, created);
  };

  const cellInput = (value: string, onChange: (v: string) => void, props?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      className="w-full h-8 rounded-md border border-input bg-transparent px-2 text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow] placeholder:text-muted-foreground/40"
      {...props}
    />
  );

  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-3">
      {/* Card header — always visible */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">Subsidiaries</h3>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground bg-muted px-2 py-0.5 rounded-full">Optional</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {enabled
              ? 'Search and select an existing subsidiary in real time, or create a new one if it does not exist.'
              : 'Enable to add subsidiaries to this quote.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => setEnabled(v => !v)}
          className={`shrink-0 mt-0.5 relative inline-flex h-5 w-9 items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${enabled ? 'bg-primary' : 'bg-input'}`}
        >
          <span className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform ${enabled ? 'translate-x-4' : 'translate-x-0'}`} />
        </button>
      </div>

      {enabled && (<>
      {/* Column header row */}
      <div className="grid gap-2 px-1" style={{ gridTemplateColumns: '2fr 1fr 5.5rem auto' }}>
        <span className="text-[11px] font-semibold text-foreground uppercase tracking-wide">Name <span className="text-destructive">*</span></span>
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">Code <span className="font-normal normal-case text-muted-foreground/70">(optional)</span></span>
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">Status</span>
        <span className="w-7" />
      </div>

      {/* Data rows */}
      <div className="flex flex-col gap-1.5">
        {rows.map(row => {
          const suggestions = suggestionsFor(row.name);
          const hasExactMatch = suggestions.some((s) => norm(s.name) === norm(row.name));
          const showSearchPanel = activeSearchRowId === row.id && row.name.trim().length > 0;

          return (
            <div key={row.id} className="grid gap-2 items-start" style={{ gridTemplateColumns: '2fr 1fr 5.5rem auto' }}>
              <div className="relative">
                {cellInput(row.name, v => {
                  update(row.id, 'name', v);
                  setActiveSearchRowId(row.id);
                }, {
                  placeholder: 'Search subsidiary name',
                  onFocus: () => setActiveSearchRowId(row.id),
                })}

                {showSearchPanel && (
                  <div className="absolute top-[calc(100%+4px)] left-0 right-0 z-20 rounded-md border border-border bg-background shadow-sm max-h-52 overflow-y-auto">
                    {suggestions.length > 0 ? (
                      <div className="flex flex-col py-1">
                        {suggestions.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              pickSuggestion(row.id, s);
                            }}
                            className="px-2.5 py-2 text-left hover:bg-muted/60 transition-colors"
                          >
                            <p className="text-xs font-medium text-foreground leading-tight">{s.name}</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {s.code} · {s.isCustom ? 'newly added' : 'in register'}
                            </p>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="px-2.5 py-2.5 text-[11px] text-muted-foreground">No matching subsidiaries found.</div>
                    )}

                    {row.name.trim() && !hasExactMatch && (
                      <div className="border-t border-border/60 p-1.5">
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            createSubsidiaryFromRow(row);
                          }}
                          className="w-full h-7 rounded-md border border-dashed border-border text-[11px] font-medium text-foreground hover:bg-muted/50"
                        >
                          Create new subsidiary "{row.name.trim()}"
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {cellInput(row.code, v => update(row.id, 'code', v.toUpperCase()), {
                placeholder: '—', className: 'w-full h-8 rounded-md border border-input bg-transparent px-2 text-sm font-mono focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow] placeholder:text-muted-foreground/40',
              })}
              {/* Origin badge — distinguishes a register pick from a newly captured one */}
              <div className="h-8 flex items-center">
                {row.origin === 'existing' ? (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-[10px] font-semibold text-emerald-700">
                    <Link2 className="size-2.5 shrink-0" /> Existing
                  </span>
                ) : row.origin === 'new' ? (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-200 bg-amber-50 text-[10px] font-semibold text-amber-700">
                    <Plus className="size-2.5 shrink-0" /> New
                  </span>
                ) : (
                  <span className="text-[10px] text-muted-foreground/50">—</span>
                )}
              </div>
              <button type="button" onClick={() => removeRow(row.id)}
                className="flex items-center justify-center size-7 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground shrink-0 mt-0.5">
                <XCircle className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <button type="button" onClick={addRow}
        className="flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary transition-colors w-fit">
        <Plus className="size-3.5" /> Add subsidiary
      </button>

      <p className="text-[11px] text-muted-foreground">
        Select an existing subsidiary from search results, or create a new one and continue.
      </p>
      </>)}
    </div>
  );
}

// ─── QuoteSetupLocationsSection ──────────────────────────────────────────────
// Locations are captured independently of subsidiaries — search the city master
// and add as many as the quote covers.

function QuoteSetupLocationsSection() {
  const { bundle, updateBundle } = useRfqBundle();
  const locations = React.useMemo(() => bundle?.locations ?? [], [bundle?.locations]);

  const [query, setQuery] = React.useState('');
  const [open, setOpen] = React.useState(false);

  const matches = React.useMemo(
    () => searchCities(query, locations.map((l) => l.city)),
    [query, locations],
  );

  const addLocation = (city: string, state: string) => {
    if (locations.some((l) => l.city.toLowerCase() === city.toLowerCase())) return;
    const next: QuoteLocation = {
      locationId: `loc-${Math.random().toString(36).slice(2, 9)}`,
      city,
      state,
    };
    updateBundle({ locations: [...locations, next] });
    setQuery('');
    setOpen(false);
  };

  const removeLocation = (locationId: string) =>
    updateBundle({ locations: locations.filter((l) => l.locationId !== locationId) });

  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">Locations</h3>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground bg-muted px-2 py-0.5 rounded-full">Optional</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Search and add every city this quote covers. Drives zone loading and location-wise member grouping.
          </p>
        </div>
        {locations.length > 0 && (
          <span className="shrink-0 mt-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
            {locations.length} added
          </span>
        )}
      </div>

      {/* Search and select */}
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Search city or state — e.g. Mumbai, Karnataka..."
          className="w-full h-9 rounded-md border border-input bg-transparent pl-8 pr-3 py-1 text-sm shadow-xs placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow]"
        />
        {open && query.trim().length > 0 && (
          <div className="absolute top-[calc(100%+4px)] left-0 right-0 z-20 rounded-md border border-border bg-popover shadow-md max-h-56 overflow-y-auto">
            {matches.length > 0 ? (
              <div className="flex flex-col py-1">
                {matches.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); addLocation(c.city, c.state); }}
                    className="px-2.5 py-2 text-left hover:bg-muted/60 transition-colors"
                  >
                    <p className="text-xs font-medium text-foreground leading-tight">{c.city}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{c.state}</p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="px-2.5 py-2.5 text-[11px] text-muted-foreground">
                No matching city found.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Added locations */}
      {locations.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/60 bg-muted/10 px-3 py-2.5 text-[11px] text-muted-foreground">
          No locations added yet. Search above to add the cities this quote covers.
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {locations.map((l) => (
            <span
              key={l.locationId}
              className="inline-flex items-center gap-1.5 h-7 pl-2.5 pr-1.5 rounded-md border border-border bg-background text-[11px]"
            >
              <span className="font-medium text-foreground">{l.city}</span>
              <span className="text-muted-foreground">{l.state}</span>
              <button
                type="button"
                onClick={() => removeLocation(l.locationId)}
                aria-label={`Remove ${l.city}`}
                className="flex items-center justify-center size-4 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              >
                <XCircle className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── KeyDataTab ───────────────────────────────────────────────────────────────

// Statuses at which Key Data is locked (quote has been shared or deal is past negotiation)
const KEY_DATA_LOCKED_STATUSES = new Set([
  RfqStatus.SHARED,
  RfqStatus.NEGOTIATION,
  RfqStatus.FINAL,
  RfqStatus.ISSUED,
  RfqStatus.REJECTED,
]);

function kdDerivedFromScheme(schemeType: SchemeType): {
  participationType: ParticipationType;
  schemeUsage: SchemeUsage;
} {
  switch (schemeType) {
    case SchemeType.EMPLOYER_OBLIGATORY:
      return { participationType: ParticipationType.COMPULSORY, schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE };
    case SchemeType.EMPLOYER_VOLUNTARY:
      return { participationType: ParticipationType.VOLUNTARY, schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE };
    case SchemeType.AFFINITY:
      return { participationType: ParticipationType.VOLUNTARY, schemeUsage: SchemeUsage.NON_EMPLOYER_EMPLOYEE };
    case SchemeType.MICRO:
      return { participationType: ParticipationType.COMPULSORY, schemeUsage: SchemeUsage.NON_EMPLOYER_EMPLOYEE };
    default:
      return { participationType: ParticipationType.COMPULSORY, schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE };
  }
}

const KD_SELECTABLE_SCHEMES = new Set([
  SchemeType.EMPLOYER_OBLIGATORY,
  SchemeType.EMPLOYER_VOLUNTARY,
  SchemeType.AFFINITY,
  SchemeType.MICRO,
]);

function KeyDataTab({ autoEdit, onAutoEditTriggered }: { autoEdit?: boolean; onAutoEditTriggered?: () => void }) {
  const { bundle, updateBundle } = useRfqBundle();
  if (!bundle) return null;

  const isLocked = KEY_DATA_LOCKED_STATUSES.has(bundle.statusStage);

  // ── Form state (seeds from bundle) ────────────────────────────────────────
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createdPriorPolicy, setCreatedPriorPolicy] = useState(false);

  const [empName, setEmpName] = useState(bundle.employerName);
  const [effDate, setEffDate] = useState(bundle.effectiveDate ?? '');
  const [bizType, setBizType] = useState<BusinessType>(bundle.businessType);
  const [schType, setSchType] = useState<SchemeType>(bundle.schemeType);
  const [intType, setIntType] = useState<IntermediaryType | ''>(bundle.intermediaryType ?? '');
  const [brkName, setBrkName] = useState(bundle.brokerName ?? '');
  const [intCode, setIntCode] = useState(bundle.intermediaryCode ?? '');
  const [rtc, setRtc] = useState<RiskTermClassification | ''>(bundle.riskTermClassification ?? '');
  const [sasBasis, setSasBasis] = useState<SumAssuredBasis | ''>(bundle.sumAssuredBasis ?? '');
  const [cvPattern, setCvPattern] = useState<CoverPattern | ''>(bundle.coverPattern ?? '');
  const [trmBasis, setTrmBasis] = useState<TermBasis | ''>(bundle.termBasis ?? '');
  const [livCov, setLivCov] = useState<LivesCovered | ''>(bundle.livesCovered ?? '');
  const [priorInsurer, setPriorInsurer] = useState(bundle.priorPolicy?.insurer ?? '');
  const [priorMPN, setPriorMPN] = useState(bundle.priorPolicy?.masterPolicyNumber ?? '');
  const [priorPremium, setPriorPremium] = useState<number | ''>(bundle.priorPolicy?.premium ?? '');
  const [priorFcl, setPriorFcl] = useState(bundle.priorPolicy?.fclBasis ?? '');
  const [expAvail, setExpAvail] = useState(bundle.priorPolicy?.experienceAvailable ?? false);
  const [expYears, setExpYears] = useState<number | ''>(bundle.priorPolicy?.experienceYears ?? '');

  type KdSnapshot = typeof snapshot;
  const [snapshot, setSnapshot] = useState({
    empName, effDate, bizType, schType, intType, brkName, intCode, rtc,
    sasBasis, cvPattern, trmBasis, livCov,
    priorInsurer, priorMPN, priorPremium, priorFcl, expAvail, expYears,
  });

  const derived = kdDerivedFromScheme(schType);
  const showPriorPolicy = (bizType === BusinessType.RENEWAL || bizType === BusinessType.TAKEOVER) && !!bundle.priorPolicy;
  const isSelectableScheme = KD_SELECTABLE_SCHEMES.has(schType);

  const handleEdit = () => {
    setSnapshot({ empName, effDate, bizType, schType, intType, brkName, intCode, rtc,
      sasBasis, cvPattern, trmBasis, livCov, priorInsurer, priorMPN, priorPremium, priorFcl, expAvail, expYears });
    setCreatedPriorPolicy(false);
    setIsEditing(true);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (autoEdit && !isLocked) { handleEdit(); onAutoEditTriggered?.(); } }, []);

  const handleCancel = () => {
    const s = snapshot;
    setEmpName(s.empName); setEffDate(s.effDate); setBizType(s.bizType); setSchType(s.schType);
    setIntType(s.intType); setBrkName(s.brkName); setIntCode(s.intCode); setRtc(s.rtc);
    setSasBasis(s.sasBasis); setCvPattern(s.cvPattern); setTrmBasis(s.trmBasis); setLivCov(s.livCov);
    setPriorInsurer(s.priorInsurer); setPriorMPN(s.priorMPN); setPriorPremium(s.priorPremium);
    setPriorFcl(s.priorFcl); setExpAvail(s.expAvail); setExpYears(s.expYears);
    setCreatedPriorPolicy(false);
    setIsEditing(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const priorPolicyPatch: PriorPolicy | undefined = showPriorPolicy ? {
        insurer: priorInsurer || undefined,
        masterPolicyNumber: priorMPN || undefined,
        premium: priorPremium !== '' ? Number(priorPremium) : undefined,
        fclBasis: priorFcl || undefined,
        experienceAvailable: expAvail,
        experienceYears: expAvail && expYears !== '' ? Number(expYears) : undefined,
      } : bundle.priorPolicy;

      const patch = {
        employerName: empName,
        effectiveDate: effDate || undefined,
        businessType: bizType,
        schemeType: schType,
        ...kdDerivedFromScheme(schType),
        intermediaryType: intType as IntermediaryType || undefined,
        brokerName: brkName || undefined,
        intermediaryCode: intCode || undefined,
        riskTermClassification: rtc as RiskTermClassification || undefined,
        sumAssuredBasis: sasBasis,
        coverPattern: cvPattern,
        termBasis: trmBasis,
        livesCovered: livCov,
        ...(priorPolicyPatch !== undefined ? { priorPolicy: priorPolicyPatch } : {}),
      };
      const updated = await updateRfq(bundle.rfqId, patch);
      updateBundle(updated);
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  // ── READ-ONLY view ─────────────────────────────────────────────────────
  if (!isEditing) {
    const fmtDate = (iso: string) =>
      new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

    const kdMissing: { label: string; hint: string }[] = [];
    if (!bundle.effectiveDate)    kdMissing.push({ label: 'Effective Date',    hint: 'Policy start date' });
    if (!bundle.intermediaryType) kdMissing.push({ label: 'Intermediary Type', hint: 'Broker / agent / direct' });

    return (
      <div className="flex flex-col gap-4">

        {/* ── Missing data ribbon ── */}
        {kdMissing.length > 0 && !isLocked && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-amber-100/60 hover:border-amber-300 transition-colors" onClick={handleEdit}>
            <AlertTriangle className="size-4 text-amber-500 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-semibold text-amber-800 mb-2 tracking-wide">
                {kdMissing.length} required field{kdMissing.length > 1 ? 's' : ''} missing — quote submission can't proceed
              </p>
              <div className="flex flex-wrap gap-1.5">
                {kdMissing.map(({ label, hint }) => (
                  <span key={label} title={hint}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 cursor-default">
                    <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
                    {label}
                  </span>
                ))}
              </div>
            </div>
            <ChevronRight className="size-4 text-amber-500 shrink-0" />
          </div>
        )}

        {/* ── Title row ── */}
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">Quote Info</h3>
          {isLocked ? (
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" disabled>
              <Lock className="size-3" /> Locked
            </Button>
          ) : (
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={handleEdit}>
              <Pencil className="size-3" /> Edit Quote Info
            </Button>
          )}
        </div>

        {/* ── 3-column grid ── */}
        <div className="grid grid-cols-3 gap-4 items-start">

          {/* ─── COL 1: CLIENT DETAILS ─── */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
            {/* Header band */}
            <div className="px-4 pt-4 pb-3 bg-gradient-to-br from-slate-50 to-card border-b border-border/40">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground mb-2">Client Details</p>
              <p className="text-xl font-bold text-foreground leading-tight tracking-tight">{bundle.employerName || 'New Quote'}</p>
              {bundle.effectiveDate && (
                <div className="flex items-center gap-1.5 mt-1.5">
                  <CalendarDays className="size-3 text-muted-foreground/60 shrink-0" />
                  <span className="text-[11px] font-mono text-muted-foreground">
                    Effective {fmtDate(bundle.effectiveDate)}
                  </span>
                </div>
              )}
            </div>

            {/* Badges row */}
            <div className="px-4 py-3 flex items-center gap-1.5 flex-wrap border-b border-border/40">
              <span className={cn(
                'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold',
                bundle.businessType === 'RENEWAL'  ? 'bg-blue-50 text-blue-700 border-blue-200'
                : bundle.businessType === 'TAKEOVER' ? 'bg-violet-50 text-violet-700 border-violet-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200',
              )}>
                {labelForBusinessType(bundle.businessType)}
              </span>
              <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold bg-muted/40 text-foreground border-border/40">
                {labelForSchemeType(bundle.schemeType)}
              </span>
            </div>

            {/* Derived fields */}
            <div className="px-4 py-3 bg-muted/5 flex flex-col gap-2.5">
              <p className="text-[8px] font-bold uppercase tracking-[0.14em] text-muted-foreground/60">Auto-derived</p>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">Participation</span>
                  <span className="text-[11px] font-semibold text-foreground">{bundle.participationType?.replace(/_/g, ' ') ?? '—'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">Scheme Usage</span>
                  <span className="text-[11px] font-semibold text-foreground">{bundle.schemeUsage?.replace(/_/g, ' ') ?? '—'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ─── COL 2: BROKER DETAILS ─── */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
            {/* Header band */}
            <div className="px-4 pt-4 pb-3 bg-gradient-to-br from-blue-50/40 to-card border-b border-border/40">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground mb-2">Intermediary Details</p>
              <p className="text-xl font-bold text-foreground leading-tight tracking-tight">
                {bundle.brokerName || <span className="text-muted-foreground font-normal italic text-base">Not specified</span>}
              </p>
              {bundle.intermediaryType && (
                <div className="mt-1.5">
                  <span className="inline-flex items-center rounded-full bg-blue-50 border border-blue-200 text-blue-700 px-2.5 py-0.5 text-[10px] font-semibold">
                    {bundle.intermediaryType?.replace(/_/g, ' ') ?? '—'}
                  </span>
                </div>
              )}
            </div>

            {/* Fields */}
            <div className="px-4 py-3 flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground/70">Intermediary Code</p>
                <p className={cn('text-sm font-mono', bundle.intermediaryCode ? 'font-semibold text-foreground' : 'text-muted-foreground italic text-xs')}>
                  {bundle.intermediaryCode || '—'}
                </p>
              </div>

              <div className="h-px bg-border/30" />

              <div className="flex flex-col gap-0.5">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground/70">Risk Classification</p>
                {bundle.riskTermClassification ? (
                  <span className="inline-flex items-center w-fit rounded border bg-muted/30 border-border/40 px-2 py-0.5 text-[11px] font-semibold text-foreground">
                    {bundle.riskTermClassification?.replace(/_/g, ' ') ?? '—'}
                  </span>
                ) : (
                  <p className="text-xs text-muted-foreground italic">—</p>
                )}
              </div>
            </div>
          </div>

          {/* ─── COL 3: POLICY TERMS ─── */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
            {/* Header band */}
            <div className="px-4 pt-4 pb-3 bg-gradient-to-br from-violet-50/30 to-card border-b border-border/40">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground mb-1.5">Policy Terms</p>
              <p className="text-[11px] text-muted-foreground leading-snug">Coverage structure &amp; basis</p>
            </div>

            {/* Coverage fields */}
            <div className="px-4 py-3 flex flex-col gap-2.5">
              {[
                { label: 'Sum Assured Basis', value: bundle.sumAssuredBasis?.replace(/_/g, ' ') ?? '—' },
                { label: 'Cover Pattern',     value: bundle.coverPattern ?? '—' },
                { label: 'Term Basis',        value: bundle.termBasis?.replace(/_/g, ' ') ?? '—' },
                { label: 'Lives Covered',     value: bundle.livesCovered?.replace(/_/g, ' ') ?? '—' },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground shrink-0">{label}</span>
                  <span className="text-[11px] font-semibold text-foreground text-right">{value}</span>
                </div>
              ))}
            </div>

            {/* Prior policy (conditional) */}
            {showPriorPolicy && bundle.priorPolicy && (
              <div className="border-t border-border/40 px-4 py-3 bg-amber-50/30 flex flex-col gap-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-amber-700/70">Prior Policy</p>
                {[
                  { label: 'Insurer',    value: bundle.priorPolicy.insurer ?? '—' },
                  { label: 'Policy No.', value: bundle.priorPolicy.masterPolicyNumber ?? '—' },
                  { label: 'Premium',    value: bundle.priorPolicy.premium ? `₹${bundle.priorPolicy.premium.toLocaleString()}` : '—' },
                  { label: 'FCL Basis',  value: bundle.priorPolicy.fclBasis ?? '—' },
                  { label: 'Experience', value: bundle.priorPolicy.experienceAvailable
                      ? `Yes · ${bundle.priorPolicy.experienceYears ?? '?'} yr${(bundle.priorPolicy.experienceYears ?? 0) !== 1 ? 's' : ''}`
                      : 'Not available' },
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-amber-900/60 shrink-0">{label}</span>
                    <span className="text-[11px] font-semibold text-amber-900 text-right">{value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    );
  }

  // ── EDIT view ────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-4">

      {/* Title row */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Edit Quote Info</h3>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={handleCancel}>Cancel</Button>
          <Button size="sm" className="h-7 text-xs gap-1.5" disabled={saving} onClick={handleSave}>
            {saving && <Loader2 className="size-3 animate-spin" />}
            Save
          </Button>
        </div>
      </div>

      {/* Form card */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
      {/* 2-col body */}
      <div className="grid grid-cols-[1fr_1fr] divide-x divide-border/40 max-h-[70vh] overflow-y-auto">

        {/* ── Left: Inputs ── */}
        <div className="px-5 py-4 flex flex-col gap-4">

          {/* Quote Identity */}
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Quote Identity</p>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Client Name</Label>
            <Input value={empName} onChange={(e) => setEmpName(e.target.value)} className="h-8 text-xs" />
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Effective Date</Label>
            <Input type="date" value={effDate} onChange={(e) => setEffDate(e.target.value)} className="h-8 text-xs" />
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Business Type</Label>
            <Select value={bizType} onValueChange={(v) => {
              const newBt = v as BusinessType;
              const needsPrior = (newBt === BusinessType.RENEWAL || newBt === BusinessType.TAKEOVER) && !bundle.priorPolicy;
              setBizType(newBt);
              if (needsPrior) setCreatedPriorPolicy(true);
              else setCreatedPriorPolicy(false);
            }}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={BusinessType.NEW} className="text-xs">New Business</SelectItem>
                <SelectItem value={BusinessType.RENEWAL} className="text-xs">Renewal</SelectItem>
                <SelectItem value={BusinessType.TAKEOVER} className="text-xs">Takeover</SelectItem>
              </SelectContent>
            </Select>
            {createdPriorPolicy && (
              <p className="text-[10px] text-green-700 flex items-center gap-1">
                <Check className="size-3" /> A prior policy record will be created on Save.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Scheme Type</Label>
            {!isSelectableScheme && (
              <div className="flex items-center gap-1.5 text-amber-700 text-[10px] bg-amber-50 border border-amber-200 rounded px-2 py-1">
                <AlertTriangle className="size-2.5 shrink-0" />
                Stored value &ldquo;{schType}&rdquo; is unrecognised — pick one to canonicalise
              </div>
            )}
            <Select value={isSelectableScheme ? schType : ''} onValueChange={(v) => setSchType(v as SchemeType)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select scheme…" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={SchemeType.EMPLOYER_OBLIGATORY} className="text-xs">Employer Obligatory</SelectItem>
                <SelectItem value={SchemeType.EMPLOYER_VOLUNTARY} className="text-xs">Employer Voluntary</SelectItem>
                <SelectItem value={SchemeType.AFFINITY} className="text-xs">Affinity</SelectItem>
                <SelectItem value={SchemeType.MICRO} className="text-xs">Micro</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Intermediary Type</Label>
            <Select value={intType} onValueChange={(v) => setIntType(v as IntermediaryType)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select…" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={IntermediaryType.BROKER} className="text-xs">Broker</SelectItem>
                <SelectItem value={IntermediaryType.CORPORATE_AGENT} className="text-xs">Corporate Agent</SelectItem>
                <SelectItem value={IntermediaryType.DIRECT} className="text-xs">Direct</SelectItem>
                <SelectItem value={IntermediaryType.BANCASSURANCE} className="text-xs">Bancassurance</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Broker / Agent Name</Label>
            <Input value={brkName} onChange={(e) => setBrkName(e.target.value)} className="h-8 text-xs" />
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Intermediary Code</Label>
            <Input value={intCode} onChange={(e) => setIntCode(e.target.value)} className="h-8 text-xs" />
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Risk Term Classification</Label>
            <Select value={rtc} onValueChange={(v) => setRtc(v as RiskTermClassification)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Optional…" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={RiskTermClassification.LEVEL} className="text-xs">Level</SelectItem>
                <SelectItem value={RiskTermClassification.DECREASING} className="text-xs">Decreasing</SelectItem>
                <SelectItem value={RiskTermClassification.STEP_UP} className="text-xs">Step Up</SelectItem>
                <SelectItem value={RiskTermClassification.MULTI_LAYER} className="text-xs">Multi Layer</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Global Coverage Basis */}
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground pt-3 border-t border-border/40 mt-1">Coverage Basis</p>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Sum Assured Basis</Label>
            <Select value={sasBasis} onValueChange={(v) => setSasBasis(v as SumAssuredBasis)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={SumAssuredBasis.FLAT} className="text-xs">Flat</SelectItem>
                <SelectItem value={SumAssuredBasis.SALARY_MULTIPLE} className="text-xs">Salary Multiple</SelectItem>
                <SelectItem value={SumAssuredBasis.GRADE_SLAB} className="text-xs">Grade Slab</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Cover Pattern</Label>
            <Select value={cvPattern} onValueChange={(v) => setCvPattern(v as CoverPattern)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={CoverPattern.LEVEL} className="text-xs">Level</SelectItem>
                <SelectItem value={CoverPattern.REDUCING} className="text-xs">Reducing</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Term Basis</Label>
            <Select value={trmBasis} onValueChange={(v) => setTrmBasis(v as TermBasis)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TermBasis.POLICY_YEAR} className="text-xs">Policy Year</SelectItem>
                <SelectItem value={TermBasis.MEMBER_SPECIFIC} className="text-xs">Member Specific</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Lives Covered</Label>
            <Select value={livCov} onValueChange={(v) => setLivCov(v as LivesCovered)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={LivesCovered.MEMBER_ONLY} className="text-xs">Member Only</SelectItem>
                <SelectItem value={LivesCovered.MEMBER_SPOUSE} className="text-xs">Member + Spouse</SelectItem>
                <SelectItem value={LivesCovered.FAMILY_VARIANTS} className="text-xs">Family Variants</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Prior Policy */}
          {(showPriorPolicy || createdPriorPolicy) && (
            <>
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground pt-3 border-t border-border/40 mt-1">Prior Policy</p>

              <div className="flex flex-col gap-1">
                <Label className="text-[11px] text-muted-foreground">Prior Insurer</Label>
                <Input value={priorInsurer} onChange={(e) => setPriorInsurer(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-[11px] text-muted-foreground">Master Policy Number</Label>
                <Input value={priorMPN} onChange={(e) => setPriorMPN(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-[11px] text-muted-foreground">Annualised Premium (₹)</Label>
                <Input type="number" value={priorPremium} onChange={(e) => setPriorPremium(e.target.value === '' ? '' : Number(e.target.value))} className="h-8 text-xs tabular-nums" />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-[11px] text-muted-foreground">FCL / UW Basis</Label>
                <Input value={priorFcl} onChange={(e) => setPriorFcl(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="flex items-center justify-between gap-4">
                <Label className="text-[11px] text-muted-foreground">Experience Available</Label>
                <button role="switch" aria-checked={expAvail} onClick={() => setExpAvail(!expAvail)}
                  className={cn('relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors', expAvail ? 'bg-foreground/80' : 'bg-input')}>
                  <span className={cn('block h-4 w-4 rounded-full bg-white shadow-sm transition-transform', expAvail ? 'translate-x-4' : 'translate-x-0.5')} />
                </button>
              </div>
              {expAvail && (
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Experience Years</Label>
                  <Input type="number" min="1" max="5" value={expYears} onChange={(e) => setExpYears(e.target.value === '' ? '' : Number(e.target.value))} className="h-8 text-xs w-24 tabular-nums" />
                </div>
              )}
            </>
          )}
        </div>

        {/* ── Right: Live Summary ── */}
        <div className="px-5 py-4 flex flex-col gap-4 bg-muted/10">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Summary</p>

          {/* Client headline */}
          <div>
            <p className="text-lg font-bold text-foreground leading-none">{empName || '—'}</p>
            {effDate && <p className="text-[11px] font-mono text-muted-foreground mt-0.5">Effective {new Date(effDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>}
          </div>

          {/* Intent badges */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold bg-background text-foreground border-border/40">
              {bizType.replace(/_/g, ' ')}
            </span>
            <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold bg-background text-foreground border-border/40">
              {isSelectableScheme ? schType.replace(/_/g, ' ') : 'Unknown scheme'}
            </span>
          </div>

          {/* Derived fields */}
          <div className="rounded-lg border border-border/40 bg-background px-3 py-3 flex flex-col gap-2">
            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Auto-Derived</p>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Participation</span>
              <span className="text-[11px] font-semibold text-foreground">{derived.participationType}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Scheme Usage</span>
              <span className="text-[11px] font-semibold text-foreground">{derived.schemeUsage}</span>
            </div>
          </div>

          {/* Intermediary */}
          <div className="rounded-lg border border-border/40 bg-background px-3 py-3 flex flex-col gap-2">
            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Intermediary</p>
            {[
              { label: 'Type', value: intType || '—' },
              { label: 'Name', value: brkName || '—' },
              { label: 'Code', value: intCode || '—' },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">{label}</span>
                <span className="text-[11px] font-semibold text-foreground">{value}</span>
              </div>
            ))}
          </div>

          {/* Coverage basis */}
          <div className="rounded-lg border border-border/40 bg-background px-3 py-3 flex flex-col gap-2">
            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Coverage Basis</p>
            {[
              { label: 'Sum Assured', value: sasBasis?.replace(/_/g, ' ') || '—' },
              { label: 'Cover Pattern', value: cvPattern || '—' },
              { label: 'Term Basis', value: trmBasis?.replace(/_/g, ' ') || '—' },
              { label: 'Lives', value: livCov?.replace(/_/g, ' ') || '—' },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">{label}</span>
                <span className="text-[11px] font-semibold text-foreground">{value}</span>
              </div>
            ))}
          </div>

          {/* Prior policy preview */}
          {(showPriorPolicy || createdPriorPolicy) && (
            <div className="rounded-lg border border-border/40 bg-background px-3 py-3 flex flex-col gap-2">
              <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Prior Policy</p>
              {[
                { label: 'Insurer', value: priorInsurer || '—' },
                { label: 'Policy No.', value: priorMPN || '—' },
                { label: 'Premium', value: priorPremium !== '' ? `₹${Number(priorPremium).toLocaleString()}` : '—' },
                { label: 'FCL Basis', value: priorFcl || '—' },
                { label: 'Experience', value: expAvail ? (expYears !== '' ? `${expYears} yr${expYears !== 1 ? 's' : ''}` : 'Yes') : 'No' },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">{label}</span>
                  <span className="text-[11px] font-semibold text-foreground">{value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

// ─── QuoteSetupIndustrySection ─────────────────────────────────────────────────

const INDUSTRY_OPTIONS = [
  'BFSI',
  'IT / ITES',
  'Manufacturing',
  'Pharma & Healthcare',
  'Retail & E-commerce',
  'Telecom',
  'Energy & Utilities',
  'Logistics & Transport',
  'Media & Entertainment',
  'Education',
  'Real Estate & Construction',
  'Hospitality & Travel',
  'Professional Services',
  'Government / PSU',
  'NGO / Non-profit',
  'Manufacturing (Textiles)',
  'Other',
];

const HAZARD_OPTIONS: { value: HazardClass; label: string; hint?: string }[] = [
  { value: 'LOW',     label: 'Low',     hint: 'IT, services, finance' },
  { value: 'MEDIUM',  label: 'Medium',  hint: 'retail, pharma, education' },
  { value: 'HIGH',    label: 'High',    hint: 'manufacturing, logistics, hospitality' },
  { value: 'SPECIAL', label: 'Special', hint: 'mining, oil & gas, aviation, defence' },
];

function QuoteSetupIndustrySection() {
  const { rfqId } = useParams<{ rfqId: string }>();
  const { bundle, updateBundle } = useRfqBundle();
  if (!bundle) return null;

  const seed = bundle.mphProfile;
  const [industry,       setIndustry]       = useState(() => cached<string>(rfqId, 'industry') ?? seed?.industry ?? bundle.industry ?? '');
  // Lives is no longer captured here — it comes from the census / headcount
  // declaration. Kept in state so Simulate Entry can still seed a demo value.
  const [lives,          setLivesRaw]       = useState<string>(() => cached<string>(rfqId, 'indLives') ?? String(seed?.lives ?? bundle.censusSummary?.totalLives ?? bundle.headcountData?.totalLives ?? ''));
  const [whiteCollarPct, setWhiteCollarPct] = useState<number>(() => cached<number>(rfqId, 'whiteCollarPct') ?? seed?.whiteCollarPct ?? 100);
  const [zones,          setZonesRaw]       = useState<string>(() => cached<string>(rfqId, 'zones') ?? String(seed?.zones ?? 1));
  const [hazardClass,    setHazardClass]    = useState<HazardClass>(() => cached<HazardClass>(rfqId, 'hazardClass') ?? seed?.hazardClass ?? 'LOW');
  const [hazardousRoles, setHazardousRoles] = useState<boolean>(() => cached<boolean>(rfqId, 'hazardousRoles') ?? seed?.hazardousRoles ?? false);
  const [saving,         setSaving]         = useState(false);

  // Keep lives in step with the census / headcount declaration — it is no longer
  // editable here, so this section must not hold a stale figure.
  const censusLives = bundle.censusSummary?.totalLives ?? bundle.headcountData?.totalLives;
  React.useEffect(() => {
    if (censusLives == null) return;
    setLivesRaw((prev) => (prev === String(censusLives) ? prev : String(censusLives)));
    cacheField(rfqId, 'indLives', String(censusLives));
  }, [rfqId, censusLives]);

  // Write industry filled status to quote-setup registry. Lives is sourced from
  // census now, so it no longer gates this section's completion.
  React.useEffect(() => {
    setQuoteSetupField(rfqId, 'industryFilled', industry.trim() !== '');
  }, [rfqId, industry]);

  // Simulate entry: fill industry from bundle
  React.useEffect(() => {
    const INDUSTRY_MAP: Record<string, { ind: string; lives: number; wc: number; hz: HazardClass }> = {
      'Atlas Infrastructure Ltd':      { ind: 'Real Estate & Construction', lives: 1240, wc: 35, hz: 'HIGH' },
      'Meridian Pharma India Ltd':     { ind: 'Pharma & Healthcare', lives: 860, wc: 72, hz: 'LOW' },
      'Pinnacle Freight Corp':         { ind: 'Logistics & Transport', lives: 520, wc: 40, hz: 'MEDIUM' },
      'Novus Retail Pvt Ltd':          { ind: 'Retail & E-commerce', lives: 310, wc: 85, hz: 'LOW' },
      'Vertex Steelworks Pvt Ltd':     { ind: 'Manufacturing', lives: 2100, wc: 25, hz: 'HIGH' },
      'TechNova Systems India Ltd':    { ind: 'IT / ITES', lives: 42, wc: 95, hz: 'LOW' },
    };
    const handler = (e: Event) => {
      const { bundle: b } = (e as CustomEvent).detail;
      const mapped = INDUSTRY_MAP[b?.employerName ?? ''];
      if (mapped) {
        setIndustry(mapped.ind);          cacheField(rfqId, 'industry', mapped.ind);
        setLivesRaw(String(mapped.lives)); cacheField(rfqId, 'indLives', String(mapped.lives));
        setWhiteCollarPct(mapped.wc);     cacheField(rfqId, 'whiteCollarPct', mapped.wc);
        setHazardClass(mapped.hz);        cacheField(rfqId, 'hazardClass', mapped.hz);
        setHazardousRoles(mapped.hz === 'HIGH' || mapped.hz === 'SPECIAL'); cacheField(rfqId, 'hazardousRoles', mapped.hz === 'HIGH' || mapped.hz === 'SPECIAL');
        const z = mapped.lives > 1000 ? '3' : mapped.lives > 500 ? '2' : '1';
        setZonesRaw(z); cacheField(rfqId, 'zones', z);
      } else {
        setIndustry('Manufacturing');      cacheField(rfqId, 'industry', 'Manufacturing');
        setLivesRaw('500');                cacheField(rfqId, 'indLives', '500');
        setWhiteCollarPct(60);             cacheField(rfqId, 'whiteCollarPct', 60);
        setHazardClass('MEDIUM');          cacheField(rfqId, 'hazardClass', 'MEDIUM');
        setZonesRaw('2');                  cacheField(rfqId, 'zones', '2');
      }
    };
    window.addEventListener('simulate-quote-setup', handler);
    return () => window.removeEventListener('simulate-quote-setup', handler);
  }, []);

  const livesNum  = parseInt(lives, 10) || 0;
  const zonesNum  = parseInt(zones, 10) || 1;
  const blueCollarPct = Math.max(0, 100 - whiteCollarPct);
  const businessType  = String(bundle.businessType ?? 'NEW');

  const segmentBand: MphSegmentBand = livesNum < 100 ? 'SME' : livesNum <= 500 ? 'MID_CORPORATE' : 'CORPORATE';
  const segmentLabel =
    segmentBand === 'SME'          ? 'SME'
    : segmentBand === 'MID_CORPORATE' ? 'Mid Corporate'
    : 'Large Clients';
  const segmentLivesHint =
    segmentBand === 'SME'          ? '<100 Lives'
    : segmentBand === 'MID_CORPORATE' ? '100–500 Lives'
    : '>500 Lives';
  const segmentColor =
    segmentBand === 'SME'          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : segmentBand === 'MID_CORPORATE' ? 'bg-purple-50 text-purple-700 border-purple-200'
    : 'bg-blue-50 text-blue-700 border-blue-200';

  const highBump = hazardClass === 'HIGH' || hazardClass === 'SPECIAL';

  const handleBlurSave = async () => {
    setSaving(true);
    try {
      const mphProfile: MphProfile = {
        industry,
        lives: livesNum,
        whiteCollarPct,
        blueCollarPct,
        zones: zonesNum,
        hazardClass,
        hazardousRoles,
        businessType,
        segmentBand,
      };
      const updated = await updateRfq(bundle.rfqId, { mphProfile });
      const stamped = (updated as RfqBundle & { mphAppetite?: MphAppetite }).mphAppetite;
      updateBundle({ mphProfile, ...(stamped ? { mphAppetite: stamped } : {}) });
    } finally {
      setSaving(false);
    }
  };

  const labelCls = 'text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1 block';
  const inputCls = 'w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm tabular-nums focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 transition-[color,box-shadow] placeholder:text-muted-foreground/40';

  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3.5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold text-foreground">Industry &amp; Workforce</h3>
        {saving && <Loader2 className="size-3 animate-spin text-muted-foreground" />}
      </div>

      {/* 2-column grid */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">

        {/* Industry — full width; the option labels are long */}
        <div className="col-span-2">
          <label className={labelCls}>Industry</label>
          <Select value={industry} onValueChange={(v) => { setIndustry(v); }}>
            <SelectTrigger className="h-9 text-sm">
              <SelectValue placeholder="— select —" />
            </SelectTrigger>
            <SelectContent>
              {INDUSTRY_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={opt}>{opt}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* White Collar % */}
        <div>
          <label className={labelCls}>White collar %</label>
          <input
            inputMode="numeric"
            className={inputCls}
            value={whiteCollarPct}
            onChange={(e) => {
              const v = Math.min(100, Math.max(0, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0));
              setWhiteCollarPct(v);
            }}
            onBlur={handleBlurSave}
          />
          <p className="text-[11px] text-muted-foreground mt-1">Blue collar {blueCollarPct}% (derived)</p>
        </div>

        {/* Locations / Zones */}
        <div>
          <label className={labelCls}>Locations / Zones</label>
          <input
            inputMode="numeric"
            className={inputCls}
            placeholder="1"
            value={zones}
            onChange={(e) => setZonesRaw(e.target.value.replace(/\D/g, ''))}
            onBlur={handleBlurSave}
          />
        </div>

        {/* Enterprise Classification + Hazard Class — side by side */}
        <div>
          <label className={labelCls}>Enterprise classification</label>
          <Select value={segmentBand} onValueChange={() => {}}>
            <SelectTrigger className="h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="SME">SME</SelectItem>
              <SelectItem value="MID_CORPORATE">Mid Corporate</SelectItem>
              <SelectItem value="CORPORATE">Large Clients</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-[10px] text-muted-foreground mt-1">
            {livesNum > 0 ? `Auto-derived from ${livesNum.toLocaleString('en-IN')} census lives` : 'Auto-derived once census lives are captured'}
          </p>
        </div>

        <div>
          <label className={labelCls}>Sector hazard class</label>
          <Select value={hazardClass} onValueChange={(v) => { setHazardClass(v as HazardClass); handleBlurSave(); }}>
            <SelectTrigger className="h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {HAZARD_OPTIONS.map(({ value, label, hint }) => (
                <SelectItem key={value} value={value}>
                  {label}{hint ? ` — ${hint}` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {highBump && (
            <p className="text-[10px] font-semibold text-amber-700 uppercase tracking-wide mt-1">
              HIGH / SPECIAL → senior referral band
            </p>
          )}
        </div>
      </div>

      {/* Hazardous roles */}
      <label className="flex items-center gap-3 rounded-md border border-border px-3 py-2.5 cursor-pointer hover:bg-muted/30 transition-colors">
        <input
          type="checkbox"
          className="h-4 w-4 accent-primary"
          checked={hazardousRoles}
          onChange={(e) => { setHazardousRoles(e.target.checked); handleBlurSave(); }}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Hazardous roles present</p>
          <p className="text-[11.5px] text-muted-foreground">
            e.g. field staff at heights, with machinery, or driving duties — forces an actuary referral.
          </p>
        </div>
      </label>

      {/* Client segmentation summary */}
      <div className="rounded-md border border-border bg-muted/30 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-foreground">Client segmentation</p>
          <span className={`text-[11px] font-semibold px-2 py-1 rounded border whitespace-nowrap ${segmentColor}`}>
            {segmentLabel} · {segmentLivesHint}
          </span>
        </div>
        <div className="mt-3">
          <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wide text-muted-foreground font-semibold">
            <span>White collar {whiteCollarPct}%</span>
            <span>Blue collar {blueCollarPct}%</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-muted overflow-hidden flex">
            <div className="h-full bg-sky-500 transition-all" style={{ width: `${whiteCollarPct}%` }} />
            <div className="h-full bg-indigo-500 transition-all" style={{ width: `${blueCollarPct}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── MphCategorizationTab ──────────────────────────────────────────────────────────────────────────────

function MphCategorizationTab({ autoEdit, onAutoEditTriggered }: { autoEdit?: boolean; onAutoEditTriggered?: () => void }) {
  const { bundle, updateBundle } = useRfqBundle();
  if (!bundle) return null;

  const seed = bundle.mphProfile;
  const [industry, setIndustry] = useState(seed?.industry ?? bundle.industry ?? '');
  const [lives, setLives] = useState<number>(seed?.lives ?? bundle.censusSummary?.totalLives ?? 0);
  const [whiteCollarPct, setWhiteCollarPct] = useState<number>(seed?.whiteCollarPct ?? 80);
  const [zones, setZones] = useState<number>(seed?.zones ?? 1);
  const [hazardClass, setHazardClass] = useState<HazardClass>(seed?.hazardClass ?? 'LOW');
  const [hazardousRoles, setHazardousRoles] = useState<boolean>(seed?.hazardousRoles ?? false);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [governingAppetite, setGoverningAppetite] = useState<MphAppetite | undefined>(bundle.mphAppetite);
  const [isAssessing,       setIsAssessing]        = useState(false);
  const [assessStep,        setAssessStep]          = useState(0);

  const businessType = bundle.businessType ?? '';
  const blueCollarPct = 100 - whiteCollarPct;
  const dirty = () => setIsDirty(true);

  const preview = evaluateMphAppetite({ lives, whiteCollarPct, zones, hazardClass, hazardousRoles, businessType: String(businessType) });

  const segmentBand: MphSegmentBand = lives < 100 ? 'SME' : lives <= 500 ? 'MID_CORPORATE' : 'CORPORATE';
  const segmentLabel = segmentBand === 'SME' ? 'SME' : segmentBand === 'MID_CORPORATE' ? 'Mid-corporate' : 'Corporate';
  const segmentColor =
    segmentBand === 'SME' ? 'bg-blue-50 text-blue-700 border-blue-200'
    : segmentBand === 'MID_CORPORATE' ? 'bg-purple-50 text-purple-700 border-purple-200'
    : 'bg-[#1B2B5E]/10 text-[#1B2B5E] border-[#1B2B5E]/20';

  const [isEditing, setIsEditing] = useState(false);

  // snapshot before edit so Cancel can revert
  const [snapshot, setSnapshot] = useState({ industry, lives, whiteCollarPct, zones, hazardClass, hazardousRoles });

  const handleEdit = () => {
    setSnapshot({ industry, lives, whiteCollarPct, zones, hazardClass, hazardousRoles });
    setIsEditing(true);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (autoEdit) { handleEdit(); onAutoEditTriggered?.(); } }, []);

  const handleCancel = () => {
    setIndustry(snapshot.industry);
    setLives(snapshot.lives);
    setWhiteCollarPct(snapshot.whiteCollarPct);
    setZones(snapshot.zones);
    setHazardClass(snapshot.hazardClass);
    setHazardousRoles(snapshot.hazardousRoles);
    setIsDirty(false);
    setIsEditing(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const mphProfile: MphProfile = {
        industry, lives, whiteCollarPct, blueCollarPct, zones,
        hazardClass, hazardousRoles, businessType: String(businessType), segmentBand,
      };
      const updated = await updateRfq(bundle.rfqId, { mphProfile });
      const stamped = (updated as RfqBundle & { mphAppetite?: MphAppetite }).mphAppetite;
      updateBundle({ mphProfile, ...(stamped ? { mphAppetite: stamped } : {}) });
      if (stamped) setGoverningAppetite(stamped);
      setIsDirty(false);
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const ASSESS_STEPS = [
    'Connecting to underwriting engine',
    'Validating workforce classification',
    'Computing hazard exposure bands',
    'Resolving authority matrix',
    'Generating appetite envelope',
  ];

  const handleRunAssessment = async () => {
    if (!bundle.mphProfile) return;
    setIsAssessing(true);
    setAssessStep(0);
    const apiPromise = updateRfq(bundle.rfqId, { mphProfile: bundle.mphProfile }).catch(() => null);
    for (let i = 0; i < ASSESS_STEPS.length; i++) {
      await new Promise<void>((r) => setTimeout(r, 2000));
      setAssessStep(i + 1);
    }
    const updated = await apiPromise;
    if (updated) {
      const stamped = (updated as RfqBundle & { mphAppetite?: MphAppetite }).mphAppetite;
      if (stamped) {
        setGoverningAppetite(stamped);
        updateBundle({ mphAppetite: stamped });
      }
    }
    setIsAssessing(false);
  };

  // Hoisted so both read-only and editing paths can reference them
  const pricingBasis    = bundle.defaultPlanStructure?.pricingBasis;
  const isAutoPricing   = pricingBasis !== PricingBasis.MANUAL;
  const pricingLabel    = isAutoPricing ? 'Engine Auto-Rated' : 'Actuary Required';
  const pricingSubLabel = isAutoPricing ? null : pricingBasis ? String(pricingBasis).replace(/_/g, ' ') : null;

  // ── READ-ONLY view ─────────────────────────────────────────────────────────────────────────────
  if (!isEditing) {
    const hasAppetite = !!governingAppetite;
    const displayCategory = hasAppetite ? governingAppetite!.category : preview.category;
    const displayCardRef   = hasAppetite ? (governingAppetite!.preapprovedCardRef ?? '—') : preview.preapprovedCardRef;
    const displayDiscount  = hasAppetite ? governingAppetite!.maxDiscountPct : preview.maxDiscountPct;
    const displayAuthority = hasAppetite ? governingAppetite!.uwAuthorityBand : preview.uwAuthorityBand;
    const isStp = hasAppetite
      ? (governingAppetite!.uwAuthorityBand.toUpperCase().includes('SALES') ||
         governingAppetite!.uwAuthorityBand.toLowerCase().includes('straight'))
      : preview.routing === 'STP';

    const mphMissing: { label: string; hint: string }[] = [];
    if (!bundle.mphProfile)                       mphMissing.push({ label: 'MPH Profile',    hint: 'Workforce mix, hazard class & zones' });
    if (bundle.mphProfile && !governingAppetite)  mphMissing.push({ label: 'Appetite Stamp', hint: 'Save profile to auto-stamp appetite' });

    return (
      <div className="flex flex-col gap-4">

        {/* ── No profile yet ── */}
        {!bundle.mphProfile && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-amber-100/60 hover:border-amber-300 transition-colors" onClick={handleEdit}>
            <AlertTriangle className="size-4 text-amber-500 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-semibold text-amber-800 mb-2 tracking-wide">
                1 required field missing — appetite assessment can't run
              </p>
              <div className="flex flex-wrap gap-1.5">
                <span title="Workforce mix, hazard class &amp; zones"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 cursor-default">
                  <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
                  MPH Profile
                </span>
              </div>
            </div>
            <ChevronRight className="size-4 text-amber-500 shrink-0" />
          </div>
        )}

        {/* ── Profile saved but no appetite stamped ── */}
        {bundle.mphProfile && !governingAppetite && (
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 px-5 py-4 flex items-center gap-4">
            <span className="size-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
              <Cpu className="size-5 text-amber-600" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">Appetite not yet assessed</p>
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                Profile is saved. Run the engine assessment to stamp the UW authority path and pricing envelope.
              </p>
            </div>
            <Button size="sm" variant="outline"
              className="shrink-0 h-7 text-xs gap-1.5 border-amber-300 text-amber-700 hover:bg-amber-100 hover:border-amber-400"
              onClick={handleRunAssessment} disabled={isAssessing}>
              {isAssessing ? <Loader2 className="size-3 animate-spin" /> : <Cpu className="size-3" />}
              {isAssessing ? 'Assessing…' : 'Run Assessment'}
            </Button>
          </div>
        )}

        {/* ── Title row ── */}
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-foreground">MPH Appetite</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={handleEdit} disabled={isAssessing}>
              <Pencil className="size-3" /> Edit MPH Profile
            </Button>
            <Button size="sm" variant="outline"
              className={cn('h-7 text-xs gap-1.5', isAssessing && 'border-amber-300 text-amber-700 bg-amber-50/50')}
              onClick={handleRunAssessment} disabled={isAssessing}>
              {isAssessing
                ? <Loader2 className="size-3 animate-spin" />
                : <Cpu className="size-3" />}
              {isAssessing ? 'Assessing…' : 'Run Assessment'}
            </Button>
          </div>
        </div>

        {/* ── 2-column layout ── */}
        <div className="grid grid-cols-2 gap-4 items-stretch">

          {/* LEFT — MPH Profile Card */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
            {/* Header block — always shown (wizard data) */}
            <div className="px-5 pt-5 pb-4 bg-gradient-to-br from-slate-50 to-card border-b border-border/40">
              <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">MPH Profile</p>
              <p className="text-base font-bold text-foreground leading-tight truncate">{bundle.employerName || 'New Quote'}</p>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <span className="text-xs text-muted-foreground truncate">{industry || '—'}</span>
                <span className="w-1 h-1 rounded-full bg-border shrink-0" />
                <span className={cn(
                  'inline-flex items-center text-[10px] font-semibold rounded-full px-2 py-0.5 border',
                  String(businessType) === 'RENEWAL'  ? 'bg-blue-50 text-blue-700 border-blue-200' :
                  String(businessType) === 'TAKEOVER' ? 'bg-violet-50 text-violet-700 border-violet-200' :
                  'bg-emerald-50 text-emerald-700 border-emerald-200'
                )}>
                  {String(businessType).replace(/_/g, ' ')}
                </span>
              </div>
            </div>

            {/* Workforce mix + metrics — only shown after MPH profile is filled */}
            {bundle.mphProfile && (<>
              <div className="px-5 py-4 border-b border-border/40">
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-2.5">Workforce Mix</p>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-blue-600">{blueCollarPct}% Blue Collar</span>
                  <span className="text-muted-foreground">{whiteCollarPct}% White Collar</span>
                </div>
                <div className="h-2 rounded-full bg-muted/40 overflow-hidden flex">
                  <div className="bg-blue-500 rounded-l-full transition-all" style={{ width: `${blueCollarPct}%` }} />
                  <div className="bg-slate-200 flex-1 rounded-r-full" />
                </div>
              </div>
              <div className="grid grid-cols-2 divide-x divide-y divide-border/40">
                <div className="px-4 py-3.5 flex flex-col gap-0.5">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Renewal Type</p>
                  <p className="text-sm font-bold text-foreground mt-1">{String(businessType).replace(/_/g, ' ')}</p>
                </div>
                <div className={cn('px-4 py-3.5 flex flex-col gap-0.5',
                  hazardClass === 'HIGH' ? 'bg-rose-50/60' : hazardClass === 'MEDIUM' ? 'bg-amber-50/60' : '')}>
                  <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Sector Hazard</p>
                  <p className={cn('text-sm font-bold mt-1',
                    hazardClass === 'HIGH' ? 'text-rose-700' : hazardClass === 'MEDIUM' ? 'text-amber-700' : 'text-foreground')}>{hazardClass}</p>
                  {hazardousRoles && (
                    <p className="text-[10px] text-amber-600 flex items-center gap-1 mt-0.5">
                      <AlertTriangle className="size-2.5 shrink-0" /> Hazardous roles
                    </p>
                  )}
                </div>
                <div className="px-4 py-3.5 flex flex-col gap-0.5">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Covered Lives</p>
                  <p className="text-2xl font-bold tabular-nums text-foreground leading-none mt-1">{lives.toLocaleString()}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{segmentLabel}</p>
                </div>
                <div className="px-4 py-3.5 flex flex-col gap-0.5">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Geographic Zones</p>
                  <p className="text-2xl font-bold tabular-nums text-foreground leading-none mt-1">{zones}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{zones === 1 ? 'Single zone' : `${zones} zones covered`}</p>
                </div>
              </div>
            </>)}

            {/* Placeholder when profile not yet filled */}
            {!bundle.mphProfile && (<>
              <div className="px-5 py-4 border-b border-border/40 flex-1">
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-2.5">Workforce Mix</p>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-muted-foreground/30">—% White Collar</span>
                  <span className="text-muted-foreground/30">—% Blue Collar</span>
                </div>
                <div className="h-2 rounded-full bg-muted/20" />
              </div>
              <div className="grid grid-cols-2 divide-x divide-y divide-border/40">
                {(['Renewal Type', 'Sector Hazard', 'Covered Lives', 'Geographic Zones'] as const).map((label) => (
                  <div key={label} className="px-4 py-3.5 flex flex-col gap-0.5">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
                    <p className="text-sm font-bold text-muted-foreground/30 mt-1">—</p>
                  </div>
                ))}
              </div>
            </>)}
          </div>

          {/* RIGHT — Verdict Card */}
          {!bundle.mphProfile ? (
            <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
              {/* Header — placeholder */}
              <div className="px-5 pt-5 pb-4 bg-gradient-to-br from-slate-50 to-card border-b border-border/40">
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">MPH Appetite</p>
                <p className="text-base font-bold text-muted-foreground/30 leading-tight">—</p>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="inline-flex items-center text-[10px] font-semibold rounded-full px-2 py-0.5 border border-border/40 text-muted-foreground/30 bg-muted/10">—</span>
                  <span className="w-1 h-1 rounded-full bg-border/40 shrink-0" />
                  <span className="inline-flex items-center text-[10px] font-semibold rounded-full px-2 py-0.5 border border-border/40 text-muted-foreground/30 bg-muted/10">—</span>
                </div>
              </div>
              {/* Paths — placeholder */}
              <div className="px-5 py-4 border-b border-border/40 flex flex-col gap-3">
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Paths</p>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="size-5 rounded shrink-0 flex items-center justify-center bg-secondary">
                      <AlertTriangle className="size-3 text-muted-foreground/40" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[9px] text-muted-foreground">UW Path</p>
                      <p className="text-xs font-semibold leading-tight text-muted-foreground/30">—</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[9px] text-muted-foreground">Authority</p>
                    <p className="text-xs font-semibold text-muted-foreground/30 leading-tight">—</p>
                  </div>
                </div>
                <div className="border-t border-border/40" />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="size-5 rounded shrink-0 flex items-center justify-center bg-secondary">
                      <AlertTriangle className="size-3 text-muted-foreground/40" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[9px] text-muted-foreground">Pricing Path</p>
                      <p className="text-xs font-semibold leading-tight text-muted-foreground/30">—</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[9px] text-muted-foreground">Authority</p>
                    <p className="text-xs font-semibold text-muted-foreground/30 leading-tight">—</p>
                  </div>
                </div>
              </div>
              {/* Metrics grid */}
              <div className="grid grid-cols-2 divide-x divide-y divide-border/40">
                <div className="px-4 py-3.5 flex flex-col gap-0.5">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Discount Buffer</p>
                  <p className="text-2xl font-bold tabular-nums text-muted-foreground/30 leading-none mt-1">—<span className="text-sm font-semibold ml-0.5">%</span></p>
                  <p className="text-[10px] text-muted-foreground/40 mt-0.5">max off technical rate</p>
                </div>
                <div className="px-4 py-3.5 flex flex-col gap-0.5">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Governing Package</p>
                  <p className="text-sm font-bold text-muted-foreground/30 mt-1 leading-snug">—</p>
                </div>
              </div>
              {/* Stamp placeholder */}
              <div className="px-5 py-2 border-t border-border/30 flex items-center gap-1.5">
                <Lock className="size-2.5 shrink-0 text-muted-foreground/30" />
                <p className="text-[10px] text-muted-foreground/40 leading-none">Not yet stamped — fill MPH profile and run assessment to lock</p>
              </div>
            </div>
          ) : isAssessing ? (
            <div className="rounded-2xl border border-amber-200/60 bg-card overflow-hidden flex flex-col">
              {/* Loading header */}
              <div className="px-5 pt-5 pb-4 bg-gradient-to-br from-amber-50/70 to-card border-b border-amber-200/40">
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">MPH Appetite</p>
                <div className="flex items-center gap-2">
                  <p className="text-base font-bold text-foreground leading-tight">Resolving envelope…</p>
                  <span className="size-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
                </div>
                <p className="text-[11px] text-amber-700/80 mt-1">Appetite assessment in progress — engine server resolving</p>
              </div>
              {/* Steps */}
              <div className="px-5 py-4 flex flex-col gap-3 flex-1">
                {ASSESS_STEPS.map((step, i) => {
                  const done    = i < assessStep;
                  const current = i === assessStep;
                  return (
                    <div key={i} className="flex items-center gap-2.5">
                      {done ? (
                        <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                      ) : current ? (
                        <Loader2 className="size-3.5 text-amber-500 animate-spin shrink-0" />
                      ) : (
                        <span className="size-3.5 rounded-full border border-border/40 shrink-0" />
                      )}
                      <p className={cn(
                        'text-xs leading-none flex-1',
                        done    ? 'text-muted-foreground/50' :
                        current ? 'text-foreground font-medium' :
                        'text-muted-foreground/30'
                      )}>{step}</p>
                      {done && <span className="text-[10px] text-emerald-500 font-medium shrink-0">done</span>}
                    </div>
                  );
                })}
              </div>
              {/* Progress footer */}
              <div className="px-5 pb-4 pt-3 border-t border-border/30 flex flex-col gap-2">
                <div className="h-1 rounded-full bg-muted/40 overflow-hidden">
                  <div className="h-full bg-amber-400 rounded-full transition-all duration-500"
                    style={{ width: `${Math.round((assessStep / ASSESS_STEPS.length) * 100)}%` }} />
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-mono text-muted-foreground/60">engine-server · resolving</p>
                  <p className="text-[10px] text-muted-foreground/60 tabular-nums">{Math.round((assessStep / ASSESS_STEPS.length) * 100)}%</p>
                </div>
              </div>
            </div>
          ) : (
          <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">

            {/* Header — matches MPH Profile header style */}
            <div className="px-5 pt-5 pb-4 bg-gradient-to-br from-slate-50 to-card border-b border-border/40">
              <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">MPH Appetite</p>
              <p className="text-base font-bold text-foreground leading-tight">{displayCategory}</p>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <span className={cn(
                  'inline-flex items-center gap-1 text-[10px] font-semibold rounded-full px-2 py-0.5 border',
                  isStp ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                )}>
                  {isStp ? <Check className="size-2.5" /> : <AlertTriangle className="size-2.5" />}
                  {isStp ? 'STP' : 'Non-STP'}
                </span>
                <span className="w-1 h-1 rounded-full bg-border shrink-0" />
                <span className={cn(
                  'inline-flex items-center gap-1 text-[10px] font-semibold rounded-full px-2 py-0.5 border',
                  isAutoPricing ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                )}>
                  {isAutoPricing ? <Cpu className="size-2.5" /> : <Users className="size-2.5" />}
                  {pricingLabel}
                </span>
              </div>
            </div>

            {/* Paths — clean rows like Workforce Mix section */}
            <div className="px-5 py-4 border-b border-border/40 flex flex-col gap-3">
              <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Paths</p>
              {/* UW row */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={cn('size-5 rounded shrink-0 flex items-center justify-center',
                    isStp ? 'bg-emerald-100' : 'bg-amber-100')}>
                    {isStp ? <Check className="size-3 text-emerald-700" /> : <AlertTriangle className="size-3 text-amber-700" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[9px] text-muted-foreground">UW Path</p>
                    <p className={cn('text-xs font-semibold leading-tight',
                      isStp ? 'text-emerald-700' : 'text-amber-700')}>
                      {isStp ? 'Straight-Through' : 'Referral Required'}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[9px] text-muted-foreground">Authority</p>
                  <p className="text-xs font-semibold text-foreground leading-tight">{displayAuthority}</p>
                </div>
              </div>
              {!isStp && preview.referralReasons.length > 0 && (
                <p className="text-[10px] text-amber-600 -mt-1 leading-snug pl-7">
                  {preview.referralReasons.join(' \u00b7 ')}
                </p>
              )}
              <div className="border-t border-border/40" />
              {/* Pricing row */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={cn('size-5 rounded shrink-0 flex items-center justify-center',
                    isAutoPricing ? 'bg-emerald-100' : 'bg-amber-100')}>
                    {isAutoPricing ? <Cpu className="size-3 text-emerald-700" /> : <Users className="size-3 text-amber-700" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[9px] text-muted-foreground">Pricing Path</p>
                    <p className={cn('text-xs font-semibold leading-tight',
                      isAutoPricing ? 'text-emerald-700' : 'text-amber-700')}>
                      {pricingLabel}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[9px] text-muted-foreground">Authority</p>
                  <p className="text-xs font-semibold text-foreground leading-tight">
                    {isAutoPricing ? 'Engine Auto' : 'Actuary Desk'}
                  </p>
                </div>
              </div>
            </div>

            {/* Metrics grid — mirrors 2×2 on left card */}
            <div className="grid grid-cols-2 divide-x divide-y divide-border/40">
              <div className="px-4 py-3.5 flex flex-col gap-0.5">
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Discount Buffer</p>
                <p className="text-2xl font-bold tabular-nums text-foreground leading-none mt-1">
                  {displayDiscount}<span className="text-sm font-semibold text-muted-foreground ml-0.5">%</span>
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">max off technical rate</p>
              </div>
              <div className="px-4 py-3.5 flex flex-col gap-0.5">
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
                  {hasAppetite ? 'Governing Package' : 'Indicative Package'}
                </p>
                <p className="text-sm font-bold text-foreground mt-1 leading-snug">{displayCategory}</p>
                {displayCardRef && displayCardRef !== '—' && (
                  <p className="text-[10px] font-mono text-muted-foreground mt-0.5">{displayCardRef}</p>
                )}
              </div>
            </div>

            {/* Stamp — receipt-level, de-emphasised */}
            <div className="px-5 py-2 border-t border-border/30 flex items-center gap-1.5">
              <Lock className={cn('size-2.5 shrink-0', hasAppetite ? 'text-muted-foreground/60' : 'text-muted-foreground/30')} />
              {hasAppetite ? (
                <p className="text-[10px] text-muted-foreground/60 leading-none">
                  Governing envelope stamped by {governingAppetite!.source} &middot; {new Date(governingAppetite!.evaluatedAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </p>
              ) : (
                <p className="text-[10px] text-muted-foreground/40 leading-none">No stamp — edit and save to lock the envelope</p>
              )}
            </div>
          </div>
          )}

        </div>
      </div>
    );
  }

  // ── EDIT view ──────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-4">

      {/* Title row */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-foreground">Edit MPH Profile</p>
          <p className="text-xs text-muted-foreground mt-0.5">Changes update the routing verdict in realtime</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={handleCancel}>Cancel</Button>
          <Button size="sm" className="h-7 text-xs gap-1.5" disabled={saving} onClick={handleSave}>
            {saving && <Loader2 className="size-3 animate-spin" />}
            Save
          </Button>
        </div>
      </div>

      {/* 2-column layout */}
      <div className="grid grid-cols-2 gap-6 items-start">

        {/* LEFT: flat input fields */}
        <div className="flex flex-col gap-4">

          {/* Industry */}
          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Industry</Label>
            <Input value={industry} onChange={(e) => { setIndustry(e.target.value); dirty(); }} className="h-8 text-xs" />
          </div>

          {/* Lives */}
          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Covered Lives</Label>
            <Input type="number" min="1" value={lives}
              onChange={(e) => { setLives(Number(e.target.value) || 0); dirty(); }}
              className="h-8 text-xs tabular-nums" />
            <p className="text-[10px] text-muted-foreground">SME &lt;100 · Mid-corporate 100–500 · Corporate &gt;500</p>
          </div>

          {/* Workforce mix */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-[11px] text-muted-foreground">White-collar %</Label>
            <div className="flex items-center gap-2">
              <Input type="number" min="0" max="100" value={whiteCollarPct}
                onChange={(e) => { setWhiteCollarPct(Math.min(100, Math.max(0, Number(e.target.value)))); dirty(); }}
                className="h-8 text-xs w-24 tabular-nums" />
              <div className="flex-1 h-2 rounded-full overflow-hidden bg-muted/40 flex">
                <div className="bg-foreground/40 transition-all duration-200" style={{ width: `${whiteCollarPct}%` }} />
              </div>
              <span className="text-[11px] text-muted-foreground w-16 text-right">{blueCollarPct}% blue</span>
            </div>
            {whiteCollarPct < 50 && (
              <span className="text-[10px] text-amber-700 flex items-center gap-1">
                <AlertTriangle className="size-2.5" /> Blue-collar majority — referral required
              </span>
            )}
          </div>

          {/* Zones */}
          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Locations / Zones</Label>
            <Input type="number" min="1" value={zones}
              onChange={(e) => { setZones(Math.max(1, Number(e.target.value))); dirty(); }}
              className="h-8 text-xs w-28 tabular-nums" />
            {zones > 5 && (
              <span className="text-[10px] text-amber-700 flex items-center gap-1">
                <AlertTriangle className="size-2.5" /> &gt;5 zones — referral required
              </span>
            )}
          </div>

          {/* Hazard class */}
          <div className="flex flex-col gap-1">
            <Label className="text-[11px] text-muted-foreground">Sector Hazard Class</Label>
            <Select value={hazardClass} onValueChange={(v) => { setHazardClass(v as HazardClass); dirty(); }}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="LOW" className="text-xs">LOW — IT / services / finance</SelectItem>
                <SelectItem value="MEDIUM" className="text-xs">MEDIUM — retail / light manufacturing</SelectItem>
                <SelectItem value="HIGH" className="text-xs">HIGH — heavy manufacturing / logistics</SelectItem>
                <SelectItem value="SPECIAL" className="text-xs">SPECIAL — mining / offshore / aviation</SelectItem>
              </SelectContent>
            </Select>
            {(hazardClass === 'HIGH' || hazardClass === 'SPECIAL') && (
              <span className="text-[10px] text-amber-700 flex items-center gap-1">
                <AlertTriangle className="size-2.5" /> Elevated hazard — referral band applies
              </span>
            )}
          </div>

          {/* Hazardous roles */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <Label className="text-[11px] text-muted-foreground">Hazardous Roles Present</Label>
              <p className="text-[10px] text-muted-foreground/60">Heights, machinery, or driving duties</p>
            </div>
            <button role="switch" aria-checked={hazardousRoles}
              onClick={() => { setHazardousRoles(!hazardousRoles); dirty(); }}
              className={cn('relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors',
                hazardousRoles ? 'bg-foreground/80' : 'bg-input')}
            >
              <span className={cn('block h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
                hazardousRoles ? 'translate-x-4' : 'translate-x-0.5')} />
            </button>
          </div>

          {/* Business type read-only */}
          <div className="flex items-center justify-between gap-4 pt-3 border-t border-border/40">
            <span className="text-[11px] text-muted-foreground">Business Type</span>
            <span className="text-xs font-medium text-foreground bg-muted/40 rounded px-2 py-0.5 border border-border/40">
              {String(businessType).replace(/_/g, ' ')}
            </span>
          </div>

        </div>

        {/* RIGHT: verdict card — live preview */}
        <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">

          {/* Header — matches MPH Profile header style */}
          <div className="px-5 pt-5 pb-4 bg-gradient-to-br from-slate-50 to-card border-b border-border/40">
            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">MPH Appetite</p>
            <p className="text-base font-bold text-foreground leading-tight">{preview.category}</p>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span className={cn(
                'inline-flex items-center gap-1 text-[10px] font-semibold rounded-full px-2 py-0.5 border',
                preview.routing === 'STP' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'
              )}>
                {preview.routing === 'STP' ? <Check className="size-2.5" /> : <AlertTriangle className="size-2.5" />}
                {preview.routing === 'STP' ? 'STP' : 'Non-STP'}
              </span>
              <span className="w-1 h-1 rounded-full bg-border shrink-0" />
              <span className={cn(
                'inline-flex items-center gap-1 text-[10px] font-semibold rounded-full px-2 py-0.5 border',
                isAutoPricing ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'
              )}>
                {isAutoPricing ? <Cpu className="size-2.5" /> : <Users className="size-2.5" />}
                {pricingLabel}
              </span>
            </div>
          </div>

          {/* Paths — clean rows */}
          <div className="px-5 py-4 border-b border-border/40 flex flex-col gap-3">
            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Paths</p>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className={cn('size-5 rounded shrink-0 flex items-center justify-center',
                  preview.routing === 'STP' ? 'bg-emerald-100' : 'bg-amber-100')}>
                  {preview.routing === 'STP' ? <Check className="size-3 text-emerald-700" /> : <AlertTriangle className="size-3 text-amber-700" />}
                </span>
                <div className="min-w-0">
                  <p className="text-[9px] text-muted-foreground">UW Path</p>
                  <p className={cn('text-xs font-semibold leading-tight',
                    preview.routing === 'STP' ? 'text-emerald-700' : 'text-amber-700')}>
                    {preview.routing === 'STP' ? 'Straight-Through' : 'Referral Required'}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[9px] text-muted-foreground">Authority</p>
                <p className="text-xs font-semibold text-foreground leading-tight">{preview.uwAuthorityBand}</p>
              </div>
            </div>
            {preview.routing !== 'STP' && preview.referralReasons.length > 0 && (
              <p className="text-[10px] text-amber-600 -mt-1 leading-snug pl-7">
                {preview.referralReasons.join(' \u00b7 ')}
              </p>
            )}
            <div className="border-t border-border/40" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className={cn('size-5 rounded shrink-0 flex items-center justify-center',
                  isAutoPricing ? 'bg-emerald-100' : 'bg-amber-100')}>
                  {isAutoPricing ? <Cpu className="size-3 text-emerald-700" /> : <Users className="size-3 text-amber-700" />}
                </span>
                <div>
                  <p className="text-[9px] text-muted-foreground">Pricing Path</p>
                  <p className={cn('text-xs font-semibold leading-tight',
                    isAutoPricing ? 'text-emerald-700' : 'text-amber-700')}>
                    {pricingLabel}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[9px] text-muted-foreground">Authority</p>
                <p className="text-xs font-semibold text-foreground leading-tight">
                  {isAutoPricing ? 'Engine Auto' : 'Actuary Desk'}
                </p>
              </div>
            </div>
          </div>

          {/* Metrics grid */}
          <div className="grid grid-cols-2 divide-x divide-y divide-border/40">
            <div className="px-4 py-3.5 flex flex-col gap-0.5">
              <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Discount Buffer</p>
              <p className="text-2xl font-bold tabular-nums text-foreground leading-none mt-1">
                {preview.maxDiscountPct}<span className="text-sm font-semibold text-muted-foreground ml-0.5">%</span>
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">max off technical rate</p>
            </div>
            <div className="px-4 py-3.5 flex flex-col gap-0.5">
              <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Indicative Package</p>
              <p className="text-sm font-bold text-foreground mt-1 leading-snug">{preview.category}</p>
              {preview.preapprovedCardRef && (
                <p className="text-[10px] font-mono text-muted-foreground mt-0.5">{preview.preapprovedCardRef}</p>
              )}
            </div>
          </div>

          {/* Footer note */}
          <div className="px-5 py-3">
            <p className="text-[10px] text-muted-foreground/60 leading-relaxed">
              Indicative — local mirror. Engine stamps the governing package on Save.
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}

function FieldRow({
  label,
  input,
  note,
  noteColor = 'text-muted-foreground',
}: {
  label: string;
  input: React.ReactNode;
  note?: string;
  noteColor?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <span className="text-[11px] text-muted-foreground mt-1.5 shrink-0">{label}</span>
      <div className="flex flex-col items-end gap-0.5">
        {input}
        {note && <span className={cn('text-[10px] font-medium', noteColor)}>{note}</span>}
      </div>
    </div>
  );
}

// ─── Billing Split badge helpers ─────────────────────────────────────────────

const SPLIT_LABELS: Record<string, string> = {
  HEADCOUNT: 'Headcount',
  SI: 'Sum Insured',
  PREMIUM: 'Premium',
};

const SPLIT_COLORS: Record<string, string> = {
  HEADCOUNT: 'bg-blue-50 text-blue-700 border-blue-200',
  SI: 'bg-purple-50 text-purple-700 border-purple-200',
  PREMIUM: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

// ─── ClaimsExperienceTab ──────────────────────────────────────────────────────

interface ClaimsFile {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
}

function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ClaimsExperienceTab() {
  const [files, setFiles] = useState<ClaimsFile[]>([]);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleUploadClick = () => inputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    if (!picked.length) return;
    const newEntries: ClaimsFile[] = picked.map((f) => ({
      id: `cf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: f.name,
      size: f.size,
      type: f.type || 'application/octet-stream',
      uploadedAt: new Date().toISOString(),
    }));
    setFiles((prev) => [...prev, ...newEntries]);
    e.target.value = '';
  };

  const confirmDelete = (id: string) => setDeleteId(id);
  const handleDelete = () => {
    setFiles((prev) => prev.filter((f) => f.id !== deleteId));
    setDeleteId(null);
  };

  const deleteTarget = files.find((f) => f.id === deleteId);

  return (
    <div className="flex flex-col gap-4">

      {/* Title row */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">Claims Experience</h3>
          {files.length > 0 && (
            <span className="text-[11px] text-muted-foreground bg-muted rounded-full px-2 py-0.5 font-medium tabular-nums">
              {files.length}
            </span>
          )}
        </div>
        <Button size="sm" variant="outline" className="h-7 gap-1.5 text-xs" onClick={handleUploadClick}>
          <Upload className="size-3.5" /> Upload
        </Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.xlsx,.xls,.csv,.doc,.docx"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/[0.03] p-4 flex flex-col gap-2.5">
          <p className="text-xs font-semibold text-destructive">
            Remove &ldquo;{deleteTarget.name}&rdquo;?
          </p>
          <p className="text-[11px] text-muted-foreground">
            This will remove the file from the record. This action cannot be undone.
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={handleDelete}>
              Delete
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setDeleteId(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Table — always shown */}
      <div className="rounded-xl border border-border overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="text-left px-3 py-2 text-[11px] font-medium text-muted-foreground">File Name</th>
              <th className="text-left px-3 py-2 text-[11px] font-medium text-muted-foreground">Type</th>
              <th className="text-right px-3 py-2 text-[11px] font-medium text-muted-foreground">Size</th>
              <th className="text-left px-3 py-2 text-[11px] font-medium text-muted-foreground">Uploaded</th>
              <th className="w-10 px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {files.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-xs text-muted-foreground py-12">
                  No claims files uploaded yet
                </td>
              </tr>
            )}
              {files.map((f) => {
                const ext = f.name.split('.').pop()?.toUpperCase() ?? '—';
                return (
                  <tr key={f.id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-3 py-2.5 text-xs font-medium text-foreground max-w-[200px] truncate">
                      {f.name}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold bg-muted/40 text-muted-foreground border-border/40">
                        {ext}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground tabular-nums text-right">
                      {fmtBytes(f.size)}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">
                      {new Date(f.uploadedAt).toLocaleString('en-GB', {
                        day: '2-digit', month: 'short', year: 'numeric',
                        hour: '2-digit', minute: '2-digit',
                      })}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-6 text-muted-foreground hover:text-destructive"
                        onClick={() => confirmDelete(f.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

    </div>
  );
}

// ─── SubsidiariesTab ──────────────────────────────────────────────────────────

function SubsidiariesTab() {
  const { bundle, updateBundle } = useRfqBundle();
  const [formMode, setFormMode] = useState<'none' | 'add' | 'edit'>('none');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Form fields
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formSplit, setFormSplit] = useState<'HEADCOUNT' | 'SI' | 'PREMIUM'>('HEADCOUNT');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formError, setFormError] = useState('');

  if (!bundle) return null;

  const subs = bundle.subsidiaries ?? [];
  const policyConfig = bundle.policyConfig;
  const subsidiariesEnabled = policyConfig?.subsidiariesEnabled ?? false;
  const separateBill = policyConfig?.separateBillPerSubsidiary ?? false;

  // Derived: plan count per subsidiary code
  const planCountByCode = (bundle.plans ?? []).reduce<Record<string, number>>((acc, plan) => {
    if (plan.subsidiaryScope && plan.subsidiaryScope !== 'WHOLE_GROUP') {
      acc[plan.subsidiaryScope] = (acc[plan.subsidiaryScope] ?? 0) + 1;
    }
    return acc;
  }, {});

  const resetForm = () => {
    setFormCode('');
    setFormName('');
    setFormLocation('');
    setFormSplit('HEADCOUNT');
    setFormStartDate('');
    setFormEndDate('');
    setFormError('');
  };

  const startAdd = () => {
    resetForm();
    setFormMode('add');
    setEditingId(null);
    setDeleteId(null);
  };

  const startEdit = (sub: Subsidiary) => {
    setFormCode(sub.code);
    setFormName(sub.name);
    setFormLocation(sub.locationMapping ?? '');
    setFormSplit(sub.billingSplitRule);
    setFormStartDate(sub.startDate);
    setFormEndDate(sub.endDate);
    setFormError('');
    setFormMode('edit');
    setEditingId(sub.subsidiaryId);
    setDeleteId(null);
  };

  const cancelForm = () => {
    setFormMode('none');
    setEditingId(null);
    resetForm();
  };

  const validateForm = () => {
    if (!formCode.trim()) { setFormError('Code is required'); return false; }
    if (!formName.trim()) { setFormError('Name is required'); return false; }
    return true;
  };

  const handleEnable = async () => {
    setSaving(true);
    try {
      await updateRfq(bundle.rfqId, {
        policyConfig: { ...policyConfig, subsidiariesEnabled: true },
      });
      updateBundle({ policyConfig: { ...policyConfig, subsidiariesEnabled: true } });
    } finally {
      setSaving(false);
    }
  };

  const handleSeparateBillToggle = async () => {
    const next = !separateBill;
    setSaving(true);
    try {
      await updateRfq(bundle.rfqId, {
        policyConfig: { ...policyConfig, separateBillPerSubsidiary: next },
      });
      updateBundle({ policyConfig: { ...policyConfig, separateBillPerSubsidiary: next } });
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async () => {
    if (!validateForm()) return;
    setSaving(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const nextYear = new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0];
      const sub = await createSubsidiary(bundle.rfqId, {
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        locationMapping: formLocation.trim() || undefined,
        billingSplitRule: formSplit,
        startDate: formStartDate || today,
        endDate: formEndDate || nextYear,
        status: 'ACTIVE',
      });
      updateBundle({ subsidiaries: [...subs, sub] });
      cancelForm();
    } catch {
      setFormError('Failed to save — please try again');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!editingId || !validateForm()) return;
    setSaving(true);
    try {
      const sub = await updateSubsidiary(bundle.rfqId, editingId, {
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        locationMapping: formLocation.trim() || undefined,
        billingSplitRule: formSplit,
        startDate: formStartDate,
        endDate: formEndDate,
      });
      updateBundle({ subsidiaries: subs.map((s) => s.subsidiaryId === editingId ? sub : s) });
      cancelForm();
    } catch {
      setFormError('Failed to save — please try again');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setSaving(true);
    try {
      await deleteSubsidiary(bundle.rfqId, deleteId);
      updateBundle({ subsidiaries: subs.filter((s) => s.subsidiaryId !== deleteId) });
      setDeleteId(null);
    } finally {
      setSaving(false);
    }
  };

  const handleLifecycle = async (sub: Subsidiary, next: 'LAPSED' | 'TERMINATED') => {
    setSaving(true);
    try {
      const updated = await updateSubsidiary(bundle.rfqId, sub.subsidiaryId, { status: next });
      updateBundle({ subsidiaries: subs.map((s) => s.subsidiaryId === sub.subsidiaryId ? updated : s) });
    } finally {
      setSaving(false);
    }
  };

  // ── State A — subsidiaries disabled ────────────────────────────────────────
  if (!subsidiariesEnabled) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16 rounded-2xl border border-dashed border-border bg-muted/10">
        <div className="flex size-12 items-center justify-center rounded-xl bg-muted">
          <Building2 className="size-5 text-muted-foreground" />
        </div>
        <div className="text-center">
          <p className="text-sm font-semibold text-foreground">Subsidiaries not enabled</p>
          <p className="text-xs text-muted-foreground mt-1 max-w-[22rem]">
            Enable subsidiaries to track separate legal entities under this group policy, with per-entity billing splits and plan scoping.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="h-8 gap-1.5 text-xs"
          onClick={handleEnable}
          disabled={saving}
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <ToggleLeft className="size-3.5" />}
          Enable Subsidiaries
        </Button>
      </div>
    );
  }

  // ── State B — subsidiaries enabled ─────────────────────────────────────────
  const deleteTarget = deleteId ? subs.find((s) => s.subsidiaryId === deleteId) : null;
  const planCountForDelete = deleteTarget ? (planCountByCode[deleteTarget.code] ?? 0) : 0;

  return (
    <div className="flex flex-col gap-4">

      {/* Controls strip */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/10 px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <button
            role="switch"
            aria-checked={separateBill}
            onClick={handleSeparateBillToggle}
            disabled={saving}
            className={cn(
              'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              separateBill ? 'bg-primary' : 'bg-input'
            )}
          >
            <span
              className={cn(
                'pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform',
                separateBill ? 'translate-x-4' : 'translate-x-0.5'
              )}
            />
          </button>
          <span className="text-xs font-medium text-foreground">Separate Bill per Subsidiary</span>
          {!separateBill && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-medium text-amber-700">
              <Info className="size-2.5" /> Consolidated bill
            </span>
          )}
        </div>
        <button className="flex items-center gap-1 text-[11px] text-primary hover:underline">
          <ArrowLeftRight className="size-3" />
          Manage Member Transfers
        </button>
      </div>

      {/* Table header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            {formMode === 'add' ? 'New Subsidiary' : 'Subsidiaries'}
          </h3>
          {formMode !== 'add' && (
            <span className="text-[11px] text-muted-foreground bg-muted rounded-full px-2 py-0.5 font-medium tabular-nums">
              {subs.length}
            </span>
          )}
        </div>
        {formMode === 'none' && !deleteId && (
          <Button size="sm" variant="outline" className="h-7 gap-1.5 text-xs" onClick={startAdd}>
            <Plus className="size-3.5" /> Add Subsidiary
          </Button>
        )}
      </div>

      {/* Inline add/edit form */}
      {(formMode === 'add' || formMode === 'edit') && (
        <div className="rounded-xl border border-border bg-muted/10 p-4 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-[11px] mb-1 block text-muted-foreground">
                Code <span className="text-destructive">*</span>
              </Label>
              <Input
                value={formCode}
                onChange={(e) => { setFormCode(e.target.value.toUpperCase()); setFormError(''); }}
                placeholder="e.g. TCSBPS"
                className="h-7 text-xs font-mono"
                autoFocus={formMode === 'add'}
                maxLength={12}
              />
            </div>
            <div>
              <Label className="text-[11px] mb-1 block text-muted-foreground">
                Name <span className="text-destructive">*</span>
              </Label>
              <Input
                value={formName}
                onChange={(e) => { setFormName(e.target.value); setFormError(''); }}
                placeholder="Legal entity name"
                className="h-7 text-xs"
                autoFocus={formMode === 'edit'}
              />
            </div>
            <div>
              <Label className="text-[11px] mb-1 block text-muted-foreground">Location</Label>
              <Input
                value={formLocation}
                onChange={(e) => setFormLocation(e.target.value)}
                placeholder="e.g. Mumbai"
                className="h-7 text-xs"
              />
            </div>
            <div>
              <Label className="text-[11px] mb-1 block text-muted-foreground">Billing Split Rule</Label>
              <Select value={formSplit} onValueChange={(v) => setFormSplit(v as typeof formSplit)}>
                <SelectTrigger className="h-7 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="HEADCOUNT" className="text-xs">By Headcount</SelectItem>
                  <SelectItem value="SI" className="text-xs">By Sum Insured</SelectItem>
                  <SelectItem value="PREMIUM" className="text-xs">By Premium</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px] mb-1 block text-muted-foreground">Start Date</Label>
              <Input
                type="date"
                value={formStartDate}
                onChange={(e) => setFormStartDate(e.target.value)}
                className="h-7 text-xs"
              />
            </div>
            <div>
              <Label className="text-[11px] mb-1 block text-muted-foreground">End Date</Label>
              <Input
                type="date"
                value={formEndDate}
                onChange={(e) => setFormEndDate(e.target.value)}
                className="h-7 text-xs"
              />
            </div>
          </div>
          {formMode === 'add' && (
            <p className="text-[11px] text-muted-foreground">
              Start/end date will default to the policy year if left blank.
              {!separateBill && (
                <span className="ml-1 text-amber-600">
                  Billing is consolidated — no separate invoice will be generated for this subsidiary.
                </span>
              )}
            </p>
          )}
          {formError && (
            <p className="text-[11px] text-destructive font-medium">{formError}</p>
          )}
          <div className="flex items-center gap-2 pt-1">
            <Button
              size="sm"
              className="h-7 gap-1.5 text-xs"
              onClick={formMode === 'add' ? handleCreate : handleUpdate}
              disabled={saving}
            >
              {saving && <Loader2 className="size-3 animate-spin" />}
              {formMode === 'add' ? 'Add Subsidiary' : 'Save Changes'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={cancelForm}
              disabled={saving}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Delete confirmation panel */}
      {deleteTarget && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/[0.03] p-4 flex flex-col gap-2.5">
          <p className="text-xs font-semibold text-destructive">
            Remove &ldquo;{deleteTarget.name}&rdquo; ({deleteTarget.code})?
          </p>
          <p className="text-[11px] text-muted-foreground">
            This will permanently remove the subsidiary record and unlink it from this policy.
            {planCountForDelete > 0 && (
              <span className="ml-1 font-medium text-amber-600">
                Warning: {planCountForDelete} plan{planCountForDelete > 1 ? 's are' : ' is'} scoped to this subsidiary.
              </span>
            )}
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="destructive"
              className="h-7 gap-1.5 text-xs"
              onClick={handleDelete}
              disabled={saving}
            >
              {saving && <Loader2 className="size-3 animate-spin" />}
              Delete
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setDeleteId(null)}
              disabled={saving}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Table — always shown */}
      {formMode === 'none' && !deleteId && (
        <div className="rounded-xl border border-border overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-left px-3 py-2 text-[11px] font-medium text-muted-foreground">Code</th>
                <th className="text-left px-3 py-2 text-[11px] font-medium text-muted-foreground">Name</th>
                <th className="text-left px-3 py-2 text-[11px] font-medium text-muted-foreground">Location</th>
                <th className="text-left px-3 py-2 text-[11px] font-medium text-muted-foreground">Start</th>
                <th className="text-left px-3 py-2 text-[11px] font-medium text-muted-foreground">End</th>
                <th className="text-left px-3 py-2 text-[11px] font-medium text-muted-foreground">Billing Split</th>
                <th className="text-right px-3 py-2 text-[11px] font-medium text-muted-foreground">Plans</th>
                <th className="w-10 px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {subs.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center text-xs text-muted-foreground py-12">
                    No subsidiaries added yet
                  </td>
                </tr>
              )}
              {subs.map((sub) => {
                const isLapsed = sub.status === 'LAPSED';
                const isTerminated = sub.status === 'TERMINATED';
                const rowBg = isTerminated
                  ? 'bg-red-50/40'
                  : isLapsed
                  ? 'bg-amber-50/40'
                  : '';

                return (
                  <tr
                    key={sub.subsidiaryId}
                    className={cn(
                      'border-b border-border/40 last:border-0 hover:bg-muted/20 transition-colors',
                      rowBg
                    )}
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground">{sub.code}</span>
                        {isLapsed && (
                          <span className="inline-flex items-center rounded-full bg-amber-100 border border-amber-300 px-1.5 py-0 text-[10px] font-medium text-amber-700">
                            Lapsed
                          </span>
                        )}
                        {isTerminated && (
                          <span className="inline-flex items-center rounded-full bg-red-100 border border-red-300 px-1.5 py-0 text-[10px] font-medium text-red-700">
                            Terminated
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-foreground max-w-[14rem] truncate">{sub.name}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{sub.locationMapping ?? '—'}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground tabular-nums">{formatDate(sub.startDate)}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground tabular-nums">{formatDate(sub.endDate)}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium',
                          SPLIT_COLORS[sub.billingSplitRule] ?? 'bg-muted text-muted-foreground border-border'
                        )}
                      >
                        {SPLIT_LABELS[sub.billingSplitRule] ?? sub.billingSplitRule}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-right tabular-nums text-muted-foreground">
                      {planCountByCode[sub.code] ?? 0}
                    </td>
                    <td className="px-3 py-2.5">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="flex items-center justify-center size-6 rounded hover:bg-muted transition-colors">
                            <EllipsisVertical className="size-3.5 text-muted-foreground" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                          <DropdownMenuItem
                            className="text-xs gap-2"
                            onClick={() => startEdit(sub)}
                          >
                            <Pencil className="size-3" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {sub.status === 'ACTIVE' && (
                            <DropdownMenuItem
                              className="text-xs gap-2 text-amber-600 focus:text-amber-600 focus:bg-amber-50"
                              onClick={() => handleLifecycle(sub, 'LAPSED')}
                            >
                              <Clock className="size-3" /> Lapse
                            </DropdownMenuItem>
                          )}
                          {sub.status !== 'TERMINATED' && (
                            <DropdownMenuItem
                              className="text-xs gap-2 text-orange-600 focus:text-orange-600 focus:bg-orange-50"
                              onClick={() => handleLifecycle(sub, 'TERMINATED')}
                            >
                              <XCircle className="size-3" /> Terminate
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-xs gap-2 text-destructive focus:text-destructive focus:bg-destructive/10"
                            onClick={() => { setDeleteId(sub.subsidiaryId); setFormMode('none'); }}
                          >
                            <Trash2 className="size-3" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── HeadcountTab ───────────────────────────────────────────────────────────

function fmtLakh(n: number) {
  if (n === 0) return '—';
  const l = n / 100000;
  return `₹${l % 1 === 0 ? l.toFixed(0) : l.toFixed(1)}L`;
}

function HeadcountTab({ autoEdit, onAutoEditTriggered }: { autoEdit?: boolean; onAutoEditTriggered?: () => void }) {
  const { bundle, updateBundle } = useRfqBundle();
  if (!bundle) return null;

  const rfqId = bundle.rfqId;
  const init  = bundle.headcountData;

  const [editing,  setEditing]  = useState(false);
  const [totalLives, setTotalLives] = useState<string>(init?.totalLives?.toString() ?? '');
  const [grades,   setGrades]   = useState<GradeRow[]>(init?.grades ?? []);
  const [hcSave,   setHcSave]   = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [snapshot, setSnapshot] = useState<{ tl: string; gr: GradeRow[] } | null>(null);

  const startEdit  = () => { setSnapshot({ tl: totalLives, gr: grades }); setEditing(true); };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (autoEdit) { startEdit(); onAutoEditTriggered?.(); } }, []);

  const cancelEdit = () => {
    if (snapshot) { setTotalLives(snapshot.tl); setGrades(snapshot.gr); }
    setEditing(false);
  };

  const addGrade    = () => setGrades((g) => [...g, { grade: '', lives: 0, avgSalary: 0, avgSumAssured: 0 }]);
  const removeGrade = (i: number) => setGrades((g) => g.filter((_, idx) => idx !== i));
  const setGradeField = <K extends keyof GradeRow>(i: number, key: K, val: GradeRow[K]) =>
    setGrades((g) => g.map((r, idx) => (idx === i ? { ...r, [key]: val } : r)));

  const saveHeadcount = React.useCallback(async () => {
    setHcSave('saving');
    try {
      const updated = await updateHeadcount(rfqId, { totalLives: Number(totalLives), grades });
      updateBundle({ headcountData: updated.headcountData });
      setHcSave('saved');
      setEditing(false);
      setTimeout(() => setHcSave('idle'), 1500);
    } catch { setHcSave('error'); }
  }, [rfqId, totalLives, grades, updateBundle]);

  const members   = bundle.members;
  const livesTotal = Number(totalLives) || 0;
  const maxLives   = grades.length > 0 ? Math.max(...grades.map((g) => g.lives), 1) : 1;
  const avgSalary  = grades.length > 0 ? Math.round(grades.reduce((s, g) => s + g.avgSalary,     0) / grades.length) : 0;
  const avgSA      = grades.length > 0 ? Math.round(grades.reduce((s, g) => s + g.avgSumAssured, 0) / grades.length) : 0;

  const hcMissing: { label: string; hint: string }[] = [];
  if (!editing) {
    if (livesTotal === 0)   hcMissing.push({ label: 'Total Lives',   hint: 'Expected employee headcount' });
    if (grades.length === 0) hcMissing.push({ label: 'Grade Bands',  hint: 'Salary & sum-assured tiers' });
  }

  return (
    <div className="flex flex-col gap-4">

      {/* Missing data ribbon */}
      {hcMissing.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-amber-100/60 hover:border-amber-300 transition-colors" onClick={startEdit}>
          <AlertTriangle className="size-4 text-amber-500 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold text-amber-800 mb-2 tracking-wide">
              {hcMissing.length} required field{hcMissing.length > 1 ? 's' : ''} missing — plans can't be priced
            </p>
            <div className="flex flex-wrap gap-1.5">
              {hcMissing.map(({ label, hint }) => (
                <span
                  key={label}
                  title={hint}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 cursor-default"
                >
                  <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
                  {label}
                </span>
              ))}
            </div>
          </div>
          <ChevronRight className="size-4 text-amber-500 shrink-0" />
        </div>
      )}

      {/* Title row */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Headcount</h3>
        {!editing ? (
          <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs" onClick={startEdit}>
            <Pencil className="size-3" /> Edit
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={cancelEdit}>Cancel</Button>
            <Button size="sm" className="h-7 gap-1.5 text-xs" onClick={saveHeadcount} disabled={hcSave === 'saving'}>
              {hcSave === 'saving' && <Loader2 className="size-3 animate-spin" />}
              Save
            </Button>
          </div>
        )}
      </div>

      {/* Population hero stats */}
      {!editing && (
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: 'Total Lives',     value: livesTotal > 0 ? livesTotal.toLocaleString() : '—' },
            { label: 'Grade Tiers',     value: grades.length > 0 ? grades.length.toString() : '—' },
            { label: 'Avg Salary',      value: avgSalary > 0 ? fmtLakh(avgSalary) : '—' },
            { label: 'Avg Sum Assured', value: avgSA > 0 ? fmtLakh(avgSA) : '—' },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-xl border border-border bg-card px-4 py-3.5 text-center">
              <p className={cn('text-3xl font-black tabular-nums leading-none', value === '—' ? 'text-muted-foreground/40' : 'text-foreground')}>{value}</p>
              <p className="text-[10px] font-semibold text-muted-foreground mt-2 uppercase tracking-widest">{label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Edit mode: total lives input */}
      {editing && (
        <div className="rounded-xl border border-border bg-card px-5 py-4">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium w-44 shrink-0 text-muted-foreground">
              Total expected lives <span className="text-destructive">*</span>
            </label>
            <Input type="number" min="0" value={totalLives}
              onChange={(e) => setTotalLives(e.target.value)}
              className="text-sm w-32" placeholder="0" />
          </div>
        </div>
      )}

      {/* Grade breakdown — title row */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Grade Breakdown</h3>
        {editing && (
          <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={addGrade}>
            <Plus className="size-3" /> Add
          </Button>
        )}
      </div>

      {/* Grade breakdown — table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {/* Column headers in card header area — always visible */}
        <div className="grid grid-cols-[72px_1fr_1fr_1fr_28px] gap-3 px-5 py-2.5 border-b border-border/40 bg-muted/20">
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Grade</p>
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">% of Total</p>
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Avg Salary (₹)</p>
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Avg Sum Assured (₹)</p>
          <div />
        </div>

        <div className="px-5 pt-3 pb-5">
          {grades.length === 0 ? (
            <div className="py-5 text-center text-xs text-muted-foreground border border-dashed border-border/40 rounded-lg">
              {editing ? 'Click “Add” to define grade bands.' : 'No grade bands defined yet.'}
            </div>
          ) : (
            <>

              <div className="flex flex-col gap-1.5">
                {grades.map((row, i) => {
                  const pct        = livesTotal > 0 ? parseFloat(((row.lives / livesTotal) * 100).toFixed(1)) : 0;
                  const barW       = maxLives   > 0 ? Math.round((row.lives / maxLives) * 100) : 0;
                  const otherLives = grades.reduce((s, g, idx) => idx !== i ? s + g.lives : s, 0);
                  const maxPct     = livesTotal > 0 ? parseFloat(((livesTotal - otherLives) / livesTotal * 100).toFixed(1)) : 100;
                  return (
                    <div key={i} className={cn('rounded-lg border transition-colors',
                      editing ? 'border-border/40 bg-muted/10 px-3 py-2' : 'border-border/40 bg-muted/10 px-3 py-2.5')}>
                      {editing ? (
                        <div className="grid grid-cols-[72px_1fr_1fr_1fr_28px] gap-3 items-center">
                          <Input
                            value={row.grade}
                            onChange={(e) => setGradeField(i, 'grade', e.target.value)}
                            className="h-7 text-xs font-mono font-bold w-full placeholder:text-muted-foreground/30 placeholder:font-normal"
                            placeholder="G1"
                          />
                          <div className="relative">
                            <Input
                              type="number"
                              min="0"
                              max={maxPct}
                              step="0.5"
                              value={pct || ''}
                              disabled={livesTotal === 0}
                              onChange={(e) => {
                                const v = Math.min(Math.max(0, parseFloat(e.target.value) || 0), maxPct);
                                setGradeField(i, 'lives', Math.round((v / 100) * livesTotal));
                              }}
                              className="h-7 text-xs w-full pr-7"
                            />
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none">%</span>
                          </div>
                          <Input
                            type="number"
                            min="0"
                            value={row.avgSalary || ''}
                            onChange={(e) => setGradeField(i, 'avgSalary', Number(e.target.value))}
                            className="h-7 text-xs w-full"
                          />
                          <Input
                            type="number"
                            min="0"
                            value={row.avgSumAssured || ''}
                            onChange={(e) => setGradeField(i, 'avgSumAssured', Number(e.target.value))}
                            className="h-7 text-xs w-full"
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-muted-foreground/50 hover:text-destructive"
                            onClick={() => removeGrade(i)}
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-[72px_1fr_1fr_1fr_28px] gap-3 items-center">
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
                          <p className="text-xs font-medium text-foreground">{fmtLakh(row.avgSalary)}</p>
                          <p className="text-xs font-medium text-foreground">{fmtLakh(row.avgSumAssured)}</p>
                          <div />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Footer: allocated summary (edit mode) */}
              {editing && livesTotal > 0 && (
                <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-border/40">
                  <p className="text-[11px] text-muted-foreground">
                    Allocated: <span className="font-semibold text-foreground">{grades.reduce((s, g) => s + g.lives, 0).toLocaleString()}</span> of {livesTotal.toLocaleString()} lives
                  </p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {parseFloat((grades.reduce((s, g) => s + g.lives, 0) / livesTotal * 100).toFixed(1))}% allocated
                  </p>
                </div>
              )}
              {editing && livesTotal === 0 && (
                <p className="text-[11px] text-amber-600 mt-2 flex items-center gap-1.5">
                  <AlertTriangle className="size-3 shrink-0" /> Set total lives above to allocate grades by percentage
                </p>
              )}
            </>
          )}
          {hcSave === 'saved' && (
            <p className="text-xs text-green-600 flex items-center gap-1 mt-3"><Check className="size-3.5" /> Saved</p>
          )}
        </div>
      </div>

    </div>
  );
}

// ─── CensusTab ───────────────────────────────────────────────────────────────

const CENSUS_SYSTEM_FIELDS = [
  { value: 'name',        label: 'Name' },
  { value: 'dateOfBirth', label: 'Date of Birth' },
  { value: 'gender',      label: 'Gender' },
  { value: 'grade',       label: 'Grade' },
  { value: 'salary',      label: 'Salary' },
  { value: 'sumAssured',  label: 'Sum Assured' },
  { value: '__ignore__',  label: '— Ignore —' },
];

function CensusTab() {
  const { bundle, updateBundle } = useRfqBundle();
  if (!bundle) return null;

  const rfqId = bundle.rfqId;
  const init  = bundle.headcountData;

  // ── census upload state ──
  const [uploadOpen,  setUploadOpen]  = useState(false);
  const [fileName,    setFileName]    = useState<string | null>(null);
  const [filePreview, setFilePreview] = useState<{ headers: string[]; rows: string[][] } | null>(null);
  const [colMapping,  setColMapping]  = useState<Record<string, string>>({});
  const [uploadStep,  setUploadStep]  = useState<'file' | 'mapping' | 'done'>('file');
  const [importing,   setImporting]   = useState(false);
  const [accepting,   setAccepting]   = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const openUpload = () => {
    setUploadOpen(true);
    setUploadStep('file');
    setFileName(null);
    setFilePreview(null);
    fileRef.current?.click();
  };

  const parseFile = (file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text    = (e.target?.result as string) ?? '';
      const lines   = text.split('\n').filter((l) => l.trim());
      const headers = lines[0]?.split(',').map((h) => h.trim()) ?? [];
      const rows    = lines.slice(1, 5).map((l) => l.split(',').map((c) => c.trim()));
      const dm: Record<string, string> = {};
      headers.forEach((h) => { dm[h] = '__ignore__'; });
      setFilePreview({ headers, rows });
      setColMapping(dm);
      setUploadStep('mapping');
    };
    reader.readAsText(file);
  };

  const applyMapping = async () => {
    setImporting(true);
    try {
      const NAMES   = ['Amit Kumar','Sunita Rao','Rajesh Iyer','Meena Singh','Suresh Das',
                       'Kavitha Nair','Deepak Joshi','Anita Mishra','Vikas Sharma','Pooja Gupta'];
      const gList   = (init?.grades ?? []).map((g) => g.grade).filter(Boolean);
      const gl      = gList.length > 0 ? gList : ['G1','G2','G3'];
      const count   = init?.totalLives ?? 50;
      const gen     = Array.from({ length: count }, (_, i) => ({
        name: NAMES[i % NAMES.length] + ` ${i + 1}`,
        dateOfBirth: `${1975 + (i % 20)}-${String((i % 12) + 1).padStart(2, '0')}-15`,
        gender: i % 3 === 0 ? 'F' : 'M',
        grade: gl[i % gl.length],
        salary: 600000 + (i % 10) * 120000,
        sumAssured: 1800000 + (i % 10) * 360000,
      }));
      await bulkImportMembers(rfqId, gen);
      const newMembers = gen.map((m, i) => ({
        ...m, memberNumber: `MBR-MAP-${String(i + 1).padStart(3, '0')}`, rfqId, coverages: [] as never[],
      }));
      const patch = { totalLives: newMembers.length, quality: { trafficLight: CensusQuality.A } };
      await updateCensusSummary(rfqId, patch);
      updateBundle({ members: newMembers, censusSummary: patch });
      setUploadStep('done');
    } catch { /* silent */ }
    finally { setImporting(false); }
  };

  const acceptCensus = async () => {
    setAccepting(true);
    try {
      const patch = { totalLives: bundle.members.length, quality: { trafficLight: CensusQuality.G } };
      await updateCensusSummary(rfqId, patch);
      updateBundle({ censusSummary: patch });
      setUploadOpen(false);
    } finally { setAccepting(false); }
  };

  const members       = bundle.members;
  const censusSummary = bundle.censusSummary;
  const hasRoster     = members.length > 0;

  const censusMissing: { label: string; hint: string }[] = [];
  if (!hasRoster)          censusMissing.push({ label: 'Member Census',   hint: 'Upload .csv or .xlsx member file' });
  else if (!censusSummary) censusMissing.push({ label: 'Census Accepted', hint: 'Review and accept the uploaded census' });

  const qualityBadgeClass = (q: CensusQuality) =>
    q === CensusQuality.G ? 'bg-green-100 text-green-700 border-green-200'
    : q === CensusQuality.A ? 'bg-amber-100 text-amber-700 border-amber-200'
    : 'bg-red-100 text-red-700 border-red-200';
  const qualityLabel = (q: CensusQuality) =>
    q === CensusQuality.G ? 'Good' : q === CensusQuality.A ? 'Average' : 'Poor';

  return (
    <div className="flex flex-col gap-4">

      {/* ── Missing data ribbon ── */}
      {censusMissing.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-amber-100/60 hover:border-amber-300 transition-colors" onClick={openUpload}>
          <AlertTriangle className="size-4 text-amber-500 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold text-amber-800 mb-2 tracking-wide">
              {censusMissing.length} required field{censusMissing.length > 1 ? 's' : ''} missing — actuary risk model can't be calibrated
            </p>
            <div className="flex flex-wrap gap-1.5">
              {censusMissing.map(({ label, hint }) => (
                <span key={label} title={hint}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 cursor-default">
                  <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
                  {label}
                </span>
              ))}
            </div>
          </div>
          <ChevronRight className="size-4 text-amber-500 shrink-0" />
        </div>
      )}

      {/* Title row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">Census</h3>
          {censusSummary && (
            <span className={cn(
              'text-[10px] font-medium border rounded px-1.5 py-0.5',
              qualityBadgeClass(censusSummary.quality.trafficLight),
            )}>
              {censusSummary.totalLives.toLocaleString()} members · {qualityLabel(censusSummary.quality.trafficLight)}
            </span>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.xlsx"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) parseFile(f); }}
        />
        <Button size="sm" variant="outline" className="h-7 gap-1.5 text-xs" onClick={openUpload}>
          <Upload className="size-3" /> {hasRoster ? 'Replace' : 'Upload census'}
        </Button>
      </div>

      {/* Upload drawer */}
      {uploadOpen && (
        <div className="rounded-xl border border-border bg-muted/10 px-5 py-4">
          {uploadStep === 'file' && (
            <div className="flex items-center gap-3">
              <div
                className="flex items-center gap-3 rounded-lg border border-dashed border-border px-4 py-3 cursor-pointer hover:border-primary/50 hover:bg-muted/20 transition-colors flex-1"
                onClick={() => fileRef.current?.click()}
              >
                <FileSpreadsheet className="size-5 text-muted-foreground/50 shrink-0" />
                <div>
                  <p className="text-xs font-medium">{fileName ?? 'Click to select census file'}</p>
                  <p className="text-[10px] text-muted-foreground">.csv or .xlsx · first row as headers</p>
                </div>
              </div>
              <Button variant="ghost" size="sm" className="h-7 text-xs shrink-0"
                onClick={() => setUploadOpen(false)}>Cancel</Button>
            </div>
          )}

          {uploadStep === 'mapping' && filePreview && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-medium">Map columns — <span className="font-normal text-muted-foreground">{fileName}</span></p>
                <Button variant="ghost" size="sm" className="h-6 text-xs"
                  onClick={() => { setUploadStep('file'); setFilePreview(null); }}>← Back</Button>
              </div>
              <div className="rounded-lg border border-border overflow-hidden mb-3">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border">
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">File column</th>
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">System field</th>
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">Preview</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filePreview.headers.map((col, ci) => (
                      <tr key={col} className="border-b border-border/40 last:border-0">
                        <td className="px-3 py-2 font-medium">{col}</td>
                        <td className="px-3 py-2">
                          <Select value={colMapping[col] ?? '__ignore__'}
                            onValueChange={(v) => setColMapping((m) => ({ ...m, [col]: v }))}>
                            <SelectTrigger className="h-6 text-xs w-40"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {CENSUS_SYSTEM_FIELDS.map((f) => (
                                <SelectItem key={f.value} value={f.value} className="text-xs">{f.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {filePreview.rows.slice(0, 2).map((r) => r[ci]).filter(Boolean).join(', ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end">
                <Button size="sm" className="h-7 gap-1.5 text-xs" onClick={applyMapping} disabled={importing}>
                  {importing && <Loader2 className="size-3 animate-spin" />}
                  Apply &amp; import
                </Button>
              </div>
            </div>
          )}

          {uploadStep === 'done' && censusSummary && (
            <div className="flex items-center justify-between">
              <div className={cn('flex items-center gap-2 text-xs rounded-lg border px-3 py-2',
                qualityBadgeClass(censusSummary.quality.trafficLight))}>
                {censusSummary.quality.trafficLight === CensusQuality.G ? <CheckCircle2 className="size-3.5" />
                 : censusSummary.quality.trafficLight === CensusQuality.A ? <AlertTriangle className="size-3.5" />
                 : <XCircle className="size-3.5" />}
                <span className="font-medium">{censusSummary.totalLives.toLocaleString()} records · {qualityLabel(censusSummary.quality.trafficLight)} quality</span>
              </div>
              <div className="flex items-center gap-2">
                {censusSummary.quality.trafficLight === CensusQuality.R && (
                  <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
                    <Wrench className="size-3" /> Bulk repair
                  </Button>
                )}
                <Button size="sm" className="h-7 text-xs" onClick={acceptCensus}
                  disabled={accepting || censusSummary.quality.trafficLight === CensusQuality.R}>
                  {accepting && <Loader2 className="size-3 animate-spin" />}
                  Accept
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Roster area */}
      {!hasRoster ? (
        <div className="rounded-xl border border-dashed border-border/40 bg-muted/10 flex flex-col items-center gap-2 py-14 text-center">
          <Clipboard className="size-7 text-muted-foreground/25" />
          <p className="text-sm font-medium text-muted-foreground/60">No census loaded</p>
          <p className="text-[11px] text-muted-foreground/40">Upload a .csv or .xlsx file above to import member records</p>
        </div>
      ) : (
        <div className="rounded-xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/20 border-b border-border">
                {['Member No', 'Name', 'DoB', 'Gender', 'Grade', 'Salary', 'Sum Assured', ''].map((h) => (
                  <th key={h} className="text-left px-4 py-2.5 text-[11px] font-medium text-muted-foreground whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.memberNumber} className="border-b border-border/40 last:border-0 hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{m.memberNumber}</td>
                  <td className="px-4 py-2.5 font-medium text-sm">{m.name}</td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{m.dateOfBirth}</td>
                  <td className="px-4 py-2.5 text-xs">{m.gender}</td>
                  <td className="px-4 py-2.5"><span className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">{m.grade}</span></td>
                  <td className="px-4 py-2.5 text-xs tabular-nums text-right">{m.salary > 0 ? `₹${m.salary.toLocaleString()}` : '—'}</td>
                  <td className="px-4 py-2.5 text-xs tabular-nums text-right">{m.sumAssured > 0 ? `₹${m.sumAssured.toLocaleString()}` : '—'}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2 justify-end">
                      <a href={`/rfqs/${rfqId}/members/${m.memberNumber}/master`} className="text-[10px] text-primary hover:underline">View</a>
                      <ChevronRight className="size-3 text-muted-foreground/30" />
                      <a href={`/rfqs/${rfqId}/members/${m.memberNumber}/coverages`} className="text-[10px] text-primary hover:underline">Coverages</a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

    </div>
  );
}

// ─── DocumentsTab ────────────────────────────────────────────────────────────

const CHECKLIST_ITEMS = [
  { key: 'claim-doc',      label: 'Claim document',           desc: 'Loss report from the expiring insurer.',                             badge: 'Non mandatory', badgeCls: 'bg-secondary text-secondary-foreground border-transparent' },
  { key: 'claim-mis',     label: 'Claim MIS',                desc: 'Detailed claim MIS / dump.',                                         badge: 'Non mandatory', badgeCls: 'bg-secondary text-secondary-foreground border-transparent' },
  { key: 'policy-copy',   label: 'Policy Copy',              desc: 'Expiring policy schedule (PDF).',                                    badge: 'Non mandatory', badgeCls: 'bg-secondary text-secondary-foreground border-transparent' },
  { key: 'rfq',           label: 'RFQ',                      desc: 'Request for quotation from the client / broker.',                    badge: 'Non mandatory', badgeCls: 'bg-secondary text-secondary-foreground border-transparent' },
  { key: 'broker-mandate',label: 'Broker Mandate',           desc: 'Broker authorisation letter.',                                       badge: 'Non mandatory', badgeCls: 'bg-secondary text-secondary-foreground border-transparent' },
  { key: 'census',        label: 'Census file',              desc: 'Member census — can also be added in the Census step.',              badge: 'Non mandatory', badgeCls: 'bg-secondary text-secondary-foreground border-transparent' },
  { key: 'quote-letter',  label: 'Quote letter (Quote pack)',desc: 'Generated by the system after pricing — no upload needed.',         badge: 'Generated',    badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200', generated: true },
  { key: 'acceptance',    label: 'Quote Acceptance letter',  desc: 'Signed acceptance from the client (or email confirmation).',        badge: 'Mandatory',    badgeCls: 'bg-red-50 text-red-700 border-red-200' },
  { key: 'others',        label: 'Others',                   desc: 'Any supplementary supporting document.',                             badge: 'Non mandatory', badgeCls: 'bg-secondary text-secondary-foreground border-transparent' },
] as const;

interface UploadedDoc {
  id: string;
  name: string;
  size: number;
  ext: string;
  source: string;
  docType?: string;
  uploadedAt: string;
}

const DOC_BADGE_CLS = 'bg-muted/40 text-muted-foreground border-border/40';

function DocumentsTab() {
  const { bundle } = useRfqBundle();
  if (!bundle) return null;

  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadedDocs, setUploadedDocs] = useState<UploadedDoc[]>([]);
  const [hiddenBundleIds, setHiddenBundleIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string; isBundleDoc: boolean } | null>(null);
  const [docSearch, setDocSearch] = useState('');
  const [docSort, setDocSort] = useState<'date-desc' | 'date-asc' | 'name-asc' | 'name-desc' | 'size-desc' | 'size-asc'>('date-desc');
  const [docFilter, setDocFilter] = useState<string>('ALL');
  const [docTypeFilter, setDocTypeFilter] = useState<string>('ALL');

  // Checklist state
  type ChecklistFile = { id: string; name: string; size: number; uploadedAt: string };
  const [checklistFiles, setChecklistFiles] = useState<Record<string, ChecklistFile[]>>({});
  const [expandedChecklist, setExpandedChecklist] = useState<Set<string>>(new Set());
  const checklistRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [checklistSearch, setChecklistSearch] = useState('');
  const [checklistFilter, setChecklistFilter] = useState<'ALL' | 'MANDATORY' | 'NON_MANDATORY' | 'GENERATED'>('ALL');

  const toggleChecklist = (key: string) => setExpandedChecklist(prev => {
    const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n;
  });
  const handleChecklistUpload = (key: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const newFiles = files.map(f => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: f.name, size: f.size, uploadedAt: new Date().toISOString() }));
    setChecklistFiles(prev => ({ ...prev, [key]: [...(prev[key] ?? []), ...newFiles] }));
    setExpandedChecklist(prev => new Set([...prev, key]));
    e.target.value = '';
  };
  const removeChecklistFile = (key: string, id: string) =>
    setChecklistFiles(prev => ({ ...prev, [key]: (prev[key] ?? []).filter(f => f.id !== id) }));
  useEffect(() => {
    const pending = uploadStore.drain();
    if (pending.length) setUploadedDocs((prev) => [...prev, ...pending]);
  }, []);

  const handleUploadClick = () => inputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    uploadStore.setFile(f);
    e.target.value = '';
    router.push(`/policy/quotes/${bundle.rfqId}/documents/upload`);
  };

  const confirmDelete = (id: string, name: string, isBundleDoc: boolean) =>
    setDeleteTarget({ id, name, isBundleDoc });

  const handleDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.isBundleDoc) {
      setHiddenBundleIds((prev) => new Set([...prev, deleteTarget.id]));
    } else {
      setUploadedDocs((prev) => prev.filter((d) => d.id !== deleteTarget.id));
    }
    setDeleteTarget(null);
  };

  const bundleDocs = (bundle.documents ?? []).filter((d) => !hiddenBundleIds.has(d.documentId));

  const srcLabel = (src: string) =>
    src === 'engine' ? 'Generated' : src;

  // Static quote-level documents (census upload, generated packs, etc.)
  const QUOTE_DOCS = [
    { id: 'qd-census',      name: 'Census_upload_v3.xlsx',    ext: 'XLSX', source: 'Census',       date: '12 Jun 2026', size: '48 KB'  },
    { id: 'qd-quoteletter', name: 'Quote_Letter_v1.pdf',      ext: 'PDF',  source: 'Quote Letter', date: '14 Jun 2026', size: '220 KB' },
    { id: 'qd-claims',      name: 'Claims_Summary_2024.pdf',  ext: 'PDF',  source: 'Claims',       date: '10 Jun 2026', size: '185 KB' },
    { id: 'qd-quotepack',   name: 'Quote_Pack_Draft.pdf',     ext: 'PDF',  source: 'Generated',    date: '15 Jun 2026', size: '340 KB' },
  ];

  const quoteDocs = [
    ...QUOTE_DOCS,
    ...bundleDocs.map((d) => ({
      id: d.documentId,
      name: d.name,
      ext: ((e) => e ? e.charAt(0).toUpperCase() + e.slice(1).toLowerCase() : '—')(d.name.split('.').pop()),
      source: srcLabel(d.source),
      date: new Date(d.uploadedAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      size: '—',
    })),
  ];

  return (
    <div className="flex flex-col gap-4">

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/[0.03] p-4 flex flex-col gap-2.5">
          <p className="text-xs font-semibold text-destructive">
            Remove &ldquo;{deleteTarget.name}&rdquo;?
          </p>
          <p className="text-[11px] text-muted-foreground">
            This will remove the file from this record. This action cannot be undone.
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={handleDelete}>
              Delete
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* ── Document Checklist ── */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <FileText className="size-4 text-muted-foreground shrink-0" />
          <h3 className="text-sm font-semibold text-foreground">Document Checklist</h3>
          <span className="text-[11px] text-muted-foreground bg-muted rounded-full px-2 py-0.5 font-medium tabular-nums">
            {CHECKLIST_ITEMS.filter(i => !i.generated && (checklistFiles[i.key] ?? []).length > 0).length}/{CHECKLIST_ITEMS.filter(i => !i.generated).length} uploaded
          </span>
        </div>
        {/* Search + filter bar */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search documents…"
              value={checklistSearch}
              onChange={e => setChecklistSearch(e.target.value)}
              className="h-8 pl-8 text-sm"
            />
          </div>
          <div className="flex items-center bg-muted rounded-xl p-1 w-fit">
            {(['ALL', 'MANDATORY', 'NON_MANDATORY', 'GENERATED'] as const).map(f => (
              <button key={f} type="button"
                onClick={() => setChecklistFilter(f)}
                className={cn('flex items-center px-2.5 py-1.5 rounded-[10px] text-xs font-medium transition-all whitespace-nowrap',
                  checklistFilter === f ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {f === 'ALL' ? 'All' : f === 'MANDATORY' ? 'Mandatory' : f === 'NON_MANDATORY' ? 'Non mandatory' : 'Generated'}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {CHECKLIST_ITEMS.filter(item => {
            const q = checklistSearch.trim().toLowerCase();
            if (q && !item.label.toLowerCase().includes(q) && !item.desc.toLowerCase().includes(q)) return false;
            if (checklistFilter === 'MANDATORY' && item.badge !== 'Mandatory') return false;
            if (checklistFilter === 'NON_MANDATORY' && item.badge !== 'Non mandatory') return false;
            if (checklistFilter === 'GENERATED' && !item.generated) return false;
            return true;
          }).map(item => {
            const files = checklistFiles[item.key] ?? [];
            const expanded = expandedChecklist.has(item.key);
            return (
              <div key={item.key} className="rounded-xl border border-border overflow-hidden">
                <button type="button"
                  className="w-full flex items-center gap-3 px-4 py-3 bg-card hover:bg-muted/20 transition-colors text-left"
                  onClick={() => toggleChecklist(item.key)}
                >
                  <ChevronRight className={cn('size-3.5 text-muted-foreground shrink-0 transition-transform duration-150', expanded && 'rotate-90')} />
                  <div className={cn('size-8 rounded-md flex items-center justify-center shrink-0', item.generated ? 'bg-indigo-50 text-indigo-600' : 'bg-secondary text-muted-foreground')}>
                    {item.generated ? <Sparkles className="size-4" /> : <FileText className="size-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-semibold text-foreground">{item.label}</span>
                      <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wide shrink-0', item.badgeCls)}>{item.badge}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{item.desc}</p>
                  </div>
                  {files.length > 0 && (
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-2 py-0.5 tabular-nums shrink-0">{files.length} file{files.length !== 1 ? 's' : ''}</span>
                  )}
                  {!item.generated && (
                    <Button size="sm" variant="outline" className="shrink-0 h-7 gap-1.5 text-[11px]" onClick={(e) => { e.stopPropagation(); checklistRefs.current[item.key]?.click(); }}>
                      <Upload className="size-3" /> Upload
                    </Button>
                  )}
                  {item.generated && (
                    <div className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200">
                      <Sparkles className="size-3" /> Generated after pricing
                    </div>
                  )}
                  <input
                    ref={el => { checklistRefs.current[item.key] = el; }}
                    type="file" multiple className="hidden"
                    onChange={e => handleChecklistUpload(item.key, e)}
                  />
                </button>
                {expanded && (
                  <div className="border-t border-border/40 bg-muted/5 px-4 py-3">
                    {files.length === 0 ? (
                      <div className="text-[11px] text-muted-foreground/50 italic">No files uploaded yet.</div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {files.map(f => (
                          <div key={f.id} className="flex items-center gap-3 rounded-lg border border-border bg-background px-3 py-2 hover:bg-muted/10 transition-colors">
                            <div className="size-6 rounded-md bg-muted flex items-center justify-center shrink-0">
                              <FileText className="size-3.5 text-muted-foreground" />
                            </div>
                            <p className="text-[12px] font-medium text-foreground flex-1 min-w-0 truncate">{f.name}</p>
                            <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">{fmtBytes(f.size)}</span>
                            <span className="text-[11px] text-muted-foreground shrink-0">
                              {new Date(f.uploadedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </span>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <Button size="icon-xs" variant="ghost" className="text-muted-foreground"><Download className="size-3" /></Button>
                              <Button size="icon-xs" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => removeChecklistFile(item.key, f.id)}><Trash2 className="size-3" /></Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {false && (() => {
        const allSources = Array.from(new Set(quoteDocs.map((d) => d.source)));
        const allTypes   = Array.from(new Set(quoteDocs.map((d) => d.ext))).filter(Boolean);
        const filtered = quoteDocs
          .filter((d) => {
            const q = docSearch.trim().toLowerCase();
            if (q && !d.name.toLowerCase().includes(q) && !d.source.toLowerCase().includes(q)) return false;
            if (docFilter !== 'ALL' && d.source !== docFilter) return false;
            if (docTypeFilter !== 'ALL' && d.ext !== docTypeFilter) return false;
            return true;
          })
          .sort((a, b) => {
            const parseSize = (s: string) => { const m = s.match(/([\d.]+)\s*(KB|MB|GB)/i); if (!m) return 0; const n = parseFloat(m[1]); const u = m[2].toUpperCase(); return u === 'GB' ? n * 1e9 : u === 'MB' ? n * 1e6 : n * 1e3; };
            if (docSort === 'name-asc')  return a.name.localeCompare(b.name);
            if (docSort === 'name-desc') return b.name.localeCompare(a.name);
            if (docSort === 'size-desc') return parseSize(b.size) - parseSize(a.size);
            if (docSort === 'size-asc')  return parseSize(a.size) - parseSize(b.size);
            if (docSort === 'date-asc')  return a.date.localeCompare(b.date);
            return b.date.localeCompare(a.date);
          });

        return (
          <>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder="Search documents…"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  className="h-8 pl-8 text-sm"
                />
              </div>
              <Select value={docFilter} onValueChange={setDocFilter}>
                <SelectTrigger className="h-8 w-36 text-sm">
                  <SelectValue placeholder="Source" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All sources</SelectItem>
                  {allSources.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={docTypeFilter} onValueChange={setDocTypeFilter}>
                <SelectTrigger className="h-8 w-28 text-sm">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All types</SelectItem>
                  {allTypes.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={docSort} onValueChange={(v) => setDocSort(v as typeof docSort)}>
                <SelectTrigger className="h-8 w-40 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date-desc">Newest first</SelectItem>
                  <SelectItem value="date-asc">Oldest first</SelectItem>
                  <SelectItem value="name-asc">Name A–Z</SelectItem>
                  <SelectItem value="name-desc">Name Z–A</SelectItem>
                  <SelectItem value="size-desc">Size biggest</SelectItem>
                  <SelectItem value="size-asc">Size smallest</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* ── Section 1: Uploaded Documents ── */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">Uploaded Documents</h3>
            {uploadedDocs.length > 0 && (
              <span className="text-[11px] text-muted-foreground bg-muted rounded-full px-2 py-0.5 font-medium tabular-nums">
                {uploadedDocs.length}
              </span>
            )}
          </div>
          <Button size="sm" variant="outline" className="h-7 gap-1.5 text-xs" onClick={handleUploadClick}>
            <Upload className="size-3.5" /> Upload
          </Button>
          <input ref={inputRef} type="file" className="hidden" onChange={handleFileChange} />
        </div>

        {uploadedDocs.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-border py-8 flex flex-col items-center gap-2">
            <Upload className="size-5 text-muted-foreground/40" />
            <p className="text-xs text-muted-foreground">No documents uploaded yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-3">
            {uploadedDocs.map((doc) => (
              <div
                key={doc.id}
                className="relative rounded-xl border border-border p-3 flex flex-col gap-2 cursor-pointer hover:bg-muted/20 transition-colors"
              >
                {/* Menu dropdown */}
                <div className="absolute top-2 right-2" onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon" variant="ghost" className="size-6 rounded-sm">
                        <EllipsisVertical className="size-3 text-muted-foreground" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-36">
                      <DropdownMenuItem className="flex items-center gap-2 text-xs cursor-pointer">
                        <Download className="size-3.5" /> Download
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="flex items-center gap-2 text-xs cursor-pointer text-destructive focus:text-destructive"
                        onClick={() => confirmDelete(doc.id, doc.name, false)}
                      >
                        <Trash2 className="size-3.5" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="size-8 rounded-lg bg-muted flex items-center justify-center">
                  <FileText className="size-4 text-muted-foreground" />
                </div>
                <p className="text-xs font-medium text-foreground leading-snug line-clamp-2 pr-4">{doc.name}</p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold w-fit', DOC_BADGE_CLS)}>
                    {doc.ext}
                  </span>
                  <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold w-fit', DOC_BADGE_CLS)}>
                    {(doc.docType ?? '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) || doc.source}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-auto">
                  <span className="text-[11px] text-muted-foreground">
                    {new Date(doc.uploadedAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </span>
                  <span className="text-[11px] text-muted-foreground tabular-nums">{fmtBytes(doc.size)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Section 2: Documents from quote ── */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">Documents from quote</h3>
          <span className="text-[11px] text-muted-foreground bg-muted rounded-full px-2 py-0.5 font-medium tabular-nums">
            {filtered.length}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-3">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="relative rounded-xl border border-border p-3 flex flex-col gap-2 cursor-pointer hover:bg-muted/20 transition-colors"
            >
              {/* Download button */}
              <div className="absolute top-2 right-2" onClick={(e) => e.stopPropagation()}>
                <Button size="icon-xs" variant="ghost" className="text-muted-foreground">
                  <Download className="size-3" />
                </Button>
              </div>
              <div className="size-8 rounded-lg bg-muted flex items-center justify-center">
                <FileText className="size-4 text-muted-foreground" />
              </div>
              <p className="text-xs font-medium text-foreground leading-snug line-clamp-2">{doc.name}</p>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold', DOC_BADGE_CLS)}>
                  {doc.ext}
                </span>
                <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold', DOC_BADGE_CLS)}>
                  {doc.source}
                </span>
              </div>
              <div className="flex items-center justify-between mt-auto">
                <span className="text-[11px] text-muted-foreground">{doc.date}</span>
                <span className="text-[11px] text-muted-foreground tabular-nums">{doc.size}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

          </>
        );
      })()}
    </div>
  );
}

// ─── DealCockpitTab ─────────────────────────────────────────────────────────

function DealCockpitTab({ onSwitchTab }: { onSwitchTab: (tab: 'versions' | 'mph' | 'quote-info' | 'headcount' | 'census' | 'quote-setup' | 'documents' | 'negotiation', edit?: boolean) => void }) {
  const { bundle, updateBundle } = useRfqBundle();
  const router = useRouter();

  const base = `/rfqs/${bundle.rfqId}`;

  // ── Derived values ────────────────────────────────────────────────────────
  const lives =
    bundle.mphProfile?.lives ??
    bundle.censusSummary?.totalLives ??
    bundle.headcountData?.totalLives ??
    0;

  const anyFrozen = bundle.quoteVersions.some(
    (v) => v.status === VersionStatus.FROZEN || v.status === VersionStatus.SELECTED,
  );
  const frozenVer = bundle.quoteVersions.find((v) => v.status === VersionStatus.FROZEN);
  const hasPricing = Object.keys(bundle.actuaryPricing.byVersion).length > 0;
  const hasPlans = bundle.plans.length > 0;
  const isFinalized = (
    [RfqStatus.SHARED, RfqStatus.NEGOTIATION, RfqStatus.FINAL, RfqStatus.ISSUED] as string[]
  ).includes(bundle.statusStage);

  const step1Done = !!bundle.effectiveDate && !!bundle.schemeType && !!bundle.businessType;
  const step2Done = step1Done && !!bundle.censusSummary;
  const step3Done = step2Done && hasPlans && hasPricing;
  const step4Done = step3Done && anyFrozen;
  const step5Done = step4Done && isFinalized;

  type StepState = 'done' | 'active' | 'todo';
  const steps: Array<{ label: string; note: string; state: StepState }> = [
    {
      label: 'Intake',
      note: step1Done ? formatDate(bundle.effectiveDate) : 'Key data + scheme',
      state: step1Done ? 'done' : 'active',
    },
    {
      label: 'Data Ready',
      note: step2Done
        ? `${bundle.censusSummary!.totalLives.toLocaleString()} lives`
        : 'Census + subsidiaries',
      state: step2Done ? 'done' : step1Done ? 'active' : 'todo',
    },
    {
      label: 'Plans & Pricing',
      note: step3Done
        ? `${bundle.plans.length} plan(s)${
            bundle.actuaryPricing.byVersion[bundle.activeVersionId]
              ? ` · ₹${(bundle.actuaryPricing.byVersion[bundle.activeVersionId].finalPremiumInclGst / 100000).toFixed(1)}L`
              : ''
          }`
        : 'Plans + rate card',
      state: step3Done ? 'done' : step2Done ? 'active' : 'todo',
    },
    {
      label: 'Quote Ready',
      note: frozenVer
        ? `V${frozenVer.versionNo} · ${formatDate(frozenVer.createdAt)}`
        : 'Freeze a version',
      state: step4Done ? 'done' : step3Done ? 'active' : 'todo',
    },
    {
      label: 'Finalized',
      note: step5Done
        ? (bundle.salesOwner?.name ?? 'Dispatched')
        : 'Dispatch to client',
      state: step5Done ? 'done' : step4Done ? 'active' : 'todo',
    },
  ];

  // ── Featured version: matches Versions tab (activeVersionId → fallback [0]) ─
  const featuredVersion =
    bundle.quoteVersions.find((v) => v.id === bundle.activeVersionId) ??
    bundle.quoteVersions[0];
  const featuredPriceRun = featuredVersion
    ? bundle.actuaryPricing.byVersion[featuredVersion.id]
    : undefined;

  const appliedDiscount =
    bundle.negotiationLog.length > 0
      ? ([...bundle.negotiationLog]
          .reverse()
          .find((r) => r.askDiscountPct !== undefined)?.askDiscountPct ?? null)
      : null;
  const bufferRemaining = bundle.mphAppetite
    ? bundle.mphAppetite.maxDiscountPct - (appliedDiscount ?? 0)
    : null;

  // ── Routing ───────────────────────────────────────────────────────────────
  const appetite = bundle.mphAppetite;
  const routing: 'STP' | 'REFER' | null = appetite
    ? appetite.uwAuthorityBand.toUpperCase().includes('SALES') ? 'STP' : 'REFER'
    : null;

  const referralReasons: string[] = [];
  if (bundle.mphProfile) {
    const { hazardClass, hazardousRoles, lives: mphLives, zones } = bundle.mphProfile;
    if (hazardClass === 'HIGH' || hazardClass === 'SPECIAL') referralReasons.push('HIGH hazard');
    if (hazardousRoles) referralReasons.push('Hazardous roles');
    if (mphLives > 500) referralReasons.push('500+ lives');
    if (zones > 5) referralReasons.push('5+ zones');
  }
  if (bundle.businessType === BusinessType.TAKEOVER) referralReasons.push('TAKEOVER review');

  const pricingBasis    = bundle.defaultPlanStructure?.pricingBasis;
  const isAutoPricing   = pricingBasis !== PricingBasis.MANUAL;
  const pricingLabel    = isAutoPricing ? 'Engine Auto-Rated' : 'Actuary Required';

  const verStatusLabel: Partial<Record<VersionStatus, string>> = {
    [VersionStatus.DRAFT]: 'Draft',
    [VersionStatus.SHARED]: 'Sent',
    [VersionStatus.SENT_TO_CLIENT]: 'Sent',
    [VersionStatus.SUBMITTED]: 'Sent',
    [VersionStatus.SELECTED]: 'Accepted',
    [VersionStatus.FROZEN]: 'Finalized',
    [VersionStatus.ARCHIVED]: 'Archived',
  };
  const verAccentClass: Partial<Record<VersionStatus, string>> = {
    [VersionStatus.FROZEN]: 'bg-emerald-50',
    [VersionStatus.SELECTED]: 'bg-indigo-50',
    [VersionStatus.SHARED]: 'bg-sky-50',
    [VersionStatus.DRAFT]: 'bg-slate-50',
    [VersionStatus.ARCHIVED]: 'bg-slate-50',
  };
  const verBorderClass: Partial<Record<VersionStatus, string>> = {
    [VersionStatus.FROZEN]: 'border-emerald-200',
    [VersionStatus.SELECTED]: 'border-indigo-200',
    [VersionStatus.SHARED]: 'border-sky-200',
    [VersionStatus.DRAFT]: 'border-border',
    [VersionStatus.ARCHIVED]: 'border-border',
  };

  // ── Pending actions: aggregate missing data across all tabs ────────────────
  type PendingAction = {
    tab: 'versions' | 'mph' | 'quote-info' | 'headcount' | 'census';
    tabLabel: string;
    title: string;
    description: string;
    ctaLabel: string;
    icon: React.ReactNode;
    onAction: () => void;
  };
  const pendingActions: PendingAction[] = [];

  if (!bundle.effectiveDate || !bundle.intermediaryType) {
    const fields: string[] = [];
    if (!bundle.effectiveDate)    fields.push('Effective Date');
    if (!bundle.intermediaryType) fields.push('Intermediary Type');
    pendingActions.push({
      tab: 'quote-info', tabLabel: 'QUOTE INFO',
      title: fields.length > 1 ? 'Complete Quote Info' : `Set ${fields[0]}`,
      description: 'Required to proceed with UW scoring and client submission',
      ctaLabel: 'Fill in',
      icon: <Pencil className="size-3.5 text-muted-foreground" />,
      onAction: () => onSwitchTab('quote-info', true),
    });
  }
  if (!bundle.mphProfile) {
    pendingActions.push({
      tab: 'mph', tabLabel: 'MPH',
      title: 'Complete MPH Profile',
      description: 'Workforce classification needed for appetite routing and UW path',
      ctaLabel: 'Fill Profile',
      icon: <ShieldUser className="size-3.5 text-muted-foreground" />,
      onAction: () => onSwitchTab('mph', true),
    });
  }
  const hcLives  = bundle.headcountData?.totalLives ?? 0;
  const hcGrades = (bundle.headcountData as any)?.grades ?? [];
  if (hcLives === 0 || hcGrades.length === 0) {
    const fields: string[] = [];
    if (hcLives === 0)         fields.push('Total Lives');
    if (hcGrades.length === 0) fields.push('Grade Bands');
    pendingActions.push({
      tab: 'headcount', tabLabel: 'HEADCOUNT',
      title: fields.length > 1 ? 'Complete Headcount Data' : `Set ${fields[0]}`,
      description: 'Population data required for risk assessment and premium computation',
      ctaLabel: 'Fill in',
      icon: <Users className="size-3.5 text-muted-foreground" />,
      onAction: () => onSwitchTab('headcount', true),
    });
  }
  const hasMembers = (bundle.members ?? []).length > 0;
  const firstDraftVersion = bundle.quoteVersions.find((v) => v.status === VersionStatus.DRAFT);
  if (bundle.quoteVersions.every((v) => v.status === VersionStatus.DRAFT)) {
    pendingActions.push({
      tab: 'versions', tabLabel: 'VERSIONS',
      title: 'Add a Plan',
      description: 'Attach a plan to the draft version to proceed with UW review and pricing',
      ctaLabel: 'Add plan',
      icon: <Plus className="size-3.5 text-muted-foreground" />,
      onAction: () => router.push(`/policy/quotes/${bundle.rfqId}/plans/new?versionId=${firstDraftVersion?.id ?? ''}`),
    });
  }

  return (
    <div className="flex flex-col gap-4">

      {/* ── Section 1: Requirements for Quote Handoff ───────────────────── */}
      {(() => {
        type HandoffStatus = 'complete' | 'in-progress' | 'open';
        const handoffGates: Array<{
          key: string;
          icon: React.FC<{ className?: string }>;
          title: string;
          status: HandoffStatus;
          destTab: 'quote-setup' | 'documents' | 'census' | 'versions' | 'negotiation';
          heroValue?: string;
          heroSub?: string;
          metrics: Array<{ label: string; value: string }>;
        }> = [
          {
            key: 'quote-setup',
            icon: Settings2,
            title: 'Quote Setup',
            status: step1Done ? 'complete' : (bundle.effectiveDate || bundle.schemeType || bundle.businessType) ? 'in-progress' : 'open',
            destTab: 'quote-setup',
            heroValue: bundle.employerName || undefined,
            heroSub: bundle.intermediaryType ? `${bundle.intermediaryType} · ${bundle.businessType ?? '—'}` : undefined,
            metrics: [
              { label: 'MPH', value: bundle.mphProfile ? 'Set' : 'Pending' },
              { label: 'Industry', value: bundle.mphProfile?.industry ?? '—' },
              { label: 'Headcount', value: lives > 0 ? lives.toLocaleString() : '—' },
            ],
          },
          {
            key: 'documents',
            icon: Clipboard,
            title: 'Documents',
            status: bundle.documents.length > 0 ? 'complete' : 'open',
            destTab: 'documents',
            heroValue: bundle.documents.length > 0 ? `${bundle.documents.length} uploaded` : undefined,
            metrics: [
              { label: 'Uploaded', value: `${bundle.documents.length}` },
              { label: 'Required', value: '—' },
            ],
          },
          {
            key: 'census',
            icon: FileSpreadsheet,
            title: 'Census',
            status: bundle.censusSummary ? (bundle.censusSummary.quality?.trafficLight === CensusQuality.G ? 'complete' : 'in-progress') : hasMembers ? 'in-progress' : 'open',
            destTab: 'census',
            heroValue: bundle.censusSummary ? `${bundle.censusSummary.totalLives.toLocaleString()} lives` : hasMembers ? `${bundle.members.length} members` : undefined,
            metrics: [
              { label: 'STP', value: (bundle.censusSummary as any)?.lanes?.stp?.toString() ?? '—' },
              { label: 'NSTP', value: (bundle.censusSummary as any)?.lanes?.nstp?.toString() ?? '—' },
              { label: 'Review', value: (bundle.censusSummary as any)?.lanes?.review?.toString() ?? '—' },
              { label: 'Repair', value: (bundle.censusSummary as any)?.lanes?.repair?.toString() ?? '—' },
            ],
          },
          {
            key: 'versions',
            icon: GitPullRequest,
            title: 'Versions',
            status: anyFrozen ? 'complete' : hasPlans ? 'in-progress' : 'open',
            destTab: 'versions',
            heroValue: featuredVersion ? `V${featuredVersion.versionNo}` : undefined,
            heroSub: featuredVersion ? (verStatusLabel[featuredVersion.status] ?? 'Draft') : undefined,
            metrics: [
              { label: 'Versions', value: `${bundle.quoteVersions.length}` },
              { label: 'Plans', value: `${bundle.plans.length}` },
              { label: 'Products', value: `${new Set(bundle.plans.map(p => p.productCode)).size}` },
            ],
          },
          {
            key: 'negotiation',
            icon: ArrowLeftRight,
            title: 'Negotiation',
            status: bundle.negotiationLog.length > 0 ? (isFinalized ? 'complete' : 'in-progress') : 'open',
            destTab: 'negotiation',
            heroValue: bundle.negotiationLog.length > 0 ? `${bundle.negotiationLog.length} round${bundle.negotiationLog.length !== 1 ? 's' : ''}` : undefined,
            metrics: [
              { label: 'Rounds', value: `${bundle.negotiationLog.length}` },
              { label: 'Discount', value: appliedDiscount != null ? `${appliedDiscount}%` : '—' },
            ],
          },
        ];

        const closedCount = handoffGates.filter(g => g.status === 'complete').length;
        const statusBadgeCls = (s: HandoffStatus) =>
          s === 'complete' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : s === 'in-progress' ? 'bg-amber-50 text-amber-700 border-amber-200'
          : 'bg-secondary text-muted-foreground border-border/40';
        const statusLabel = (s: HandoffStatus) =>
          s === 'complete' ? 'Complete' : s === 'in-progress' ? 'In Progress' : 'Open';
        const iconBgCls = (s: HandoffStatus) =>
          s === 'complete' ? 'bg-emerald-100 text-emerald-700'
          : s === 'in-progress' ? 'bg-amber-100 text-amber-700'
          : 'bg-secondary text-muted-foreground';

        return (
          <div className="flex flex-col gap-3">
            {/* Section header with progress */}
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-foreground">Requirements for Quote Handoff</p>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{closedCount} / {handoffGates.length} closed</span>
                <div className="flex items-center gap-1">
                  {handoffGates.map((g) => (
                    <div key={g.key} className={cn('h-1.5 w-4 rounded-full transition-colors',
                      g.status === 'complete' ? 'bg-emerald-500'
                      : g.status === 'in-progress' ? 'bg-amber-400'
                      : 'bg-border',
                    )} />
                  ))}
                </div>
              </div>
            </div>

            {/* Gate grid — 3 columns × 2 rows */}
            <div className="grid grid-cols-3 gap-3">
              {handoffGates.map((gate) => (
                <div
                  key={gate.key}
                  className="flex flex-col rounded-xl border border-border/40 bg-background overflow-hidden cursor-pointer hover:bg-muted/40 hover:border-border/70 transition-all"
                  onClick={() => onSwitchTab(gate.destTab)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') onSwitchTab(gate.destTab); }}
                >
                  {/* Header row */}
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                    <span className={cn('size-6 rounded-lg flex items-center justify-center shrink-0', iconBgCls(gate.status))}>
                      <gate.icon className="size-3.5" />
                    </span>
                    <p className={cn('text-xs font-semibold flex-1 min-w-0 truncate', gate.status === 'complete' ? 'text-foreground/70' : 'text-foreground')}>
                      {gate.title}
                    </p>
                    <span className={cn('text-[9px] font-semibold px-1.5 py-0.5 rounded-full border shrink-0', statusBadgeCls(gate.status))}>
                      {statusLabel(gate.status)}
                    </span>
                    <ChevronRight className="size-3.5 text-muted-foreground shrink-0 ml-0.5" />
                  </div>

                  {/* Body — hero value */}
                  {gate.heroValue && (
                    <div className="border-t border-border/20 px-3.5 pt-2.5 pb-2.5 flex flex-col gap-0.5">
                      <p className="text-sm font-semibold text-foreground leading-snug">{gate.heroValue}</p>
                      {gate.heroSub && <p className="text-[11px] text-muted-foreground">{gate.heroSub}</p>}
                    </div>
                  )}

                  {/* Metrics footer */}
                  <div className="border-t border-border/20 mt-auto">
                    <div className="flex divide-x divide-border/40">
                      {gate.metrics.map((m, i) => (
                        <div key={i} className="flex-1 px-2.5 py-2 text-center">
                          <p className="text-[10px] text-muted-foreground">{m.label}</p>
                          <p className="text-xs font-semibold text-foreground">{m.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* ── Section 2: Featured Version ─────────────────────────────────── */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">Active Version</h3>
          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1.5 px-2 text-muted-foreground" onClick={() => onSwitchTab('versions')}>
            All Versions <ArrowRight className="size-3" />
          </Button>
        </div>
        {!featuredVersion ? (
          <div className="rounded-xl border border-dashed border-border/40 bg-muted/10 p-10 flex flex-col items-center gap-2 text-center">
            <GitPullRequest className="size-7 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">No version yet — create the first version</p>
          </div>
        ) : (() => {
          const vVersionPlans = bundle.plans.filter((p) => p.quoteVersionId === featuredVersion.id);
          const vPriceRun = bundle.actuaryPricing?.byVersion?.[featuredVersion.id] ?? null;
          const fclOverride = featuredVersion.fclPatternOverride;
          const fclDefault = bundle.fclPolicy.quoteDefault;
          const fclLabel = fclOverride
            ? fclOverride
            : `Inherit (${fclDefault === 'NONE' ? 'None — all to reinsurer' : fclDefault})`;
          return (
            <div className="w-72">
              <VersionOverviewCard
                version={featuredVersion}
                rfqId={bundle.rfqId}
                isActive
                versionPlans={vVersionPlans}
                priceRun={vPriceRun ? {
                  finalPremiumInclGst: vPriceRun.finalPremiumInclGst,
                  perLifePremium: vPriceRun.perLifePremium,
                  breakEvenFloor: vPriceRun.breakEvenFloor,
                  lives: vPriceRun.lives,
                } : undefined}
                fclLabel={fclLabel}
                bufferPct={bundle.mphAppetite?.maxDiscountPct ?? 0}
                isCreating={false}
                onOpen={() => router.push(`/policy/quotes/${bundle.rfqId}/${featuredVersion.id}`)}
                onDuplicate={() => {
                  const copy = duplicateVersion(bundle, updateBundle, featuredVersion);
                  router.push(`/policy/quotes/${bundle.rfqId}/${copy.id}`);
                }}
                onDelete={() => deleteVersion(bundle, updateBundle, featuredVersion.id)}
              />
            </div>
          );
        })()}
      </div>

    </div>
  );
}

// ─── AuditLogTab ────────────────────────────────────────────────────────────────────────────

type RfqAuditEventKind = 'RFQ' | 'VERSION' | 'NEGOTIATION' | 'DOCUMENT';

interface RfqAuditEvent {
  id: string;
  kind: RfqAuditEventKind;
  by: string;
  at: string;
  employerName?: string;
  rfqBusinessType?: string;
  rfqSchemeType?: string;
  versionNo?: number;
  versionName?: string;
  versionNote?: string;
  versionStatus?: VersionStatus;
  versionAction?: string;
  roundNo?: number;
  negotiationParty?: string;
  negotiationKind?: string;
  askDiscountPct?: number;
  negotiationNote?: string;
  docName?: string;
  docType?: string;
  docSource?: string;
  docStatus?: string;
}

const VER_PIPELINE_FOR_AUDIT: VersionStatus[] = [
  VersionStatus.DRAFT,
  VersionStatus.UW_REFERRED,
  VersionStatus.EVALUATED,
  VersionStatus.PRICING_REQUESTED,
  VersionStatus.RATED,
  VersionStatus.SUBMITTED,
  VersionStatus.SHARED,
  VersionStatus.SENT_TO_CLIENT,
  VersionStatus.SELECTED,
  VersionStatus.FROZEN,
];

const VER_EVENT_LABEL: Partial<Record<VersionStatus, string>> = {
  [VersionStatus.DRAFT]:             'Draft created',
  [VersionStatus.UW_REFERRED]:       'Referred to underwriter',
  [VersionStatus.EVALUATED]:         'UW response received',
  [VersionStatus.PRICING_REQUESTED]: 'Pricing requested from actuary',
  [VersionStatus.RATED]:             'Actuary rating complete',
  [VersionStatus.SUBMITTED]:         'Quote submitted',
  [VersionStatus.SHARED]:            'Quote shared internally',
  [VersionStatus.SENT_TO_CLIENT]:    'Sent to client',
  [VersionStatus.SELECTED]:          'Client selected version',
  [VersionStatus.FROZEN]:            'Version frozen',
  [VersionStatus.WITHDRAWN]:         'Version withdrawn',
  [VersionStatus.ARCHIVED]:          'Version archived',
};

function deriveRfqAuditEvents(bundle: import('@/lib/types').RfqBundle): RfqAuditEvent[] {
  const events: RfqAuditEvent[] = [];
  const owner = bundle.salesOwner?.name ?? 'System';
  const DAY = 86_400_000;

  events.push({
    id: 'rfq-created',
    kind: 'RFQ',
    by: owner,
    at: bundle.createdAt,
    employerName: bundle.employerName,
    rfqBusinessType: bundle.businessType,
    rfqSchemeType: bundle.schemeType,
  });

  for (const v of (bundle.quoteVersions ?? [])) {
    const isTerminal = v.status === VersionStatus.WITHDRAWN || v.status === VersionStatus.ARCHIVED;
    const pipelineIdx = VER_PIPELINE_FOR_AUDIT.indexOf(v.status);

    if (isTerminal) {
      events.push({ id: `ver-${v.id}-DRAFT`, kind: 'VERSION', by: owner,
        at: new Date(new Date(v.createdAt).getTime() - 2 * DAY).toISOString(),
        versionNo: v.versionNo, versionName: v.name,
        versionStatus: VersionStatus.DRAFT, versionAction: VER_EVENT_LABEL[VersionStatus.DRAFT] });
      events.push({ id: `ver-${v.id}-${v.status}`, kind: 'VERSION', by: owner,
        at: v.createdAt, versionNo: v.versionNo, versionName: v.name,
        versionNote: v.note ?? undefined, versionStatus: v.status, versionAction: VER_EVENT_LABEL[v.status] });
    } else if (pipelineIdx >= 0) {
      for (let i = 0; i <= pipelineIdx; i++) {
        const st = VER_PIPELINE_FOR_AUDIT[i];
        const daysBack = (pipelineIdx - i) * 2;
        const ts = new Date(new Date(v.createdAt).getTime() - daysBack * DAY).toISOString();
        events.push({
          id: `ver-${v.id}-${st}`, kind: 'VERSION', by: owner, at: ts,
          versionNo: v.versionNo, versionName: v.name,
          versionNote: st === v.status ? (v.note ?? undefined) : undefined,
          versionStatus: st, versionAction: VER_EVENT_LABEL[st],
        });
      }
    } else {
      events.push({ id: `ver-${v.id}`, kind: 'VERSION', by: owner, at: v.createdAt,
        versionNo: v.versionNo, versionName: v.name, versionNote: v.note ?? undefined,
        versionStatus: v.status, versionAction: VER_EVENT_LABEL[v.status] });
    }
  }

  for (const r of (bundle.negotiationLog ?? [])) {
    events.push({ id: `neg-${r.roundNo}`, kind: 'NEGOTIATION', by: r.by, at: r.at,
      roundNo: r.roundNo, negotiationParty: r.party, negotiationKind: r.kind,
      askDiscountPct: r.askDiscountPct, negotiationNote: r.note ?? undefined });
  }

  for (const d of (bundle.documents ?? [])) {
    events.push({ id: `doc-${d.documentId}`, kind: 'DOCUMENT', by: owner, at: d.uploadedAt,
      docName: d.name, docType: d.type, docSource: d.source, docStatus: d.status });
  }

  const kindOrder: Record<RfqAuditEventKind, number> = { RFQ: 0, VERSION: 1, NEGOTIATION: 2, DOCUMENT: 3 };
  return events.sort((a, b) => {
    const td = new Date(b.at).getTime() - new Date(a.at).getTime();
    return td !== 0 ? td : kindOrder[b.kind] - kindOrder[a.kind];
  });
}

// ── Version status colour maps ──────────────────────────────────────────────────────────────────
const AUDIT_VER_NUM_BG: Partial<Record<VersionStatus, string>> = {
  [VersionStatus.DRAFT]:             'bg-slate-50 border-r border-slate-100',
  [VersionStatus.UW_REFERRED]:       'bg-amber-50 border-r border-amber-100',
  [VersionStatus.EVALUATED]:         'bg-blue-50 border-r border-blue-100',
  [VersionStatus.PRICING_REQUESTED]: 'bg-amber-50 border-r border-amber-100',
  [VersionStatus.RATED]:             'bg-blue-50 border-r border-blue-100',
  [VersionStatus.SUBMITTED]:         'bg-blue-50 border-r border-blue-100',
  [VersionStatus.SHARED]:            'bg-blue-50 border-r border-blue-100',
  [VersionStatus.SENT_TO_CLIENT]:    'bg-blue-50 border-r border-blue-100',
  [VersionStatus.SELECTED]:          'bg-emerald-50 border-r border-emerald-100',
  [VersionStatus.FROZEN]:            'bg-emerald-50 border-r border-emerald-100',
  [VersionStatus.WITHDRAWN]:         'bg-rose-50 border-r border-rose-100',
  [VersionStatus.ARCHIVED]:          'bg-slate-50 border-r border-slate-100',
};
const AUDIT_VER_NUM_TEXT: Partial<Record<VersionStatus, string>> = {
  [VersionStatus.DRAFT]:             'text-slate-300',
  [VersionStatus.UW_REFERRED]:       'text-amber-300',
  [VersionStatus.EVALUATED]:         'text-blue-300',
  [VersionStatus.PRICING_REQUESTED]: 'text-amber-300',
  [VersionStatus.RATED]:             'text-blue-300',
  [VersionStatus.SUBMITTED]:         'text-blue-300',
  [VersionStatus.SHARED]:            'text-blue-300',
  [VersionStatus.SENT_TO_CLIENT]:    'text-blue-300',
  [VersionStatus.SELECTED]:          'text-emerald-400',
  [VersionStatus.FROZEN]:            'text-emerald-400',
  [VersionStatus.WITHDRAWN]:         'text-rose-300',
  [VersionStatus.ARCHIVED]:          'text-slate-300',
};
const AUDIT_VER_BADGE: Partial<Record<VersionStatus, string>> = {
  [VersionStatus.DRAFT]:             'bg-slate-100 border-slate-200 text-slate-600',
  [VersionStatus.UW_REFERRED]:       'bg-amber-50 border-amber-200 text-amber-700',
  [VersionStatus.EVALUATED]:         'bg-blue-50 border-blue-200 text-blue-700',
  [VersionStatus.PRICING_REQUESTED]: 'bg-amber-50 border-amber-200 text-amber-700',
  [VersionStatus.RATED]:             'bg-blue-50 border-blue-200 text-blue-700',
  [VersionStatus.SUBMITTED]:         'bg-blue-50 border-blue-200 text-blue-700',
  [VersionStatus.SHARED]:            'bg-blue-50 border-blue-200 text-blue-700',
  [VersionStatus.SENT_TO_CLIENT]:    'bg-blue-50 border-blue-200 text-blue-700',
  [VersionStatus.SELECTED]:          'bg-emerald-50 border-emerald-200 text-emerald-700',
  [VersionStatus.FROZEN]:            'bg-emerald-50 border-emerald-200 text-emerald-700',
  [VersionStatus.WITHDRAWN]:         'bg-rose-50 border-rose-200 text-rose-700',
  [VersionStatus.ARCHIVED]:          'bg-slate-100 border-slate-200 text-slate-500',
};

function AuditLogTab() {
  const { bundle } = useRfqBundle();
  if (!bundle) return null;

  const [filter, setFilter] = useState<'ALL' | RfqAuditEventKind>('ALL');

  const allEvents = deriveRfqAuditEvents(bundle);
  const events    = filter === 'ALL' ? allEvents : allEvents.filter((e) => e.kind === filter);

  const relTime = (iso: string) => {
    const d = Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000);
    if (d === 0) return 'Today';
    if (d === 1) return 'Yesterday';
    if (d < 30)  return `${d}d ago`;
    if (d < 365) return `${Math.round(d / 30)}mo ago`;
    return `${Math.round(d / 365)}y ago`;
  };

  const grouped = events.reduce<{ label: string; month: string; year: string; events: RfqAuditEvent[] }[]>((acc, evt) => {
    const d = new Date(evt.at);
    const label = d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const month = d.toLocaleDateString('en-GB', { month: 'long' }).toUpperCase();
    const year  = String(d.getFullYear());
    const last  = acc[acc.length - 1];
    if (last && last.label === label) last.events.push(evt);
    else acc.push({ label, month, year, events: [evt] });
    return acc;
  }, []);

  const counts = allEvents.reduce<Record<RfqAuditEventKind, number>>(
    (acc, e) => { acc[e.kind] = (acc[e.kind] ?? 0) + 1; return acc; },
    { RFQ: 0, VERSION: 0, NEGOTIATION: 0, DOCUMENT: 0 },
  );

  const FILTER_OPTS: { key: 'ALL' | RfqAuditEventKind; label: string; icon: React.ReactNode; count?: number }[] = [
    { key: 'ALL',         label: 'All',         icon: <Clock className="size-3.5" /> },
    { key: 'RFQ',         label: 'RFQ',         icon: <Briefcase className="size-3.5" />, count: counts.RFQ },
    { key: 'VERSION',     label: 'Versions',    icon: <Tag className="size-3.5" />,       count: counts.VERSION },
    { key: 'NEGOTIATION', label: 'Negotiation', icon: <ArrowLeftRight className="size-3.5" />, count: counts.NEGOTIATION },
    { key: 'DOCUMENT',    label: 'Documents',   icon: <FileText className="size-3.5" />,  count: counts.DOCUMENT },
  ];

  // ── Shared sub-components ───────────────────────────────────────────────────────────────────

  function ByBadge({ name }: { name: string }) {
    return (
      <span className="inline-flex items-center gap-1 w-fit rounded-full bg-muted border border-border/40 px-2 py-0.5 text-[10px] text-muted-foreground shrink-0">
        <User className="size-2.5 shrink-0" /> {name}
      </span>
    );
  }

  // Standard card shell: left fixed col + content area
  function CardShell({ leftCol, children }: { leftCol: React.ReactNode; children: React.ReactNode }) {
    return (
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex">
          {leftCol}
          <div className="flex-1 min-w-0 px-3 py-2.5 flex flex-col gap-1">
            {children}
          </div>
        </div>
      </div>
    );
  }

  function CardHeader({ label, time }: { label: React.ReactNode; time: string }) {
    return (
      <div className="flex items-start justify-between gap-2">
        <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground leading-tight">{label}</span>
        <span className="text-[10px] text-muted-foreground shrink-0 tabular-nums">{relTime(time)}</span>
      </div>
    );
  }

  function CardFooter({ by }: { by: string }) {
    return (
      <div className="flex justify-end mt-0.5">
        <ByBadge name={by} />
      </div>
    );
  }

  // ── Event cards ────────────────────────────────────────────────────────────────────────────────

  function RfqCard({ evt }: { evt: RfqAuditEvent }) {
    return (
      <CardShell leftCol={
        <div className="w-14 shrink-0 flex items-center justify-center bg-emerald-50 border-r border-emerald-100">
          <Briefcase className="size-4 text-emerald-600" />
        </div>
      }>
        <CardHeader label={<span className="text-emerald-600">Deal Opened</span>} time={evt.at} />
        <p className="text-[13px] font-bold text-foreground leading-tight">{evt.employerName}</p>
        <div className="flex items-center gap-1.5 flex-wrap">
          {evt.rfqBusinessType && (
            <span className="inline-flex items-center w-fit rounded-full bg-muted border border-border/40 px-2 py-0.5 text-[10px] text-muted-foreground">
              {evt.rfqBusinessType}
            </span>
          )}
          {evt.rfqSchemeType && (
            <span className="inline-flex items-center w-fit rounded-full bg-muted border border-border/40 px-2 py-0.5 text-[10px] text-muted-foreground">
              {evt.rfqSchemeType.replace(/_/g, ' ')}
            </span>
          )}
        </div>
        <CardFooter by={evt.by} />
      </CardShell>
    );
  }

  function VersionCard({ evt }: { evt: RfqAuditEvent }) {
    const st = evt.versionStatus;
    return (
      <CardShell leftCol={
        <div className={cn('w-14 shrink-0 flex items-center justify-center py-2.5',
          (st && AUDIT_VER_NUM_BG[st]) ?? 'bg-slate-50 border-r border-slate-100'
        )}>
          <span className={cn('text-xl font-black tabular-nums leading-none select-none',
            (st && AUDIT_VER_NUM_TEXT[st]) ?? 'text-slate-200'
          )}>
            V{evt.versionNo}
          </span>
        </div>
      }>
        <CardHeader label={evt.versionAction ?? 'Version event'} time={evt.at} />
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-[12px] font-semibold text-foreground leading-tight">{evt.versionName}</p>
          {st && (
            <span className={cn('inline-flex items-center w-fit rounded border px-1.5 py-0.5 text-[10px] font-semibold',
              AUDIT_VER_BADGE[st] ?? 'bg-slate-100 border-slate-200 text-slate-600'
            )}>
              {st.replace(/_/g, ' ')}
            </span>
          )}
        </div>
        {evt.versionNote && (
          <p className="text-[11px] text-muted-foreground italic line-clamp-1 leading-snug">{evt.versionNote}</p>
        )}
        <CardFooter by={evt.by} />
      </CardShell>
    );
  }

  function NegotiationCard({ evt }: { evt: RfqAuditEvent }) {
    const isAccept = evt.negotiationKind === 'ACCEPT';
    const kindCls  = isAccept
      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
      : 'bg-amber-50 border-amber-200 text-amber-700';
    const leftBg = isAccept
      ? 'bg-emerald-50 border-r border-emerald-100'
      : 'bg-muted/30 border-r border-border/40';
    const numCls = isAccept ? 'text-emerald-600' : 'text-muted-foreground';

    return (
      <CardShell leftCol={
        <div className={cn('w-14 shrink-0 flex flex-col items-center justify-center py-2.5', leftBg)}>
          {evt.askDiscountPct !== undefined ? (
            <>
              <span className={cn('text-xl font-black tabular-nums leading-none', numCls)}>
                {evt.askDiscountPct}%
              </span>
              <span className="text-[8px] font-semibold uppercase tracking-widest text-muted-foreground mt-0.5">disc</span>
            </>
          ) : (
            <ArrowLeftRight className="size-4 text-muted-foreground/40" />
          )}
        </div>
      }>
        <CardHeader label={`Negotiation · Round ${evt.roundNo}`} time={evt.at} />
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={cn('inline-flex items-center w-fit rounded-full border px-2 py-0.5 text-[10px] font-semibold', kindCls)}>
            {isAccept ? 'Accepted' : 'Counter Offer'}
          </span>
        </div>
        {evt.negotiationNote && (
          <p className="text-[11px] text-muted-foreground italic leading-snug line-clamp-2">
            &ldquo;{evt.negotiationNote}&rdquo;
          </p>
        )}
        <CardFooter by={evt.by} />
      </CardShell>
    );
  }

  function DocumentCard({ evt }: { evt: RfqAuditEvent }) {
    const isUpload = evt.docSource === 'upload';
    return (
      <CardShell leftCol={
        <div className="w-14 shrink-0 flex items-center justify-center bg-muted/20 border-r border-border/40">
          <FileText className="size-4 text-muted-foreground/50" />
        </div>
      }>
        <CardHeader label="Document" time={evt.at} />
        <p className="text-[12px] font-semibold text-foreground leading-tight truncate">{evt.docName}</p>
        <div className="flex items-center gap-1.5 flex-wrap">
          {evt.docType && (
            <span className="inline-flex items-center w-fit rounded bg-muted border border-border/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {evt.docType.replace(/_/g, ' ')}
            </span>
          )}
          <span className="inline-flex items-center gap-1 w-fit text-[10px] text-muted-foreground">
            {isUpload ? <><Upload className="size-2.5" /> Uploaded</> : <><Cpu className="size-2.5" /> Generated</>}
          </span>
        </div>
        <CardFooter by={evt.by} />
      </CardShell>
    );
  }

  function EventCard({ evt }: { evt: RfqAuditEvent }) {
    if (evt.kind === 'RFQ')         return <RfqCard evt={evt} />;
    if (evt.kind === 'VERSION')     return <VersionCard evt={evt} />;
    if (evt.kind === 'NEGOTIATION') return <NegotiationCard evt={evt} />;
    return <DocumentCard evt={evt} />;
  }

  return (
    <div className="flex flex-col gap-4">

      {/* ── Title row ── */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Audit Log</h3>
        <span className="text-xs text-muted-foreground tabular-nums">{allEvents.length} events</span>
      </div>

      <div className="flex gap-5 items-start">

        {/* ── Filter sidebar (sticky) ─── */}
        <div className="w-36 shrink-0 flex flex-col gap-0.5 sticky top-0">
          {FILTER_OPTS.map(({ key, label, icon, count }) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={cn(
                  'flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-left gap-2',
                  active
                    ? 'bg-muted/80 text-foreground'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={cn(
                    'flex size-5 items-center justify-center rounded-md shrink-0',
                    active ? 'bg-background text-foreground' : 'bg-muted/60 text-muted-foreground',
                  )}>
                    {icon}
                  </span>
                  <span className="truncate">{label}</span>
                </div>
                <span className={cn(
                  'text-[10px] rounded-full px-1.5 py-0.5 shrink-0 tabular-nums',
                  active ? 'bg-background text-foreground font-semibold' : 'bg-muted/60 text-muted-foreground',
                )}>
                  {count ?? allEvents.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* ── Timeline feed ─── */}
        <div className="flex-1 min-w-0 flex flex-col gap-8">
          {events.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <Clock className="size-7 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No events match this filter.</p>
            </div>
          ) : (
            grouped.map(({ label, month, year, events: grpEvts }) => (
              <div key={label}>

                {/* Month header */}
                <div className="flex items-baseline gap-2 mb-5">
                  <span className="text-base font-bold tracking-tight text-foreground">{month}</span>
                  <span className="text-sm font-normal text-muted-foreground">{year}</span>
                  <div className="flex-1 h-px bg-border/30 self-center ml-1" />
                  <span className="text-[10px] text-muted-foreground/50 tabular-nums">{grpEvts.length}</span>
                </div>

                {/* Events with timeline */}
                <div className="relative">
                  {/* Vertical timeline line — runs between first and last dot */}
                  <div className="absolute left-[84px] top-3 bottom-3 w-px"
                    style={{ background: 'repeating-linear-gradient(to bottom, transparent 0px, transparent 3px, rgb(203 213 225 / 0.6) 3px, rgb(203 213 225 / 0.6) 7px)' }}
                  />

                  <div className="flex flex-col gap-2.5">
                    {grpEvts.map((evt) => (
                      <div key={evt.id} className="flex items-start gap-3">
                        {/* Date label — w-16 right-aligned */}
                        <div className="w-16 shrink-0 text-right pt-[11px]">
                          <span className="text-[10px] text-muted-foreground/70 leading-none tabular-nums">
                            {new Date(evt.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                          </span>
                        </div>
                        {/* Dot on the line — w-4 centered */}
                        <div className="shrink-0 w-4 flex items-center justify-center pt-[9px] relative z-10">
                          <div className="size-2.5 rounded-full bg-background ring-[1.5px] ring-border/70 shadow-sm" />
                        </div>
                        {/* Card */}
                        <div className="flex-1 min-w-0">
                          <EventCard evt={evt} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            ))
          )}
        </div>

      </div>
    </div>
  );
}

// ─── Inner page (needs bundle context) ────────────────────────────────────────

function Rfq2DetailInner() {
  const { bundle, updateBundle } = useRfqBundle();
  // Version cards and the compare table read the version-detail session cache, so edits
  // made on a version detail page have to invalidate this page too.
  useVersionCacheSync();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [showAllVersions, setShowAllVersions] = useState(false);
  const [creatingVersion, setCreatingVersion] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | undefined>(undefined);
  const [selectedFrozenVersionId, setSelectedFrozenVersionId] = useState<string | undefined>(undefined);
  const [handoffModalOpen, setHandoffModalOpen] = useState(false);
  const [acceptanceLetterUploaded, setAcceptanceLetterUploaded] = useState(false);
  const [editVersionName, setEditVersionName] = useState<string | null>(null);
  const [editVersionNote, setEditVersionNote] = useState<string | null>(null);
  const [quickAddingPlan, setQuickAddingPlan] = useState<string | null>(null); // group key being quick-added
  const [showCompare, setShowCompare] = useState(() => searchParams.get('compare') === '1');
  const [qsSection, setQsSection] = useState<'client' | 'intermediary' | 'policy'>('client');
  const [pendingEditTab, setPendingEditTab] = useState<string | null>(null);
  const censusModeState = useCensusStatusState(bundle?.rfqId ?? '');
  const setInsertAfter = useBreadcrumbStore((s) => s.setInsertAfter);
  const clearInsertAfter = useBreadcrumbStore((s) => s.clearInsertAfter);
  const setLabel = useBreadcrumbStore((s) => s.setLabel);

  type MiddleTab = 'deal-summary' | 'versions' | 'negotiation' | 'census' | 'documents' | 'audit' | 'history' | 'notes' | 'quote-setup' | 'frozen-versions';
  const VALID_TABS = new Set<string>(['deal-summary', 'versions', 'negotiation', 'census', 'documents', 'history', 'notes', 'quote-setup', 'frozen-versions']);
  const tabParam = searchParams.get('tab') ?? '';
  const middleTab: MiddleTab = VALID_TABS.has(tabParam) ? (tabParam as MiddleTab) : 'deal-summary';
  const setMiddleTab = (tab: MiddleTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', tab);
    router.replace(`?${params.toString()}`, { scroll: false });
    // Reset version selection so Versions tab always opens the grid
    if (tab === 'versions') {
      setSelectedVersionId(undefined);
      setShowCompare(false);
    }
  };

  if (!bundle) return null;

  const {
    rfqId,
    employerName,
    statusStage,
    schemeType,
    lob,
    businessType,
    effectiveDate,
    brokerName,
    channel,
    salesOwner,
    quoteVersions,
    activeVersionId,
    plans,
    members,
    documents,
    industry,
    quoteSegment,
    mphAppetite,
    fclPolicy,
    censusSummary,
    claimsExperience,
  } = bundle;

  // Keep quote-setup tab status aligned with seeded RFQ data.
  // Missing fields are hydrated synchronously so the sidebar shows status on first paint.
  const _hydrateKey = `${rfqId}|${bundle.intermediaryType}|${bundle.salesOwner?.name}|${bundle.brokerName}|${bundle.lob}|${bundle.schemeType}|${bundle.participationType}|${bundle.effectiveDate}|${(bundle as RfqBundle & { servicingRmName?: string }).servicingRmName}|${(bundle as RfqBundle & { productName?: string }).productName}`;
  React.useMemo(() => {
    const seeded = bundle as RfqBundle & { servicingRmName?: string; productName?: string };
    const chain: 'direct' | 'intermediated' | null =
      seeded.intermediaryType
        ? (seeded.intermediaryType === IntermediaryType.DIRECT ? 'direct' : 'intermediated')
        : null;
    hydrateQuoteSetupMissing(rfqId, {
      chain,
      salesPerson: seeded.salesOwner?.name ?? '',
      servicingRm: seeded.servicingRmName ?? '',
      intSearch: chain === 'intermediated' ? (seeded.brokerName ?? '') : '',
      intType: chain === 'intermediated' ? intermediaryTypeLabel(seeded.intermediaryType, seeded.brokerName) : '',
      productName: seeded.productName ?? (seeded.lob ? String(seeded.lob) : ''),
      schemeType: seeded.schemeType ? String(seeded.schemeType) : '',
      participationType: seeded.participationType ? String(seeded.participationType) : '',
      psd: seeded.effectiveDate ?? '',
      mphLinked: !!seeded.employerName && QUOTE_PARTY_REGISTRY.some(p => p.companyName === seeded.employerName),
      industryFilled: !!(seeded.mphProfile?.industry && (seeded.mphProfile?.lives ?? 0) > 0),
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [_hydrateKey]);

  // Profitability map
  const profitability = computeVersionProfitability(bundle);

  /**
   * Price a version from the live formula — (Avg SI × Lives × blended rate ‰) / 1000 per
   * group, summed. Every premium on this page goes through here so the versions list, the
   * compare table and the version detail page can't quote different numbers, and so an edit
   * to a group's lives or Avg SI shows up immediately.
   */
  function priceVersionLive(version: QuoteVersion): VersionPricing {
    const vPlans = plans.filter((p) => p.quoteVersionId === version.id);
    const rateCards = bundle!.actuaryPricing?.rateCards?.[version.id] ?? null;
    const alloc: Record<string, string> = bundle!.gradeAllocations?.[version.id] ?? {};
    const groups = resolveVersionGroups(rfqId, version.id, {
      members,
      grades: bundle!.headcountData?.grades,
      totalLives: bundle!.headcountData?.totalLives ?? censusSummary?.totalLives,
      allocationKeys: Object.keys(alloc),
    }).map((g) => {
      const planId = alloc[g.key];
      const plan = planId
        ? (vPlans.find((p) => p.planId === planId) ?? null)
        : (vPlans.length === 1 ? vPlans[0] : null);
      return { ...g, plan };
    });
    const allocated = priceVersion(groups, rateCards);
    if (allocated.rows.length > 0) return allocated;
    // Allocation didn't resolve — rate the plans on their own headcount instead of zero.
    return pricePlans(vPlans, blendedGroupAverages(groups), rateCards);
  }

  const activeVersion =
    quoteVersions.find((v) => v.id === activeVersionId) ?? quoteVersions[0];

  // Version groups for tiered display
  const isTerminalVer = (s: VersionStatus) =>
    s === VersionStatus.ARCHIVED || s === VersionStatus.WITHDRAWN;
  const ACTIVE_VER_STATUSES = [
    VersionStatus.EVALUATED,
    VersionStatus.RATED,
    VersionStatus.SUBMITTED,
    VersionStatus.SHARED,
    VersionStatus.SENT_TO_CLIENT,
    VersionStatus.SELECTED,
    VersionStatus.FROZEN,
  ];
  const featuredVersion = activeVersion ?? undefined;
  const selectedVersion = selectedVersionId ? (quoteVersions.find((v) => v.id === selectedVersionId) ?? null) : null;
  const otherActiveVersions = quoteVersions.filter(
    (v) => v.id !== activeVersionId && ACTIVE_VER_STATUSES.includes(v.status),
  );
  const draftVersions = quoteVersions.filter(
    (v) => v.id !== activeVersionId && v.status === VersionStatus.DRAFT,
  );
  const terminalVersions = quoteVersions.filter((v) => isTerminalVer(v.status));
  const statusBanner = featuredVersion ? getRfqStatusBanner(featuredVersion) : null;
  const SBIcon = statusBanner?.Icon ?? null;

  const isCensusComplete = (() => {
    const fromRegistry = computeCensusStatus(censusModeState);
    if (fromRegistry) return fromRegistry === 'ok';
    const hasMembers = (bundle?.members ?? []).length > 0;
    const hasLives = (bundle?.censusSummary?.totalLives ?? 0) > 0;
    const hasHeadcount = (bundle?.headcountData?.totalLives ?? 0) > 0;
    if (hasMembers && bundle?.censusSummary?.quality?.trafficLight === CensusQuality.G) return true;
    if (hasHeadcount) return true;
    return hasLives;
  })();

  const handleCreateVersion = async () => {
    setCreatingVersion(true);
    try {
      const newVersion = await createQuoteVersion(rfqId);
      updateBundle({ quoteVersions: [...quoteVersions, newVersion] });
    } catch (err) { console.error('createVersion failed', err); }
    setCreatingVersion(false);
  };

  const handleDuplicateVersion = (source: QuoteVersion) => duplicateVersion(bundle, updateBundle, source);
  const handleDeleteVersion = (versionId: string) => deleteVersion(bundle, updateBundle, versionId);

  const saveVersionMeta = (vId: string, name: string, note: string) => {
    const trimmedName = name.trim();
    const trimmedNote = note.trim();
    updateBundle({
      quoteVersions: quoteVersions.map((v) =>
        v.id === vId
          ? { ...v, name: trimmedName || v.name, note: trimmedNote || undefined }
          : v,
      ),
    });
  };

  const quickAddPlan = async (groupKey: string, groupName: string, versionId: string, templateId: string) => {
    const TEMPLATE_MAP: Record<string, { name: string; sumAssuredBasis: SumAssuredBasis; extra?: Partial<import('@/lib/types').Plan> }> = {
      GTL_FLAT:       { name: 'Flat Cover',       sumAssuredBasis: SumAssuredBasis.FLAT,            extra: { flatSi: 500000 } },
      GTL_SALARY_MULT:{ name: 'Salary Multiple',  sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, extra: { salaryMultiple: 3 } },
      GTL_GRADE_SLAB: { name: 'Grade Slab Cover', sumAssuredBasis: SumAssuredBasis.GRADE_SLAB,       extra: {} },
    };
    const tmpl = TEMPLATE_MAP[templateId];
    if (!tmpl) return;
    setQuickAddingPlan(groupKey);
    try {
      const newPlan = await createPlan(rfqId, {
        name: `${groupName} — ${tmpl.name}`,
        quoteVersionId: versionId,
        sumAssuredBasis: tmpl.sumAssuredBasis,
        coverPattern: CoverPattern.LEVEL,
        benefits: [],
        excludedClauses: [],
        handoffStatus: PlanHandoffStatus.DRAFT,
        completeness: 0,
        ...tmpl.extra,
      });
      updateBundle({
        plans: [...plans, newPlan],
        gradeAllocations: {
          ...(bundle.gradeAllocations ?? {}),
          [versionId]: {
            ...(bundle.gradeAllocations?.[versionId] ?? {}),
            [groupKey]: newPlan.planId,
          },
        },
      });
    } finally {
      setQuickAddingPlan(null);
    }
  };

  // Enrich BreadcrumbBar with employer name for the rfqId segment
  useEffect(() => {
    setLabel(rfqId, `${rfqId.toUpperCase()}${employerName ? ` · ${employerName}` : ''}`);
  }, [rfqId, employerName, setLabel]);

  // Inject selected version name into breadcrumb
  useEffect(() => {
    if (middleTab === 'versions' && selectedVersion) {
      setInsertAfter(rfqId, { label: selectedVersion.name, href: `/policy/quotes/${rfqId}?tab=versions` });
    } else {
      clearInsertAfter(rfqId);
    }
  }, [selectedVersion, middleTab, rfqId, setInsertAfter, clearInsertAfter]);

  // Middle tab button group config
  const MIDDLE_TABS: { key: typeof middleTab; label: string; icon?: React.FC<{ className?: string }>; description?: string }[] = [
    { key: 'deal-summary',      label: 'Overview',          icon: LayoutDashboard },
    { key: 'quote-setup',        label: 'Quote Setup',       icon: Settings2,       description: 'Deal configuration'     },
    { key: 'census',            label: 'Census',            icon: FileSpreadsheet, description: 'Member data'             },
    { key: 'versions',          label: 'Versions',          icon: GitPullRequest,  description: 'Rates & revisions'       },
    { key: 'negotiation',       label: 'Negotiation',       icon: ArrowLeftRight,  description: 'Broker counters'         },
    { key: 'documents',         label: 'Documents',         icon: Clipboard,       description: 'Supporting docs'         },
    { key: 'history',           label: 'History',           icon: History                                                         },
    { key: 'notes',             label: 'Notes',             icon: NotebookPen                                                     },
    { key: 'frozen-versions',   label: 'Quote Package',   icon: Lock                                                            },
    // { key: 'audit', label: 'Audit Log' }, // hidden — unhide when ready
  ];

  // Tab completion status — 'ok' = filled, 'warn' = expected but missing, undefined = optional/info
  const qsState = useQuoteSetupState(rfqId);
  const censusState = useCensusStatusState(rfqId);
  const censusStatus: 'ok' | 'warn' | undefined = (() => {
    // First check module-level census registry (tracks UI interaction)
    const fromRegistry = computeCensusStatus(censusState);
    if (fromRegistry) return fromRegistry;
    // Fallback: check bundle data
    const hasMembers = (members?.length ?? 0) > 0;
    const hasLives = (censusSummary?.totalLives ?? 0) > 0;
    const hasHeadcount = ((bundle as RfqBundle & { headcountData?: { totalLives?: number } }).headcountData?.totalLives ?? 0) > 0;
    if (!hasMembers && !hasLives && !hasHeadcount) return undefined;
    if (hasMembers && censusSummary?.quality?.trafficLight === CensusQuality.G) return 'ok';
    return 'warn';
  })();
  const tabStatus: Partial<Record<typeof middleTab, 'ok' | 'warn'>> = {
    versions:            quoteVersions.length === 0 ? undefined : quoteVersions.some(v => v.status !== VersionStatus.DRAFT) ? 'ok' : 'warn',
    census:              censusStatus,
    documents:           (documents?.length ?? 0) > 0 ? 'ok' : undefined,
    'deal-summary':      undefined,
    'quote-setup':       quoteSetupStatus(qsState),
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ── Header area ── */}
      <div className="bg-background shrink-0">
        {/* Title block — MPH name as title, quote number as description */}
        <div className="flex items-start gap-2 px-4 py-3">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {employerName || 'New Quote'}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {rfqId.toUpperCase()}
              {lob && <>{' · '}{lob}</>}
              {businessType && <>{' · '}{labelForBusinessType(businessType)}</>}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setMiddleTab('frozen-versions')}
              >
                Quote Package
                <ArrowRight className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-9 shrink-0 shadow-sm"
              >
                <EllipsisVertical className="size-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Compact meta row */}
        <div className="flex items-center justify-between px-4 pb-3 gap-4 border-b border-border/40">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
              <ShieldUser className="size-2.5 text-muted-foreground" />
              <span className="text-muted-foreground">Sales RM</span>
              <span className="font-medium text-foreground">{qsState?.salesPerson || '—'}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
              <ShieldUser className="size-2.5 text-muted-foreground" />
              <span className="text-muted-foreground">Servicing RM</span>
              <span className="font-medium text-foreground">{qsState?.servicingRm || '—'}</span>
            </span>
            {/* Reflects Quote Setup's Distribution chain: Direct collapses to one
                message; an intermediary shows its type + the linked/typed name. */}
            {qsState?.chain === 'direct' ? (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                <User className="size-2.5 text-muted-foreground" />
                <span className="font-medium text-foreground">No Intermediary — Direct</span>
              </span>
            ) : qsState?.chain === 'intermediated' ? (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                <User className="size-2.5 text-muted-foreground" />
                <span className="text-muted-foreground">{qsState?.intType || 'Broker'}</span>
                <span className="font-medium text-foreground">{qsState?.intSearch || brokerName || '—'}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                <User className="size-2.5 text-muted-foreground" />
                <span className="text-muted-foreground">Intermediary</span>
                <span className="font-medium text-foreground">—</span>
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

        {/* ── Status banner ── */}
        {/* statusBanner hidden */}
      </div>

      {/* ── Body: left nav + content ── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* Left sidebar nav */}
        <div className="shrink-0 w-[220px] border-r border-border/40 flex flex-col gap-2 overflow-y-auto scrollbar-none px-3 py-4">
          {([
            { label: 'Dashboard', keys: ['deal-summary', 'documents'] as const,                                                                               isWorkflow: false },
            { label: 'Workflow',   keys: ['quote-setup', 'census', 'versions', 'negotiation'] as const, isWorkflow: true  },
            { label: 'Proposal',   keys: ['frozen-versions'] as const,                                                                                        isWorkflow: false },
            { label: 'Others',     keys: ['history', 'notes'] as const,                                                                                        isWorkflow: false },
          ] as { label: string; keys: (typeof middleTab)[]; isWorkflow: boolean }[]).map(({ label: groupLabel, keys, isWorkflow }) => (
            <div key={groupLabel} className="flex flex-col mb-1">
              <p className="px-3 pt-0 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 select-none">
                {groupLabel}
              </p>
              {keys.map((key) => {
                const tab = MIDDLE_TABS.find((t) => t.key === key);
                if (!tab) return null;
                const status = tabStatus[key];
                const isActive = middleTab === key;
                const milestone = status === 'ok' ? 'COMPLETED' : status === 'warn' ? 'IN_PROGRESS' : undefined;
                const iconBadgeCls = isActive
                  ? 'bg-foreground text-background'
                  : milestone === 'COMPLETED' ? 'bg-emerald-100 text-emerald-600'
                  : milestone === 'IN_PROGRESS' ? 'bg-amber-100 text-amber-600'
                  : 'bg-muted/60 text-muted-foreground';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMiddleTab(key)}
                    className={cn(
                      'relative flex items-center gap-2 px-3 py-2 rounded-sm text-xs transition-colors text-left w-full',
                      isActive
                        ? 'text-foreground font-medium bg-border'
                        : 'text-foreground/60 hover:bg-sidebar-accent hover:text-foreground',
                    )}
                  >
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
                    {!isWorkflow && key === 'versions' && (
                      <span className="text-[10px] text-muted-foreground tabular-nums">{quoteVersions.length}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Content area */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Quote Setup — always mounted, hidden when not active to preserve state */}
          {(() => {
            const QS_SECTIONS = [
              { key: 'client',       label: 'Client / MPH Details' },
              { key: 'intermediary', label: 'Intermediary Details' },
              { key: 'policy',       label: 'Policy & Product Details' },
            ] as const;
            // Per-section completion status
            const qsSectionStatus = (key: string): 'ok' | 'warn' | undefined => {
              if (!qsState) return undefined;
              if (key === 'client') {
                const anyFilled = qsState.mphLinked || qsState.industryFilled;
                if (!anyFilled) return undefined;
                return (qsState.mphLinked && qsState.industryFilled) ? 'ok' : 'warn';
              }
              if (key === 'intermediary') {
                const anyFilled = qsState.chain != null || !!qsState.salesPerson || !!qsState.servicingRm;
                if (!anyFilled) return undefined;
                return (
                  qsState.chain != null &&
                  qsState.salesPerson.trim() !== '' &&
                  qsState.servicingRm.trim() !== '' &&
                  (qsState.chain !== 'intermediated' || qsState.intSearch.trim() !== '')
                ) ? 'ok' : 'warn';
              }
              if (key === 'policy') {
                const anyFilled = !!qsState.productName || !!qsState.schemeType || !!qsState.participationType || !!qsState.psd;
                if (!anyFilled) return undefined;
                return (
                  qsState.productName !== '' &&
                  qsState.schemeType !== '' &&
                  qsState.participationType !== '' &&
                  qsState.psd !== ''
                ) ? 'ok' : 'warn';
              }
              return undefined;
            };
            return (
            <div className={middleTab === 'quote-setup' ? 'flex flex-col flex-1 min-h-0' : 'hidden'}>
              <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
                <p className="text-body font-semibold text-foreground">Quote Setup</p>
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1.5 text-muted-foreground"
                  onClick={() => window.dispatchEvent(new CustomEvent('simulate-quote-setup', { detail: { rfqId, bundle } }))}>
                  <Sparkles className="size-3" /> Simulate Entry
                </Button>
              </div>
              <div className="flex flex-1 min-h-0 overflow-hidden">
                {/* Left section nav */}
                <div className="shrink-0 w-52 border-r border-border/40 flex flex-col py-3 px-3 gap-0.5">
                  {QS_SECTIONS.map(({ key, label }) => {
                    const secStatus = qsSectionStatus(key);
                    return (
                    <button
                      key={key} type="button"
                      onClick={() => setQsSection(key)}
                      className={cn(
                        'relative flex items-center gap-2 px-3 py-2 rounded-sm text-xs transition-colors text-left w-full',
                        qsSection === key
                          ? 'text-foreground font-medium bg-border'
                          : 'text-foreground/60 hover:bg-sidebar-accent hover:text-foreground',
                      )}
                    >
                      <span className="flex-1">{label}</span>
                      {secStatus === 'ok' && <CheckCircle2 className="size-3 shrink-0 text-emerald-500" />}
                      {secStatus === 'warn' && <Clock className="size-3 shrink-0 text-amber-500" />}
                    </button>
                    );
                  })}
                </div>
                {/* Section content */}
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
                  <div className={qsSection === 'client' ? 'flex flex-col gap-5' : 'hidden'}>
                    <QuoteSetupMphSection rfqId={rfqId} employerName={employerName} />
                    <QuoteSetupSubsidiariesSection />
                    <QuoteSetupLocationsSection />
                    <QuoteSetupIndustrySection />
                  </div>
                  <div className={qsSection === 'intermediary' ? 'flex flex-col gap-4' : 'hidden'}>
                    <QuoteSetupIntermediarySection />
                  </div>
                  <div className={qsSection === 'policy' ? '' : 'hidden'}>
                    <QuoteSetupPolicySection />
                  </div>
                </div>
              </div>
            </div>
            );
          })()}
          {middleTab === 'versions' ? (
          <div className="flex flex-1 min-h-0 overflow-hidden">
            {/* ── Left: compact version list — only visible when a version is selected ── */}
            {selectedVersion && (
            <div className="w-56 shrink-0 border-r border-border/40 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-4 h-[46px] shrink-0 border-b border-border/40">
                <h3 className="text-sm font-semibold text-foreground">Versions</h3>
                <Button variant="ghost" size="icon" className="size-6 shrink-0" title="New version" disabled={creatingVersion} onClick={handleCreateVersion}>
                  {creatingVersion ? <Loader2 className="size-3 animate-spin" /> : <Plus className="size-3" />}
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
                {[...quoteVersions].sort((a, b) => b.versionNo - a.versionNo).map((v) => {
                  const priceEntry = profitability.pricedVersions.find((p) => p.versionId === v.id);
                  return (
                    <CompactVersionCard
                      key={v.id}
                      version={v}
                      isActive={v.id === selectedVersionId}
                      priceEntry={priceEntry}
                      planNames={plans.filter((p) => p.quoteVersionId === v.id).map((p) => p.name)}
                      isMostCompetitive={false}
                      isMostProfitable={false}
                      onSwitch={() => router.push(`/policy/quotes/${rfqId}/${v.id}`)}
                    />
                  );
                })}
              </div>
            </div>
            )}
            {/* ── Right: versions detail ── */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {selectedVersion ? (
                <>
                  {/* Fixed header with back button */}
                  <div className="shrink-0 border-b border-border/40 px-4 py-3 bg-background">
                    <button
                      type="button"
                      className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground mb-2 transition-colors"
                      onClick={() => setSelectedVersionId(undefined)}
                    >
                      <ArrowLeft className="size-3" /> All versions
                    </button>
                    {(() => {
                      const pricedEntries = profitability.pricedVersions;
                    const priceRun = pricedEntries.find((e) => e.versionId === selectedVersion.id) ?? null;
                    const minPremiumVal = pricedEntries.length >= 2 ? Math.min(...pricedEntries.map((e) => e.finalPremiumInclGst)) : null;
                    const maxPremiumVal = pricedEntries.length >= 2 ? Math.max(...pricedEntries.map((e) => e.finalPremiumInclGst)) : null;
                    const minLRVal      = pricedEntries.length >= 2 ? Math.min(...pricedEntries.map((e) => e.modelFactor)) : null;
                    const maxLRVal      = pricedEntries.length >= 2 ? Math.max(...pricedEntries.map((e) => e.modelFactor)) : null;
                    const isLowestPremium  = minPremiumVal !== null && priceRun !== null && priceRun.finalPremiumInclGst === minPremiumVal;
                    const isHighestPremium = maxPremiumVal !== null && priceRun !== null && priceRun.finalPremiumInclGst === maxPremiumVal && minPremiumVal !== maxPremiumVal;
                    const isHighestLR      = maxLRVal !== null && priceRun !== null && priceRun.modelFactor === maxLRVal;
                    const isLowestLR       = minLRVal !== null && priceRun !== null && priceRun.modelFactor === minLRVal && minLRVal !== maxLRVal;
                    const isEditing = editVersionName !== null || editVersionNote !== null;
                    const doSave = () => {
                      saveVersionMeta(selectedVersion.id, editVersionName ?? selectedVersion.name, editVersionNote ?? selectedVersion.note ?? '');
                      setEditVersionName(null);
                      setEditVersionNote(null);
                    };
                    const doCancel = () => { setEditVersionName(null); setEditVersionNote(null); };
                    return (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {editVersionName !== null ? (
                              <input
                                autoFocus
                                value={editVersionName}
                                onChange={(e) => setEditVersionName(e.target.value)}
                                onBlur={() => { saveVersionMeta(selectedVersion.id, editVersionName, editVersionNote ?? selectedVersion.note ?? ''); setEditVersionName(null); }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') { saveVersionMeta(selectedVersion.id, editVersionName, editVersionNote ?? selectedVersion.note ?? ''); setEditVersionName(null); }
                                  if (e.key === 'Escape') doCancel();
                                }}
                                className="text-lg font-bold text-foreground bg-background border border-border rounded-md outline-none leading-snug w-full px-2 py-0.5 focus:border-border/80"
                              />
                            ) : (
                              <h2
                                className="text-lg font-bold text-foreground leading-snug cursor-text hover:text-primary transition-colors"
                                onClick={() => setEditVersionName(selectedVersion.name)}
                                title="Click to edit"
                              >
                                {selectedVersion.name}
                              </h2>
                            )}
                            {!isEditing && isLowestPremium  && <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 uppercase tracking-wide"><ArrowDown className="size-2.5" />Lowest Premium</span>}
                            {!isEditing && isHighestPremium && <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-600 uppercase tracking-wide"><ArrowUp className="size-2.5" />Highest Premium</span>}
                            {!isEditing && isHighestLR      && <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 uppercase tracking-wide"><ArrowUp className="size-2.5" />Max Profit</span>}
                            {!isEditing && isLowestLR       && <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-600 uppercase tracking-wide"><ArrowDown className="size-2.5" />Min Profit</span>}
                          </div>
                          {editVersionNote !== null ? (
                            <textarea
                              autoFocus
                              value={editVersionNote}
                              rows={1}
                              onChange={(e) => setEditVersionNote(e.target.value)}
                              onInput={(e) => { const el = e.currentTarget; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }}
                              onBlur={() => { saveVersionMeta(selectedVersion.id, editVersionName ?? selectedVersion.name, editVersionNote); setEditVersionNote(null); }}
                              onKeyDown={(e) => { if (e.key === 'Escape') doCancel(); }}
                              className="text-sm text-muted-foreground bg-background border border-border rounded-md outline-none w-full resize-none overflow-hidden mt-0.5 leading-snug px-2 py-1 focus:border-border/80"
                              placeholder="Add a note…"
                            />
                          ) : (
                            <p
                              className="text-sm mt-0.5 leading-snug cursor-text hover:text-foreground transition-colors"
                              style={{ color: 'var(--muted-foreground)', opacity: selectedVersion.note ? 1 : 0.4 }}
                              onClick={() => setEditVersionNote(selectedVersion.note ?? '')}
                              title="Click to edit note"
                            >
                              {selectedVersion.note || 'Add a note…'}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isEditing ? (
                            <>
                              <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={doCancel}>Cancel</Button>
                              <Button size="sm" className="h-8 text-xs" onClick={doSave}>Save</Button>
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
                                  <DropdownMenuItem className="gap-2 text-sm" onClick={() => router.push(`/policy/quotes/${rfqId}/${selectedVersion.id}`)}>
                                    Open version
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                  </div>
                  {/* Scrollable body */}
                  <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
                    {(() => {
                      const vPlans = plans.filter((p) => p.quoteVersionId === selectedVersion.id);
                      const priceRun = bundle.actuaryPricing?.byVersion?.[selectedVersion.id] ?? null;
                      const versionGradeAlloc: Record<string, string> = bundle.gradeAllocations?.[selectedVersion.id] ?? {};
                      const rateCards = bundle.actuaryPricing?.rateCards?.[selectedVersion.id] ?? {};

                      // Derive employee groups from headcount/census data
                      const grades = bundle.headcountData?.grades ?? [];
                      const hasCensus = !!bundle.censusSummary;
                      const source = hasCensus ? 'from census' : bundle.headcountData ? 'from headcount' : 'from manual';

                      type GroupRow = {
                        key: string;
                        name: string;
                        lives: number;
                        avgSA: number;
                        plan: typeof vPlans[number] | null;
                      };

                      let groups: GroupRow[];
                      if (grades.length > 1) {
                        groups = grades.map((g) => {
                          const planId = versionGradeAlloc[g.grade];
                          const plan = planId ? (vPlans.find((p) => p.planId === planId) ?? null) : null;
                          return { key: g.grade, name: g.grade, lives: g.lives, avgSA: g.avgSumAssured, plan };
                        });
                      } else {
                        // Single group — "All employees"
                        const totalLives = bundle.headcountData?.totalLives ?? bundle.censusSummary?.totalLives ?? 0;
                        const plan = vPlans[0] ?? null;
                        groups = [{ key: 'all', name: 'All employees', lives: totalLives, avgSA: 0, plan }];
                      }

                      const groupsWithPlan = groups.filter((g) => g.plan !== null).length;
                      const handoffCls: Partial<Record<PlanHandoffStatus, string>> = {
                        [PlanHandoffStatus.DRAFT]:             'bg-muted text-muted-foreground border-border',
                        [PlanHandoffStatus.PRICING_REQUESTED]: 'bg-amber-50 text-amber-700 border-amber-200',
                        [PlanHandoffStatus.UW_REFERRED]:       'bg-orange-50 text-orange-700 border-orange-200',
                        [PlanHandoffStatus.PRICED]:            'bg-emerald-50 text-emerald-700 border-emerald-200',
                        [PlanHandoffStatus.RETURNED]:          'bg-red-50 text-red-700 border-red-200',
                      };
                      const handoffLabel: Partial<Record<PlanHandoffStatus, string>> = {
                        [PlanHandoffStatus.DRAFT]:             'Draft',
                        [PlanHandoffStatus.PRICING_REQUESTED]: 'Pricing Req.',
                        [PlanHandoffStatus.UW_REFERRED]:       'UW Referred',
                        [PlanHandoffStatus.PRICED]:            'Priced',
                        [PlanHandoffStatus.RETURNED]:          'Returned',
                      };

                      function fmtSA(lives: number, avgSA: number) {
                        const total = lives * avgSA;
                        if (total <= 0) return '—';
                        if (total >= 10_000_000) return `₹${(total / 10_000_000).toFixed(1)} Cr`;
                        if (total >= 100_000) return `₹${(total / 100_000).toFixed(1)} L`;
                        return `₹${total.toLocaleString('en-IN')}`;
                      }

                      function fmtPrem(n?: number) {
                        if (n == null) return '—';
                        if (n >= 100_000) return `₹${(n / 100_000).toFixed(2)} L`;
                        return `₹${n.toLocaleString('en-IN')}`;
                      }

                      return (
                        <div className="flex flex-col gap-4">
                          {/* Warning ribbon — incomplete groups */}
                          {groups.length > 0 && groupsWithPlan < groups.length && (
                            <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-2.5 flex items-center gap-2">
                              <AlertTriangle className="size-3.5 text-amber-500 shrink-0" />
                              <p className="text-[12px] text-amber-800">
                                <span className="font-semibold">{groupsWithPlan}/{groups.length} groups complete.</span>
                                {' '}Finish every plan before Compare / Send.
                              </p>
                            </div>
                          )}

                          {/* Employee groups table */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Users className="size-3.5 text-muted-foreground shrink-0" />
                              <h3 className="text-sm font-semibold text-foreground">Employee groups in this version</h3>
                            </div>
                            <span className="text-[11px] text-muted-foreground">{groups.length} group{groups.length !== 1 ? 's' : ''} · one plan per group</span>
                          </div>
                          <div className="rounded-xl border border-border overflow-hidden">

                            {/* Table header row */}
                            <div className="grid items-center px-4 py-2 border-b border-border/40 bg-muted/10"
                              style={{ gridTemplateColumns: '1.6fr 1.2fr 0.7fr 0.9fr 1.1fr 0.8fr 0.9fr auto' }}>
                              {['GROUP','PLAN','LIVES','TOTAL SA','PLAN STATUS','BASE RATE','PREMIUM','ACTION'].map((h) => (
                                <span key={h} className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70 whitespace-nowrap">{h}</span>
                              ))}
                            </div>

                            {/* Rows */}
                            <div className="divide-y divide-border/40">
                              {groups.map((g) => {
                                const plan = g.plan;
                                const planPrice = plan ? (priceRun?.byPlan?.[plan.planId] ?? null) : null;
                                const rateCard = plan ? (rateCards?.[plan.planId] ?? null) : null;
                                const baseRatePermille = rateCard?.card?.mphBlendedPermille;
                                const devCount = (plan as any)?.deviationCount ?? 0;
                                const statusLabel = plan
                                  ? ((handoffLabel[plan.handoffStatus] ?? 'Draft') + (devCount > 0 ? ` — ${devCount} DEV` : ''))
                                  : null;
                                const statusCls = plan
                                  ? (handoffCls[plan.handoffStatus] ?? 'bg-muted text-muted-foreground border-border')
                                  : '';
                                return (
                                  <div key={g.key}
                                    className="grid items-center px-4 py-3 hover:bg-muted/5 transition-colors"
                                    style={{ gridTemplateColumns: '1.6fr 1.2fr 0.7fr 0.9fr 1.1fr 0.8fr 0.9fr auto' }}>
                                    {/* GROUP — editable */}
                                    <div className="min-w-0 pr-2">
                                      <input
                                        key={`name-${g.key}-${selectedVersion.id}`}
                                        defaultValue={g.name}
                                        onBlur={(e) => {
                                          const val = e.target.value.trim() || g.name;
                                          if (grades.length > 1) {
                                            const newGrades = grades.map(gr => gr.grade === g.key ? { ...gr, grade: val } : gr);
                                            updateBundle({ headcountData: { ...(bundle.headcountData!), grades: newGrades } });
                                          }
                                        }}
                                        className="w-full h-7 rounded border border-transparent hover:border-input focus:border-ring focus:ring-[2px] focus:ring-ring/30 bg-transparent px-1.5 text-[12px] font-semibold text-foreground outline-none transition-colors"
                                        placeholder="Group name"
                                      />
                                      <p className="text-[10px] text-muted-foreground/70 px-1.5">{source}</p>
                                    </div>
                                    {/* PLAN */}
                                    <div className="min-w-0 pr-2">
                                      {plan ? (
                                        <>
                                          <p className="text-[12px] font-medium text-foreground truncate leading-tight">{plan.name}</p>
                                          <p className="text-[10px] text-muted-foreground/60 truncate">{plan.planId}</p>
                                        </>
                                      ) : (
                                        <span className="text-[12px] text-muted-foreground">—</span>
                                      )}
                                    </div>
                                    {/* LIVES — editable */}
                                    <input
                                      key={`lives-${g.key}-${selectedVersion.id}`}
                                      type="number"
                                      min="0"
                                      defaultValue={g.lives}
                                      onBlur={(e) => {
                                        const n = parseInt(e.target.value) || 0;
                                        if (grades.length > 1) {
                                          const newGrades = grades.map(gr => gr.grade === g.key ? { ...gr, lives: n } : gr);
                                          updateBundle({ headcountData: { ...(bundle.headcountData!), grades: newGrades } });
                                        } else {
                                          updateBundle({ headcountData: { ...(bundle.headcountData ?? { grades: [], totalLives: 0 }), totalLives: n } });
                                        }
                                      }}
                                      className="w-full h-7 rounded border border-transparent hover:border-input focus:border-ring focus:ring-[2px] focus:ring-ring/30 bg-transparent px-1.5 text-[12px] tabular-nums text-foreground outline-none text-right transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                      placeholder="0"
                                    />
                                    {/* TOTAL SA */}
                                    <span className="text-[12px] tabular-nums text-foreground">
                                      {fmtSA(g.lives, g.avgSA)}
                                    </span>
                                    {/* PLAN STATUS */}
                                    <div>
                                      {plan ? (
                                        <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap', statusCls)}>
                                          {statusLabel}
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border bg-indigo-50 text-indigo-600 border-indigo-200 uppercase tracking-wide whitespace-nowrap">
                                          No plan yet
                                        </span>
                                      )}
                                    </div>
                                    {/* BASE RATE */}
                                    <span className="text-[12px] tabular-nums text-foreground">
                                      {baseRatePermille != null ? `${baseRatePermille.toFixed(2)} ‰` : '—'}
                                    </span>
                                    {/* PREMIUM */}
                                    <span className="text-[12px] tabular-nums text-foreground">
                                      {fmtPrem(planPrice?.premium)}
                                    </span>
                                    {/* ACTION */}
                                    <div className="pl-2 flex items-center gap-1.5">
                                      {plan ? (<>
                                        <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1 px-2.5 whitespace-nowrap"
                                          onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${selectedVersion.id}&planId=${plan.planId}`)}>
                                          <Pencil className="size-2.5" /> Edit plan
                                        </Button>
                                        <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1 px-2.5 whitespace-nowrap"
                                          onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${selectedVersion.id}&cloneFrom=${plan.planId}`)}>
                                          Duplicate
                                        </Button>
                                      </>) : (
                                        <DropdownMenu>
                                          <DropdownMenuTrigger asChild>
                                            <Button size="sm" className="h-7 text-[11px] gap-1 px-2.5 whitespace-nowrap"
                                              disabled={quickAddingPlan === g.key}>
                                              {quickAddingPlan === g.key
                                                ? <Loader2 className="size-2.5 animate-spin" />
                                                : <Plus className="size-2.5" />}
                                              Add plan
                                            </Button>
                                          </DropdownMenuTrigger>
                                          <DropdownMenuContent align="end" className="w-52">
                                            <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Choose template</DropdownMenuLabel>
                                            <DropdownMenuSeparator />
                                            {[
                                              { id: 'GTL_FLAT',        name: 'Flat Cover',       desc: 'Fixed SA for all members' },
                                              { id: 'GTL_SALARY_MULT', name: 'Salary Multiple',  desc: 'SA = N × annual salary' },
                                              { id: 'GTL_GRADE_SLAB',  name: 'Grade Slab Cover', desc: '3-grade census structure' },
                                            ].map((t) => (
                                              <DropdownMenuItem key={t.id} className="flex flex-col items-start gap-0 py-2 cursor-pointer"
                                                onClick={() => quickAddPlan(g.key, g.name, selectedVersion.id, t.id)}>
                                                <span className="text-[12px] font-medium">{t.name}</span>
                                                <span className="text-[10px] text-muted-foreground">{t.desc}</span>
                                              </DropdownMenuItem>
                                            ))}
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem className="text-[11px] text-muted-foreground gap-1.5 cursor-pointer"
                                              onClick={() => router.push(`/policy/quotes/${rfqId}/plans/new?versionId=${selectedVersion.id}`)}>
                                              <Pencil className="size-3" /> Build manually in wizard
                                            </DropdownMenuItem>
                                          </DropdownMenuContent>
                                        </DropdownMenu>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                            {/* Footer — split total */}
                            <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/40 bg-muted/5">
                              <Button size="sm" variant="ghost" className="h-7 text-[11px] gap-1 text-muted-foreground hover:text-foreground px-2">
                                <Plus className="size-3" /> Add group
                              </Button>
                              {(() => {
                                const splitTotal = groups.reduce((s, g) => s + g.lives, 0);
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
                              <div className="rounded-xl border border-border overflow-hidden">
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
                    })()}
                  </div>
                </>
              ) : (
                /* ── All-versions grid / Compare ── */
                <div className="flex-1 min-h-0 overflow-y-auto">
                  {/* Header bar */}
                  <div className="sticky top-0 z-10 bg-background border-b border-border/40 px-4 py-3 flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-foreground leading-tight">
                        {showCompare ? 'Compare versions' : 'Versions'}
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      {showCompare ? (
                        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setShowCompare(false)}>
                          <ArrowLeft className="size-3.5" /> Versions
                        </Button>
                      ) : (
                        <>
                          <Button variant="outline" size="sm" className="gap-1.5" disabled={quoteVersions.length < 2} onClick={() => setShowCompare(true)}>
                            <SquareSplitHorizontal className="size-3.5" /> Compare
                          </Button>
                          <Button size="sm" className="gap-1.5" onClick={handleCreateVersion} disabled={creatingVersion || !isCensusComplete}>
                            {creatingVersion ? <Loader2 className="size-3 animate-spin" /> : <Plus className="size-3" />} New version
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {showCompare ? (
                    /* ── Compare view ── */
                    <div className="p-4">
                      {quoteVersions.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center py-12">No versions to compare.</p>
                      ) : (() => {
                        const sorted = [...quoteVersions].sort((a, b) => a.versionNo - b.versionNo);
                        const ROW_LABELS = ['Strategy','Plans','Applied rate (‰)','Coverages','Total SA','FCL (in force)','Deviations','Annual premium','Actions'] as const;
                        const ROW_HEIGHTS: Record<string, string> = {
                          'Plans': 'h-16',
                          'Coverages': 'h-24',
                          'Actions': 'h-20',
                          'Annual premium': 'h-14',
                        };

                        function basisLabel(basis: SumAssuredBasis | undefined) {
                          if (basis === SumAssuredBasis.FLAT) return 'Flat cover';
                          if (basis === SumAssuredBasis.SALARY_MULTIPLE) return 'Salary multiple';
                          if (basis === SumAssuredBasis.GRADE_SLAB) return 'Grade slab';
                          return basis ?? '—';
                        }

                        // A version can carry plans on different bases; say "Mixed" rather
                        // than reporting the first plan's basis as if it were the version's.
                        function getStrategy(vPlans: typeof plans) {
                          if (!vPlans.length) return '—';
                          const bases = [...new Set(vPlans.map((p) => p.sumAssuredBasis))];
                          return bases.length > 1 ? 'Mixed' : basisLabel(bases[0]);
                        }

                        function fmtSA(total: number | null) {
                          if (total == null || total <= 0) return '—';
                          if (total >= 10_000_000) return `₹${(total / 10_000_000).toFixed(1)} Cr`;
                          if (total >= 100_000) return `₹${(total / 100_000).toFixed(1)} L`;
                          return `₹${total.toLocaleString('en-IN')}`;
                        }

                        // Premium comparison only means something across two or more priced
                        // versions — matches the version detail page's own guard.
                        // Price every column from the live formula so the compare view, the
                        // version cards and the version detail page always agree.
                        const liveByVersion = new Map(sorted.map((v) => [v.id, priceVersionLive(v)]));
                        const pricedPremiums = sorted
                          .map((v) => liveByVersion.get(v.id)!)
                          .filter((p) => p.base > 0)
                          .map((p) => p.total);
                        const minPremium = pricedPremiums.length >= 2 ? Math.min(...pricedPremiums) : null;

                        // Census fallback for versions not opened this session. A headcount
                        // declaration carries no member rows, so census members are ignored
                        // in that mode — same rule the version detail page applies.
                        const censusFallback = {
                          members: censusModeState?.mode === 'headcount' ? [] : members,
                          grades: bundle.headcountData?.grades,
                          totalLives: bundle.headcountData?.totalLives ?? censusSummary?.totalLives,
                        };

                        return (
                          <div className="flex gap-0 overflow-x-auto">
                            {/* Left labels column */}
                            <div className="w-44 shrink-0 border-r border-border/40 pt-[104px] hidden sm:flex flex-col">
                              {ROW_LABELS.map((label) => (
                                <div key={label} className={cn('flex items-center px-3 text-[10px] font-bold text-muted-foreground uppercase tracking-wider border-b border-border/40', ROW_HEIGHTS[label] ?? 'h-12')}>
                                  {label}
                                </div>
                              ))}
                            </div>

                            {/* Version columns */}
                            <div className="flex flex-1 gap-3 pl-0 sm:pl-3 pb-2 overflow-x-auto">
                              {sorted.map((v, idx) => {
                                const vPlans = plans.filter((p) => p.quoteVersionId === v.id);
                                const live = liveByVersion.get(v.id)!;
                                const priceRun = live.base > 0 ? live : null;
                                const rateCards = bundle.actuaryPricing?.rateCards?.[v.id] ?? {};
                                const allBenefits = [...new Set(vPlans.flatMap((p) => p.benefits ?? []))];
                                // Count the deviation records actually raised against this
                                // version's plans, and only those still awaiting a decision —
                                // the same source the version's Deviations panel reads.
                                const versionPlanIds = vPlans.map((p) => p.planId);
                                const vDeviations = (bundle.deviations ?? []).filter((d) => versionPlanIds.includes(d.planId));
                                const RESOLVED_DEV_STAGES: DeviationApprovalStage[] = [
                                  DeviationApprovalStage.APPROVED,
                                  DeviationApprovalStage.REJECTED,
                                  DeviationApprovalStage.WITHDRAWN,
                                ];
                                const openDeviations = vDeviations.filter(
                                  (d) => !RESOLVED_DEV_STAGES.includes(d.approvalStage),
                                ).length;
                                const fclOverride = v.fclPatternOverride;
                                const fclLabel = String(fclOverride ?? fclPolicy.quoteDefault).replace(/_/g, ' ');
                                // The rates actually applied when pricing this version, so the
                                // row reconciles with the premium below it.
                                const ratePermilleVals = [...new Set(live.rows.map((r) => r.blendedPermille))];
                                const rateLabel = ratePermilleVals.length
                                  ? ratePermilleVals.length === 1
                                    ? `${ratePermilleVals[0].toFixed(3)}`
                                    : `${Math.min(...ratePermilleVals).toFixed(3)}–${Math.max(...ratePermilleVals).toFixed(3)}`
                                  : '—';
                                const rateIsEstimate = live.rows.length > 0 && live.rows.some((r) => !r.rateFromCard);
                                const isLowest = priceRun != null && minPremium != null && priceRun.total === minPremium;
                                const meta = STATUS_META[v.status];
                                const isBaseline = v.versionNo === 1;
                                const isPrimary = v.id === activeVersionId;
                                const vMeta = resolveVersionMeta(rfqId, v.id, v.name, v.note);
                                const vCensus = resolveVersionCensus(rfqId, v.id, censusFallback);

                                const cells: Record<string, React.ReactNode> = {
                                  'Strategy': <span className="capitalize">{getStrategy(vPlans)}</span>,
                                  'Plans': <span className="text-[11px] leading-snug">{vPlans.length ? vPlans.map((p) => p.name).join(', ') : <span className="italic text-muted-foreground">No plans yet</span>}</span>,
                                  'Applied rate (‰)': (
                                    <div className="flex items-center gap-1.5">
                                      <span className="tabular-nums font-mono text-[12px]">{rateLabel}</span>
                                      {rateIsEstimate && <span className="text-[9px] text-muted-foreground">est.</span>}
                                    </div>
                                  ),
                                  'Coverages': (
                                    <div className="flex flex-wrap gap-1 py-2">
                                      {allBenefits.length ? allBenefits.map((b) => (
                                        <span key={b} className="px-1.5 py-0.5 rounded border text-[10px] font-medium bg-emerald-50 text-emerald-700 border-emerald-200">{b}</span>
                                      )) : <span className="text-[11px] italic text-muted-foreground">None</span>}
                                    </div>
                                  ),
                                  'Total SA': (() => {
                                    // Prefer the SA actually rated (which honours flat-SI and
                                    // salary-multiple plans); fall back to the census split for
                                    // a version with no plans attached yet.
                                    const totalSA = live.totalSI > 0 ? live.totalSI : vCensus.totalSA;
                                    const lives = live.lives > 0 ? live.lives : vCensus.lives;
                                    const declared = live.totalSI === 0 && !vCensus.fromGroups;
                                    return (
                                      <div className="flex flex-col leading-tight">
                                        <span className="tabular-nums font-medium text-[12px] text-foreground">{fmtSA(totalSA)}</span>
                                        {lives > 0 && (
                                          <span className="text-[10px] text-muted-foreground tabular-nums">
                                            {lives} lives{declared ? ' · declared' : ''}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })(),
                                  'FCL (in force)': <span className="tabular-nums font-mono text-[12px] uppercase">{fclLabel}</span>,
                                  'Deviations': (
                                    <span className={cn('text-[12px]', openDeviations > 0 && 'text-amber-700 font-semibold')}>
                                      {vDeviations.length === 0
                                        ? 'None'
                                        : `${openDeviations} open · ${vDeviations.length} raised`}
                                    </span>
                                  ),
                                  'Annual premium': (
                                    <div className="flex flex-col gap-0.5">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[15px] font-bold tabular-nums">
                                          {priceRun ? `₹${(priceRun.total / 100000).toFixed(2)} L` : '—'}
                                        </span>
                                        {isLowest && priceRun && (
                                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded border tracking-wider bg-emerald-50 text-emerald-700 border-emerald-200">lowest</span>
                                        )}
                                      </div>
                                      {priceRun && (
                                        <span className="text-[9px] font-normal text-muted-foreground tabular-nums">
                                          ₹{(priceRun.base / 100000).toFixed(2)} L + GST
                                        </span>
                                      )}
                                    </div>
                                  ),
                                  'Actions': (
                                    <div className="flex flex-col gap-1.5 w-full">
                                      <Button size="sm" className="w-full gap-1.5 h-8 text-[12px]" onClick={() => router.push(`/policy/quotes/${rfqId}/${v.id}`)}>
                                        Open version <ArrowRight className="size-3" />
                                      </Button>
                                      <div className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground">
                                        <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold border', meta.className)}>{meta.label}</span>
                                      </div>
                                    </div>
                                  ),
                                };

                                return (
                                  <div key={v.id} className="min-w-[220px] flex-1 rounded-xl bg-card border border-border shadow-sm flex flex-col overflow-hidden">
                                    {/* Version header */}
                                    <div className="bg-card p-4 border-b border-border/40 flex flex-col justify-between" style={{ minHeight: '104px' }}>
                                      <div className="flex items-start justify-between gap-2">
                                        <div>
                                          <div className="flex items-center gap-1.5 mb-0.5">
                                            <span className="text-[15px] font-bold text-foreground">V{v.versionNo}</span>
                                            {isBaseline && <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground px-1.5 py-0.5 rounded bg-muted">Baseline</span>}
                                            {isPrimary && <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">Primary</span>}
                                          </div>
                                          <div className="text-[11px] text-muted-foreground italic truncate max-w-[160px]" title={vMeta.name}>{vMeta.name}</div>
                                        </div>
                                        <span className={cn('text-[9px] uppercase font-bold px-1.5 py-0.5 rounded tracking-wider border', meta.className)}>{meta.label}</span>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={isPrimary}
                                        onClick={() => {
                                          setActiveVersionInSession(rfqId, v.id);
                                          updateBundle({ activeVersionId: v.id });
                                        }}
                                        className={cn(
                                          'inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider transition-colors mt-2',
                                          isPrimary
                                            ? 'text-primary cursor-default'
                                            : 'text-muted-foreground hover:text-foreground',
                                        )}
                                      >
                                        {isPrimary ? '★ Primary' : '☆ Set as primary'}
                                      </button>
                                    </div>
                                    {/* Data rows */}
                                    <div className="divide-y divide-border/40 flex flex-col">
                                      {ROW_LABELS.map((label) => (
                                        <div key={label} className={cn(
                                          'flex items-center px-4 text-[12px] text-muted-foreground',
                                          ROW_HEIGHTS[label] ?? 'h-12',
                                          label === 'Annual premium' ? 'bg-muted/30 font-semibold' : '',
                                        )}>
                                          {/* Show label on mobile */}
                                          <div className="flex-1 min-w-0">
                                            <span className="sm:hidden text-[9px] font-bold uppercase tracking-wider text-muted-foreground/60 block mb-0.5">{label}</span>
                                            {cells[label]}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Footer legend */}
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1 pt-3 border-t border-border/40 mt-2">
                        <div>Showing {quoteVersions.length} version{quoteVersions.length !== 1 ? 's' : ''}.</div>
                        <div className="flex gap-4">
                          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-emerald-500 inline-block" /> Best value</span>
                          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary inline-block" /> Baseline (V1)</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* ── Cards grid ── */
                    <div className="p-4">
                      {quoteVersions.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
                          <GitPullRequest className="size-8 text-muted-foreground/30" />
                          {isCensusComplete ? (
                            <>
                              <p className="text-sm text-muted-foreground">No versions yet — {censusModeState?.mode === 'headcount' ? (censusModeState.headcountLives || bundle.headcountData?.totalLives || 0) : (bundle.censusSummary?.totalLives || (bundle.members ?? []).length)} lives ready.</p>
                              <Button size="sm" onClick={handleCreateVersion} disabled={creatingVersion} className="gap-1">
                                <Plus className="size-3" /> Create first version
                              </Button>
                            </>
                          ) : (
                            <>
                              <p className="text-sm text-muted-foreground">Add headcount or upload census first to create a version.</p>
                              <Button size="sm" variant="outline" className="gap-1" onClick={() => setMiddleTab('census')}>
                                Go to Census
                              </Button>
                            </>
                          )}
                        </div>
                      ) : (
                        <div className="flex gap-4 overflow-x-auto pb-2">
                          {[...quoteVersions].sort((a, b) => b.versionNo - a.versionNo).map((v) => {
                            const vVersionPlans = plans.filter((p) => p.quoteVersionId === v.id);
                            // Live formula, not the stored run — so this card agrees with the
                            // version detail page and moves with group edits.
                            const vLive = priceVersionLive(v);
                            const vPriceRun = vLive.base > 0 ? vLive : null;
                            const fclOverride = v.fclPatternOverride;
                            const fclDefault = fclPolicy.quoteDefault;
                            const fclLabel = fclOverride
                              ? fclOverride
                              : `Inherit (${fclDefault === 'NONE' ? 'None — all to reinsurer' : fclDefault})`;
                            return (
                              <div key={v.id} className="w-72 shrink-0">
                                <VersionOverviewCard
                                  version={v}
                                  rfqId={rfqId}
                                  isActive={v.id === featuredVersion?.id}
                                  versionPlans={vVersionPlans}
                                  priceRun={vPriceRun ? {
                                    finalPremiumInclGst: vPriceRun.total,
                                    perLifePremium: vPriceRun.perLife,
                                    breakEvenFloor: vPriceRun.base * 0.8,
                                    lives: vPriceRun.lives,
                                  } : undefined}
                                  fclLabel={fclLabel}
                                  bufferPct={mphAppetite?.maxDiscountPct ?? 0}
                                  isCreating={creatingVersion}
                                  onOpen={() => router.push(`/policy/quotes/${rfqId}/${v.id}`)}
                                  onDuplicate={() => { handleDuplicateVersion(v); }}
                                  onDelete={() => handleDeleteVersion(v.id)}
                                  acceptanceLetterUploaded={acceptanceLetterUploaded}
                                  onUploadLetter={() => setAcceptanceLetterUploaded(true)}
                                  onHandoff={() => { setSelectedFrozenVersionId(v.id); setHandoffModalOpen(true); }}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          ) : middleTab !== 'quote-setup' ? (
          <div className={cn(
            "flex-1 min-h-0",
            (middleTab === 'negotiation' || middleTab === 'frozen-versions') ? 'flex flex-col overflow-hidden' : 'overflow-y-auto',
            middleTab !== 'negotiation' && middleTab !== 'frozen-versions' && middleTab !== 'census' && middleTab !== 'documents' && "px-4 py-4",
          )}>
            {middleTab === 'quote-info' && (
              <KeyDataTab autoEdit={pendingEditTab === 'quote-info'} onAutoEditTriggered={() => setPendingEditTab(null)} />
            )}

            {middleTab === 'mph' && (
              <MphCategorizationTab autoEdit={pendingEditTab === 'mph'} onAutoEditTriggered={() => setPendingEditTab(null)} />
            )}

            {middleTab === 'subsidiaries' && (
              <SubsidiariesTab />
            )}

            {middleTab === 'headcount' && (
              <HeadcountTab autoEdit={pendingEditTab === 'headcount'} onAutoEditTriggered={() => setPendingEditTab(null)} />
            )}

            {/* Census — always mounted, hidden when not active to preserve state across tab switches */}
            <div className={middleTab === 'census' ? 'flex flex-col flex-1 min-h-0' : 'hidden'}>
              <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
                <p className="text-body font-semibold text-foreground">Census</p>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
                <QuoteCensusRevamp />
              </div>
            </div>

            {middleTab === 'deal-summary' && <DealCockpitTab onSwitchTab={(tab, edit) => { setMiddleTab(tab); if (edit) setPendingEditTab(tab); }} />}

            {middleTab === 'documents' && (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
                  <p className="text-body font-semibold text-foreground">Documents</p>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
                  <DocumentsTab />
                </div>
              </div>
            )}

            {middleTab === 'history' && (() => {
              const histEntries = seedQuoteHistory(rfqId, statusStage as string, employerName, quoteVersions);
              return <HistoryTab historyData={{ entries: histEntries, totalCount: histEntries.length }} localEntries={[]} />;
            })()}

            {middleTab === 'notes' && <NotesTab proposalId={rfqId} />}

            {middleTab === 'negotiation' && (
              <NegotiationTabContent rfqId={rfqId} versionId={selectedVersionId ?? featuredVersion?.id ?? ''} />
            )}

            {middleTab === 'frozen-versions' && (() => {
              const frozen = [...quoteVersions].filter((v) => v.status === VersionStatus.FROZEN).sort((a, b) => b.versionNo - a.versionNo);
              const selFrozen = selectedFrozenVersionId
                ? (frozen.find(v => v.id === selectedFrozenVersionId) ?? frozen[0])
                : frozen[0];
              const selPriceRun = selFrozen ? (bundle.actuaryPricing?.byVersion?.[selFrozen.id] ?? null) : null;
              const selPlans = selFrozen ? plans.filter(p => p.quoteVersionId === selFrozen.id) : [];
              const grades = bundle.headcountData?.grades ?? [];
              const gradeAlloc = selFrozen ? ((bundle.gradeAllocations as Record<string, Record<string, string>> | undefined)?.[selFrozen.id] ?? {}) : {};

              const PACKAGE_DOCS = [
                { key: 'quote-letter',   label: 'Quote letter',    desc: 'Formal covering letter on letterhead',   icon: FileText },
                { key: 'client-email',   label: 'Client email',    desc: 'Ready-to-paste email body',              icon: Mail },
                { key: 'service-sla',    label: 'Service SLA',     desc: 'Turnaround & service commitments',       icon: ShieldCheck },
                { key: 'rate-sheet',     label: 'Rate sheet',      desc: 'Per-plan rate & premium breakup',        icon: BarChart2 },
                { key: 'benefit-summary',label: 'Benefit summary', desc: 'Coverages, riders, exclusions',          icon: ListChecks },
              ];

              if (frozen.length === 0) {
                return (
                  <div className="flex flex-col gap-4 h-full items-center justify-center">
                    <Lock className="size-8 text-muted-foreground/20" />
                    <p className="text-sm text-muted-foreground">No frozen versions yet.</p>
                    <p className="text-xs text-muted-foreground/60">Freeze a version once the broker has aligned on terms.</p>
                  </div>
                );
              }

              const selMeta = selFrozen ? resolveVersionMeta(rfqId, selFrozen.id, selFrozen.name, selFrozen.note) : null;

              return (
                <div className="flex flex-col flex-1 min-h-0 overflow-hidden h-full">
                  {/* TOP: Frozen version tabs */}
                  <div className="h-11 shrink-0 px-4 border-b border-border/40 flex items-center gap-2">
                    <div className="flex items-center bg-muted rounded-xl p-1 w-fit overflow-x-auto">
                      {frozen.map(v => {
                        const isActive = selFrozen?.id === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setSelectedFrozenVersionId(v.id)}
                            className={cn(
                              'flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-[12px] font-medium transition-all whitespace-nowrap',
                              isActive ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            <Lock className="size-3 text-violet-500 shrink-0" />
                            Version {v.versionNo}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* MAIN: Content */}
                  {selFrozen && selMeta && (
                    <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                      {/* Content header — read-only version name/note + package actions */}
                      <div className="shrink-0 border-b border-border/40 px-5 py-3 flex items-start gap-3 flex-wrap">
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-emerald-600 text-white shrink-0 mt-0.5">V{selFrozen.versionNo}</span>
                        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                          <p className="text-sm font-semibold text-foreground truncate">{selMeta.name}</p>
                          {selMeta.note && <p className="text-xs text-muted-foreground leading-snug">{selMeta.note}</p>}
                        </div>
                        <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs shrink-0" onClick={() => setAcceptanceLetterUploaded(true)}>
                          <Upload className="size-3.5" /> {acceptanceLetterUploaded ? 'Uploaded' : 'Upload letter'}
                        </Button>
                        <Button size="sm" className="h-8 gap-1.5 text-xs shrink-0" disabled={!acceptanceLetterUploaded} onClick={() => setHandoffModalOpen(true)}>
                          Handoff to Proposal <ArrowRight className="size-3.5" />
                        </Button>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-5">
                      {/* ── Quote Package ── */}
                      <div className="rounded-xl border border-border bg-card">
                        <div className="px-4 py-3 border-b border-border/40 flex items-center justify-between gap-3">
                          <div>
                            <div className="text-[13px] font-semibold flex items-center gap-2">
                              <FileText className="size-4 text-primary shrink-0" />
                              Quote package
                            </div>
                          </div>
                          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs shrink-0">
                            <Download className="size-3.5" /> Download all
                          </Button>
                        </div>
                        <div className="grid grid-cols-3 gap-2 p-3">
                          {PACKAGE_DOCS.map((doc, i) => (
                            <div key={doc.key}
                              className={cn('rounded-xl border p-2.5 flex flex-col gap-2', 'border-border')}>
                              <div className="flex items-start justify-between gap-1">
                                <div className="flex items-center gap-1.5">
                                  <doc.icon className="size-3.5 shrink-0 text-muted-foreground" />
                                  <span className="text-[12px] font-semibold">{doc.label}</span>
                                </div>
                                <Button size="icon-xs" variant="ghost" className="shrink-0 text-muted-foreground/50">
                                  <Copy className="size-3" />
                                </Button>
                              </div>
                              <p className="text-[10.5px] text-muted-foreground leading-tight">{doc.desc}</p>
                              <div className="flex items-center gap-1 mt-auto pt-1 border-t border-border/40">
                                <Button size="xs" variant="outline" className="flex-1">
                                  <Eye className="size-2.5" /> Preview
                                </Button>
                                <Button size="xs" variant="secondary" className="flex-1">
                                  <Download className="size-2.5" /> Download
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                        {/* ── Quote Acceptance Letter (upload) ── */}
                        <div className="px-3 pb-3">
                          <div className={cn('rounded-xl border p-3 flex items-center gap-3', acceptanceLetterUploaded ? 'border-green-200 bg-green-50/50' : 'border-dashed border-border')}>
                            <div className={cn('size-8 rounded-lg flex items-center justify-center shrink-0', acceptanceLetterUploaded ? 'bg-green-100' : 'bg-muted/50')}>
                              {acceptanceLetterUploaded ? <CheckCircle2 className="size-4 text-green-600" /> : <Upload className="size-4 text-muted-foreground" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-[12px] font-semibold text-foreground">Quote acceptance letter</p>
                              <p className="text-[10.5px] text-muted-foreground leading-tight">
                                {acceptanceLetterUploaded ? 'Uploaded — ready for handoff' : 'Upload signed acceptance to enable handoff'}
                              </p>
                            </div>
                            {acceptanceLetterUploaded ? (
                              <Button size="xs" variant="ghost" className="shrink-0 text-muted-foreground" onClick={() => setAcceptanceLetterUploaded(false)}>
                                Remove
                              </Button>
                            ) : (
                              <Button size="xs" variant="outline" className="shrink-0" onClick={() => setAcceptanceLetterUploaded(true)}>
                                <Upload className="size-3" /> Upload
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* ── Metrics strip ── */}
                      <div className="rounded-xl border border-border bg-card overflow-hidden shrink-0">
                        <div className="grid grid-cols-4 divide-x divide-border/40">
                          {[
                            { label: 'Plans', value: selPlans.length.toString() },
                            { label: 'Lives', value: selPriceRun ? selPriceRun.lives.toLocaleString('en-IN') : '—' },
                            { label: 'Premium (GST)', value: selPriceRun ? fmtINR(selPriceRun.finalPremiumInclGst) : '—' },
                            { label: 'Loss Ratio', value: selPriceRun ? `${(selPriceRun.modelFactor * 100).toFixed(1)}%` : '—' },
                          ].map(m => (
                            <div key={m.label} className="px-4 py-3 flex flex-col gap-0.5">
                              <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground/70">{m.label}</p>
                              <p className="text-[15px] font-semibold text-foreground tabular-nums">{m.value}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* ── Employee groups ── */}
                      <div className="flex flex-col gap-3">
                        <h3 className="text-sm font-semibold text-foreground">Employee Groups</h3>
                        <div className="rounded-xl border border-border overflow-hidden">
                          <div className="grid items-center px-4 py-2 border-b border-border/40 bg-muted/10 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70" style={{ gridTemplateColumns: '1.4fr 1.2fr 0.7fr 0.9fr 1fr' }}>
                            <span>Group</span><span>Plan</span><span>Lives</span><span>Total SA</span><span>Premium</span>
                          </div>
                          {(() => {
                            const vCache = getVersionCache(`${rfqId}-${selFrozen.id}`);
                            let groups = vCache?.localGroups;
                            if (!groups || groups.length === 0) {
                              // No cached session state for this version (e.g. Quote Package opened
                              // without visiting the version's detail/census page first) — derive
                              // groups straight from the census tab's members so this table always
                              // reflects the actual census, not a stale headcount snapshot.
                              const censusMembers = bundle.members ?? [];
                              if (censusMembers.length > 0) {
                                const grouped = new Map<string, { lives: number; totalSA: number }>();
                                censusMembers.forEach(m => {
                                  const key = m.grade || 'Unknown';
                                  const cur = grouped.get(key) ?? { lives: 0, totalSA: 0 };
                                  grouped.set(key, { lives: cur.lives + 1, totalSA: cur.totalSA + m.sumAssured });
                                });
                                groups = Array.from(grouped.entries()).map(([name, data]) => ({
                                  key: `grade-${name}`, name, lives: data.lives, avgSA: data.lives > 0 ? data.totalSA / data.lives : 0,
                                }));
                              } else if (grades.length > 0) {
                                groups = grades.map(g => ({ key: `grade-${g.grade}`, name: g.grade, lives: g.lives, avgSA: g.avgSumAssured }));
                              } else {
                                groups = [{ key: 'all', name: 'All employees', lives: bundle.headcountData?.totalLives ?? 0, avgSA: 0 }];
                              }
                            }
                            return groups.map(g => {
                              const allocPlanId = gradeAlloc[g.key] ?? gradeAlloc[g.name] ?? gradeAlloc['all'];
                              const plan = allocPlanId ? selPlans.find(p => p.planId === allocPlanId) : null;
                              const pp = plan ? selPriceRun?.byPlan?.[plan.planId] : null;
                              return (
                                <div key={g.key} className="grid items-center px-4 py-3 border-t border-border/40 hover:bg-muted/5 transition-colors" style={{ gridTemplateColumns: '1.4fr 1.2fr 0.7fr 0.9fr 1fr' }}>
                                  <span className="text-[12px] font-semibold text-foreground">{g.name}</span>
                                  <span className="text-[12px] text-muted-foreground truncate pr-2">{plan?.name ?? '—'}</span>
                                  <span className="text-[12px] tabular-nums text-foreground">{g.lives.toLocaleString('en-IN')}</span>
                                  <span className="text-[12px] tabular-nums text-foreground">{g.avgSA > 0 ? fmtINR(g.avgSA * g.lives) : '—'}</span>
                                  <span className="text-[12px] tabular-nums text-foreground">{pp ? fmtINR(pp.premium) : '—'}</span>
                                </div>
                              );
                            });
                          })()}
                        </div>
                      </div>

                      {/* ── Plans ── */}
                      {selPlans.length > 0 && (
                        <div className="flex flex-col gap-3">
                          <h3 className="text-sm font-semibold text-foreground">Plans</h3>
                          <div className="rounded-xl border border-border overflow-hidden">
                            <div className="grid items-center px-4 py-2 border-b border-border/40 bg-muted/10 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70"
                              style={{ gridTemplateColumns: '1.8fr 0.9fr 0.9fr 0.9fr' }}>
                              <span>Plan</span><span>Lives</span><span>Premium</span><span>Loss Ratio</span>
                            </div>
                            {selPlans.map(p => {
                              const pp = selPriceRun?.byPlan?.[p.planId];
                              return (
                                <div key={p.planId} className="grid items-center px-4 py-3 border-t border-border/40 hover:bg-muted/5 transition-colors"
                                  style={{ gridTemplateColumns: '1.8fr 0.9fr 0.9fr 0.9fr' }}>
                                  <div className="min-w-0 pr-2">
                                    <p className="text-[12px] font-semibold text-foreground truncate">{p.name}</p>
                                    <p className="text-[10px] text-muted-foreground font-mono">{p.planId.slice(-6).toUpperCase()}</p>
                                  </div>
                                  <span className="text-[12px] tabular-nums text-foreground">{pp ? pp.lives.toLocaleString('en-IN') : '—'}</span>
                                  <span className="text-[12px] tabular-nums text-foreground">{pp ? fmtINR(pp.premium) : '—'}</span>
                                  <span className="text-[12px] tabular-nums text-foreground">{pp ? `${(pp.effectiveDiscountPct * 100).toFixed(1)}%` : '—'}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* ── Rate Card ── */}
                      {(() => {
                        const vRateCards = bundle.actuaryPricing?.rateCards?.[selFrozen.id] ?? {};
                        const rcEntries = Object.entries(vRateCards);
                        if (rcEntries.length === 0) return null;
                        return (
                          <div className="flex flex-col gap-3">
                            <h3 className="text-sm font-semibold text-foreground">Rate Card</h3>
                            <div className="rounded-xl border border-border overflow-hidden">
                              <div className="grid items-center px-4 py-2 border-b border-border/40 bg-muted/10 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70"
                                style={{ gridTemplateColumns: '1.8fr 0.7fr 0.7fr 0.7fr 0.7fr 0.7fr' }}>
                                <span>Plan</span><span>Rate (‰)</span><span>GST</span><span>Tech. Prem.</span><span>Final (GST)</span><span>Per Life</span>
                              </div>
                              {rcEntries.map(([planId, rc]) => {
                                const plan = selPlans.find(p => p.planId === planId);
                                const pp = rc.perPlan;
                                return (
                                  <div key={planId} className="grid items-center px-4 py-3 border-t border-border/40 hover:bg-muted/5 transition-colors"
                                    style={{ gridTemplateColumns: '1.8fr 0.7fr 0.7fr 0.7fr 0.7fr 0.7fr' }}>
                                    <div className="min-w-0 pr-2">
                                      <p className="text-[12px] font-semibold text-foreground truncate">{plan?.name ?? planId.slice(-6).toUpperCase()}</p>
                                      {rc.card?.ref && <p className="text-[10px] text-muted-foreground">{rc.card.ref}</p>}
                                    </div>
                                    <span className="text-[12px] tabular-nums text-foreground">{rc.card?.mphBlendedPermille != null ? `${rc.card.mphBlendedPermille.toFixed(3)}` : '—'}</span>
                                    <span className="text-[12px] tabular-nums text-foreground">{rc.card?.gstPct != null ? `${(rc.card.gstPct * 100).toFixed(0)}%` : '—'}</span>
                                    <span className="text-[12px] tabular-nums text-foreground">{pp?.technicalPremium != null ? fmtINR(pp.technicalPremium) : '—'}</span>
                                    <span className="text-[12px] tabular-nums text-foreground">{pp?.finalInclGST != null ? fmtINR(pp.finalInclGST) : '—'}</span>
                                    <span className="text-[12px] tabular-nums text-foreground">{pp?.perLife != null ? fmtINR(pp.perLife) : '—'}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                  )}
                </div>
              );
            })()}

            {/* middleTab === 'audit' && <AuditLogTab /> */}
          </div>
          ) : null}

          {/* ── Workflow footer nav ─────────────────────────────────────────── */}
          {(() => {
            type QsSection = 'client' | 'intermediary' | 'policy';
            type FlatStep = { tab: MiddleTab; qs?: QsSection; label: string };
            const QS_STEP_LABELS: { qs: QsSection; label: string }[] = [
              { qs: 'client', label: 'Client / MPH Details' },
              { qs: 'intermediary', label: 'Intermediary Details' },
              { qs: 'policy', label: 'Policy & Product Details' },
            ];
            const FLAT_STEPS: FlatStep[] = [
              ...QS_STEP_LABELS.map(({ qs, label }) => ({ tab: 'quote-setup' as const, qs, label })),
              ...(['census', 'versions', 'negotiation'] as const).map((tab) => ({
                tab,
                label: MIDDLE_TABS.find(t => t.key === tab)?.label ?? tab,
              })),
            ];
            const currentIdx = FLAT_STEPS.findIndex(step =>
              step.tab === 'quote-setup' ? (middleTab === 'quote-setup' && step.qs === qsSection) : middleTab === step.tab
            );
            if (currentIdx === -1) return null;
            const prevStep = currentIdx > 0 ? FLAT_STEPS[currentIdx - 1] : null;
            const nextStep = currentIdx < FLAT_STEPS.length - 1 ? FLAT_STEPS[currentIdx + 1] : null;
            const goToStep = (step: FlatStep) => {
              setMiddleTab(step.tab);
              if (step.tab === 'quote-setup' && step.qs) setQsSection(step.qs);
            };
            return (
              <div className="shrink-0 bg-background border-t border-border/40 px-4 py-2.5 flex items-center justify-between">
                <div>
                  {prevStep && (
                    <Button variant="secondary" size="sm" onClick={() => goToStep(prevStep)} className="gap-1.5">
                      <ArrowLeft className="size-3.5" />
                      {prevStep.label}
                    </Button>
                  )}
                </div>
                <div>
                  {nextStep && (
                    <Button variant="secondary" size="sm" onClick={() => goToStep(nextStep)} className="gap-1.5">
                      {nextStep.label}
                      <ArrowRight className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Right — Readiness */}
        {/* <div className="w-72 shrink-0 border-l border-border/40 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto">
            <ReadinessPanel report={readiness} rfqId={rfqId} />
          </div>
        </div> */}
      </div>

      {/* Handoff to Proposal Modal */}
      {(() => {
        const frozen = [...quoteVersions].filter((v) => v.status === VersionStatus.FROZEN).sort((a, b) => b.versionNo - a.versionNo);
        const selFrozen = selectedFrozenVersionId
          ? (frozen.find(v => v.id === selectedFrozenVersionId) ?? frozen[0])
          : frozen[0];
        if (!selFrozen) return null;
        const selPlans = plans.filter(p => p.quoteVersionId === selFrozen.id);
        const selPriceRun = bundle.actuaryPricing?.byVersion?.[selFrozen.id] ?? null;
        return (
          <HandoffToProposalModal
            open={handoffModalOpen}
            onOpenChange={setHandoffModalOpen}
            rfqId={rfqId}
            bundle={bundle}
            frozenVersion={selFrozen}
            plans={selPlans}
            priceRun={selPriceRun ? {
              finalPremiumInclGst: selPriceRun.finalPremiumInclGst,
              perLifePremium: selPriceRun.perLifePremium,
              lives: selPriceRun.lives,
            } : null}
          />
        );
      })()}
    </div>
  );
}

// ─── Page entry ───────────────────────────────────────────────────────────────

export default function Rfq2DetailPage() {
  const { rfqId } = useParams<{ rfqId: string }>();

  return (
    <RfqBundleProvider rfqId={rfqId}>
      <Suspense fallback={null}>
        <Rfq2DetailInner />
      </Suspense>
    </RfqBundleProvider>
  );
}
