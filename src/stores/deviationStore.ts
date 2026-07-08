import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

export type DeviationKind =
  | 'BENEFIT_EXCLUSION'
  | 'RIDER_REMOVED'
  | 'SUM_CAPPED'
  | 'CLAIM_CAUSE_SUPPRESSION'
  | 'WAITING_PERIOD'
  | 'DEDUCTIBLE'
  | 'COPAY';

export type DeviationStatus = 'AWAITING_APPROVAL' | 'APPROVED' | 'REJECTED';

export interface DeviationStoreItem {
  id: string;
  memberRef: string;
  memberName: string;
  proposalId: string;
  // Registration data
  kind: DeviationKind;
  originalValue: string;
  newValue: string;
  premiumDelta?: number;
  premiumDeltaNote?: string;
  // Originator (Ops user who registered)
  originatorId: string;
  originatorName: string;
  originatorRole: string;
  originatorRef: string; // Assessment case ref
  submittedAt: string;
  // Approval
  status: DeviationStatus;
  approverId?: string;
  approverName?: string;
  approverRole?: string;
  approvedAt?: string;
  endorsementRef?: string;
  rejectionReason?: string;
}

interface DeviationStoreState {
  items: Record<string, DeviationStoreItem>;

  /** Ops user registers a new deviation. Overwrites any prior rejected entry. */
  submit: (item: Omit<DeviationStoreItem, 'status'>) => void;

  /** UW Manager approves — SoD guard: approver must not be the originator. */
  approve: (args: {
    memberRef: string;
    approverId: string;
    approverName: string;
    approverRole: string;
  }) => void;

  /** UW Manager rejects — sends back to Ops for re-registration. */
  reject: (args: {
    memberRef: string;
    approverId: string;
    approverName: string;
    approverRole: string;
    reason: string;
  }) => void;

  /** Ops clears a rejected entry so the registration form re-appears. */
  reregister: (memberRef: string) => void;

  getItem: (memberRef: string) => DeviationStoreItem | undefined;
  /** Returns all items with AWAITING_APPROVAL status (for the UW Manager worklist). */
  getPending: () => DeviationStoreItem[];
}

// ─── Demo seed ────────────────────────────────────────────────────────────────
// VTX-M-023 (Kavita Iyer) — registered by Riley Ops, awaiting UW Manager sign-off.
// Vivek Sharma (uw-mgr) can approve/reject this from My Desk or from the Deviation tab.

const DEMO_SEED: Record<string, DeviationStoreItem> = {
  'VTX-M-023': {
    id: 'DEV-VTX-M023-001',
    memberRef: 'VTX-M-023',
    memberName: 'Kavita Iyer',
    proposalId: 'PRO-2026-0118',
    kind: 'BENEFIT_EXCLUSION',
    originalValue: 'Full sum insured applicable — no benefit exclusion applied to this member.',
    newValue: 'Pre-existing respiratory conditions (chronic asthma) excluded from excess cover (₹25,00,000). Base cover (₹25,00,000) remains unrestricted.',
    premiumDelta: 0,
    premiumDeltaNote: 'No premium adjustment — exclusion applied in lieu of loading; member pays standard excess premium.',
    originatorId: 'usr-ops-001',
    originatorName: 'Riley Ops',
    originatorRole: 'Policy Ops',
    originatorRef: 'AC-VTX-M023-001',
    submittedAt: '2026-07-06T14:00:00Z',
    status: 'AWAITING_APPROVAL',
  },
};

// ─── Store ────────────────────────────────────────────────────────────────────

export const useDeviationStore = create<DeviationStoreState>((set, get) => ({
  items: structuredClone(DEMO_SEED),

  submit: (item) => {
    set((s) => ({
      items: { ...s.items, [item.memberRef]: { ...item, status: 'AWAITING_APPROVAL' } },
    }));
  },

  approve: ({ memberRef, approverId, approverName, approverRole }) => {
    set((s) => {
      const existing = s.items[memberRef];
      if (!existing || existing.status !== 'AWAITING_APPROVAL') return s;
      // SoD: approver must differ from originator
      if (existing.originatorId === approverId) return s;
      // Generate a mock endorsement reference
      const shortId = Date.now().toString(36).toUpperCase().slice(-6);
      const endorsementRef = `END-${new Date().getFullYear()}-${memberRef.replace(/[^A-Z0-9]/gi, '').toUpperCase()}-${shortId}`;
      return {
        items: {
          ...s.items,
          [memberRef]: {
            ...existing,
            status: 'APPROVED',
            approverId,
            approverName,
            approverRole,
            approvedAt: new Date().toISOString(),
            endorsementRef,
          },
        },
      };
    });
  },

  reject: ({ memberRef, approverId, approverName, approverRole, reason }) => {
    set((s) => {
      const existing = s.items[memberRef];
      if (!existing || existing.status !== 'AWAITING_APPROVAL') return s;
      if (existing.originatorId === approverId) return s;
      return {
        items: {
          ...s.items,
          [memberRef]: {
            ...existing,
            status: 'REJECTED',
            approverId,
            approverName,
            approverRole,
            approvedAt: new Date().toISOString(),
            rejectionReason: reason,
          },
        },
      };
    });
  },

  reregister: (memberRef) => {
    set((s) => {
      const existing = s.items[memberRef];
      if (!existing || existing.status !== 'REJECTED') return s;
      const { [memberRef]: _removed, ...rest } = s.items;
      return { items: rest };
    });
  },

  getItem: (memberRef) => get().items[memberRef],
  getPending: () => Object.values(get().items).filter((i) => i.status === 'AWAITING_APPROVAL'),
}));
