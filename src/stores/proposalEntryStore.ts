import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

export type EntryPathHint = 'PAYMENT_FIRST' | 'CENSUS_FIRST' | 'SKIPPED';

export interface ProposalEntryRecord {
  hint: EntryPathHint;
  setAt: string;
  actorName: string;
}

interface ProposalEntryState {
  items: Record<string, ProposalEntryRecord>;
  setHint: (proposalId: string, hint: EntryPathHint, actorName: string) => void;
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useProposalEntryStore = create<ProposalEntryState>((set) => ({
  items: {},
  setHint: (proposalId, hint, actorName) =>
    set((s) => ({
      items: {
        ...s.items,
        [proposalId]: { hint, setAt: new Date().toISOString(), actorName },
      },
    })),
}));
