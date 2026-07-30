import { create } from 'zustand';

export type ProposalGwpKind = 'provisional' | 'final' | 'gwp';

export interface ProposalGwpSnapshot {
  kind: ProposalGwpKind;
  /** GWP amount including GST. Null means unavailable. */
  amountInclGst: number | null;
  updatedAt: string;
}

interface ProposalGwpStore {
  byProposalId: Record<string, ProposalGwpSnapshot>;
  setSnapshot: (proposalId: string, snapshot: ProposalGwpSnapshot) => void;
  getSnapshot: (proposalId: string) => ProposalGwpSnapshot;
}

const DEFAULT_SNAPSHOT: ProposalGwpSnapshot = {
  kind: 'gwp',
  amountInclGst: null,
  updatedAt: new Date(0).toISOString(),
};

export const useProposalGwpStore = create<ProposalGwpStore>((set, get) => ({
  byProposalId: {},

  setSnapshot: (proposalId, snapshot) =>
    set((s) => ({
      byProposalId: {
        ...s.byProposalId,
        [proposalId]: snapshot,
      },
    })),

  getSnapshot: (proposalId) => get().byProposalId[proposalId] ?? DEFAULT_SNAPSHOT,
}));
