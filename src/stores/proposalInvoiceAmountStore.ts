import { create } from 'zustand';

export interface ProposalInvoiceAmountSnapshot {
  toBeCollected: number;
  basePremium: number;
  totalGwpInclGst: number;
  realizedAmount: number;
  floatAvailable: number;
  updatedAt: string;
}

interface ProposalInvoiceAmountStore {
  byProposalId: Record<string, ProposalInvoiceAmountSnapshot>;
  setSnapshot: (proposalId: string, snapshot: ProposalInvoiceAmountSnapshot) => void;
}

export const useProposalInvoiceAmountStore = create<ProposalInvoiceAmountStore>((set) => ({
  byProposalId: {},
  setSnapshot: (proposalId, snapshot) =>
    set((s) => ({
      byProposalId: {
        ...s.byProposalId,
        [proposalId]: snapshot,
      },
    })),
}));
