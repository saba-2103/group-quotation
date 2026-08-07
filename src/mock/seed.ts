/**
 * src/mock/seed.ts
 *
 * Single source of truth for all demo data.
 * Import SEED into MSW handlers and Zustand store initialisers.
 * Replace all inline mock objects with references to SEED.
 *
 * All timestamps are ISO 8601.
 * All currency values are ₹ integer (no paise).
 * Relative display strings ("2 days ago", "32h remaining") are computed
 * at render time from the timestamp — never hardcoded here.
 */

import {
  RfqStatus,
  BusinessType,
  SchemeType,
  SchemeUsage,
  ParticipationType,
  LobType,
  VersionStatus,
  SumAssuredBasis,
  CoverPattern,
  TermBasis,
  LivesCovered,
  PlanHandoffStatus,
  HandoffKind,
  HandoffStatus,
  EscalationKind,
  EscalationStatus,
  DocumentStatus,
  DocumentType,
  NegotiationParty,
  NegotiationKind,
  FclPattern,
  PricingBasis,
  PlanStructure,
  CensusQuality,
} from '@/lib/types';

import type {
  RfqBundle,
  QuoteVersion,
  Plan,
  HandoffTask,
  Escalation,
  Document,
  Subsidiary,
  QuoteLocation,
  Member,
} from '@/lib/types';

// ─── IDs ─────────────────────────────────────────────────────────────────────

export const RFQ_ID = 'RFQ-DEMO-001';

// ─── 1. QUOTE VERSIONS ───────────────────────────────────────────────────────
// Five stubs used by the component library (dev/components page).
// Index order matches registry references:
// [0]=DRAFT  [1]=SHARED  [2]=SELECTED  [3]=FROZEN  [4]=ARCHIVED

export const versions: QuoteVersion[] = [
  { id: 'V001', versionNo: 1, name: 'V1 · Initial Terms',   status: VersionStatus.DRAFT,    createdAt: '2026-06-01T10:00:00Z' },
  { id: 'V002', versionNo: 2, name: 'V2 · Revised Rates',   status: VersionStatus.SHARED,   createdAt: '2026-06-05T14:00:00Z' },
  { id: 'V003', versionNo: 3, name: 'V3 · Best & Final',    status: VersionStatus.SELECTED, createdAt: '2026-06-10T09:00:00Z' },
  { id: 'V004', versionNo: 4, name: 'V4 · Frozen for Issue',status: VersionStatus.FROZEN,   createdAt: '2026-06-15T11:00:00Z',
    validationReceipt: { receiptNo: 'RCT-2026-0042', issuedAt: '2026-06-15T11:05:00Z', issuedBy: 'System', hash: 'abc123' } },
  { id: 'V005', versionNo: 5, name: 'V5 · Superseded',      status: VersionStatus.ARCHIVED, createdAt: '2026-06-20T08:00:00Z' },
];

// ─── 2. PLANS ────────────────────────────────────────────────────────────────
// Minimal stubs used by the component library (dev/components page).
// Index order matches registry references: [0]=DRAFT [1]=PRICING_REQUESTED
// [2]=PRICING_IN_PROGRESS [3]=RETURNED [4]=UW_REFERRED [5]=incomplete [6]=PRICED [7]=PRICED

export const plans: Plan[] = [
  { planId: 'p-001', rfqId: RFQ_ID, quoteVersionId: 'V001', planNumber: 'PLN-001', name: 'Staff — Salary ×3',          sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, coverPattern: CoverPattern.LEVEL, benefits: [], excludedClauses: [], handoffStatus: PlanHandoffStatus.DRAFT,              completeness: 72 },
  { planId: 'p-002', rfqId: RFQ_ID, quoteVersionId: 'V001', planNumber: 'PLN-002', name: 'Manager — Salary ×5',        sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, coverPattern: CoverPattern.LEVEL, benefits: [], excludedClauses: [], handoffStatus: PlanHandoffStatus.PRICING_REQUESTED,  completeness: 100 },
  { planId: 'p-003', rfqId: RFQ_ID, quoteVersionId: 'V001', planNumber: 'PLN-003', name: 'Director — Salary ×8',       sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, coverPattern: CoverPattern.LEVEL, benefits: [], excludedClauses: [], handoffStatus: PlanHandoffStatus.PRICING_REQUESTED,  completeness: 100 },
  { planId: 'p-004', rfqId: RFQ_ID, quoteVersionId: 'V001', planNumber: 'PLN-004', name: 'Contractor — Flat ₹5L',      sumAssuredBasis: SumAssuredBasis.FLAT,            coverPattern: CoverPattern.LEVEL, benefits: [], excludedClauses: [], handoffStatus: PlanHandoffStatus.RETURNED,           completeness: 85 },
  { planId: 'p-005', rfqId: RFQ_ID, quoteVersionId: 'V001', planNumber: 'PLN-005', name: 'Hazard Grade — Flat ₹8L',    sumAssuredBasis: SumAssuredBasis.FLAT,            coverPattern: CoverPattern.LEVEL, benefits: [], excludedClauses: [], handoffStatus: PlanHandoffStatus.UW_REFERRED,        completeness: 100 },
  { planId: 'p-006', rfqId: RFQ_ID, quoteVersionId: 'V001', planNumber: 'PLN-006', name: 'Temporary — Grade Slab',     sumAssuredBasis: SumAssuredBasis.GRADE_SLAB,      coverPattern: CoverPattern.LEVEL, benefits: [], excludedClauses: [], handoffStatus: PlanHandoffStatus.DRAFT,              completeness: 35 },
  { planId: 'p-007', rfqId: RFQ_ID, quoteVersionId: 'V001', planNumber: 'PLN-007', name: 'Core Staff — Salary ×3',     sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, coverPattern: CoverPattern.LEVEL, benefits: [], excludedClauses: [], handoffStatus: PlanHandoffStatus.PRICED,             completeness: 100 },
  { planId: 'p-008', rfqId: RFQ_ID, quoteVersionId: 'V001', planNumber: 'PLN-008', name: 'Senior Staff — Salary ×6',   sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, coverPattern: CoverPattern.LEVEL, benefits: [], excludedClauses: [], handoffStatus: PlanHandoffStatus.PRICED,             completeness: 100 },
];

// ─── 3. CENSUS MEMBERS ───────────────────────────────────────────────────────

export const members: Member[] = [];

// ─── 4. SUBSIDIARIES ─────────────────────────────────────────────────────────

export const subsidiaries: Subsidiary[] = [];

// ─── 4b. LOCATIONS ───────────────────────────────────────────────────────────

export const locations: QuoteLocation[] = [];

// ─── 5. DOCUMENTS ────────────────────────────────────────────────────────────
// Minimal stubs used by the component library (dev/components page).
export const documents: Document[] = [
  { documentId: 'doc-001', rfqId: RFQ_ID, name: 'Census Master File v3.xlsx',       type: DocumentType.CENSUS,           status: DocumentStatus.VERIFIED,  uploadedAt: '2026-06-10T09:00:00Z', source: 'Uploaded by Sales' },
  { documentId: 'doc-002', rfqId: RFQ_ID, name: 'Prior Policy Schedule 2025.pdf',   type: DocumentType.PRIOR_POLICY,     status: DocumentStatus.RECEIVED,  uploadedAt: '2026-06-12T11:00:00Z', source: 'Uploaded by Broker' },
  { documentId: 'doc-003', rfqId: RFQ_ID, name: 'UW Referral Note — Hazard.pdf',    type: DocumentType.UW_NOTE,          status: DocumentStatus.REJECTED,  uploadedAt: '2026-06-14T10:00:00Z', source: 'Uploaded by UW' },
  { documentId: 'doc-004', rfqId: RFQ_ID, name: 'Group Structure Org Chart.pdf',    type: DocumentType.OTHER,            status: DocumentStatus.PENDING,   uploadedAt: '2026-06-15T14:00:00Z', source: 'Uploaded by Client' },
  { documentId: 'doc-005', rfqId: RFQ_ID, name: 'Rate Card Actuary Sign-Off.pdf',   type: DocumentType.RATE_CARD,        status: DocumentStatus.VERIFIED,  uploadedAt: '2026-06-18T09:00:00Z', source: 'Uploaded by Actuary' },
  { documentId: 'doc-006', rfqId: RFQ_ID, name: 'Policy Schedule — Signed.pdf',     type: DocumentType.POLICY_SCHEDULE,  status: DocumentStatus.SIGNED,    uploadedAt: '2026-06-20T16:00:00Z', source: 'Uploaded by Ops' },
];

// ─── 6. RFQ BUNDLE ───────────────────────────────────────────────────────────

export const bundle: RfqBundle = {
  rfqId: RFQ_ID,
  employerName: '',
  statusStage: RfqStatus.DATA_PENDING,
  businessType: BusinessType.NEW,
  schemeType: SchemeType.EMPLOYER_OBLIGATORY,
  lob: LobType.GTL,
  schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE,
  participationType: ParticipationType.COMPULSORY,
  sumAssuredBasis: SumAssuredBasis.FLAT,
  coverPattern: CoverPattern.LEVEL,
  termBasis: TermBasis.POLICY_YEAR,
  livesCovered: LivesCovered.MEMBER_ONLY,
  activeVersionId: null,
  quoteVersions: [],
  policyConfig: {
    gracePeriodDays: 30,
    billingFrequency: 'ANNUAL',
    collectionMethod: 'NEFT',
    subsidiariesEnabled: false,
  },
  defaultPlanStructure: {
    planStructure: PlanStructure.SINGLE_PLAN,
    sumAssuredBasis: SumAssuredBasis.FLAT,
    gradeMapping: false,
    pricingBasis: PricingBasis.MANUAL,
  },
  negotiationLog: [],
  gradeAllocations: {},
  actuaryPricing: { byVersion: {} },
  fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
  plans: [],
  members: [],
  subsidiaries: [],
  locations: [],
  documents: [],
  updatedAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
};

// ─── 7. HANDOFF TASKS ────────────────────────────────────────────────────────

export const handoffTasks: HandoffTask[] = [];

// ─── 8. ESCALATIONS ──────────────────────────────────────────────────────────

export const escalations: Escalation[] = [];

// ─── 9. CENSUS GRADE SUMMARY ─────────────────────────────────────────────────

export const censusGrades: { grade: string; lives: number; avgAge: number; avgSalary: number }[] = [];

// ─── 10. VERSION PROFITABILITY ───────────────────────────────────────────────

export const versionProfitability = { pricedVersions: [] };

// ─── SEED — combined export ───────────────────────────────────────────────────

export const SEED = {
  rfqId: RFQ_ID,
  versions,
  plans,
  members,
  subsidiaries,
  documents,
  bundle,
  handoffTasks,
  escalations,
  censusGrades,
  versionProfitability,
};

export default SEED;
