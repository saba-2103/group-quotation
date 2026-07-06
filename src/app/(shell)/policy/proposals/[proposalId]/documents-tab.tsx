'use client';

import { Fragment, useState, useRef } from 'react';
import {
  FileX, FileCheck2, CheckCircle2,
  File, Paperclip, X, PlusCircle, PenLine,
  AlertTriangle, UploadCloud, Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

type RequiredDocStatus = 'MISSING' | 'COLLECTED' | 'APPROVED';
type DocStatus = 'COLLECTED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';

interface RequiredDocItem {
  typeKey: string;
  label: string;
  description?: string;
  status: RequiredDocStatus;
}

interface AttachedDoc {
  id: string;
  typeKey: string;
  typeLabel: string;
  fileName: string;
  status: DocStatus;
  hasWetSignature: boolean;
  signedOn?: string;
  attachedAt: string;
  attachedBy: string;
}

export interface DocumentsTabData {
  requiredPack: RequiredDocItem[];
  documents: AttachedDoc[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

// ─── Required pack panel ──────────────────────────────────────────────────────

const PACK_STATUS_CFG: Record<RequiredDocStatus, {
  icon: React.FC<{ className?: string }>;
  iconCls: string;
  label: string;
  labelCls: string;
}> = {
  MISSING:   { icon: FileX,        iconCls: 'text-red-400',   label: 'Missing',   labelCls: 'text-red-600 font-semibold'  },
  COLLECTED: { icon: FileCheck2,   iconCls: 'text-amber-500', label: 'Collected', labelCls: 'text-amber-700'              },
  APPROVED:  { icon: CheckCircle2, iconCls: 'text-green-600', label: 'Approved',  labelCls: 'text-green-700'              },
};

function RequiredPackPanel({ pack }: { pack: RequiredDocItem[] }) {
  const approved  = pack.filter(d => d.status === 'APPROVED').length;
  const collected = pack.filter(d => d.status === 'COLLECTED').length;
  const complete  = approved + collected;
  const total     = pack.length;
  const pct       = total > 0 ? Math.round((complete / total) * 100) : 0;
  const allDone   = complete === total;

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
          Required Pack
        </p>
        <div className="flex items-center gap-3">
          <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all', allDone ? 'bg-green-500' : 'bg-amber-400')}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className={cn('text-xs font-medium', allDone ? 'text-green-600' : 'text-muted-foreground')}>
            {complete} of {total}
          </span>
        </div>
      </div>

      {/* Items — missing rows come first (sorted by urgency inside the seed, but render in order) */}
      <ul className="divide-y divide-border/50">
        {pack.map(item => {
          const cfg  = PACK_STATUS_CFG[item.status];
          const Icon = cfg.icon;
          return (
            <li
              key={item.typeKey}
              className={cn(
                'flex items-center gap-3 px-5 py-3',
                item.status === 'MISSING' && 'bg-red-50/40',
              )}
            >
              <Icon className={cn('size-4 shrink-0', cfg.iconCls)} />
              <div className="flex-1 min-w-0">
                <span className={cn(
                  'text-sm',
                  item.status === 'MISSING' ? 'font-semibold text-foreground' : 'text-foreground/80',
                )}>
                  {item.label}
                </span>
                {item.description && (
                  <p className="text-[10px] text-muted-foreground/70 mt-0.5">{item.description}</p>
                )}
              </div>
              <span className={cn('text-xs shrink-0', cfg.labelCls)}>
                {cfg.label}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ─── Doc status chip ──────────────────────────────────────────────────────────

const DOC_STATUS_CFG: Record<DocStatus, { label: string; cls: string }> = {
  COLLECTED:  { label: 'Collected',  cls: 'bg-blue-50   text-blue-700   border-blue-200'   },
  APPROVED:   { label: 'Approved',   cls: 'bg-green-50  text-green-700  border-green-200'  },
  REJECTED:   { label: 'Rejected',   cls: 'bg-red-50    text-red-700    border-red-200'    },
  SUPERSEDED: { label: 'Superseded', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
};

// ─── Remove confirmation (inline row) ────────────────────────────────────────

function RemoveConfirmRow({ docName, onConfirm, onCancel }: {
  docName: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <tr className="bg-amber-50">
      <td colSpan={7} className="px-5 py-3 border-t border-amber-200">
        <div className="flex items-start gap-3">
          <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-amber-800">
              Withdraw <span className="font-semibold">&ldquo;{docName}&rdquo;</span> from this pack?
            </p>
            <p className="text-xs text-amber-700 mt-0.5">
              This marks the document as withdrawn from the proposal pack.
              The file record is retained for audit.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onCancel}
              className="px-3 py-1.5 text-xs font-medium text-muted-foreground border border-border rounded-md hover:bg-muted/50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              className="px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-100 border border-amber-300 rounded-md hover:bg-amber-200 transition-colors"
            >
              Mark as Withdrawn
            </button>
          </div>
        </div>
      </td>
    </tr>
  );
}

// ─── Withdrawn tombstone row ──────────────────────────────────────────────────

function WithdrawnRow({ doc }: { doc: AttachedDoc }) {
  return (
    <tr className="opacity-50">
      <td className="px-5 py-2.5">
        <span className="text-sm text-muted-foreground line-through">{doc.typeLabel}</span>
      </td>
      <td className="px-4 py-2.5">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <File className="size-3 shrink-0" />
          <span className="line-through">{doc.fileName}</span>
        </span>
      </td>
      <td className="px-4 py-2.5 text-center">
        <span className="inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium bg-muted/40 text-muted-foreground/60 border-border/40">
          Withdrawn
        </span>
      </td>
      <td className="px-4 py-2.5 text-center text-muted-foreground/40 text-sm">—</td>
      <td className="px-4 py-2.5 text-xs text-muted-foreground/40">—</td>
      <td className="px-5 py-2.5 text-xs text-muted-foreground/40">—</td>
      <td className="px-4 py-2.5" />
    </tr>
  );
}

// ─── Documents table ──────────────────────────────────────────────────────────

interface DocRow extends AttachedDoc { isRemoved: boolean; }

function DocumentsTable({
  docs,
  onRemove,
  onAttachClick,
}: {
  docs: DocRow[];
  onRemove: (id: string) => void;
  onAttachClick: () => void;
}) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const activeCount = docs.filter(d => !d.isRemoved).length;

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      {/* Panel header with Attach action */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
          Document Pack
        </p>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {activeCount} document{activeCount !== 1 ? 's' : ''}
          </span>
          <button
            onClick={onAttachClick}
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-primary border border-primary/30 rounded-md hover:bg-primary/5 transition-colors"
          >
            <PlusCircle className="size-3" />
            Attach
          </button>
        </div>
      </div>

      {docs.length === 0 ? (
        <div className="py-10 flex flex-col items-center gap-2 text-center">
          <File className="size-6 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">No documents attached yet.</p>
          <button
            onClick={onAttachClick}
            className="mt-1 flex items-center gap-1.5 text-xs text-primary hover:underline"
          >
            <Paperclip className="size-3" />
            Attach the first document
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/10">
                <th className="px-5 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Type
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  File
                </th>
                <th className="px-4 py-2.5 text-center text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Status
                </th>
                <th className="px-4 py-2.5 text-center text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Wet&nbsp;Sig
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Signed&nbsp;On
                </th>
                <th className="px-5 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Attached
                </th>
                <th className="px-4 py-2.5 w-10" />
              </tr>
            </thead>
            <tbody>
              {docs.map((doc, i) => {
                if (doc.isRemoved) {
                  return (
                    <Fragment key={doc.id}>
                      <WithdrawnRow doc={doc} />
                    </Fragment>
                  );
                }

                const sc           = DOC_STATUS_CFG[doc.status];
                const isConfirming = confirmingId === doc.id;

                return (
                  <Fragment key={doc.id}>
                    <tr className={cn(
                      'border-b border-border/50 last:border-b-0',
                      i % 2 === 1 && 'bg-muted/5',
                      isConfirming && 'border-b-0',
                    )}>
                      <td className="px-5 py-3 font-medium text-foreground">{doc.typeLabel}</td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-1.5 text-xs text-foreground/70">
                          <File className="size-3 text-muted-foreground shrink-0" />
                          {doc.fileName}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={cn(
                          'inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium',
                          sc.cls,
                        )}>
                          {sc.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {doc.hasWetSignature ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                            <PenLine className="size-2.5" />
                            Wet
                          </span>
                        ) : (
                          <span className="text-muted-foreground/40 text-sm">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {doc.signedOn
                          ? fmtDate(doc.signedOn)
                          : <span className="text-muted-foreground/40">—</span>
                        }
                      </td>
                      <td className="px-5 py-3">
                        <span className="text-xs text-foreground/70">{fmtDate(doc.attachedAt)}</span>
                        <p className="text-[10px] text-muted-foreground/60 mt-0.5">{doc.attachedBy}</p>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setConfirmingId(isConfirming ? null : doc.id)}
                          className={cn(
                            'p-1.5 rounded transition-colors',
                            isConfirming
                              ? 'text-amber-600 bg-amber-100'
                              : 'text-muted-foreground/40 hover:text-muted-foreground hover:bg-muted',
                          )}
                          title="Remove from pack"
                        >
                          <X className="size-3.5" />
                        </button>
                      </td>
                    </tr>

                    {isConfirming && (
                      <RemoveConfirmRow
                        docName={doc.fileName}
                        onConfirm={() => {
                          onRemove(doc.id);
                          setConfirmingId(null);
                        }}
                        onCancel={() => setConfirmingId(null)}
                      />
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Attach document drawer ───────────────────────────────────────────────────

function AttachDocumentDrawer({
  onClose,
  onAttach,
  docTypes,
}: {
  onClose: () => void;
  onAttach: (doc: Omit<AttachedDoc, 'id'>) => void;
  docTypes: { key: string; label: string }[];
}) {
  const [selectedType, setSelectedType] = useState('');
  const [fileName, setFileName]         = useState('');
  const [hasWetSig, setHasWetSig]       = useState(false);
  const [signedOn, setSignedOn]         = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const typeLabel  = docTypes.find(t => t.key === selectedType)?.label
    ?? (selectedType === 'OTHER' ? 'Other' : '');
  const canSubmit  = selectedType && fileName.trim();

  function handleSubmit() {
    if (!canSubmit) return;
    onAttach({
      typeKey:          selectedType,
      typeLabel:        typeLabel,
      fileName:         fileName.trim(),
      status:           'COLLECTED',
      hasWetSignature:  hasWetSig,
      signedOn:         hasWetSig && signedOn ? signedOn : undefined,
      attachedAt:       new Date().toISOString(),
      attachedBy:       'You',
    });
    onClose();
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/20 z-40" aria-hidden onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-[400px] max-w-[90vw] bg-background border-l border-border shadow-xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Paperclip className="size-4 text-muted-foreground" />
            <span className="text-sm font-semibold text-foreground">Attach Document</span>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Form body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">

          {/* Document type */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-foreground">
              Document Type <span className="text-red-500">*</span>
            </label>
            <select
              value={selectedType}
              onChange={e => setSelectedType(e.target.value)}
              className="w-full text-sm border border-border rounded-lg px-3 py-2 bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">— Select type —</option>
              {docTypes.map(t => (
                <option key={t.key} value={t.key}>{t.label}</option>
              ))}
              <option value="OTHER">Other</option>
            </select>
          </div>

          {/* File picker */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-foreground">
              File <span className="text-red-500">*</span>
            </label>
            <div
              onClick={() => fileRef.current?.click()}
              className={cn(
                'w-full border border-dashed rounded-lg px-4 py-5 flex flex-col items-center gap-2',
                'cursor-pointer hover:bg-muted/20 transition-colors',
                fileName ? 'border-primary/40 bg-primary/5' : 'border-border',
              )}
            >
              <UploadCloud className={cn('size-6', fileName ? 'text-primary/60' : 'text-muted-foreground/40')} />
              {fileName ? (
                <div className="text-center">
                  <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
                    <File className="size-3.5 shrink-0" />
                    {fileName}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">Click to change</p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Click to choose a file</p>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              onChange={e => setFileName(e.target.files?.[0]?.name ?? '')}
            />
          </div>

          {/* Wet signature toggle */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-foreground">Wet Signature</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Original physical signature is present on this document
              </p>
            </div>
            <button
              role="switch"
              aria-checked={hasWetSig}
              onClick={() => {
                setHasWetSig(v => !v);
                if (hasWetSig) setSignedOn('');
              }}
              className={cn(
                'relative inline-flex shrink-0 h-5 w-9 rounded-full transition-colors focus:outline-none',
                hasWetSig ? 'bg-blue-500' : 'bg-muted-foreground/30',
              )}
            >
              <span className={cn(
                'pointer-events-none absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform',
                hasWetSig ? 'translate-x-4' : 'translate-x-0.5',
              )} />
            </button>
          </div>

          {/* Signed on (conditional) */}
          {hasWetSig && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-foreground">Signed On</label>
              <input
                type="date"
                value={signedOn}
                onChange={e => setSignedOn(e.target.value)}
                className="w-full text-sm border border-border rounded-lg px-3 py-2 bg-background focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
          )}

          {/* Submit */}
          <div className="pt-1">
            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className={cn(
                'w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-colors',
                canSubmit
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                  : 'bg-muted text-muted-foreground cursor-not-allowed',
              )}
            >
              <Paperclip className="size-4" />
              Attach to Pack
            </button>
          </div>

          {/* Stub note */}
          <div className="px-4 py-3 rounded-xl border border-dashed border-border/60 bg-muted/10 flex flex-col items-center gap-1 text-center">
            <Info className="size-4 text-muted-foreground/40" />
            <p className="text-xs font-medium text-muted-foreground">
              Document collection workbench
            </p>
            <p className="text-[10px] text-muted-foreground/60">
              Multi-step collection, review, and approval workflow — separate build.
            </p>
          </div>
        </div>
      </div>
    </>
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

export function DocumentsTab({ documentsData }: { documentsData?: DocumentsTabData }) {
  const [removedIds, setRemovedIds]   = useState<Set<string>>(new Set());
  const [localDocs, setLocalDocs]     = useState<AttachedDoc[]>([]);
  const [showAttach, setShowAttach]   = useState(false);

  if (!documentsData) return <DocumentsTabSkeleton />;

  const allDocs: DocRow[] = [
    ...documentsData.documents.map(d => ({ ...d, isRemoved: removedIds.has(d.id) })),
    ...localDocs.map(d => ({ ...d, isRemoved: removedIds.has(d.id) })),
  ];

  // Reflect locally-attached docs in the required pack status
  const resolvedPack = documentsData.requiredPack.map(item => {
    const hasLocal = localDocs.some(d => d.typeKey === item.typeKey && !removedIds.has(d.id));
    if (hasLocal && item.status === 'MISSING') {
      return { ...item, status: 'COLLECTED' as RequiredDocStatus };
    }
    return item;
  });

  function handleRemove(id: string) {
    setRemovedIds(prev => new Set([...prev, id]));
  }

  function handleAttach(doc: Omit<AttachedDoc, 'id'>) {
    setLocalDocs(prev => [...prev, { ...doc, id: `local-${uid()}` }]);
  }

  const docTypes = documentsData.requiredPack.map(d => ({ key: d.typeKey, label: d.label }));

  return (
    <>
      <div className="flex flex-col gap-5">
        {/* 1. Required pack checklist — what's missing, shown first */}
        <RequiredPackPanel pack={resolvedPack} />

        {/* 2 + 3. Documents table with Attach action in header */}
        <DocumentsTable
          docs={allDocs}
          onRemove={handleRemove}
          onAttachClick={() => setShowAttach(true)}
        />
      </div>

      {showAttach && (
        <AttachDocumentDrawer
          onClose={() => setShowAttach(false)}
          onAttach={handleAttach}
          docTypes={docTypes}
        />
      )}
    </>
  );
}
