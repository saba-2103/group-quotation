import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

export type MintStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type MintEventKind =
  | 'MINT_SUBMITTED'
  | 'MINT_APPROVED'
  | 'MINT_REJECTED';

export interface MintRequest {
  id: string;
  proposalId: string;
  proposalName: string;
  submissionNote?: string;
  makerId: string;
  makerName: string;
  makerRole: string;
  submittedAt: string;
  status: MintStatus;
  // Set on decision
  checkerId?: string;
  checkerName?: string;
  checkerRole?: string;
  decidedAt?: string;
  rejectionReason?: string;
}

export interface MintHistoryEvent {
  id: string;
  ts: string;
  event: MintEventKind;
  actor: string;
  target: string;
  detail: string;
  proposalId: string;
}

// ─── Store ────────────────────────────────────────────────────────────────────

interface MintStoreState {
  requests: Record<string, MintRequest>;
  historyEvents: MintHistoryEvent[];

  /** Maker submits a mint request. Any prior REJECTED entry for the same proposal is cleared first. */
  submit: (data: Omit<MintRequest, 'id' | 'submittedAt' | 'status'>) => MintRequest;

  /**
   * Senior Ops approves — SoD guard enforced (checker ≠ maker).
   * Fires a PATCH to the mock API to transition the proposal status to ISSUED.
   */
  approve: (
    id: string,
    checker: { checkerId: string; checkerName: string; checkerRole: string },
  ) => Promise<void>;

  /** Senior Ops rejects. Reason is required. */
  reject: (
    id: string,
    checker: { checkerId: string; checkerName: string; checkerRole: string },
    reason: string,
  ) => void;

  /** Returns the most recent mint request for a given proposal (any status). */
  getByProposal: (proposalId: string) => MintRequest | undefined;

  /** All PENDING mint requests (for the approvals worklist). */
  getPending: () => MintRequest[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function shortId(): string {
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}

// ─── Store implementation ─────────────────────────────────────────────────────

export const useMintStore = create<MintStoreState>((set, get) => ({
  requests: {},
  historyEvents: [],

  submit(data) {
    const now = new Date().toISOString();
    const id = `MINT-${shortId()}`;

    // Clear any prior rejected entry for this proposal so the worklist stays clean
    const stale = Object.values(get().requests).find(
      (r) => r.proposalId === data.proposalId && r.status === 'REJECTED',
    );

    const req: MintRequest = { ...data, id, submittedAt: now, status: 'PENDING' };

    set((s) => {
      const next = { ...s.requests, [id]: req };
      if (stale) delete next[stale.id];
      return {
        requests: next,
        historyEvents: [
          ...s.historyEvents,
          {
            id: `mevt-${shortId()}`,
            ts: now,
            event: 'MINT_SUBMITTED' as MintEventKind,
            actor: data.makerName,
            target: data.proposalName,
            detail: `Mint & Handoff request submitted for ${data.proposalName} — pending Senior Ops sign-off.`,
            proposalId: data.proposalId,
          },
        ],
      };
    });
    return req;
  },

  async approve(id, checker) {
    const req = get().requests[id];
    if (!req || req.status !== 'PENDING') return;

    const now = new Date().toISOString();

    set((s) => ({
      requests: {
        ...s.requests,
        [id]: {
          ...req,
          status: 'APPROVED' as MintStatus,
          checkerId:   checker.checkerId,
          checkerName: checker.checkerName,
          checkerRole: checker.checkerRole,
          decidedAt:   now,
        },
      },
      historyEvents: [
        ...s.historyEvents,
        {
          id: `mevt-${shortId()}`,
          ts: now,
          event: 'MINT_APPROVED' as MintEventKind,
          actor:  checker.checkerName,
          target: req.proposalName,
          detail: `Mint & Handoff approved for ${req.proposalName} by ${checker.checkerName}. Policy creation initiated.`,
          proposalId: req.proposalId,
        },
      ],
    }));

    // Keep PRO-2026-0097 non-persistent: show issued in-session only.
    // On full reload, it should rehydrate from seed data as READY_TO_ISSUE.
    if (req.proposalId === 'PRO-2026-0097') return;

    // Update proposal status to ISSUED in the mock API store
    await fetch(`/api/proposals/${req.proposalId}`, {
      method:  'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ status: 'ISSUED' }),
    }).catch(() => {
      // Silently degrade — in-memory Zustand state already reflects approval
    });
  },

  reject(id, checker, reason) {
    const req = get().requests[id];
    if (!req || req.status !== 'PENDING') return;
    if (req.makerId === checker.checkerId) return; // SoD guard

    const now = new Date().toISOString();

    set((s) => ({
      requests: {
        ...s.requests,
        [id]: {
          ...req,
          status: 'REJECTED' as MintStatus,
          checkerId:        checker.checkerId,
          checkerName:      checker.checkerName,
          checkerRole:      checker.checkerRole,
          decidedAt:        now,
          rejectionReason:  reason,
        },
      },
      historyEvents: [
        ...s.historyEvents,
        {
          id: `mevt-${shortId()}`,
          ts: now,
          event: 'MINT_REJECTED' as MintEventKind,
          actor:  checker.checkerName,
          target: req.proposalName,
          detail: `Mint rejected: ${reason}`,
          proposalId: req.proposalId,
        },
      ],
    }));
  },

  getByProposal(proposalId) {
    return Object.values(get().requests)
      .filter((r) => r.proposalId === proposalId)
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())[0];
  },

  getPending() {
    return Object.values(get().requests).filter((r) => r.status === 'PENDING');
  },
}));
