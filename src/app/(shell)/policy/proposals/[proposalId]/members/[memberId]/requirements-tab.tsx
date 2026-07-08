'use client';

import { useState, useMemo } from 'react';
import {
  CheckCircle2, XCircle, Loader2, FileText, ShieldCheck,
  Ban, Circle, Clock, AlertTriangle, Filter, ChevronRight,
  X, User, RotateCcw, Link2Off, Wrench, Sparkles,
  AlertCircle, EyeOff,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useRole } from '@/hooks/useRole';
import { useParams } from 'next/navigation';
import { useWaiverStore, type WaiverRequest } from '@/stores/waiverStore';
import { WaiverSection, WaiverDrawer } from '@/components/waivers/WaiverSection';
import { DocCollectionWorkbench } from '@/components/requirements/DocCollectionWorkbench';
import { DataFixWorkbench } from '@/components/requirements/DataFixWorkbench';
import { MedicalEvidenceWorkbench } from '@/components/requirements/MedicalEvidenceWorkbench';
import { useDocCollectionStore } from '@/stores/docCollectionStore';
import { useDataFixStore } from '@/stores/dataFixStore';
import { useMedicalEvidenceStore } from '@/stores/medicalEvidenceStore';

// ─── Types ────────────────────────────────────────────────────────────────────

export type MemberReqStatus =
  | 'BLOCKED' | 'OPEN' | 'IN_PROGRESS' | 'EVIDENCE_SUBMITTED'
  | 'APPROVED' | 'WAIVED' | 'CLOSED' | 'CANCELLED';

export type MemberReqType =
  | 'DATA_FIX' | 'MEDICAL_EVIDENCE' | 'ADDITIONAL_INFO'
  | 'CONSENT' | 'PAYMENT' | 'DOCUMENT_COLLECTION';

export interface MemberRequirementRow {
  id: string;
  type: MemberReqType;
  status: MemberReqStatus;
  openedAt: string;
  lastComputedAt: string;
  assignee?: string;
  slaDate?: string;
  hadRegression?: boolean;
  dependsOn?: string;
  // DATA_FIX
  df_fieldName?: string;
  df_reason?: 'MISSING' | 'MALFORMED' | 'OUT_OF_RANGE';
  df_blocks?: 'PRICING' | 'CLASSIFICATION' | 'BOTH';
  df_currentValue?: string;
  df_repairRoundsUsed?: number;
  df_repairRoundsMax?: number;
  /** Computed: set to true when the data-fix store phase reaches EXHAUSTED */
  df_exhausted?: boolean;
  // MEDICAL_EVIDENCE
  me_kind?: 'MEF' | 'MER' | 'ECG' | 'LAB' | 'TMT' | 'ECHO' | 'XRAY' | 'OTHER';
  me_origin?: 'INITIAL' | 'FURTHER';
  me_dispatchStatus?: 'NOT_DISPATCHED' | 'DISPATCHED' | 'RECEIVED' | 'REVIEWED';
  me_dispatchedAt?: string;
  // ADDITIONAL_INFO
  ai_requestClass?: 'MEDICAL' | 'FINANCIAL';
  ai_requestedField?: string;
  ai_origin?: 'INITIAL' | 'FURTHER';
  // CONSENT
  co_consentType?: 'MEMBER_ACCEPTANCE' | 'COUNTER_OFFER_ACCEPTANCE' | 'GCL_ENROLMENT';
  co_signer?: string;
  co_signedAt?: string;
  // PAYMENT
  pa_expectedAmount?: number;
  pa_receivedAmount?: number;
  pa_verified?: boolean;
  // DOCUMENT_COLLECTION
  dc_docType?: string;
  dc_completionRule?: 'MANDATORY' | 'CONDITIONAL' | 'OPTIONAL';
  dc_docStatus?: 'PENDING' | 'UPLOADED' | 'VERIFIED' | 'REJECTED';
}

// ─── Display config — status ──────────────────────────────────────────────────

const STATUS_BORDER_L: Record<MemberReqStatus, string> = {
  BLOCKED:            'border-l-red-500',
  OPEN:               'border-l-amber-500',
  IN_PROGRESS:        'border-l-blue-500',
  EVIDENCE_SUBMITTED: 'border-l-blue-400',
  APPROVED:           'border-l-teal-500',
  WAIVED:             'border-l-violet-400',
  CLOSED:             'border-l-green-500',
  CANCELLED:          'border-l-border',
};

const STATUS_BG: Record<MemberReqStatus, string> = {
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
const STATUS_CHIP: Record<MemberReqStatus, ChipCfg> = {
  BLOCKED:            { label: 'Blocked',            Icon: XCircle,      cls: 'bg-red-50 text-red-700 border-red-200'                 },
  OPEN:               { label: 'Open',               Icon: Circle,       cls: 'bg-amber-50 text-amber-700 border-amber-200'           },
  IN_PROGRESS:        { label: 'In Progress',        Icon: Loader2,      cls: 'bg-blue-50 text-blue-700 border-blue-200'              },
  EVIDENCE_SUBMITTED: { label: 'Evidence Submitted', Icon: FileText,     cls: 'bg-blue-50/70 text-blue-700 border-blue-200'           },
  APPROVED:           { label: 'Approved',           Icon: CheckCircle2, cls: 'bg-teal-50 text-teal-700 border-teal-200'              },
  WAIVED:             { label: 'Waived',             Icon: ShieldCheck,  cls: 'bg-violet-50 text-violet-700 border-violet-200'        },
  CLOSED:             { label: 'Closed',             Icon: CheckCircle2, cls: 'bg-green-50 text-green-700 border-green-200'           },
  CANCELLED:          { label: 'Cancelled',          Icon: Ban,          cls: 'bg-muted/50 text-muted-foreground/50 border-border/40' },
};

// ─── Display config — types ───────────────────────────────────────────────────

const TYPE_LABELS: Record<MemberReqType, string> = {
  DATA_FIX:            'Data Fix',
  MEDICAL_EVIDENCE:    'Medical Evidence',
  ADDITIONAL_INFO:     'Additional Information',
  CONSENT:             'Consent',
  PAYMENT:             'Payment Verification',
  DOCUMENT_COLLECTION: 'Document Collection',
};

// ─── Groups (same model as proposal requirements tab) ─────────────────────────

type GroupKey = 'blocked' | 'open' | 'inprogress' | 'review' | 'resolved' | 'void';

const GROUPS: {
  key: GroupKey;
  label: string;
  dotCls: string;
  statuses: MemberReqStatus[];
  terminal: boolean;
}[] = [
  { key: 'blocked',    label: 'Blocked',      dotCls: 'bg-red-500',         statuses: ['BLOCKED'],                          terminal: false },
  { key: 'open',       label: 'Open',         dotCls: 'bg-amber-500',       statuses: ['OPEN'],                             terminal: false },
  { key: 'inprogress', label: 'In Progress',  dotCls: 'bg-blue-500',        statuses: ['IN_PROGRESS', 'EVIDENCE_SUBMITTED'], terminal: false },
  { key: 'review',     label: 'Under Review', dotCls: 'bg-teal-500',        statuses: ['APPROVED'],                         terminal: false },
  { key: 'resolved',   label: 'Resolved',     dotCls: 'bg-gradient-to-r from-green-500 to-violet-400', statuses: ['CLOSED', 'WAIVED'], terminal: true },
  { key: 'void',       label: 'Void',         dotCls: 'bg-muted-foreground/40', statuses: ['CANCELLED'],                    terminal: true  },
];

const ACTIVE_STATUSES = new Set<MemberReqStatus>([
  'BLOCKED', 'OPEN', 'IN_PROGRESS', 'EVIDENCE_SUBMITTED', 'APPROVED',
]);

// ─── Helpers ──────────────────────────────────────────────────────────────────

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
  if (hrs <= 24)  return { label: hrs <= 2 ? `Due in ${hrs}h` : 'Due today', cls: 'bg-red-50 text-red-700 border-red-200' };
  if (days <= 3)  return { label: `${days}d left`, cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  return { label: `${days}d left`, cls: 'bg-muted text-muted-foreground border-border' };
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function elapsedDays(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

// ─── Shared chips ─────────────────────────────────────────────────────────────

function StatusChip({ status }: { status: MemberReqStatus }) {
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

// ─── Type-specific detail renderers ──────────────────────────────────────────

const DF_REASON_CFG = {
  MISSING:      { label: 'Missing',       cls: 'bg-red-50 text-red-700 border-red-200' },
  MALFORMED:    { label: 'Malformed',     cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  OUT_OF_RANGE: { label: 'Out of Range',  cls: 'bg-orange-50 text-orange-700 border-orange-200' },
};

const DF_BLOCKS_CFG = {
  PRICING:        { label: 'Blocks Pricing',                   cls: 'bg-red-100 text-red-800 border-red-300' },
  CLASSIFICATION: { label: 'Blocks Classification',            cls: 'bg-amber-100 text-amber-800 border-amber-300' },
  BOTH:           { label: 'Blocks Pricing & Classification',  cls: 'bg-red-100 text-red-800 border-red-300' },
};

const ME_KIND_LABELS: Record<string, string> = {
  MEF: 'Medical Exam Form (MEF)', MER: 'Medical Examiner Report (MER)',
  ECG: 'ECG', LAB: 'Lab Report', TMT: 'Treadmill Test (TMT)',
  ECHO: 'Echocardiogram', XRAY: 'Chest X-Ray', OTHER: 'Other',
};

const CO_TYPE_LABELS: Record<string, string> = {
  MEMBER_ACCEPTANCE:        'Member Acceptance',
  COUNTER_OFFER_ACCEPTANCE: 'Counter-Offer Acceptance',
  GCL_ENROLMENT:            'GCL Enrolment Declaration',
};

const DC_STATUS_CFG: Record<string, { label: string; cls: string }> = {
  PENDING:   { label: 'Pending',   cls: 'text-amber-700' },
  UPLOADED:  { label: 'Uploaded',  cls: 'text-blue-700'  },
  VERIFIED:  { label: 'Verified',  cls: 'text-green-700' },
  REJECTED:  { label: 'Rejected',  cls: 'text-red-700'   },
};

const DC_RULE_CFG: Record<string, { label: string; cls: string }> = {
  MANDATORY:   { label: 'Mandatory',   cls: 'bg-red-50 text-red-700 border-red-200' },
  CONDITIONAL: { label: 'Conditional', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  OPTIONAL:    { label: 'Optional',    cls: 'bg-muted text-muted-foreground border-border' },
};

// DATA_FIX detail
function DataFixDetail({ req }: { req: MemberRequirementRow }) {
  const reasonCfg = req.df_reason ? DF_REASON_CFG[req.df_reason] : null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
      {req.df_fieldName && (
        <span className="font-mono text-[11px] bg-muted border border-border px-1.5 py-0.5 rounded text-foreground">
          {req.df_fieldName}
        </span>
      )}
      {reasonCfg && (
        <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded border', reasonCfg.cls)}>
          {reasonCfg.label}
        </span>
      )}
    </div>
  );
}

// MEDICAL_EVIDENCE detail
const OVERDUE_DISPATCH_DAYS = 5;

function MedicalEvidenceDetail({ req }: { req: MemberRequirementRow }) {
  const kindLabel = req.me_kind ? ME_KIND_LABELS[req.me_kind] ?? req.me_kind : null;
  const isDispatched = req.me_dispatchStatus === 'DISPATCHED' && req.me_dispatchedAt;
  const daysAwaited  = isDispatched ? elapsedDays(req.me_dispatchedAt!) : 0;
  const isOverdue    = isDispatched && daysAwaited > OVERDUE_DISPATCH_DAYS;

  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
      {kindLabel && (
        <span className="text-[11px] font-medium text-foreground bg-muted border border-border px-1.5 py-0.5 rounded">
          {kindLabel}
        </span>
      )}
      {/* Origin — FURTHER is amber to signal escalation */}
      {req.me_origin === 'INITIAL' && (
        <span className="text-[10px] text-muted-foreground bg-muted border border-border/60 px-1.5 py-0.5 rounded">
          Initial request
        </span>
      )}
      {req.me_origin === 'FURTHER' && (
        <span className="text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded">
          Further request
        </span>
      )}
      {/* Dispatch status */}
      {req.me_dispatchStatus === 'NOT_DISPATCHED' && (
        <span className="text-[10px] text-muted-foreground italic">Awaiting dispatch</span>
      )}
      {req.me_dispatchStatus === 'RECEIVED' && (
        <span className="text-[10px] font-medium bg-teal-50 text-teal-700 border border-teal-200 px-1.5 py-0.5 rounded">
          Received
        </span>
      )}
      {req.me_dispatchStatus === 'REVIEWED' && (
        <span className="text-[10px] font-medium bg-green-50 text-green-700 border border-green-200 px-1.5 py-0.5 rounded">
          Reviewed
        </span>
      )}
      {/* Elapsed / overdue */}
      {isDispatched && !isOverdue && (
        <span className="text-[10px] text-muted-foreground">
          Dispatched {daysAwaited}d ago
        </span>
      )}
      {isOverdue && (
        <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-red-50 text-red-700 border border-red-200 px-1.5 py-0.5 rounded">
          <AlertCircle className="size-2.5 shrink-0" />
          {daysAwaited}d awaited — overdue
        </span>
      )}
    </div>
  );
}

// ADDITIONAL_INFO detail
function AdditionalInfoDetail({ req, canViewFinancial }: { req: MemberRequirementRow; canViewFinancial: boolean }) {
  const isFinancial = req.ai_requestClass === 'FINANCIAL';
  const canView = !isFinancial || canViewFinancial;

  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
      {/* Request class */}
      {req.ai_requestClass === 'MEDICAL' && (
        <span className="text-[10px] bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded font-medium">
          Medical
        </span>
      )}
      {isFinancial && (
        <span className="text-[10px] bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded font-medium">
          Financial
        </span>
      )}

      {/* Requested field */}
      {canView && req.ai_requestedField && (
        <span className="text-[11px] text-foreground">{req.ai_requestedField}</span>
      )}
      {!canView && (
        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground italic">
          <EyeOff className="size-2.5" />
          Financial details — restricted to authorised roles
        </span>
      )}

      {/* Origin */}
      {req.ai_origin === 'FURTHER' && (
        <span className="text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded">
          Follow-up
        </span>
      )}
    </div>
  );
}

// CONSENT detail
function ConsentDetail({ req }: { req: MemberRequirementRow }) {
  return (
    <div className="flex flex-col gap-1 mt-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {req.co_consentType && (
          <span className="text-[11px] font-medium text-foreground">
            {CO_TYPE_LABELS[req.co_consentType] ?? req.co_consentType}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
        {req.co_signer && (
          <span className="flex items-center gap-1">
            <User className="size-3 shrink-0" />
            Signer: <span className="font-medium text-foreground ml-0.5">{req.co_signer}</span>
          </span>
        )}
        {req.co_signedAt ? (
          <span className="text-green-700 font-medium">Signed {fmtDate(req.co_signedAt)}</span>
        ) : (
          <span className="italic">Awaiting signature</span>
        )}
      </div>
    </div>
  );
}

// PAYMENT detail
function PaymentDetail({ req }: { req: MemberRequirementRow }) {
  function fmtINR(n: number) { return `₹${n.toLocaleString('en-IN')}`; }

  return (
    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs">
      {req.pa_expectedAmount != null && (
        <span className="text-muted-foreground">
          Expected: <span className="font-medium text-foreground">{fmtINR(req.pa_expectedAmount)}</span>
        </span>
      )}
      {req.pa_receivedAmount != null && (
        <span className="text-muted-foreground">
          Received: <span className="font-medium text-foreground">{fmtINR(req.pa_receivedAmount)}</span>
        </span>
      )}
      {req.pa_verified != null && (
        req.pa_verified
          ? <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-green-50 text-green-700 border border-green-200 px-1.5 py-0.5 rounded"><CheckCircle2 className="size-2.5" />Funds confirmed</span>
          : <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded"><AlertTriangle className="size-2.5" />Pending verification</span>
      )}
    </div>
  );
}

// DOCUMENT_COLLECTION detail
function DocumentCollectionDetail({ req }: { req: MemberRequirementRow }) {
  const ruleCfg   = req.dc_completionRule ? DC_RULE_CFG[req.dc_completionRule]  : null;
  const statusCfg = req.dc_docStatus      ? DC_STATUS_CFG[req.dc_docStatus]     : null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
      {req.dc_docType && (
        <span className="text-[11px] font-medium text-foreground">{req.dc_docType}</span>
      )}
      {ruleCfg && (
        <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded border', ruleCfg.cls)}>
          {ruleCfg.label}
        </span>
      )}
      {statusCfg && (
        <span className={cn('text-[10px] font-medium', statusCfg.cls)}>
          {statusCfg.label}
        </span>
      )}
    </div>
  );
}

// Dispatch to the right detail renderer
function TypeDetail({ req, canViewFinancial }: { req: MemberRequirementRow; canViewFinancial: boolean }) {
  switch (req.type) {
    case 'DATA_FIX':            return <DataFixDetail req={req} />;
    case 'MEDICAL_EVIDENCE':    return <MedicalEvidenceDetail req={req} />;
    case 'ADDITIONAL_INFO':     return <AdditionalInfoDetail req={req} canViewFinancial={canViewFinancial} />;
    case 'CONSENT':             return <ConsentDetail req={req} />;
    case 'PAYMENT':             return <PaymentDetail req={req} />;
    case 'DOCUMENT_COLLECTION': return <DocumentCollectionDetail req={req} />;
    default:                    return null;
  }
}

const WAIVEABLE_SET = new Set<MemberReqStatus>(['OPEN', 'IN_PROGRESS', 'EVIDENCE_SUBMITTED']);
const OPS_ROLE_SET  = new Set(['OPS', 'SENIOR_OPS', 'OPS_MEMBER', 'MEDICAL_OPS']);

// ─── Requirement card ─────────────────────────────────────────────────────────

function MemberRequirementCard({
  req,
  canViewFinancial,
  waiver,
  canWaive,
  onDetailClick,
  onWaiveClick,
}: {
  req: MemberRequirementRow;
  canViewFinancial: boolean;
  waiver?: WaiverRequest;
  canWaive?: boolean;
  onDetailClick: (r: MemberRequirementRow) => void;
  onWaiveClick?: (r: MemberRequirementRow) => void;
}) {
  const isCancelled = req.status === 'CANCELLED';
  const blocksCfg   = req.df_blocks ? DF_BLOCKS_CFG[req.df_blocks] : null;
  const showFooter  = !isCancelled && req.status !== 'WAIVED' &&
    (waiver?.status === 'PENDING' || (canWaive && WAIVEABLE_SET.has(req.status)));

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onDetailClick(req)}
      onKeyDown={(e) => { if (e.key === 'Enter') onDetailClick(req); }}
      className={cn(
        'rounded-lg border border-l-4 cursor-pointer transition-colors',
        'hover:shadow-sm focus:outline-none focus:ring-1 focus:ring-ring',
        STATUS_BORDER_L[req.status],
        STATUS_BG[req.status],
        isCancelled && 'opacity-50',
      )}
    >
      <div className="px-4 py-3">
        {/* ── Row 1: type label + urgency tags + status chip ── */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">

            {/* Title row */}
            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
              <span className={cn('text-sm font-semibold', isCancelled ? 'text-muted-foreground' : 'text-foreground')}>
                {TYPE_LABELS[req.type]}
              </span>

              {/* DATA_FIX blocks tag — placed prominently in title row */}
              {blocksCfg && ACTIVE_STATUSES.has(req.status) && (
                <span className={cn('inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wide', blocksCfg.cls)}>
                  <AlertTriangle className="size-2.5 shrink-0" />
                  {blocksCfg.label}
                </span>
              )}
              {/* Waiver-pending badge */}
              {waiver?.status === 'PENDING' && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide bg-amber-100 text-amber-800 border border-amber-300">
                  <Clock className="size-2.5" /> Waiver Requested
                </span>
              )}
            </div>

            {/* BLOCKED: dependency */}
            {req.status === 'BLOCKED' && req.dependsOn && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                <Link2Off className="size-3 text-red-500 shrink-0" />
                Waiting on:{' '}
                <span className="font-medium text-foreground">{req.dependsOn}</span>
              </p>
            )}

            {/* Regression */}
            {req.hadRegression && req.status !== 'CLOSED' && (
              <p className="flex items-center gap-1 text-[10px] text-red-600 mt-0.5">
                <RotateCcw className="size-2.5 shrink-0" />
                Previously closed — reopened (repair round)
              </p>
            )}

            {/* Type-specific detail */}
            <TypeDetail req={req} canViewFinancial={canViewFinancial} />

            {/* Meta row */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-2 text-[11px] text-muted-foreground">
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

          {/* Right: status chip + SLA + chevron */}
          <div className="flex flex-col items-end gap-1.5 shrink-0 mt-0.5">
            <StatusChip status={req.status} />
            {req.slaDate && ACTIVE_STATUSES.has(req.status) && (
              <SlaChip slaDate={req.slaDate} />
            )}
            <ChevronRight className="size-3.5 text-muted-foreground/40 mt-1" />
          </div>
        </div>
      </div>

      {/* DATA_FIX — exhausted hard-stop footer */}
      {req.df_exhausted && (
        <div className="px-4 py-2.5 border-t border-red-200 bg-red-50 flex items-center gap-2">
          <XCircle className="size-3 text-red-600 shrink-0" />
          <span className="text-[10px] font-semibold text-red-700">
            Repair attempts exhausted — member has failed and will not proceed.
          </span>
        </div>
      )}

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
  label, dotCls, items, canViewFinancial, waivers, canWaiveAny, onDetailClick, onWaiveClick,
}: {
  label: string;
  dotCls: string;
  items: MemberRequirementRow[];
  canViewFinancial: boolean;
  waivers: Record<string, WaiverRequest>;
  canWaiveAny: boolean;
  onDetailClick: (r: MemberRequirementRow) => void;
  onWaiveClick: (r: MemberRequirementRow) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 px-1">
        <div className={cn('size-2 rounded-full shrink-0', dotCls)} />
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
        <span className="text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full tabular-nums">{items.length}</span>
      </div>
      <div className="flex flex-col gap-2">
        {items.map((req) => (
          <MemberRequirementCard
            key={req.id}
            req={req}
            canViewFinancial={canViewFinancial}
            waiver={waivers[req.id]}
            canWaive={canWaiveAny && WAIVEABLE_SET.has(req.status)}
            onDetailClick={onDetailClick}
            onWaiveClick={onWaiveClick}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Workbench / detail drawer ───────────────────────────────────────────────

function WorkbenchDrawer({
  req,
  proposalId,
  memberRef,
  memberName,
  memberBasePremium,
  role,
  userId,
  userName,
  onClose,
}: {
  req: MemberRequirementRow | null;
  proposalId: string;
  memberRef: string;
  memberName?: string;
  memberBasePremium?: number;
  role: string;
  userId: string;
  userName: string;
  onClose: () => void;
}) {
  if (!req) return null;
  const chip = STATUS_CHIP[req.status];
  const ChipIcon = chip.Icon;

  return (
    <>
      <div className="fixed inset-0 bg-black/20 z-40" aria-hidden onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-96 max-w-[90vw] bg-background border-l border-border shadow-xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <span className="text-sm font-semibold text-foreground">{TYPE_LABELS[req.type]}</span>
            <p className="text-[10px] font-mono text-muted-foreground mt-0.5">{req.id}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="size-4 text-muted-foreground" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          {/* Status */}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">Status</p>
            <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium', chip.cls)}>
              <ChipIcon className="size-3.5" />
              {chip.label}
            </span>
          </div>

          {/* Assignee */}
          {req.assignee && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Assignee</p>
              <p className="flex items-center gap-2 text-sm text-foreground">
                <User className="size-3.5 text-muted-foreground" /> {req.assignee}
              </p>
            </div>
          )}

          {/* Dependency */}
          {req.status === 'BLOCKED' && req.dependsOn && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Blocked On</p>
              <p className="flex items-center gap-2 text-sm text-foreground">
                <Link2Off className="size-3.5 text-red-500" /> {req.dependsOn}
              </p>
            </div>
          )}

          {/* SLA */}
          {req.slaDate && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">SLA Date</p>
              <div className="flex items-center gap-2">
                <p className="text-sm text-foreground">{req.slaDate}</p>
                <SlaChip slaDate={req.slaDate} />
              </div>
            </div>
          )}

          {/* Regression */}
          {req.hadRegression && (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50">
              <AlertTriangle className="size-3.5 text-red-600 shrink-0 mt-0.5" />
              <p className="text-xs text-red-700">This requirement was previously closed and has since reopened during a repair round.</p>
            </div>
          )}

          {/* Workbench — Medical Evidence */}
          {req.type === 'MEDICAL_EVIDENCE' && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                Medical Evidence
              </p>
              <MedicalEvidenceWorkbench
                requirementId={req.id}
                kind={req.me_kind}
                origin={req.me_origin}
                initialDispatchStatus={req.me_dispatchStatus}
                initialDispatchedAt={req.me_dispatchedAt}
                role={role}
              />
            </div>
          )}

          {/* Workbench — Data Fix */}
          {req.type === 'DATA_FIX' && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                Data Fix
              </p>
              <DataFixWorkbench
                requirementId={req.id}
                memberRef={memberRef}
                fieldName={req.df_fieldName}
                reason={req.df_reason}
                blocks={req.df_blocks}
                currentValue={req.df_currentValue}
                repairRoundsUsed={req.df_repairRoundsUsed ?? 0}
                repairRoundsCap={req.df_repairRoundsMax ?? 3}
                resultPremium={memberBasePremium}
                role={role}
              />
            </div>
          )}

          {/* Workbench — Document Collection */}
          {req.type === 'DOCUMENT_COLLECTION' && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                Document Collection
              </p>
              <DocCollectionWorkbench
                requirementId={req.id}
                scopeType="MEMBER"
                proposalId={proposalId}
                completionRule={req.dc_completionRule}
                docType={req.dc_docType}
                initialDocStatus={req.dc_docStatus}
                role={role}
                userId={userId}
                userName={userName}
              />
            </div>
          )}

          {/* Workbench placeholder for other types */}
          {req.type !== 'DOCUMENT_COLLECTION' && req.type !== 'DATA_FIX' && req.type !== 'MEDICAL_EVIDENCE' && (
            <div className="mt-2 px-4 py-6 rounded-xl border border-dashed border-border/60 bg-muted/10 flex flex-col items-center gap-2 text-center">
              <Wrench className="size-5 text-muted-foreground/40" />
              <p className="text-xs font-medium text-muted-foreground">Requirement Workbench</p>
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
                requirementLabel={TYPE_LABELS[req.type]}
                requirementType={req.type}
                requirementStatus={req.status}
                scopeType="MEMBER"
                proposalId={proposalId}
                memberRef={memberRef}
                memberName={memberName}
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

// ─── Main export ──────────────────────────────────────────────────────────────

export function MemberRequirementsTab({
  requirements,
  canViewFinancial = false,
  memberName,
  memberBasePremium,
}: {
  requirements: MemberRequirementRow[];
  canViewFinancial?: boolean;
  memberName?: string;
  memberBasePremium?: number;
}) {
  const [selectedReq, setSelectedReq]    = useState<MemberRequirementRow | null>(null);
  const [waiverReq,   setWaiverReq]      = useState<MemberRequirementRow | null>(null);
  const [filterType,  setFilterType]     = useState<string>('ALL');
  const [showTerminal, setShowTerminal]  = useState(false);

  const { role, userId, userName } = useRole();
  const params = useParams<{ proposalId: string; memberId: string }>();
  const proposalId = params.proposalId;
  const memberRef  = params.memberId;

  const waiverItems = useWaiverStore((s) => s.requests);
  const waiverByReq = useMemo(() => {
    const map: Record<string, WaiverRequest> = {};
    Object.values(waiverItems).forEach((w) => {
      if (w.memberRef === memberRef && w.scopeType === 'MEMBER') {
        map[w.requirementId] = w;
      }
    });
    return map;
  }, [waiverItems, memberRef]);

  const canWaiveAny = OPS_ROLE_SET.has(role);

  // Auto-close DOCUMENT_COLLECTION requirements when uploads satisfy completion rule
  const docUploads = useDocCollectionStore((s) => s.uploads);
  // Auto-close / mark-exhausted DATA_FIX requirements based on repair store
  const dataFixOutcomes = useDataFixStore((s) => s.outcomes);
  // Auto-close MEDICAL_EVIDENCE requirements when routed to UW
  const meEntries = useMedicalEvidenceStore((s) => s.entries);
  const effectiveRequirements = useMemo(() => {
    return requirements.map((r): MemberRequirementRow => {
      if (r.type === 'DOCUMENT_COLLECTION') {
        const uploads = docUploads[r.id] ?? [];
        if (uploads.length > 0 && (r.dc_completionRule === 'MANDATORY' || r.dc_completionRule === 'CONDITIONAL')) {
          return { ...r, status: 'CLOSED' };
        }
      }
      if (r.type === 'DATA_FIX') {
        const outcome = dataFixOutcomes[r.id];
        if (outcome?.phase === 'FIXED')     return { ...r, status: 'CLOSED' };
        if (outcome?.phase === 'EXHAUSTED') return { ...r, df_exhausted: true };
      }
      if (r.type === 'MEDICAL_EVIDENCE') {
        const meEntry = meEntries[r.id];
        if (meEntry?.phase === 'ROUTED') return { ...r, status: 'CLOSED' };
      }
      return r;
    });
  }, [requirements, docUploads, dataFixOutcomes, meEntries]);

  const TERMINAL = new Set<MemberReqStatus>(['CLOSED', 'WAIVED', 'CANCELLED']);

  // ── Empty state: clean STP member with no requirements at all ──
  if (effectiveRequirements.length === 0) {
    return (
      <div className="p-5 flex flex-col gap-4 max-w-[820px] mx-auto">
        <div className="flex items-start gap-3 px-5 py-5 rounded-xl border border-green-200 bg-green-50">
          <Sparkles className="size-5 text-green-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-green-800">
              This member resolved with no requirements — nothing was needed.
            </p>
            <p className="text-xs text-green-700 mt-1">
              The member passed all automated checks and was accepted straight-through with no manual intervention.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ── Filter ──
  const typeKeys = [...new Set(effectiveRequirements.map((r) => r.type))];
  const nonVoid  = effectiveRequirements.filter((r) => r.status !== 'CANCELLED');
  const allClosed = nonVoid.length > 0 && nonVoid.every((r) => r.status === 'CLOSED' || r.status === 'WAIVED');

  const filtered = effectiveRequirements
    .filter((r) => showTerminal || !TERMINAL.has(r.status))
    .filter((r) => filterType === 'ALL' || r.type === filterType);

  const visibleCount   = filtered.length;
  const hiddenTerminal = effectiveRequirements.filter((r) => TERMINAL.has(r.status)).length;

  return (
    <div className="p-5 flex flex-col gap-4 max-w-[820px] mx-auto">

      {/* ── All-resolved banner ── */}
      {allClosed && (
        <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-green-200 bg-green-50">
          <Sparkles className="size-4 text-green-600 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-green-800">All requirements closed or waived</p>
            <p className="text-xs text-green-700 mt-0.5">This member's checklist is fully resolved.</p>
          </div>
        </div>
      )}

      {/* ── Filter bar ── */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Filter className="size-3.5 text-muted-foreground shrink-0" />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="h-8 text-xs rounded-md border border-input bg-background px-2.5 focus:outline-none focus:ring-1 focus:ring-ring text-foreground"
          >
            <option value="ALL">All types</option>
            {typeKeys.map((k) => (
              <option key={k} value={k}>{TYPE_LABELS[k]}</option>
            ))}
          </select>
        </div>

        <span className="text-xs text-muted-foreground">
          {visibleCount} of {effectiveRequirements.length} shown
          {!showTerminal && hiddenTerminal > 0 && (
            <> · <span className="text-muted-foreground/60">{hiddenTerminal} terminal hidden</span></>
          )}
        </span>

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
            <span className={cn(
              'inline-block size-3 rounded-full bg-white shadow transition-transform',
              showTerminal ? 'translate-x-3.5' : 'translate-x-0.5',
            )} />
          </button>
          <span className="text-xs text-muted-foreground">Show resolved &amp; void</span>
        </label>
      </div>

      {/* ── Empty after filter ── */}
      {visibleCount === 0 && (
        <div className="rounded-xl border border-border/40 px-4 py-12 flex flex-col items-center gap-2 text-muted-foreground">
          <CheckCircle2 className="size-6 text-green-500" />
          <p className="text-sm font-medium">No requirements match the current filter.</p>
          {filterType !== 'ALL' && (
            <button onClick={() => setFilterType('ALL')} className="text-xs text-primary hover:underline mt-1">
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
                canViewFinancial={canViewFinancial}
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
      <WorkbenchDrawer
        req={selectedReq}
        proposalId={proposalId}
        memberRef={memberRef}
        memberName={memberName}
        memberBasePremium={memberBasePremium}
        role={role}
        userId={userId}
        userName={userName}
        onClose={() => setSelectedReq(null)}
      />

      {/* ── Waiver drawer ── */}
      {waiverReq && (
        <WaiverDrawer
          requirementId={waiverReq.id}
          requirementLabel={TYPE_LABELS[waiverReq.type]}
          requirementType={waiverReq.type}
          requirementStatus={waiverReq.status}
          scopeType="MEMBER"
          proposalId={proposalId}
          memberRef={memberRef}
          memberName={memberName}
          role={role}
          userId={userId}
          userName={userName}
          onClose={() => setWaiverReq(null)}
        />
      )}
    </div>
  );
}
