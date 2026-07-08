'use client';

import { useState, useId } from 'react';
import {
  FlaskConical, Send, Clock, AlertTriangle, CheckCircle2,
  XCircle, Plus, Trash2, ChevronRight, RotateCcw, Stethoscope,
  ArrowRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  useMedicalEvidenceStore,
  isOutOfRange,
  type MeResultParam,
  type MeQcItem,
} from '@/stores/medicalEvidenceStore';

// ─── Types ────────────────────────────────────────────────────────────────────

type MeKind = 'MEF' | 'MER' | 'ECG' | 'LAB' | 'TMT' | 'ECHO' | 'XRAY' | 'OTHER';
type MeDispatchStatus = 'NOT_DISPATCHED' | 'DISPATCHED' | 'RECEIVED' | 'REVIEWED';

export interface MedicalEvidenceWorkbenchProps {
  requirementId: string;
  kind?: MeKind;
  origin?: 'INITIAL' | 'FURTHER';
  initialDispatchStatus?: MeDispatchStatus;
  initialDispatchedAt?: string;
  role: string;
}

// ─── Display config ───────────────────────────────────────────────────────────

const KIND_LABELS: Record<string, string> = {
  MEF:  'Medical Examiner Form (MEF)',
  MER:  'Medical Examiner Report (MER)',
  ECG:  'Electrocardiogram (ECG)',
  LAB:  'Laboratory Report',
  TMT:  'Treadmill Test (TMT)',
  ECHO: 'Echocardiogram',
  XRAY: 'Chest X-Ray',
  VMER: 'Verbal Medical Examiner Report (VMER)',
  OTHER:'Medical Evidence',
};

const MEDICAL_OPS_ROLES = new Set(['MEDICAL_OPS', 'SENIOR_OPS']);

// Typical turnaround: 5 working days → amber; 7 → red
const WARN_DAYS = 5;
const OVERDUE_DAYS = 7;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function shortId() { return Math.random().toString(36).slice(2, 9); }

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function calendarDays(from: string, to = new Date().toISOString()): number {
  return Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000);
}

function elapsedLabel(days: number): string {
  if (days < 1) return 'less than a day';
  if (days === 1) return '1 day';
  return `${days} days`;
}

// ─── Origin badge — INITIAL vs FURTHER must never look identical ──────────────

function OriginBadge({ origin }: { origin: 'INITIAL' | 'FURTHER' }) {
  if (origin === 'FURTHER') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wide bg-amber-50 text-amber-800 border-amber-300">
        <RotateCcw className="size-2.5 shrink-0" />
        Further Request
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium text-muted-foreground bg-muted border-border">
      Initial Request
    </span>
  );
}

// ─── Stage 1 — DERIVE (read-only context) ─────────────────────────────────────

function DeriveStage({
  kind,
  origin,
  roundNumber,
}: {
  kind?: string;
  origin: 'INITIAL' | 'FURTHER';
  roundNumber: number;
}) {
  const label = kind ? (KIND_LABELS[kind] ?? kind) : 'Medical Evidence';

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
          Stage 1 — Evidence Required
        </p>
        <div className="flex flex-col gap-2 px-3 py-3 rounded-lg border border-border/40 bg-muted/10">
          <div className="flex flex-wrap items-center gap-2">
            <Stethoscope className="size-3.5 text-muted-foreground shrink-0" />
            <span className="text-sm font-semibold text-foreground">{label}</span>
            {kind && (
              <code className="text-[10px] font-mono bg-muted border border-border px-1.5 py-0.5 rounded text-muted-foreground">
                {kind}
              </code>
            )}
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <OriginBadge origin={origin} />
            {roundNumber > 1 && (
              <span className="text-[10px] text-muted-foreground">Round {roundNumber}</span>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <ArrowRight className="size-3 shrink-0" />
        <span>Proceed to dispatch when ready.</span>
      </div>
    </div>
  );
}

// ─── Stage 2 — DISPATCH form ──────────────────────────────────────────────────

function DispatchStage({
  origin,
  roundNumber,
  canAct,
  onDispatch,
}: {
  origin: 'INITIAL' | 'FURTHER';
  roundNumber: number;
  canAct: boolean;
  onDispatch: (
    mode: 'API' | 'MANUAL',
    vendorName: string,
    vendorOrderId: string | undefined,
  ) => void;
}) {
  const [mode, setMode]                   = useState<'API' | 'MANUAL'>('API');
  const [vendorName, setVendorName]       = useState('');
  const [vendorOrderId, setVendorOrderId] = useState('');

  const canSubmit = vendorName.trim().length > 0;

  function handleSubmit() {
    if (!canSubmit || !canAct) return;
    onDispatch(mode, vendorName, mode === 'MANUAL' ? vendorOrderId || undefined : undefined);
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
          Stage 2 — Dispatch
        </p>
        <div className="flex items-center gap-2 mb-3">
          <OriginBadge origin={origin} />
          {roundNumber > 1 && (
            <span className="text-[10px] text-amber-700 font-medium">
              Re-dispatch — Round {roundNumber} (QC rejection from prior round)
            </span>
          )}
        </div>

        <div className="flex flex-col gap-3">
          {/* Mode toggle */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-foreground">Dispatch Mode</label>
            <div className="flex rounded-md overflow-hidden border border-input h-8">
              {(['API', 'MANUAL'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  disabled={!canAct}
                  className={cn(
                    'flex-1 text-xs font-medium transition-colors',
                    mode === m
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-background text-muted-foreground hover:bg-muted/50',
                    !canAct && 'opacity-60 cursor-not-allowed',
                  )}
                >
                  {m === 'API' ? 'API' : 'Manual'}
                </button>
              ))}
            </div>
            {mode === 'API' && (
              <p className="text-[10px] text-muted-foreground">
                Order ID will be auto-generated by the integration layer.
              </p>
            )}
          </div>

          {/* Vendor name */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-foreground">
              Vendor / Diagnostic Centre <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              disabled={!canAct}
              placeholder="e.g. Apollo Diagnostics, Dr. Lal PathLabs…"
              className={cn(
                'h-8 rounded-md border border-input bg-background px-2.5 text-xs',
                'focus:outline-none focus:ring-1 focus:ring-ring',
                !canAct && 'opacity-60 cursor-not-allowed',
              )}
            />
          </div>

          {/* Vendor order ID — only for MANUAL mode */}
          {mode === 'MANUAL' && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Vendor Order ID</label>
              <input
                type="text"
                value={vendorOrderId}
                onChange={(e) => setVendorOrderId(e.target.value)}
                disabled={!canAct}
                placeholder="Enter the vendor's order/requisition number (optional)"
                className={cn(
                  'h-8 rounded-md border border-input bg-background px-2.5 text-xs',
                  'focus:outline-none focus:ring-1 focus:ring-ring',
                  !canAct && 'opacity-60 cursor-not-allowed',
                )}
              />
            </div>
          )}

          {canAct ? (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit}
              className={cn(
                'self-start flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-semibold transition-colors',
                canSubmit
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                  : 'bg-muted text-muted-foreground cursor-not-allowed',
              )}
            >
              <Send className="size-3" />
              Dispatch Request
            </button>
          ) : (
            <p className="text-[10px] text-muted-foreground italic">
              Dispatch requires Medical Ops role.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── WAITING STATE — timeline element ─────────────────────────────────────────

function WaitingState({
  dispatchedAt,
  vendorName,
  vendorOrderId,
  dispatchMode,
  origin,
  canAct,
  onMarkReceived,
}: {
  dispatchedAt: string;
  vendorName?: string;
  vendorOrderId?: string;
  dispatchMode?: 'API' | 'MANUAL';
  origin: 'INITIAL' | 'FURTHER';
  canAct: boolean;
  onMarkReceived: () => void;
}) {
  const days    = calendarDays(dispatchedAt);
  const elapsed = elapsedLabel(days);
  const isWarn     = days >= WARN_DAYS;
  const isOverdue  = days >= OVERDUE_DAYS;

  const elapsedCls = isOverdue
    ? 'text-red-700 font-semibold'
    : isWarn
    ? 'text-amber-700 font-medium'
    : 'text-muted-foreground';

  const lineCls = isOverdue
    ? 'border-red-300'
    : isWarn
    ? 'border-amber-300'
    : 'border-border/40';

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Waiting for Results
      </p>

      {/* Timeline */}
      <div className="flex gap-3">
        {/* Line track */}
        <div className="flex flex-col items-center shrink-0 mt-1">
          <div className="size-2.5 rounded-full bg-green-500 shrink-0" />
          <div className={cn('flex-1 border-l-2 border-dashed my-1 min-h-[48px]', lineCls)} />
          <div className={cn(
            'size-2.5 rounded-full shrink-0',
            isOverdue ? 'bg-red-400' : isWarn ? 'bg-amber-400' : 'bg-border',
          )} />
        </div>

        {/* Labels */}
        <div className="flex flex-col gap-1 flex-1 min-w-0 py-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-foreground">
              Dispatched {fmtDate(dispatchedAt)}
            </span>
            <OriginBadge origin={origin} />
            {vendorName && (
              <span className="text-[10px] text-muted-foreground">→ {vendorName}</span>
            )}
            {vendorOrderId && (
              <code className="text-[10px] font-mono bg-muted border border-border px-1 rounded text-muted-foreground">
                {vendorOrderId}
              </code>
            )}
          </div>

          <div className="flex flex-col gap-1 mt-2">
            <span className={cn('text-xs flex items-center gap-1.5', elapsedCls)}>
              <Clock className="size-3 shrink-0" />
              Waiting {elapsed}
              {isOverdue && ' — overdue'}
              {isWarn && !isOverdue && ' — approaching overdue'}
            </span>
            <span className="text-[10px] text-muted-foreground">
              Typical turnaround: {WARN_DAYS}–{OVERDUE_DAYS} working days
            </span>
          </div>
        </div>
      </div>

      {/* Overdue warning */}
      {isOverdue && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-lg border border-red-200 bg-red-50">
          <AlertTriangle className="size-3.5 text-red-600 shrink-0 mt-0.5" />
          <p className="text-[11px] text-red-700 leading-snug">
            Results are overdue by {days - OVERDUE_DAYS + 1} day{days - OVERDUE_DAYS + 1 !== 1 ? 's' : ''}.
            Follow up with the vendor or consider re-dispatch.
          </p>
        </div>
      )}

      {dispatchMode === 'API' && (
        <p className="text-[10px] text-muted-foreground italic">
          API dispatch: system will push results automatically when ready.
        </p>
      )}

      {canAct ? (
        <button
          type="button"
          onClick={onMarkReceived}
          className="self-start flex items-center gap-1.5 h-8 px-3 rounded-md border border-input bg-background text-xs font-medium hover:bg-muted/50 transition-colors"
        >
          <CheckCircle2 className="size-3.5 text-green-600" />
          Mark Results Received
        </button>
      ) : (
        <p className="text-[10px] text-muted-foreground italic">Awaiting results — no action required from your role.</p>
      )}
    </div>
  );
}

// ─── Stage 3 — INGEST form ────────────────────────────────────────────────────

interface ParamDraft {
  id: string;
  parameter: string;
  value: string;
  unit: string;
  referenceRange: string;
}

function IngestStage({
  canAct,
  onSubmit,
}: {
  canAct: boolean;
  onSubmit: (params: MeResultParam[]) => void;
}) {
  const [params, setParams] = useState<ParamDraft[]>([
    { id: shortId(), parameter: '', value: '', unit: '', referenceRange: '' },
  ]);

  function addRow() {
    setParams((p) => [...p, { id: shortId(), parameter: '', value: '', unit: '', referenceRange: '' }]);
  }

  function removeRow(id: string) {
    setParams((p) => (p.length > 1 ? p.filter((r) => r.id !== id) : p));
  }

  function update(id: string, field: keyof ParamDraft, val: string) {
    setParams((p) => p.map((r) => (r.id === id ? { ...r, [field]: val } : r)));
  }

  const canSubmit = canAct && params.some((p) => p.parameter.trim() && p.value.trim());

  function handleSubmit() {
    if (!canSubmit) return;
    const results: MeResultParam[] = params
      .filter((p) => p.parameter.trim() && p.value.trim())
      .map((p) => ({
        id:             p.id,
        parameter:      p.parameter.trim(),
        value:          p.value.trim(),
        unit:           p.unit.trim(),
        referenceRange: p.referenceRange.trim(),
        isAbnormal:     isOutOfRange(p.value, p.referenceRange),
      }));
    onSubmit(results);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Stage 3 — Ingest Results
      </p>

      <div className="flex flex-col gap-2">
        {/* Header row */}
        <div className="grid grid-cols-[1fr_80px_80px_100px_28px] gap-1.5 px-1">
          {['Parameter', 'Value', 'Unit', 'Ref. Range', ''].map((h) => (
            <span key={h} className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide truncate">
              {h}
            </span>
          ))}
        </div>

        {params.map((p) => {
          const abnormal = isOutOfRange(p.value, p.referenceRange);
          return (
            <div
              key={p.id}
              className={cn(
                'grid grid-cols-[1fr_80px_80px_100px_28px] gap-1.5 items-center',
                abnormal && 'bg-red-50/40 rounded-md px-1 -mx-1',
              )}
            >
              <input
                type="text"
                value={p.parameter}
                onChange={(e) => update(p.id, 'parameter', e.target.value)}
                placeholder="e.g. HbA1c"
                disabled={!canAct}
                className="h-7 rounded border border-input bg-background px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-60"
              />
              <input
                type="text"
                value={p.value}
                onChange={(e) => update(p.id, 'value', e.target.value)}
                placeholder="e.g. 7.8"
                disabled={!canAct}
                className={cn(
                  'h-7 rounded border bg-background px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-60',
                  abnormal ? 'border-red-300 text-red-700 font-medium' : 'border-input',
                )}
              />
              <input
                type="text"
                value={p.unit}
                onChange={(e) => update(p.id, 'unit', e.target.value)}
                placeholder="e.g. %"
                disabled={!canAct}
                className="h-7 rounded border border-input bg-background px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-60"
              />
              <input
                type="text"
                value={p.referenceRange}
                onChange={(e) => update(p.id, 'referenceRange', e.target.value)}
                placeholder="e.g. < 6.5"
                disabled={!canAct}
                className="h-7 rounded border border-input bg-background px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => removeRow(p.id)}
                disabled={params.length === 1 || !canAct}
                className="p-1 rounded hover:bg-red-50 text-muted-foreground hover:text-red-600 transition-colors disabled:opacity-30"
              >
                <Trash2 className="size-3" />
              </button>

              {/* Inline abnormal indicator */}
              {abnormal && p.value && p.referenceRange && (
                <div className="col-span-5 flex items-center gap-1 px-1 pb-0.5">
                  <AlertTriangle className="size-2.5 text-red-500 shrink-0" />
                  <span className="text-[10px] text-red-600 font-medium">
                    Value {p.value} is outside reference range {p.referenceRange} — flagged abnormal
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {canAct && (
        <button
          type="button"
          onClick={addRow}
          className="self-start flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <Plus className="size-3" />
          Add parameter row
        </button>
      )}

      <div className="flex items-center gap-3">
        {canAct ? (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className={cn(
              'flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-semibold transition-colors',
              canSubmit
                ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                : 'bg-muted text-muted-foreground cursor-not-allowed',
            )}
          >
            <FlaskConical className="size-3" />
            Submit Results for QC
          </button>
        ) : (
          <p className="text-[10px] text-muted-foreground italic">
            Result ingestion requires Medical Ops role.
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Stage 4 — QC checklist ────────────────────────────────────────────────────

function QcStage({
  results,
  initialItems,
  qcStatus,
  qcRejectionReason,
  canAct,
  onSubmitQc,
  onRouteToUw,
}: {
  results: MeResultParam[];
  initialItems: MeQcItem[];
  qcStatus?: 'PASSED' | 'FAILED';
  qcRejectionReason?: string;
  canAct: boolean;
  onSubmitQc: (items: MeQcItem[], decision: 'PASSED' | 'FAILED', rejectionReason?: string) => void;
  onRouteToUw: () => void;
}) {
  const [items, setItems] = useState<MeQcItem[]>(initialItems);
  const [decision, setDecision] = useState<'PASSED' | 'FAILED' | ''>('');
  const [rejectionReason, setRejectionReason] = useState('');

  const uid = useId();

  const allReviewed = items.every((i) => i.decision !== undefined);
  const anyAbnormal = results.some((r) => r.isAbnormal);
  const canSubmitQc = canAct && decision !== '' && (decision === 'PASSED' ? allReviewed : rejectionReason.trim().length > 0);

  function setItemDecision(paramId: string, dec: 'ACCEPTED' | 'QUERIED' | undefined) {
    setItems((prev) => prev.map((i) => (i.paramId === paramId ? { ...i, decision: dec } : i)));
  }

  function setItemNote(paramId: string, note: string) {
    setItems((prev) => prev.map((i) => (i.paramId === paramId ? { ...i, note } : i)));
  }

  function acceptAll() {
    setItems((prev) => prev.map((i) => ({ ...i, decision: 'ACCEPTED' as const })));
  }

  function handleSubmit() {
    if (!canSubmitQc || !decision) return;
    onSubmitQc(items, decision, decision === 'FAILED' ? rejectionReason.trim() : undefined);
  }

  // Already decided
  if (qcStatus === 'PASSED') {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Stage 4 — QC
        </p>
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-green-200 bg-green-50">
          <CheckCircle2 className="size-4 text-green-600 shrink-0" />
          <p className="text-xs font-medium text-green-800">QC passed — results accepted.</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Stage 5 — Route to Underwriter
          </p>
          <p className="text-[11px] text-muted-foreground">
            All results are QC-cleared. Route to the underwriter to unblock the assessment tab.
          </p>
          {canAct ? (
            <button
              type="button"
              onClick={onRouteToUw}
              className="self-start flex items-center gap-1.5 h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors"
            >
              <ChevronRight className="size-3.5" />
              Route to Underwriter
            </button>
          ) : (
            <p className="text-[10px] text-muted-foreground italic">
              Routing requires Medical Ops role.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (qcStatus === 'FAILED') {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Stage 4 — QC
        </p>
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50">
          <XCircle className="size-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-medium text-red-800">QC failed — re-dispatch required.</p>
            {qcRejectionReason && (
              <p className="text-[10px] text-red-700 mt-0.5">Reason: {qcRejectionReason}</p>
            )}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground px-1">
          Proceed to Stage 2 — Dispatch to re-dispatch as a Further request.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Stage 4 — QC Review
        </p>
        {canAct && (
          <button
            type="button"
            onClick={acceptAll}
            className="text-[10px] font-medium text-primary hover:underline"
          >
            Accept all
          </button>
        )}
      </div>

      {anyAbnormal && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50">
          <AlertTriangle className="size-3.5 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[11px] text-amber-800">
            One or more parameters are flagged abnormal. Review each carefully before accepting.
          </p>
        </div>
      )}

      {/* Per-parameter checklist */}
      <div className="flex flex-col gap-2">
        {results.map((r) => {
          const item = items.find((i) => i.paramId === r.id);
          return (
            <div
              key={r.id}
              className={cn(
                'rounded-lg border px-3 py-2.5 flex flex-col gap-2',
                r.isAbnormal ? 'border-red-200 bg-red-50/40' : 'border-border/40 bg-muted/10',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-foreground">{r.parameter}</span>
                    <span className={cn(
                      'text-xs font-mono font-bold',
                      r.isAbnormal ? 'text-red-700' : 'text-foreground',
                    )}>
                      {r.value}{r.unit && ` ${r.unit}`}
                    </span>
                    {r.referenceRange && (
                      <span className="text-[10px] text-muted-foreground">
                        ref: {r.referenceRange}
                      </span>
                    )}
                    {r.isAbnormal && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide bg-red-100 text-red-700 border border-red-300">
                        <AlertTriangle className="size-2 shrink-0" />
                        Abnormal
                      </span>
                    )}
                  </div>
                </div>

                {/* Decision toggle */}
                <div className="flex rounded overflow-hidden border border-input shrink-0 h-7">
                  {(['ACCEPTED', 'QUERIED'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={!canAct}
                      onClick={() => setItemDecision(r.id, item?.decision === d ? undefined : d)}
                      className={cn(
                        'px-2 text-[10px] font-medium transition-colors',
                        item?.decision === d
                          ? d === 'ACCEPTED'
                            ? 'bg-green-600 text-white'
                            : 'bg-amber-500 text-white'
                          : 'bg-background text-muted-foreground hover:bg-muted/50',
                        !canAct && 'opacity-60 cursor-not-allowed',
                      )}
                    >
                      {d === 'ACCEPTED' ? '✓ Accept' : '? Query'}
                    </button>
                  ))}
                </div>
              </div>

              {item?.decision === 'QUERIED' && canAct && (
                <input
                  type="text"
                  value={item.note}
                  onChange={(e) => setItemNote(r.id, e.target.value)}
                  placeholder="Query note — e.g. value seems implausible, request clarification…"
                  className="h-7 rounded border border-amber-200 bg-background px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Pass / Fail decision */}
      {canAct && (
        <div className="flex flex-col gap-3 pt-1 border-t border-border/20">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-foreground">QC Decision:</span>
            <div className="flex gap-2">
              {(['PASSED', 'FAILED'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDecision(d)}
                  className={cn(
                    'h-8 px-3 rounded-md text-xs font-semibold border transition-colors',
                    decision === d
                      ? d === 'PASSED'
                        ? 'bg-green-600 text-white border-green-600'
                        : 'bg-red-600 text-white border-red-600'
                      : 'bg-background text-muted-foreground border-input hover:border-primary/50',
                  )}
                >
                  {d === 'PASSED' ? '✓ Accept' : '✗ Reject'}
                </button>
              ))}
            </div>
          </div>

          {decision === 'PASSED' && !allReviewed && (
            <p className="text-[11px] text-amber-700 flex items-center gap-1">
              <AlertTriangle className="size-3 shrink-0" />
              All parameters must be individually reviewed before accepting.
            </p>
          )}

          {decision === 'FAILED' && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${uid}-rej-reason`} className="text-xs font-medium text-foreground">
                Rejection Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                id={`${uid}-rej-reason`}
                rows={2}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="State why these results are being rejected — this triggers a Further re-dispatch…"
                className="rounded-md border border-input bg-background px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring resize-none"
              />
              <p className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">
                Rejecting QC will re-open Stage 2 as a <strong>Further</strong> request — visually and procedurally distinct from the initial dispatch.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmitQc}
            className={cn(
              'self-start flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-semibold transition-colors',
              canSubmitQc
                ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                : 'bg-muted text-muted-foreground cursor-not-allowed',
            )}
          >
            Submit QC Decision
          </button>
        </div>
      )}

      {!canAct && (
        <p className="text-[10px] text-muted-foreground italic">QC review requires Medical Ops role.</p>
      )}
    </div>
  );
}

// ─── ROUTED — terminal state ──────────────────────────────────────────────────

function RoutedState({ routedAt, origin }: { routedAt: string; origin: 'INITIAL' | 'FURTHER' }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3 px-4 py-4 rounded-xl border border-green-200 bg-green-50">
        <CheckCircle2 className="size-5 text-green-600 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-green-800">
            Routed to Underwriter — requirement auto-closed.
          </p>
          <p className="text-[11px] text-green-700 mt-1">
            Medical evidence ({origin === 'FURTHER' ? 'Further' : 'Initial'}) QC-cleared and forwarded on{' '}
            {fmtDate(routedAt)}. The assessment tab dependency blocker for this item has been cleared.
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Stage progress header ────────────────────────────────────────────────────

const STAGE_STEPS = ['Derive', 'Dispatch', 'Waiting', 'Ingest', 'QC', 'Route'] as const;

function StageProgress({ currentPhase }: { currentPhase: string }) {
  const phaseToIdx: Record<string, number> = {
    DISPATCH: 1,
    WAITING:  2,
    INGEST:   3,
    QC:       4,
    ROUTED:   5,
  };
  const active = phaseToIdx[currentPhase] ?? 1;

  return (
    <div className="flex items-center gap-0">
      {STAGE_STEPS.map((step, i) => {
        const done    = i < active;
        const current = i === active;
        return (
          <div key={step} className="flex items-center">
            <div className="flex flex-col items-center gap-0.5">
              <div className={cn(
                'size-4 rounded-full flex items-center justify-center text-[9px] font-bold',
                done    ? 'bg-green-500 text-white' :
                current ? 'bg-primary text-primary-foreground' :
                          'bg-muted text-muted-foreground/40',
              )}>
                {done ? '✓' : i + 1}
              </div>
              <span className={cn(
                'text-[9px] font-medium whitespace-nowrap',
                current ? 'text-primary' : done ? 'text-green-600' : 'text-muted-foreground/50',
              )}>
                {step}
              </span>
            </div>
            {i < STAGE_STEPS.length - 1 && (
              <div className={cn(
                'h-px w-4 mx-0.5 mb-3',
                i < active ? 'bg-green-400' : 'bg-border/40',
              )} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MedicalEvidenceWorkbench({
  requirementId,
  kind,
  origin: apiOrigin = 'INITIAL',
  initialDispatchStatus = 'NOT_DISPATCHED',
  initialDispatchedAt,
  role,
}: MedicalEvidenceWorkbenchProps) {
  const dispatch          = useMedicalEvidenceStore((s) => s.dispatch);
  const markReceived      = useMedicalEvidenceStore((s) => s.markResultsReceived);
  const submitResults     = useMedicalEvidenceStore((s) => s.submitResults);
  const submitQc          = useMedicalEvidenceStore((s) => s.submitQc);
  const routeToUw         = useMedicalEvidenceStore((s) => s.routeToUw);
  const entry             = useMedicalEvidenceStore((s) => s.entries[requirementId]);

  const canAct = MEDICAL_OPS_ROLES.has(role);

  // Derive effective phase from store (if actions taken) or from API state
  const effectivePhase = entry?.phase ?? (() => {
    if (initialDispatchStatus === 'DISPATCHED') return 'WAITING';
    if (initialDispatchStatus === 'RECEIVED')   return 'INGEST';
    if (initialDispatchStatus === 'REVIEWED')   return 'ROUTED';
    return 'DISPATCH';
  })();

  const effectiveOrigin     = entry?.currentOrigin ?? apiOrigin;
  const effectiveRound      = entry?.roundNumber   ?? 1;
  const effectiveDispatchAt = entry?.dispatchedAt  ?? initialDispatchedAt;

  return (
    <div className="flex flex-col gap-5">
      {/* Progress stepper */}
      <StageProgress currentPhase={effectivePhase} />

      <div className="border-t border-border/20 pt-4 flex flex-col gap-5">

        {/* Stage 1 — DERIVE (always visible as context) */}
        <DeriveStage
          kind={kind}
          origin={effectiveOrigin}
          roundNumber={effectiveRound}
        />

        {/* Stage 2 — DISPATCH */}
        {effectivePhase === 'DISPATCH' && (
          <DispatchStage
            origin={effectiveOrigin}
            roundNumber={effectiveRound}
            canAct={canAct}
            onDispatch={(mode, vendorName, vendorOrderId) =>
              dispatch(requirementId, mode, vendorName, vendorOrderId, effectiveOrigin, effectiveRound)
            }
          />
        )}

        {/* WAITING STATE */}
        {effectivePhase === 'WAITING' && (
          <WaitingState
            dispatchedAt={effectiveDispatchAt ?? new Date().toISOString()}
            vendorName={entry?.vendorName}
            vendorOrderId={entry?.vendorOrderId}
            dispatchMode={entry?.dispatchMode}
            origin={effectiveOrigin}
            canAct={canAct}
            onMarkReceived={() => markReceived(requirementId)}
          />
        )}

        {/* Stage 3 — INGEST */}
        {effectivePhase === 'INGEST' && (
          <IngestStage
            canAct={canAct}
            onSubmit={(results) => submitResults(requirementId, results)}
          />
        )}

        {/* Stage 4 — QC */}
        {effectivePhase === 'QC' && entry && (
          <QcStage
            results={entry.results}
            initialItems={entry.qcItems}
            qcStatus={entry.qcStatus}
            qcRejectionReason={entry.qcRejectionReason}
            canAct={canAct}
            onSubmitQc={(items, decision, reason) =>
              submitQc(requirementId, items, decision, reason)
            }
            onRouteToUw={() => routeToUw(requirementId)}
          />
        )}

        {/* ROUTED — terminal */}
        {effectivePhase === 'ROUTED' && (
          <RoutedState
            routedAt={entry?.routedAt ?? new Date().toISOString()}
            origin={effectiveOrigin}
          />
        )}
      </div>
    </div>
  );
}
