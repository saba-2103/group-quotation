import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

export type CessionMode = 'TREATY' | 'FACULTATIVE' | 'RETAINED';

export interface CessionStoreItem {
  memberRef: string;
  caseRef: string;
  mode: CessionMode;
  // FACULTATIVE
  reinsurerRef?: string;
  reinsurerName?: string;
  termsRate?: string;
  termsCapacity?: string;
  termsSpecialConditions?: string;
  termsEffective?: string;
  // RETAINED
  retentionNote?: string;
  // Failure
  placementFailed: boolean;
  failureReason?: string;
  // Recorder
  recordedAt: string;
  recorderId: string;
  recorderName: string;
  recorderRole: string;
}

// ─── Store ────────────────────────────────────────────────────────────────────

interface CessionStoreState {
  items: Record<string, CessionStoreItem>;
  record: (item: CessionStoreItem) => void;
  getItem: (memberRef: string) => CessionStoreItem | undefined;
}

export const useCessionStore = create<CessionStoreState>((set, get) => ({
  items: {},

  record: (item) =>
    set((s) => ({ items: { ...s.items, [item.memberRef]: item } })),

  getItem: (memberRef) => get().items[memberRef],
}));
