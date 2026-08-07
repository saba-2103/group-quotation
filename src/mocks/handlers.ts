import { http, HttpResponse, passthrough } from 'msw';
import type {
  RfqBase,
  RfqBundle,
  Plan,
  Document as RfqDocument,
  HandoffTask,
  Subsidiary,
  QuoteLocation,
  Member,
  CensusSummary,
  ClaimsExperience,
  Deviation,
  DeviationHistoryEntry,
  MphProfile,
  MphAppetite,
  PerPlanRichResult,
  PlanPriceResult,
  PriceRun,
  RateCardResult,
} from '@/lib/types';
import {
  EvidencePack,
  DeviationApprovalStage,
  DeviationKind,
  DeviationScope,
} from '@/lib/types';
import { CLAUSE_LIBRARY, FCL_LIMIT_SCHEDULE, PLAN_RATE_CARDS } from '@/lib/constants';
import {
  RfqStatus,
  BusinessType,
  SchemeType,
  LobType,
  ParticipationType,
  SchemeUsage,
  IntermediaryType,
  QuoteSegment,
  SumAssuredBasis,
  CoverPattern,
  TermBasis,
  LivesCovered,
  VersionStatus,
  PlanHandoffStatus,
  NegotiationParty,
  NegotiationKind,
  FclPattern,
  DocumentType,
  DocumentStatus,
  PricingBasis,
  PlanStructure,
  CensusQuality,
  HandoffKind,
  HandoffStatus,
} from '@/lib/types';
import {
  bundle as demoBundleBase,
  plans as demoPlans,
  documents as demoDocs,
  subsidiaries as demoSubs,
  members as demoMembers,
  RFQ_ID as DEMO_RFQ_ID,
} from '@/mock/seed';

// ─── In-memory store ──────────────────────────────────────────────────────────


// ─── Shared census members (50 members, Meridian-style with SA) ───────────────

const SHARED_MEMBERS: Member[] = [
  { memberNumber: 'MBR-001', rfqId: '', name: 'Aisha Khan', dateOfBirth: '1989-04-12', gender: 'F', grade: 'SENIOR', salary: 1200000, sumAssured: 3600000, coverages: [] },
  { memberNumber: 'MBR-002', rfqId: '', name: 'Rahul Mehta', dateOfBirth: '1985-08-30', gender: 'M', grade: 'MANAGER', salary: 1450000, sumAssured: 4350000, coverages: [] },
  { memberNumber: 'MBR-003', rfqId: '', name: 'Sara Iyer', dateOfBirth: '1992-11-04', gender: 'F', grade: 'STAFF', salary: 900000, sumAssured: 2700000, coverages: [] },
  { memberNumber: 'MBR-004', rfqId: '', name: 'Vikram Patel', dateOfBirth: '1980-02-17', gender: 'M', grade: 'DIRECTOR', salary: 3200000, sumAssured: 9600000, coverages: [] },
  { memberNumber: 'MBR-005', rfqId: '', name: 'Priya Sharma', dateOfBirth: '1995-06-21', gender: 'F', grade: 'STAFF', salary: 750000, sumAssured: 2250000, coverages: [] },
  { memberNumber: 'MBR-006', rfqId: '', name: 'Arjun Nair', dateOfBirth: '1988-12-09', gender: 'M', grade: 'SENIOR', salary: 1100000, sumAssured: 3300000, coverages: [] },
  { memberNumber: 'MBR-007', rfqId: '', name: 'Neha Gupta', dateOfBirth: '1991-03-25', gender: 'F', grade: 'SENIOR', salary: 1050000, sumAssured: 3150000, coverages: [] },
  { memberNumber: 'MBR-008', rfqId: '', name: 'Suresh Kumar', dateOfBirth: '1978-09-14', gender: 'M', grade: 'MANAGER', salary: 1800000, sumAssured: 5400000, coverages: [] },
  { memberNumber: 'MBR-009', rfqId: '', name: 'Meera Das', dateOfBirth: '1993-07-08', gender: 'F', grade: 'STAFF', salary: 650000, sumAssured: 1950000, coverages: [] },
  { memberNumber: 'MBR-010', rfqId: '', name: 'Karthik Raman', dateOfBirth: '1986-01-30', gender: 'M', grade: 'SENIOR', salary: 1300000, sumAssured: 3900000, coverages: [] },
  { memberNumber: 'MBR-011', rfqId: '', name: 'Anjali Verma', dateOfBirth: '1990-05-19', gender: 'F', grade: 'STAFF', salary: 800000, sumAssured: 2400000, coverages: [] },
  { memberNumber: 'MBR-012', rfqId: '', name: 'Deepak Singh', dateOfBirth: '1982-11-22', gender: 'M', grade: 'MANAGER', salary: 1600000, sumAssured: 4800000, coverages: [] },
  { memberNumber: 'MBR-013', rfqId: '', name: 'Ritu Joshi', dateOfBirth: '1994-08-03', gender: 'F', grade: 'STAFF', salary: 700000, sumAssured: 2100000, coverages: [] },
  { memberNumber: 'MBR-014', rfqId: '', name: 'Amit Bose', dateOfBirth: '1976-04-28', gender: 'M', grade: 'DIRECTOR', salary: 3500000, sumAssured: 10500000, coverages: [] },
  { memberNumber: 'MBR-015', rfqId: '', name: 'Kavita Reddy', dateOfBirth: '1987-10-15', gender: 'F', grade: 'SENIOR', salary: 1150000, sumAssured: 3450000, coverages: [] },
  { memberNumber: 'MBR-016', rfqId: '', name: 'Rohan Malhotra', dateOfBirth: '1991-02-07', gender: 'M', grade: 'STAFF', salary: 850000, sumAssured: 2550000, coverages: [] },
  { memberNumber: 'MBR-017', rfqId: '', name: 'Sunita Rao', dateOfBirth: '1983-06-11', gender: 'F', grade: 'MANAGER', salary: 1700000, sumAssured: 5100000, coverages: [] },
  { memberNumber: 'MBR-018', rfqId: '', name: 'Manoj Tiwari', dateOfBirth: '1979-12-04', gender: 'M', grade: 'DIRECTOR', salary: 2800000, sumAssured: 8400000, coverages: [] },
  { memberNumber: 'MBR-019', rfqId: '', name: 'Divya Pillai', dateOfBirth: '1996-01-16', gender: 'F', grade: 'STAFF', salary: 600000, sumAssured: 1800000, coverages: [] },
  { memberNumber: 'MBR-020', rfqId: '', name: 'Sanjay Kapoor', dateOfBirth: '1984-07-23', gender: 'M', grade: 'SENIOR', salary: 1250000, sumAssured: 3750000, coverages: [] },
  { memberNumber: 'MBR-021', rfqId: '', name: 'Lakshmi Nair', dateOfBirth: '1990-09-02', gender: 'F', grade: 'SENIOR', salary: 1100000, sumAssured: 3300000, coverages: [] },
  { memberNumber: 'MBR-022', rfqId: '', name: 'Pranav Jha', dateOfBirth: '1988-03-18', gender: 'M', grade: 'STAFF', salary: 950000, sumAssured: 2850000, coverages: [] },
  { memberNumber: 'MBR-023', rfqId: '', name: 'Ananya Chatterjee', dateOfBirth: '1993-11-27', gender: 'F', grade: 'STAFF', salary: 720000, sumAssured: 2160000, coverages: [] },
  { memberNumber: 'MBR-024', rfqId: '', name: 'Rajesh Menon', dateOfBirth: '1981-05-06', gender: 'M', grade: 'MANAGER', salary: 1550000, sumAssured: 4650000, coverages: [] },
  { memberNumber: 'MBR-025', rfqId: '', name: 'Pooja Agarwal', dateOfBirth: '1992-08-14', gender: 'F', grade: 'STAFF', salary: 680000, sumAssured: 2040000, coverages: [] },
  { memberNumber: 'MBR-026', rfqId: '', name: 'Nikhil Saxena', dateOfBirth: '1986-04-01', gender: 'M', grade: 'SENIOR', salary: 1180000, sumAssured: 3540000, coverages: [] },
  { memberNumber: 'MBR-027', rfqId: '', name: 'Shweta Mishra', dateOfBirth: '1989-12-20', gender: 'F', grade: 'SENIOR', salary: 1080000, sumAssured: 3240000, coverages: [] },
  { memberNumber: 'MBR-028', rfqId: '', name: 'Gaurav Pandey', dateOfBirth: '1977-08-09', gender: 'M', grade: 'DIRECTOR', salary: 3000000, sumAssured: 9000000, coverages: [] },
  { memberNumber: 'MBR-029', rfqId: '', name: 'Tanvi Shah', dateOfBirth: '1994-02-28', gender: 'F', grade: 'STAFF', salary: 620000, sumAssured: 1860000, coverages: [] },
  { memberNumber: 'MBR-030', rfqId: '', name: 'Ashok Choudhury', dateOfBirth: '1983-10-05', gender: 'M', grade: 'MANAGER', salary: 1650000, sumAssured: 4950000, coverages: [] },
  { memberNumber: 'MBR-031', rfqId: '', name: 'Nandini Krishnan', dateOfBirth: '1991-06-13', gender: 'F', grade: 'STAFF', salary: 780000, sumAssured: 2340000, coverages: [] },
  { memberNumber: 'MBR-032', rfqId: '', name: 'Varun Desai', dateOfBirth: '1987-01-25', gender: 'M', grade: 'SENIOR', salary: 1220000, sumAssured: 3660000, coverages: [] },
  { memberNumber: 'MBR-033', rfqId: '', name: 'Isha Bhatt', dateOfBirth: '1995-09-17', gender: 'F', grade: 'STAFF', salary: 580000, sumAssured: 1740000, coverages: [] },
  { memberNumber: 'MBR-034', rfqId: '', name: 'Manish Kulkarni', dateOfBirth: '1980-03-29', gender: 'M', grade: 'MANAGER', salary: 1900000, sumAssured: 5700000, coverages: [] },
  { memberNumber: 'MBR-035', rfqId: '', name: 'Rekha Bansal', dateOfBirth: '1985-07-04', gender: 'F', grade: 'SENIOR', salary: 1350000, sumAssured: 4050000, coverages: [] },
  { memberNumber: 'MBR-036', rfqId: '', name: 'Vishal Thakur', dateOfBirth: '1990-11-11', gender: 'M', grade: 'STAFF', salary: 870000, sumAssured: 2610000, coverages: [] },
  { memberNumber: 'MBR-037', rfqId: '', name: 'Pallavi Sinha', dateOfBirth: '1993-04-22', gender: 'F', grade: 'STAFF', salary: 690000, sumAssured: 2070000, coverages: [] },
  { memberNumber: 'MBR-038', rfqId: '', name: 'Arun Hegde', dateOfBirth: '1982-08-16', gender: 'M', grade: 'MANAGER', salary: 1750000, sumAssured: 5250000, coverages: [] },
  { memberNumber: 'MBR-039', rfqId: '', name: 'Sneha Patil', dateOfBirth: '1996-05-30', gender: 'F', grade: 'STAFF', salary: 550000, sumAssured: 1650000, coverages: [] },
  { memberNumber: 'MBR-040', rfqId: '', name: 'Harsh Vardhan', dateOfBirth: '1975-02-12', gender: 'M', grade: 'DIRECTOR', salary: 3800000, sumAssured: 11400000, coverages: [] },
  { memberNumber: 'MBR-041', rfqId: '', name: 'Jaya Mohan', dateOfBirth: '1988-06-08', gender: 'F', grade: 'SENIOR', salary: 1280000, sumAssured: 3840000, coverages: [] },
  { memberNumber: 'MBR-042', rfqId: '', name: 'Prakash Yadav', dateOfBirth: '1984-09-21', gender: 'M', grade: 'SENIOR', salary: 1150000, sumAssured: 3450000, coverages: [] },
  { memberNumber: 'MBR-043', rfqId: '', name: 'Aditi Saxena', dateOfBirth: '1992-01-14', gender: 'F', grade: 'STAFF', salary: 740000, sumAssured: 2220000, coverages: [] },
  { memberNumber: 'MBR-044', rfqId: '', name: 'Rahul Sharma', dateOfBirth: '1979-11-03', gender: 'M', grade: 'DIRECTOR', salary: 2900000, sumAssured: 8700000, coverages: [] },
  { memberNumber: 'MBR-045', rfqId: '', name: 'Megha Patel', dateOfBirth: '1991-07-26', gender: 'F', grade: 'STAFF', salary: 820000, sumAssured: 2460000, coverages: [] },
  { memberNumber: 'MBR-046', rfqId: '', name: 'Kunal Ghosh', dateOfBirth: '1986-12-18', gender: 'M', grade: 'SENIOR', salary: 1320000, sumAssured: 3960000, coverages: [] },
  { memberNumber: 'MBR-047', rfqId: '', name: 'Ranjana Dubey', dateOfBirth: '1994-10-07', gender: 'F', grade: 'STAFF', salary: 640000, sumAssured: 1920000, coverages: [] },
  { memberNumber: 'MBR-048', rfqId: '', name: 'Abhishek Roy', dateOfBirth: '1983-03-15', gender: 'M', grade: 'MANAGER', salary: 1580000, sumAssured: 4740000, coverages: [] },
  { memberNumber: 'MBR-049', rfqId: '', name: 'Swati Chopra', dateOfBirth: '1990-08-29', gender: 'F', grade: 'SENIOR', salary: 1060000, sumAssured: 3180000, coverages: [] },
  { memberNumber: 'MBR-050', rfqId: '', name: 'Mohit Garg', dateOfBirth: '1987-05-12', gender: 'M', grade: 'STAFF', salary: 920000, sumAssured: 2760000, coverages: [] },
];

function stampMembers(rfqId: string): Member[] {
  return SHARED_MEMBERS.map(m => ({ ...m, rfqId }));
}

const now = () => new Date().toISOString();
let _uid = 1000;
const uid = () => String(++_uid);

// ─── Quote setup field template ───────────────────────────────────────────────

const COMMON_POLICY_CONFIG = { gracePeriodDays: 30, billingFrequency: 'ANNUAL' as const, collectionMethod: 'NEFT' as const, subsidiariesEnabled: false };
const COMMON_PLAN_STRUCTURE = { planStructure: PlanStructure.MULTI_PLAN, sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, gradeMapping: true, defaultPlanCount: 2, pricingBasis: PricingBasis.BLEND };
const COMMON_HEADCOUNT = {
  totalLives: 50,
  grades: [
    { grade: 'STAFF', lives: 22, avgSalary: 750000, avgSumAssured: 2250000 },
    { grade: 'SENIOR', lives: 14, avgSalary: 1200000, avgSumAssured: 3600000 },
    { grade: 'MANAGER', lives: 9, avgSalary: 1650000, avgSumAssured: 4950000 },
    { grade: 'DIRECTOR', lives: 5, avgSalary: 3100000, avgSumAssured: 9300000 },
  ],
};

// ─── In-memory store ──────────────────────────────────────────────────────────

const rfqs: Record<string, RfqBase> = {

  // ═══════════════════════════════════════════════════════════════════════════
  // rfq-d001: FRESH QUOTE — just created, no census, draft version, no plans
  // ═══════════════════════════════════════════════════════════════════════════
  'rfq-d001': {
    rfqId: 'rfq-d001',
    employerName: 'TechNova Systems India Ltd',
    industry: 'Information Technology',
    statusStage: RfqStatus.DATA_PENDING,
    businessType: BusinessType.NEW,
    schemeType: SchemeType.EMPLOYER_OBLIGATORY,
    lob: LobType.GTL,
    participationType: ParticipationType.COMPULSORY,
    schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE,
    intermediaryType: IntermediaryType.BROKER,
    brokerName: 'Marsh McLennan India',
    intermediaryCode: 'BRK-401',
    quoteSegment: QuoteSegment.MID,
    effectiveDate: '2026-11-01',
    salesOwner: { userId: 'sales-tech-001', name: 'Priya Menon' },
    servicingRmName: 'Karan Bhatt',
    productName: 'GTL_EE',
    policyTerm: '1 year',
    riskTermClassification: 'GTL',
    policyConfig: COMMON_POLICY_CONFIG,
    defaultPlanStructure: COMMON_PLAN_STRUCTURE,
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    termBasis: TermBasis.POLICY_YEAR,
    livesCovered: LivesCovered.MEMBER_ONLY,
    activeVersionId: undefined,
    mphAppetite: undefined,
    mphProfile: undefined,
    quoteVersions: [],
    negotiationLog: [],
    gradeAllocations: {},
    actuaryPricing: { byVersion: {} },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: undefined,
    headcountData: undefined,
    createdAt: '2026-07-28T09:00:00Z',
    updatedAt: '2026-07-28T09:00:00Z',
  } as RfqBase,

  // ═══════════════════════════════════════════════════════════════════════════
  // rfq-d002: SENT — 1 version, plans priced, sent to client for review
  // ═══════════════════════════════════════════════════════════════════════════
  'rfq-d002': {
    rfqId: 'rfq-d002',
    employerName: 'Meridian Pharma India Ltd',
    industry: 'Pharmaceutical & Life Sciences',
    statusStage: RfqStatus.QUOTE_GENERATED,
    businessType: BusinessType.NEW,
    schemeType: SchemeType.EMPLOYER_OBLIGATORY,
    lob: LobType.GTL,
    participationType: ParticipationType.COMPULSORY,
    schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE,
    intermediaryType: IntermediaryType.CORPORATE_AGENT,
    brokerName: 'ICICI Prudential Insurance',
    intermediaryCode: 'CA-2011',
    quoteSegment: QuoteSegment.MID,
    effectiveDate: '2026-10-01',
    salesOwner: { userId: 'sales-mer-001', name: 'Ritika Sharma' },
    servicingRmName: 'Amit Verma',
    productName: 'GTL_EE',
    policyTerm: '1 year',
    riskTermClassification: 'GTL',
    policyConfig: COMMON_POLICY_CONFIG,
    defaultPlanStructure: COMMON_PLAN_STRUCTURE,
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    termBasis: TermBasis.POLICY_YEAR,
    livesCovered: LivesCovered.MEMBER_ONLY,
    activeVersionId: 'v1-d002',
    mphAppetite: { category: 'Mid-market', maxDiscountPct: 10, uwAuthorityBand: 'SALES_L2', preapprovedCardRef: 'APP-2026-GTL-MM-001', source: 'engine-server' as const, evaluatedAt: '2026-07-01T09:00:00Z' },
    mphProfile: { industry: 'Pharmaceutical & Life Sciences', lives: 50, whiteCollarPct: 85, blueCollarPct: 15, zones: 2, hazardClass: 'LOW' as const, hazardousRoles: false, businessType: 'NEW', segmentBand: 'MID_CORPORATE' as const },
    quoteVersions: [
      { id: 'v1-d002', versionNo: 1, name: 'Salary Multiple — 2× CTC', note: 'Two-plan split by grade. Sent to broker for client review.', status: VersionStatus.SENT_TO_CLIENT, createdAt: '2026-07-10T09:00:00Z' },
    ],
    negotiationLog: [],
    gradeAllocations: { 'v1-d002': { 'grade-STAFF': 'plan-sent-a', 'grade-SENIOR': 'plan-sent-a', 'grade-MANAGER': 'plan-sent-b', 'grade-DIRECTOR': 'plan-sent-b' } },
    actuaryPricing: { byVersion: {} },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: { totalLives: 50, quality: { trafficLight: CensusQuality.G } } as CensusSummary,
    headcountData: COMMON_HEADCOUNT,
    createdAt: '2026-07-10T09:00:00Z',
    updatedAt: '2026-07-18T14:00:00Z',
  } as RfqBase,

  // ═══════════════════════════════════════════════════════════════════════════
  // rfq-d003: ACCEPTED — 1 version, client accepted terms
  // ═══════════════════════════════════════════════════════════════════════════
  'rfq-d003': {
    rfqId: 'rfq-d003',
    employerName: 'Atlas Infrastructure Ltd',
    industry: 'Real Estate & Construction',
    statusStage: RfqStatus.QUOTE_GENERATED,
    businessType: BusinessType.NEW,
    schemeType: SchemeType.EMPLOYER_OBLIGATORY,
    lob: LobType.GTL,
    participationType: ParticipationType.COMPULSORY,
    schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE,
    intermediaryType: IntermediaryType.BROKER,
    brokerName: 'Aon India Insurance Brokers',
    intermediaryCode: 'BRK-201',
    quoteSegment: QuoteSegment.MID,
    effectiveDate: '2026-09-15',
    salesOwner: { userId: 'sales-atlas-001', name: 'Ritika Sharma' },
    servicingRmName: 'Amit Verma',
    productName: 'GTL_EE',
    policyTerm: '1 year',
    riskTermClassification: 'GTL',
    policyConfig: COMMON_POLICY_CONFIG,
    defaultPlanStructure: COMMON_PLAN_STRUCTURE,
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    termBasis: TermBasis.POLICY_YEAR,
    livesCovered: LivesCovered.MEMBER_ONLY,
    activeVersionId: 'v1-d003',
    mphAppetite: { category: 'Mid-market', maxDiscountPct: 10, uwAuthorityBand: 'SALES_L2', preapprovedCardRef: 'APP-2026-GTL-MM-002', source: 'engine-server' as const, evaluatedAt: '2026-06-20T09:00:00Z' },
    mphProfile: { industry: 'Real Estate & Construction', lives: 50, whiteCollarPct: 70, blueCollarPct: 30, zones: 3, hazardClass: 'LOW' as const, hazardousRoles: false, businessType: 'NEW', segmentBand: 'MID_CORPORATE' as const },
    quoteVersions: [
      { id: 'v1-d003', versionNo: 1, name: 'Grade-Mapped — 3× Staff, 5× Director', note: 'Client accepted. Pending final terms confirmation.', status: VersionStatus.SELECTED, createdAt: '2026-06-25T09:00:00Z' },
    ],
    negotiationLog: [],
    gradeAllocations: { 'v1-d003': { 'age-26-35': 'plan-acc-a', 'age-36-45': 'plan-acc-a', 'age-46-55': 'plan-acc-b' } },
    actuaryPricing: { byVersion: {} },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: { totalLives: 50, quality: { trafficLight: CensusQuality.G } } as CensusSummary,
    headcountData: COMMON_HEADCOUNT,
    createdAt: '2026-06-25T09:00:00Z',
    updatedAt: '2026-07-10T16:00:00Z',
  } as RfqBase,

  // ═══════════════════════════════════════════════════════════════════════════
  // rfq-d004: FINALIZED — 1 version frozen, ready for issuance
  // ═══════════════════════════════════════════════════════════════════════════
  'rfq-d004': {
    rfqId: 'rfq-d004',
    employerName: 'Vertex Steelworks Pvt Ltd',
    industry: 'Manufacturing & Heavy Industry',
    statusStage: RfqStatus.QUOTE_GENERATED,
    businessType: BusinessType.NEW,
    schemeType: SchemeType.EMPLOYER_OBLIGATORY,
    lob: LobType.GTL,
    participationType: ParticipationType.COMPULSORY,
    schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE,
    intermediaryType: IntermediaryType.DIRECT,
    brokerName: undefined,
    intermediaryCode: undefined,
    quoteSegment: QuoteSegment.MID,
    effectiveDate: '2026-09-01',
    salesOwner: { userId: 'sales-vtx-001', name: 'Deepak Rao' },
    servicingRmName: 'Sunita Iyer',
    productName: 'GTL_EE',
    policyTerm: '1 year',
    riskTermClassification: 'GTL',
    policyConfig: COMMON_POLICY_CONFIG,
    defaultPlanStructure: COMMON_PLAN_STRUCTURE,
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    termBasis: TermBasis.POLICY_YEAR,
    livesCovered: LivesCovered.MEMBER_ONLY,
    activeVersionId: 'v1-d004',
    mphAppetite: { category: 'Mid-market', maxDiscountPct: 10, uwAuthorityBand: 'SALES_L2', preapprovedCardRef: 'APP-2026-GTL-MM-003', source: 'engine-server' as const, evaluatedAt: '2026-06-10T09:00:00Z' },
    mphProfile: { industry: 'Manufacturing & Heavy Industry', lives: 50, whiteCollarPct: 40, blueCollarPct: 60, zones: 2, hazardClass: 'LOW' as const, hazardousRoles: false, businessType: 'NEW', segmentBand: 'MID_CORPORATE' as const },
    quoteVersions: [
      { id: 'v1-d004', versionNo: 1, name: 'Final Terms — 50 Lives, 2 Plans', note: 'Grade allocations confirmed. Locked for policy issuance.', status: VersionStatus.FROZEN, createdAt: '2026-06-15T09:00:00Z' },
    ],
    negotiationLog: [],
    gradeAllocations: { 'v1-d004': { 'grade-STAFF': 'plan-fin-a', 'grade-SENIOR': 'plan-fin-a', 'grade-MANAGER': 'plan-fin-b', 'grade-DIRECTOR': 'plan-fin-b' } },
    actuaryPricing: { byVersion: {} },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: { totalLives: 50, quality: { trafficLight: CensusQuality.G } } as CensusSummary,
    headcountData: COMMON_HEADCOUNT,
    createdAt: '2026-06-15T09:00:00Z',
    updatedAt: '2026-06-25T10:00:00Z',
  } as RfqBase,

  // ═══════════════════════════════════════════════════════════════════════════
  // rfq-d005: ARCHIVED — 1 version discarded
  // ═══════════════════════════════════════════════════════════════════════════
  'rfq-d005': {
    rfqId: 'rfq-d005',
    employerName: 'Horizon Retail Group',
    industry: 'Retail & Consumer',
    statusStage: RfqStatus.QUOTE_GENERATED,
    businessType: BusinessType.NEW,
    schemeType: SchemeType.EMPLOYER_OBLIGATORY,
    lob: LobType.GTL,
    participationType: ParticipationType.COMPULSORY,
    schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE,
    intermediaryType: IntermediaryType.BANCASSURANCE,
    brokerName: 'HDFC Bank Insurance Desk',
    intermediaryCode: 'BC-3005',
    quoteSegment: QuoteSegment.MID,
    effectiveDate: '2026-08-01',
    salesOwner: { userId: 'sales-hor-001', name: 'Neha Kapoor' },
    servicingRmName: 'Rajesh Pillai',
    productName: 'GTL_EE',
    policyTerm: '1 year',
    riskTermClassification: 'GTL',
    policyConfig: COMMON_POLICY_CONFIG,
    defaultPlanStructure: COMMON_PLAN_STRUCTURE,
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    termBasis: TermBasis.POLICY_YEAR,
    livesCovered: LivesCovered.MEMBER_ONLY,
    activeVersionId: 'v1-d005',
    mphAppetite: { category: 'Mid-market', maxDiscountPct: 10, uwAuthorityBand: 'SALES_L2', preapprovedCardRef: 'APP-2026-GTL-MM-004', source: 'engine-server' as const, evaluatedAt: '2026-05-15T09:00:00Z' },
    mphProfile: { industry: 'Retail & Consumer', lives: 50, whiteCollarPct: 90, blueCollarPct: 10, zones: 4, hazardClass: 'LOW' as const, hazardousRoles: false, businessType: 'NEW', segmentBand: 'MID_CORPORATE' as const },
    quoteVersions: [
      { id: 'v1-d005', versionNo: 1, name: 'Flat SA — Discarded', note: 'Client chose competitor. Archived.', status: VersionStatus.ARCHIVED, createdAt: '2026-05-20T09:00:00Z' },
    ],
    negotiationLog: [],
    gradeAllocations: { 'v1-d005': { 'all': 'plan-arch-a' } },
    actuaryPricing: { byVersion: {} },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: { totalLives: 50, quality: { trafficLight: CensusQuality.G } } as CensusSummary,
    headcountData: COMMON_HEADCOUNT,
    createdAt: '2026-05-20T09:00:00Z',
    updatedAt: '2026-06-05T11:00:00Z',
  } as RfqBase,

  // ═══════════════════════════════════════════════════════════════════════════
  // rfq-d006: SHOWCASE — 5 versions, one per status (Draft, Sent, Accepted, Finalized, Archived)
  // ═══════════════════════════════════════════════════════════════════════════
  'rfq-d006': {
    rfqId: 'rfq-d006',
    employerName: 'Pinnacle Engineering Solutions',
    industry: 'Engineering & Consulting',
    statusStage: RfqStatus.QUOTE_GENERATED,
    businessType: BusinessType.NEW,
    schemeType: SchemeType.EMPLOYER_OBLIGATORY,
    lob: LobType.GTL,
    participationType: ParticipationType.COMPULSORY,
    schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE,
    intermediaryType: IntermediaryType.AGENT,
    brokerName: 'Rahul Nair',
    intermediaryCode: 'AGT-4021',
    quoteSegment: QuoteSegment.MID,
    effectiveDate: '2026-10-15',
    salesOwner: { userId: 'sales-pin-001', name: 'Ankit Jain' },
    servicingRmName: 'Meera Krishnan',
    productName: 'GTL_EE',
    policyTerm: '1 year',
    riskTermClassification: 'GTL',
    policyConfig: COMMON_POLICY_CONFIG,
    defaultPlanStructure: COMMON_PLAN_STRUCTURE,
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    termBasis: TermBasis.POLICY_YEAR,
    livesCovered: LivesCovered.MEMBER_ONLY,
    activeVersionId: 'v4-d006',
    mphAppetite: { category: 'Mid-market', maxDiscountPct: 12, uwAuthorityBand: 'SALES_L3', preapprovedCardRef: 'APP-2026-GTL-LC-002', source: 'engine-server' as const, evaluatedAt: '2026-06-01T09:00:00Z' },
    mphProfile: { industry: 'Engineering & Consulting', lives: 50, whiteCollarPct: 80, blueCollarPct: 20, zones: 3, hazardClass: 'LOW' as const, hazardousRoles: false, businessType: 'NEW', segmentBand: 'CORPORATE' as const },
    quoteVersions: [
      { id: 'v1-d006', versionNo: 1, name: 'Initial Flat SA Draft', note: 'Flat sum assured for all members. Entry-level scope.', status: VersionStatus.DRAFT, createdAt: '2026-06-22T09:00:00Z' },
      { id: 'v2-d006', versionNo: 2, name: 'Salary Multiple — 2× CTC', note: 'Sent to broker for client review.', status: VersionStatus.SENT_TO_CLIENT, createdAt: '2026-06-24T10:00:00Z' },
      { id: 'v3-d006', versionNo: 3, name: 'Grade-Mapped — 3 Tiers', note: 'Client accepted these terms.', status: VersionStatus.SELECTED, createdAt: '2026-06-26T11:00:00Z' },
      { id: 'v4-d006', versionNo: 4, name: 'Final Terms — 50 Lives', note: 'Ready for policy issuance.', status: VersionStatus.FROZEN, createdAt: '2026-06-27T09:00:00Z' },
      { id: 'v5-d006', versionNo: 5, name: 'Alternate — Per-Grade Flat SA', note: 'Discarded in favour of salary-multiple.', status: VersionStatus.ARCHIVED, createdAt: '2026-06-28T14:00:00Z' },
    ],
    negotiationLog: [],
    // Every version that has plans also allocates them to groups — v1 is a bare draft with
    // no plans yet, so it intentionally has none.
    gradeAllocations: {
      'v2-d006': { 'age-26-35': 'plan-show-2a', 'age-36-45': 'plan-show-2a', 'age-46-55': 'plan-show-2a' },
      'v3-d006': { 'age-26-35': 'plan-show-3a', 'age-36-45': 'plan-show-3a', 'age-46-55': 'plan-show-3b' },
      'v4-d006': { 'age-26-35': 'plan-show-4a', 'age-36-45': 'plan-show-4a', 'age-46-55': 'plan-show-4b' },
      'v5-d006': { 'age-26-35': 'plan-show-5a', 'age-36-45': 'plan-show-5a', 'age-46-55': 'plan-show-5a' },
    },
    actuaryPricing: { byVersion: {} },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: { totalLives: 50, quality: { trafficLight: CensusQuality.G } } as CensusSummary,
    headcountData: COMMON_HEADCOUNT,
    createdAt: '2026-06-22T09:00:00Z',
    updatedAt: '2026-06-28T14:00:00Z',
  } as RfqBase,
};

// ─── Plans ────────────────────────────────────────────────────────────────────

const EXCL_STD = [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months.' }];

const plans: Record<string, Plan> = {
  // ── rfq-d002 (SENT): 2 plans ──
  'plan-sent-a': { planId: 'plan-sent-a', rfqId: 'rfq-d002', quoteVersionId: 'v1-d002', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×2', variantId: 'VARIANT_1', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 2, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll.', flatFclAmount: 5000000, terminalIllnessBenefit: true, fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 36 } as Plan,
  'plan-sent-b': { planId: 'plan-sent-b', rfqId: 'rfq-d002', quoteVersionId: 'v1-d002', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×4', variantId: 'VARIANT_3', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 4, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 5, uwMethod: 'STP', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll.', flatFclAmount: 10000000, terminalIllnessBenefit: true, fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }, { code: 'ADPTD', label: 'Accidental Death & PTD', trigger: 'Accidental death or permanent total disability', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }, { code: 'CI', label: 'Critical Illness (Accelerated)', trigger: 'Diagnosis of a listed critical illness', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 14 } as Plan,

  // ── rfq-d003 (ACCEPTED): 2 plans ──
  'plan-acc-a': { planId: 'plan-acc-a', rfqId: 'rfq-d003', quoteVersionId: 'v1-d003', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×3', variantId: 'VARIANT_1', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll.', flatFclAmount: 5000000, terminalIllnessBenefit: true, fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 36 } as Plan,
  'plan-acc-b': { planId: 'plan-acc-b', rfqId: 'rfq-d003', quoteVersionId: 'v1-d003', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×5', variantId: 'VARIANT_3', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 5, uwMethod: 'STP', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll.', flatFclAmount: 10000000, terminalIllnessBenefit: true, fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }, { code: 'ADPTD', label: 'Accidental Death & PTD', trigger: 'Accidental death or permanent total disability', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }, { code: 'CI', label: 'Critical Illness (Accelerated)', trigger: 'Diagnosis of a listed critical illness', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 14 } as Plan,

  // ── rfq-d004 (FINALIZED): 2 plans ──
  'plan-fin-a': { planId: 'plan-fin-a', rfqId: 'rfq-d004', quoteVersionId: 'v1-d004', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×2', variantId: 'VARIANT_1', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 2, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll.', flatFclAmount: 5000000, terminalIllnessBenefit: true, fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 36 } as Plan,
  'plan-fin-b': { planId: 'plan-fin-b', rfqId: 'rfq-d004', quoteVersionId: 'v1-d004', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×4 (+20%)', variantId: 'VARIANT_3', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 4, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 5, uwMethod: 'STP', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll.', flatFclAmount: 10000000, terminalIllnessBenefit: true, fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }, { code: 'ADPTD', label: 'Accidental Death & PTD', trigger: 'Accidental death or permanent total disability', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }, { code: 'CI', label: 'Critical Illness (Accelerated)', trigger: 'Diagnosis of a listed critical illness', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 14 } as Plan,

  // ── rfq-d005 (ARCHIVED): 1 plan ──
  'plan-arch-a': { planId: 'plan-arch-a', rfqId: 'rfq-d005', quoteVersionId: 'v1-d005', planNumber: 'PLN-001', name: 'All Members — Flat ₹10L', variantId: 'VARIANT_1', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.FLAT, flatSi: 1000000, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All employees.', flatFclAmount: 5000000, terminalIllnessBenefit: true, fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.FLAT }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 50 } as Plan,

  // ── rfq-d006 SHOWCASE: plans per version ──
  'plan-show-2a': { planId: 'plan-show-2a', rfqId: 'rfq-d006', quoteVersionId: 'v2-d006', planNumber: 'PLN-001', name: 'All Members — Salary ×2', variantId: 'VARIANT_1', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 2, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees.', flatFclAmount: 5000000, terminalIllnessBenefit: true, fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 50 } as Plan,
  'plan-show-3a': { planId: 'plan-show-3a', rfqId: 'rfq-d006', quoteVersionId: 'v3-d006', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×3', variantId: 'VARIANT_1', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees.', flatFclAmount: 5000000, terminalIllnessBenefit: true, fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 36 } as Plan,
  'plan-show-3b': { planId: 'plan-show-3b', rfqId: 'rfq-d006', quoteVersionId: 'v3-d006', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×5', variantId: 'VARIANT_3', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 5, uwMethod: 'STP', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees.', flatFclAmount: 10000000, terminalIllnessBenefit: true, fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }, { code: 'ADPTD', label: 'Accidental Death & PTD', trigger: 'Accidental death or permanent total disability', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }, { code: 'CI', label: 'Critical Illness (Accelerated)', trigger: 'Diagnosis of a listed critical illness', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 14 } as Plan,
  'plan-show-4a': { planId: 'plan-show-4a', rfqId: 'rfq-d006', quoteVersionId: 'v4-d006', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×3', variantId: 'VARIANT_1', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees.', flatFclAmount: 5000000, terminalIllnessBenefit: true, fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 36 } as Plan,
  'plan-show-4b': { planId: 'plan-show-4b', rfqId: 'rfq-d006', quoteVersionId: 'v4-d006', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×5', variantId: 'VARIANT_3', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 5, uwMethod: 'STP', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees.', flatFclAmount: 10000000, terminalIllnessBenefit: true, fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }, { code: 'ADPTD', label: 'Accidental Death & PTD', trigger: 'Accidental death or permanent total disability', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }, { code: 'CI', label: 'Critical Illness (Accelerated)', trigger: 'Diagnosis of a listed critical illness', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.SALARY_MULTIPLE }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 14 } as Plan,
  'plan-show-5a': { planId: 'plan-show-5a', rfqId: 'rfq-d006', quoteVersionId: 'v5-d006', planNumber: 'PLN-001', name: 'All Members — Flat ₹10L', variantId: 'VARIANT_1', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.FLAT, flatSi: 1000000, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All employees.', flatFclAmount: 5000000, terminalIllnessBenefit: true, fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', riders: [{ code: 'ADR', label: 'Accidental Death Rider', trigger: 'Accidental death', funding: 'EMPLOYER_PAID', saBasis: SumAssuredBasis.FLAT }], benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: EXCL_STD, handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 50 } as Plan,
};

function plansForRfq(rfqId: string): Plan[] {
  return Object.values(plans).filter((p) => p.rfqId === rfqId);
}

// ─── Pricing (derived, never hand-written) ────────────────────────────────────
//
// Every priced version is generated from the one canonical formula
//   premium = (Avg SI × Lives × blended rate ‰) / 1000
// so the seed can never disagree with what the UI computes. Hand-written premiums drifted
// from any rate that could produce them (the old figures implied ~9‰ against cards rated
// near 1‰), which is why they are derived here instead.
//
// Only versions listed in RATE_ALLOCATIONS carry pricing — a draft that has not been sent
// for rating stays unpriced on purpose, so the UI shows the empty state for that stage.

/**
 * Blended rate (‰) per version, as an allocated rate card would carry.
 *
 * Discount is deliberately not baked in: it is a negotiation action the user applies in the
 * Negotiation tab, which starts every version at 0%. Seeding a discount here would make the
 * quotes list quote a different premium from every other screen.
 */
const RATE_ALLOCATIONS: Record<string, { permille: number; discountPct: number; pricedAt: string }> = {
  'v1-d002': { permille: 0.985, discountPct: 0, pricedAt: '2026-07-15T08:00:00Z' },
  'v1-d003': { permille: 1.020, discountPct: 0, pricedAt: '2026-07-02T08:00:00Z' },
  'v1-d004': { permille: 0.960, discountPct: 0, pricedAt: '2026-06-10T08:00:00Z' },
  'v1-d005': { permille: 1.140, discountPct: 0, pricedAt: '2026-05-20T08:00:00Z' },
  // rfq-d006 showcase — the rate tightens as the deal progresses through the stages.
  'v2-d006': { permille: 1.045, discountPct: 0, pricedAt: '2026-06-24T08:00:00Z' },
  'v3-d006': { permille: 0.990, discountPct: 0, pricedAt: '2026-06-26T08:00:00Z' },
  'v4-d006': { permille: 0.935, discountPct: 0, pricedAt: '2026-06-27T08:00:00Z' },
  'v5-d006': { permille: 1.180, discountPct: 0, pricedAt: '2026-06-28T08:00:00Z' },
};

/** Per-plan nudge off the version rate, so plans on richer covers rate slightly higher. */
const PLAN_RATE_LOADING: Record<string, number> = {
  'plan-sent-b': 0.06, 'plan-acc-b': 0.07, 'plan-fin-b': 0.08,
  'plan-show-3b': 0.07, 'plan-show-4b': 0.07,
};

/** Lives-weighted average salary across the headcount declaration. */
const BLENDED_AVG_SALARY = (() => {
  const rows = COMMON_HEADCOUNT.grades;
  const lives = rows.reduce((s, g) => s + g.lives, 0);
  const pay = rows.reduce((s, g) => s + g.lives * g.avgSalary, 0);
  return lives > 0 ? pay / lives : 0;
})();

/** The Avg SI a plan actually rates on — mirrors resolveAvgSI in @/lib/pricing/premium. */
function ratedAvgSIFor(plan: Plan, avgSalary = BLENDED_AVG_SALARY): number {
  if (plan.sumAssuredBasis === SumAssuredBasis.FLAT && plan.flatSi) return plan.flatSi;
  if (plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE && plan.salaryMultiple) {
    return Math.round(avgSalary * plan.salaryMultiple);
  }
  return Math.round(avgSalary * 3);
}

function ageOf(dob: string): number {
  return Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000));
}

function bandHas(age: number, band: string): boolean {
  const plus = band.match(/^(\d+)\+$/);
  if (plus) return age >= parseInt(plus[1]);
  const range = band.match(/^(\d+)\s*[-–]\s*(\d+)$/);
  return !!range && age >= parseInt(range[1]) && age <= parseInt(range[2]);
}

/**
 * Split a version's lives the way its group→plan allocation says, so the seeded run equals
 * what the UI computes from the same allocation. Mirrors resolveVersionGroups in the
 * version-detail store.
 */
function allocatedGroups(rfqId: string, alloc: Record<string, string>) {
  const rows = stampMembers(rfqId);
  return Object.entries(alloc).map(([key, planId]) => {
    const band = key.startsWith('age-') ? key.slice(4) : null;
    const grade = key.startsWith('grade-') ? key.slice(6) : null;
    const inGroup = key === 'all'
      ? rows
      : band
        ? rows.filter((m) => bandHas(ageOf(m.dateOfBirth), band))
        : rows.filter((m) => m.grade === (grade ?? key));
    const lives = inGroup.length;
    return {
      planId,
      lives,
      avgSalary: lives > 0 ? inGroup.reduce((s, m) => s + (m.salary ?? 0), 0) / lives : BLENDED_AVG_SALARY,
    };
  }).filter((g) => g.lives > 0);
}

const GST_PCT = 18;

function rateCardFor(
  plan: Plan,
  permille: number,
  pricedAt: string,
  input: { lives: number; totalSI: number },
): RateCardResult {
  const { lives, totalSI } = input;
  const avgSI = lives > 0 ? Math.round(totalSI / lives) : ratedAvgSIFor(plan);
  const premium = (totalSI * permille) / 1000;
  return {
    roundId: `RND-${plan.quoteVersionId}-${plan.planId}`,
    pricedAt,
    isLiveRun: true,
    card: {
      ref: plan.rateCardRef ?? 'RC-GTL-2026-V1',
      insurer: 'Anaira Life',
      productUIN: 'ANL-GTL-2026-001',
      filingYear: '2026',
      version: 'V1',
      effectiveFrom: '2026-04-01',
      effectiveTo: '2027-03-31',
      rateBasis: 'PER_MILLE_SA',
      isAllocated: true,
      grossUpFactor: 1.0,
      gstPct: GST_PCT,
      mphBlendedPermille: permille,
      allocatedAt: pricedAt,
    },
    perPlan: {
      technicalPremium: premium,
      breakEvenFloor: premium * 0.8,
      negotiatedPremium: premium,
      modelFactor: 0.9,
      feasibility: 'FEASIBLE',
      finalInclGST: premium * (1 + GST_PCT / 100),
      perLife: lives > 0 ? premium / lives : 0,
      lives,
    },
    waterfall: [],
    waterfallPickers: { ageBand: '31–40', gender: 'Male', hazardClass: 'Class I', sumAssured: avgSI },
  };
}

/** Build actuaryPricing for one RFQ from its plans and the rate allocations above. */
function buildPricingFor(rfqId: string): void {
  const rfq = rfqs[rfqId];
  if (!rfq) return;
  const byVersion: Record<string, PriceRun> = {};
  const rateCards: Record<string, Record<string, RateCardResult>> = {};

  for (const version of rfq.quoteVersions ?? []) {
    const alloc = RATE_ALLOCATIONS[version.id];
    if (!alloc) continue;
    const vPlans = plansForRfq(rfqId).filter((p) => p.quoteVersionId === version.id);
    if (vPlans.length === 0) continue;

    // Rate each allocated group at its own lives and Avg SI, then roll up per plan.
    const groupAlloc = rfq.gradeAllocations?.[version.id] ?? {};
    const groups = allocatedGroups(rfqId, groupAlloc);
    const perPlanInputs = new Map<string, { lives: number; totalSI: number }>();
    for (const g of groups) {
      const plan = vPlans.find((p) => p.planId === g.planId);
      if (!plan) continue;
      const avgSI = ratedAvgSIFor(plan, g.avgSalary);
      const prev = perPlanInputs.get(plan.planId) ?? { lives: 0, totalSI: 0 };
      perPlanInputs.set(plan.planId, { lives: prev.lives + g.lives, totalSI: prev.totalSI + avgSI * g.lives });
    }

    const cards: Record<string, RateCardResult> = {};
    const byPlan: Record<string, PlanPriceResult> = {};
    const byPlanRich: Record<string, PerPlanRichResult> = {};
    let technical = 0;
    let lives = 0;

    for (const plan of vPlans) {
      const permille = round3(alloc.permille + (PLAN_RATE_LOADING[plan.planId] ?? 0));
      // Fall back to the plan's own headcount when the allocation says nothing about it.
      const input = perPlanInputs.get(plan.planId)
        ?? { lives: plan.lives ?? 0, totalSI: ratedAvgSIFor(plan) * (plan.lives ?? 0) };
      const card = rateCardFor(plan, permille, alloc.pricedAt, input);
      cards[plan.planId] = card;

      const planLives = input.lives;
      const premium = card.perPlan.technicalPremium;
      const negotiated = premium * (1 - alloc.discountPct / 100);
      technical += premium;
      lives += planLives;

      byPlan[plan.planId] = {
        planId: plan.planId,
        premium: negotiated,
        lives: planLives,
        effectiveDiscountPct: alloc.discountPct,
      };
      byPlanRich[plan.planId] = {
        technicalPremium: premium,
        breakEvenFloor: premium * 0.8,
        negotiatedPremium: negotiated,
        modelFactor: 0.9,
        feasibility: 'FEASIBLE',
        finalInclGST: negotiated * (1 + GST_PCT / 100),
        actuaryPremium: negotiated,
        lives: planLives,
      };
    }

    const negotiatedTotal = technical * (1 - alloc.discountPct / 100);
    byVersion[version.id] = {
      technicalPremium: technical,
      breakEvenFloor: technical * 0.8,
      negotiatedPremium: negotiatedTotal,
      modelFactor: 0.9,
      feasible: true,
      finalPremiumInclGst: negotiatedTotal * (1 + GST_PCT / 100),
      perLifePremium: lives > 0 ? negotiatedTotal / lives : 0,
      lives,
      pricedAt: alloc.pricedAt,
      isLiveRun: true,
      breakEvenFactor: 0.8,
      byPlan,
      byPlanRich,
      waterfall: { pickers: { ageBand: '31–40', gender: 'Male', hazardClass: 'Class I', sumAssured: 500000 }, layers: [] },
    };
    rateCards[version.id] = cards;
  }

  rfq.actuaryPricing = { byVersion, rateCards };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

Object.keys(rfqs).forEach(buildPricingFor);

// ─── Handoff tasks ────────────────────────────────────────────────────────────

const handoffs: Record<string, HandoffTask> = {};

// ─── Documents ────────────────────────────────────────────────────────────────

const documents: Record<string, RfqDocument[]> = {};

function docsForRfq(rfqId: string): RfqDocument[] {
  return documents[rfqId] ?? [];
}

// ─── Subsidiaries ─────────────────────────────────────────────────────────────

const subsidiaries: Record<string, Subsidiary[]> = {};

function subsForRfq(rfqId: string): Subsidiary[] {
  return subsidiaries[rfqId] ?? [];
}

// ─── Locations ────────────────────────────────────────────────────────────────
// Captured separately from subsidiaries. Seeded to match how far each demo quote
// has progressed: nothing on a just-created RFQ, filled in once it has been priced.

const locations: Record<string, QuoteLocation[]> = {
  // rfq-d001 — DATA_PENDING, nothing captured yet.
  'rfq-d001': [],
  // rfq-d002 — quote generated and sent to client.
  'rfq-d002': [
    { locationId: 'loc-d002-1', city: 'Mumbai', state: 'Maharashtra' },
    { locationId: 'loc-d002-2', city: 'Pune', state: 'Maharashtra' },
  ],
  // rfq-d003 — client accepted the terms.
  'rfq-d003': [
    { locationId: 'loc-d003-1', city: 'Delhi NCR', state: 'Delhi' },
    { locationId: 'loc-d003-2', city: 'Chennai', state: 'Tamil Nadu' },
    { locationId: 'loc-d003-3', city: 'Bengaluru', state: 'Karnataka' },
  ],
  // rfq-d004 — finalized/frozen, ready for issuance.
  'rfq-d004': [
    { locationId: 'loc-d004-1', city: 'Surat', state: 'Gujarat' },
    { locationId: 'loc-d004-2', city: 'Ahmedabad', state: 'Gujarat' },
    { locationId: 'loc-d004-3', city: 'Rajkot', state: 'Gujarat' },
  ],
  // rfq-d005 — archived.
  'rfq-d005': [
    { locationId: 'loc-d005-1', city: 'Kolkata', state: 'West Bengal' },
    { locationId: 'loc-d005-2', city: 'Bhubaneswar', state: 'Odisha' },
  ],
  // rfq-d006 — showcase RFQ; mphProfile declares 3 zones, so seed 3 cities.
  'rfq-d006': [
    { locationId: 'loc-d006-1', city: 'Bengaluru', state: 'Karnataka' },
    { locationId: 'loc-d006-2', city: 'Hyderabad', state: 'Telangana' },
    { locationId: 'loc-d006-3', city: 'Pune', state: 'Maharashtra' },
  ],
};

function locationsForRfq(rfqId: string): QuoteLocation[] {
  return locations[rfqId] ?? [];
}

// ─── Deviations ───────────────────────────────────────────────────────────────

const deviations: Record<string, Deviation[]> = {};

// ─── Members ──────────────────────────────────────────────────────────────────

const members: Record<string, Member[]> = {
  'rfq-d002': stampMembers('rfq-d002'),
  'rfq-d003': stampMembers('rfq-d003'),
  'rfq-d004': stampMembers('rfq-d004'),
  'rfq-d005': stampMembers('rfq-d005'),
  'rfq-d006': stampMembers('rfq-d006'),
};

function membersForRfq(rfqId: string): Member[] {
  return members[rfqId] ?? [];
}

const claimsExp: Record<string, ClaimsExperience> = {};

function buildBundle(rfqId: string): RfqBundle {
  const base = rfqs[rfqId];
  return {
    ...base,
    plans: plansForRfq(rfqId),
    members: membersForRfq(rfqId),
    subsidiaries: subsForRfq(rfqId),
    locations: locationsForRfq(rfqId),
    documents: docsForRfq(rfqId),
    claimsExperience: claimsExp[rfqId],
    deviations: deviations[rfqId] ?? [],
  };
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export const handlers = [
  // Health
  http.get('/api/health', () => HttpResponse.json({ status: 'ok' })),

  // GET /api/proposals — passthrough to Next.js API route so the real in-memory
  // store (and the reset-demo endpoint) are the single source of truth.
  http.get('/api/proposals', () => passthrough()),
  // POST /api/proposals/reset-demo — no MSW handler; falls through to Next.js naturally.

  // GET /api/rfqs
  http.get('/api/rfqs', () => HttpResponse.json(Object.values(rfqs))),

  // POST /api/rfqs
  http.post('/api/rfqs', async ({ request }) => {
    const payload = (await request.json()) as Partial<RfqBase>;
    const rfqId = `rfq-${uid()}`;
    const timestamp = now();
    const newRfq: RfqBase = {
      rfqId,
      employerName: payload.employerName ?? 'New RFQ',
      statusStage: RfqStatus.DATA_PENDING,
      businessType: payload.businessType ?? BusinessType.NEW,
      schemeType: payload.schemeType ?? SchemeType.EMPLOYER_OBLIGATORY,
      lob: LobType.GTL,
      participationType: payload.participationType ?? ParticipationType.COMPULSORY,
      schemeUsage: payload.schemeUsage ?? SchemeUsage.EMPLOYER_EMPLOYEE,
      policyConfig: payload.policyConfig ?? {
        gracePeriodDays: 30,
        billingFrequency: 'ANNUAL',
        collectionMethod: 'NEFT',
        subsidiariesEnabled: false,
      },
      defaultPlanStructure: payload.defaultPlanStructure ?? {
        planStructure: PlanStructure.SINGLE_PLAN,
        sumAssuredBasis: SumAssuredBasis.FLAT,
        gradeMapping: false,
        pricingBasis: PricingBasis.MANUAL,
      },
      sumAssuredBasis: payload.sumAssuredBasis ?? SumAssuredBasis.FLAT,
      coverPattern: payload.coverPattern ?? CoverPattern.LEVEL,
      termBasis: payload.termBasis ?? TermBasis.POLICY_YEAR,
      livesCovered: payload.livesCovered ?? LivesCovered.MEMBER_ONLY,
      activeVersionId: undefined,
      quoteVersions: [],
      negotiationLog: [],
      gradeAllocations: {},
      actuaryPricing: { byVersion: {} },
      fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
      ...payload,
    } as RfqBase;
    // Enforce immutable identity fields after spread
    newRfq.rfqId = rfqId;
    newRfq.createdAt = timestamp;
    newRfq.updatedAt = timestamp;
    rfqs[rfqId] = newRfq;
    documents[rfqId] = [];
    return HttpResponse.json({ rfqId }, { status: 201 });
  }),

  // GET /api/rfqs/:rfqId/bundle
  http.get('/api/rfqs/:rfqId/bundle', ({ params }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    return HttpResponse.json(buildBundle(rfqId));
  }),

  // PUT /api/rfqs/:rfqId
  http.put('/api/rfqs/:rfqId', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const patch = (await request.json()) as Partial<RfqBase> & { mphProfile?: MphProfile };
    // If mphProfile is provided, derive and stamp mphAppetite server-side
    if (patch.mphProfile) {
      const p = patch.mphProfile;
      const wc = p.whiteCollarPct ?? 100;
      const lives = p.lives ?? 0;
      const zones = p.zones ?? 1;
      const hc = p.hazardClass ?? 'LOW';
      const hr = p.hazardousRoles ?? false;
      const bt = p.businessType ?? '';
      const reasons: string[] = [];
      if (hc === 'HIGH' || hc === 'SPECIAL') reasons.push('High or special hazard class');
      if (hr) reasons.push('Hazardous roles present');
      if (lives > 500) reasons.push('Lives exceed 500');
      if (zones > 5) reasons.push('More than 5 zones');
      if (bt === 'TAKEOVER') reasons.push('Takeover review required');
      if (wc < 50) reasons.push('Blue-collar majority');
      const band = lives < 100 ? 'SME' : lives <= 500 ? 'MID_CORPORATE' : 'CORPORATE';
      const cat = reasons.length > 0 ? 'Special — refer' : band === 'SME' ? 'SME · straight-through' : band === 'MID_CORPORATE' ? 'Mid-market' : 'Large group';
      const disc = reasons.length > 0 ? 0 : band === 'SME' ? 8 : band === 'MID_CORPORATE' ? 10 : 12;
      let uwBand = 'Underwriting L1';
      if (hc === 'HIGH' || hc === 'SPECIAL') uwBand = 'Underwriting L2 (senior)';
      else if (hr) uwBand = 'Actuary referral';
      else if (reasons.length === 0 && band === 'SME') uwBand = 'Sales (straight-through)';
      patch.mphAppetite = {
        category: cat,
        maxDiscountPct: disc,
        uwAuthorityBand: uwBand,
        preapprovedCardRef: rfqs[rfqId].mphAppetite?.preapprovedCardRef,
        source: 'engine-server',
        evaluatedAt: now(),
      } as MphAppetite;
    }
    rfqs[rfqId] = { ...rfqs[rfqId], ...patch, rfqId, updatedAt: now() };
    return HttpResponse.json(rfqs[rfqId]);
  }),

  // DELETE /api/rfqs/:rfqId
  http.delete('/api/rfqs/:rfqId', ({ params }) => {
    const { rfqId } = params as { rfqId: string };
    delete rfqs[rfqId];
    return new HttpResponse(null, { status: 204 });
  }),

  // POST /api/rfqs/:rfqId/issue
  http.post('/api/rfqs/:rfqId/issue', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const payload = (await request.json()) as { masterPolicyNumber: string; issuedAt: string };
    rfqs[rfqId] = {
      ...rfqs[rfqId],
      statusStage: RfqStatus.ISSUED,
      masterPolicyNumber: payload.masterPolicyNumber,
      issuedAt: payload.issuedAt,
      updatedAt: now(),
    };
    return HttpResponse.json(rfqs[rfqId]);
  }),

  // POST /api/rfqs/:rfqId/advance
  http.post('/api/rfqs/:rfqId/advance', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const { stage } = (await request.json()) as { stage: RfqStatus };
    rfqs[rfqId] = { ...rfqs[rfqId], statusStage: stage, updatedAt: now() };
    return HttpResponse.json(rfqs[rfqId]);
  }),

  // POST /api/rfqs/:rfqId/dispatch
  http.post('/api/rfqs/:rfqId/dispatch', ({ params }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    return HttpResponse.json({ success: true });
  }),

  // POST /api/rfqs/:rfqId/versions
  http.post('/api/rfqs/:rfqId/versions', ({ params }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const versions = rfqs[rfqId].quoteVersions ?? [];
    const nextNo = Math.max(...versions.map((v) => v.versionNo), 0) + 1;
    const newVersion = {
      id: `v${nextNo}-${rfqId}`,
      versionNo: nextNo,
      name: `Version ${nextNo}`,
      status: VersionStatus.DRAFT,
      createdAt: now(),
    };
    rfqs[rfqId] = {
      ...rfqs[rfqId],
      quoteVersions: [...versions, newVersion],
      updatedAt: now(),
    };
    return HttpResponse.json(newVersion, { status: 201 });
  }),

  // POST /api/rfqs/:rfqId/documents
  http.post('/api/rfqs/:rfqId/documents', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const payload = (await request.json()) as Omit<RfqDocument, 'documentId' | 'rfqId' | 'uploadedAt'>;
    const doc: RfqDocument = {
      ...payload,
      documentId: `doc-${uid()}`,
      rfqId,
      uploadedAt: now(),
    };
    if (!documents[rfqId]) documents[rfqId] = [];
    documents[rfqId].push(doc);
    return HttpResponse.json(doc, { status: 201 });
  }),

  // DELETE /api/rfqs/:rfqId/documents/:documentId
  http.delete('/api/rfqs/:rfqId/documents/:documentId', ({ params }) => {
    const { rfqId, documentId } = params as { rfqId: string; documentId: string };
    if (documents[rfqId]) {
      documents[rfqId] = documents[rfqId].filter((d) => d.documentId !== documentId);
    }
    return new HttpResponse(null, { status: 204 });
  }),

  // GET /api/rfqs/:rfqId/plans  — filtered by ?versionId
  http.get('/api/rfqs/:rfqId/plans', ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const url = new URL(request.url);
    const versionId = url.searchParams.get('versionId');
    const result = plansForRfq(rfqId).filter((p) => !versionId || p.quoteVersionId === versionId);
    return HttpResponse.json(result);
  }),

  // POST /api/rfqs/:rfqId/plans
  http.post('/api/rfqs/:rfqId/plans', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const payload = (await request.json()) as Partial<Plan>;
    const planId = `plan-${uid()}`;
    const plan: Plan = {
      planId,
      rfqId,
      quoteVersionId: payload.quoteVersionId ?? rfqs[rfqId].activeVersionId,
      name: payload.name ?? 'New Plan',
      sumAssuredBasis: payload.sumAssuredBasis ?? rfqs[rfqId].sumAssuredBasis,
      coverPattern: payload.coverPattern ?? rfqs[rfqId].coverPattern,
      benefits: payload.benefits ?? [],
      excludedClauses: payload.excludedClauses ?? [],
      handoffStatus: PlanHandoffStatus.DRAFT,
      completeness: 0,
      ...payload,
    } as Plan;
    // Enforce immutable identity fields after spread
    plan.planId = planId;
    plan.rfqId = rfqId;
    plans[planId] = plan;
    return HttpResponse.json(plan, { status: 201 });
  }),

  // PUT /api/rfqs/:rfqId/plans/:planId
  http.put('/api/rfqs/:rfqId/plans/:planId', async ({ params, request }) => {
    const { planId } = params as { rfqId: string; planId: string };
    if (!plans[planId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const patch = (await request.json()) as Partial<Plan>;
    plans[planId] = { ...plans[planId], ...patch, planId };
    return HttpResponse.json(plans[planId]);
  }),

  // DELETE /api/rfqs/:rfqId/plans/:planId
  http.delete('/api/rfqs/:rfqId/plans/:planId', ({ params }) => {
    const { planId } = params as { rfqId: string; planId: string };
    delete plans[planId];
    return new HttpResponse(null, { status: 204 });
  }),

  // GET /api/handoffs
  http.get('/api/handoffs', () => HttpResponse.json(Object.values(handoffs))),

  // POST /api/handoffs
  http.post('/api/handoffs', async ({ request }) => {
    const task = (await request.json()) as HandoffTask;
    const taskId = task.taskId || `task-${uid()}`;
    handoffs[taskId] = { ...task, taskId };
    return HttpResponse.json(handoffs[taskId], { status: 201 });
  }),

  // DELETE /api/handoffs/:taskId
  http.delete('/api/handoffs/:taskId', ({ params }) => {
    const { taskId } = params as { taskId: string };
    delete handoffs[taskId];
    return new HttpResponse(null, { status: 204 });
  }),

  // POST /api/rfqs/:rfqId/pricing-macro
  http.post('/api/rfqs/:rfqId/pricing-macro', ({ params }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const csv = `rfqId,version,premium\n${rfqId},v1,0\n`;
    return new HttpResponse(csv, {
      status: 200,
      headers: { 'Content-Type': 'text/csv' },
    });
  }),

  // POST /api/rfqs/:rfqId/members
  http.post('/api/rfqs/:rfqId/members', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const body = (await request.json()) as Partial<Member>;
    const memberNumber = `MBR-${uid()}`;
    const member: Member = {
      memberNumber,
      rfqId,
      name: body.name ?? 'Unknown',
      dateOfBirth: body.dateOfBirth ?? '',
      gender: body.gender ?? 'M',
      grade: body.grade ?? '',
      salary: body.salary ?? 0,
      sumAssured: body.sumAssured ?? 0,
      coverages: [],
    };
    if (!members[rfqId]) members[rfqId] = [];
    members[rfqId].push(member);
    rfqs[rfqId].updatedAt = now();
    // Update censusSummary lives count
    rfqs[rfqId].censusSummary = {
      ...rfqs[rfqId].censusSummary,
      totalLives: members[rfqId].length,
      quality: rfqs[rfqId].censusSummary?.quality ?? { trafficLight: CensusQuality.A },
    } as CensusSummary;
    return HttpResponse.json(member, { status: 201 });
  }),

  // PUT /api/rfqs/:rfqId/members/:memberNumber
  http.put('/api/rfqs/:rfqId/members/:memberNumber', async ({ params, request }) => {
    const { rfqId, memberNumber } = params as { rfqId: string; memberNumber: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const arr = members[rfqId] ?? [];
    const idx = arr.findIndex((m) => m.memberNumber === memberNumber);
    if (idx === -1) return HttpResponse.json({ error: 'Member not found' }, { status: 404 });
    const patch = (await request.json()) as Partial<Member>;
    arr[idx] = { ...arr[idx], ...patch, memberNumber, rfqId };
    rfqs[rfqId].updatedAt = now();
    return HttpResponse.json(arr[idx]);
  }),

  // PUT /api/rfqs/:rfqId/census-summary  — update quality summary
  http.put('/api/rfqs/:rfqId/census-summary', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const patch = (await request.json()) as Partial<CensusSummary>;
    rfqs[rfqId].censusSummary = { ...rfqs[rfqId].censusSummary, ...patch } as CensusSummary;
    rfqs[rfqId].updatedAt = now();
    return HttpResponse.json(rfqs[rfqId].censusSummary);
  }),

  // PUT /api/rfqs/:rfqId/claims-experience
  http.put('/api/rfqs/:rfqId/claims-experience', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const patch = (await request.json()) as Partial<ClaimsExperience>;
    const existing = claimsExp[rfqId] ?? { rfqId, years: [], largeLosses: [] };
    claimsExp[rfqId] = { ...existing, ...patch, rfqId };
    rfqs[rfqId].updatedAt = now();
    return HttpResponse.json(claimsExp[rfqId]);
  }),

  // POST /api/rfqs/:rfqId/members/bulk  — bulk import
  http.post('/api/rfqs/:rfqId/members/bulk', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const body = (await request.json()) as { members: Partial<Member>[] };
    const imported: Member[] = (body.members ?? []).map((m) => ({
      memberNumber: `MBR-${uid()}`,
      rfqId,
      name: m.name ?? 'Unknown',
      dateOfBirth: m.dateOfBirth ?? '',
      gender: m.gender ?? 'M',
      grade: m.grade ?? '',
      location: m.location ?? '',
      salary: m.salary ?? 0,
      sumAssured: m.sumAssured ?? 0,
      coverages: [],
    }));
    if (!members[rfqId]) members[rfqId] = [];
    members[rfqId].push(...imported);
    rfqs[rfqId].updatedAt = now();
    rfqs[rfqId].censusSummary = {
      totalLives: members[rfqId].length,
      quality: { trafficLight: CensusQuality.A },
    };
    return HttpResponse.json({ imported: imported.length }, { status: 201 });
  }),

  // POST /api/rfqs/_reset  — dev only: wipe in-memory store back to seed data
  http.post('/api/rfqs/_reset', () => {
    // Clear all collections completely (seed data is now empty)
    for (const key of Object.keys(rfqs)) delete rfqs[key];
    for (const key of Object.keys(plans)) delete plans[key];
    for (const key of Object.keys(documents)) delete documents[key];
    for (const key of Object.keys(handoffs)) delete handoffs[key];
    for (const key of Object.keys(deviations)) delete deviations[key];
    for (const key of Object.keys(subsidiaries)) delete subsidiaries[key];
    for (const key of Object.keys(locations)) delete locations[key];
    for (const key of Object.keys(members)) delete members[key];
    for (const key of Object.keys(claimsExp)) delete claimsExp[key];
    return HttpResponse.json({ reset: true });
  }),

  // POST /api/rfqs/:rfqId/subsidiaries
  http.post('/api/rfqs/:rfqId/subsidiaries', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const body = (await request.json()) as Partial<Subsidiary>;
    const sub: Subsidiary = {
      subsidiaryId: `sub-${uid()}`,
      rfqId,
      code: (body.code ?? 'NEW').toUpperCase(),
      name: body.name ?? 'Unnamed',
      locationMapping: body.locationMapping,
      billingSplitRule: body.billingSplitRule ?? 'HEADCOUNT',
      startDate: body.startDate ?? new Date().toISOString().split('T')[0],
      endDate: body.endDate ?? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      status: body.status ?? 'ACTIVE',
    };
    if (!subsidiaries[rfqId]) subsidiaries[rfqId] = [];
    subsidiaries[rfqId].push(sub);
    rfqs[rfqId].updatedAt = now();
    return HttpResponse.json(sub, { status: 201 });
  }),

  // PUT /api/rfqs/:rfqId/subsidiaries/:subsidiaryId
  http.put('/api/rfqs/:rfqId/subsidiaries/:subsidiaryId', async ({ params, request }) => {
    const { rfqId, subsidiaryId } = params as { rfqId: string; subsidiaryId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const arr = subsidiaries[rfqId] ?? [];
    const idx = arr.findIndex((s) => s.subsidiaryId === subsidiaryId);
    if (idx === -1) return HttpResponse.json({ error: 'Subsidiary not found' }, { status: 404 });
    const patch = (await request.json()) as Partial<Subsidiary>;
    arr[idx] = { ...arr[idx], ...patch, subsidiaryId, rfqId };
    rfqs[rfqId].updatedAt = now();
    return HttpResponse.json(arr[idx]);
  }),

  // DELETE /api/rfqs/:rfqId/subsidiaries/:subsidiaryId
  http.delete('/api/rfqs/:rfqId/subsidiaries/:subsidiaryId', ({ params }) => {
    const { rfqId, subsidiaryId } = params as { rfqId: string; subsidiaryId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const arr = subsidiaries[rfqId] ?? [];
    const idx = arr.findIndex((s) => s.subsidiaryId === subsidiaryId);
    if (idx === -1) return HttpResponse.json({ error: 'Subsidiary not found' }, { status: 404 });
    arr.splice(idx, 1);
    rfqs[rfqId].updatedAt = now();
    return new HttpResponse(null, { status: 204 });
  }),

  // ─── Clause library ────────────────────────────────────────────────────────

  // GET /api/library/clauses?bucket=&riders=
  http.get('/api/library/clauses', ({ request }) => {
    const url = new URL(request.url);
    const bucket = url.searchParams.get('bucket');
    const includeRiders = url.searchParams.get('riders') === 'true';
    let items = CLAUSE_LIBRARY;
    if (bucket) items = items.filter((c) => c.bucket === bucket || (includeRiders && c.isRider));
    return HttpResponse.json(items);
  }),

  // ─── Rate cards ────────────────────────────────────────────────────────────

  // GET /api/rate-cards?productCode=
  http.get('/api/rate-cards', ({ request }) => {
    const url = new URL(request.url);
    const code = url.searchParams.get('productCode');
    return HttpResponse.json(code ? PLAN_RATE_CARDS.filter((rc) => rc.productCode === code) : PLAN_RATE_CARDS);
  }),

  // ─── FCL schedule ──────────────────────────────────────────────────────────

  // GET /api/fcl-schedule?pattern=
  http.get('/api/fcl-schedule', ({ request }) => {
    const url = new URL(request.url);
    const pattern = url.searchParams.get('pattern') as keyof typeof FCL_LIMIT_SCHEDULE | null;
    if (pattern && FCL_LIMIT_SCHEDULE[pattern]) return HttpResponse.json(FCL_LIMIT_SCHEDULE[pattern]);
    return HttpResponse.json(FCL_LIMIT_SCHEDULE);
  }),

  // ─── Deviations ────────────────────────────────────────────────────────────

  // GET /api/rfqs/:rfqId/deviations
  http.get('/api/rfqs/:rfqId/deviations', ({ params }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    return HttpResponse.json(deviations[rfqId] ?? []);
  }),

  // POST /api/rfqs/:rfqId/deviations — create or update by id
  http.post('/api/rfqs/:rfqId/deviations', async ({ params, request }) => {
    const { rfqId } = params as { rfqId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const payload = (await request.json()) as Omit<Deviation, 'createdAt' | 'updatedAt'>;
    const timestamp = now();
    if (!deviations[rfqId]) deviations[rfqId] = [];
    const existing = deviations[rfqId].find((d) => d.id === payload.id);
    if (existing) {
      Object.assign(existing, { ...payload, updatedAt: timestamp });
      return HttpResponse.json(existing);
    }
    const deviation: Deviation = {
      ...payload,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    deviations[rfqId].push(deviation);
    return HttpResponse.json(deviation, { status: 201 });
  }),

  // PUT /api/rfqs/:rfqId/deviations/:deviationId — update approval stage
  http.put('/api/rfqs/:rfqId/deviations/:deviationId', async ({ params, request }) => {
    const { rfqId, deviationId } = params as { rfqId: string; deviationId: string };
    if (!rfqs[rfqId]) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    const arr = deviations[rfqId] ?? [];
    const dev = arr.find((d) => d.id === deviationId);
    if (!dev) return HttpResponse.json({ error: 'Deviation not found' }, { status: 404 });
    const { stage, note, by } = (await request.json()) as { stage: DeviationApprovalStage; note: string; by?: string };
    const histEntry: DeviationHistoryEntry = {
      stage,
      by: by ?? 'system',
      at: now(),
      note,
    };
    dev.approvalStage = stage;
    dev.approvalHistory = [...(dev.approvalHistory ?? []), histEntry];
    dev.updatedAt = now();
    return HttpResponse.json(dev);
  }),
];
