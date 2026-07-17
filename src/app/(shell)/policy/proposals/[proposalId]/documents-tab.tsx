'use client';

import { useState, useRef, useEffect } from 'react';
import {
  FileX, CheckCircle2, Clock, XCircle, CircleMinus, AlertTriangle,
  UploadCloud, File, PenLine, Info, Ban, ThumbsUp, ThumbsDown, Paperclip, Download,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useRole } from '@/hooks/useRole';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';

// ─── Types ────────────────────────────────────────────────────────────────────

export type DocApprovalPolicy = 'none' | 'senior_ops';
export type DocCompletionRule = 'at-least-one' | 'required-set' | 'one-per-entity';

export type DocRowState =
  | 'DEFAULT'          // not uploaded — shows Upload + Waive actions
  | 'WAITING_APPROVAL' // uploaded, pending Senior Ops approval
  | 'AUTO_APPROVED'    // approval_policy=none → auto-closed on upload
  | 'APPROVED'         // approved by Senior Ops — closed
  | 'REJECTED'         // rejected by Senior Ops → back to uploadable
  | 'WAIVED_PENDING'   // Ops requested waive, awaiting Senior Ops
  | 'WAIVED';          // waived and closed

// Retained for backward compat with seeded data in existing proposals
export type RequiredDocStatus = 'MISSING' | 'COLLECTED' | 'APPROVED';
export type DocStatus = 'COLLECTED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';

export interface AttachedDoc {
  id: string; typeKey: string; typeLabel: string; fileName: string;
  status: DocStatus; hasWetSignature: boolean;
  signedOn?: string; attachedAt: string; attachedBy: string;
}

export interface RequiredDocItem {
  typeKey: string;
  label: string;
  description?: string;
  /** Backward-compat seed state — used to derive initial DocRowState */
  status: RequiredDocStatus;
  /** Approval workflow. Default: 'senior_ops' */
  approvalPolicy?: DocApprovalPolicy;
  /** How many of this type satisfy the row. Default: 'required-set' */
  completionRule?: DocCompletionRule;
}

export interface DocumentsTabData {
  requiredPack: RequiredDocItem[];
  documents: AttachedDoc[];
}

export interface DocSigner {
  id: string;
  name: string;
  role: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

// ─── Per-row persisted state ─────────────────────────────────────────────────

interface DocRowRecord {
  docState: DocRowState;
  fileName?: string;
  hasWetSig?: boolean;
  signedOn?: string;
  signerName?: string;
  uploadedAt?: string;
  rejectReason?: string;
  rejectedAt?: string;
  waiveReason?: string;
}

function deriveInitialRecord(item: RequiredDocItem): DocRowRecord {
  const policy = item.approvalPolicy ?? 'senior_ops';
  const docState: DocRowState =
    item.status === 'MISSING'   ? 'DEFAULT' :
    item.status === 'COLLECTED' ? (policy === 'none' ? 'AUTO_APPROVED' : 'WAITING_APPROVAL') :
    /* APPROVED */                'APPROVED';
  return { docState };
}

function isRowClosed(state: DocRowState): boolean {
  return state === 'AUTO_APPROVED' || state === 'APPROVED' || state === 'WAIVED';
}

// Persists across SPA navigation (tab switches); cleared only on browser reload.
// Keyed by proposalId so navigating between proposals stays isolated.
const _docRecordsCache = new Map<string, Record<string, DocRowRecord>>();

// ─── State badge config ───────────────────────────────────────────────────────

const STATE_CFG: Record<DocRowState, {
  icon: React.FC<{ className?: string }>;
  iconCls: string;
  label: string;
  badgeCls: string;
  rowCls: string;
}> = {
  DEFAULT:          { icon: FileX,        iconCls: 'text-muted-foreground/50', label: 'Not uploaded',    badgeCls: 'bg-muted/50 text-muted-foreground border-border/60',          rowCls: '' },
  WAITING_APPROVAL: { icon: Clock,        iconCls: 'text-amber-500',           label: 'Waiting approval', badgeCls: 'bg-amber-50 text-amber-700 border-amber-200',              rowCls: 'bg-amber-50/30' },
  AUTO_APPROVED:    { icon: CheckCircle2, iconCls: 'text-emerald-500',         label: 'Auto-approved',   badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',          rowCls: 'bg-emerald-50/20' },
  APPROVED:         { icon: CheckCircle2, iconCls: 'text-green-600',           label: 'Approved',        badgeCls: 'bg-green-50 text-green-700 border-green-200',               rowCls: 'bg-green-50/20' },
  REJECTED:         { icon: XCircle,      iconCls: 'text-orange-500',         label: 'Re-upload required', badgeCls: 'bg-orange-50 text-orange-700 border-orange-200',             rowCls: 'bg-orange-50/20' },
  WAIVED_PENDING:   { icon: Clock,        iconCls: 'text-blue-400',            label: 'Waive pending',   badgeCls: 'bg-blue-50 text-blue-700 border-blue-200',                  rowCls: 'bg-blue-50/20' },
  WAIVED:           { icon: CircleMinus,  iconCls: 'text-violet-400',          label: 'Waived',          badgeCls: 'bg-violet-50 text-violet-600 border-violet-200',            rowCls: 'bg-violet-50/10' },
};

// ─── Role checks ─────────────────────────────────────────────────────────────

const OPS_ROLES      = new Set(['OPS', 'SENIOR_OPS']);
const APPROVER_ROLES = new Set(['SENIOR_OPS']);

// ─── DocTypeRow ──────────────────────────────────────────────────────────────

function DocTypeRow({
  item, record, signers,
  onUpload, onWaive, onApprove, onReject, onApproveWaive, onRejectWaive,
}: {
  item: RequiredDocItem;
  record: DocRowRecord;
  signers?: DocSigner[];
  onUpload: (p: { fileName: string; hasWetSig: boolean; signedOn?: string; signerName?: string }) => void;
  onWaive:        (reason: string) => void;
  onApprove:      () => void;
  onReject:       (reason: string) => void;
  onApproveWaive: () => void;
  onRejectWaive:  (reason?: string) => void;
}) {
  const { role } = useRole();
  const [activeForm, setActiveForm] = useState<'none' | 'upload' | 'waive' | 'reject' | 'reject-waive'>('none');

  // Upload form state
  const [uploadFile,  setUploadFile]  = useState('');
  const [hasWetSig,   setHasWetSig]   = useState(false);
  const [signedOn,    setSignedOn]    = useState('');
  const [signerName,  setSignerName]  = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // Reason inputs
  const [waiveReason,  setWaiveReason]  = useState('');
  const [rejectReason, setRejectReason] = useState('');

  const { docState } = record;
  const cfg  = STATE_CFG[docState];
  const Icon = cfg.icon;
  const policy         = item.approvalPolicy ?? 'senior_ops';
  const completionRule = item.completionRule  ?? 'required-set';

  const canAct     = OPS_ROLES.has(role);
  const canApprove = APPROVER_ROLES.has(role);
  const isClosed   = isRowClosed(docState);

  // REJECTED badge label depends on whether a file was previously uploaded:
  //   - upload rejected → "Re-upload required"
  //   - waive rejected (never uploaded) → "Upload required"
  const stateBadgeLabel =
    docState === 'REJECTED'
      ? (record.fileName ? 'Re-upload required' : 'Upload required')
      : cfg.label;

  // Upload button label: "Re-upload" only when a prior file existed
  const uploadBtnLabel = docState === 'REJECTED' && record.fileName ? 'Re-upload' : 'Upload';

  const approverLabel =
    policy === 'none'       ? 'No approval required' :
    /* senior_ops */          'Approver: Senior Ops';

  function closeForm() {
    setActiveForm('none');
    setUploadFile(''); setHasWetSig(false); setSignedOn(''); setSignerName('');
    setWaiveReason(''); setRejectReason('');
  }

  function handleUploadSubmit() {
    if (!uploadFile.trim()) return;
    onUpload({ fileName: uploadFile.trim(), hasWetSig, signedOn: hasWetSig ? signedOn : undefined, signerName: hasWetSig ? signerName : undefined });
    closeForm();
  }
  function handleWaiveSubmit()  { if (!waiveReason.trim())  return; onWaive(waiveReason.trim());   closeForm(); }
  function handleRejectSubmit() { if (!rejectReason.trim()) return; onReject(rejectReason.trim()); closeForm(); }
  function handleRejectWaiveSubmit() { onRejectWaive(rejectReason.trim() || undefined); closeForm(); }

  return (
    <div className={cn(
      'rounded-xl border flex flex-col overflow-hidden transition-colors',
      docState === 'DEFAULT'          && 'border-border',
      docState === 'WAITING_APPROVAL' && 'border-amber-200',
      docState === 'AUTO_APPROVED'    && 'border-emerald-200',
      docState === 'APPROVED'         && 'border-green-200',
      docState === 'REJECTED'         && 'border-orange-200',
      docState === 'WAIVED_PENDING'   && 'border-blue-200',
      docState === 'WAIVED'           && 'border-violet-200',
    )}>

      {/* ── Card body ── */}
      <div className="p-3 flex flex-col gap-2.5 flex-1">

        {/* Top: icon container + status badge */}
        <div className="flex items-start justify-between gap-2">
          <div className={cn(
            'size-8 rounded-lg flex items-center justify-center shrink-0',
            docState === 'DEFAULT'          && 'bg-muted',
            docState === 'WAITING_APPROVAL' && 'bg-amber-50',
            docState === 'AUTO_APPROVED'    && 'bg-emerald-50',
            docState === 'APPROVED'         && 'bg-green-50',
            docState === 'REJECTED'         && 'bg-orange-50',
            docState === 'WAIVED_PENDING'   && 'bg-blue-50',
            docState === 'WAIVED'           && 'bg-violet-50',
          )}>
            <Icon className={cn('size-4', cfg.iconCls)} />
          </div>
          <span className={cn('text-[11px] font-medium px-2 py-0.5 rounded-full border shrink-0', cfg.badgeCls)}>
            {stateBadgeLabel}
          </span>
        </div>

        {/* Doc type name + description */}
        <div>
          <p className={cn('text-xs font-semibold leading-snug', isClosed ? 'text-foreground/70' : 'text-foreground')}>
            {item.label}
          </p>
          {item.description && (
            <p className="text-[10px] text-muted-foreground/70 mt-0.5 leading-relaxed">{item.description}</p>
          )}
          {completionRule !== 'required-set' && (
            <p className="text-[10px] text-muted-foreground/60 italic mt-0.5">
              {completionRule === 'at-least-one' ? 'At least one' : 'One per entity'}
            </p>
          )}
        </div>

        {/* Uploaded file chip */}
        {record.fileName && (
          <div className="flex items-center gap-1.5 bg-muted/40 rounded-md px-2 py-1.5 min-w-0">
            <File className="size-3 text-muted-foreground/60 shrink-0" />
            <span className="text-[11px] text-foreground/60 font-mono truncate flex-1 min-w-0">{record.fileName}</span>
            {record.hasWetSig && (
              <span className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-medium text-blue-700 bg-blue-50 border border-blue-200 px-1 py-0 rounded">
                <PenLine className="size-2.5" /> Wet
              </span>
            )}
            {record.signedOn && (
              <span className="shrink-0 text-[10px] text-muted-foreground/60">{fmtDate(record.signedOn)}</span>
            )}
          </div>
        )}

        {/* Rejection reason — shown whenever present */}
        {record.rejectReason && (
          <div className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-red-50 border border-red-100">
            <AlertTriangle className="size-3 text-red-500 shrink-0 mt-0.5" />
            <p className="text-[10px] text-red-700 leading-relaxed">
              <span className="font-medium">Rejection reason:</span>{' '}{record.rejectReason}
            </p>
          </div>
        )}

        {/* Waive reason — shown whenever present */}
        {record.waiveReason && (
          <div className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-blue-50 border border-blue-100">
            <Ban className="size-3 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-[10px] text-blue-700 leading-relaxed">
              <span className="font-medium">Waiver reason:</span>{' '}{record.waiveReason}
            </p>
          </div>
        )}

        {/* Approver note */}
        <p className="text-[10px] text-muted-foreground mt-auto">{approverLabel}</p>
      </div>

      {/* ── Actions footer ── */}
      {activeForm === 'none' && ((!isClosed && (canAct || canApprove)) || !!record.fileName) && (
        <div className="border-t border-border/40 px-3 py-2 flex flex-wrap gap-1.5">
          {canAct && (docState === 'DEFAULT' || docState === 'REJECTED') && (
            <Button variant="outline" size="xs" onClick={() => setActiveForm('upload')}>
              <UploadCloud className="size-3" /> {uploadBtnLabel}
            </Button>
          )}
          {canAct && (docState === 'DEFAULT' || docState === 'REJECTED') && (
            <Button variant="ghost" size="xs" onClick={() => setActiveForm('waive')}>
              <Ban className="size-3" /> Waive
            </Button>
          )}
          {canApprove && docState === 'WAITING_APPROVAL' && (
            <>
              <button onClick={onApprove}
                className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-green-700 border border-green-200 bg-green-50 rounded-md hover:bg-green-100 transition-colors">
                <ThumbsUp className="size-3" /> Approve
              </button>
              <button onClick={() => setActiveForm('reject')}
                className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 border border-red-200 bg-red-50 rounded-md hover:bg-red-100 transition-colors">
                <ThumbsDown className="size-3" /> Reject
              </button>
            </>
          )}
          {canApprove && docState === 'WAIVED_PENDING' && (
            <>
              <button onClick={onApproveWaive}
                className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-violet-700 border border-violet-200 bg-violet-50 rounded-md hover:bg-violet-100 transition-colors">
                <ThumbsUp className="size-3" /> Approve waive
              </button>
              <button onClick={() => setActiveForm('reject-waive')}
                className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 border border-red-200 bg-red-50 rounded-md hover:bg-red-100 transition-colors">
                <ThumbsDown className="size-3" /> Reject
              </button>
            </>
          )}
          {record.fileName && (
            <Button
              variant="ghost" size="icon-xs"
              className="ml-auto text-muted-foreground"
              title={`Download ${record.fileName}`}
              onClick={() => { /* wire to real URL when available */ }}
            >
              <Download className="size-3" />
            </Button>
          )}
        </div>
      )}

      {/* ── Inline form: Upload ── */}
      {activeForm === 'upload' && (
        <div className="border-t border-border/40 px-3 pb-3 pt-2.5 flex flex-col gap-2.5 bg-muted/10">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Upload Document</p>
            <button onClick={closeForm} className="text-[11px] text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
          </div>
          <div onClick={() => fileRef.current?.click()}
            className={cn(
              'w-full border border-dashed rounded-lg px-3 py-3 flex items-center gap-2.5 cursor-pointer hover:bg-muted/20 transition-colors',
              uploadFile ? 'border-primary/40 bg-primary/5' : 'border-border',
            )}>
            <UploadCloud className={cn('size-4 shrink-0', uploadFile ? 'text-primary/60' : 'text-muted-foreground/40')} />
            {uploadFile ? (
              <div>
                <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <File className="size-3 shrink-0" />{uploadFile}
                </p>
                <p className="text-[10px] text-muted-foreground">Click to change</p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Click to choose a file</p>
            )}
          </div>
          <input ref={fileRef} type="file" className="hidden" onChange={e => setUploadFile(e.target.files?.[0]?.name ?? '')} />
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-foreground">Wet Signature</p>
              <p className="text-[10px] text-muted-foreground">Original physical signature present</p>
            </div>
            <button role="switch" aria-checked={hasWetSig}
              onClick={() => { setHasWetSig(v => !v); if (hasWetSig) { setSignedOn(''); setSignerName(''); } }}
              className={cn(
                'relative inline-flex shrink-0 h-5 w-9 rounded-full transition-colors focus:outline-none',
                hasWetSig ? 'bg-blue-500' : 'bg-muted-foreground/30',
              )}>
              <span className={cn(
                'pointer-events-none absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform',
                hasWetSig ? 'translate-x-4' : 'translate-x-0.5',
              )} />
            </button>
          </div>
          {hasWetSig && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-medium text-foreground">Signed On</label>
                <input type="date" value={signedOn} onChange={e => setSignedOn(e.target.value)}
                  className="text-xs border border-border rounded-md px-2 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-ring" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-medium text-foreground">Signer</label>
                {signers && signers.length > 0 ? (
                  <Select value={signerName} onValueChange={setSignerName}>
                    <SelectTrigger className="h-7 text-xs">
                      <SelectValue placeholder="— Select signer —" />
                    </SelectTrigger>
                    <SelectContent>
                      {signers.map(s => (
                        <SelectItem key={s.id} value={s.name} className="text-xs">
                          {s.name} <span className="text-muted-foreground">({s.role})</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex items-center justify-between px-2 py-1.5 rounded-md border border-border/60 bg-muted/30">
                    <p className="text-[10px] text-muted-foreground">No signers frozen</p>
                    <a href="?tab=config" className="text-[10px] font-medium text-primary hover:underline shrink-0">Go to config →</a>
                  </div>
                )}
              </div>
            </div>
          )}
          <button onClick={handleUploadSubmit}
            disabled={!uploadFile.trim() || (hasWetSig && (!signedOn || !signerName))}
            className={cn(
              'w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
              (!uploadFile.trim() || (hasWetSig && (!signedOn || !signerName)))
                ? 'bg-muted text-muted-foreground cursor-not-allowed'
                : 'bg-primary text-primary-foreground hover:bg-primary/90',
            )}>
            <Paperclip className="size-3" /> Attach &amp; Submit
          </button>
        </div>
      )}

      {/* ── Inline form: Waive ── */}
      {activeForm === 'waive' && (
        <div className="border-t border-border/40 px-3 pb-3 pt-2.5 flex flex-col gap-2 bg-muted/10">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Request Waiver</p>
            <button onClick={closeForm} className="text-[11px] text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
          </div>
          {policy !== 'none' && (
            <div className="flex items-start gap-2 px-2.5 py-2 rounded-lg bg-blue-50 border border-blue-100">
              <Info className="size-3.5 text-blue-500 shrink-0 mt-0.5" />
              <p className="text-[11px] text-blue-700">This waiver request will be routed to Senior Ops for approval.</p>
            </div>
          )}
          <textarea rows={2} value={waiveReason} onChange={e => setWaiveReason(e.target.value)}
            placeholder="Reason for waiver…"
            className="text-xs border border-border rounded-md px-2.5 py-2 bg-background resize-none focus:outline-none focus:ring-1 focus:ring-ring" />
          <Button
            variant="secondary"
            size="sm"
            onClick={handleWaiveSubmit}
            disabled={!waiveReason.trim()}
            className="self-start gap-1.5"
          >
            <Ban className="size-3" /> Request Waiver
          </Button>
        </div>
      )}

      {/* ── Inline form: Reject (uploaded doc) ── */}
      {activeForm === 'reject' && (
        <div className="border-t border-red-100 px-3 pb-3 pt-2.5 flex flex-col gap-2 bg-red-50/30">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-red-700">
              Rejection Reason <span className="text-red-500">*</span>
            </p>
            <button onClick={closeForm} className="text-[11px] text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
          </div>
          <textarea rows={2} value={rejectReason} onChange={e => setRejectReason(e.target.value)}
            placeholder="Reason for rejection — visible to Ops (required)…"
            className="text-xs border border-red-200 rounded-md px-2.5 py-2 bg-background resize-none focus:outline-none focus:ring-1 focus:ring-ring" />
          <button onClick={handleRejectSubmit} disabled={!rejectReason.trim()}
            className={cn(
              'self-start flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
              rejectReason.trim() ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-muted text-muted-foreground cursor-not-allowed',
            )}>
            <ThumbsDown className="size-3" /> Confirm Rejection
          </button>
        </div>
      )}

      {/* ── Inline form: Reject waive ── */}
      {activeForm === 'reject-waive' && (
        <div className="border-t border-red-100 px-3 pb-3 pt-2.5 flex flex-col gap-2 bg-red-50/30">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-red-700">Reject Waiver Request</p>
            <button onClick={closeForm} className="text-[11px] text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
          </div>
          <textarea rows={2} value={rejectReason} onChange={e => setRejectReason(e.target.value)}
            placeholder="Optional reason — visible to Ops…"
            className="text-xs border border-red-200 rounded-md px-2.5 py-2 bg-background resize-none focus:outline-none focus:ring-1 focus:ring-ring" />
          <button onClick={handleRejectWaiveSubmit}
            className="self-start flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-red-600 text-white hover:bg-red-700 transition-colors">
            <ThumbsDown className="size-3" /> Confirm Reject
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Pack header ──────────────────────────────────────────────────────────────

function PackHeader({
  items,
  records,
}: {
  items: RequiredDocItem[];
  records: Record<string, DocRowRecord>;
}) {
  const closed  = items.filter(i => isRowClosed(records[i.typeKey]?.docState ?? 'DEFAULT')).length;
  const total   = items.length;
  const pct     = total > 0 ? Math.round((closed / total) * 100) : 0;
  const allDone = closed === total;

  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold text-foreground">Required Documents</h3>
      </div>
      <div className="flex items-center gap-2.5">
        <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden">
          <div
            className={cn('h-full rounded-full transition-all', allDone ? 'bg-green-500' : 'bg-amber-400')}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className={cn('text-xs font-medium', allDone ? 'text-green-600' : 'text-muted-foreground')}>
          {closed} of {total} closed
        </span>
      </div>
    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

export function DocumentsTabSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse">
      <div className="h-48 rounded-xl bg-muted/50" />
      <div className="h-60 rounded-xl bg-muted/50" />
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function DocumentsTab({
  documentsData,
  signers,
  onPackClosedChange,
  proposalId,
}: {
  documentsData?: DocumentsTabData;
  signers?: DocSigner[];
  /** Called whenever the pack's all-closed status changes. Used by the parent to update the DOCUMENT_COLLECTION mint-gate requirement. */
  onPackClosedChange?: (allClosed: boolean) => void;
  /** Used to key the SPA-nav persistence cache. */
  proposalId: string;
}) {
  // Initialise from cache so state survives tab switches within the same page session.
  const [records, setRecords] = useState<Record<string, DocRowRecord>>(
    () => _docRecordsCache.get(proposalId) ?? {}
  );

  // Hoist items before early returns so useEffect can run unconditionally
  const items = documentsData?.requiredPack ?? [];

  const allClosed = items.length > 0 && items.every(i =>
    isRowClosed((records[i.typeKey] ?? deriveInitialRecord(i)).docState)
  );

  // Notify parent whenever pack closed-state flips
  useEffect(() => {
    if (items.length > 0) onPackClosedChange?.(allClosed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allClosed]);

  if (!documentsData) return <DocumentsTabSkeleton />;

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center">
        <Info className="size-5 text-muted-foreground/40" />
        <p className="text-sm text-muted-foreground">No documents required for this proposal.</p>
      </div>
    );
  }

  function getRecord(typeKey: string, item: RequiredDocItem): DocRowRecord {
    return records[typeKey] ?? deriveInitialRecord(item);
  }

  function updateRecord(typeKey: string, patch: Partial<DocRowRecord>) {
    setRecords(prev => {
      const next = {
        ...prev,
        [typeKey]: { ...(prev[typeKey] ?? deriveInitialRecord(items.find(i => i.typeKey === typeKey)!)), ...patch },
      };
      _docRecordsCache.set(proposalId, next);
      return next;
    });
  }

  function handleUpload(
    item: RequiredDocItem,
    payload: { fileName: string; hasWetSig: boolean; signedOn?: string; signerName?: string },
  ) {
    const policy   = item.approvalPolicy ?? 'senior_ops';
    const docState: DocRowState = policy === 'none' ? 'AUTO_APPROVED' : 'WAITING_APPROVAL';
    updateRecord(item.typeKey, {
      docState,
      fileName:     payload.fileName,
      hasWetSig:    payload.hasWetSig,
      signedOn:     payload.signedOn,
      signerName:   payload.signerName,
      uploadedAt:   new Date().toISOString(),
      rejectReason: undefined,
      waiveReason:  undefined,
    });
  }

  function handleWaive(item: RequiredDocItem, reason: string) {
    const policy   = item.approvalPolicy ?? 'senior_ops';
    const docState: DocRowState = policy === 'none' ? 'WAIVED' : 'WAIVED_PENDING';
    updateRecord(item.typeKey, { docState, waiveReason: reason });
  }

  function handleApprove(item: RequiredDocItem) {
    updateRecord(item.typeKey, { docState: 'APPROVED' });
  }

  function handleReject(item: RequiredDocItem, reason: string) {
    updateRecord(item.typeKey, {
      docState:     'REJECTED',
      rejectReason: reason,
      rejectedAt:   new Date().toISOString(),
    });
  }

  function handleApproveWaive(item: RequiredDocItem) {
    updateRecord(item.typeKey, { docState: 'WAIVED' });
  }

  function handleRejectWaive(item: RequiredDocItem, reason?: string) {
    // Always land in REJECTED (Re-upload required) — never back to DEFAULT.
    // Keep waiveReason so both messages remain visible for context.
    // If Senior Ops provided a reject-waive reason, store it as rejectReason.
    const current = records[item.typeKey] ?? deriveInitialRecord(item);
    updateRecord(item.typeKey, {
      docState:     'REJECTED',
      rejectReason: reason || current.rejectReason,
      // waiveReason intentionally NOT cleared — kept for audit trail
    });
  }

  const recordsSnapshot = Object.fromEntries(
    items.map(i => [i.typeKey, getRecord(i.typeKey, i)])
  );

  return (
    <div className="flex flex-col h-full">
      {/* Fixed header */}
      <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40">
        <PackHeader items={items} records={recordsSnapshot} />
      </div>
      {/* Scrollable content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        <div className="grid grid-cols-3 gap-3">
          {items.map(item => (
            <DocTypeRow
              key={item.typeKey}
              item={item}
              record={getRecord(item.typeKey, item)}
              signers={signers}
              onUpload={payload  => handleUpload(item, payload)}
              onWaive={reason    => handleWaive(item, reason)}
              onApprove={() => handleApprove(item)}
              onReject={reason   => handleReject(item, reason)}
              onApproveWaive={() => handleApproveWaive(item)}
              onRejectWaive={(reason) => handleRejectWaive(item, reason)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
