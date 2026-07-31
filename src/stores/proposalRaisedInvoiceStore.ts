import { create } from 'zustand';

interface ProposalRaisedInvoiceStore {
  /** Cumulative invoice amounts raised per proposal (in-session, not persisted). */
  totals: Record<string, number>;
  /** Add a raised invoice amount for a proposal. */
  add: (proposalId: string, amount: number) => void;
  /** Get total raised invoice amount for a proposal (0 if none). */
  getTotal: (proposalId: string) => number;
}

export const useProposalRaisedInvoiceStore = create<ProposalRaisedInvoiceStore>(
  (set, get) => ({
    totals: {},

    add: (proposalId, amount) =>
      set((s) => ({
        totals: {
          ...s.totals,
          [proposalId]: (s.totals[proposalId] ?? 0) + amount,
        },
      })),

    getTotal: (proposalId) => get().totals[proposalId] ?? 0,
  }),
);
