import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ShortfallRequest {
  id: string;
  proposalId: string;
  shortfallAmount: number;
  receivedAmount: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  makerId: string;
  makerName: string;
  makerRole: string;
  requestedAt: string;
  checkerId?: string;
  checkerName?: string;
  checkerRole?: string;
  decidedAt?: string;
  rejectionReason?: string;
  proceedAuthority?: { name: string; role: string; at: string };
}

export interface ShortfallHistoryEvent {
  id: string;
  ts: string;
  event:
    | 'PROCEED_ON_SHORTFALL_REQUESTED'
    | 'PROCEED_ON_SHORTFALL_APPROVED'
    | 'PROCEED_ON_SHORTFALL_REJECTED';
  actor: string;
  target: string;
  detail: string;
  proposalId: string;
}

// ─── Store state ──────────────────────────────────────────────────────────────

interface ShortfallStoreState {
  requests:      Record<string, ShortfallRequest>;
  historyEvents: ShortfallHistoryEvent[];

  /**
   * Ops user submits a "Proceed on Shortfall" request.
   * Hard gate: if receivedAmount === 0 the component must prevent calling this.
   * Any prior REJECTED request for the same proposal is cleared first.
   */
  submit: (
    data: Omit<ShortfallRequest, 'id' | 'status' | 'requestedAt'>,
  ) => ShortfallRequest;

  /** Senior Ops approves — SoD guard: approver must not be the maker. */
  approve: (
    id: string,
    checker: { checkerId: string; checkerName: string; checkerRole: string },
  ) => void;

  /** Senior Ops rejects. */
  reject: (
    id: string,
    checker: { checkerId: string; checkerName: string; checkerRole: string },
    reason: string,
  ) => void;

  /** Returns the most recent request for a given proposal (any status). */
  getByProposal: (proposalId: string) => ShortfallRequest | undefined;

  /** Returns all PENDING requests (for the Senior Ops worklist). */
  getPending: () => ShortfallRequest[];

  /** True when there is an APPROVED request for the proposal. */
  isApprovedForProposal: (proposalId: string) => boolean;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function shortId(): string {
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(2)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useShortfallStore = create<ShortfallStoreState>(
  (set, get) => ({
    requests:      {},
    historyEvents: [],

    submit: (data) => {
      const id  = `SHF-${shortId()}`;
      const now = new Date().toISOString();
      const req: ShortfallRequest = {
        ...data,
        id,
        status: 'PENDING',
        requestedAt: now,
      };

      const event: ShortfallHistoryEvent = {
        id:         `he-${shortId()}`,
        ts:         now,
        event:      'PROCEED_ON_SHORTFALL_REQUESTED',
        actor:      data.makerName,
        target:     'Funds Realized',
        detail:     `Proceed on shortfall requested — shortfall ${fmtINR(data.shortfallAmount)}, received ${fmtINR(data.receivedAmount)}. Reason: "${data.reason}"`,
        proposalId: data.proposalId,
      };

      // Clear any prior REJECTED request for this proposal
      set((s) => {
        const filtered = Object.fromEntries(
          Object.entries(s.requests).filter(
            ([, r]) => !(r.proposalId === data.proposalId && r.status === 'REJECTED'),
          ),
        );
        return {
          requests:      { ...filtered, [id]: req },
          historyEvents: [...s.historyEvents, event],
        };
      });

      return req;
    },

    approve: (id, { checkerId, checkerName, checkerRole }) => {
      set((s) => {
        const req = s.requests[id];
        if (!req || req.status !== 'PENDING') return s;
        if (req.makerId === checkerId) return s; // SoD guard

        const now              = new Date().toISOString();
        const proceedAuthority = { name: checkerName, role: checkerRole, at: now };
        const updated: ShortfallRequest = {
          ...req,
          status:           'APPROVED',
          checkerId,
          checkerName,
          checkerRole,
          decidedAt:        now,
          proceedAuthority,
        };

        const event: ShortfallHistoryEvent = {
          id:         `he-${shortId()}`,
          ts:         now,
          event:      'PROCEED_ON_SHORTFALL_APPROVED',
          actor:      checkerName,
          target:     'Funds Realized',
          detail:     `Proceed on shortfall approved by ${checkerName} (${checkerRole}). Shortfall of ${fmtINR(req.shortfallAmount)} authorised. Funds check closed via exception (BR-PRP-51).`,
          proposalId: req.proposalId,
        };

        return {
          requests:      { ...s.requests, [id]: updated },
          historyEvents: [...s.historyEvents, event],
        };
      });
    },

    reject: (id, { checkerId, checkerName, checkerRole }, reason) => {
      set((s) => {
        const req = s.requests[id];
        if (!req || req.status !== 'PENDING') return s;
        if (req.makerId === checkerId) return s;

        const now     = new Date().toISOString();
        const updated: ShortfallRequest = {
          ...req,
          status:          'REJECTED',
          checkerId,
          checkerName,
          checkerRole,
          decidedAt:       now,
          rejectionReason: reason,
        };

        const event: ShortfallHistoryEvent = {
          id:         `he-${shortId()}`,
          ts:         now,
          event:      'PROCEED_ON_SHORTFALL_REJECTED',
          actor:      checkerName,
          target:     'Funds Realized',
          detail:     `Proceed on shortfall rejected by ${checkerName} — "${reason}". Shortfall remains open.`,
          proposalId: req.proposalId,
        };

        return {
          requests:      { ...s.requests, [id]: updated },
          historyEvents: [...s.historyEvents, event],
        };
      });
    },

    getByProposal: (proposalId) => {
      const all = Object.values(get().requests).filter(
        (r) => r.proposalId === proposalId,
      );
      return all.sort((a, b) =>
        b.requestedAt.localeCompare(a.requestedAt),
      )[0];
    },

    getPending: () =>
      Object.values(get().requests).filter((r) => r.status === 'PENDING'),

    isApprovedForProposal: (proposalId) =>
      Object.values(get().requests).some(
        (r) => r.proposalId === proposalId && r.status === 'APPROVED',
      ),
  }),
);
