import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

export type BypassMode = 'PER_MEMBER' | 'LUMP_SUM';

export interface MemberBypassEntry {
  memberRef: string;
  memberName: string;
  estimatedPremium: number;
}

export interface PricingBypassRequest {
  id: string;
  proposalId: string;
  mode: BypassMode;
  perMemberEntries: MemberBypassEntry[];  // non-empty only for PER_MEMBER
  lumpSumAmount: number;                   // non-zero only for LUMP_SUM
  lumpSumLabel: string;
  totalBypassAmount: number;              // sum of per-member OR lump sum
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
}

export interface PricingBypassHistoryEvent {
  id: string;
  ts: string;
  event:
    | 'PRICING_BYPASS_REQUESTED'
    | 'PRICING_BYPASS_APPROVED'
    | 'PRICING_BYPASS_REJECTED';
  actor: string;
  target: string;
  detail: string;
  proposalId: string;
}

// ─── Store state ──────────────────────────────────────────────────────────────

interface PricingBypassStoreState {
  requests:      Record<string, PricingBypassRequest>;
  historyEvents: PricingBypassHistoryEvent[];

  /**
   * Ops user submits a pricing bypass request.
   * Any prior REJECTED request for the same proposal is cleared first so the
   * worklist stays clean.
   */
  submit: (
    data: Omit<PricingBypassRequest, 'id' | 'status' | 'requestedAt'>,
  ) => PricingBypassRequest;

  /** Senior Ops approves — SoD guard: approver must not be the maker. */
  approve: (
    id: string,
    checker: { checkerId: string; checkerName: string; checkerRole: string },
  ) => void;

  /** Senior Ops rejects — sends back to Ops for re-submission. */
  reject: (
    id: string,
    checker: { checkerId: string; checkerName: string; checkerRole: string },
    reason: string,
  ) => void;

  /** Returns the most recent bypass request for a given proposal (any status). */
  getByProposal: (proposalId: string) => PricingBypassRequest | undefined;

  /** Returns all PENDING requests (for Senior Ops worklist). */
  getPending: () => PricingBypassRequest[];

  /** Sum of all APPROVED bypass amounts for a proposal. */
  getApprovedTotal: (proposalId: string) => number;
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

export const usePricingBypassStore = create<PricingBypassStoreState>(
  (set, get) => ({
    requests:      {},
    historyEvents: [],

    submit: (data) => {
      const id  = `PBY-${shortId()}`;
      const now = new Date().toISOString();
      const req: PricingBypassRequest = {
        ...data,
        id,
        status: 'PENDING',
        requestedAt: now,
      };

      const modeLabel =
        data.mode === 'PER_MEMBER'
          ? `Per-member bypass for ${data.perMemberEntries.length} member(s)`
          : `Lump-sum bypass — "${data.lumpSumLabel}"`;

      const event: PricingBypassHistoryEvent = {
        id:         `he-${shortId()}`,
        ts:         now,
        event:      'PRICING_BYPASS_REQUESTED',
        actor:      data.makerName,
        target:     'Census & Pricing',
        detail:     `Pricing bypass requested — ${modeLabel}. Amount: ${fmtINR(data.totalBypassAmount)}.`,
        proposalId: data.proposalId,
      };

      // Clear any prior REJECTED entry for this proposal before adding new one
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

        const now     = new Date().toISOString();
        const updated: PricingBypassRequest = {
          ...req,
          status:      'APPROVED',
          checkerId,
          checkerName,
          checkerRole,
          decidedAt:   now,
        };

        const event: PricingBypassHistoryEvent = {
          id:         `he-${shortId()}`,
          ts:         now,
          event:      'PRICING_BYPASS_APPROVED',
          actor:      checkerName,
          target:     'Census & Pricing',
          detail:     `Pricing bypass approved by ${checkerName} (${checkerRole}). ${fmtINR(req.totalBypassAmount)} applied to aggregate. Census & Pricing closed (BR-PRP-57).`,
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
        const updated: PricingBypassRequest = {
          ...req,
          status:          'REJECTED',
          checkerId,
          checkerName,
          checkerRole,
          decidedAt:       now,
          rejectionReason: reason,
        };

        const event: PricingBypassHistoryEvent = {
          id:         `he-${shortId()}`,
          ts:         now,
          event:      'PRICING_BYPASS_REJECTED',
          actor:      checkerName,
          target:     'Census & Pricing',
          detail:     `Pricing bypass rejected by ${checkerName} — "${reason}".`,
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

    getApprovedTotal: (proposalId) =>
      Object.values(get().requests)
        .filter((r) => r.proposalId === proposalId && r.status === 'APPROVED')
        .reduce((sum, r) => sum + r.totalBypassAmount, 0),
  }),
);
