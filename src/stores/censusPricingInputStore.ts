import { create } from 'zustand';

/**
 * Persists the repair / review premium inputs for each proposal across tab
 * navigation. State lives in memory so it clears on a full browser reload —
 * exactly what the user expects.
 */

interface CensusPricingInputState {
  /** proposalId → { repairInput, reviewInput } */
  inputs: Record<string, { repairInput: string; reviewInput: string }>;
  setRepairInput: (proposalId: string, value: string) => void;
  setReviewInput: (proposalId: string, value: string) => void;
  getInputs: (proposalId: string) => { repairInput: string; reviewInput: string };
}

export const useCensusPricingInputStore = create<CensusPricingInputState>((set, get) => ({
  inputs: {},

  setRepairInput: (proposalId, value) =>
    set((s) => ({
      inputs: {
        ...s.inputs,
        [proposalId]: { ...s.inputs[proposalId], repairInput: value, reviewInput: s.inputs[proposalId]?.reviewInput ?? '' },
      },
    })),

  setReviewInput: (proposalId, value) =>
    set((s) => ({
      inputs: {
        ...s.inputs,
        [proposalId]: { ...s.inputs[proposalId], reviewInput: value, repairInput: s.inputs[proposalId]?.repairInput ?? '' },
      },
    })),

  getInputs: (proposalId) =>
    get().inputs[proposalId] ?? { repairInput: '', reviewInput: '' },
}));
