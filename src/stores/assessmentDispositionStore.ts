import { create } from 'zustand';
import type { AssessmentDisposition } from '@/app/(shell)/policy/proposals/[proposalId]/members/[memberId]/assessment-tab';

// ─── Store ────────────────────────────────────────────────────────────────────
// Holds dispositions recorded in the Assessment tab so that the Deviation tab
// can react to APPROVED_WITH_EXCLUSION outcomes without a full page reload.

interface AssessmentDispositionStoreState {
  /** memberRef → recorded disposition */
  dispositions: Record<string, AssessmentDisposition>;
  record: (memberRef: string, disposition: AssessmentDisposition) => void;
  get: (memberRef: string) => AssessmentDisposition | undefined;
}

export const useAssessmentDispositionStore = create<AssessmentDispositionStoreState>(
  (set, get) => ({
    dispositions: {},
    record: (memberRef, disposition) =>
      set((s) => ({ dispositions: { ...s.dispositions, [memberRef]: disposition } })),
    get: (memberRef) => get().dispositions[memberRef],
  }),
);
