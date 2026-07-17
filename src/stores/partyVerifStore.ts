import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

export type KycStatus      = 'VERIFIED' | 'PENDING' | 'LAPSED';
export type SanctionStatus = 'CLEAN' | 'POTENTIAL' | 'CONFIRMED';

export interface PartyStatus {
  kycStatus: KycStatus;
  sanctionStatus: SanctionStatus;
  active: boolean;
  lastCheckedAt?: string;
}

interface PartyVerifStoreState {
  /** requirementId → effective status (replaces API data after a re-check) */
  overrides: Record<string, PartyStatus>;
  /**
   * Simulate a "Check Party Status" re-fetch in mock mode.
   * Advances KYC PENDING → VERIFIED.
   * Sanction POTENTIAL is NOT cleared here — that's a Party module decision.
   */
  recheck: (requirementId: string, current: PartyStatus) => PartyStatus;
  getEffective: (requirementId: string, fallback: PartyStatus) => PartyStatus;
  /** Directly set the effective status for a requirement (demo toggle). */
  setOverride: (requirementId: string, status: PartyStatus) => void;
}

export const usePartyVerifStore = create<PartyVerifStoreState>((set, get) => ({
  overrides: {},

  recheck: (requirementId, current) => {
    const advanced: PartyStatus = {
      ...current,
      // PENDING → VERIFIED, LAPSED → VERIFIED (re-checked)
      kycStatus:     current.kycStatus !== 'VERIFIED' ? 'VERIFIED' : current.kycStatus,
      // POTENTIAL stays POTENTIAL — Party module decision only
      sanctionStatus: current.sanctionStatus,
      lastCheckedAt: new Date().toISOString(),
    };
    set((s) => ({ overrides: { ...s.overrides, [requirementId]: advanced } }));
    return advanced;
  },

  getEffective: (requirementId, fallback) => {
    const override = get().overrides[requirementId];
    return override ?? fallback;
  },

  setOverride: (requirementId, status) => {
    set((s) => ({ overrides: { ...s.overrides, [requirementId]: status } }));
  },
}));
