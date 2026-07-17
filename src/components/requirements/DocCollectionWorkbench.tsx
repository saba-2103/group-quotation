'use client';

import { useState, useRef } from 'react';
import {
  CheckCircle2, XCircle, AlertTriangle, FileText,
  UploadCloud, File, Trash2, PenLine, Info, User,
  Lock, ChevronDown, ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDocCollectionStore } from '@/stores/docCollectionStore';
import type { LocalUpload } from '@/stores/docCollectionStore';
import type { RequiredDocItem, AttachedDoc } from '@/app/(shell)/policy/proposals/[proposalId]/documents-tab';
import type { SignerRecord } from '@/app/(shell)/policy/proposals/[proposalId]/config-tab';

// Stable fallback so the Zustand selector never returns a new reference when
// there are no uploads for a given requirement (avoids getSnapshot loop).
const EMPTY_UPLOADS: LocalUpload[] = [];

// ─── Props ────────────────────────────────────────────────────────────────────

export interface DocCollectionWorkbenchProps {
  requirementId: string;
  scopeType: 'PROPOSAL' | 'MEMBER';
  proposalId: string;
  // Proposal-scope
  requiredPack?: RequiredDocItem[];
  existingDocs?: AttachedDoc[];
  signers?: SignerRecord[];
  snapshotFrozen?: boolean;
  effectiveDate?: string;
  // Member-scope
  completionRule?: 'MANDATORY' | 'CONDITIONAL' | 'OPTIONAL';
  docType?: string;
  initialDocStatus?: 'PENDING' | 'UPLOADED' | 'VERIFIED' | 'REJECTED';
  // Identity
  role: string;
  userId: string;
  userName: string;
  // Called when requirement is closed (for parent refresh if needed)
  onComplete?: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

const RULE_CFG: Record<string, { label: string; cls: string }> = {
  MANDATORY:   { label: 'Mandatory',   cls: 'bg-red-50 text-red-700 border-red-200' },
  CONDITIONAL: { label: 'Conditional', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  OPTIONAL:    { label: 'Optional',    cls: 'bg-muted text-muted-foreground border-border' },
};

const PACK_STATUS_CFG: Record<string, { label: string; cls: string; icon: string }> = {
  MISSING:   { label: 'Missing',   cls: 'text-red-600',   icon: 'circle' },
  COLLECTED: { label: 'Collected', cls: 'text-amber-600', icon: 'check'  },
  APPROVED:  { label: 'Approved',  cls: 'text-green-600', icon: 'check'  },
};

// ─── Wet-sig validation ───────────────────────────────────────────────────────

function validateWetSig(
  signedOn: string | undefined,
  signerRef: string | undefined,
  effectiveDate: string | undefined,
  signers: SignerRecord[] | undefined,
  snapshotFrozen: boolean | undefined,
): { invalid: boolean; reason?: string } {
  if (!signedOn && !signerRef) return { invalid: false };

  if (signedOn && effectiveDate) {
    if (signedOn > effectiveDate) {
      return { invalid: true, reason: `Signed on ${signedOn} is after effective date ${effectiveDate} (BR-PRP-61 WET_SIG_INVALID)` };
    }
  }

  if (signerRef && snapshotFrozen && signers && signers.length > 0) {
    const inSnapshot = signers.some((s) => s.id === signerRef);
    if (!inSnapshot) {
      return { invalid: true, reason: 'Signer is not in the frozen signatory snapshot (BR-PRP-61 WET_SIG_INVALID)' };
    }
  }

  return { invalid: false };
}

// ─── Uploaded file row ────────────────────────────────────────────────────────

function LocalFileRow({
  upload, onRemove,
}: {
  upload: LocalUpload;
  onRemove: () => void;
}) {
  const { invalid, reason } = upload.wetSigInvalid
    ? { invalid: true, reason: upload.wetSigInvalidReason }
    : { invalid: false, reason: undefined };

  return (
    <div className={cn(
      'rounded-lg border px-3 py-2.5',
      invalid ? 'border-red-200 bg-red-50/50' : 'border-border bg-muted/10',
    )}>
      <div className="flex items-start gap-2">
        <File className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-foreground truncate">{upload.fileName}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {upload.docTypeLabel}
            {' · '}
            <span className="italic">Uploaded {fmtDateTime(upload.uploadedAt)} by {upload.uploadedBy}</span>
          </p>

          {upload.hasWetSig && (
            <div className="flex items-center gap-1.5 mt-1">
              <PenLine className="size-3 text-blue-500 shrink-0" />
              <span className="text-[10px] text-blue-700">
                Wet-signed
                {upload.signedOn && <> · {upload.signedOn}</>}
                {upload.signerName && <> · {upload.signerName}</>}
              </span>
            </div>
          )}

          {invalid && reason && (
            <div className="flex items-start gap-1.5 mt-1">
              <AlertTriangle className="size-3 text-red-500 shrink-0 mt-0.5" />
              <p className="text-[10px] text-red-700">{reason}</p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onRemove}
          className="p-1 rounded hover:bg-red-50 hover:text-red-600 text-muted-foreground transition-colors shrink-0"
          title="Remove upload"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

function ExistingFileRow({ doc }: { doc: AttachedDoc }) {
  const statusCls = doc.status === 'APPROVED' ? 'text-green-600' : doc.status === 'REJECTED' ? 'text-red-600' : 'text-amber-600';

  return (
    <div className="rounded-lg border border-border/50 bg-muted/5 px-3 py-2">
      <div className="flex items-start gap-2">
        <File className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-foreground truncate">{doc.fileName}</p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className={cn('text-[10px] font-medium', statusCls)}>{doc.status}</span>
            <span className="text-[10px] text-muted-foreground">
              {fmtDate(doc.attachedAt)} · {doc.attachedBy}
            </span>
          </div>
          {doc.hasWetSignature && (
            <div className="flex items-center gap-1 mt-0.5">
              <PenLine className="size-3 text-blue-400 shrink-0" />
              <span className="text-[10px] text-blue-600">
                Wet-signed{doc.signedOn ? ` · ${doc.signedOn}` : ''}
              </span>
            </div>
          )}
        </div>
        <span className="text-[9px] px-1.5 py-0.5 rounded bg-muted/50 text-muted-foreground shrink-0">server</span>
      </div>
    </div>
  );
}

// ─── Upload form ──────────────────────────────────────────────────────────────

function UploadForm({
  requirementId,
  defaultTypeKey,
  typeOptions,
  signers,
  snapshotFrozen,
  effectiveDate,
  userName,
  userRole,
  onDone,
}: {
  requirementId: string;
  defaultTypeKey?: string;
  typeOptions: { key: string; label: string }[];
  signers?: SignerRecord[];
  snapshotFrozen?: boolean;
  effectiveDate?: string;
  userName: string;
  userRole: string;
  onDone: () => void;
}) {
  const add = useDocCollectionStore((s) => s.add);

  const [typeKey,     setTypeKey]    = useState(defaultTypeKey ?? (typeOptions[0]?.key ?? ''));
  const [fileName,    setFileName]   = useState('');
  const [hasWetSig,   setHasWetSig]  = useState(false);
  const [signedOn,    setSignedOn]   = useState('');
  const [signerRef,   setSignerRef]  = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const typeLabel = typeOptions.find((t) => t.key === typeKey)?.label ?? typeKey;
  const canSubmit = typeKey && fileName.trim();

  function handleSubmit() {
    if (!canSubmit) return;

    const { invalid, reason } = validateWetSig(
      hasWetSig && signedOn ? signedOn : undefined,
      hasWetSig && signerRef ? signerRef : undefined,
      effectiveDate,
      signers,
      snapshotFrozen,
    );

    const signerName = signers?.find((s) => s.id === signerRef)?.name;

    add({
      requirementId,
      docTypeKey:     typeKey,
      docTypeLabel:   typeLabel,
      fileName:       fileName.trim(),
      hasWetSig,
      signedOn:       hasWetSig && signedOn ? signedOn : undefined,
      signerRef:      hasWetSig && signerRef ? signerRef : undefined,
      signerName,
      uploadedBy:     userName,
      uploadedByRole: userRole,
      wetSigInvalid:  invalid,
      wetSigInvalidReason: reason,
    });

    onDone();
  }

  return (
    <div className="rounded-xl border border-border bg-card px-4 py-4 space-y-4">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Upload a Document
      </p>

      {/* Doc type */}
      {typeOptions.length > 1 && (
        <div className="space-y-1">
          <label className="text-xs font-medium text-foreground">Document Type</label>
          <select
            value={typeKey}
            onChange={(e) => setTypeKey(e.target.value)}
            className="w-full text-xs rounded-md border border-border bg-background px-2.5 py-2 focus:outline-none focus:ring-1 focus:ring-ring"
          >
            {typeOptions.map((t) => (
              <option key={t.key} value={t.key}>{t.label}</option>
            ))}
          </select>
        </div>
      )}

      {/* File picker */}
      <div className="space-y-1">
        <label className="text-xs font-medium text-foreground">
          File <span className="text-red-500">*</span>
        </label>
        <div
          onClick={() => fileRef.current?.click()}
          className={cn(
            'rounded-lg border border-dashed px-4 py-4 flex flex-col items-center gap-1.5 cursor-pointer hover:bg-muted/20 transition-colors',
            fileName ? 'border-primary/40 bg-primary/5' : 'border-border',
          )}
        >
          <UploadCloud className={cn('size-5', fileName ? 'text-primary/60' : 'text-muted-foreground/40')} />
          {fileName ? (
            <p className="text-xs font-medium text-foreground flex items-center gap-1">
              <File className="size-3 shrink-0" />{fileName}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">Drag & drop or click to browse</p>
          )}
          {fileName && <p className="text-[10px] text-muted-foreground">Click to change</p>}
        </div>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? '')}
        />
      </div>

      {/* Wet-signature toggle */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-foreground">Wet Signature</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">Original physical signature present on document</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={hasWetSig}
          onClick={() => { setHasWetSig((v) => !v); if (hasWetSig) { setSignedOn(''); setSignerRef(''); } }}
          className={cn(
            'relative inline-flex shrink-0 h-5 w-9 rounded-full transition-colors focus:outline-none',
            hasWetSig ? 'bg-blue-500' : 'bg-muted-foreground/30',
          )}
        >
          <span className={cn('pointer-events-none absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform', hasWetSig ? 'translate-x-4' : 'translate-x-0.5')} />
        </button>
      </div>

      {hasWetSig && (
        <div className="space-y-3 pl-3 border-l-2 border-blue-200">
          {/* Signed on */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">Signed On</label>
            <input
              type="date"
              value={signedOn}
              max={effectiveDate ?? undefined}
              onChange={(e) => setSignedOn(e.target.value)}
              className="w-full text-xs rounded-md border border-border bg-background px-2.5 py-2 focus:outline-none focus:ring-1 focus:ring-ring"
            />
            {signedOn && effectiveDate && signedOn > effectiveDate && (
              <p className="flex items-center gap-1 text-[10px] text-red-600">
                <AlertTriangle className="size-3 shrink-0" />
                After effective date {effectiveDate} — BR-PRP-61 WET_SIG_INVALID
              </p>
            )}
          </div>

          {/* Signer */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">Signer</label>
            {signers && signers.length > 0 ? (
              <>
                <select
                  value={signerRef}
                  onChange={(e) => setSignerRef(e.target.value)}
                  className="w-full text-xs rounded-md border border-border bg-background px-2.5 py-2 focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="">— Select from snapshot —</option>
                  {signers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} · {s.role}</option>
                  ))}
                </select>
                {!snapshotFrozen && (
                  <p className="flex items-center gap-1 text-[10px] text-amber-600">
                    <AlertTriangle className="size-3 shrink-0" />
                    Signatory snapshot not yet frozen — signer validation deferred
                  </p>
                )}
              </>
            ) : (
              <input
                type="text"
                value={signerRef}
                onChange={(e) => setSignerRef(e.target.value)}
                placeholder="Signer name or ref"
                className="w-full text-xs rounded-md border border-border bg-background px-2.5 py-2 focus:outline-none focus:ring-1 focus:ring-ring"
              />
            )}
          </div>
        </div>
      )}

      {/* Submit */}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!canSubmit}
        className="w-full py-2 rounded-md bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-primary/90 transition-colors"
      >
        Upload Document
      </button>
    </div>
  );
}

// ─── Main export — DocCollectionWorkbench ─────────────────────────────────────

export function DocCollectionWorkbench({
  requirementId, scopeType, proposalId,
  requiredPack, existingDocs, signers, snapshotFrozen, effectiveDate,
  completionRule, docType, initialDocStatus,
  role, userId, userName,
  onComplete,
}: DocCollectionWorkbenchProps) {
  const localUploads    = useDocCollectionStore((s) => s.uploads[requirementId] ?? EMPTY_UPLOADS);
  const removeUpload    = useDocCollectionStore((s) => s.remove);

  const [showForm,        setShowForm]       = useState(false);
  const [formDefaultType, setFormDefaultType] = useState<string>('');
  const [expandedItems,   setExpandedItems]   = useState<Record<string, boolean>>({});

  const canUpload = ['OPS', 'SENIOR_OPS', 'OPS_MEMBER', 'MEDICAL_OPS'].includes(role);

  // ── Proposal scope: Required Set completion check ──────────────────────────

  const packCoverage = (() => {
    if (scopeType !== 'PROPOSAL' || !requiredPack) return null;
    return requiredPack.map((item) => {
      const fromExisting = (existingDocs ?? []).filter(
        (d) => d.typeKey === item.typeKey && (d.status === 'COLLECTED' || d.status === 'APPROVED'),
      );
      const fromLocal = localUploads.filter((u) => u.docTypeKey === item.typeKey);
      const covered   = fromExisting.length > 0 || fromLocal.length > 0;
      return { item, covered, fromExisting, fromLocal };
    });
  })();

  const isComplete = (() => {
    if (scopeType === 'PROPOSAL' && packCoverage) {
      return packCoverage.length > 0 && packCoverage.every((c) => c.covered);
    }
    if (scopeType === 'MEMBER') {
      if (completionRule === 'MANDATORY' || completionRule === 'CONDITIONAL') {
        return localUploads.length > 0;
      }
      return false;
    }
    return false;
  })();

  // ── Type options for upload form ───────────────────────────────────────────

  const typeOptions: { key: string; label: string }[] = scopeType === 'PROPOSAL' && requiredPack
    ? requiredPack.map((p) => ({ key: p.typeKey, label: p.label }))
    : docType ? [{ key: 'doc', label: docType }] : [{ key: 'doc', label: 'Document' }];

  function openFormForType(typeKey: string) {
    setFormDefaultType(typeKey);
    setShowForm(true);
  }

  // ── Completion banner ──────────────────────────────────────────────────────

  if (isComplete) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-green-200 bg-green-50">
          <CheckCircle2 className="size-4 text-green-600 shrink-0" />
          <p className="text-xs font-semibold text-green-800">
            {scopeType === 'PROPOSAL' ? 'All required documents collected — requirement will auto-close.' : 'Document uploaded — requirement will auto-close.'}
          </p>
        </div>

        {/* Show what was uploaded */}
        {localUploads.length > 0 && (
          <div className="space-y-1.5">
            {localUploads.map((u) => (
              <LocalFileRow key={u.id} upload={u} onRemove={() => removeUpload(requirementId, u.id)} />
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── Proposal scope: Required Set view ─────────────────────────────────────

  if (scopeType === 'PROPOSAL' && packCoverage) {
    const missing  = packCoverage.filter((c) => !c.covered);
    const covered  = packCoverage.filter((c) => c.covered);

    return (
      <div className="space-y-4">
        {/* Summary */}
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Required Set
          </p>
          <span className={cn(
            'text-[10px] font-medium px-2 py-0.5 rounded-full',
            missing.length === 0 ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700',
          )}>
            {covered.length}/{packCoverage.length} covered
          </span>
        </div>

        {/* Pack items list */}
        <div className="space-y-1.5">
          {packCoverage.map(({ item, covered: isCovered, fromExisting, fromLocal }) => {
            const isExpanded = expandedItems[item.typeKey];
            const allFiles = [...fromExisting, ...fromLocal];

            return (
              <div key={item.typeKey} className={cn(
                'rounded-lg border',
                isCovered ? 'border-green-200 bg-green-50/30' : 'border-amber-200/60 bg-amber-50/20',
              )}>
                <div
                  className="flex items-center gap-2 px-3 py-2 cursor-pointer"
                  onClick={() => setExpandedItems((v) => ({ ...v, [item.typeKey]: !v[item.typeKey] }))}
                >
                  {isCovered
                    ? <CheckCircle2 className="size-3.5 text-green-600 shrink-0" />
                    : <XCircle className="size-3.5 text-amber-600 shrink-0" />
                  }
                  <span className="text-xs font-medium text-foreground flex-1">{item.label}</span>
                  {isCovered
                    ? <span className="text-[10px] text-green-600">{allFiles.length} file{allFiles.length !== 1 ? 's' : ''}</span>
                    : <span className="text-[10px] text-amber-700 font-medium">Missing</span>
                  }
                  {isCovered && (isExpanded ? <ChevronDown className="size-3.5 text-muted-foreground" /> : <ChevronRight className="size-3.5 text-muted-foreground" />)}
                  {!isCovered && canUpload && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); openFormForType(item.typeKey); }}
                      className="text-[10px] font-semibold text-blue-600 hover:text-blue-800 underline underline-offset-2 ml-1"
                    >
                      Upload →
                    </button>
                  )}
                </div>

                {isCovered && isExpanded && (
                  <div className="px-3 pb-3 space-y-1.5 border-t border-green-200/50 pt-2">
                    {fromExisting.map((d) => <ExistingFileRow key={d.id} doc={d} />)}
                    {fromLocal.map((u) => (
                      <LocalFileRow key={u.id} upload={u} onRemove={() => removeUpload(requirementId, u.id)} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* All local uploads for this requirement (not tied to specific pack item) */}
        {localUploads.filter((u) => !packCoverage.some((p) => p.item.typeKey === u.docTypeKey)).length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] text-muted-foreground">Additional uploads</p>
            {localUploads
              .filter((u) => !packCoverage.some((p) => p.item.typeKey === u.docTypeKey))
              .map((u) => (
                <LocalFileRow key={u.id} upload={u} onRemove={() => removeUpload(requirementId, u.id)} />
              ))}
          </div>
        )}

        {/* Upload form or trigger */}
        {canUpload && (
          showForm ? (
            <UploadForm
              requirementId={requirementId}
              defaultTypeKey={formDefaultType}
              typeOptions={typeOptions}
              signers={signers}
              snapshotFrozen={snapshotFrozen}
              effectiveDate={effectiveDate}
              userName={userName}
              userRole={role}
              onDone={() => setShowForm(false)}
            />
          ) : (
            missing.length > 0 && (
              <button
                type="button"
                onClick={() => { setFormDefaultType(missing[0].item.typeKey); setShowForm(true); }}
                className="w-full py-2 rounded-md border border-dashed border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors flex items-center justify-center gap-2"
              >
                <UploadCloud className="size-3.5" /> Upload document
              </button>
            )
          )
        )}

        {!canUpload && missing.length > 0 && (
          <p className="text-[11px] text-muted-foreground italic text-center py-2">
            Document upload is performed by an Ops team member.
          </p>
        )}

        {/* Effective date + snapshot context */}
        {(effectiveDate || snapshotFrozen !== undefined) && (
          <div className="flex items-start gap-1.5 text-[10px] text-muted-foreground/70">
            <Info className="size-3 shrink-0 mt-0.5" />
            <span>
              {effectiveDate && <>Effective date: <span className="font-medium">{effectiveDate}</span>. </>}
              {snapshotFrozen === true && <>Signatory snapshot frozen — wet-sig signer validation active.</>}
              {snapshotFrozen === false && <>Signatory snapshot not yet frozen — signer validation deferred.</>}
            </span>
          </div>
        )}
      </div>
    );
  }

  // ── Member scope (or proposal with no required pack) ──────────────────────

  const ruleCfg = completionRule ? RULE_CFG[completionRule] : null;

  return (
    <div className="space-y-4">
      {/* Context */}
      <div className="space-y-1.5">
        {docType && (
          <p className="text-sm font-semibold text-foreground">{docType}</p>
        )}
        <div className="flex flex-wrap gap-1.5">
          {ruleCfg && (
            <span className={cn('text-[10px] font-medium px-2 py-0.5 rounded border', ruleCfg.cls)}>
              {ruleCfg.label}
            </span>
          )}
          {initialDocStatus && (
            <span className="text-[10px] font-medium px-2 py-0.5 rounded border bg-muted text-muted-foreground border-border">
              {initialDocStatus}
            </span>
          )}
        </div>
      </div>

      {/* Uploads */}
      {localUploads.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Uploaded</p>
          {localUploads.map((u) => (
            <LocalFileRow key={u.id} upload={u} onRemove={() => removeUpload(requirementId, u.id)} />
          ))}
        </div>
      )}

      {/* Upload form or trigger */}
      {canUpload && (
        completionRule !== 'OPTIONAL' ? (
          showForm ? (
            <UploadForm
              requirementId={requirementId}
              defaultTypeKey={formDefaultType}
              typeOptions={typeOptions}
              signers={signers}
              snapshotFrozen={snapshotFrozen}
              effectiveDate={effectiveDate}
              userName={userName}
              userRole={role}
              onDone={() => setShowForm(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => { setFormDefaultType(typeOptions[0]?.key ?? ''); setShowForm(true); }}
              className="w-full py-2 rounded-md border border-dashed border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors flex items-center justify-center gap-2"
            >
              <UploadCloud className="size-3.5" /> Upload document
            </button>
          )
        ) : (
          <p className="text-[11px] text-muted-foreground italic text-center py-2">
            Optional document — upload only if available.
          </p>
        )
      )}

      {!canUpload && (
        <p className="text-[11px] text-muted-foreground italic text-center py-2">
          Document upload is performed by an Ops team member.
        </p>
      )}
    </div>
  );
}
