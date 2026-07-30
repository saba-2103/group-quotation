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
  // Premium Basis
  ageDefinitionRule?: string;
  ageFromDate?: string;
  premiumType?: string;
  memberPremiumAllocationRule?: string;
  // Currency & Tax
  policyCurrency?: string;
  billingCurrency?: string;
  isGstApplicable?: boolean;
  isMicroInsurance?: boolean;
  // Billing
  premiumPaymentMode?: string;
  billingFrequency?: string;
  collectionFrequency?: string;
  premiumPaymentMethod?: string;
  normalBillSendDate?: string;
  normalBillXDays?: number;
  adjustmentBillDate?: string;
  adjustmentBillYDays?: number;
  gracePeriodStartDate?: string;
  // Refunds
  premiumRefundFormula?: string;
  premiumRefundMethod?: string;
  // UW Requirements
  isUwQuestionsApplicable?: boolean;
  isMedicalTestApplicable?: boolean;
  // Claims
  claimPaymentMethod?: string;
  defaultClaimPayee?: string;
  // Renewal
  renewalNoticeDays?: number;
  // Commission
  commissionRates?: { planProduct: string; newBusiness: number; renewal: number }[];
  // Communication
  ccmPreferences?: string[];
  deliveryPreferences?: string;
  recipients?: string;
  // UW & KYC / Servicing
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

const RICH_FIELDS_ANNUAL: DealConfigFieldsSnapshot = {
  ageDefinitionRule:           'LAST_BIRTHDAY',
  ageFromDate:                 'MEMBER_START_DATE',
  premiumType:                 'REGULAR',
  memberPremiumAllocationRule: 'FIFO',
  policyCurrency:              'INR',
  billingCurrency:             'INR',
  isGstApplicable:             true,
  isMicroInsurance:            false,
  billingFrequency:            'ANNUAL',
  premiumPaymentMode:          'ANNUAL',
  collectionFrequency:         'SAME_AS_BILLING',
  premiumPaymentMethod:        'NEFT',
  normalBillSendDate:          'DUE_DATE',
  adjustmentBillDate:          'DUE_DATE',
  gracePeriodStartDate:        'DUE_DATE',
  premiumRefundFormula:        'PRORATA',
  premiumRefundMethod:         'BANK_TRANSFER',
  isUwQuestionsApplicable:     false,
  isMedicalTestApplicable:     false,
  claimPaymentMethod:          'BANK_TRANSFER',
  defaultClaimPayee:           'MEMBER',
  renewalNoticeDays:           30,
  ccmPreferences:              ['EMAIL'],
  deliveryPreferences:         'EMAIL',
  recipients:                  'hr@company.com',
  beneficiaryNominationDefault:'EMPLOYEE_CHOICE',
  kycResponsibility:           'MPH',
  servicingConfig: {
    cdFloatDays: 15, gracePeriodDays: 30, renewal: 'AUTO',
    coiIssuance: true, mpsIssuance: false, rhlIssuance: false,
  },
};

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
      ...RICH_FIELDS_ANNUAL,
      effectiveDate:               '2026-10-01',
      originalCommencementDate:    null,
      premiumPaymentMethod:        'NEFT',
      claimPaymentMethod:          'DIRECT_CREDIT',
      defaultClaimPayee:           'COMPANY',
      isUwQuestionsApplicable:     true,
      isMedicalTestApplicable:     true,
      renewalNoticeDays:           45,
      servicingConfig: { cdFloatDays: 30, gracePeriodDays: 30, renewal: 'MANUAL', coiIssuance: true, mpsIssuance: false, rhlIssuance: false },
    },
    signers: [
      { id: 'sg0118-1', name: 'Rajiv Kumar', role: 'Managing Director', scope: 'Full Authority', authorityLimit: 'Unlimited' },
      { id: 'sg0118-2', name: 'Anita Singh', role: 'CFO',               scope: 'Financial',      authorityLimit: '₹75L'     },
    ],
  },
  'PRO-2026-0097': {
    proposalId:   'PRO-2026-0097',
    proposalName: 'Aerotek Logistics Ltd',
    makerId:      'usr-ops-002',
    makerName:    'Rahul Sharma',
    makerRole:    'Policy Ops',
    submittedAt:  '2026-06-25T09:00:00Z',
    status:       'APPROVED',
    checkerId:    'usr-ops-003', checkerName: 'Anjali Sinha', checkerRole: 'Senior Ops',
    checkedAt:    '2026-06-26T11:00:00Z',
    fields: {
      ...RICH_FIELDS_ANNUAL,
      effectiveDate:            '2026-10-01',
      originalCommencementDate: '2025-10-01',
      billingFrequency:         'ANNUAL',
      premiumPaymentMethod:     'RTGS',
      renewalNoticeDays:        30,
      servicingConfig: { cdFloatDays: 15, gracePeriodDays: 30, renewal: 'AUTO', coiIssuance: true, mpsIssuance: true, rhlIssuance: false },
    },
    signers: [
      { id: 'sg0097-1', name: 'Rajan Pillai',  role: 'Director, HR',  scope: 'Policy Acceptance', authorityLimit: 'Unlimited' },
      { id: 'sg0097-2', name: 'Vikram Anand',  role: 'CFO',           scope: 'Premium Authority', authorityLimit: '₹1 Crore'  },
      { id: 'sg0097-3', name: 'Sita Krishnan', role: 'CEO',           scope: 'Full Authority',    authorityLimit: 'Unlimited' },
    ],
  },
  'PRO-2026-0142': {
    proposalId:   'PRO-2026-0142',
    proposalName: 'Meridian Financial Services Pvt Ltd',
    makerId:      'usr-ops-001',
    makerName:    'Riley Ops',
    makerRole:    'Policy Ops',
    submittedAt:  '2026-07-02T10:00:00Z',
    status:       'APPROVED',
    checkerId:    'usr-ops-003', checkerName: 'Anjali Sinha', checkerRole: 'Senior Ops',
    checkedAt:    '2026-07-03T09:00:00Z',
    fields: {
      ...RICH_FIELDS_ANNUAL,
      effectiveDate:            '2026-08-01',
      originalCommencementDate: null,
      billingFrequency:         'QUARTERLY',
      premiumPaymentMethod:     'NEFT',
      claimPaymentMethod:       'DIGITAL_PAYMENTS',
      renewalNoticeDays:        21,
      recipients:               'finance@meridian.in, hr@meridian.in',
      servicingConfig: { cdFloatDays: 15, gracePeriodDays: 15, renewal: 'AUTO', coiIssuance: true, mpsIssuance: false, rhlIssuance: false },
    },
    signers: [
      { id: 'sg0142-1', name: 'Priya Mehta',  role: 'CFO',            scope: 'Premium Authority', authorityLimit: '₹50 Lakh' },
      { id: 'sg0142-2', name: 'Suresh Babu',  role: 'HR Director',    scope: 'Policy Acceptance', authorityLimit: 'Unlimited'},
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
