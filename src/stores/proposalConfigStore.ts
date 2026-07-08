import { create } from 'zustand';

// ─── Types (structurally match config-tab.tsx; defined here to avoid circular imports) ──────

interface ServicingConfig {
  cdFloatDays?: number;
  gracePeriodDays?: number;
  renewal?: 'AUTO' | 'MANUAL';
  coiIssuance?: boolean;
  mpsIssuance?: boolean;
  rhlIssuance?: boolean;
}

export interface DealConfigFieldsSnapshot {
  effectiveDate?: string;
  originalCommencementDate?: string | null;
  premiumPaymentMode?: string;
  billingFrequency?: string;
  collectionFrequency?: string;
  ccmPreferences?: string[];
  deliveryPreferences?: string;
  beneficiaryNominationDefault?: string;
  authorisedWaiverHolders?: string[];
  kycResponsibility?: 'MPH' | 'INSURER';
  servicingConfig?: ServicingConfig;
}

export interface SignerSnapshot {
  id: string;
  name: string;
  role: string;
  scope: string;
  authorityLimit: string;
}

// ─── Store types ────────────────────────────────────────────────────────────────────────────

export type DealSetupCheckStatus = 'AWAITING_CHECK' | 'APPROVED' | 'REJECTED';

export interface DealSetupPendingItem {
  proposalId: string;
  /** Display name for the worklist (employer name) */
  proposalName: string;
  makerId: string;
  makerName: string;
  makerRole: string;
  submittedAt: string;
  status: DealSetupCheckStatus;
  /** Set on approve / reject */
  checkerId?: string;
  checkerName?: string;
  checkerRole?: string;
  checkedAt?: string;
  rejectionReason?: string;
  /** Immutable snapshot of what was submitted — checker reviews these. */
  fields: DealConfigFieldsSnapshot;
  signers: SignerSnapshot[];
}

interface ProposalConfigStoreState {
  items: Record<string, DealSetupPendingItem>;

  /** Called when maker clicks "Submit for Sign-off". Overwrites any prior entry. */
  submit: (item: Omit<DealSetupPendingItem, 'status'>) => void;

  /** Checker approve — SoD guard enforced: noop if checker === maker. */
  approve: (args: {
    proposalId: string;
    checkerId: string;
    checkerName: string;
    checkerRole: string;
  }) => void;

  /** Checker reject — SoD guard enforced; `reason` is required (caller must validate). */
  reject: (args: {
    proposalId: string;
    checkerId: string;
    checkerName: string;
    checkerRole: string;
    reason: string;
  }) => void;

  /** Clear a rejected entry so the maker can re-submit from OPEN. */
  dismiss: (proposalId: string) => void;

  getItem: (proposalId: string) => DealSetupPendingItem | undefined;
  /** Returns all items with status AWAITING_CHECK (for the worklist). */
  getPending: () => DealSetupPendingItem[];
}

// ─── Demo seed ───────────────────────────────────────────────────────────────────────────────
// PRO-2026-0118 (Vertex Steelworks) pre-loaded as awaiting sign-off from SENIOR_OPS.
// Maker is Riley Ops (usr-ops-001); SENIOR_OPS (Priya Mehta, senior-ops) can act on it.

const DEMO_SEED: Record<string, DealSetupPendingItem> = {
  'PRO-2026-0118': {
    proposalId:   'PRO-2026-0118',
    proposalName: 'Vertex Steelworks Pvt Ltd',
    makerId:      'usr-ops-001',
    makerName:    'Riley Ops',
    makerRole:    'Policy Ops',
    submittedAt:  '2026-07-05T14:30:00Z',
    status:       'AWAITING_CHECK',
    fields: {
      effectiveDate:                '2026-08-01',
      originalCommencementDate:     null,
      premiumPaymentMode:           'Annual',
      billingFrequency:             'Annually',
      collectionFrequency:          'Annually',
      ccmPreferences:               ['CCM Email'],
      deliveryPreferences:          'Digital — Email',
      beneficiaryNominationDefault: 'Legal Heir',
      authorisedWaiverHolders:      ['Priya Mehta'],
      kycResponsibility:            'MPH',
      servicingConfig: {
        cdFloatDays:     30,
        gracePeriodDays: 30,
        renewal:         'MANUAL',
        coiIssuance:     true,
        mpsIssuance:     false,
        rhlIssuance:     false,
      },
    },
    signers: [
      { id: 'sg0118-1', name: 'Rajiv Kumar', role: 'Managing Director', scope: 'Full Authority', authorityLimit: 'Unlimited' },
      { id: 'sg0118-2', name: 'Anita Singh', role: 'CFO',               scope: 'Financial',      authorityLimit: '₹75L'     },
    ],
  },
};

// ─── Store ────────────────────────────────────────────────────────────────────────────────────

export const useProposalConfigStore = create<ProposalConfigStoreState>((set, get) => ({
  items: structuredClone(DEMO_SEED),

  submit: (item) => {
    set((s) => ({
      items: { ...s.items, [item.proposalId]: { ...item, status: 'AWAITING_CHECK' } },
    }));
  },

  approve: ({ proposalId, checkerId, checkerName, checkerRole }) => {
    set((s) => {
      const existing = s.items[proposalId];
      // SoD: no-op if checker is the same person as maker
      if (!existing || existing.makerId === checkerId) return s;
      return {
        items: {
          ...s.items,
          [proposalId]: {
            ...existing,
            status:      'APPROVED',
            checkerId,
            checkerName,
            checkerRole,
            checkedAt:   new Date().toISOString(),
          },
        },
      };
    });
  },

  reject: ({ proposalId, checkerId, checkerName, checkerRole, reason }) => {
    set((s) => {
      const existing = s.items[proposalId];
      // SoD: no-op if checker is the same person as maker
      if (!existing || existing.makerId === checkerId) return s;
      return {
        items: {
          ...s.items,
          [proposalId]: {
            ...existing,
            status:          'REJECTED',
            checkerId,
            checkerName,
            checkerRole,
            checkedAt:       new Date().toISOString(),
            rejectionReason: reason,
          },
        },
      };
    });
  },

  dismiss: (proposalId) => {
    set((s) => {
      const next = { ...s.items };
      delete next[proposalId];
      return { items: next };
    });
  },

  getItem: (proposalId) => get().items[proposalId],
  getPending: () => Object.values(get().items).filter((i) => i.status === 'AWAITING_CHECK'),
}));
