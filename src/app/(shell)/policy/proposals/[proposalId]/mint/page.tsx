'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft, Zap, CheckCircle2, AlertTriangle, Clock, Loader2,
  ShieldCheck, User, ChevronRight, XCircle, Info, Send,
  RotateCcw, Lock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { MintGateChecklist, RegressionBanner } from '../overview-tab';
import type { RequirementRow, TabKey } from '../overview-tab';
import { useProposalConfigStore } from '@/stores/proposalConfigStore';
import { useWaiverStore } from '@/stores/waiverStore';
import { useDocCollectionStore } from '@/stores/docCollectionStore';
import { usePartyVerifStore } from '@/stores/partyVerifStore';
import { usePricingBypassStore } from '@/stores/pricingBypassStore';
import { useShortfallStore } from '@/stores/shortfallStore';
import { useMintStore } from '@/stores/mintStore';
import { useRole } from '@/hooks/useRole';

// ─── Types ────────────────────────────────────────────────────────────────────

type ProposalStatus =
  | 'INITIATED' | 'UNDER_PROCESSING' | 'READY_TO_ISSUE' | 'ISSUED'
  | 'COMPLETED' | 'WITHDRAWN' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

interface MintPageProposal {
  proposalId: string;
  status: ProposalStatus;
  employerName: string;
  requirements: RequirementRow[];
  documentsTab?: {
    requiredPack: Array<{ typeKey: string }>;
    documents: Array<{ typeKey: string; status: string }>;
  };
  partiesTab?: {
    mph: { kycStatus: string; sanctionStatus: string; active: boolean };
  };
  finalPremiumInclGst?: number;
  mintReadiness: { closed: number; total: number };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

const STATUS_LABELS: Partial<Record<ProposalStatus, string>> = {
  READY_TO_ISSUE:   'Ready to Issue',
  UNDER_PROCESSING: 'Processing',
  INITIATED:        'Initiated',
  ISSUED:           'Issued',
};

// ─── Subcomponent: What-happens-next explainer ────────────────────────────────

function WhatHappensNext() {
  return (
    <div className="rounded-xl border border-info-border bg-info-subtle/50 p-5 flex gap-3">
      <Info className="size-4 text-blue-600 shrink-0 mt-0.5" />
      <div className="space-y-2 text-body">
        <p className="font-semibold text-blue-900">What happens when you mint</p>
        <p className="text-blue-800 leading-relaxed">
          This creates the policy <span className="font-medium">immediately</span>, even if members are still
          resolving their individual requirements. The policy starts in a <span className="font-medium">pending
          state (RHL Active)</span> and members stream into it as they complete their checks —
          reaching the minimum group size and going fully live is Policy&apos;s job, not this proposal&apos;s.
        </p>
        <ul className="list-disc list-inside space-y-1 text-info-emphasis text-body-sm">
          <li>Proposal transitions to <span className="font-medium">Issued</span> — no further changes can be made to deal configuration</li>
          <li>Member drain tracking unlocks on Overview</li>
          <li>All mint-gate requirements are permanently frozen at their current state</li>
          <li>This action cannot be undone</li>
        </ul>
      </div>
    </div>
  );
}

// ─── Subcomponent: SoD note ───────────────────────────────────────────────────

function SoDNote({ makerName }: { makerName: string }) {
  return (
    <div className="rounded-lg border border-warning-border bg-warning-subtle px-4 py-2.5 flex items-center gap-2 text-body-sm text-amber-800">
      <ShieldCheck className="size-3.5 shrink-0 text-amber-600" />
      <span>
        Submitted by <span className="font-medium">{makerName}</span>.
        A different Senior Ops user must approve — maker and checker must be separate people.
      </span>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function MintPage() {
  const { proposalId } = useParams<{ proposalId: string }>();
  const router = useRouter();
  const { role, userId, userName } = useRole();

  // ── Proposal fetch ──────────────────────────────────────────────────────────
  const [proposal, setProposal] = useState<MintPageProposal | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setFetchError(null);
    fetch(`/api/proposals/${proposalId}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        setProposal(await r.json() as MintPageProposal);
      })
      .catch((e: unknown) => setFetchError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [proposalId]);

  useEffect(() => { load(); }, [load]);

  // ── Store subscriptions ─────────────────────────────────────────────────────
  const configStoreItem = useProposalConfigStore((s) => s.items[proposalId]);
  const waiverItems     = useWaiverStore((s) => s.requests);
  const docUploads      = useDocCollectionStore((s) => s.uploads);
  const partyOverrides  = usePartyVerifStore((s) => s.overrides);

  const bypassRequests   = usePricingBypassStore((s) => s.requests);
  const shortfallRequests = useShortfallStore((s) => s.requests);

  const censusPricingClosed = useMemo(
    () => Object.values(bypassRequests).some(
      (r) => r.proposalId === proposalId && r.status === 'APPROVED',
    ),
    [bypassRequests, proposalId],
  );
  const fundsReceiptWaived = useMemo(
    () => Object.values(shortfallRequests).some(
      (r) => r.proposalId === proposalId && r.status === 'APPROVED',
    ),
    [shortfallRequests, proposalId],
  );

  // ── Computed requirements (exact mirror of proposal page logic) ─────────────
  const requirements = useMemo<RequirementRow[]>(() => {
    if (!proposal) return [];
    return (proposal.requirements ?? []).map((r) => {
      // Config store override
      if (r.typeKey === 'PROPOSAL_CONFIG' && configStoreItem) {
        const overrideStatus =
          configStoreItem.status === 'APPROVED'       ? 'CLOSED'      :
          configStoreItem.status === 'AWAITING_CHECK' ? 'IN_PROGRESS' :
          'OPEN';
        return { ...r, status: overrideStatus as RequirementRow['status'] };
      }
      // Waiver store override
      const waiver = Object.values(waiverItems).find(
        (w) => w.requirementId === r.id && w.status === 'APPROVED' && w.proposalId === proposal.proposalId,
      );
      if (waiver) return { ...r, status: 'WAIVED' as const };

      // Document collection auto-close
      if (r.typeKey === 'DOCUMENT_COLLECTION' && proposal.documentsTab) {
        const localUploads = docUploads[r.id] ?? [];
        const pack  = proposal.documentsTab.requiredPack;
        const docs  = proposal.documentsTab.documents;
        if (pack.length > 0) {
          const allCovered = pack.every((item) =>
            docs.some((d) => d.typeKey === item.typeKey && (d.status === 'COLLECTED' || d.status === 'APPROVED'))
            || localUploads.some((u) => u.docTypeKey === item.typeKey)
          );
          if (allCovered) return { ...r, status: 'CLOSED' as const };
        } else if (localUploads.length > 0) {
          return { ...r, status: 'CLOSED' as const };
        }
      }

      // KYC / party verification auto-close
      if (r.typeKey === 'KYC_VERIFICATION' && proposal.partiesTab) {
        const override  = partyOverrides[r.id];
        const effective = override ?? {
          kycStatus:      proposal.partiesTab.mph.kycStatus,
          sanctionStatus: proposal.partiesTab.mph.sanctionStatus,
          active:         proposal.partiesTab.mph.active,
        };
        if (effective.kycStatus === 'VERIFIED' && effective.sanctionStatus === 'CLEAN' && effective.active) {
          return { ...r, status: 'CLOSED' as const };
        }
      }

      // Pricing bypass → CENSUS_PRICING closed
      if (r.typeKey === 'CENSUS_PRICING' && censusPricingClosed) {
        return { ...r, status: 'CLOSED' as const };
      }

      // Shortfall override → FUNDS_RECEIPT waived
      if (r.typeKey === 'FUNDS_RECEIPT' && fundsReceiptWaived) {
        return { ...r, status: 'WAIVED' as const };
      }

      return r;
    });
  }, [proposal, configStoreItem, waiverItems, docUploads, partyOverrides, censusPricingClosed, fundsReceiptWaived]);

  // ── Readiness ───────────────────────────────────────────────────────────────
  const regressions = useMemo(
    () => requirements.filter((r) => r.hadRegression && r.status !== 'CLOSED'),
    [requirements],
  );
  const mintReady = useMemo(
    () => requirements.length > 0 && requirements.every(
      (r) => r.status === 'CLOSED' || r.status === 'WAIVED' || r.status === 'CANCELLED',
    ),
    [requirements],
  );
  const closedCount = requirements.filter((r) => r.status === 'CLOSED' || r.status === 'WAIVED').length;

  // ── Mint store ──────────────────────────────────────────────────────────────
  const mintRequest  = useMintStore((s) => s.getByProposal(proposalId));
  const submitMint   = useMintStore((s) => s.submit);
  const approveMint  = useMintStore((s) => s.approve);
  const rejectMint   = useMintStore((s) => s.reject);

  // ── Role checks ─────────────────────────────────────────────────────────────
  const isApprover = role === 'SENIOR_OPS'
    && mintRequest?.status === 'PENDING'
    && mintRequest.makerId !== userId;

  // ── Local UI state ──────────────────────────────────────────────────────────
  const [submissionNote, setSubmissionNote] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectForm, setShowRejectForm]   = useState(false);
  const [actionLoading, setActionLoading]     = useState(false);
  const [actionError,   setActionError]       = useState<string | null>(null);
  const [approved, setApproved] = useState(false); // local "just approved" flag

  // ── Tab navigation from checklist/banner ────────────────────────────────────
  const handleSwitchTab = useCallback((tab: TabKey) => {
    router.push(`/policy/proposals/${proposalId}?tab=${tab}`);
  }, [proposalId, router]);

  // ── Handlers ────────────────────────────────────────────────────────────────
  function handleSubmit() {
    if (!proposal || !mintReady || regressions.length > 0) return;
    submitMint({
      proposalId:    proposal.proposalId,
      proposalName:  proposal.employerName,
      submissionNote: submissionNote.trim() || undefined,
      makerId:   userId,
      makerName: userName,
      makerRole: role,
    });
  }

  async function handleApprove() {
    if (!mintRequest || !mintReady || regressions.length > 0) return;
    setActionLoading(true);
    setActionError(null);
    try {
      await approveMint(mintRequest.id, {
        checkerId:   userId,
        checkerName: userName,
        checkerRole: role,
      });
      setApproved(true);
      // Brief delay so the user sees the success state, then redirect to overview
      setTimeout(() => {
        router.push(`/policy/proposals/${proposalId}?tab=overview`);
      }, 2000);
    } catch {
      setActionError('Something went wrong — please try again.');
    } finally {
      setActionLoading(false);
    }
  }

  function handleReject() {
    if (!mintRequest || !rejectionReason.trim()) return;
    rejectMint(mintRequest.id, {
      checkerId:   userId,
      checkerName: userName,
      checkerRole: role,
    }, rejectionReason.trim());
    router.push(`/policy/proposals/${proposalId}?tab=overview`);
  }

  // ── Loading / error states ──────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
        <span className="text-body-sm">Loading readiness check…</span>
      </div>
    );
  }

  if (fetchError || !proposal) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3">
        <AlertTriangle className="size-6 text-destructive" />
        <p className="text-body text-foreground">{fetchError ?? 'Proposal not found'}</p>
        <Button variant="outline" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="size-3.5 mr-1.5" /> Back
        </Button>
      </div>
    );
  }

  // ── "Just approved" flash state ─────────────────────────────────────────────
  if (approved) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-4 text-center px-6">
        <div className="size-14 rounded-full bg-emerald-100 flex items-center justify-center">
          <CheckCircle2 className="size-7 text-emerald-600" />
        </div>
        <div>
          <p className="text-heading-sm font-semibold text-foreground">Policy minted</p>
          <p className="text-body text-muted-foreground mt-1">
            {proposal.employerName} is now <span className="font-medium text-accent-2-emphasis">Issued</span>.
            Redirecting to overview…
          </p>
        </div>
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // ── Determine current view phase ────────────────────────────────────────────
  const phase: 'submission' | 'pending-maker' | 'pending-approver' | 'already-issued' =
    proposal.status === 'ISSUED' || proposal.status === 'COMPLETED'
      ? 'already-issued'
      : !mintRequest || mintRequest.status === 'REJECTED'
        ? 'submission'
        : isApprover
          ? 'pending-approver'
          : 'pending-maker';

  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="shrink-0 bg-background border-b border-border/40">
        {/* Breadcrumb */}
        <div className="px-6 pt-3 pb-2">
          <button
            onClick={() => router.push(`/policy/proposals/${proposalId}?tab=overview`)}
            className="inline-flex items-center gap-1.5 text-body-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3" />
            {proposal.employerName}
          </button>
        </div>
        {/* Title row */}
        <div className="flex items-center gap-3 px-6 pb-4">
          <div className="size-9 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
            <Zap className="size-4.5 text-success-alt-emphasis" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-heading font-semibold text-foreground">Mint &amp; Handoff</h1>
            <p className="text-body-sm text-muted-foreground mt-0.5">
              {proposal.proposalId}
              {proposal.finalPremiumInclGst != null && (
                <> · <span className="font-medium text-foreground">{fmtINR(proposal.finalPremiumInclGst)}</span></>
              )}
            </p>
          </div>
          <span className={cn(
            'inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-body-sm font-medium shrink-0',
            proposal.status === 'READY_TO_ISSUE'
              ? 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border'
              : 'bg-muted text-muted-foreground border-border',
          )}>
            {STATUS_LABELS[proposal.status] ?? proposal.status}
          </span>
        </div>
      </div>

      {/* ── Body ─────────────────────────────────────────────────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* ── Left: main content ──────────────────────────────────────────── */}
        <div className="flex-1 min-w-0 overflow-y-auto px-6 py-6 space-y-5">

          {/* ── PHASE: already issued ──────────────────────────────────────── */}
          {phase === 'already-issued' && (
            <div className="flex flex-col items-center gap-4 py-16 text-center">
              <div className="size-14 rounded-full bg-teal-100 flex items-center justify-center">
                <CheckCircle2 className="size-7 text-teal-600" />
              </div>
              <div>
                <p className="text-body-lg font-semibold text-foreground">Policy already issued</p>
                <p className="text-body text-muted-foreground mt-1">
                  {proposal.employerName} has been minted — member drain is now tracking.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push(`/policy/proposals/${proposalId}?tab=overview`)}
              >
                Go to Overview <ChevronRight className="size-3.5 ml-1" />
              </Button>
            </div>
          )}

          {/* ── PHASE: submission form ─────────────────────────────────────── */}
          {phase === 'submission' && (
            <>
              {/* Rejection note (if last request was rejected) */}
              {mintRequest?.status === 'REJECTED' && (
                <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-3 flex items-start gap-3">
                  <XCircle className="size-4 text-red-600 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-body font-semibold text-red-800">Previous mint request was rejected</p>
                    <p className="text-body-sm text-destructive-emphasis mt-0.5">
                      <span className="font-medium">{mintRequest.checkerName}</span>
                      {' · '}{mintRequest.decidedAt ? fmtDate(mintRequest.decidedAt) : ''}
                    </p>
                    {mintRequest.rejectionReason && (
                      <p className="text-body-sm text-destructive-emphasis mt-1 italic">&ldquo;{mintRequest.rejectionReason}&rdquo;</p>
                    )}
                  </div>
                </div>
              )}

              {/* Regression banners — block submission */}
              {regressions.map((r) => (
                <RegressionBanner key={r.id} requirement={r} onSwitchTab={handleSwitchTab} />
              ))}

              {/* Not-ready state */}
              {!mintReady && regressions.length === 0 && (
                <div className="rounded-xl border border-warning-border bg-warning-subtle px-4 py-4 flex items-start gap-3">
                  <Lock className="size-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-body font-semibold text-amber-800">Mint gate is not yet satisfied</p>
                    <p className="text-body-sm text-warning-emphasis mt-1">
                      All {requirements.length} requirements must be Closed or Waived before submission.
                      Currently {closedCount} of {requirements.length} are closed or waived.
                    </p>
                  </div>
                </div>
              )}

              {/* What happens explainer */}
              <WhatHappensNext />

              {/* Submission form — only shown when mint-ready and no regressions */}
              {mintReady && regressions.length === 0 && (
                <div className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="px-5 py-3 border-b border-border/50">
                    <h2 className="text-body font-semibold text-foreground">Submit for approval</h2>
                    <p className="text-body-sm text-muted-foreground mt-0.5">
                      A Senior Ops manager will review and approve before the policy is created.
                    </p>
                  </div>
                  <div className="px-5 py-4 space-y-4">
                    <div>
                      <label className="text-body-sm font-medium text-foreground block mb-1.5">
                        Submission note <span className="text-muted-foreground font-normal">(optional)</span>
                      </label>
                      <Textarea
                        placeholder="Any context for the approver — timing constraints, special instructions, etc."
                        value={submissionNote}
                        onChange={(e) => setSubmissionNote(e.target.value)}
                        rows={3}
                        className="text-body resize-none"
                      />
                    </div>
                    <Button
                      className="bg-emerald-700 hover:bg-emerald-800 text-white gap-2"
                      onClick={handleSubmit}
                    >
                      <Send className="size-3.5" />
                      Submit for Approval
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ── PHASE: pending — maker's view ─────────────────────────────── */}
          {phase === 'pending-maker' && mintRequest && (
            <>
              <div className="rounded-xl border border-warning-border bg-warning-subtle overflow-hidden">
                <div className="px-5 py-4 flex items-start gap-3">
                  <Clock className="size-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-body font-semibold text-amber-900">Awaiting Senior Ops approval</p>
                    <p className="text-body-sm text-warning-emphasis mt-1">
                      Submitted {fmtDate(mintRequest.submittedAt)} by{' '}
                      <span className="font-medium">{mintRequest.makerName}</span>.
                      A different Senior Ops user must approve.
                    </p>
                    {mintRequest.submissionNote && (
                      <p className="text-body-sm text-warning-emphasis mt-2 italic border-t border-warning-border pt-2">
                        &ldquo;{mintRequest.submissionNote}&rdquo;
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <WhatHappensNext />
            </>
          )}

          {/* ── PHASE: pending — approver's view ─────────────────────────── */}
          {phase === 'pending-approver' && mintRequest && (
            <>
              {/* Live re-verification */}
              {regressions.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 px-1">
                    <AlertTriangle className="size-3.5 text-red-600" />
                    <p className="text-body-sm font-semibold text-destructive-emphasis">
                      Live re-verification failed — approval is blocked
                    </p>
                  </div>
                  {regressions.map((r) => (
                    <RegressionBanner key={r.id} requirement={r} onSwitchTab={handleSwitchTab} />
                  ))}
                </div>
              )}

              {!mintReady && regressions.length === 0 && (
                <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-4 flex items-start gap-3">
                  <AlertTriangle className="size-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-body font-semibold text-red-800">
                      Mint gate no longer satisfied — approval blocked
                    </p>
                    <p className="text-body-sm text-destructive-emphasis mt-1">
                      Requirements have changed since this request was submitted.
                      The maker must withdraw and re-submit once requirements are resolved.
                    </p>
                  </div>
                </div>
              )}

              {/* Submission summary */}
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="px-5 py-3 border-b border-border/50 bg-muted/10">
                  <p className="text-body-sm text-muted-foreground">Mint request</p>
                  <p className="text-body font-semibold mt-0.5">
                    {mintRequest.makerName}
                    <span className="font-normal text-muted-foreground"> · {mintRequest.makerRole}</span>
                  </p>
                </div>
                <div className="px-5 py-3 space-y-2 text-body-sm">
                  <div className="flex gap-6">
                    <div>
                      <p className="text-muted-foreground">Submitted</p>
                      <p className="font-medium mt-0.5">{fmtDate(mintRequest.submittedAt)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Gate at submission</p>
                      <p className="font-medium mt-0.5 text-success-alt-emphasis">
                        {requirements.filter(r => r.status === 'CLOSED' || r.status === 'WAIVED').length}/
                        {requirements.length} closed
                      </p>
                    </div>
                  </div>
                  {mintRequest.submissionNote && (
                    <div className="border-t border-border/40 pt-2">
                      <p className="text-muted-foreground mb-0.5">Submission note</p>
                      <p className="italic text-foreground">&ldquo;{mintRequest.submissionNote}&rdquo;</p>
                    </div>
                  )}
                </div>
              </div>

              <SoDNote makerName={mintRequest.makerName} />
              <WhatHappensNext />

              {/* Approve / Reject controls */}
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="px-5 py-3 border-b border-border/50">
                  <h2 className="text-body font-semibold">Your decision</h2>
                  <p className="text-body-sm text-muted-foreground mt-0.5">
                    Live readiness re-verified above.{' '}
                    {regressions.length === 0 && mintReady
                      ? 'All requirements are closed — you may approve.'
                      : 'Approval is blocked until requirements are resolved.'}
                  </p>
                </div>

                {!showRejectForm ? (
                  <div className="px-5 py-4 flex items-center gap-3">
                    <Button
                      className="bg-emerald-700 hover:bg-emerald-800 text-white gap-2"
                      disabled={!mintReady || regressions.length > 0 || actionLoading}
                      onClick={() => { void handleApprove(); }}
                    >
                      {actionLoading
                        ? <><Loader2 className="size-3.5 animate-spin" /> Approving…</>
                        : <><ShieldCheck className="size-3.5" /> Approve &amp; Mint</>
                      }
                    </Button>
                    <Button
                      variant="outline"
                      className="text-destructive-emphasis border-destructive-border hover:bg-destructive-subtle gap-1.5"
                      disabled={actionLoading}
                      onClick={() => setShowRejectForm(true)}
                    >
                      <XCircle className="size-3.5" /> Reject
                    </Button>
                    {actionError && (
                      <p className="text-body-sm text-red-600 ml-2">{actionError}</p>
                    )}
                  </div>
                ) : (
                  <div className="px-5 py-4 space-y-3">
                    <div>
                      <label className="text-body-sm font-medium text-foreground block mb-1.5">
                        Rejection reason <span className="text-red-600">*</span>
                      </label>
                      <Textarea
                        placeholder="Explain why this mint request is being rejected…"
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        rows={3}
                        className="text-body resize-none"
                        autoFocus
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={!rejectionReason.trim()}
                        onClick={handleReject}
                        className="gap-1.5"
                      >
                        <XCircle className="size-3.5" /> Confirm Rejection
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => { setShowRejectForm(false); setRejectionReason(''); }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

        </div>{/* end left */}

        {/* ── Right: live readiness sidebar ───────────────────────────────── */}
        <div className="w-72 shrink-0 border-l border-border/40 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 h-[46px] shrink-0 border-b border-border/40">
            <span className="text-body font-semibold text-foreground">
              {phase === 'pending-approver' ? 'Live Re-verification' : 'Readiness Check'}
            </span>
            <span className={cn(
              'text-body-sm px-2 py-0.5 rounded-full font-medium',
              mintReady
                ? 'bg-green-100 text-success-emphasis'
                : 'bg-muted text-muted-foreground',
            )}>
              {closedCount}/{requirements.length}
            </span>
          </div>
          {phase === 'pending-approver' && (
            <div className={cn(
              'flex items-center gap-2 px-4 py-2 text-body-sm border-b border-border/20',
              regressions.length > 0
                ? 'bg-destructive-subtle text-destructive-emphasis'
                : mintReady
                  ? 'bg-success-subtle text-success-emphasis'
                  : 'bg-warning-subtle text-warning-emphasis',
            )}>
              {regressions.length > 0
                ? <><AlertTriangle className="size-3 shrink-0" /> Regression detected</>
                : mintReady
                  ? <><CheckCircle2 className="size-3 shrink-0" /> All requirements met</>
                  : <><Clock className="size-3 shrink-0" /> Requirements pending</>
              }
            </div>
          )}
          <div className="flex-1 overflow-y-auto">
            <MintGateChecklist
              requirements={requirements}
              onSwitchTab={handleSwitchTab}
              compact
            />
          </div>
        </div>

      </div>
    </div>
  );
}
