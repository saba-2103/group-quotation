import { http, HttpResponse, passthrough } from 'msw';
import type {
  RfqBase,
  RfqBundle,
  Plan,
  Document as RfqDocument,
  HandoffTask,
  Subsidiary,
  Member,
  CensusSummary,
  ClaimsExperience,
  Deviation,
  DeviationHistoryEntry,
  MphProfile,
  MphAppetite,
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

const rfqs: Record<string, RfqBase> = {
  // ── Atlas Infrastructure Ltd — all 12 version statuses ────────────────────
  'rfq-d001': {
    rfqId: 'rfq-d001',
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
    quoteSegment: QuoteSegment.LARGE,
    effectiveDate: '2026-10-01',
    salesOwner: { userId: 'sales-atlas-001', name: 'Ritika Sharma' },
    servicingRmName: 'Amit Verma',
    productName: 'GTL_EE',
    policyTerm: '1 year',
    riskTermClassification: 'GTL',
    policyConfig: { gracePeriodDays: 30, billingFrequency: 'ANNUAL', collectionMethod: 'NEFT', subsidiariesEnabled: false },
    defaultPlanStructure: { planStructure: PlanStructure.MULTI_PLAN, sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, gradeMapping: true, defaultPlanCount: 2, pricingBasis: PricingBasis.BLEND },
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    termBasis: TermBasis.POLICY_YEAR,
    livesCovered: LivesCovered.MEMBER_ONLY,
    activeVersionId: 'v11-d001',
    mphAppetite: { category: 'Large Corporate', maxDiscountPct: 12, uwAuthorityBand: 'SALES_L3', preapprovedCardRef: 'APP-2026-GTL-LC-001', source: 'engine-server' as const, evaluatedAt: '2026-06-01T09:00:00Z' },
    mphProfile: {
      industry: 'Real Estate & Construction',
      lives: 956,
      whiteCollarPct: 70,
      blueCollarPct: 30,
      zones: 3,
      hazardClass: 'LOW' as const,
      hazardousRoles: false,
      businessType: 'NEW',
      segmentBand: 'CORPORATE' as const,
    },
    quoteVersions: [
      { id: 'v1-d001',  versionNo: 1,  name: 'Single Plan — Flat ₹10L SA',      note: 'Flat sum assured for all 956 members. Entry-level scope for initial client discussion.',                              status: VersionStatus.DRAFT,             createdAt: '2026-06-22T09:00:00Z' },
      { id: 'v2-d001',  versionNo: 2,  name: 'Salary Multiple — 2× CTC',         note: 'Switched to salary-linked cover at 2× CTC. Clean grade census required before progressing.',                             status: VersionStatus.WITHDRAWN,         createdAt: '2026-06-24T10:00:00Z' },
      { id: 'v3-d001',  versionNo: 3,  name: 'Grade-Mapped — 3 Tiers',           note: 'Three-tier structure: Staff 2×, Manager 3×, Director 5×. Machinery exposure flagged for specialist review.',            status: VersionStatus.UW_REFERRED,       createdAt: '2026-06-26T11:00:00Z' },
      { id: 'v4-d001',  versionNo: 4,  name: 'Enhanced Cover — Senior Uplift',   note: 'Retained grade mapping. Added 20% SA uplift for grades G6+. Specialist queries resolved.',                              status: VersionStatus.EVALUATED,         createdAt: '2026-06-27T09:00:00Z' },
      { id: 'v5-d001',  versionNo: 5,  name: 'Blended Pricing — 2-Plan Split',   note: 'Restructured into two plans aligned to broker coverage brackets. Pricing basis changed to blended experience.',         status: VersionStatus.PRICING_REQUESTED, createdAt: '2026-06-28T14:00:00Z' },
      { id: 'v6-d001',  versionNo: 6,  name: 'Class I Rate — 10% Loading',       note: 'Technical rate at Class I hazard with 10% machinery loading. Break-even floor ₹62.4L.',                                 status: VersionStatus.RATED,             createdAt: '2026-05-18T09:00:00Z' },
      { id: 'v7-d001',  versionNo: 7,  name: 'Discounted Submission — 10% Off',  note: '10% discount applied off technical rate. Submitted to senior management for sign-off.',                                  status: VersionStatus.SUBMITTED,         createdAt: '2026-06-29T10:00:00Z' },
      { id: 'v8-d001',  versionNo: 8,  name: 'Broker-Aligned Terms',             note: 'FCL pattern adjusted to OVERALL per Aon treaty preference. Gross-up factor revised to 1.42.',                           status: VersionStatus.SHARED,            createdAt: '2026-06-01T11:00:00Z' },
      { id: 'v9-d001',  versionNo: 9,  name: 'CFO Pack — Per-Life Premium',      note: 'Simplified board presentation. Premium restated as ₹8,670 per life p.a. incl. GST.',                                   status: VersionStatus.SENT_TO_CLIENT,    createdAt: '2026-06-08T09:00:00Z' },
      { id: 'v10-d001', versionNo: 10, name: 'Board-Accepted — ₹82.8L Annual',   note: 'Atlas board confirmed acceptance at 10% discount. Annual premium ₹82.8L incl. GST.',                                    status: VersionStatus.SELECTED,          createdAt: '2026-06-15T14:00:00Z' },
      { id: 'v11-d001', versionNo: 11, name: 'Final Terms — 956 Lives, 2 Plans', note: 'Grade allocations confirmed. Two plans: Staff/Senior and Manager/Director. Ready for policy issuance.',                 status: VersionStatus.FROZEN,            createdAt: '2026-06-20T09:00:00Z' },
      { id: 'v12-d001', versionNo: 12, name: 'Alternate — Per-Grade Flat SA',    note: 'Flat SA alternative explored in parallel. Discarded in favour of the salary-multiple structure.',                        status: VersionStatus.ARCHIVED,          createdAt: '2026-06-22T10:00:00Z' },
    ],
    negotiationLog: [],
    gradeAllocations: {
      'v11-d001': {
        STAFF:    'plan-d001-a',
        SENIOR:   'plan-d001-a',
        MANAGER:  'plan-d001-b',
        DIRECTOR: 'plan-d001-b',
      },
    },
    actuaryPricing: {
      byVersion: {
        'v6-d001': {
          technicalPremium: 8500000, breakEvenFloor: 6800000, negotiatedPremium: 7650000,
          modelFactor: 0.90, feasible: true, finalPremiumInclGst: 9027000,
          perLifePremium: 9450, lives: 956, pricedAt: '2026-05-17T08:00:00Z',
          isLiveRun: true, breakEvenFactor: 0.80,
          byPlan: {
            'plan-d006-a': { planId: 'plan-d006-a', premium: 5055000, lives: 620, effectiveDiscountPct: 0 },
            'plan-d006-b': { planId: 'plan-d006-b', premium: 3972000, lives: 336, effectiveDiscountPct: 0 },
          },
          byPlanRich: {
            'plan-d006-a': { technicalPremium: 5100000, breakEvenFloor: 4080000, negotiatedPremium: 5100000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 6018000, actuaryPremium: 5100000, lives: 620 },
            'plan-d006-b': { technicalPremium: 3400000, breakEvenFloor: 2720000, negotiatedPremium: 3400000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 4012000, actuaryPremium: 3400000, lives: 336 },
          },
          waterfall: { pickers: { ageBand: '31–40', gender: 'Male', hazardClass: 'Class I', sumAssured: 500000 }, layers: [] },
        },
        // V7–V10: same plans, 10% discount negotiated, same final premium as V11
        'v7-d001': {
          technicalPremium: 7800000, breakEvenFloor: 6240000, negotiatedPremium: 7020000,
          modelFactor: 0.90, feasible: true, finalPremiumInclGst: 8283600,
          perLifePremium: 8670, lives: 956, pricedAt: '2026-05-17T08:00:00Z',
          isLiveRun: false, breakEvenFactor: 0.80,
          byPlan: {
            'plan-d007-a': { planId: 'plan-d007-a', premium: 4620000, lives: 620, effectiveDiscountPct: 10 },
            'plan-d007-b': { planId: 'plan-d007-b', premium: 2663600, lives: 336, effectiveDiscountPct: 10 },
          },
          byPlanRich: {
            'plan-d007-a': { technicalPremium: 4620000, breakEvenFloor: 3696000, negotiatedPremium: 4158000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 4906440, actuaryPremium: 4158000, lives: 620 },
            'plan-d007-b': { technicalPremium: 3180000, breakEvenFloor: 2544000, negotiatedPremium: 2862000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 3377160, actuaryPremium: 2862000, lives: 336 },
          },
          waterfall: { pickers: { ageBand: '31–40', gender: 'Male', hazardClass: 'Class I', sumAssured: 600000 }, layers: [] },
        },
        'v8-d001': {
          technicalPremium: 7800000, breakEvenFloor: 6240000, negotiatedPremium: 7020000,
          modelFactor: 0.90, feasible: true, finalPremiumInclGst: 8283600,
          perLifePremium: 8670, lives: 956, pricedAt: '2026-05-17T08:00:00Z',
          isLiveRun: false, breakEvenFactor: 0.80,
          byPlan: {
            'plan-d008-a': { planId: 'plan-d008-a', premium: 4620000, lives: 620, effectiveDiscountPct: 10 },
            'plan-d008-b': { planId: 'plan-d008-b', premium: 2663600, lives: 336, effectiveDiscountPct: 10 },
          },
          byPlanRich: {
            'plan-d008-a': { technicalPremium: 4620000, breakEvenFloor: 3696000, negotiatedPremium: 4158000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 4906440, actuaryPremium: 4158000, lives: 620 },
            'plan-d008-b': { technicalPremium: 3180000, breakEvenFloor: 2544000, negotiatedPremium: 2862000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 3377160, actuaryPremium: 2862000, lives: 336 },
          },
          waterfall: { pickers: { ageBand: '31–40', gender: 'Male', hazardClass: 'Class I', sumAssured: 600000 }, layers: [] },
        },
        'v9-d001': {
          technicalPremium: 7800000, breakEvenFloor: 6240000, negotiatedPremium: 7020000,
          modelFactor: 0.90, feasible: true, finalPremiumInclGst: 8283600,
          perLifePremium: 8670, lives: 956, pricedAt: '2026-05-17T08:00:00Z',
          isLiveRun: false, breakEvenFactor: 0.80,
          byPlan: {
            'plan-d009-a': { planId: 'plan-d009-a', premium: 4620000, lives: 620, effectiveDiscountPct: 10 },
            'plan-d009-b': { planId: 'plan-d009-b', premium: 2663600, lives: 336, effectiveDiscountPct: 10 },
          },
          byPlanRich: {
            'plan-d009-a': { technicalPremium: 4620000, breakEvenFloor: 3696000, negotiatedPremium: 4158000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 4906440, actuaryPremium: 4158000, lives: 620 },
            'plan-d009-b': { technicalPremium: 3180000, breakEvenFloor: 2544000, negotiatedPremium: 2862000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 3377160, actuaryPremium: 2862000, lives: 336 },
          },
          waterfall: { pickers: { ageBand: '31–40', gender: 'Male', hazardClass: 'Class I', sumAssured: 600000 }, layers: [] },
        },
        'v10-d001': {
          technicalPremium: 7800000, breakEvenFloor: 6240000, negotiatedPremium: 7020000,
          modelFactor: 0.90, feasible: true, finalPremiumInclGst: 8283600,
          perLifePremium: 8670, lives: 956, pricedAt: '2026-05-17T08:00:00Z',
          isLiveRun: false, breakEvenFactor: 0.80,
          byPlan: {
            'plan-d010-a': { planId: 'plan-d010-a', premium: 4620000, lives: 620, effectiveDiscountPct: 10 },
            'plan-d010-b': { planId: 'plan-d010-b', premium: 2663600, lives: 336, effectiveDiscountPct: 10 },
          },
          byPlanRich: {
            'plan-d010-a': { technicalPremium: 4620000, breakEvenFloor: 3696000, negotiatedPremium: 4158000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 4906440, actuaryPremium: 4158000, lives: 620 },
            'plan-d010-b': { technicalPremium: 3180000, breakEvenFloor: 2544000, negotiatedPremium: 2862000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 3377160, actuaryPremium: 2862000, lives: 336 },
          },
          waterfall: { pickers: { ageBand: '31–40', gender: 'Male', hazardClass: 'Class I', sumAssured: 600000 }, layers: [] },
        },
        'v11-d001': {
          technicalPremium: 7800000, breakEvenFloor: 6240000, negotiatedPremium: 7020000,
          modelFactor: 0.90, feasible: true, finalPremiumInclGst: 8283600,
          perLifePremium: 8670, lives: 956, pricedAt: '2026-06-19T08:00:00Z',
          isLiveRun: true, breakEvenFactor: 0.80,
          byPlan: {
            'plan-d001-a': { planId: 'plan-d001-a', premium: 4620000, lives: 620, effectiveDiscountPct: 10 },
            'plan-d001-b': { planId: 'plan-d001-b', premium: 2663600, lives: 336, effectiveDiscountPct: 10 },
          },
          byPlanRich: {
            'plan-d001-a': { technicalPremium: 4620000, breakEvenFloor: 3696000, negotiatedPremium: 4158000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 4906440, actuaryPremium: 4158000, lives: 620 },
            'plan-d001-b': { technicalPremium: 3180000, breakEvenFloor: 2544000, negotiatedPremium: 2862000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 3377160, actuaryPremium: 2862000, lives: 336 },
          },
          waterfall: { pickers: { ageBand: '31–40', gender: 'Male', hazardClass: 'Class I', sumAssured: 600000 }, layers: [] },
        },
      },
    },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: undefined,
    headcountData: {
      totalLives: 956,
      grades: [
        { grade: 'STAFF',    lives: 380, avgSalary: 450000,  avgSumAssured: 1350000  },
        { grade: 'SENIOR',   lives: 240, avgSalary: 800000,  avgSumAssured: 2400000  },
        { grade: 'MANAGER',  lives: 220, avgSalary: 1500000, avgSumAssured: 7500000  },
        { grade: 'DIRECTOR', lives: 116, avgSalary: 3000000, avgSumAssured: 15000000 },
      ],
    },
    createdAt: '2026-06-22T09:00:00Z',
    updatedAt: '2026-06-20T09:00:00Z',
  } as RfqBase,

  // ── Meridian Pharma India Ltd — UW STP, pricing required (manual actuary) ────
  'rfq-d002': {
    rfqId: 'rfq-d002',
    employerName: 'Meridian Pharma India Ltd',
    industry: 'Pharma & Healthcare',
    statusStage: RfqStatus.PRICING_REQUESTED,
    businessType: BusinessType.NEW,
    schemeType: SchemeType.EMPLOYER_OBLIGATORY,
    lob: LobType.GTL,
    participationType: ParticipationType.COMPULSORY,
    schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE,
    intermediaryType: IntermediaryType.BROKER,
    brokerName: 'Marsh India Insurance Brokers',
    intermediaryCode: 'BRK-312',
    quoteSegment: QuoteSegment.MEDIUM,
    effectiveDate: '2026-10-01',
    policyConfig: { gracePeriodDays: 30, billingFrequency: 'ANNUAL', collectionMethod: 'NEFT', subsidiariesEnabled: false },
    defaultPlanStructure: { planStructure: PlanStructure.MULTI_PLAN, sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, gradeMapping: true, defaultPlanCount: 2, pricingBasis: PricingBasis.MANUAL },
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    termBasis: TermBasis.POLICY_YEAR,
    livesCovered: LivesCovered.MEMBER_ONLY,
    activeVersionId: 'v1-d002',
    mphAppetite: { category: 'Mid-market', maxDiscountPct: 10, uwAuthorityBand: 'Sales (straight-through)', source: 'engine-server' as const, evaluatedAt: '2026-06-28T09:00:00Z' },
    mphProfile: {
      industry: 'Pharma & Healthcare',
      lives: 312,
      whiteCollarPct: 90,
      blueCollarPct: 10,
      zones: 2,
      hazardClass: 'LOW' as const,
      hazardousRoles: false,
      businessType: 'NEW',
      segmentBand: 'MID_CORPORATE' as const,
    },
    quoteVersions: [
      { id: 'v1-d002', versionNo: 1, name: 'Grade-Split — 2 Plans (STP)', note: 'Two-tier grade structure. All plans within FCL — STP cleared. Awaiting actuary manual pricing run.', status: VersionStatus.PRICING_REQUESTED, createdAt: '2026-06-28T09:00:00Z' },
    ],
    negotiationLog: [],
    gradeAllocations: {
      'v1-d002': {
        STAFF:   'plan-r2-a',
        MANAGER: 'plan-r2-b',
      },
    },
    actuaryPricing: { byVersion: {} },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: undefined,
    headcountData: {
      totalLives: 312,
      grades: [
        { grade: 'STAFF',   lives: 210, avgSalary: 520000,  avgSumAssured: 1560000 },
        { grade: 'MANAGER', lives: 102, avgSalary: 1200000, avgSumAssured: 4800000 },
      ],
    },
    createdAt: '2026-06-28T09:00:00Z',
    updatedAt: '2026-07-01T09:00:00Z',
  } as RfqBase,

  // ── Pinnacle Freight Corp — UW Non-STP (Full UW), pricing required (manual) ──
  'rfq-d003': {
    rfqId: 'rfq-d003',
    employerName: 'Pinnacle Freight Corp',
    industry: 'Logistics & Transport',
    statusStage: RfqStatus.PRICING_REQUESTED,
    businessType: BusinessType.NEW,
    schemeType: SchemeType.EMPLOYER_OBLIGATORY,
    lob: LobType.GTL,
    participationType: ParticipationType.COMPULSORY,
    schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE,
    intermediaryType: IntermediaryType.BROKER,
    brokerName: 'Willis Towers Watson India',
    intermediaryCode: 'BRK-445',
    quoteSegment: QuoteSegment.MEDIUM,
    effectiveDate: '2026-11-01',
    policyConfig: { gracePeriodDays: 30, billingFrequency: 'ANNUAL', collectionMethod: 'NEFT', subsidiariesEnabled: false },
    defaultPlanStructure: { planStructure: PlanStructure.MULTI_PLAN, sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, gradeMapping: true, defaultPlanCount: 2, pricingBasis: PricingBasis.MANUAL },
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    termBasis: TermBasis.POLICY_YEAR,
    livesCovered: LivesCovered.MEMBER_ONLY,
    activeVersionId: 'v1-d003',
    mphAppetite: { category: 'Mid-market', maxDiscountPct: 10, uwAuthorityBand: 'Underwriting L2 (senior)', source: 'engine-server' as const, evaluatedAt: '2026-06-25T10:00:00Z' },
    mphProfile: {
      industry: 'Logistics & Transport',
      lives: 485,
      whiteCollarPct: 25,
      blueCollarPct: 75,
      zones: 4,
      hazardClass: 'HIGH' as const,
      hazardousRoles: true,
      businessType: 'NEW',
      segmentBand: 'MID_CORPORATE' as const,
    },
    quoteVersions: [
      { id: 'v1-d003', versionNo: 1, name: 'Grade-Split — 2 Plans (Full UW)', note: 'Elevated hazard — driver & warehouse operations. Full UW review completed. Awaiting actuary manual pricing.', status: VersionStatus.PRICING_REQUESTED, createdAt: '2026-06-25T10:00:00Z' },
    ],
    negotiationLog: [],
    gradeAllocations: {
      'v1-d003': {
        OPERATIONS: 'plan-r3-a',
        SUPERVISOR: 'plan-r3-b',
      },
    },
    actuaryPricing: { byVersion: {} },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: undefined,
    headcountData: {
      totalLives: 485,
      grades: [
        { grade: 'OPERATIONS', lives: 340, avgSalary: 380000, avgSumAssured: 760000  },
        { grade: 'SUPERVISOR', lives: 145, avgSalary: 720000, avgSumAssured: 2160000 },
      ],
    },
    createdAt: '2026-06-25T10:00:00Z',
    updatedAt: '2026-07-01T08:00:00Z',
  } as RfqBase,

  // ── Novus Retail Pvt Ltd — freshly created, wizard fields only ────────────
  'rfq-d004': {
    rfqId: 'rfq-d004',
    employerName: 'Novus Retail Pvt Ltd',
    industry: undefined,
    statusStage: RfqStatus.DATA_PENDING,
    businessType: BusinessType.NEW,
    schemeType: undefined,
    lob: LobType.GTL,
    participationType: undefined,
    schemeUsage: undefined,
    brokerName: undefined,
    quoteSegment: undefined,
    effectiveDate: undefined,
    policyConfig: { gracePeriodDays: 30, billingFrequency: 'ANNUAL', collectionMethod: 'DIRECT', subsidiariesEnabled: false },
    defaultPlanStructure: { planStructure: PlanStructure.SINGLE_PLAN, sumAssuredBasis: SumAssuredBasis.FLAT, gradeMapping: false, defaultPlanCount: 1, pricingBasis: PricingBasis.BLEND },
    sumAssuredBasis: undefined,
    coverPattern: undefined,
    termBasis: undefined,
    livesCovered: undefined,
    activeVersionId: undefined,
    mphAppetite: undefined,
    mphProfile: undefined,
    quoteVersions: [
      { id: 'v1-d004', versionNo: 1, name: 'Version 1', status: VersionStatus.DRAFT, createdAt: '2026-07-01T08:00:00Z' },
    ],
    negotiationLog: [],
    gradeAllocations: {},
    actuaryPricing: { byVersion: {} },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: undefined,
    headcountData: undefined,
    createdAt: '2026-07-01T08:00:00Z',
    updatedAt: '2026-07-01T08:00:00Z',
  } as RfqBase,

  // ── Vertex Steelworks Pvt Ltd — 1 version, FROZEN, moved to proposals ────────────────────────
  // Path: UW required (Full UW) → UW approved with conditions;
  //       Actuary R1 returned → Actuary R2 approved. Version frozen & moved to proposal PRO-2026-0118.
  'rfq-d005': {
    rfqId: 'rfq-d005',
    employerName: 'Vertex Steelworks Pvt Ltd',
    industry: 'Manufacturing',
    statusStage: RfqStatus.FINAL,
    businessType: BusinessType.NEW,
    schemeType: SchemeType.EMPLOYER_OBLIGATORY,
    lob: LobType.GTL,
    participationType: ParticipationType.COMPULSORY,
    schemeUsage: SchemeUsage.EMPLOYER_EMPLOYEE,
    intermediaryType: IntermediaryType.BROKER,
    brokerName: 'Marsh India Insurance Brokers',
    intermediaryCode: 'BRK-512',
    quoteSegment: QuoteSegment.MEDIUM,
    effectiveDate: '2026-10-01',
    salesOwner: { userId: 'sales-vertex-001', name: 'Priya Nair' },
    servicingRmName: 'Karan Mehta',
    productName: 'GTL_STANDARD',
    policyTerm: '1 year',
    riskTermClassification: 'GTL',
    policyConfig: { gracePeriodDays: 30, billingFrequency: 'ANNUAL', collectionMethod: 'NEFT', subsidiariesEnabled: false },
    defaultPlanStructure: { planStructure: PlanStructure.MULTI_PLAN, sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, gradeMapping: true, defaultPlanCount: 2, pricingBasis: PricingBasis.MANUAL },
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    termBasis: TermBasis.POLICY_YEAR,
    livesCovered: LivesCovered.MEMBER_ONLY,
    activeVersionId: 'v1-d005',
    mphAppetite: { category: 'Mid-market', maxDiscountPct: 10, uwAuthorityBand: 'Underwriting L2 (senior)', source: 'engine-server' as const, evaluatedAt: '2026-06-05T09:00:00Z' },
    mphProfile: {
      industry: 'Manufacturing',
      lives: 428,
      whiteCollarPct: 35,
      blueCollarPct: 65,
      zones: 2,
      hazardClass: 'HIGH' as const,
      hazardousRoles: true,
      businessType: 'NEW',
      segmentBand: 'MID_CORPORATE' as const,
    },
    quoteVersions: [
      {
        id: 'v1-d005',
        versionNo: 1,
        name: 'Grade-Split — 2 Plans (Full UW)',
        note: 'Two-tier grade structure: Shop Floor (Salary ×2) and Management (Salary ×4). Full UW required for elevated steel plant hazard. Actuary resubmit accepted on second referral. Version frozen and moved to proposal PRO-2026-0118.',
        status: VersionStatus.FROZEN,
        createdAt: '2026-06-05T09:00:00Z',
        validationReceipt: {
          configHash: 'sha256-d7e2f4a1b9c3e6f8a2b5c8d1e4f7a0b3',
          productPins: [
            { productCode: 'GTL-BASE',     filedVersion: 'v2.3.1', contentHash: 'sha256-f1e2d3c4b5a6978f' },
            { productCode: 'GTL-ENHANCED', filedVersion: 'v2.3.1', contentHash: 'sha256-a9b8c7d6e5f4032a' },
          ],
          validatedAt: '2026-06-20T10:15:00Z',
        },
      },
    ],
    negotiationLog: [],
    gradeAllocations: {
      'v1-d005': {
        SHOP_FLOOR:  'plan-d005a',
        SUPERVISOR:  'plan-d005a',
        MANAGEMENT:  'plan-d005b',
        DIRECTOR:    'plan-d005b',
      },
    },
    actuaryPricing: {
      byVersion: {
        'v1-d005': {
          // Round 2 approved rate (Round 1 was returned and corrected)
          technicalPremium: 5200000, breakEvenFloor: 4160000, negotiatedPremium: 4680000,
          modelFactor: 0.90, feasible: true, finalPremiumInclGst: 5524800,
          perLifePremium: 12908, lives: 428, pricedAt: '2026-06-18T14:00:00Z',
          isLiveRun: true, breakEvenFactor: 0.80,
          byPlan: {
            'plan-d005a': { planId: 'plan-d005a', premium: 2990000, lives: 284, effectiveDiscountPct: 10 },
            'plan-d005b': { planId: 'plan-d005b', premium: 1690000, lives: 144, effectiveDiscountPct: 10 },
          },
          byPlanRich: {
            'plan-d005a': { technicalPremium: 2990000, breakEvenFloor: 2392000, negotiatedPremium: 2691000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 3175980, actuaryPremium: 2691000, lives: 284 },
            'plan-d005b': { technicalPremium: 2210000, breakEvenFloor: 1768000, negotiatedPremium: 1989000, modelFactor: 0.90, feasibility: 'FEASIBLE', finalInclGST: 2347020, actuaryPremium: 1989000, lives: 144 },
          },
          waterfall: { pickers: { ageBand: '31–40', gender: 'Male', hazardClass: 'Class II', sumAssured: 700000 }, layers: [] },
        },
      },
    },
    fclPolicy: { quoteDefault: FclPattern.BY_GRADE, byVersion: {} },
    censusSummary: undefined,
    headcountData: {
      totalLives: 428,
      grades: [
        { grade: 'SHOP_FLOOR',  lives: 210, avgSalary: 360000,  avgSumAssured: 720000  },
        { grade: 'SUPERVISOR',  lives:  74, avgSalary: 620000,  avgSumAssured: 1240000 },
        { grade: 'MANAGEMENT',  lives:  98, avgSalary: 1400000, avgSumAssured: 5600000 },
        { grade: 'DIRECTOR',    lives:  46, avgSalary: 2800000, avgSumAssured: 11200000 },
      ],
    },
    finalPlacement: {
      placementDate: '2026-06-21',
      broker: 'Marsh India',
      commissionPct: 4.0,
      finalPremiumConfirmed: 5524800,
      placementNotes: 'V1 frozen and moved to proposal PRO-2026-0118. UW approved with conditions (Class II hazard loading mandatory + annual safety audit). Actuary resubmit accepted on second referral. Policy effective 2026-10-01.',
    },
    createdAt: '2026-06-05T09:00:00Z',
    updatedAt: '2026-06-21T10:00:00Z',
  } as RfqBase,

  // ── New Quote — empty shell, no data filled in yet ────────────────────────────
  'rfq-d006': {
    rfqId: 'rfq-d006',
    employerName: 'TechNova Systems India Ltd',
    industry: undefined,
    statusStage: RfqStatus.DATA_PENDING,
    businessType: BusinessType.NEW,
    schemeType: undefined,
    lob: LobType.GTL,
    participationType: undefined,
    schemeUsage: undefined,
    intermediaryType: undefined,
    brokerName: undefined,
    intermediaryCode: undefined,
    quoteSegment: undefined,
    effectiveDate: undefined,
    policyConfig: { gracePeriodDays: 30, billingFrequency: 'ANNUAL', collectionMethod: 'NEFT', subsidiariesEnabled: false },
    defaultPlanStructure: { planStructure: PlanStructure.SINGLE_PLAN, sumAssuredBasis: SumAssuredBasis.FLAT, gradeMapping: false, defaultPlanCount: 1, pricingBasis: PricingBasis.BLEND },
    sumAssuredBasis: undefined,
    coverPattern: undefined,
    termBasis: undefined,
    livesCovered: undefined,
    activeVersionId: undefined,
    mphAppetite: undefined,
    mphProfile: undefined,
    quoteVersions: [
      { id: 'v1-d006', versionNo: 1, name: 'Draft Version 1', note: '', status: VersionStatus.DRAFT, createdAt: '2026-07-23T09:00:00Z' },
    ],
    negotiationLog: [],
    gradeAllocations: {},
    actuaryPricing: { byVersion: {} },
    fclPolicy: { quoteDefault: FclPattern.NONE, byVersion: {} },
    censusSummary: undefined,
    headcountData: undefined,
    createdAt: '2026-07-23T09:00:00Z',
    updatedAt: '2026-07-23T09:00:00Z',
  } as RfqBase,
};


const plans: Record<string, Plan> = {
  // ── Atlas Infrastructure — V2 (WITHDRAWN): single flat-SA plan, never priced ──
  'plan-d002-a': { planId: 'plan-d002-a', rfqId: 'rfq-d001', quoteVersionId: 'v2-d001', planNumber: 'PLN-001', name: 'All Members — Flat ₹10L', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.FLAT, flatSi: 1000000, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.DRAFT, completeness: 60, lives: 956 } as Plan,

  // ── V3 (UW_REFERRED): 3-tier grade-mapped plans ──────────────────────────────
  'plan-d003-a': { planId: 'plan-d003-a', rfqId: 'rfq-d001', quoteVersionId: 'v3-d001', planNumber: 'PLN-001', name: 'Staff — Salary ×2', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 2, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.UW_REFERRED, completeness: 90, lives: 560 } as Plan,
  'plan-d003-b': { planId: 'plan-d003-b', rfqId: 'rfq-d001', quoteVersionId: 'v3-d001', planNumber: 'PLN-002', name: 'Manager — Salary ×3', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.UW_REFERRED, completeness: 90, lives: 280 } as Plan,
  'plan-d003-c': { planId: 'plan-d003-c', rfqId: 'rfq-d001', quoteVersionId: 'v3-d001', planNumber: 'PLN-003', name: 'Director — Salary ×5', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_FULL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'Confirmed employees actively at work; Jumbo EOI required for sum assured > ₹1Cr.', fclInherited: false, fclPatternOverride: FclPattern.OVERALL, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH', 'TPD_BENEFIT'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.UW_REFERRED, completeness: 90, lives: 116 } as Plan,

  // ── V4 (EVALUATED): grade-mapped with senior uplift ──────────────────────────
  'plan-d004-a': { planId: 'plan-d004-a', rfqId: 'rfq-d001', quoteVersionId: 'v4-d001', planNumber: 'PLN-001', name: 'Staff — Salary ×2', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 2, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.DRAFT, completeness: 100, lives: 560 } as Plan,
  'plan-d004-b': { planId: 'plan-d004-b', rfqId: 'rfq-d001', quoteVersionId: 'v4-d001', planNumber: 'PLN-002', name: 'Senior & Director — Salary ×4 (+20%)', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 4, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.DRAFT, completeness: 100, lives: 396 } as Plan,

  // ── V5 (PRICING_REQUESTED): blended 2-plan split ─────────────────────────────
  'plan-d005-a': { planId: 'plan-d005-a', rfqId: 'rfq-d001', quoteVersionId: 'v5-d001', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×3', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.PRICING_REQUESTED, completeness: 100, lives: 620 } as Plan,
  'plan-d005-b': { planId: 'plan-d005-b', rfqId: 'rfq-d001', quoteVersionId: 'v5-d001', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×5', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.PRICING_REQUESTED, completeness: 100, lives: 336 } as Plan,

  // ── V6 (RATED): same split, technically rated ────────────────────────────────
  'plan-d006-a': { planId: 'plan-d006-a', rfqId: 'rfq-d001', quoteVersionId: 'v6-d001', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×3', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 620 } as Plan,
  'plan-d006-b': { planId: 'plan-d006-b', rfqId: 'rfq-d001', quoteVersionId: 'v6-d001', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×5', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 336 } as Plan,

  // ── V7 (SUBMITTED): 10% discount applied, same plan structure ───────────────
  'plan-d007-a': { planId: 'plan-d007-a', rfqId: 'rfq-d001', quoteVersionId: 'v7-d001', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×3', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 620 } as Plan,
  'plan-d007-b': { planId: 'plan-d007-b', rfqId: 'rfq-d001', quoteVersionId: 'v7-d001', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×5', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 336 } as Plan,

  // ── V8–V10 (SHARED→SELECTED): broker-aligned, same plans ─────────────────────
  'plan-d008-a': { planId: 'plan-d008-a', rfqId: 'rfq-d001', quoteVersionId: 'v8-d001', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×3', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 620 } as Plan,
  'plan-d008-b': { planId: 'plan-d008-b', rfqId: 'rfq-d001', quoteVersionId: 'v8-d001', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×5', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 336 } as Plan,
  'plan-d009-a': { planId: 'plan-d009-a', rfqId: 'rfq-d001', quoteVersionId: 'v9-d001', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×3', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 620 } as Plan,
  'plan-d009-b': { planId: 'plan-d009-b', rfqId: 'rfq-d001', quoteVersionId: 'v9-d001', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×5', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 336 } as Plan,
  'plan-d010-a': { planId: 'plan-d010-a', rfqId: 'rfq-d001', quoteVersionId: 'v10-d001', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×3', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 620 } as Plan,
  'plan-d010-b': { planId: 'plan-d010-b', rfqId: 'rfq-d001', quoteVersionId: 'v10-d001', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×5', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 336 } as Plan,

  // ── V11 (FROZEN): final agreed plans ─────────────────────────────────────────
  'plan-d001-a': { planId: 'plan-d001-a', rfqId: 'rfq-d001', quoteVersionId: 'v11-d001', planNumber: 'PLN-001', name: 'Staff & Senior — Salary ×3', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 620 } as Plan,
  'plan-d001-b': { planId: 'plan-d001-b', rfqId: 'rfq-d001', quoteVersionId: 'v11-d001', planNumber: 'PLN-002', name: 'Manager & Director — Salary ×5', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 5, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'MACHINERY_HAZARD', label: 'Unguarded Machinery Injury', byDesk: 'UW', reason: 'Elevated hazard class; excluded unless PPE compliance certificate provided.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 336 } as Plan,

  'plan-d012-a': { planId: 'plan-d012-a', rfqId: 'rfq-d001', quoteVersionId: 'v12-d001', planNumber: 'PLN-001', name: 'All Grades — Per-Grade Flat SA', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.GRADE_SLAB, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-GTL-2026-V1', allowedEmploymentTypes: ['FULL_TIME', 'PART_TIME'], eligibilityCriteria: 'All employees on payroll; sum assured seeded from grade census.', fclInherited: true, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.DRAFT, completeness: 75, lives: 956 } as Plan,

  // ── rfq-d002 (STP): pharma grade-split, straight-through UW ──────────────────
  'plan-r2-a': { planId: 'plan-r2-a', rfqId: 'rfq-d002', quoteVersionId: 'v1-d002', planNumber: 'PLN-001', name: 'Staff — Salary ×3', productCode: 'GTL-EMP-001', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-STD-2026', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.PRICING_REQUESTED, completeness: 100, lives: 210 } as Plan,
  'plan-r2-b': { planId: 'plan-r2-b', rfqId: 'rfq-d002', quoteVersionId: 'v1-d002', planNumber: 'PLN-002', name: 'Manager — Salary ×4', productCode: 'GTL-EMP-002', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 4, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'STP', evidencePack: EvidencePack.WITHIN_FCL_MINIMAL, rateCardRef: 'RC-STD-2026', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: true, fclPatternOverride: FclPattern.NONE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }], handoffStatus: PlanHandoffStatus.PRICING_REQUESTED, completeness: 100, lives: 102 } as Plan,

  // ── rfq-d003 (Full UW): logistics elevated-hazard, UW cleared ────────────────
  'plan-r3-a': { planId: 'plan-r3-a', rfqId: 'rfq-d003', quoteVersionId: 'v1-d003', planNumber: 'PLN-001', name: 'Operations — Salary ×2', productCode: 'GTL-EMP-001', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 2, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 65, cessationAge: 70, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-EXP-2026', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'HAZARDOUS_OCCUPATION', label: 'Hazardous Occupation Loading', byDesk: 'UW', reason: 'Driver & warehouse roles — Class II hazard loading applied.' }], handoffStatus: PlanHandoffStatus.PRICING_REQUESTED, completeness: 100, lives: 340 } as Plan,
  'plan-r3-b': { planId: 'plan-r3-b', rfqId: 'rfq-d003', quoteVersionId: 'v1-d003', planNumber: 'PLN-002', name: 'Supervisor — Salary ×3', productCode: 'GTL-EMP-001', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 3, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-EXP-2026', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'HAZARDOUS_OCCUPATION', label: 'Hazardous Occupation Loading', byDesk: 'UW', reason: 'Supervisory field roles — light hazard loading retained per UW review.' }], handoffStatus: PlanHandoffStatus.PRICING_REQUESTED, completeness: 100, lives: 145 } as Plan,

  // ── rfq-d005 (Full UW path → approved with conditions; actuary R1 returned → R2 approved; FROZEN) ────────────────
  'plan-d005a': { planId: 'plan-d005a', rfqId: 'rfq-d005', quoteVersionId: 'v1-d005', planNumber: 'PLN-001', name: 'Shop Floor & Supervisor — Salary ×2', productCode: 'GTL-BASE', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 2, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 58, cessationAge: 60, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 25, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_STANDARD, rateCardRef: 'RC-EXP-2026', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'INDUSTRIAL_INJURY', label: 'Industrial Machinery Injury', byDesk: 'UW', reason: 'Steel plant operations — Class II hazard. Exclusion mandatory unless annual safety audit passed.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 284, uwHandoffStatus: 'APPROVED_WITH_CONDITIONS', uwProposedTerms: 'WITH_CONDITIONS' } as Plan,
  'plan-d005b': { planId: 'plan-d005b', rfqId: 'rfq-d005', quoteVersionId: 'v1-d005', planNumber: 'PLN-002', name: 'Management & Director — Salary ×4', productCode: 'GTL-ENHANCED', sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE, salaryMultiple: 4, coverPattern: CoverPattern.LEVEL, minEntryAge: 18, maxEntryAge: 60, cessationAge: 65, livesCovered: LivesCovered.MEMBER_ONLY, minGroupSize: 10, uwMethod: 'FULL_UW', evidencePack: EvidencePack.EOI_FULL, rateCardRef: 'RC-EXP-2026', allowedEmploymentTypes: ['FULL_TIME'], eligibilityCriteria: 'All confirmed employees on payroll as at effective date, actively at work.', fclInherited: false, fclPatternOverride: FclPattern.BY_GRADE, reinsuranceTreatyOverride: 'RI-GTL-2026-V1', benefits: ['DEATH_BENEFIT', 'NATURAL_DEATH', 'ACCIDENTAL_DEATH', 'TPD_BENEFIT'], excludedClauses: [{ code: 'SUICIDE_EXCLUSION', label: 'Suicide / Self-Inflicted Injury', byDesk: 'UW', reason: 'Standard mandatory exclusion per IRDAI GTL guidelines.' }, { code: 'WAR_EXCLUSION', label: 'War & Civil Commotion', byDesk: 'UW', reason: 'Reinsurance treaty requirement.' }, { code: 'PRE_EXISTING_EXCLUSION', label: 'Pre-existing Conditions', byDesk: 'UW', reason: 'Applied during first 12 months of cover.' }, { code: 'INDUSTRIAL_INJURY', label: 'Industrial Machinery Injury', byDesk: 'UW', reason: 'Steel plant environment. Applicable even for management-grade members visiting plant floor.' }], handoffStatus: PlanHandoffStatus.PRICED, completeness: 100, lives: 144, uwHandoffStatus: 'APPROVED_WITH_CONDITIONS', uwProposedTerms: 'WITH_CONDITIONS' } as Plan,
};

const documents: Record<string, RfqDocument[]> = {

};

const handoffs: Record<string, HandoffTask> = {

  // ── V3 (UW_REFERRED) — all three plans active with UW desk ─────────────────
  'uw-v3-d001-a-r1': { taskId: 'uw-v3-d001-a-r1', rfqId: 'rfq-d001', versionId: 'v3-d001', planId: 'plan-d003-a', planName: 'Staff — Salary ×2',     roundId: 'RND-UW-V3-001', kind: HandoffKind.UW, status: HandoffStatus.IN_PROGRESS, reason: 'Machinery exposure — heavy plant & equipment. Class I hazard loading required.', lives: 560, slaHours: 48, requestedAt: '2026-06-30T08:00:00Z', startedAt: '2026-06-30T13:00:00Z' },
  'uw-v3-d001-b-r1': { taskId: 'uw-v3-d001-b-r1', rfqId: 'rfq-d001', versionId: 'v3-d001', planId: 'plan-d003-b', planName: 'Manager — Salary ×3',   roundId: 'RND-UW-V3-001', kind: HandoffKind.UW, status: HandoffStatus.IN_PROGRESS, reason: 'Grade escalation — salary multiple triggers EOI_STANDARD for manager band.', lives: 280, slaHours: 48, requestedAt: '2026-06-30T08:00:00Z', startedAt: '2026-06-30T13:00:00Z' },
  'uw-v3-d001-c-r1': { taskId: 'uw-v3-d001-c-r1', rfqId: 'rfq-d001', versionId: 'v3-d001', planId: 'plan-d003-c', planName: 'Director — Salary ×5', roundId: 'RND-UW-V3-001', kind: HandoffKind.UW, status: HandoffStatus.REQUESTED,   reason: 'Director grade exceeds FCL; EOI_FULL mandatory. Jumbo SA review required.', lives: 116, slaHours: 48, requestedAt: '2026-07-01T06:00:00Z' },

  // ── V4 (EVALUATED) — UW review completed for full-UW plan ──────────────────
  'uw-v4-d001-b-r1': { taskId: 'uw-v4-d001-b-r1', rfqId: 'rfq-d001', versionId: 'v4-d001', planId: 'plan-d004-b', planName: 'Senior & Director — Salary ×4 (+20%)', roundId: 'RND-UW-V4-001', kind: HandoffKind.UW, status: HandoffStatus.PUBLISHED, reason: 'Revised grade structure — senior uplift 20% applied. EOI_STANDARD for G6+.', lives: 396, slaHours: 48, requestedAt: '2026-06-16T09:00:00Z', startedAt: '2026-06-16T11:00:00Z', publishedAt: '2026-06-17T16:00:00Z', publishedNote: 'Approved. Senior uplift accepted. Machinery exclusion retained. FCL: BY_GRADE confirmed.' },

  // ── V5 (PRICING_REQUESTED) — actuary dispatch pending ──────────────────────
  'act-v5-d001-a-r1': { taskId: 'act-v5-d001-a-r1', rfqId: 'rfq-d001', versionId: 'v5-d001', planId: 'plan-d005-a', planName: 'Staff & Senior — Salary ×3', roundId: 'RND-ACT-V5-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.REQUESTED, reason: 'New group business — blended experience + manual basis. Standard actuarial pricing run.', lives: 620, slaHours: 48, requestedAt: '2026-07-01T09:00:00Z' },
  'act-v5-d001-b-r1': { taskId: 'act-v5-d001-b-r1', rfqId: 'rfq-d001', versionId: 'v5-d001', planId: 'plan-d005-b', planName: 'Manager & Director — Salary ×5', roundId: 'RND-ACT-V5-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.REQUESTED, reason: 'Full UW cleared. EOI_STANDARD pricing with Class I hazard loading.', lives: 336, slaHours: 48, requestedAt: '2026-07-01T09:00:00Z' },

  // ── V6 (RATED) — actuary run complete, initial technical rate ───────────────
  'act-v6-d001-a-r1': { taskId: 'act-v6-d001-a-r1', rfqId: 'rfq-d001', versionId: 'v6-d001', planId: 'plan-d006-a', planName: 'Staff & Senior — Salary ×3', roundId: 'RND-ACT-V6-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'Standard actuarial pricing — blended basis.', lives: 620, slaHours: 48, requestedAt: '2026-06-18T09:00:00Z', startedAt: '2026-06-18T10:30:00Z', publishedAt: '2026-06-19T08:00:00Z', publishedPremium: 5055000, publishedDiscountPct: 0, publishedNote: 'Technical rate established at Class I hazard. LR model 90%. No discount applied at this stage.' },
  'act-v6-d001-b-r1': { taskId: 'act-v6-d001-b-r1', rfqId: 'rfq-d001', versionId: 'v6-d001', planId: 'plan-d006-b', planName: 'Manager & Director — Salary ×5', roundId: 'RND-ACT-V6-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'EOI_FULL cleared. Class I machinery loading 10%.', lives: 336, slaHours: 48, requestedAt: '2026-06-18T09:00:00Z', startedAt: '2026-06-18T10:30:00Z', publishedAt: '2026-06-19T08:00:00Z', publishedPremium: 3972000, publishedDiscountPct: 0, publishedNote: 'Machinery hazard rate confirmed. FCL BY_GRADE applied.' },

  // ── V7 (SUBMITTED) — 10% discount negotiated and submitted ─────────────────
  'act-v7-d001-a-r1': { taskId: 'act-v7-d001-a-r1', rfqId: 'rfq-d001', versionId: 'v7-d001', planId: 'plan-d007-a', planName: 'Staff & Senior — Salary ×3', roundId: 'RND-ACT-V7-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: '10% discount re-run for management submission.', lives: 620, slaHours: 48, requestedAt: '2026-05-17T10:00:00Z', startedAt: '2026-05-17T11:00:00Z', publishedAt: '2026-05-18T08:00:00Z', publishedPremium: 4620000, publishedDiscountPct: 10, publishedNote: '10% discount applied. LR remains viable above break-even floor.' },
  'act-v7-d001-b-r1': { taskId: 'act-v7-d001-b-r1', rfqId: 'rfq-d001', versionId: 'v7-d001', planId: 'plan-d007-b', planName: 'Manager & Director — Salary ×5', roundId: 'RND-ACT-V7-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: '10% discount applied. FCL BY_GRADE retained.', lives: 336, slaHours: 48, requestedAt: '2026-05-17T10:00:00Z', startedAt: '2026-05-17T11:00:00Z', publishedAt: '2026-05-18T08:00:00Z', publishedPremium: 2663600, publishedDiscountPct: 10, publishedNote: 'Approved at 10% discount. Feasible above break-even.' },

  // ── V8 (SHARED) — broker-aligned, same pricing ──────────────────────────────
  'act-v8-d001-a-r1': { taskId: 'act-v8-d001-a-r1', rfqId: 'rfq-d001', versionId: 'v8-d001', planId: 'plan-d008-a', planName: 'Staff & Senior — Salary ×3', roundId: 'RND-ACT-V8-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'FCL adjusted per Aon treaty preference. Re-run to confirm pricing unchanged.', lives: 620, slaHours: 48, requestedAt: '2026-06-29T09:00:00Z', startedAt: '2026-06-29T10:00:00Z', publishedAt: '2026-05-26T08:00:00Z', publishedPremium: 4620000, publishedDiscountPct: 10, publishedNote: 'Pricing unchanged. FCL OVERALL per treaty confirmed.' },
  'act-v8-d001-b-r1': { taskId: 'act-v8-d001-b-r1', rfqId: 'rfq-d001', versionId: 'v8-d001', planId: 'plan-d008-b', planName: 'Manager & Director — Salary ×5', roundId: 'RND-ACT-V8-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'FCL override updated per treaty. Pricing unchanged.', lives: 336, slaHours: 48, requestedAt: '2026-06-29T09:00:00Z', startedAt: '2026-06-29T10:00:00Z', publishedAt: '2026-05-26T08:00:00Z', publishedPremium: 2663600, publishedDiscountPct: 10, publishedNote: 'Pricing confirmed unchanged.' },

  // ── V9 (SENT_TO_CLIENT) — CFO pack, same pricing ───────────────────────────
  'act-v9-d001-a-r1': { taskId: 'act-v9-d001-a-r1', rfqId: 'rfq-d001', versionId: 'v9-d001', planId: 'plan-d009-a', planName: 'Staff & Senior — Salary ×3', roundId: 'RND-ACT-V9-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'Per-life premium restated for board presentation.', lives: 620, slaHours: 48, requestedAt: '2026-06-02T09:00:00Z', startedAt: '2026-06-02T10:00:00Z', publishedAt: '2026-06-03T08:00:00Z', publishedPremium: 4620000, publishedDiscountPct: 10, publishedNote: 'Per-life premium ₹7,429. Board pack figures confirmed.' },
  'act-v9-d001-b-r1': { taskId: 'act-v9-d001-b-r1', rfqId: 'rfq-d001', versionId: 'v9-d001', planId: 'plan-d009-b', planName: 'Manager & Director — Salary ×5', roundId: 'RND-ACT-V9-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'Per-life restated for director grade separately.', lives: 336, slaHours: 48, requestedAt: '2026-06-02T09:00:00Z', startedAt: '2026-06-02T10:00:00Z', publishedAt: '2026-06-03T08:00:00Z', publishedPremium: 2663600, publishedDiscountPct: 10, publishedNote: 'Per-life premium ₹10,050. Director grade confirmed.' },

  // ── V10 (SELECTED) — client accepted terms ──────────────────────────────────
  'act-v10-d001-a-r1': { taskId: 'act-v10-d001-a-r1', rfqId: 'rfq-d001', versionId: 'v10-d001', planId: 'plan-d010-a', planName: 'Staff & Senior — Salary ×3', roundId: 'RND-ACT-V10-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'Client selection confirmed. Final rate sign-off.', lives: 620, slaHours: 48, requestedAt: '2026-06-10T09:00:00Z', startedAt: '2026-06-10T10:00:00Z', publishedAt: '2026-06-11T08:00:00Z', publishedPremium: 4620000, publishedDiscountPct: 10, publishedNote: 'Atlas board accepted. Rate locked for issuance.' },
  'act-v10-d001-b-r1': { taskId: 'act-v10-d001-b-r1', rfqId: 'rfq-d001', versionId: 'v10-d001', planId: 'plan-d010-b', planName: 'Manager & Director — Salary ×5', roundId: 'RND-ACT-V10-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'Client selection confirmed. Final rate sign-off.', lives: 336, slaHours: 48, requestedAt: '2026-06-10T09:00:00Z', startedAt: '2026-06-10T10:00:00Z', publishedAt: '2026-06-11T08:00:00Z', publishedPremium: 2663600, publishedDiscountPct: 10, publishedNote: 'Atlas board accepted. Rate locked for issuance.' },

  // ── V11 (FROZEN) — final pricing + UW decision ──────────────────────────────
  'act-v11-d001-a-r1': { taskId: 'act-v11-d001-a-r1', rfqId: 'rfq-d001', versionId: 'v11-d001', planId: 'plan-d001-a', planName: 'Staff & Senior — Salary ×3', roundId: 'RND-ACT-V11-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'Version frozen. Final pricing confirmation run.', lives: 620, slaHours: 48, requestedAt: '2026-06-19T08:00:00Z', startedAt: '2026-06-19T08:30:00Z', publishedAt: '2026-06-19T10:00:00Z', publishedPremium: 4620000, publishedDiscountPct: 10, publishedNote: 'Final rate confirmed. Grade allocations locked. Ready for policy issuance.' },
  'act-v11-d001-b-r1': { taskId: 'act-v11-d001-b-r1', rfqId: 'rfq-d001', versionId: 'v11-d001', planId: 'plan-d001-b', planName: 'Manager & Director — Salary ×5', roundId: 'RND-ACT-V11-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'Version frozen. Final pricing confirmation run.', lives: 336, slaHours: 48, requestedAt: '2026-06-19T08:00:00Z', startedAt: '2026-06-19T08:30:00Z', publishedAt: '2026-06-19T10:00:00Z', publishedPremium: 2663600, publishedDiscountPct: 10, publishedNote: 'Final rate confirmed. Ready for policy issuance.' },
  'uw-v11-d001-b-r1': {
    taskId:    'uw-v11-d001-b-r1',
    rfqId:     'rfq-d001',
    versionId: 'v11-d001',
    planId:    'plan-d001-b',
    planName:  'Manager & Director — Salary ×5',
    roundId:   'RND-UW-001',
    kind:      HandoffKind.UW,
    status:    HandoffStatus.PUBLISHED,
    reason:    'EOI_FULL required; sum assured exceeds FCL threshold for Director grade. Machinery hazard exposure flagged.',
    lives:     336,
    slaHours:  48,
    requestedAt:  '2026-06-29T09:00:00Z',
    startedAt:    '2026-06-29T11:30:00Z',
    publishedAt:  '2026-05-22T14:00:00Z',
    publishedNote: 'Approved with standard machinery exclusion clause. EOI_FULL confirmed for sum assured > ₹1Cr. FCL pattern: BY_GRADE.',
    publishedDiscountPct: 0,
  },

  // ── rfq-d002 (STP) — no UW tasks; actuary pricing tasks pending ──────────────
  'act-v1-d002-a': { taskId: 'act-v1-d002-a', rfqId: 'rfq-d002', versionId: 'v1-d002', planId: 'plan-r2-a', planName: 'Staff — Salary x3', roundId: 'RND-ACT-D002-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.REQUESTED, reason: 'STP cleared. Manual pricing basis — standard actuarial run required for pharma sector group.', lives: 210, slaHours: 48, requestedAt: '2026-07-01T09:00:00Z' },
  'act-v1-d002-b': { taskId: 'act-v1-d002-b', rfqId: 'rfq-d002', versionId: 'v1-d002', planId: 'plan-r2-b', planName: 'Manager — Salary x4', roundId: 'RND-ACT-D002-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.REQUESTED, reason: 'STP cleared. Manager grade — manual actuary pricing run required.', lives: 102, slaHours: 48, requestedAt: '2026-07-01T09:00:00Z' },

  // ── rfq-d003 (Full UW) — UW published; actuary pricing tasks pending ──────────
  'uw-v1-d003-a': { taskId: 'uw-v1-d003-a', rfqId: 'rfq-d003', versionId: 'v1-d003', planId: 'plan-r3-a', planName: 'Operations — Salary x2', roundId: 'RND-UW-D003-001', kind: HandoffKind.UW, status: HandoffStatus.PUBLISHED, reason: 'Driver & warehouse roles — Class II hazard. Full UW required; EOI_STANDARD triggered.', lives: 340, slaHours: 48, requestedAt: '2026-06-27T09:00:00Z', startedAt: '2026-06-27T11:00:00Z', publishedAt: '2026-06-28T14:00:00Z', publishedNote: 'Approved. Class II hazard loading confirmed. HAZARDOUS_OCCUPATION exclusion applied. FCL: BY_GRADE.' },
  'uw-v1-d003-b': { taskId: 'uw-v1-d003-b', rfqId: 'rfq-d003', versionId: 'v1-d003', planId: 'plan-r3-b', planName: 'Supervisor — Salary x3', roundId: 'RND-UW-D003-001', kind: HandoffKind.UW, status: HandoffStatus.PUBLISHED, reason: 'Supervisory field roles — light hazard assessment required.', lives: 145, slaHours: 48, requestedAt: '2026-06-27T09:00:00Z', startedAt: '2026-06-27T11:00:00Z', publishedAt: '2026-06-28T14:00:00Z', publishedNote: 'Approved. Light hazard loading applied. FCL: BY_GRADE.' },
  'act-v1-d003-a': { taskId: 'act-v1-d003-a', rfqId: 'rfq-d003', versionId: 'v1-d003', planId: 'plan-r3-a', planName: 'Operations — Salary x2', roundId: 'RND-ACT-D003-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.REQUESTED, reason: 'Full UW completed. Hazard loading confirmed. Actuarial pricing required — Class II logistics group.', lives: 340, slaHours: 48, requestedAt: '2026-07-01T08:00:00Z' },
  'act-v1-d003-b': { taskId: 'act-v1-d003-b', rfqId: 'rfq-d003', versionId: 'v1-d003', planId: 'plan-r3-b', planName: 'Supervisor — Salary x3', roundId: 'RND-ACT-D003-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.REQUESTED, reason: 'Full UW completed. Supervisor grade — manual actuary pricing run.', lives: 145, slaHours: 48, requestedAt: '2026-07-01T08:00:00Z' },

  // ── rfq-d005 Vertex Steelworks — UW + 2-round actuary path ───────────────────
  // UW: Both plans approved with conditions (Class II steel plant hazard loading + annual audit)
  'uw-v1-d005-a': { taskId: 'uw-v1-d005-a', rfqId: 'rfq-d005', versionId: 'v1-d005', planId: 'plan-d005a', planName: 'Shop Floor & Supervisor — Salary ×2', roundId: 'RND-UW-D005-001', kind: HandoffKind.UW, status: HandoffStatus.PUBLISHED, reason: 'Steel plant operations — Class II hazard. Shop floor & supervisor roles. Full UW required.', lives: 284, slaHours: 48, requestedAt: '2026-06-06T09:00:00Z', startedAt: '2026-06-06T14:00:00Z', publishedAt: '2026-06-08T11:00:00Z', publishedNote: 'Approved with conditions. Class II hazard loading applied (15%). Industrial Machinery Injury exclusion mandatory. Annual safety audit certificate required at each renewal. FCL: BY_GRADE.' },
  'uw-v1-d005-b': { taskId: 'uw-v1-d005-b', rfqId: 'rfq-d005', versionId: 'v1-d005', planId: 'plan-d005b', planName: 'Management & Director — Salary ×4', roundId: 'RND-UW-D005-001', kind: HandoffKind.UW, status: HandoffStatus.PUBLISHED, reason: 'Management-grade exposure includes plant floor visits. TPD benefit added. Full UW required.', lives: 144, slaHours: 48, requestedAt: '2026-06-06T09:00:00Z', startedAt: '2026-06-06T14:00:00Z', publishedAt: '2026-06-08T11:00:00Z', publishedNote: 'Approved with conditions. Industrial Machinery Injury exclusion applied to all management grades visiting plant floor. Class II hazard loading (10%) retained. TPD benefit accepted. Annual safety audit required.' },

  // Actuary Round 1 — RETURNED (undercount error in shop floor census, salary bands incorrect)
  'act-v1-d005-a-r1': { taskId: 'act-v1-d005-a-r1', rfqId: 'rfq-d005', versionId: 'v1-d005', planId: 'plan-d005a', planName: 'Shop Floor & Supervisor — Salary ×2', roundId: 'RND-ACT-D005-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.RETURNED, reason: 'UW approved with conditions. Class II hazard loading confirmed. Actuary pricing run — Round 1.', lives: 284, slaHours: 48, requestedAt: '2026-06-09T09:00:00Z', startedAt: '2026-06-09T11:00:00Z', returnedAt: '2026-06-11T15:00:00Z', returnNote: 'Returned for correction. Shop floor census headcount appears understated — 210 lives submitted but HR records indicate 226 active employees. Salary band mapping for Grade SHOP_FLOOR uses incorrect CTC bracket (₹3.0L instead of ₹3.6L). Please resubmit corrected census and updated average salary before actuary can proceed with live pricing run.' },
  'act-v1-d005-b-r1': { taskId: 'act-v1-d005-b-r1', rfqId: 'rfq-d005', versionId: 'v1-d005', planId: 'plan-d005b', planName: 'Management & Director — Salary ×4', roundId: 'RND-ACT-D005-001', kind: HandoffKind.ACTUARY, status: HandoffStatus.RETURNED, reason: 'UW approved with conditions. TPD benefit accepted. Actuary pricing run — Round 1.', lives: 144, slaHours: 48, requestedAt: '2026-06-09T09:00:00Z', startedAt: '2026-06-09T11:00:00Z', returnedAt: '2026-06-11T15:00:00Z', returnNote: 'Returned pending correction of shop floor census (co-dependent round). Director salary multiples also need reconciliation — 3 director records show CTC above ₹40L which exceeds SA cap for this plan. Please confirm whether SA cap waiver escalation has been raised or if SA will be capped at the standard limit.' },

  // Actuary Round 2 — PUBLISHED (approved, live pricing confirmed)
  'act-v1-d005-a-r2': { taskId: 'act-v1-d005-a-r2', rfqId: 'rfq-d005', versionId: 'v1-d005', planId: 'plan-d005a', planName: 'Shop Floor & Supervisor — Salary ×2', roundId: 'RND-ACT-D005-002', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'Corrected census resubmitted — 284 lives, updated salary bands. Actuary pricing run — Round 2.', lives: 284, slaHours: 48, requestedAt: '2026-06-13T09:00:00Z', startedAt: '2026-06-13T14:00:00Z', publishedAt: '2026-06-18T14:00:00Z', publishedPremium: 3175980, publishedDiscountPct: 10, publishedNote: 'Approved. Live pricing run completed. Technical premium ₹29.9L; 10% negotiated discount applied; final premium incl. GST ₹31.76L for 284 lives. Class II hazard loading (15%) built into base rate. Feasibility: FEASIBLE. Proceed to version freeze.' },
  'act-v1-d005-b-r2': { taskId: 'act-v1-d005-b-r2', rfqId: 'rfq-d005', versionId: 'v1-d005', planId: 'plan-d005b', planName: 'Management & Director — Salary ×4', roundId: 'RND-ACT-D005-002', kind: HandoffKind.ACTUARY, status: HandoffStatus.PUBLISHED, reason: 'SA cap query resolved — 3 directors SA capped at ₹1.12Cr per standard limit. No waiver required. Actuary pricing run — Round 2.', lives: 144, slaHours: 48, requestedAt: '2026-06-13T09:00:00Z', startedAt: '2026-06-13T14:00:00Z', publishedAt: '2026-06-18T14:00:00Z', publishedPremium: 2347020, publishedDiscountPct: 10, publishedNote: 'Approved. TPD benefit priced in. Technical premium ₹22.1L; 10% negotiated discount; final premium incl. GST ₹23.47L for 144 lives. Director SA capped at ₹1.12Cr per treaty limit. Feasibility: FEASIBLE. Proceed to version freeze.' },
};

const deviations: Record<string, Deviation[]> = {
  'rfq-d002': [
    { id: 'dev-d002-1', rfqId: 'rfq-d002', planId: 'plan-r2-a', scope: DeviationScope.WHOLE_PLAN, kind: DeviationKind.SI_CAP, itemLabel: 'FCL Override', baselineValue: '₹50,00,000 (Corporate Shield B cap)', negotiatedValue: '₹1,00,00,000', reason: 'Client requested higher coverage for staff', approvalStage: DeviationApprovalStage.PENDING_UW, approvalHistory: [], createdBy: 'sales-user-001', createdAt: '2026-07-10T09:00:00Z', updatedAt: '2026-07-10T09:00:00Z' },
    { id: 'dev-d002-2', rfqId: 'rfq-d002', planId: 'plan-r2-a', scope: DeviationScope.WHOLE_PLAN, kind: DeviationKind.EXCLUSION, itemLabel: 'War & Terrorism removed', baselineValue: 'Included', negotiatedValue: 'Excluded', reason: 'Broker counter — standard market practice', approvalStage: DeviationApprovalStage.PENDING_UW, approvalHistory: [], createdBy: 'sales-user-001', createdAt: '2026-07-10T10:00:00Z', updatedAt: '2026-07-10T10:00:00Z' },
    { id: 'dev-d002-3', rfqId: 'rfq-d002', planId: 'plan-r2-a', scope: DeviationScope.WHOLE_PLAN, kind: DeviationKind.EXCLUSION, itemLabel: 'Suicide within 12 months removed', baselineValue: 'Excluded first 12 months', negotiatedValue: 'No exclusion', reason: 'Broker counter — employee welfare', approvalStage: DeviationApprovalStage.PENDING_UW, approvalHistory: [], createdBy: 'sales-user-001', createdAt: '2026-07-10T10:30:00Z', updatedAt: '2026-07-10T10:30:00Z' },
    { id: 'dev-d002-4', rfqId: 'rfq-d002', planId: 'plan-r2-a', scope: DeviationScope.WHOLE_PLAN, kind: DeviationKind.ELIGIBILITY_OVERRIDE, itemLabel: 'Max entry age override', baselineValue: '60 years', negotiatedValue: '65 years', reason: 'Pharma sector — older workforce retention', scopeDetail: 'Whole plan', approvalStage: DeviationApprovalStage.PENDING_UW, approvalHistory: [], createdBy: 'sales-user-001', createdAt: '2026-07-11T08:00:00Z', updatedAt: '2026-07-11T08:00:00Z' },
    { id: 'dev-d002-5', rfqId: 'rfq-d002', planId: 'plan-r2-b', scope: DeviationScope.WHOLE_PLAN, kind: DeviationKind.EXCLUSION, itemLabel: 'War & Terrorism removed', baselineValue: 'Included', negotiatedValue: 'Excluded', reason: 'Broker counter — standard market practice', approvalStage: DeviationApprovalStage.PENDING_UW, approvalHistory: [], createdBy: 'sales-user-001', createdAt: '2026-07-10T10:00:00Z', updatedAt: '2026-07-10T10:00:00Z' },
    { id: 'dev-d002-6', rfqId: 'rfq-d002', planId: 'plan-r2-b', scope: DeviationScope.WHOLE_PLAN, kind: DeviationKind.EXCLUSION, itemLabel: 'Suicide within 12 months removed', baselineValue: 'Excluded first 12 months', negotiatedValue: 'No exclusion', reason: 'Broker counter — employee welfare', approvalStage: DeviationApprovalStage.PENDING_UW, approvalHistory: [], createdBy: 'sales-user-001', createdAt: '2026-07-10T10:30:00Z', updatedAt: '2026-07-10T10:30:00Z' },
  ],
  'rfq-d001': [
    { id: 'dev-d001-1', rfqId: 'rfq-d001', planId: 'plan-r1-a', scope: DeviationScope.WHOLE_PLAN, kind: DeviationKind.SI_CAP, itemLabel: 'FCL Override — Infra risk', baselineValue: '₹50,00,000', negotiatedValue: '₹2,00,00,000', reason: 'High-risk infrastructure project — client mandatory', approvalStage: DeviationApprovalStage.APPROVED, approvalHistory: [{ stage: DeviationApprovalStage.APPROVED, by: 'UW Head', at: '2026-07-05T14:00:00Z', note: 'Approved with loading' }], createdBy: 'sales-user-002', createdAt: '2026-07-03T09:00:00Z', updatedAt: '2026-07-05T14:00:00Z' },
    { id: 'dev-d001-2', rfqId: 'rfq-d001', planId: 'plan-r1-a', scope: DeviationScope.WHOLE_PLAN, kind: DeviationKind.BENEFIT, itemLabel: 'Accidental Death Benefit 2×', baselineValue: '1× SA', negotiatedValue: '2× SA', reason: 'Construction workers — high accident risk', approvalStage: DeviationApprovalStage.APPROVED, approvalHistory: [{ stage: DeviationApprovalStage.APPROVED, by: 'UW Head', at: '2026-07-05T14:00:00Z', note: 'Approved' }], createdBy: 'sales-user-002', createdAt: '2026-07-03T09:30:00Z', updatedAt: '2026-07-05T14:00:00Z' },
  ],
};

// ─── Proposals (list served by Next.js API route via passthrough) ─────────────

type ProposalStatus =
  | 'INITIATED' | 'UNDER_PROCESSING' | 'READY_TO_ISSUE' | 'ISSUED'
  | 'COMPLETED' | 'WITHDRAWN' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

// (Type kept for any remaining type-only references in this file)
interface ProposalSummary {
  proposalId: string;
  rfqId: string;
  versionId: string;
  employerName: string;
  lob: string;
  schemeType: string;
  status: ProposalStatus;
  mintReadiness: { closed: number; total: number };
  memberDrain: { resolved: number; total: number } | null;
  slaDate?: string;
  owner?: string;
  finalPremiumInclGst?: number;
  createdAt: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function uid(): string {
  return Math.random().toString(36).slice(2, 11);
}

function now(): string {
  return new Date().toISOString();
}

function plansForRfq(rfqId: string): Plan[] {
  return Object.values(plans).filter((p) => p.rfqId === rfqId);
}

function docsForRfq(rfqId: string): RfqDocument[] {
  return documents[rfqId] ?? [];
}

const subsidiaries: Record<string, Subsidiary[]> = {

};

function subsForRfq(rfqId: string): Subsidiary[] {
  return subsidiaries[rfqId] ?? [];
}

const members: Record<string, Member[]> = {

};

function membersForRfq(rfqId: string): Member[] {
  return members[rfqId] ?? [];
}

const claimsExp: Record<string, ClaimsExperience> = {

};

function buildBundle(rfqId: string): RfqBundle {
  const base = rfqs[rfqId];
  return {
    ...base,
    plans: plansForRfq(rfqId),
    members: membersForRfq(rfqId),
    subsidiaries: subsForRfq(rfqId),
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
      activeVersionId: `v1-${rfqId}`,
      quoteVersions: [
        {
          id: `v1-${rfqId}`,
          versionNo: 1,
          name: 'Version 1',
          status: VersionStatus.DRAFT,
          createdAt: timestamp,
        },
      ],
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
