import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

export type DataFixPhase =
  | 'IDLE'          // no submission yet
  | 'CHECKING'      // async re-evaluation in progress
  | 'FIXED'         // field resolved — requirement auto-closes, member → STP/RESOLVED
  | 'STILL_GAPPED'  // value submitted but re-eval still fails — round incremented
  | 'EXHAUSTED';    // rounds cap hit — member → FAILED (BR-PRP-23)

export interface DataFixOutcome {
  phase: DataFixPhase;
  /** Rounds used AFTER this submission */
  roundsUsed: number;
  roundsCap: number;
  lastSubmittedValue?: string;
  /** Populated only when phase === 'FIXED' */
  resultClassification?: 'STP' | 'NSTP';
  resultPremium?: number;
}

/**
 * Member-level overrides applied to the census roster and cockpit once
 * a DATA_FIX resolves (FIXED) or exhausts (EXHAUSTED).
 */
export interface MemberFixOverride {
  route: 'RESOLVED' | 'RESOLVED_AT_BASE' | 'FAILED';
  classification?: 'STP' | 'NSTP';
  premium?: number;
  openItemsCount: number;
  repairRoundsUsed: number;
}

interface UwApprovalSimulationInput {
  memberRef: string;
  premium?: number;
}

interface RepairSimulationInput {
  memberRef: string;
  premium?: number;
}

interface DataFixStoreState {
  /** requirementId → current outcome (undefined = IDLE) */
  outcomes: Record<string, DataFixOutcome>;
  /** memberRef → member-level override */
  memberOverrides: Record<string, MemberFixOverride>;

  /**
   * Submit a data fix and simulate the RE→PC→RE automated re-evaluation pass.
   * Returns the new DataFixOutcome once the check completes.
   *
   * Simulation rules:
   *  - If this submission hits the rounds cap → EXHAUSTED (member FAILS, BR-PRP-23)
   *  - If previous outcome for this req was STILL_GAPPED → FIXED (second attempt succeeds)
   *  - Otherwise (first attempt, rounds remain) → STILL_GAPPED
   */
  submitFix: (
    requirementId: string,
    memberRef: string,
    value: string,
    currentRoundsUsed: number,
    cap: number,
    resultPremium?: number,
  ) => Promise<DataFixOutcome>;

  /**
   * Immediately resolve a DATA_FIX row when client-side format checks pass.
   * This bypasses simulated re-check rounds and moves member to STP/RESOLVED.
   */
  resolveFixByFormat: (
    requirementId: string,
    memberRef: string,
    value: string,
    resultPremium?: number,
  ) => DataFixOutcome;

  /**
   * Bulk simulation for UW approval: move review-lane members to
   * RESOLVED_AT_BASE with NSTP classification.
   */
  simulateUwApprovalToNstpResolved: (members: UwApprovalSimulationInput[]) => void;

  /**
   * Bulk simulation for repair completion: move repair-lane members to
   * RESOLVED with STP classification.
   */
  simulateRepairToStpResolved: (members: RepairSimulationInput[]) => void;

  getOutcome: (requirementId: string) => DataFixOutcome | undefined;
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useDataFixStore = create<DataFixStoreState>((set, get) => ({
  outcomes:        {},
  memberOverrides: {},

  submitFix: async (requirementId, memberRef, value, currentRoundsUsed, cap, resultPremium) => {
    // Capture prior outcome BEFORE overwriting with CHECKING — used below to
    // decide whether this submission is the second attempt (STILL_GAPPED → FIXED).
    const priorOutcome = get().outcomes[requirementId];

    // 1. Immediately transition to CHECKING
    const checkingOutcome: DataFixOutcome = {
      phase:              'CHECKING',
      roundsUsed:         currentRoundsUsed,
      roundsCap:          cap,
      lastSubmittedValue: value,
    };
    set((s) => ({ outcomes: { ...s.outcomes, [requirementId]: checkingOutcome } }));

    // 2. Simulate async re-evaluation delay
    await new Promise<void>((resolve) => setTimeout(resolve, 900));

    const newRoundsUsed = currentRoundsUsed + 1;
    const prevOutcome   = priorOutcome;
    const isLastRound   = newRoundsUsed >= cap;

    let outcome: DataFixOutcome;

    if (isLastRound) {
      // EXHAUSTED — all rounds consumed, member fails terminally (BR-PRP-23)
      outcome = {
        phase:              'EXHAUSTED',
        roundsUsed:         newRoundsUsed,
        roundsCap:          cap,
        lastSubmittedValue: value,
      };
      set((s) => ({
        outcomes: { ...s.outcomes, [requirementId]: outcome },
        memberOverrides: {
          ...s.memberOverrides,
          [memberRef]: {
            route:            'FAILED',
            openItemsCount:   0,
            repairRoundsUsed: cap,
          },
        },
      }));
    } else if (prevOutcome?.phase === 'STILL_GAPPED') {
      // Second attempt with rounds remaining → FIXED (happy path)
      const premium = resultPremium ?? 1_800;
      outcome = {
        phase:                'FIXED',
        roundsUsed:           newRoundsUsed,
        roundsCap:            cap,
        lastSubmittedValue:   value,
        resultClassification: 'STP',
        resultPremium:        premium,
      };
      set((s) => ({
        outcomes: { ...s.outcomes, [requirementId]: outcome },
        memberOverrides: {
          ...s.memberOverrides,
          [memberRef]: {
            route:            'RESOLVED',
            classification:   'STP',
            premium,
            openItemsCount:   0,
            repairRoundsUsed: newRoundsUsed,
          },
        },
      }));
    } else {
      // First attempt, rounds remain → STILL_GAPPED
      outcome = {
        phase:              'STILL_GAPPED',
        roundsUsed:         newRoundsUsed,
        roundsCap:          cap,
        lastSubmittedValue: value,
      };
      set((s) => ({ outcomes: { ...s.outcomes, [requirementId]: outcome } }));
    }

    return outcome;
  },

  resolveFixByFormat: (requirementId, memberRef, value, resultPremium) => {
    const prev = get().outcomes[requirementId];
    const roundsUsed = Math.max(1, prev?.roundsUsed ?? 0);
    const roundsCap = prev?.roundsCap ?? 3;
    const premium = resultPremium ?? 1_800;
    const outcome: DataFixOutcome = {
      phase: 'FIXED',
      roundsUsed,
      roundsCap,
      lastSubmittedValue: value,
      resultClassification: 'STP',
      resultPremium: premium,
    };

    set((s) => ({
      outcomes: { ...s.outcomes, [requirementId]: outcome },
      memberOverrides: {
        ...s.memberOverrides,
        [memberRef]: {
          route: 'RESOLVED',
          classification: 'STP',
          premium,
          openItemsCount: 0,
          repairRoundsUsed: roundsUsed,
        },
      },
    }));

    return outcome;
  },

  simulateUwApprovalToNstpResolved: (members) => {
    if (!members.length) return;
    set((s) => {
      const nextOverrides = { ...s.memberOverrides };
      for (const m of members) {
        const prev = s.memberOverrides[m.memberRef];
        nextOverrides[m.memberRef] = {
          route: 'RESOLVED_AT_BASE',
          classification: 'NSTP',
          premium: m.premium ?? prev?.premium,
          openItemsCount: 0,
          repairRoundsUsed: prev?.repairRoundsUsed ?? 0,
        };
      }
      return { memberOverrides: nextOverrides };
    });
  },

  simulateRepairToStpResolved: (members) => {
    if (!members.length) return;
    set((s) => {
      const nextOverrides = { ...s.memberOverrides };
      for (const m of members) {
        const prev = s.memberOverrides[m.memberRef];
        nextOverrides[m.memberRef] = {
          route: 'RESOLVED',
          classification: 'STP',
          premium: m.premium ?? prev?.premium ?? 1_800,
          openItemsCount: 0,
          repairRoundsUsed: prev?.repairRoundsUsed ?? 0,
        };
      }
      return { memberOverrides: nextOverrides };
    });
  },

  getOutcome: (requirementId) => get().outcomes[requirementId],
}));
