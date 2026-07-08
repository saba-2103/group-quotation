'use client';

import { useState } from 'react';
import {
  ShieldCheck, AlertTriangle, Clock, CheckCircle2, XCircle, User, X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useWaiverStore } from '@/stores/waiverStore';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface WaiverSectionProps {
  requirementId: string;
  requirementLabel: string;
  requirementType: string;
  requirementStatus: string;   // live status (used to check if waiveable)
  isMintGating?: boolean;
  scopeType: 'PROPOSAL' | 'MEMBER';
  proposalId: string;
  memberRef?: string;
  memberName?: string;
  role: string;
  userId: string;
  userName: string;
}

export interface WaiverDrawerProps extends WaiverSectionProps {
  onClose: () => void;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const WAIVEABLE  = new Set(['OPEN', 'IN_PROGRESS', 'EVIDENCE_SUBMITTED']);
const OPS_ROLES  = new Set(['OPS', 'SENIOR_OPS', 'OPS_MEMBER', 'MEDICAL_OPS']);

// BR-PRP-43: waiving MEDICAL_EVIDENCE requires UW Manager authority
function getApproverLabel(requirementType: string): string {
  return requirementType === 'MEDICAL_EVIDENCE' ? 'UW Manager' : 'Senior Ops / Manager';
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDT(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// ─── Waiver submission form ───────────────────────────────────────────────────

function WaiverForm({
  requirementLabel, approverLabel, isMintGating, onSubmit, onCancel,
}: {
  requirementLabel: string;
  approverLabel: string;
  isMintGating?: boolean;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (reason.trim()) onSubmit(reason.trim()); }}
      className="space-y-3"
    >
      <div>
        <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium mb-0.5">
          Requirement
        </p>
        <p className="text-sm font-medium text-foreground">{requirementLabel}</p>
      </div>

      {isMintGating && (
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-amber-200 bg-amber-50">
          <AlertTriangle className="size-3.5 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[11px] text-amber-800">
            <span className="font-semibold">Mint-gating requirement.</span>{' '}
            Waiving it lets the proposal proceed without this being satisfied.
            This needs <span className="font-semibold">{approverLabel}</span> sign-off before it takes effect.
          </p>
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-foreground">
          Justification <span className="text-red-500">*</span>
        </label>
        <p className="text-[10px] text-muted-foreground">
          Audited per BR-PRP-13 — forms part of the permanent record.
        </p>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          rows={4}
          placeholder="State the business reason — e.g. client timing constraints, alternative evidence provided outside the system…"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none outline-none focus:ring-1 focus:ring-ring"
        />
      </div>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!reason.trim()}
          className="flex-1 py-1.5 rounded-md bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Submit Waiver Request
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-md border border-border text-xs text-muted-foreground hover:text-foreground"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

// ─── WaiverSection ────────────────────────────────────────────────────────────
// Inline content — used inside any panel/drawer

export function WaiverSection({
  requirementId, requirementLabel, requirementType,
  requirementStatus, isMintGating,
  scopeType, proposalId, memberRef, memberName,
  role, userId, userName,
}: WaiverSectionProps) {
  const submit  = useWaiverStore((s) => s.submit);
  const approve = useWaiverStore((s) => s.approve);
  const reject  = useWaiverStore((s) => s.reject);
  const waiver  = useWaiverStore((s) => s.getByRequirement(requirementId));

  const [showForm,       setShowForm]       = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason,   setRejectReason]   = useState('');

  const canOpsWaive = OPS_ROLES.has(role) && WAIVEABLE.has(requirementStatus);
  // BR-PRP-43: MEDICAL_EVIDENCE waivers require UW Manager; all others require Senior Ops
  const approver  = getApproverLabel(requirementType);
  const isChecker = requirementType === 'MEDICAL_EVIDENCE'
    ? role === 'UW_MANAGER'
    : role === 'SENIOR_OPS';
  const isMaker   = waiver?.makerId === userId;

  function handleSubmit(reason: string) {
    submit({
      requirementId,
      requirementLabel,
      requirementType,
      scopeType,
      proposalId,
      memberRef,
      memberName,
      isMintGating,
      priorStatus: requirementStatus as 'OPEN' | 'IN_PROGRESS' | 'EVIDENCE_SUBMITTED',
      reason,
      makerId:   userId,
      makerName: userName,
      makerRole: role,
    });
    setShowForm(false);
  }

  // ── APPROVED ─────────────────────────────────────────────────────────────

  if (waiver?.status === 'APPROVED') {
    return (
      <div className="rounded-lg border border-violet-200 bg-violet-50/50 overflow-hidden">
        <div className="px-3 py-2 border-b border-violet-200 bg-violet-50 flex items-center gap-2">
          <ShieldCheck className="size-3.5 text-violet-600 shrink-0" />
          <p className="text-[10px] font-semibold text-violet-800 uppercase tracking-wider flex-1">
            Waiver — Approved
          </p>
          <span className="text-[10px] text-violet-600">{fmtDT(waiver.decidedAt!)}</span>
        </div>
        <div className="px-3 py-3 space-y-1.5 text-xs">
          <div>
            <p className="text-[10px] text-violet-600 font-medium uppercase tracking-wide mb-0.5">Justification</p>
            <p className="text-violet-900">{waiver.reason}</p>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-violet-700">
            <User className="size-3 shrink-0" />
            <span>Approved by {waiver.checkerName} · {waiver.checkerRole}</span>
          </div>
          <p className="text-[10px] text-violet-600 italic">
            Requirement auto-waived and closed by system following approval.
          </p>
        </div>
      </div>
    );
  }

  // ── PENDING ───────────────────────────────────────────────────────────────

  if (waiver?.status === 'PENDING') {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50/30 overflow-hidden">
        <div className="px-3 py-2 border-b border-amber-200 bg-amber-50 flex items-center gap-2">
          <Clock className="size-3.5 text-amber-700 shrink-0" />
          <p className="text-[10px] font-semibold text-amber-800 uppercase tracking-wider flex-1">
            Waiver Requested — Awaiting Sign-off
          </p>
          <span className="text-[10px] text-amber-600">{fmtDT(waiver.requestedAt)}</span>
        </div>
        <div className="px-3 py-3 space-y-3">
          <div className="text-xs space-y-1.5">
            <div>
              <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide mb-0.5">
                Justification
              </p>
              <p className="text-foreground">{waiver.reason}</p>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <User className="size-3 shrink-0" />
              <span>Requested by {waiver.makerName} · {waiver.makerRole}</span>
            </div>
          </div>

          {/* Checker controls — SoD gated */}
          {isChecker && !isMaker && (
            <div className="pt-2 border-t border-amber-200 space-y-2">
              {!showRejectForm ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      approve(waiver.id, { checkerId: userId, checkerName: userName, checkerRole: role })
                    }
                    className="flex-1 py-1.5 rounded-md bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="size-3" />
                    Approve — Waive Requirement
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRejectForm(true)}
                    className="flex-1 py-1.5 rounded-md border border-red-300 text-red-800 bg-red-50 text-xs font-semibold hover:bg-red-100 flex items-center justify-center gap-1.5"
                  >
                    <XCircle className="size-3" />
                    Reject
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Rejection reason (required)…"
                    rows={2}
                    className="w-full rounded-md border border-red-200 bg-background px-2.5 py-1.5 text-xs resize-none outline-none focus:ring-1 focus:ring-red-300"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!rejectReason.trim()}
                      onClick={() => {
                        reject(
                          waiver.id,
                          { checkerId: userId, checkerName: userName, checkerRole: role },
                          rejectReason.trim(),
                        );
                        setShowRejectForm(false);
                        setRejectReason('');
                      }}
                      className="flex-1 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-red-700"
                    >
                      Confirm Rejection
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowRejectForm(false); setRejectReason(''); }}
                      className="px-3 py-1.5 text-xs text-muted-foreground border border-border rounded-md hover:text-foreground"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Non-checker / maker message */}
          {(!isChecker || isMaker) && (
            <p className="text-[11px] text-amber-700 italic">
              {isMaker
                ? `You submitted this \u2014 a different ${approver} must decide.`
                : `Awaiting ${approver} sign-off.`}
            </p>
          )}
        </div>
      </div>
    );
  }

  // ── REJECTED ──────────────────────────────────────────────────────────────

  if (waiver?.status === 'REJECTED') {
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-red-200 bg-red-50/40 overflow-hidden">
          <div className="px-3 py-2 border-b border-red-200 bg-red-50 flex items-center gap-2">
            <XCircle className="size-3.5 text-red-600 shrink-0" />
            <p className="text-[10px] font-semibold text-red-800 uppercase tracking-wider flex-1">
              Waiver Rejected
            </p>
            <span className="text-[10px] text-red-600">{fmtDT(waiver.decidedAt!)}</span>
          </div>
          <div className="px-3 py-3 space-y-1.5 text-xs">
            <div>
              <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide mb-0.5">
                Original justification
              </p>
              <p className="text-foreground">{waiver.reason}</p>
            </div>
            <div className="flex items-start gap-2 text-[11px] text-red-700">
              <User className="size-3 shrink-0 mt-0.5" />
              <span>
                Rejected by {waiver.checkerName} — &quot;{waiver.rejectionReason}&quot;
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground italic">
              Requirement returns to its working status. Please resolve through normal channels.
            </p>
          </div>
        </div>
        {canOpsWaive && !showForm && (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="text-xs text-violet-700 underline underline-offset-2 hover:text-violet-900"
          >
            Re-submit waiver request
          </button>
        )}
        {showForm && (
          <WaiverForm
            requirementLabel={requirementLabel}
            isMintGating={isMintGating}
            onSubmit={handleSubmit}
            onCancel={() => setShowForm(false)}
          />
        )}
      </div>
    );
  }

  // ── NO WAIVER — OPS can initiate ──────────────────────────────────────────

  if (!waiver && canOpsWaive) {
    if (!showForm) {
      return (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 hover:text-violet-900 underline underline-offset-2 py-1"
        >
          <ShieldCheck className="size-3.5" />
          Request an authority waiver for this requirement →
        </button>
      );
    }
    return (
      <WaiverForm
        requirementLabel={requirementLabel}
        isMintGating={isMintGating}
        onSubmit={handleSubmit}
        onCancel={() => setShowForm(false)}
      />
    );
  }

  return null;
}

// ─── WaiverDrawer ─────────────────────────────────────────────────────────────
// Full slide-in panel — reused by both requirements tabs

export function WaiverDrawer({
  requirementId, requirementLabel, requirementType,
  requirementStatus, isMintGating,
  scopeType, proposalId, memberRef, memberName,
  role, userId, userName,
  onClose,
}: WaiverDrawerProps) {
  const waiver = useWaiverStore((s) => s.getByRequirement(requirementId));

  const pendingBadge = waiver?.status === 'PENDING';
  const approvedBadge = waiver?.status === 'APPROVED';

  return (
    <>
      <div className="fixed inset-0 bg-black/20 z-40" aria-hidden onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-[420px] max-w-[90vw] bg-background border-l border-border shadow-xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-border">
          <div>
            <span className="text-sm font-semibold text-foreground">Authority Waiver</span>
            <p className="text-xs text-muted-foreground mt-0.5">{requirementLabel}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 hover:bg-muted transition-colors mt-0.5"
            aria-label="Close"
          >
            <X className="size-4 text-muted-foreground" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Requirement context */}
          <div className="space-y-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                Requirement
              </p>
              <p className="text-base font-semibold text-foreground">{requirementLabel}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className={cn(
                'inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium',
                requirementStatus === 'OPEN'               && 'bg-amber-50 text-amber-700 border-amber-200',
                requirementStatus === 'IN_PROGRESS'        && 'bg-blue-50 text-blue-700 border-blue-200',
                requirementStatus === 'EVIDENCE_SUBMITTED' && 'bg-blue-50/70 text-blue-700 border-blue-200',
              )}>
                {requirementStatus.replace(/_/g, ' ')}
              </span>
              {isMintGating && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 border border-amber-300">
                  Mint-gating
                </span>
              )}
              {pendingBadge && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide bg-amber-100 text-amber-800 border border-amber-300">
                  <Clock className="size-2.5" /> Waiver Pending
                </span>
              )}
              {approvedBadge && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide bg-violet-100 text-violet-700 border border-violet-200">
                  <ShieldCheck className="size-2.5" /> Waived
                </span>
              )}
            </div>
          </div>

          {/* Waiver section */}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-3">
              Waiver
            </p>
            <WaiverSection
              requirementId={requirementId}
              requirementLabel={requirementLabel}
              requirementType={requirementType}
              requirementStatus={requirementStatus}
              isMintGating={isMintGating}
              scopeType={scopeType}
              proposalId={proposalId}
              memberRef={memberRef}
              memberName={memberName}
              role={role}
              userId={userId}
              userName={userName}
            />
          </div>
        </div>
      </div>
    </>
  );
}
