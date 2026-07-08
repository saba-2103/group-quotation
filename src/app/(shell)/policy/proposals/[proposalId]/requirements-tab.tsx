'use client';

import { useState, useMemo } from 'react';
import {
  User, Clock, RotateCcw, AlertTriangle, Filter,
  CheckCircle2, XCircle, Loader2, FileText, ShieldCheck,
  Ban, Circle, ChevronRight, X, Sparkles, Link2Off,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RequirementRow } from './overview-tab';
import { useRole } from '@/hooks/useRole';
import { useWaiverStore, type WaiverRequest } from '@/stores/waiverStore';
import { WaiverSection, WaiverDrawer } from '@/components/waivers/WaiverSection';
import type { ConfigTabData } from './config-tab';
import type { DocumentsTabData } from './documents-tab';
import type { PartiesTabData } from './parties-tab';
import { DocCollectionWorkbench } from '@/components/requirements/DocCollectionWorkbench';
import { PartyVerifWorkbench } from '@/components/requirements/PartyVerifWorkbench';

// ─── Types ────────────────────────────────────────────────────────────────────

type RequirementStatus = RequirementRow['status'];

// ─── Status style config ──────────────────────────────────────────────────────

// Left border + subtle card tint (keyed per status family)
const STATUS_BORDER_L: Record<RequirementStatus, string> = {
  BLOCKED:            'border-l-red-500',
  OPEN:               'border-l-amber-500',
  IN_PROGRESS:        'border-l-blue-500',
  EVIDENCE_SUBMITTED: 'border-l-blue-400',      // same blue family, lighter
  APPROVED:           'border-l-teal-500',
  WAIVED:             'border-l-violet-400',
  CLOSED:             'border-l-green-500',
  CANCELLED:          'border-l-border',
};

const STATUS_BG: Record<RequirementStatus, string> = {
  BLOCKED:            'bg-red-50/50',
  OPEN:               'bg-amber-50/40',
  IN_PROGRESS:        'bg-blue-50/40',
  EVIDENCE_SUBMITTED: 'bg-blue-50/20',
  APPROVED:           'bg-teal-50/30',
  WAIVED:             'bg-violet-50/20',
  CLOSED:             'bg-green-50/20',
  CANCELLED:          'bg-muted/5',
};

type ChipCfg = { label: string; cls: string; Icon: React.FC<{ className?: string }> };
const STATUS_CHIP: Record<RequirementStatus, ChipCfg> = {
  BLOCKED:            { label: 'Blocked',            Icon: XCircle,      cls: 'bg-red-50 text-red-700 border-red-200'                  },
  OPEN:               { label: 'Open',               Icon: Circle,       cls: 'bg-amber-50 text-amber-700 border-amber-200'            },
  IN_PROGRESS:        { label: 'In Progress',        Icon: Loader2,      cls: 'bg-blue-50 text-blue-700 border-blue-200'               },
  EVIDENCE_SUBMITTED: { label: 'Evidence Submitted', Icon: FileText,     cls: 'bg-blue-50/70 text-blue-700 border-blue-200'            },
  APPROVED:           { label: 'Approved',           Icon: CheckCircle2, cls: 'bg-teal-50 text-teal-700 border-teal-200'               },
  WAIVED:             { label: 'Waived',             Icon: ShieldCheck,  cls: 'bg-violet-50 text-violet-700 border-violet-200'         },
  CLOSED:             { label: 'Closed',             Icon: CheckCircle2, cls: 'bg-green-50 text-green-700 border-green-200'            },
  CANCELLED:          { label: 'Cancelled',          Icon: Ban,          cls: 'bg-muted/50 text-muted-foreground/50 border-border/40'  },
};

// ─── Group definitions ────────────────────────────────────────────────────────

type GroupKey = 'blocked' | 'open' | 'inprogress' | 'review' | 'resolved' | 'void';

const GROUPS: {
  key: GroupKey;
  label: string;
  dotCls: string;
  statuses: RequirementStatus[];
  terminal: boolean;
}[] = [
  { key: 'blocked',    label: 'Blocked',      dotCls: 'bg-red-500',                       statuses: ['BLOCKED'],                          terminal: false },
  { key: 'open',       label: 'Open',         dotCls: 'bg-amber-500',                     statuses: ['OPEN'],                             terminal: false },
  { key: 'inprogress', label: 'In Progress',  dotCls: 'bg-blue-500',                      statuses: ['IN_PROGRESS', 'EVIDENCE_SUBMITTED'], terminal: false },
  { key: 'review',     label: 'Under Review', dotCls: 'bg-teal-500',                      statuses: ['APPROVED'],                         terminal: false },
  { key: 'resolved',   label: 'Resolved',     dotCls: 'bg-gradient-to-r from-green-500 to-violet-400', statuses: ['CLOSED', 'WAIVED'],   terminal: true  },
  { key: 'void',       label: 'Void',         dotCls: 'bg-muted-foreground/40',            statuses: ['CANCELLED'],                        terminal: true  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TYPE_LABELS: Record<string, string> = {
  PROPOSAL_CONFIG:     'Deal Setup',
  CENSUS_PRICING:      'Census & Pricing',
  FUNDS_INITIAL:       'Initial Funds Receipt',
  FUNDS_RECEIPT:       'Funds Receipt',
  KYC_VERIFICATION:    'KYC & AML Verification',
  DOCUMENT_COLLECTION: 'Document Collection',
  SIGNATORIES:         'Signatories & Consent',
};

function relTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m  = Math.floor(ms / 60_000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}d ago` : `${Math.floor(d / 30)}mo ago`;
}

function slaStatus(slaDateStr: string): { label: string; cls: string } | null {
  const sla  = new Date(slaDateStr + 'T23:59:59');
  const diff = sla.getTime() - Date.now();
  const days = Math.ceil(diff / 86_400_000);
  const hrs  = Math.ceil(diff / 3_600_000);

  if (diff < 0) {
    const ago = Math.abs(days);
    return { label: ago === 0 ? 'Overdue' : `Overdue ${ago}d`, cls: 'bg-red-50 text-red-700 border-red-200' };
  }
  if (hrs <= 24) {
    return { label: hrs <= 2 ? `Due in ${hrs}h` : 'Due today', cls: 'bg-red-50 text-red-700 border-red-200' };
  }
  if (days <= 3) {
    return { label: `${days}d left`, cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  }
  return { label: `${days}d left`, cls: 'bg-muted text-muted-foreground border-border' };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatusChip({ status }: { status: RequirementStatus }) {
  const { label, cls, Icon } = STATUS_CHIP[status];
  return (
    <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap', cls)}>
      <Icon className="size-2.5 shrink-0" />
      {label}
    </span>
  );
}

function SlaChip({ slaDate }: { slaDate: string }) {
  const info = slaStatus(slaDate);
  if (!info) return null;
  return (
    <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium', info.cls)}>
      <Clock className="size-2.5 shrink-0" />
      {info.label}
    </span>
  );
}

// ─── Requirement card ─────────────────────────────────────────────────────────

const ACTIVE_STATUSES = new Set<RequirementStatus>([
  'BLOCKED', 'OPEN', 'IN_PROGRESS', 'EVIDENCE_SUBMITTED', 'APPROVED',
]);

const WAIVEABLE_SET = new Set<RequirementStatus>(['OPEN', 'IN_PROGRESS', 'EVIDENCE_SUBMITTED']);
const OPS_ROLE_SET  = new Set(['OPS', 'SENIOR_OPS', 'OPS_MEMBER', 'MEDICAL_OPS']);

function RequirementCard({
  req,
  waiver,
  canWaive,
  onDetailClick,
  onWaiveClick,
}: {
  req: RequirementRow;
  waiver?: WaiverRequest;
  canWaive?: boolean;
  onDetailClick: (r: RequirementRow) => void;
  onWaiveClick?: (r: RequirementRow) => void;
}) {
  const isCancelled = req.status === 'CANCELLED';
  const isWaived    = req.status === 'WAIVED';
  const showFooter  = !isCancelled && !isWaived &&
    (waiver?.status === 'PENDING' || (canWaive && WAIVEABLE_SET.has(req.status)));

  return (
    <div
      onClick={() => onDetailClick(req)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') onDetailClick(req); }}
      className={cn(
        'relative rounded-lg border border-l-4 cursor-pointer transition-colors',
        'hover:shadow-sm focus:outline-none focus:ring-1 focus:ring-ring',
        STATUS_BORDER_L[req.status],
        STATUS_BG[req.status],
        isCancelled && 'opacity-50',
      )}
    >
      <div className="px-4 py-3">
        {/* ── Row 1: title + tags ── */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className={cn(
                'text-sm font-semibold',
                isCancelled ? 'text-muted-foreground' : 'text-foreground',
              )}>
                {req.label}
              </span>

              {/* Mint-gating tag: only show when still active */}
              {req.isMintGating && ACTIVE_STATUSES.has(req.status) && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 border border-amber-300">
                  Mint-gating
                </span>
              )}

              {/* WAIVED: authority-excused distinction */}
              {isWaived && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide bg-violet-100 text-violet-700 border border-violet-200">
                  <ShieldCheck className="size-2.5" /> Waived
                </span>
              )}

              {/* Waiver-pending badge */}
              {waiver?.status === 'PENDING' && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide bg-amber-100 text-amber-800 border border-amber-300">
                  <Clock className="size-2.5" /> Waiver Requested
                </span>
              )}

              {/* CANCELLED: not-applicable distinction */}
              {isCancelled && (
                <span className="text-[10px] text-muted-foreground italic">Not applicable for this scheme</span>
              )}
            </div>

            {/* ── BLOCKED dependency ── */}
            {req.status === 'BLOCKED' && req.dependsOn && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                <Link2Off className="size-3 text-red-500 shrink-0" />
                Waiting on:{' '}
                <span className="font-medium text-foreground">{req.dependsOn}</span>
              </p>
            )}

            {/* ── Regression indicator ── */}
            {req.hadRegression && req.status !== 'CLOSED' && (
              <p className="flex items-center gap-1 text-[10px] text-red-600 mt-0.5">
                <RotateCcw className="size-2.5 shrink-0" /> Previously closed — reopened
              </p>
            )}

            {/* ── Meta row ── */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1.5 text-[11px] text-muted-foreground">
              {req.assignee ? (
                <span className="flex items-center gap-1">
                  <User className="size-3 shrink-0" />
                  {req.assignee}
                </span>
              ) : (
                <span className="italic">Unassigned</span>
              )}
              {req.openedAt && (
                <>
                  <span>·</span>
                  <span>Opened {relTime(req.openedAt)}</span>
                </>
              )}
            </div>
          </div>

          {/* ── Right column: status chip + SLA ── */}
          <div className="flex flex-col items-end gap-1.5 shrink-0 mt-0.5">
            <StatusChip status={req.status} />
            {req.slaDate && ACTIVE_STATUSES.has(req.status) && (
              <SlaChip slaDate={req.slaDate} />
            )}
            <ChevronRight className="size-3.5 text-muted-foreground/40 mt-0.5" />
          </div>
        </div>
      </div>

      {/* Waiver footer */}
      {showFooter && (
        <div
          className="px-4 py-2 border-t border-border/20 bg-muted/5 flex items-center justify-between"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-[10px] flex items-center gap-1.5 text-violet-700">
            <ShieldCheck className="size-3 shrink-0" />
            {waiver?.status === 'PENDING'
              ? 'Waiver request pending approval'
              : 'Authority waiver available'}
          </span>
          {onWaiveClick && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onWaiveClick(req); }}
              className="text-[10px] font-semibold text-violet-700 hover:text-violet-900 underline underline-offset-2 ml-2"
            >
              {waiver?.status === 'PENDING' ? 'Review →' : 'Waive →'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Group section ────────────────────────────────────────────────────────────

function GroupSection({
  label,
  dotCls,
  items,
  waivers,
  canWaiveAny,
  onDetailClick,
  onWaiveClick,
}: {
  label: string;
  dotCls: string;
  items: RequirementRow[];
  waivers: Record<string, WaiverRequest>;
  canWaiveAny: boolean;
  onDetailClick: (r: RequirementRow) => void;
  onWaiveClick: (r: RequirementRow) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {/* Group header */}
      <div className="flex items-center gap-2 px-1">
        <div className={cn('size-2 rounded-full shrink-0', dotCls)} />
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <span className="text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full tabular-nums">
          {items.length}
        </span>
      </div>
      {/* Cards */}
      <div className="flex flex-col gap-2">
        {items.map((req) => (
          <RequirementCard
            key={req.id}
            req={req}
            waiver={waivers[req.id]}
            canWaive={canWaiveAny && WAIVEABLE_SET.has(req.status as RequirementStatus)}
            onDetailClick={onDetailClick}
            onWaiveClick={onWaiveClick}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Detail drawer ────────────────────────────────────────────────────────────

function RequirementDrawer({
  req,
  proposalId,
  role,
  userId,
  userName,
  configData,
  documentsData,
  partiesData,
  onClose,
}: {
  req: RequirementRow | null;
  proposalId: string;
  role: string;
  userId: string;
  userName: string;
  configData?: ConfigTabData;
  documentsData?: DocumentsTabData;
  partiesData?: PartiesTabData;
  onClose: () => void;
}) {
  if (!req) return null;

  const chip = STATUS_CHIP[req.status];
  const ChipIcon = chip.Icon;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/20 z-40"
        aria-hidden
        onClick={onClose}
      />
      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-96 max-w-[90vw] bg-background border-l border-border shadow-xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <span className="text-sm font-semibold text-foreground">Requirement Detail</span>
          <button
            onClick={onClose}
            className="rounded-md p-1 hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="size-4 text-muted-foreground" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Type */}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
              Requirement Type
            </p>
            <p className="text-base font-semibold text-foreground">{req.label}</p>
            <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{req.typeKey}</p>
          </div>

          {/* Status */}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
              Status
            </p>
            <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium', chip.cls)}>
              <ChipIcon className="size-3.5" />
              {chip.label}
            </span>
          </div>

          {/* Assignee */}
          {req.assignee && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                Assignee
              </p>
              <p className="flex items-center gap-2 text-sm text-foreground">
                <User className="size-3.5 text-muted-foreground" /> {req.assignee}
              </p>
            </div>
          )}

          {/* Dependency */}
          {req.status === 'BLOCKED' && req.dependsOn && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                Blocked On
              </p>
              <p className="flex items-center gap-2 text-sm text-foreground">
                <Link2Off className="size-3.5 text-red-500" /> {req.dependsOn}
              </p>
            </div>
          )}

          {/* SLA */}
          {req.slaDate && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                SLA Date
              </p>
              <div className="flex items-center gap-2">
                <p className="text-sm text-foreground">{req.slaDate}</p>
                <SlaChip slaDate={req.slaDate} />
              </div>
            </div>
          )}

          {/* Last computed */}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
              Last Computed
            </p>
            <p className="text-sm text-foreground">{relTime(req.lastComputedAt)}</p>
          </div>

          {/* Regression flag */}
          {req.hadRegression && (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50">
              <AlertTriangle className="size-3.5 text-red-600 shrink-0 mt-0.5" />
              <p className="text-xs text-red-700">This requirement was previously closed and has since reopened.</p>
            </div>
          )}

          {/* Workbench — Document Collection */}
          {req.typeKey === 'DOCUMENT_COLLECTION' && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                Document Collection
              </p>
              <DocCollectionWorkbench
                requirementId={req.id}
                scopeType="PROPOSAL"
                proposalId={proposalId}
                requiredPack={documentsData?.requiredPack}
                existingDocs={documentsData?.documents}
                signers={configData?.proposalConfig.signers}
                snapshotFrozen={configData?.proposalConfig.snapshotFrozen}
                effectiveDate={configData?.proposalConfig.fields.effectiveDate}
                role={role}
                userId={userId}
                userName={userName}
              />
            </div>
          )}

          {/* Workbench — KYC / Party Verification */}
          {req.typeKey === 'KYC_VERIFICATION' && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                Party Verification
              </p>
              <PartyVerifWorkbench
                requirementId={req.id}
                proposalId={proposalId}
                partyData={partiesData?.mph}
                role={role}
              />
            </div>
          )}

          {/* Workbench placeholder for other types */}
          {req.typeKey !== 'DOCUMENT_COLLECTION' && req.typeKey !== 'KYC_VERIFICATION' && (
            <div className="mt-4 px-4 py-5 rounded-xl border border-dashed border-border/60 bg-muted/10 flex flex-col items-center gap-2 text-center">
              <Filter className="size-5 text-muted-foreground/40" />
              <p className="text-xs font-medium text-muted-foreground">Full step-by-step workbench</p>
              <p className="text-[10px] text-muted-foreground/70">Separate build.</p>
            </div>
          )}

          {/* Waiver section */}
          {(req.status !== 'BLOCKED' && req.status !== 'CANCELLED' && req.status !== 'CLOSED') && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                Authority Waiver
              </p>
              <WaiverSection
                requirementId={req.id}
                requirementLabel={req.label}
                requirementType={req.typeKey}
                requirementStatus={req.status}
                isMintGating={req.isMintGating}
                scopeType="PROPOSAL"
                proposalId={proposalId}
                role={role}
                userId={userId}
                userName={userName}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─── All-resolved banner ──────────────────────────────────────────────────────

function AllResolvedBanner() {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-green-200 bg-green-50">
      <Sparkles className="size-4 text-green-600 shrink-0" />
      <div>
        <p className="text-sm font-semibold text-green-800">All requirements resolved — ready to mint</p>
        <p className="text-xs text-green-700 mt-0.5">Every mint-gate requirement has been closed or waived.</p>
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function RequirementsTab({
  requirements,
  proposalId,
  configData,
  documentsData,
  partiesData,
}: {
  requirements: RequirementRow[];
  proposalId: string;
  configData?: ConfigTabData;
  documentsData?: DocumentsTabData;
  partiesData?: PartiesTabData;
}) {
  const [selectedReq, setSelectedReq] = useState<RequirementRow | null>(null);
  const [waiverReq,   setWaiverReq]   = useState<RequirementRow | null>(null);
  const [filterType,  setFilterType]  = useState<string>('ALL');
  const [showTerminal, setShowTerminal] = useState(false);

  const { role, userId, userName } = useRole();
  const waiverItems = useWaiverStore((s) => s.requests);
  const waiverByReq = useMemo(() => {
    const map: Record<string, WaiverRequest> = {};
    Object.values(waiverItems).forEach((w) => {
      if (w.proposalId === proposalId && w.scopeType === 'PROPOSAL') {
        map[w.requirementId] = w;
      }
    });
    return map;
  }, [waiverItems, proposalId]);

  const canWaiveAny = OPS_ROLE_SET.has(role);

  // Terminal statuses (hidden by default — "good" and "void")
  const TERMINAL = new Set<RequirementStatus>(['CLOSED', 'WAIVED', 'CANCELLED']);

  // All non-void resolved?
  const nonVoid       = requirements.filter((r) => r.status !== 'CANCELLED');
  const allResolved   = nonVoid.length > 0 && nonVoid.every((r) => r.status === 'CLOSED' || r.status === 'WAIVED');

  // Unique type keys for filter dropdown
  const typeKeys = [...new Set(requirements.map((r) => r.typeKey))];

  // Filtered set (type filter + show-terminal gate)
  const filtered = requirements
    .filter((r) => showTerminal || !TERMINAL.has(r.status))
    .filter((r) => filterType === 'ALL' || r.typeKey === filterType);

  const visibleCount  = filtered.length;
  const hiddenTerminal = requirements.filter((r) => TERMINAL.has(r.status)).length;

  return (
    <div className="flex flex-col gap-4">
      {/* ── All-resolved banner ── */}
      {allResolved && <AllResolvedBanner />}

      {/* ── Filter bar ── */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Type filter */}
        <div className="flex items-center gap-1.5">
          <Filter className="size-3.5 text-muted-foreground shrink-0" />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="h-8 text-xs rounded-md border border-input bg-background px-2.5 focus:outline-none focus:ring-1 focus:ring-ring text-foreground"
          >
            <option value="ALL">All types</option>
            {typeKeys.map((k) => (
              <option key={k} value={k}>{TYPE_LABELS[k] ?? k}</option>
            ))}
          </select>
        </div>

        {/* Count */}
        <span className="text-xs text-muted-foreground">
          {visibleCount} of {requirements.length} shown
          {!showTerminal && hiddenTerminal > 0 && (
            <> · <span className="text-muted-foreground/60">{hiddenTerminal} terminal hidden</span></>
          )}
        </span>

        {/* Show terminal toggle */}
        <label className="flex items-center gap-2 cursor-pointer ml-auto select-none">
          <button
            role="switch"
            aria-checked={showTerminal}
            onClick={() => setShowTerminal((v) => !v)}
            className={cn(
              'relative inline-flex h-4 w-7 items-center rounded-full transition-colors focus:outline-none focus:ring-1 focus:ring-ring',
              showTerminal ? 'bg-primary' : 'bg-input',
            )}
          >
            <span
              className={cn(
                'inline-block size-3 rounded-full bg-white shadow transition-transform',
                showTerminal ? 'translate-x-3.5' : 'translate-x-0.5',
              )}
            />
          </button>
          <span className="text-xs text-muted-foreground">Show resolved &amp; void</span>
        </label>
      </div>

      {/* ── Empty state (after filter) ── */}
      {visibleCount === 0 && (
        <div className="rounded-xl border border-border/40 px-4 py-12 flex flex-col items-center gap-2 text-muted-foreground">
          <CheckCircle2 className="size-6 text-green-500" />
          <p className="text-sm font-medium">
            {requirements.length === 0
              ? 'No requirements have been raised yet.'
              : 'No requirements match the current filter.'}
          </p>
          {filterType !== 'ALL' && (
            <button
              onClick={() => setFilterType('ALL')}
              className="text-xs text-primary hover:underline mt-1"
            >
              Clear filter
            </button>
          )}
        </div>
      )}

      {/* ── Grouped cards ── */}
      {visibleCount > 0 && (
        <div className="flex flex-col gap-5">
          {GROUPS.map((group) => {
            if (group.terminal && !showTerminal) return null;
            const items = filtered.filter((r) => (group.statuses as string[]).includes(r.status));
            return (
              <GroupSection
                key={group.key}
                label={group.label}
                dotCls={group.dotCls}
                items={items}
                waivers={waiverByReq}
                canWaiveAny={canWaiveAny}
                onDetailClick={setSelectedReq}
                onWaiveClick={setWaiverReq}
              />
            );
          })}
        </div>
      )}

      {/* ── Detail drawer ── */}
      <RequirementDrawer
        req={selectedReq}
        proposalId={proposalId}
        role={role}
        userId={userId}
        userName={userName}
        configData={configData}
        documentsData={documentsData}
        partiesData={partiesData}
        onClose={() => setSelectedReq(null)}
      />

      {/* ── Waiver drawer ── */}
      {waiverReq && (
        <WaiverDrawer
          requirementId={waiverReq.id}
          requirementLabel={waiverReq.label}
          requirementType={waiverReq.typeKey}
          requirementStatus={waiverReq.status}
          isMintGating={waiverReq.isMintGating}
          scopeType="PROPOSAL"
          proposalId={proposalId}
          role={role}
          userId={userId}
          userName={userName}
          onClose={() => setWaiverReq(null)}
        />
      )}
    </div>
  );
}
