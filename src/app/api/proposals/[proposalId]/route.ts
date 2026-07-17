import { NextResponse, type NextRequest } from 'next/server';
import { getStore } from '../route';

// ─── Types ────────────────────────────────────────────────────────────────────

type ProposalStatus =
  | 'INITIATED' | 'UNDER_PROCESSING' | 'READY_TO_ISSUE' | 'ISSUED'
  | 'COMPLETED' | 'WITHDRAWN' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

type RequirementStatus =
  | 'BLOCKED' | 'OPEN' | 'IN_PROGRESS' | 'EVIDENCE_SUBMITTED'
  | 'APPROVED' | 'WAIVED' | 'CLOSED' | 'CANCELLED';

interface RequirementRow {
  id: string;
  typeKey: string;
  label: string;
  status: RequirementStatus;
  dependsOn?: string;
  lastComputedAt: string;
  hadRegression?: boolean;
  isMintGating?: boolean;
  assignee?: string;
  openedAt?: string;
  slaDate?: string;
}

interface AuditEntry {
  id: string;
  eventType: string;
  actor: string;
  ts: string;
  note: string;
}

interface DomainSummary {
  requirements: { open: number; total: number };
  census:       { priced: number; total: number; withinFcl?: number; aboveFcl?: number };
  funds:        { billed: number | null; received: number | null };
  documents:    { collected: number; required: number };
  parties:      { signersDesignated: number; snapshotFrozen: boolean };
  deal?:        { schemeFamily: string; planCount: number; configLocked: boolean; consentSigned: boolean };
}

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

// ─── Config-tab types ────────────────────────────────────────────────────────

interface SignerRecord { id: string; name: string; role: string; scope: string; authorityLimit: string; }
interface ActorStamp  { name: string; role: string; at: string; }

interface ProposalConfigSection {
  requirementStatus: RequirementStatus;
  fields: {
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
    servicingConfig?: { cdFloatDays?: number; gracePeriodDays?: number; renewal?: 'AUTO' | 'MANUAL'; coiIssuance?: boolean; mpsIssuance?: boolean; rhlIssuance?: boolean; };
  };
  signers: SignerRecord[];
  snapshotFrozen: boolean;
  snapshotFrozenAt?: string;
  maker?: ActorStamp;
  checker?: ActorStamp;
  awaitingCheckFrom?: string;
}

interface DeclarationRecord { id: string; label: string; statSection?: string; acceptedBy?: string; acceptedAt?: string; }

interface EsignRecord {
  provider: string; envelopeId: string;
  status: 'SENT' | 'SIGNED' | 'DECLINED' | 'EXPIRED';
  signer: string; sentAt: string; signedAt?: string; certificateRef?: string;
}

interface ConsentSection {
  requirementStatus: RequirementStatus;
  declarations: DeclarationRecord[];
  esign: EsignRecord | null;
  channel: 'CCM_EMAIL' | 'PORTAL' | 'WET';
  maker?: ActorStamp;
  checker?: ActorStamp;
  awaitingCheckFrom?: string;
}

interface ConfigTabData {
  proposalConfig: ProposalConfigSection;
  consent: ConsentSection;
}

// ─── Census-tab types ────────────────────────────────────────────────────────

type MemberRoute = 'RESOLVED' | 'RESOLVED_AT_BASE' | 'REPAIR' | 'IN_ASSESSMENT' | 'REJECTED' | 'FAILED' | 'PENDING';

interface MemberRequirementRow {
  id: string;
  type: 'DATA_FIX' | 'MEDICAL_EVIDENCE' | 'ADDITIONAL_INFO' | 'CONSENT' | 'PAYMENT' | 'DOCUMENT_COLLECTION';
  status: 'BLOCKED' | 'OPEN' | 'IN_PROGRESS' | 'EVIDENCE_SUBMITTED' | 'APPROVED' | 'WAIVED' | 'CLOSED' | 'CANCELLED';
  openedAt: string;
  lastComputedAt: string;
  assignee?: string;
  slaDate?: string;
  hadRegression?: boolean;
  dependsOn?: string;
  // DATA_FIX
  df_fieldName?: string;
  df_reason?: 'MISSING' | 'MALFORMED' | 'OUT_OF_RANGE';
  df_blocks?: 'PRICING' | 'CLASSIFICATION' | 'BOTH';
  df_currentValue?: string;       // the as-is (possibly malformed) value being fixed
  df_repairRoundsUsed?: number;   // rounds already consumed before this requirement
  df_repairRoundsMax?: number;    // cap (default 3, BR-PRP-23)
  // MEDICAL_EVIDENCE
  me_kind?: 'MEF' | 'MER' | 'ECG' | 'LAB' | 'TMT' | 'ECHO' | 'XRAY' | 'OTHER';
  me_origin?: 'INITIAL' | 'FURTHER';
  me_dispatchStatus?: 'NOT_DISPATCHED' | 'DISPATCHED' | 'RECEIVED' | 'REVIEWED';
  me_dispatchedAt?: string;
  // ADDITIONAL_INFO
  ai_requestClass?: 'MEDICAL' | 'FINANCIAL';
  ai_requestedField?: string;
  ai_origin?: 'INITIAL' | 'FURTHER';
  // CONSENT
  co_consentType?: 'MEMBER_ACCEPTANCE' | 'COUNTER_OFFER_ACCEPTANCE' | 'GCL_ENROLMENT';
  co_signer?: string;
  co_signedAt?: string;
  // PAYMENT
  pa_expectedAmount?: number;
  pa_receivedAmount?: number;
  pa_verified?: boolean;
  // DOCUMENT_COLLECTION
  dc_docType?: string;
  dc_completionRule?: 'MANDATORY' | 'CONDITIONAL' | 'OPTIONAL';
  dc_docStatus?: 'PENDING' | 'UPLOADED' | 'VERIFIED' | 'REJECTED';
}

type AssessmentTrigger =
  | 'ABOVE_LIMIT' | 'MEDICAL_AGE' | 'SUM_INSURED' | 'OCCUPATION'
  | 'DECLARED_CONDITION' | 'ELIGIBILITY_BREACH';

type AuthorityBand = 'L1' | 'L2' | 'MANAGER' | 'REINSURANCE_REFERRAL';

type AssessmentOutcome =
  | 'APPROVED' | 'APPROVED_WITH_LOADING' | 'APPROVED_WITH_EXCLUSION'
  | 'DECLINED' | 'COUNTER_OFFER' | 'POSTPONED';

interface AssessmentDisposition {
  outcome: AssessmentOutcome;
  loadingPercent?: number;
  loadingBasis?: string;
  excludedBenefits?: string[];
  producedDeviationRecord?: boolean;
  counterOfferTerms?: string;
  postponeReason?: string;
  declineReason?: string;
  recordedAt: string;
}

interface AssessmentDecisionRecord {
  recorder: string;
  recorderRole: string;
  recordedAt: string;
  secondOfficer?: string;
  secondOfficerRole?: string;
  secondOfficerAt?: string;
}

interface MemberAssessmentCase {
  caseRef: string;
  openedAt: string;
  closedAt?: string;
  triggers: AssessmentTrigger[];
  authorityBand: AuthorityBand;
  disposition?: AssessmentDisposition;
  decisionRecord?: AssessmentDecisionRecord;
}

type CessionMode = 'TREATY' | 'FACULTATIVE' | 'RETAINED';

interface CessionOutcome {
  mode: CessionMode;
  reinsurerRef?: string;
  reinsurerName?: string;
  termsNote?: string;
  retentionNote?: string;
  placementFailed?: boolean;
  recordedAt: string;
  recorder: string;
  recorderRole: string;
}

interface MemberCessionCase {
  caseRef: string;
  openedAt: string;
  closedAt?: string;
  outcome?: CessionOutcome;
  /** Outcomes from prior placement rounds — used to pre-seed the 'reopened' demo state. */
  priorRounds?: CessionOutcome[];
}

type DeviationKind =
  | 'BENEFIT_EXCLUSION' | 'RIDER_REMOVED' | 'SUM_CAPPED'
  | 'CLAIM_CAUSE_SUPPRESSION' | 'WAITING_PERIOD' | 'DEDUCTIBLE' | 'COPAY';

type EndorsementStage = 'PENDING' | 'STAGED' | 'APPLIED';

interface DeviationActor { name: string; role: string; }

interface MemberDeviationRecord {
  deviationRef: string;
  kind: DeviationKind;
  originalValue: string;
  newValue: string;
  premiumDelta?: number;
  premiumDeltaNote?: string;
  originatorRef: string;
  originator: DeviationActor;
  originatedAt: string;
  secondaryApprover?: DeviationActor;
  secondaryApprovedAt?: string;
  endorsementRef?: string;
  endorsementStage: EndorsementStage;
}

interface CensusMemberRow {
  memberRef: string; name: string; age: number; gender: 'M' | 'F' | 'OTHER';
  planCode: string; planLabel: string; classification: 'STP' | 'NSTP';
  premium?: number; route: MemberRoute; openItemsCount: number;
  // Cockpit — Identity
  dob?: string;
  contact?: string;
  relationship?: 'EMPLOYEE' | 'SPOUSE' | 'CHILD' | 'PARENT' | 'BORROWER' | 'CO_BORROWER' | 'GUARANTOR' | 'DEPENDENT';
  occupation?: string;
  location?: string;
  memberCategory?: 'ACTIVE' | 'RETIRED' | 'CONTINGENT' | 'DEPENDENT_ONLY';
  memberClass?: string;
  salary?: number;
  salaryRelevant?: boolean;
  // Cockpit — Plan
  eligibilityStatus?: 'ELIGIBLE' | 'INELIGIBLE' | 'CONDITIONAL';
  eligibilityReasonCodes?: string[];
  // Cockpit — Premium
  basePremium?: number;
  excessPremium?: number;
  schemePremiumType?: 'SPLIT' | 'SINGLE';
  // Cockpit — Resolution
  repairRoundsUsed?: number;
  repairRoundsMax?: number;
  // Census-level DATA_FIX repair grid fields (summary of primary DATA_FIX requirement)
  df_requirementId?: string;
  df_fieldName?: string;
  df_reason?: 'MISSING' | 'MALFORMED' | 'OUT_OF_RANGE';
  df_blocks?: 'PRICING' | 'CLASSIFICATION' | 'BOTH';
  df_currentValue?: string;
  df_repairRoundsUsed?: number;
  df_repairRoundsMax?: number;
  // Cockpit — Open items
  openItems?: { id: string; type: string; label: string }[];
  // Cover tab
  coverSchemeType?: 'GTL_FAMILY' | 'GCL' | 'GTL_STD';
  requestedCover?: number;
  baseCover?: number;
  excessCover?: number;
  noEvidenceLimit?: number;
  limitGridRef?: string;
  excessStatus?: 'REVIEW_EXCESS' | 'EXCESS_BOUND' | 'REJECTED_EXCESS';
  loadingPercent?: number;
  loadingBasis?: string;
  gclAboveNml?: boolean;
  // Requirements tab
  memberRequirements?: MemberRequirementRow[];
  // Assessment tab
  assessmentCase?: MemberAssessmentCase;
  // Cession tab
  cessionCase?: MemberCessionCase;
  // Deviation tab
  deviationRecord?: MemberDeviationRecord;
}

interface CensusTabData {
  batch: {
    batchRef: string; uploadedAt: string; lastProcessedAt: string;
    rowsLoaded: number; rowsRejected: number; rowsPending: number;
    processingRatePerMin?: number; isStalled: boolean;
    routeSummary: { resolved: number; resolvedAtBase: number; repair: number; inAssessment: number; rejected: number; failed: number; pending: number; };
  };
  members: CensusMemberRow[];
  pricing?: {
    requirementId: string;
    totalLives: number;
    pricedLives: number;
    gapLives: number;
    pricedAggregatePremium: number;
    bufferPct: number;
    projectedAggregatePremium: number;
  };
}

// ─── Funds-tab types ─────────────────────────────────────────────────────────

type FundsReqStatus = 'BLOCKED' | 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'CANCELLED';
type LegStatus = 'EXPECTED' | 'PARTIAL' | 'REALIZED' | 'WAIVED';
type LegSource = 'EMPLOYER' | 'MPH' | 'FLOAT' | 'EMPLOYEE' | 'MEMBER_DIRECT' | 'OTHER';

interface FundingLeg {
  id: string; source: LegSource; label: string;
  expectedAmount: number; collectedAmount: number;
  status: LegStatus; transactionRef?: string;
}

interface FundsTabData {
  requirementStatus: FundsReqStatus;
  blockedOn?: string;
  billedAmount: number;
  currency: string;
  legs: FundingLeg[];
  shortfall?: {
    legId: string; legLabel: string; amount: number;
    ack?: { name: string; role: string; at: string };
  };
  reconciliation: {
    id: string; amount: number; utr: string;
    receivedAt: string; isRealized: boolean; remarks?: string;
  }[];
  laneBreakdown?: { lane: 'STP' | 'NSTP'; label: string; lives: number; premium: number }[];
  floatBalance?: number;
}

// ─── Documents-tab types ─────────────────────────────────────────────────────

type RequiredDocStatus = 'MISSING' | 'COLLECTED' | 'APPROVED';
type DocStatus = 'COLLECTED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';

interface RequiredDocItem {
  typeKey: string; label: string; description?: string;
  status: RequiredDocStatus;
  /** Approval workflow for this doc type. Default: 'senior_ops' */
  approvalPolicy?: 'none' | 'senior_ops';
  /** Completion rule for this doc type. Default: 'required-set' */
  completionRule?: 'at-least-one' | 'required-set' | 'one-per-entity';
}

interface AttachedDoc {
  id: string; typeKey: string; typeLabel: string; fileName: string;
  status: DocStatus; hasWetSignature: boolean;
  signedOn?: string; attachedAt: string; attachedBy: string;
}

interface DocumentsTabData {
  requiredPack: RequiredDocItem[];
  documents: AttachedDoc[];
}

// ─── Parties-tab types ─────────────────────────────────────────────────────────

type KycStatus      = 'VERIFIED' | 'PENDING' | 'LAPSED';
type SanctionStatus = 'CLEAN' | 'POTENTIAL' | 'CONFIRMED';

interface MphIdentity {
  companyName: string; cin: string; partyRef: string;
  kycStatus: KycStatus; sanctionStatus: SanctionStatus; active: boolean;
  registeredAddress?: string; contactName?: string; contactEmail?: string;
  gstin?: string; pan?: string;
}

interface VanBankAccount {
  bankName: string; accountType: string; accountName: string;
  virtualAccountNo?: string; ifsc?: string; micr?: string; swift?: string; bankAddress?: string;
}
interface VanDetails { primary: VanBankAccount; secondary?: VanBankAccount; }

interface PartiesTabData { mph: MphIdentity; van?: VanDetails; }

// ─── History-tab types ───────────────────────────────────────────────────────

type HistoryEventType =
  | 'PROPOSAL_OPENED' | 'REQUIREMENT_OPENED' | 'REQUIREMENT_CLOSED' | 'REQUIREMENT_REOPENED'
  | 'MEMBER_EVALUATED' | 'CENSUS_UPLOADED' | 'CENSUS_PRICED'
  | 'BILL_RAISED' | 'FUNDS_CONFIRMED' | 'MINT_GATE_PASSED'
  | 'DOCUMENT_COLLECTED' | 'DOCUMENT_APPROVED'
  | 'SIGNATORY_DESIGNATED' | 'SNAPSHOT_FROZEN'
  | 'PROPOSAL_WITHDRAWN' | 'PROPOSAL_EXPIRED'
  | 'SHORTFALL_ACKNOWLEDGED' | 'STATUS_CHANGED' | 'NOTE_ADDED';

interface HistoryEntry {
  id: string; ts: string; event: HistoryEventType;
  actor: string; target?: string; detail: string;
}

interface HistoryTabData {
  entries: HistoryEntry[];  // reverse-chronological
  totalCount: number;
}

interface QuotePlanTerm {
  planRef: string;
  productName: string;
  sumInsuredBasis: string;
  sumInsuredValue: string;
  noEvidenceLimit: string;
  rateCardRef: string;
  contentHash: string;
  productsCovered?: string[];
  riders?: string[];
  freeCoverLimitDetail?: string;
  premiumRate?: string;
  premiumRateBasis?: string;
  rateCardTable?: { band: string; rate: number }[];
  inclusions?: string[];
  exclusions?: string[];
}

interface CohortBreakdown {
  label: string;
  count: number;
}

interface QuoteSnapshotTabData {
  quoteId: string;
  quoteVersionId: string;
  handoffId: string;
  decisionBundleHash: string;
  handoffAt: string;
  schemeFamily: 'GTL' | 'GCL' | 'GMC' | 'GPA';
  broker?: string;
  productName?: string;
  insurer?: string;
  tpa?: string;
  productCode?: string;
  policyPeriod?: { from: string; to: string };
  freeLookDays?: number;
  gracePeriodDays?: number;
  familyDefinition?: string;
  paymentMode?: string;
  genderMix?: { malePercent: number; femalePercent: number };
  ageBandMix?: { band: string; percent: number }[];
  locationMix?: { city: string; percent: number }[];
  planTerms: QuotePlanTerm[];
  mappingRuleRef: string;
  aggregateLives: number;
  aggregateByCohort: CohortBreakdown[];
  censusEffectiveDate: string;
  minGroupSizeRequired: number;
  reconcileStatus: 'PASSED' | 'FAILED' | 'PENDING';
  reconcileCheckedAt: string | null;
  quotedPremium?: number;
  quotedPerLifePremium?: number;
  quotedLives?: number;
  quoteCensusFile?: { fileName: string; rowCount: number; uploadedAt: string; uploadedBy: string };
}

interface CompletionSummary {
  policyRef: string;
  totalCensus: number;
  /** Members who resolved under full cover within the policy. */
  resolved: number;
  /** Resolved but at base sum-assured (reduced cover). */
  resolvedAtBase: number;
  /** Medically or otherwise rejected — did not enter the policy. */
  rejected: number;
  /** Failed other requirements — did not enter the policy. */
  failed: number;
  completedAt: string;
}

interface ProposalDetail extends ProposalSummary {
  requirements: RequirementRow[];
  auditLog: AuditEntry[];
  domain: DomainSummary;
  memberDrainIsStalled?: boolean;
  completionSummary?: CompletionSummary;
  quoteSnapshotTab?: QuoteSnapshotTabData;
  configTab?: ConfigTabData;
  censusTab?: CensusTabData;
  fundsTab?: FundsTabData;
  documentsTab?: DocumentsTabData;
  partiesTab?: PartiesTabData;
  historyTab?: HistoryTabData;
}

declare global {
  // eslint-disable-next-line no-var
  var __proposalsMockStore: ProposalSummary[] | undefined;
}

// ─── Per-proposal detail seed data ────────────────────────────────────────────

type DetailExtra = {
  requirements: RequirementRow[];
  auditLog: AuditEntry[];
  domain: DomainSummary;
  memberDrainIsStalled?: boolean;
  completionSummary?: CompletionSummary;
};

const DETAIL: Record<string, DetailExtra> = {
  // ── DEMO PROPOSAL ─────────────────────────────────────────────────────────
  'PRO-2026-0142': {
    requirements: [
      { id: 'r0142-1', typeKey: 'PROPOSAL_CONFIG',     label: 'Proposal Setup',            status: 'CLOSED',      lastComputedAt: '2026-07-02T10:00:00Z', isMintGating: true, assignee: 'Riley Ops',  openedAt: '2026-07-01T09:00:00Z' },
      { id: 'r0142-2', typeKey: 'CENSUS_PRICING',      label: 'Census & Pricing',          status: 'OPEN',        lastComputedAt: '2026-07-01T09:00:00Z', isMintGating: true, assignee: 'Riley Ops',  openedAt: '2026-07-01T09:00:00Z', slaDate: '2026-07-20' },
      { id: 'r0142-3', typeKey: 'DOCUMENT_COLLECTION', label: 'Document Collection',       status: 'OPEN',        lastComputedAt: '2026-07-01T09:00:00Z', isMintGating: true, assignee: 'Riley Ops',  openedAt: '2026-07-01T09:00:00Z', slaDate: '2026-07-18' },
      { id: 'r0142-4', typeKey: 'KYC_VERIFICATION',    label: 'KYC & AML Verification',    status: 'OPEN',        lastComputedAt: '2026-07-01T09:00:00Z', isMintGating: true, assignee: 'Riley Ops',  openedAt: '2026-07-01T09:00:00Z' },
      { id: 'r0142-5', typeKey: 'SIGNATORIES',         label: 'Signatories & Consent',     status: 'OPEN',        lastComputedAt: '2026-07-01T09:00:00Z', isMintGating: true,                         openedAt: '2026-07-01T09:00:00Z' },
      { id: 'r0142-6', typeKey: 'FUNDS_RECEIPT',       label: 'Funds Realized',            status: 'CLOSED',      lastComputedAt: '2026-07-05T16:00:00Z', isMintGating: true,                         openedAt: '2026-07-03T09:00:00Z' },
    ],
    auditLog: [
      { id: 'a0142-5', eventType: 'REQUIREMENT_CLOSED',  actor: 'System',       ts: '2026-07-05T16:00:00Z', note: 'Full funds receipt of ₹42.0L confirmed via RTGS — FUNDS_RECEIPT closed' },
      { id: 'a0142-4', eventType: 'REQUIREMENT_OPENED',  actor: 'System',       ts: '2026-07-03T09:00:00Z', note: 'Invoice raised for 12 estimated lives — ₹42.0L (incl. GST)' },
      { id: 'a0142-3', eventType: 'REQUIREMENT_CLOSED',  actor: 'Riley Ops',    ts: '2026-07-02T10:00:00Z', note: 'Proposal setup completed — deal config, signatories, scheme terms locked' },
      { id: 'a0142-2', eventType: 'PROPOSAL_INITIATED',  actor: 'System',       ts: '2026-07-01T09:00:00Z', note: 'Mint-gate requirements raised (6 types)' },
      { id: 'a0142-1', eventType: 'PROPOSAL_INITIATED',  actor: 'Riley Ops',    ts: '2026-07-01T09:00:00Z', note: 'Proposal PRO-2026-0142 initiated from RFQ-DEMO-01 / V1 (Meridian Financial Services Pvt. Ltd.)' },
    ],
    domain: {
      requirements: { open: 4,  total: 6   },
      census:        { priced: 19, total: 28 },
      funds:         { billed: 60_900, received: 60_900 },
      documents:     { collected: 0, required: 5 },
      parties:       { signersDesignated: 0, snapshotFrozen: false },
    },
    memberDrainIsStalled: false,
  },

  'PRO-2026-0097': {
    requirements: [
      { id: 'r0097-1', typeKey: 'PROPOSAL_CONFIG',     label: 'Proposal Setup',             status: 'CLOSED', lastComputedAt: '2026-06-25T09:00:00Z', isMintGating: true, assignee: 'Rahul Sharma',  openedAt: '2026-06-22T14:00:00Z' },
      { id: 'r0097-2', typeKey: 'CENSUS_PRICING',     label: 'Census & Pricing',           status: 'CLOSED', lastComputedAt: '2026-06-28T14:00:00Z', isMintGating: true, assignee: 'Deepak Patel',  openedAt: '2026-06-22T14:00:00Z' },
      { id: 'r0097-3', typeKey: 'KYC_VERIFICATION',   label: 'KYC & AML Verification',     status: 'CLOSED', lastComputedAt: '2026-06-30T10:00:00Z', isMintGating: true, assignee: 'Anjali Sinha',  openedAt: '2026-06-22T14:00:00Z' },
      { id: 'r0097-4', typeKey: 'FUNDS_RECEIPT',      label: 'Funds Realized',             status: 'CLOSED', lastComputedAt: '2026-07-01T14:00:00Z', isMintGating: true,                            openedAt: '2026-06-22T14:00:00Z' },
      { id: 'r0097-5', typeKey: 'SIGNATORIES',        label: 'Signatories & Consent',      status: 'CLOSED', lastComputedAt: '2026-07-02T11:00:00Z', isMintGating: true, assignee: 'Rahul Sharma',  openedAt: '2026-06-22T14:00:00Z' },
      { id: 'r0097-6', typeKey: 'DOCUMENT_COLLECTION',label: 'Document Collection',        status: 'CLOSED', lastComputedAt: '2026-06-29T15:00:00Z', isMintGating: true, assignee: 'Anjali Sinha',  openedAt: '2026-06-22T14:00:00Z' },
    ],
    auditLog: [
      { id: 'a0097-1', eventType: 'REQUIREMENT_CLOSED',    actor: 'Rahul Sharma',  ts: '2026-07-02T11:00:00Z', note: 'All 3 signatories confirmed and snapshot frozen' },
      { id: 'a0097-2', eventType: 'REQUIREMENT_CLOSED',    actor: 'System',        ts: '2026-07-01T14:00:00Z', note: 'Full funds receipt of ₹82.8L confirmed via RTGS' },
      { id: 'a0097-3', eventType: 'REQUIREMENT_CLOSED',    actor: 'Anjali Sinha',  ts: '2026-06-30T10:00:00Z', note: 'KYC & AML check passed — all 956 members cleared' },
      { id: 'a0097-4', eventType: 'REQUIREMENT_CLOSED',    actor: 'Deepak Patel',  ts: '2026-06-28T14:00:00Z', note: 'Census & pricing approved — 956 lives, ₹82.8L gross' },
      { id: 'a0097-5', eventType: 'PROPOSAL_INITIATED',    actor: 'Rahul Sharma',  ts: '2026-06-22T14:00:00Z', note: 'Proposal PRO-2026-0097 initiated from RFQ-D001 / V11' },
    ],
    domain: {
      requirements: { open: 0,   total: 6   },
      census:       { priced: 30, total: 35 },
      funds:        { billed: 147_600,  received: 147_200  },
      documents:    { collected: 6, required: 6 },
      parties:      { signersDesignated: 3, snapshotFrozen: true },
    },
    memberDrainIsStalled: false,
  },

  'PRO-2026-0118': {
    requirements: [
      { id: 'r0118-1', typeKey: 'PROPOSAL_CONFIG',      label: 'Proposal Setup',             status: 'CLOSED',      lastComputedAt: '2026-06-22T10:00:00Z', isMintGating: true, assignee: 'Priya Mehta',   openedAt: '2026-06-21T10:00:00Z' },
      { id: 'r0118-2', typeKey: 'CENSUS_PRICING',       label: 'Census & Pricing',           status: 'CLOSED',      lastComputedAt: '2026-06-28T14:00:00Z', isMintGating: true, assignee: 'Deepak Patel',  openedAt: '2026-06-21T10:00:00Z' },
      { id: 'r0118-3', typeKey: 'FUNDS_RECEIPT',        label: 'Funds Realized',             status: 'CLOSED',      lastComputedAt: '2026-07-03T09:00:00Z', isMintGating: true,                            openedAt: '2026-06-21T10:00:00Z' },
      { id: 'r0118-4', typeKey: 'DOCUMENT_COLLECTION',  label: 'Document Collection',        status: 'CLOSED',      lastComputedAt: '2026-07-05T14:00:00Z', isMintGating: true, assignee: 'Priya Mehta',   openedAt: '2026-06-21T10:00:00Z' },
      { id: 'r0118-5', typeKey: 'KYC_VERIFICATION',     label: 'KYC & AML Verification',     status: 'IN_PROGRESS', lastComputedAt: '2026-07-06T09:00:00Z', isMintGating: true, assignee: 'Riley Ops',     openedAt: '2026-06-21T10:00:00Z', slaDate: '2026-07-14' },
      { id: 'r0118-6', typeKey: 'SIGNATORIES',          label: 'Signatories & Consent',      status: 'OPEN',        lastComputedAt: '2026-07-06T09:00:00Z', isMintGating: true,                            openedAt: '2026-06-21T10:00:00Z' },
    ],
    auditLog: [
      { id: 'a0118-1', eventType: 'REQUIREMENT_CLOSED',     actor: 'Anita Sharma',  ts: '2026-07-05T14:00:00Z', note: 'All required documents collected and approved' },
      { id: 'a0118-2', eventType: 'REQUIREMENT_IN_PROGRESS', actor: 'Priya Mehta', ts: '2026-07-04T11:00:00Z', note: 'KYC verification package submitted to compliance desk' },
      { id: 'a0118-3', eventType: 'REQUIREMENT_CLOSED',     actor: 'System',       ts: '2026-07-03T09:00:00Z', note: 'Funds receipt of ₹55.2L confirmed via NEFT — FUNDS_RECEIPT closed' },
      { id: 'a0118-4', eventType: 'REQUIREMENT_CLOSED',     actor: 'Deepak Patel', ts: '2026-06-28T14:00:00Z', note: 'Census & pricing run approved — 620 lives, ₹55.2L gross' },
      { id: 'a0118-5', eventType: 'PROPOSAL_INITIATED',     actor: 'Priya Mehta',  ts: '2026-06-21T10:00:00Z', note: 'Proposal PRO-2026-0118 initiated from RFQ-D005 / V1 (Vertex Steelworks Pvt. Ltd.)' },
    ],
    domain: {
      requirements: { open: 2,   total: 6   },
      census:       { priced: 18, total: 24 },
      funds:        { billed: 57_360, received: 57_360 },
      documents:    { collected: 4, required: 4 },
      parties:      { signersDesignated: 2, snapshotFrozen: false },
    },
    memberDrainIsStalled: false,
  },

  'PRO-2026-0089': {
    requirements: [
      { id: 'r0089-1', typeKey: 'PROPOSAL_CONFIG',   label: 'Proposal Setup',             status: 'CLOSED', lastComputedAt: '2026-06-12T10:00:00Z' },
      { id: 'r0089-2', typeKey: 'CENSUS_PRICING',    label: 'Census & Pricing',           status: 'CLOSED', lastComputedAt: '2026-06-18T14:00:00Z' },
      { id: 'r0089-3', typeKey: 'KYC_VERIFICATION',  label: 'KYC & AML Verification',     status: 'CLOSED', lastComputedAt: '2026-06-22T09:00:00Z' },
      { id: 'r0089-4', typeKey: 'FUNDS_RECEIPT',     label: 'Funds Realized',              status: 'CLOSED', lastComputedAt: '2026-07-01T14:00:00Z' },
      { id: 'r0089-5', typeKey: 'SIGNATORIES',       label: 'Signatories & Consent',      status: 'CLOSED', lastComputedAt: '2026-06-28T11:00:00Z' },
    ],
    auditLog: [
      { id: 'a0089-1', eventType: 'POLICY_ISSUED',         actor: 'System',        ts: '2026-07-04T10:00:00Z', note: 'Policy GTL-NV-2026-4521 issued and cover activated for 1,350 members' },
      { id: 'a0089-3', eventType: 'REQUIREMENT_CLOSED',    actor: 'System',        ts: '2026-07-01T14:00:00Z', note: '₹1.24Cr received in full — RTGS confirmed' },
      { id: 'a0089-4', eventType: 'SIGNATORY_COMPLETED',   actor: 'System',        ts: '2026-06-28T11:00:00Z', note: 'All 4 signatories e-signed — consent snapshot frozen' },
      { id: 'a0089-5', eventType: 'PROPOSAL_INITIATED',    actor: 'Anjali Sinha',  ts: '2026-06-10T09:00:00Z', note: 'Proposal PRO-2026-0089 initiated from RFQ-D010 / V1' },
    ],
    domain: {
      requirements: { open: 0,    total: 5    },
      census:       { priced: 50, total: 52 },
      funds:        { billed: 403_200, received: 403_200 },
      documents:    { collected: 7, required: 7 },
      parties:      { signersDesignated: 4, snapshotFrozen: true },
    },
    memberDrainIsStalled: false,
  },

  'PRO-2026-0074': {
    requirements: [
      { id: 'r0074-1', typeKey: 'PROPOSAL_CONFIG',   label: 'Proposal Setup',             status: 'CLOSED', lastComputedAt: '2026-05-20T09:00:00Z' },
      { id: 'r0074-2', typeKey: 'CENSUS_PRICING',    label: 'Census & Pricing',           status: 'CLOSED', lastComputedAt: '2026-05-25T14:00:00Z' },
      { id: 'r0074-3', typeKey: 'KYC_VERIFICATION',  label: 'KYC & AML Verification',     status: 'CLOSED', lastComputedAt: '2026-05-28T10:00:00Z' },
      { id: 'r0074-4', typeKey: 'FUNDS_RECEIPT',     label: 'Funds Realized',              status: 'CLOSED', lastComputedAt: '2026-06-02T14:00:00Z' },
      { id: 'r0074-5', typeKey: 'SIGNATORIES',       label: 'Signatories & Consent',      status: 'CLOSED', lastComputedAt: '2026-06-05T11:00:00Z' },
    ],
    auditLog: [
      { id: 'a0074-1', eventType: 'POLICY_ISSUED',      actor: 'System',       ts: '2026-06-10T09:00:00Z', note: 'Policy GTL-BC-2026-3887 completed — all 520 members resolved' },
      { id: 'a0074-3', eventType: 'REQUIREMENT_CLOSED', actor: 'System',       ts: '2026-06-02T14:00:00Z', note: '₹38.8L received in full' },
      { id: 'a0074-4', eventType: 'REQUIREMENT_CLOSED', actor: 'Deepak Patel', ts: '2026-05-25T14:00:00Z', note: 'Census & pricing approved — 520 lives' },
      { id: 'a0074-5', eventType: 'PROPOSAL_INITIATED', actor: 'Deepak Patel', ts: '2026-05-18T09:00:00Z', note: 'Proposal PRO-2026-0074 initiated from RFQ-D011 / V1' },
    ],
    domain: {
      requirements: { open: 0,   total: 5   },
      census:       { priced: 30, total: 32 },
      funds:        { billed: 126_800, received: 126_800 },
      documents:    { collected: 5, required: 5 },
      parties:      { signersDesignated: 2, snapshotFrozen: true },
    },
    memberDrainIsStalled: false,
    completionSummary: {
      policyRef:       'GTL-BC-2026-3887',
      totalCensus:     520,
      resolved:        495,
      resolvedAtBase:  15,
      rejected:        7,
      failed:          3,
      completedAt:     '2026-06-10T09:00:00Z',
    },
  },

  'PRO-2026-0053': {
    requirements: [
      { id: 'r0053-1', typeKey: 'PROPOSAL_CONFIG',   label: 'Proposal Setup',             status: 'CLOSED',    lastComputedAt: '2026-05-07T09:00:00Z' },
      { id: 'r0053-2', typeKey: 'CENSUS_PRICING',    label: 'Census & Pricing',           status: 'CLOSED',    lastComputedAt: '2026-05-12T14:00:00Z' },
      { id: 'r0053-3', typeKey: 'KYC_VERIFICATION',  label: 'KYC & AML Verification',     status: 'CANCELLED', lastComputedAt: '2026-05-20T10:00:00Z' },
      { id: 'r0053-4', typeKey: 'FUNDS_RECEIPT',     label: 'Funds Realized',              status: 'CANCELLED', lastComputedAt: '2026-05-20T10:00:00Z' },
      { id: 'r0053-5', typeKey: 'SIGNATORIES',       label: 'Signatories & Consent',      status: 'CANCELLED', lastComputedAt: '2026-05-20T10:00:00Z' },
    ],
    auditLog: [
      { id: 'a0053-1', eventType: 'PROPOSAL_WITHDRAWN', actor: 'Priya Mehta',  ts: '2026-05-20T10:00:00Z', note: 'Proposal withdrawn by MPH — client chose competitor pricing' },
      { id: 'a0053-2', eventType: 'REQUIREMENT_CLOSED', actor: 'Deepak Patel', ts: '2026-05-12T14:00:00Z', note: 'Census & pricing approved — 284 lives' },
      { id: 'a0053-3', eventType: 'REQUIREMENT_CLOSED', actor: 'Priya Mehta',  ts: '2026-05-07T09:00:00Z', note: 'Deal setup completed' },
      { id: 'a0053-4', eventType: 'PROPOSAL_INITIATED', actor: 'Priya Mehta',  ts: '2026-05-05T09:00:00Z', note: 'Proposal PRO-2026-0053 initiated from RFQ-D012 / V1' },
      { id: 'a0053-5', eventType: 'PROPOSAL_INITIATED', actor: 'System',       ts: '2026-05-05T08:00:00Z', note: 'Mint-gate requirements raised (5 types)' },
    ],
    domain: {
      requirements: { open: 0,   total: 2   },
      census:       { priced: 39, total: 45 },
      funds:        { billed: null, received: null },
      documents:    { collected: 1, required: 3 },
      parties:      { signersDesignated: 0, snapshotFrozen: false },
    },
  },

  'PRO-2026-0041': {
    requirements: [
      { id: 'r0041-1', typeKey: 'PROPOSAL_CONFIG',   label: 'Proposal Setup',             status: 'CLOSED',    lastComputedAt: '2026-04-22T09:00:00Z' },
      { id: 'r0041-2', typeKey: 'CENSUS_PRICING',    label: 'Census & Pricing',           status: 'OPEN',      lastComputedAt: '2026-06-25T18:00:00Z' },
      { id: 'r0041-3', typeKey: 'KYC_VERIFICATION',  label: 'KYC & AML Verification',     status: 'OPEN',      lastComputedAt: '2026-06-25T18:00:00Z' },
      { id: 'r0041-4', typeKey: 'FUNDS_RECEIPT',     label: 'Funds Realized',              status: 'CANCELLED', lastComputedAt: '2026-06-25T18:00:00Z' },
      { id: 'r0041-5', typeKey: 'SIGNATORIES',       label: 'Signatories & Consent',      status: 'OPEN',      lastComputedAt: '2026-06-25T18:00:00Z' },
    ],
    auditLog: [
      { id: 'a0041-1', eventType: 'PROPOSAL_EXPIRED',   actor: 'System',        ts: '2026-06-25T18:00:00Z', note: 'Proposal expired — SLA deadline reached with outstanding requirements' },
      { id: 'a0041-2', eventType: 'REQUIREMENT_OPENED', actor: 'System',        ts: '2026-05-10T09:00:00Z', note: 'Census & Pricing requirement raised — awaiting actuary run' },
      { id: 'a0041-3', eventType: 'REQUIREMENT_CLOSED', actor: 'Rahul Sharma',  ts: '2026-04-22T09:00:00Z', note: 'Deal setup completed' },
      { id: 'a0041-4', eventType: 'PROPOSAL_INITIATED', actor: 'Rahul Sharma',  ts: '2026-04-20T09:00:00Z', note: 'Proposal PRO-2026-0041 initiated from RFQ-D013 / V1' },
      { id: 'a0041-5', eventType: 'PROPOSAL_INITIATED', actor: 'System',        ts: '2026-04-20T08:30:00Z', note: 'Mint-gate requirements raised (5 types)' },
    ],
    domain: {
      requirements: { open: 3,   total: 4   },
      census:       { priced: 28, total: 39 },
      funds:        { billed: null, received: null },
      documents:    { collected: 0, required: 4 },
      parties:      { signersDesignated: 0, snapshotFrozen: false },
    },
  },

  // PRO-2026-0158 — Orion Technocraft, INITIATED today — client pre-linked from quote
  'PRO-2026-0158': {
    requirements: [
      { id: 'r0158-1', typeKey: 'PROPOSAL_CONFIG',     label: 'Proposal Setup',         status: 'OPEN',   lastComputedAt: '2026-07-15T08:00:00Z', isMintGating: true, assignee: 'Priya Mehta', openedAt: '2026-07-15T08:00:00Z', slaDate: '2026-07-22' },
      { id: 'r0158-2', typeKey: 'CENSUS_PRICING',      label: 'Census & Pricing',       status: 'OPEN',   lastComputedAt: '2026-07-15T08:00:00Z', isMintGating: true, openedAt: '2026-07-15T08:00:00Z' },
      { id: 'r0158-3', typeKey: 'KYC_VERIFICATION',    label: 'KYC & AML Verification', status: 'CLOSED', lastComputedAt: '2026-07-15T08:00:00Z', isMintGating: true, assignee: 'Riley Ops',   openedAt: '2026-07-15T08:00:00Z' },
      { id: 'r0158-4', typeKey: 'FUNDS_RECEIPT',       label: 'Funds Realized',         status: 'OPEN',   lastComputedAt: '2026-07-15T08:00:00Z', isMintGating: true, openedAt: '2026-07-15T08:00:00Z' },
      { id: 'r0158-5', typeKey: 'SIGNATORIES',         label: 'Signatories & Consent',  status: 'OPEN',   lastComputedAt: '2026-07-15T08:00:00Z', isMintGating: true, openedAt: '2026-07-15T08:00:00Z' },
    ],
    auditLog: [
      { id: 'a0158-3', eventType: 'REQUIREMENT_CLOSED', actor: 'System',       ts: '2026-07-15T08:00:15Z', note: 'KYC & AML Verification auto-closed — party PTY-2026-0094 (Orion Technocraft) is KYC Verified and Sanction Clean, confirmed at quote stage.' },
      { id: 'a0158-2', eventType: 'PROPOSAL_INITIATED', actor: 'System',       ts: '2026-07-15T08:00:00Z', note: 'Mint-gate requirements raised (5 types). Client party record pre-linked from quote handoff.' },
      { id: 'a0158-1', eventType: 'PROPOSAL_INITIATED', actor: 'Priya Mehta',  ts: '2026-07-15T07:58:00Z', note: 'Proposal PRO-2026-0158 initiated from RFQ-D021 / V2 (Orion Technocraft Pvt. Ltd.)' },
    ],
    domain: {
      requirements: { open: 4, total: 5 },
      census:        { priced: 0, total: 0 },
      funds:         { billed: null, received: null },
      documents:     { collected: 0, required: 5 },
      parties:       { signersDesignated: 0, snapshotFrozen: false },
    },
  },

  // PRO-2026-0131 — Novus Retail, INITIATED (fresh from quote)
  'PRO-2026-0131': {
    requirements: [
      { id: 'r0131-1', typeKey: 'PROPOSAL_CONFIG',  label: 'Proposal Setup',            status: 'OPEN',    lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, assignee: 'Riley Ops', openedAt: '2026-07-06T11:30:00Z', slaDate: '2026-07-10' },
      { id: 'r0131-2', typeKey: 'CENSUS_PRICING',   label: 'Census & Pricing',          status: 'OPEN',    lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, openedAt: '2026-07-06T11:30:00Z' },
      { id: 'r0131-3', typeKey: 'KYC_VERIFICATION', label: 'KYC & AML Verification',    status: 'OPEN',    lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, openedAt: '2026-07-06T11:30:00Z' },
      { id: 'r0131-4', typeKey: 'FUNDS_RECEIPT',    label: 'Funds Realized',            status: 'OPEN',    lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, openedAt: '2026-07-06T11:30:00Z' },
      { id: 'r0131-5', typeKey: 'SIGNATORIES',      label: 'Signatories & Consent',     status: 'OPEN',    lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, openedAt: '2026-07-06T11:30:00Z' },
    ],
    auditLog: [
      { id: 'a0131-1', eventType: 'PROPOSAL_INITIATED', actor: 'System',       ts: '2026-07-06T11:30:00Z', note: 'Mint-gate requirements raised (5 types)' },
      { id: 'a0131-2', eventType: 'PROPOSAL_INITIATED', actor: 'Priya Mehta',  ts: '2026-07-06T11:30:00Z', note: 'Proposal PRO-2026-0131 initiated from RFQ-D004 / V5' },
    ],
    domain: {
      requirements: { open: 4, total: 5 },
      census:        { priced: 0, total: 0 },
      funds:         { billed: null, received: null },
      documents:     { collected: 0, required: 5 },
      parties:       { signersDesignated: 0, snapshotFrozen: false },
    },
  },

  // PRO-2026-0144 — Kestrel Power Transmission, REJECTED (handoff failed at intake)
  'PRO-2026-0144': {
    requirements: [],
    auditLog: [
      { id: 'a0144-2', eventType: 'PROPOSAL_INITIATED', actor: 'System',      ts: '2026-07-08T10:15:00Z', note: 'Proposal rejected at handoff intake — decision bundle hash mismatch (quote tampered or corrupted in transit)' },
      { id: 'a0144-1', eventType: 'PROPOSAL_INITIATED', actor: 'Riley Ops',   ts: '2026-07-08T10:00:00Z', note: 'Handoff received from RFQ-D015 / V2 (Kestrel Power Transmission Ltd.)' },
    ],
    domain: {
      requirements: { open: 0, total: 0 },
      census:        { priced: 0, total: 0 },
      funds:         { billed: null, received: null },
      documents:     { collected: 0, required: 0 },
      parties:       { signersDesignated: 0, snapshotFrozen: false },
    },
  },

  // PRO-2026-0147 — Pinnacle Pharma, INITIATED (census file pre-uploaded at quote stage)
  'PRO-2026-0147': {
    requirements: [
      { id: 'r0147-1', typeKey: 'PROPOSAL_CONFIG',  label: 'Proposal Setup',         status: 'OPEN', lastComputedAt: '2026-07-10T09:30:00Z', isMintGating: true, openedAt: '2026-07-10T09:30:00Z', slaDate: '2026-07-17' },
      { id: 'r0147-2', typeKey: 'CENSUS_PRICING',   label: 'Census & Pricing',       status: 'OPEN', lastComputedAt: '2026-07-10T09:30:00Z', isMintGating: true, openedAt: '2026-07-10T09:30:00Z' },
      { id: 'r0147-3', typeKey: 'KYC_VERIFICATION', label: 'KYC & AML Verification', status: 'OPEN', lastComputedAt: '2026-07-10T09:30:00Z', isMintGating: true, openedAt: '2026-07-10T09:30:00Z' },
      { id: 'r0147-4', typeKey: 'FUNDS_RECEIPT',    label: 'Funds Realized',         status: 'OPEN', lastComputedAt: '2026-07-10T09:30:00Z', isMintGating: true, openedAt: '2026-07-10T09:30:00Z' },
      { id: 'r0147-5', typeKey: 'SIGNATORIES',      label: 'Signatories & Consent',  status: 'OPEN', lastComputedAt: '2026-07-10T09:30:00Z', isMintGating: true, openedAt: '2026-07-10T09:30:00Z' },
    ],
    auditLog: [
      { id: 'a0147-1', eventType: 'PROPOSAL_INITIATED', actor: 'System',       ts: '2026-07-10T09:30:00Z', note: 'Mint-gate requirements raised (5 types). Census file from quote included in handoff bundle.' },
      { id: 'a0147-2', eventType: 'PROPOSAL_INITIATED', actor: 'Anjali Sinha', ts: '2026-07-10T09:30:00Z', note: 'Proposal PRO-2026-0147 initiated from RFQ-D017 / V3 (Pinnacle Pharma Research Ltd.)' },
    ],
    domain: {
      requirements: { open: 5, total: 5 },
      census:        { priced: 0, total: 0 },
      funds:         { billed: null, received: null },
      documents:     { collected: 0, required: 5 },
      parties:       { signersDesignated: 0, snapshotFrozen: false },
    },
  },

  // PRO-2026-0103 — Pinnacle Auto Components, READY_TO_ISSUE (all gates closed)
  'PRO-2026-0103': {
    requirements: [
      { id: 'r0103-1', typeKey: 'PROPOSAL_CONFIG',     label: 'Proposal Setup',         status: 'CLOSED', lastComputedAt: '2026-06-20T10:00:00Z', isMintGating: true, assignee: 'Anjali Sinha',  openedAt: '2026-06-15T09:00:00Z' },
      { id: 'r0103-2', typeKey: 'CENSUS_PRICING',     label: 'Census & Pricing',       status: 'CLOSED', lastComputedAt: '2026-06-25T14:00:00Z', isMintGating: true, assignee: 'Deepak Patel',  openedAt: '2026-06-15T09:00:00Z' },
      { id: 'r0103-3', typeKey: 'KYC_VERIFICATION',   label: 'KYC & AML Verification', status: 'CLOSED', lastComputedAt: '2026-06-28T09:00:00Z', isMintGating: true, assignee: 'Riley Ops',     openedAt: '2026-06-15T09:00:00Z' },
      { id: 'r0103-4', typeKey: 'FUNDS_RECEIPT',      label: 'Funds Realized',         status: 'CLOSED', lastComputedAt: '2026-07-02T11:00:00Z', isMintGating: true,                            openedAt: '2026-06-15T09:00:00Z' },
      { id: 'r0103-5', typeKey: 'SIGNATORIES',        label: 'Signatories & Consent',  status: 'CLOSED', lastComputedAt: '2026-07-04T10:00:00Z', isMintGating: true, assignee: 'Anjali Sinha',  openedAt: '2026-06-15T09:00:00Z' },
      { id: 'r0103-6', typeKey: 'DOCUMENT_COLLECTION',label: 'Document Collection',    status: 'CLOSED', lastComputedAt: '2026-07-01T13:00:00Z', isMintGating: true, assignee: 'Anjali Sinha',  openedAt: '2026-06-15T09:00:00Z' },
    ],
    auditLog: [
      { id: 'a0103-1', eventType: 'REQUIREMENT_CLOSED', actor: 'System',        ts: '2026-07-04T10:00:00Z', note: 'All 3 signatories confirmed — consent snapshot frozen. All mint-gate requirements closed.' },
      { id: 'a0103-2', eventType: 'REQUIREMENT_CLOSED', actor: 'System',        ts: '2026-07-02T11:00:00Z', note: 'Full funds receipt of ₹1.05Cr confirmed via RTGS' },
      { id: 'a0103-3', eventType: 'REQUIREMENT_CLOSED', actor: 'Anjali Sinha',  ts: '2026-07-01T13:00:00Z', note: 'All required documents collected and approved' },
      { id: 'a0103-4', eventType: 'REQUIREMENT_CLOSED', actor: 'Riley Ops',     ts: '2026-06-28T09:00:00Z', note: 'KYC & AML check passed — all 850 members cleared' },
      { id: 'a0103-5', eventType: 'REQUIREMENT_CLOSED', actor: 'Deepak Patel',  ts: '2026-06-25T14:00:00Z', note: 'Census & pricing approved — 850 lives, ₹1.05Cr gross' },
      { id: 'a0103-6', eventType: 'PROPOSAL_INITIATED', actor: 'Anjali Sinha',  ts: '2026-06-15T09:00:00Z', note: 'Proposal PRO-2026-0103 initiated from RFQ-D008 / V3 (Pinnacle Auto Components Pvt. Ltd.)' },
    ],
    domain: {
      requirements: { open: 0,   total: 6   },
      census:        { priced: 42, total: 42 },
      funds:         { billed: 232_960, received: 232_960 },
      documents:     { collected: 5, required: 5 },
      parties:       { signersDesignated: 3, snapshotFrozen: true },
    },
    memberDrainIsStalled: false,
  },
};

// ─── Per-proposal documents tab seed data ────────────────────────────────────

// Compact factory helpers
const rr = (
  typeKey: string, label: string, status: RequiredDocStatus, description?: string,
  approvalPolicy?: 'none' | 'senior_ops',
  completionRule?: 'at-least-one' | 'required-set' | 'one-per-entity',
): RequiredDocItem => ({
  typeKey, label, status,
  ...(description    ? { description }    : {}),
  ...(approvalPolicy ? { approvalPolicy } : {}),
  ...(completionRule ? { completionRule } : {}),
});

const dd = (
  id: string, typeKey: string, typeLabel: string, fileName: string,
  status: DocStatus, wetSig: boolean, attachedAt: string, attachedBy: string,
  signedOn?: string,
): AttachedDoc => ({
  id, typeKey, typeLabel, fileName, status, hasWetSignature: wetSig,
  attachedAt, attachedBy, ...(signedOn ? { signedOn } : {}),
});

// ─── Per-proposal quote snapshot seed data ────────────────────────────────────

const DETAIL_SNAPSHOT: Record<string, QuoteSnapshotTabData> = {

  // ─────────────────────────────────────────────────────────────────────────
  // SHARED GTL plan content (re-used across proposals)
  // ─────────────────────────────────────────────────────────────────────────

  'PRO-2026-0142': {
    quoteId: 'QUO-2026-DEMO-01', quoteVersionId: 'QVER-2026-DEMO-01-V01', handoffId: 'HO-2026-0142',
    decisionBundleHash: 'f4e3d2c1b0a9887766554433221100ffeeddccbbaa9988776655443322110000',
    handoffAt: '2026-07-01T09:00:00Z', schemeFamily: 'GTL',
    broker: 'Marsh India Insurance Brokers Pvt. Ltd.',
    productName: 'Group Term Life Insurance – Enhanced', insurer: 'HDFC Life Insurance Co. Ltd.',
    tpa: 'N/A', productCode: 'GTL-ENH-2026',
    policyPeriod: { from: '2026-08-01', to: '2027-07-31' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 67, femalePercent: 33 },
    ageBandMix: [{ band: '18–30', percent: 25 }, { band: '31–45', percent: 50 }, { band: '46–55', percent: 20 }, { band: '56+', percent: 5 }],
    locationMix: [{ city: 'Mumbai', percent: 55 }, { city: 'Pune', percent: 25 }, { city: 'Bengaluru', percent: 20 }],
    planTerms: [{
      planRef: 'PLN-GTL-B', productName: 'Group Term Life – Plan B (Enhanced)',
      sumInsuredBasis: 'Multiple of CTC', sumInsuredValue: '4× Annual CTC',
      noEvidenceLimit: '₹50,00,000', rateCardRef: 'RC-GTL-2026-0091',
      contentHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      productsCovered: ['Death Benefit', 'Terminal Illness Accelerator'],
      riders: ['Accidental Death Benefit', 'Critical Illness – 36 conditions'],
      freeCoverLimitDetail: 'Sum insured up to ₹50,00,000 without medical evidence. Above this limit, medical underwriting applies.',
      premiumRate: '₹3.20 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated',
      rateCardTable: [{ band: '18–30', rate: 2.10 }, { band: '31–40', rate: 2.80 }, { band: '41–50', rate: 4.20 }, { band: '51–60', rate: 6.80 }],
      inclusions: ['Death from any cause (natural or accidental)', 'Suicide after 12-month waiting period', 'Terminal illness accelerator (50% of SA on diagnosis)', 'Deaths outside India', 'War-time death of civilians'],
      exclusions: ['Suicide within 12 months of policy inception', 'Death due to non-disclosure of material facts', 'Death from participation in criminal activity', 'Death under influence of alcohol or narcotics'],
    }],
    mappingRuleRef: 'MAP-RULE-2026-0142', aggregateLives: 12,
    aggregateByCohort: [{ label: 'Senior Management (Grade A)', count: 3 }, { label: 'Management (Grade B)', count: 5 }, { label: 'Staff (Grade C)', count: 4 }],
    censusEffectiveDate: '2026-08-01', minGroupSizeRequired: 10,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-07-01T09:00:45Z',
    quotedPremium: 4_200_000, quotedPerLifePremium: 350_000, quotedLives: 12,
  },

  'PRO-2026-0158': {
    quoteId: 'QUO-2026-D021', quoteVersionId: 'QVER-2026-D021-V02', handoffId: 'HO-2026-0158',
    decisionBundleHash: 'e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8',
    handoffAt: '2026-07-15T08:00:00Z', schemeFamily: 'GTL',
    broker: 'Willis Towers Watson India Pvt. Ltd.',
    productName: 'Group Term Life Insurance – Tech Sector', insurer: 'HDFC Life Insurance Co. Ltd.',
    tpa: 'N/A', productCode: 'GTL-TECH-2026',
    policyPeriod: { from: '2026-08-15', to: '2027-08-14' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 54, femalePercent: 46 },
    ageBandMix: [{ band: '18–30', percent: 38 }, { band: '31–45', percent: 48 }, { band: '46–55', percent: 12 }, { band: '56+', percent: 2 }],
    locationMix: [{ city: 'Bengaluru', percent: 40 }, { city: 'Hyderabad', percent: 30 }, { city: 'Pune', percent: 20 }, { city: 'Chennai', percent: 10 }],
    planTerms: [{
      planRef: 'PLN-GTL-TECH', productName: 'Group Term Life – Tech Workforce',
      sumInsuredBasis: 'Multiple of CTC', sumInsuredValue: '3× Annual CTC',
      noEvidenceLimit: '₹60,00,000', rateCardRef: 'RC-GTL-2026-0121',
      contentHash: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2',
      productsCovered: ['Death Benefit', 'Terminal Illness Accelerator'],
      riders: ['Accidental Death Benefit', 'Critical Illness – 36 conditions'],
      freeCoverLimitDetail: 'FCL: ₹60,00,000. No medical evidence required up to this limit for tech-sector workforce.',
      premiumRate: '₹2.90 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated (younger tech workforce)',
      rateCardTable: [{ band: '18–30', rate: 1.80 }, { band: '31–40', rate: 2.60 }, { band: '41–50', rate: 4.00 }, { band: '51–60', rate: 6.40 }],
      inclusions: ['Death from any cause', 'Terminal illness (50% SA advance on diagnosis)', 'Accidental death (2× SA via rider)', '36 critical illness conditions', 'Suicide after 12-month waiting period'],
      exclusions: ['Suicide within 12 months', 'Non-disclosure of material facts', 'Pre-existing conditions (waiting period)', 'Participation in criminal activities'],
    }],
    mappingRuleRef: 'MAP-RULE-2026-0158', aggregateLives: 650,
    aggregateByCohort: [{ label: 'Senior Engineers & Architects', count: 120 }, { label: 'Engineers & Developers', count: 380 }, { label: 'Support & Operations', count: 150 }],
    censusEffectiveDate: '2026-07-15', minGroupSizeRequired: 50,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-07-15T08:00:30Z',
    quotedPremium: 7_020_000, quotedPerLifePremium: 10_800, quotedLives: 650,
  },

  'PRO-2026-0131': {
    quoteId: 'QUO-2026-D004', quoteVersionId: 'QVER-2026-D004-V05', handoffId: 'HO-2026-0131',
    decisionBundleHash: 'a3f9c2e1b8d047f65c1109e4882af3d2b7c059e1f4a28b0c3d7e6f1a2b4c5d8e',
    handoffAt: '2026-07-06T11:30:00Z', schemeFamily: 'GTL',
    broker: 'JLT India Insurance Brokers Ltd.',
    productName: 'Group Term Life Insurance', insurer: 'LIC of India',
    tpa: 'N/A', productCode: 'GTL-STD-2026',
    policyPeriod: { from: '2026-08-01', to: '2027-07-31' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 72, femalePercent: 28 },
    ageBandMix: [{ band: '18–30', percent: 30 }, { band: '31–45', percent: 45 }, { band: '46–55', percent: 18 }, { band: '56+', percent: 7 }],
    locationMix: [{ city: 'Mumbai', percent: 60 }, { city: 'Delhi NCR', percent: 22 }, { city: 'Chennai', percent: 18 }],
    planTerms: [
      {
        planRef: 'PLN-GTL-A', productName: 'Group Term Life – Plan A',
        sumInsuredBasis: 'Multiple of Salary', sumInsuredValue: '3× Basic Annual Salary',
        noEvidenceLimit: '₹50,00,000', rateCardRef: 'RC-GTL-2026-0091',
        contentHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        productsCovered: ['Death Benefit'],
        riders: ['Accidental Death Benefit'],
        freeCoverLimitDetail: 'FCL: ₹50,00,000. No medical evidence required below this limit.',
        premiumRate: '₹2.80 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated',
        rateCardTable: [{ band: '18–30', rate: 1.80 }, { band: '31–40', rate: 2.50 }, { band: '41–50', rate: 3.80 }, { band: '51–60', rate: 5.90 }],
        inclusions: ['Death from any cause', 'Suicide after 12-month waiting period', 'Deaths outside India'],
        exclusions: ['Suicide within 12 months', 'Death due to non-disclosure', 'Criminal activity'],
      },
      {
        planRef: 'PLN-GTL-B', productName: 'Group Term Life – Plan B (Enhanced)',
        sumInsuredBasis: 'Flat Sum Insured', sumInsuredValue: '₹25,00,000',
        noEvidenceLimit: '₹25,00,000', rateCardRef: 'RC-GTL-2026-0092',
        contentHash: 'da39a3ee5e6b4b0d3255bfef95601890afd80709d9d4f7b54abfeae45b6ede57',
        productsCovered: ['Death Benefit', 'Terminal Illness Accelerator'],
        riders: ['Accidental Death Benefit', 'Critical Illness – 20 conditions'],
        freeCoverLimitDetail: 'FCL: ₹25,00,000. Medical underwriting required above limit.',
        premiumRate: '₹3.20 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated',
        rateCardTable: [{ band: '18–30', rate: 2.10 }, { band: '31–40', rate: 2.90 }, { band: '41–50', rate: 4.30 }, { band: '51–60', rate: 6.90 }],
        inclusions: ['Death from any cause', 'Terminal illness (50% SA advance)', 'Accidental death (2× SA)', '36 critical illness conditions'],
        exclusions: ['Pre-existing conditions within waiting period', 'Suicide within 12 months', 'Self-inflicted injury'],
      },
    ],
    mappingRuleRef: 'MAP-RULE-2026-0131', aggregateLives: 1240,
    aggregateByCohort: [{ label: 'Grade A – Senior Management', count: 82 }, { label: 'Grade B – Management', count: 314 }, { label: 'Grade C – Staff', count: 844 }],
    censusEffectiveDate: '2026-07-01', minGroupSizeRequired: 50,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-07-06T11:30:15Z',
    quotedPremium: 6_200_000, quotedPerLifePremium: 5_000, quotedLives: 1240,
  },

  'PRO-2026-0147': {
    quoteId: 'QUO-2026-D017', quoteVersionId: 'QVER-2026-D017-V03', handoffId: 'HO-2026-0147',
    decisionBundleHash: 'c2d3e4f5a6b7089012345678901bcdef2345678901bcdef2345678901bcdef23',
    handoffAt: '2026-07-10T09:30:00Z', schemeFamily: 'GTL',
    broker: 'JLT India Insurance Brokers Ltd.',
    productName: 'Group Term Life Insurance – Pharma Sector', insurer: 'ICICI Prudential Life Insurance Co. Ltd.',
    tpa: 'N/A', productCode: 'GTL-PHARMA-2026',
    policyPeriod: { from: '2026-08-01', to: '2027-07-31' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 55, femalePercent: 45 },
    ageBandMix: [{ band: '18–30', percent: 28 }, { band: '31–45', percent: 52 }, { band: '46–55', percent: 16 }, { band: '56+', percent: 4 }],
    locationMix: [{ city: 'Pune', percent: 60 }, { city: 'Hyderabad', percent: 25 }, { city: 'Bengaluru', percent: 15 }],
    planTerms: [{
      planRef: 'PLN-GTL-STD', productName: 'Group Term Life – Standard',
      sumInsuredBasis: 'Multiple of CTC', sumInsuredValue: '4× Annual CTC',
      noEvidenceLimit: '₹50,00,000', rateCardRef: 'RC-GTL-2026-0103',
      contentHash: 'f1e2d3c4b5a6078901234567890fedcba1234567890fedcba1234567890fedcba',
      productsCovered: ['Death Benefit'],
      riders: ['Accidental Death Benefit', 'Critical Illness – 36 conditions'],
      freeCoverLimitDetail: 'FCL: ₹50,00,000. No medical requirements below this amount.',
      premiumRate: '₹3.00 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated',
      rateCardTable: [{ band: '18–30', rate: 1.90 }, { band: '31–40', rate: 2.70 }, { band: '41–50', rate: 4.10 }, { band: '51–60', rate: 6.50 }],
      inclusions: ['Death from any cause', 'Suicide after 12-month waiting period', 'Accidental death', 'Terminal illness benefit'],
      exclusions: ['Suicide within 12 months', 'Non-disclosure of material facts', 'Participation in criminal acts'],
    }],
    mappingRuleRef: 'MAP-RULE-2026-0147', aggregateLives: 450,
    aggregateByCohort: [{ label: 'Senior Scientists & Researchers', count: 95 }, { label: 'Lab Technicians', count: 210 }, { label: 'Support Staff', count: 145 }],
    censusEffectiveDate: '2026-07-10', minGroupSizeRequired: 50,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-07-10T09:30:45Z',
    quotedPremium: 5_400_000, quotedPerLifePremium: 12_000, quotedLives: 450,
    quoteCensusFile: { fileName: 'pinnacle_pharma_census_v3.xlsx', rowCount: 450, uploadedAt: '2026-07-09T16:00:00Z', uploadedBy: 'Broker Portal (JLT India)' },
  },

  'PRO-2026-0118': {
    quoteId: 'QUO-2026-D005', quoteVersionId: 'QVER-2026-D005-V03', handoffId: 'HO-2026-0118',
    decisionBundleHash: 'b1d2e3f4a5c6078901234567890abcdef1234567890abcdef1234567890abcde',
    handoffAt: '2026-07-03T09:15:00Z', schemeFamily: 'GTL',
    broker: 'Aon India Insurance Brokers Pvt. Ltd.',
    productName: 'Group Term Life Insurance', insurer: 'SBI Life Insurance Co. Ltd.',
    tpa: 'N/A', productCode: 'GTL-STD-2026',
    policyPeriod: { from: '2026-08-01', to: '2027-07-31' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 62, femalePercent: 38 },
    ageBandMix: [{ band: '18–30', percent: 15 }, { band: '31–45', percent: 42 }, { band: '46–55', percent: 35 }, { band: '56+', percent: 8 }],
    locationMix: [{ city: 'Surat', percent: 55 }, { city: 'Ahmedabad', percent: 30 }, { city: 'Rajkot', percent: 15 }],
    planTerms: [{
      planRef: 'PLN-GTL-STD', productName: 'Group Term Life – Standard',
      sumInsuredBasis: 'Multiple of Salary', sumInsuredValue: '2× CTC',
      noEvidenceLimit: '₹40,00,000', rateCardRef: 'RC-GTL-2026-0078',
      contentHash: 'c4ca4238a0b923820dcc509a6f75849b1e58e8b6f9dbf9c3b6fbb7a6e3c2d1e0',
      productsCovered: ['Death Benefit'],
      riders: ['Accidental Death Benefit'],
      freeCoverLimitDetail: 'FCL: ₹40,00,000. Medical evidence required for coverage above this limit.',
      premiumRate: '₹4.20 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated (skewed older workforce)',
      rateCardTable: [{ band: '18–30', rate: 2.20 }, { band: '31–40', rate: 3.10 }, { band: '41–50', rate: 5.40 }, { band: '51–60', rate: 8.20 }, { band: '61+', rate: 14.00 }],
      inclusions: ['Death from any cause', 'Industrial accidents', 'Occupational disease death', 'Suicide after 12-month waiting period'],
      exclusions: ['Suicide within 12 months', 'Death under influence of alcohol', 'Non-disclosure of material facts', 'Self-inflicted injuries'],
    }],
    mappingRuleRef: 'MAP-RULE-2026-0118', aggregateLives: 620,
    aggregateByCohort: [{ label: 'Senior Staff', count: 110 }, { label: 'Staff', count: 510 }],
    censusEffectiveDate: '2026-07-01', minGroupSizeRequired: 50,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-07-03T09:15:22Z',
    quotedPremium: 5_524_800, quotedPerLifePremium: 8_911, quotedLives: 620,
  },

  'PRO-2026-0097': {
    quoteId: 'QUO-2026-D001', quoteVersionId: 'QVER-2026-D001-V11', handoffId: 'HO-2026-0097',
    decisionBundleHash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    handoffAt: '2026-06-22T14:00:00Z', schemeFamily: 'GTL',
    broker: 'Willis Towers Watson India Pvt. Ltd.',
    productName: 'Group Term Life Insurance – Premium', insurer: 'Max Life Insurance Co. Ltd.',
    tpa: 'N/A', productCode: 'GTL-PREM-2026',
    policyPeriod: { from: '2026-07-01', to: '2027-06-30' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 58, femalePercent: 42 },
    ageBandMix: [{ band: '18–30', percent: 20 }, { band: '31–45', percent: 48 }, { band: '46–55', percent: 25 }, { band: '56+', percent: 7 }],
    locationMix: [{ city: 'Delhi NCR', percent: 42 }, { city: 'Mumbai', percent: 28 }, { city: 'Bengaluru', percent: 18 }, { city: 'Hyderabad', percent: 12 }],
    planTerms: [
      {
        planRef: 'PLN-GTL-A', productName: 'Group Term Life – Plan A',
        sumInsuredBasis: 'Flat Sum Insured', sumInsuredValue: '₹50,00,000',
        noEvidenceLimit: '₹50,00,000', rateCardRef: 'RC-GTL-2026-0044',
        contentHash: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb5be774eb45d1f0e5a',
        productsCovered: ['Death Benefit'],
        riders: ['Accidental Death Benefit'],
        freeCoverLimitDetail: 'FCL: ₹50,00,000. Full flat cover without medical underwriting.',
        premiumRate: '₹3.50 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated',
        rateCardTable: [{ band: '18–30', rate: 2.00 }, { band: '31–40', rate: 2.90 }, { band: '41–50', rate: 4.50 }, { band: '51–60', rate: 7.10 }],
        inclusions: ['Death from any cause', 'Accidental death (2× SA via rider)', 'Suicide after 12-month waiting period'],
        exclusions: ['Suicide within 12 months', 'Non-disclosure', 'Criminal acts'],
      },
      {
        planRef: 'PLN-GTL-B', productName: 'Group Term Life – Plan B',
        sumInsuredBasis: 'Multiple of Salary', sumInsuredValue: '4× Basic Salary',
        noEvidenceLimit: '₹75,00,000', rateCardRef: 'RC-GTL-2026-0045',
        contentHash: 'ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d',
        productsCovered: ['Death Benefit', 'Terminal Illness Accelerator'],
        riders: ['Accidental Death Benefit', 'Critical Illness – 36 conditions'],
        freeCoverLimitDetail: 'FCL: ₹75,00,000. Enhanced limit for senior staff.',
        premiumRate: '₹3.80 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated',
        rateCardTable: [{ band: '18–30', rate: 2.30 }, { band: '31–40', rate: 3.20 }, { band: '41–50', rate: 5.00 }, { band: '51–60', rate: 7.80 }],
        inclusions: ['Death from any cause', 'Terminal illness (50% SA advance on diagnosis)', 'Accidental death (2× SA)', '36 critical illness conditions', 'Suicide after 12 months'],
        exclusions: ['Suicide within 12 months', 'Pre-existing conditions (waiting period)', 'Non-disclosure of material facts', 'Self-inflicted injury'],
      },
    ],
    mappingRuleRef: 'MAP-RULE-2026-0097', aggregateLives: 956,
    aggregateByCohort: [{ label: 'Executives', count: 52 }, { label: 'Management', count: 204 }, { label: 'Staff', count: 700 }],
    censusEffectiveDate: '2026-06-15', minGroupSizeRequired: 50,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-06-22T14:01:03Z',
    quotedPremium: 8_283_600, quotedPerLifePremium: 8_668, quotedLives: 956,
  },

  'PRO-2026-0103': {
    quoteId: 'QUO-2026-D007', quoteVersionId: 'QVER-2026-D007-V06', handoffId: 'HO-2026-0103',
    decisionBundleHash: 'd4e5f6a7b8c9012345678901bcdef2345678901bcdef2345678901bcdef234567',
    handoffAt: '2026-06-28T10:00:00Z', schemeFamily: 'GTL',
    broker: 'Aon India Insurance Brokers Pvt. Ltd.',
    productName: 'Group Term Life Insurance – Auto Sector', insurer: 'Tata AIA Life Insurance Co. Ltd.',
    tpa: 'N/A', productCode: 'GTL-AUTO-2026',
    policyPeriod: { from: '2026-07-15', to: '2027-07-14' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 78, femalePercent: 22 },
    ageBandMix: [{ band: '18–30', percent: 32 }, { band: '31–45', percent: 44 }, { band: '46–55', percent: 18 }, { band: '56+', percent: 6 }],
    locationMix: [{ city: 'Pune', percent: 48 }, { city: 'Chennai', percent: 30 }, { city: 'Gurugram', percent: 22 }],
    planTerms: [{
      planRef: 'PLN-GTL-AUTO', productName: 'Group Term Life – Auto Workforce',
      sumInsuredBasis: 'Multiple of Salary', sumInsuredValue: '5× Annual Salary',
      noEvidenceLimit: '₹60,00,000', rateCardRef: 'RC-GTL-2026-0059',
      contentHash: 'b14a7b8c92d3e4f5061728394a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3',
      productsCovered: ['Death Benefit', 'Accidental Total Permanent Disability'],
      riders: ['Accidental Death Benefit', 'Permanent Total Disability Rider'],
      freeCoverLimitDetail: 'FCL: ₹60,00,000. Includes occupational risk loading for manufacturing roles.',
      premiumRate: '₹3.90 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated with occupational loading',
      rateCardTable: [{ band: '18–30', rate: 2.60 }, { band: '31–40', rate: 3.50 }, { band: '41–50', rate: 5.20 }, { band: '51–60', rate: 8.00 }],
      inclusions: ['Death from any cause incl. occupational hazards', 'Accidental TPD benefit (equal to SA)', 'Suicide after 12-month waiting period', 'Industrial accidents'],
      exclusions: ['Suicide within 12 months', 'Wilful violation of safety norms', 'Non-disclosure', 'Participation in illegal activities'],
    }],
    mappingRuleRef: 'MAP-RULE-2026-0103', aggregateLives: 1520,
    aggregateByCohort: [{ label: 'Engineers & Supervisors', count: 320 }, { label: 'Skilled Workers', count: 890 }, { label: 'Support Staff', count: 310 }],
    censusEffectiveDate: '2026-06-30', minGroupSizeRequired: 100,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-06-28T10:01:15Z',
    quotedPremium: 11_856_000, quotedPerLifePremium: 7_800, quotedLives: 1520,
  },

  'PRO-2026-0089': {
    quoteId: 'QUO-2026-D010', quoteVersionId: 'QVER-2026-D010-V02', handoffId: 'HO-2026-0089',
    decisionBundleHash: '2c624232cdd221771294dfbb310acbc8a5ca8c1f7db52d1b9a7f2b2c7e1d0f3a',
    handoffAt: '2026-06-18T10:00:00Z', schemeFamily: 'GTL',
    broker: 'Gallagher India Insurance Brokers Pvt. Ltd.',
    productName: 'Group Term Life Insurance – Steel Sector', insurer: 'ICICI Prudential Life Insurance Co. Ltd.',
    tpa: 'N/A', productCode: 'GTL-STEEL-2026',
    policyPeriod: { from: '2026-07-01', to: '2027-06-30' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 85, femalePercent: 15 },
    ageBandMix: [{ band: '18–30', percent: 22 }, { band: '31–45', percent: 45 }, { band: '46–55', percent: 26 }, { band: '56+', percent: 7 }],
    locationMix: [{ city: 'Nagpur', percent: 40 }, { city: 'Raipur', percent: 35 }, { city: 'Bhilai', percent: 25 }],
    planTerms: [{
      planRef: 'PLN-GTL-STD', productName: 'Group Term Life – Standard',
      sumInsuredBasis: 'Multiple of Salary', sumInsuredValue: '3× Basic Salary',
      noEvidenceLimit: '₹50,00,000', rateCardRef: 'RC-GTL-2026-0031',
      contentHash: '19581e27de7ced00ff1ce50b2047e7a567c76b1cbaebabe5ef03f7c3017bb5b7',
      productsCovered: ['Death Benefit'],
      riders: ['Accidental Death Benefit'],
      freeCoverLimitDetail: 'FCL: ₹50,00,000. No medical evidence for steel-sector standard risk below limit.',
      premiumRate: '₹3.50 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated',
      rateCardTable: [{ band: '18–30', rate: 2.10 }, { band: '31–40', rate: 3.00 }, { band: '41–50', rate: 4.80 }, { band: '51–60', rate: 7.50 }],
      inclusions: ['Death from any cause', 'Industrial accidents', 'Occupational disease death', 'Accidental death (2× SA via rider)'],
      exclusions: ['Suicide within 12 months', 'Wilful exposure to occupational risk', 'Non-disclosure of pre-existing conditions', 'Alcohol/narcotic-related death'],
    }],
    mappingRuleRef: 'MAP-RULE-2026-0089', aggregateLives: 2100,
    aggregateByCohort: [{ label: 'Senior Management', count: 95 }, { label: 'Management', count: 505 }, { label: 'Workers', count: 1500 }],
    censusEffectiveDate: '2026-06-01', minGroupSizeRequired: 100,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-06-18T10:00:45Z',
    quotedPremium: 12_450_000, quotedPerLifePremium: 5_929, quotedLives: 2100,
  },

  'PRO-2026-0074': {
    quoteId: 'QUO-2026-D011', quoteVersionId: 'QVER-2026-D011-V01', handoffId: 'HO-2026-0074',
    decisionBundleHash: '7d793037a0760186574b0282f2f435e7b9d09b3e4b1c8a5d6f8e7c9b0a1d2e3f',
    handoffAt: '2026-06-10T08:30:00Z', schemeFamily: 'GTL',
    broker: 'Marsh India Insurance Brokers Pvt. Ltd.',
    productName: 'Group Term Life Insurance – Agri Workforce', insurer: 'Bajaj Allianz Life Insurance Co. Ltd.',
    tpa: 'N/A', productCode: 'GTL-AGRI-2026',
    policyPeriod: { from: '2026-07-01', to: '2027-06-30' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 70, femalePercent: 30 },
    ageBandMix: [{ band: '18–30', percent: 35 }, { band: '31–45', percent: 42 }, { band: '46–55', percent: 18 }, { band: '56+', percent: 5 }],
    locationMix: [{ city: 'Rajasthan', percent: 38 }, { city: 'Madhya Pradesh', percent: 32 }, { city: 'Uttar Pradesh', percent: 30 }],
    planTerms: [{
      planRef: 'PLN-GTL-AGRI', productName: 'Group Term Life – Agri Workforce',
      sumInsuredBasis: 'Flat Sum Insured', sumInsuredValue: '₹10,00,000',
      noEvidenceLimit: '₹10,00,000', rateCardRef: 'RC-GTL-2026-0012',
      contentHash: '3f79bb7b435b05321651daefd374cdc681dc06fad02cc37f4b7d47c8ee2d7e54',
      productsCovered: ['Death Benefit'],
      riders: ['Accidental Death Benefit'],
      freeCoverLimitDetail: 'FCL: ₹10,00,000. Full flat cover for agricultural workforce without medical evidence.',
      premiumRate: '₹1.80 / ₹1,000 SA / year', premiumRateBasis: 'Flat rate (simplified underwriting)',
      rateCardTable: [{ band: '18–35', rate: 1.50 }, { band: '36–50', rate: 2.20 }, { band: '51–60', rate: 3.80 }],
      inclusions: ['Death from any cause', 'Agricultural accidents', 'Snake bite / natural calamity', 'Accidental death (2× SA via rider)'],
      exclusions: ['Suicide within 12 months', 'Death under influence of alcohol', 'Participation in illegal activities'],
    }],
    mappingRuleRef: 'MAP-RULE-2026-0074', aggregateLives: 3450,
    aggregateByCohort: [{ label: 'Senior Staff', count: 150 }, { label: 'Field Workers', count: 3300 }],
    censusEffectiveDate: '2026-05-31', minGroupSizeRequired: 200,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-06-10T08:30:55Z',
    quotedPremium: 3_875_000, quotedPerLifePremium: 1_123, quotedLives: 3450,
  },

  'PRO-2026-0053': {
    quoteId: 'QUO-2026-D012', quoteVersionId: 'QVER-2026-D012-V04', handoffId: 'HO-2026-0053',
    decisionBundleHash: '1a79a4d60de6718e8e5b326e338ae533a1edd286a8a2b4e9b82b1c0c3c4d5e6f',
    handoffAt: '2026-05-20T11:00:00Z', schemeFamily: 'GTL',
    broker: 'Howden India Insurance Brokers Pvt. Ltd.',
    productName: 'Group Term Life Insurance – Retail', insurer: 'LIC of India',
    tpa: 'N/A', productCode: 'GTL-RETAIL-2026',
    policyPeriod: { from: '2026-06-01', to: '2027-05-31' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 48, femalePercent: 52 },
    ageBandMix: [{ band: '18–30', percent: 45 }, { band: '31–45', percent: 40 }, { band: '46–55', percent: 12 }, { band: '56+', percent: 3 }],
    locationMix: [{ city: 'Mumbai', percent: 30 }, { city: 'Delhi NCR', percent: 25 }, { city: 'Bengaluru', percent: 20 }, { city: 'Hyderabad', percent: 15 }, { city: 'Others', percent: 10 }],
    planTerms: [{
      planRef: 'PLN-GTL-RETAIL', productName: 'Group Term Life – Retail Workforce',
      sumInsuredBasis: 'Multiple of Salary', sumInsuredValue: '2× CTC',
      noEvidenceLimit: '₹30,00,000', rateCardRef: 'RC-GTL-2026-0008',
      contentHash: '2e7d2c03a9507ae265ecf5b5356885a53393a2029d241394997265a1a25aefc6',
      productsCovered: ['Death Benefit'],
      riders: ['Accidental Death Benefit'],
      freeCoverLimitDetail: 'FCL: ₹30,00,000. Standard retail-sector limit.',
      premiumRate: '₹2.50 / ₹1,000 SA / year', premiumRateBasis: 'Flat (young workforce)',
      rateCardTable: [{ band: '18–25', rate: 1.60 }, { band: '26–35', rate: 2.20 }, { band: '36–45', rate: 3.40 }, { band: '46–55', rate: 5.50 }],
      inclusions: ['Death from any cause', 'Accidental death (2× SA via rider)', 'Suicide after 12-month waiting period'],
      exclusions: ['Suicide within 12 months', 'Non-disclosure', 'Criminal activities'],
    }],
    mappingRuleRef: 'MAP-RULE-2026-0053', aggregateLives: 4800,
    aggregateByCohort: [{ label: 'Store Management', count: 600 }, { label: 'Floor Staff', count: 4200 }],
    censusEffectiveDate: '2026-05-01', minGroupSizeRequired: 250,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-05-20T11:00:28Z',
    quotedPremium: 19_200_000, quotedPerLifePremium: 4_000, quotedLives: 4800,
  },

  'PRO-2026-0041': {
    quoteId: 'QUO-2026-D013', quoteVersionId: 'QVER-2026-D013-V02', handoffId: 'HO-2026-0041',
    decisionBundleHash: '8d930f5e5c7a0b1e2f3d4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5',
    handoffAt: '2026-05-01T09:00:00Z', schemeFamily: 'GTL',
    broker: 'Gallagher India Insurance Brokers Pvt. Ltd.',
    productName: 'Group Term Life Insurance – Logistics', insurer: 'Kotak Mahindra Life Insurance Co. Ltd.',
    tpa: 'N/A', productCode: 'GTL-LOG-2026',
    policyPeriod: { from: '2026-05-15', to: '2027-05-14' },
    freeLookDays: 15, gracePeriodDays: 30,
    familyDefinition: 'Employee only', paymentMode: 'Annual – 1 Instalment',
    genderMix: { malePercent: 82, femalePercent: 18 },
    ageBandMix: [{ band: '18–30', percent: 38 }, { band: '31–45', percent: 44 }, { band: '46–55', percent: 15 }, { band: '56+', percent: 3 }],
    locationMix: [{ city: 'Delhi NCR', percent: 35 }, { city: 'Mumbai', percent: 28 }, { city: 'Chennai', percent: 22 }, { city: 'Kolkata', percent: 15 }],
    planTerms: [{
      planRef: 'PLN-GTL-LOG', productName: 'Group Term Life – Logistics',
      sumInsuredBasis: 'Flat Sum Insured', sumInsuredValue: '₹15,00,000',
      noEvidenceLimit: '₹15,00,000', rateCardRef: 'RC-GTL-2026-0003',
      contentHash: 'a87ff679a2f3e71d9181a67b7542122c9049c9e77a6d1bfb4a6c9785d0e7f8a9',
      productsCovered: ['Death Benefit'],
      riders: ['Accidental Death Benefit'],
      freeCoverLimitDetail: 'FCL: ₹15,00,000. Flat cover for logistics and transportation workforce.',
      premiumRate: '₹2.80 / ₹1,000 SA / year', premiumRateBasis: 'Age-band rated with transport loading',
      rateCardTable: [{ band: '18–30', rate: 1.90 }, { band: '31–40', rate: 2.70 }, { band: '41–50', rate: 4.20 }, { band: '51–60', rate: 6.80 }],
      inclusions: ['Death from any cause incl. road accidents', 'Accidental death (2× SA via rider)', 'Suicide after 12-month waiting period'],
      exclusions: ['Suicide within 12 months', 'Reckless driving / traffic violations leading to death', 'Non-disclosure', 'Alcohol/narcotics'],
    }],
    mappingRuleRef: 'MAP-RULE-2026-0041', aggregateLives: 1880,
    aggregateByCohort: [{ label: 'Management', count: 180 }, { label: 'Drivers & Handlers', count: 1700 }],
    censusEffectiveDate: '2026-04-01', minGroupSizeRequired: 100,
    reconcileStatus: 'PASSED', reconcileCheckedAt: '2026-05-01T09:00:18Z',
    quotedPremium: 7_520_000, quotedPerLifePremium: 4_000, quotedLives: 1880,
  },
};
// ─── Per-proposal parties tab seed data ───────────────────────────────────────

const DETAIL_PARTIES: Record<string, PartiesTabData> = {
  // PRO-2026-0158 — Orion Technocraft, client pre-linked from quote handoff
  'PRO-2026-0158': {
    mph: {
      companyName:       'Orion Technocraft Pvt. Ltd.',
      cin:               'U72200KA2018PTC112045',
      partyRef:          'PTY-2026-0094',
      kycStatus:         'VERIFIED',
      sanctionStatus:    'CLEAN',
      active:            true,
      registeredAddress: '4th Floor, Embassy Tech Village, Outer Ring Road, Bellandur, Bengaluru – 560 103',
      contactName:       'Kavya Iyer (Chief People Officer)',
      contactEmail:      'kavya.iyer@oriontechnocraft.com',
      gstin:             '29AABCO1234F1Z5',
      pan:               'AABCO1234F',
    },
    van: {
      primary: {
        bankName:         'HDFC Bank',
        accountType:      'Current',
        accountName:      'Orion Technocraft Pvt. Ltd.',
        virtualAccountNo: '9005010015000158',
        ifsc:             'HDFC0002134',
        micr:             '560240002',
        swift:            'HDFCINBBXXX',
        bankAddress:      'HDFC Bank, Outer Ring Road Branch, Bengaluru – 560 103',
      },
    },
  },

  // ── DEMO PROPOSAL ─────────────────────────────────────────────────────────
  'PRO-2026-0142': {
    mph: {
      companyName:       'Meridian Financial Services Pvt. Ltd.',
      cin:               'U67190MH2010PTC210456',
      partyRef:          'PTY-2026-0058',
      kycStatus:         'PENDING',
      sanctionStatus:    'CLEAN',
      active:            true,
      registeredAddress: '12th Floor, Maker Chambers IV, Nariman Point, Mumbai – 400 021',
      contactName:       'Suresh Pillai (Head – HR & Admin)',
      contactEmail:      'suresh.pillai@meridianfs.in',
    },
    van: {
      primary: {
        bankName: 'ICICI Bank',
        accountType: 'Current',
        accountName: 'Meridian Financial Services Pvt. Ltd.',
        virtualAccountNo: '9010012345678901',
        ifsc: 'ICIC0001234',
        micr: '400229011',
        swift: 'ICICINBBXXX',
        bankAddress: 'Maker Chambers IV, Nariman Point, Mumbai – 400 021',
      },
    },
  },

  'PRO-2026-0097': {
    mph: {
      companyName: 'Atlas Infrastructure Ltd.',
      cin: 'L45201MH2005PLC153234',
      partyRef: 'PTY-2026-0034',
      kycStatus: 'VERIFIED',
      sanctionStatus: 'CLEAN',
      active: true,
      registeredAddress: '5th Floor, Trade Centre, BKC, Mumbai – 400 051',
      contactName: 'Vikram Anand (Director, HR)',
      contactEmail: 'vikram.anand@atlasinfra.in',
    },
    van: {
      primary: {
        bankName: 'HDFC Bank',
        accountType: 'Current',
        accountName: 'Atlas Infrastructure Ltd.',
        virtualAccountNo: '9020023415000034',
        ifsc: 'HDFC0000060',
        micr: '400240001',
        swift: 'HDFCINBBXXX',
        bankAddress: 'Sandoz House, Dr. Annie Besant Road, Worli, Mumbai – 400 018',
      },
    },
  },
  'PRO-2026-0118': {
    mph: {
      companyName: 'Vertex Steelworks Pvt. Ltd.',
      cin: 'U27310GJ2003PTC043211',
      partyRef: 'PTY-2026-0041',
      kycStatus: 'PENDING',
      sanctionStatus: 'CLEAN',
      active: true,
      registeredAddress: 'Plot 14, Industrial Area Phase II, Surat – 395 010',
      contactName: 'Rajan Pillai (CFO)',
      contactEmail: 'rajan.pillai@vertexsteel.com',
    },
    van: {
      primary: {
        bankName: 'SBI',
        accountType: 'Current',
        accountName: 'Vertex Steelworks Pvt. Ltd.',
        virtualAccountNo: '9005010015000118',
        ifsc: 'SBIN0001234',
        micr: '395002001',
        swift: 'SBININBBXXX',
        bankAddress: 'Main Branch, Ring Road, Surat – 395 010',
      },
    },
  },
  'PRO-2026-0089': {
    mph: {
      companyName: 'Navratna Steel Corporation Ltd.',
      cin: 'L27100MH1999PLC118432',
      partyRef: 'PTY-2025-0091',
      kycStatus: 'VERIFIED',
      sanctionStatus: 'CLEAN',
      active: true,
      registeredAddress: 'Navratna House, Nariman Point, Mumbai – 400 021',
      contactName: 'Pradeep Joshi (VP – HR)',
      contactEmail: 'pradeep.joshi@navratnasteel.in',
      gstin: '27AABCN1234F1ZP',
      pan: 'AABCN1234F',
    },
    van: {
      primary: {
        bankName: 'ICICI Bank',
        accountType: 'Current',
        accountName: 'Navratna Steel Corporation Ltd.',
        virtualAccountNo: '9010010045000089',
        ifsc: 'ICIC0000104',
        micr: '400229002',
        swift: 'ICICINBBXXX',
        bankAddress: '1st Floor, Empire Complex, 414, S.B. Marg, Lower Parel, Mumbai – 400 013',
      },
      secondary: {
        bankName: 'Axis Bank',
        accountType: 'Current',
        accountName: 'Navratna Steel Corporation Ltd.',
        virtualAccountNo: '9030010045000089',
        ifsc: 'UTIB0CCH274',
        micr: '400211999',
        swift: 'AXISINBBA54',
        bankAddress: 'NPC-II, Gigaplex, Bldg No 1, Plot I.T.5, Airoli, Navi Mumbai – 400 708',
      },
    },
  },
  'PRO-2026-0074': {
    mph: {
      companyName: 'Bharat Crop Sciences Pvt. Ltd.',
      cin: 'U01403RJ2008PTC027651',
      partyRef: 'PTY-2026-0008',
      kycStatus: 'VERIFIED',
      sanctionStatus: 'CLEAN',
      active: true,
      registeredAddress: 'Village Kalyanpur, Sikar Road, Jaipur – 302 021',
      contactName: 'Geeta Agarwal (HR Manager)',
    },
    van: {
      primary: {
        bankName: 'Axis Bank',
        accountType: 'Current',
        accountName: 'Bharat Crop Sciences Pvt. Ltd.',
        virtualAccountNo: '9030020015000074',
        ifsc: 'UTIB0000302',
        micr: '302211001',
        swift: 'AXISINBBXXX',
        bankAddress: 'Jaipur Main Branch, MI Road, Jaipur – 302 001',
      },
    },
  },
  'PRO-2026-0041': {
    mph: {
      companyName: 'Eastwind Logistics Pvt. Ltd.',
      cin: 'U63090KA2010PTC054321',
      partyRef: 'PTY-2025-0076',
      kycStatus: 'PENDING',
      sanctionStatus: 'CLEAN',
      active: true,
      registeredAddress: 'Unit 7, Whitefield Industrial Estate, Bengaluru – 560 066',
      contactName: 'Amit Desai (Accounts)',
    },
    van: {
      primary: {
        bankName: 'HDFC Bank',
        accountType: 'Current',
        accountName: 'Eastwind Logistics Pvt. Ltd.',
        virtualAccountNo: '9020014145000041',
        ifsc: 'HDFC0001414',
        micr: '560240002',
        swift: 'HDFCINBBXXX',
        bankAddress: 'Whitefield Branch, Bengaluru – 560 066',
      },
    },
  },
  'PRO-2026-0053': {
    mph: {
      companyName: 'Sunrise Energy Solutions Ltd.',
      cin: 'L40100GJ2014PLC080432',
      partyRef: 'PTY-2026-0019',
      kycStatus: 'VERIFIED',
      sanctionStatus: 'POTENTIAL',
      active: false,
      registeredAddress: 'B-12, Solar Park, Gandhinagar – 382 010',
      contactName: 'Kumar Venu (Compliance)',
      contactEmail: 'kumar.venu@sunriseenergy.in',
      potentialMatches: [
        { listName: 'OFAC SDN List',       matchedName: 'Sunrise Energy Solutions FZE', score: 73 },
        { listName: 'UN Consolidated List', matchedName: 'Sunrise Energy Holding Ltd.',   score: 61 },
      ],
    },
    van: {
      primary: {
        bankName: 'Bank of Baroda',
        accountType: 'Current',
        accountName: 'Sunrise Energy Solutions Ltd.',
        virtualAccountNo: '9040010105000053',
        ifsc: 'BARB0GANDHI',
        micr: '382012001',
        swift: 'BARBINBBXXX',
        bankAddress: 'Sector 11, Gandhinagar – 382 010',
      },
    },
  },
  // PRO-2026-0131 — Novus Retail, INITIATED: no client linked yet (party not yet assigned at handoff)
  // partiesTab is intentionally omitted — the client link UI will be shown

  // PRO-2026-0103 — Pinnacle Auto Components, READY_TO_ISSUE
  'PRO-2026-0103': {
    mph: {
      companyName: 'Pinnacle Auto Components Pvt. Ltd.',
      cin: 'U34300MH2012PTC231045',
      partyRef: 'PTY-2026-0071',
      kycStatus: 'VERIFIED',
      sanctionStatus: 'CLEAN',
      active: true,
      registeredAddress: 'Plot 22, MIDC Chakan Phase II, Pune – 410 501',
      contactName: 'Vikram Joshi (CFO)',
      contactEmail: 'vikram.joshi@pinnacleauto.in',
      gstin: '27AABCP1234F1ZQ',
      pan: 'AABCP1234F',
    },
    van: {
      primary: {
        bankName: 'HDFC Bank',
        accountType: 'Current',
        accountName: 'Pinnacle Auto Components Pvt. Ltd.',
        virtualAccountNo: '9020022105000103',
        ifsc: 'HDFC0000221',
        micr: '411240003',
        swift: 'HDFCINBBXXX',
        bankAddress: 'Chakan Branch, Pune – 410 501',
      },
    },
  },

  // PRO-2026-0144 — Kestrel Power Transmission, REJECTED (handoff failed)
  'PRO-2026-0144': {
    mph: {
      companyName: 'Kestrel Power Transmission Ltd.',
      cin: 'L40109GJ2009PLC056321',
      partyRef: 'PTY-2026-0078',
      kycStatus: 'PENDING',
      sanctionStatus: 'CLEAN',
      active: true,
      registeredAddress: 'Power House Road, Vadodara – 390 003',
      contactName: 'Sunil Rao (HR Director)',
      contactEmail: 'sunil.rao@kestrelpwr.in',
    },
  },
};

// ─── Per-proposal history tab seed data ───────────────────────────────────────

// Compact history entry factory
const he = (
  id: string, ts: string, event: HistoryEventType,
  actor: string, detail: string, target?: string,
): HistoryEntry => ({ id, ts, event, actor, detail, ...(target ? { target } : {}) });

const DETAIL_HISTORY: Record<string, HistoryTabData> = {
  // ── DEMO PROPOSAL ─────────────────────────────────────────────────────────
  'PRO-2026-0142': {
    totalCount: 6,
    entries: [
      he('h0142-6','2026-07-05T15:30:00Z','FUNDS_CONFIRMED',      'Treasury',       'RTGS2026MFS00201 (₹42.0L) matched and confirmed — full employer payment.', 'RTGS2026MFS00201'),
      he('h0142-5','2026-07-05T15:00:00Z','BILL_RAISED',          'AutoUW Engine',  'Final invoice raised — ₹42.0L (12 quoted lives × ₹3.5L per life, incl. GST).'),
      he('h0142-4','2026-07-02T10:00:00Z','REQUIREMENT_OPENED',   'Riley Ops',      'Proposal setup completed — deal config, signatories and scheme terms locked.', 'PROPOSAL_CONFIG'),
      he('h0142-5','2026-07-02T10:30:00Z','CENSUS_UPLOADED',      'Suresh Pillai',  'Batch MFS-2026-BATCH-001 uploaded (12 rows).', 'MFS-2026-BATCH-001'),
      he('h0142-4','2026-07-01T09:05:00Z','REQUIREMENT_OPENED',   'System',         'DOCUMENT_COLLECTION requirement opened.',    'DOCUMENT_COLLECTION'),
      he('h0142-3','2026-07-01T09:04:00Z','REQUIREMENT_OPENED',   'System',         'KYC_VERIFICATION requirement opened.',       'KYC_VERIFICATION'),
      he('h0142-2','2026-07-01T09:01:00Z','REQUIREMENT_OPENED',   'System',         '6 requirements opened on proposal initiation.'),
      he('h0142-1','2026-07-01T09:00:00Z','PROPOSAL_OPENED',      'System',         'Proposal received from Meridian Financial Services Pvt. Ltd. and opened for underwriting.'),
    ],
  },

  // PRO-2026-0118 — Vertex Steelworks, UNDER_PROCESSING
  'PRO-2026-0118': {
    totalCount: 17,
    entries: [
      he('h0118-17','2026-06-30T11:30:00Z','REQUIREMENT_CLOSED',   'System',       'FUNDS_INITIAL closed — initial receipt confirmed.',            'FUNDS_INITIAL'),
      he('h0118-16','2026-06-30T11:00:00Z','FUNDS_CONFIRMED',      'Treasury',     'NEFT202630000123 (₹55.2L) matched and confirmed.',            'NEFT202630000123'),
      he('h0118-15','2026-06-29T09:15:00Z','DOCUMENT_APPROVED',    'Anita Sharma', 'Vertex_SBI_CC.pdf approved by compliance.',                   'CHEQUE'),
      he('h0118-14','2026-06-29T09:00:00Z','DOCUMENT_APPROVED',    'Anita Sharma', 'MPF_Vertex_2026.pdf approved by compliance.',                 'MPF'),
      he('h0118-13','2026-06-28T14:30:00Z','STATUS_CHANGED',       'System',       'Status changed: DRAFT → UNDER_PROCESSING.'),
      he('h0118-12','2026-06-28T14:15:00Z','MEMBER_EVALUATED',     'AutoUW Engine','VTX-M-013 routed to REJECTED.',                               'VTX-M-013'),
      he('h0118-11','2026-06-28T14:12:00Z','MEMBER_EVALUATED',     'AutoUW Engine','VTX-M-017 routed to FAILED.',                                 'VTX-M-017'),
      he('h0118-10','2026-06-28T14:10:00Z','MEMBER_EVALUATED',     'AutoUW Engine','VTX-M-011 routed to IN_ASSESSMENT (3 open items).',            'VTX-M-011'),
      he('h0118-09','2026-06-28T14:07:00Z','MEMBER_EVALUATED',     'AutoUW Engine','VTX-M-007 routed to REPAIR (1 open item).',                   'VTX-M-007'),
      he('h0118-08','2026-06-28T14:04:00Z','MEMBER_EVALUATED',     'AutoUW Engine','VTX-M-005 routed to IN_ASSESSMENT (2 open items).',            'VTX-M-005'),
      he('h0118-07','2026-06-28T11:20:00Z','DOCUMENT_COLLECTED',   'Rajan Pillai', 'Vertex_SBI_CC.pdf attached to pack.',                         'CHEQUE'),
      he('h0118-06','2026-06-28T11:15:00Z','DOCUMENT_COLLECTED',   'Rajan Pillai', 'BoardRes_Vertex.pdf attached to pack.',                       'BOARDRES'),
      he('h0118-05','2026-06-28T11:00:00Z','DOCUMENT_COLLECTED',   'Rajan Pillai', 'MPF_Vertex_2026.pdf attached to pack.',                       'MPF'),
      he('h0118-04','2026-06-28T10:00:00Z','CENSUS_UPLOADED',      'Rajan Pillai', 'Batch VS-2026-BATCH-001 uploaded (24 rows).',                'VS-2026-BATCH-001'),
      he('h0118-03','2026-06-28T09:02:00Z','REQUIREMENT_OPENED',   'System',       'FUNDS_INITIAL requirement opened.',                           'FUNDS_INITIAL'),
      he('h0118-02','2026-06-28T09:01:00Z','REQUIREMENT_OPENED',   'System',       'DOCS requirement opened.',                                    'DOCS'),
      he('h0118-01','2026-06-28T09:00:00Z','PROPOSAL_OPENED',      'System',       'Proposal received from Vertex Steelworks Pvt. Ltd. and opened for underwriting.'),
    ],
  },

  // PRO-2026-0097 — Atlas Infrastructure, READY_TO_ISSUE
  'PRO-2026-0097': {
    totalCount: 19,
    entries: [
      he('h0097-19','2026-07-01T16:30:00Z','STATUS_CHANGED',       'System',       'Status changed: UNDER_PROCESSING → READY_TO_ISSUE.'),
      he('h0097-18','2026-07-01T16:00:00Z','MINT_GATE_PASSED',     'System',       'All 5 requirements closed — proposal cleared for issuance.'),
      he('h0097-17','2026-07-01T15:00:00Z','REQUIREMENT_CLOSED',   'System',       'FUNDS_RECEIPT closed — funding confirmed.',                   'FUNDS_RECEIPT'),
      he('h0097-16','2026-07-01T14:15:00Z','FUNDS_CONFIRMED',      'Treasury',     'NEFT202630005678 (₹7.43L) matched — partial employee batch.', 'NEFT202630005678'),
      he('h0097-15','2026-07-01T10:30:00Z','FUNDS_CONFIRMED',      'Treasury',     'RTGS202630001234 (₹75.0L) matched — employer tranche.',       'RTGS202630001234'),
      he('h0097-14','2026-06-24T09:10:00Z','SNAPSHOT_FROZEN',      'Vikram Anand', 'Signatory snapshot frozen with 2 designated signers.'),
      he('h0097-13','2026-06-24T09:05:00Z','SIGNATORY_DESIGNATED', 'Vikram Anand', 'Ritu Sharma (Compliance Head) designated as second signer.', 'SIG-0097-2'),
      he('h0097-12','2026-06-24T09:00:00Z','SIGNATORY_DESIGNATED', 'Vikram Anand', 'Vikram Anand (Director, HR) designated as first signer.',    'SIG-0097-1'),
      he('h0097-11','2026-06-23T14:00:00Z','CENSUS_PRICED',        'AutoUW Engine','956 members priced. Billed amount: ₹82.8L.',                  'AI-2026-BATCH-003'),
      he('h0097-10','2026-06-23T11:00:00Z','DOCUMENT_APPROVED',    'Anita Sharma', 'Atlas_KYC_Director.pdf approved.',                           'KYC'),
      he('h0097-09','2026-06-23T10:50:00Z','DOCUMENT_APPROVED',    'Anita Sharma', 'ATLAS_ICICI_CC.pdf approved.',                               'CHEQUE'),
      he('h0097-08','2026-06-23T10:40:00Z','DOCUMENT_APPROVED',    'Anita Sharma', 'ATLAS_GST_27AABCA1234.pdf approved.',                        'GST'),
      he('h0097-07','2026-06-23T09:00:00Z','DOCUMENT_APPROVED',    'Anita Sharma', 'BoardRes_Atlas_Jun26.pdf approved.',                         'BOARDRES'),
      he('h0097-06','2026-06-23T08:50:00Z','DOCUMENT_APPROVED',    'Anita Sharma', 'MPF_Atlas_2026.pdf approved.',                               'MPF'),
      he('h0097-05','2026-06-22T14:00:00Z','CENSUS_UPLOADED',      'Kapil Mehra',  'Batch AI-2026-BATCH-003 uploaded (958 rows).',               'AI-2026-BATCH-003'),
      he('h0097-04','2026-06-22T10:25:00Z','DOCUMENT_COLLECTED',   'Kapil Mehra',  'Atlas_KYC_Director.pdf attached to pack.',                   'KYC'),
      he('h0097-03','2026-06-22T10:00:00Z','DOCUMENT_COLLECTED',   'Kapil Mehra',  'MPF_Atlas_2026.pdf and 5 supporting docs attached to pack.', 'MPF'),
      he('h0097-02','2026-06-20T09:01:00Z','REQUIREMENT_OPENED',   'System',       '5 requirements opened on proposal initiation.'),
      he('h0097-01','2026-06-20T09:00:00Z','PROPOSAL_OPENED',      'System',       'Proposal received from Atlas Infrastructure Ltd. and opened for underwriting.'),
    ],
  },

  // PRO-2026-0089 — Navratna Steel, ISSUED
  'PRO-2026-0089': {
    totalCount: 12,
    entries: [
      he('h0089-12','2026-06-18T10:00:00Z','STATUS_CHANGED',       'System',       'Status changed: READY_TO_ISSUE → ISSUED.'),
      he('h0089-11','2026-06-17T16:30:00Z','MINT_GATE_PASSED',     'System',       'All requirements closed — proposal cleared for issuance.'),
      he('h0089-10','2026-06-16T11:00:00Z','SHORTFALL_ACKNOWLEDGED','Priya Iyer',  'MPH Float shortfall of ₹1L acknowledged. Issuance authorised.','FUNDS_RECEIPT'),
      he('h0089-09','2026-06-15T10:00:00Z','SNAPSHOT_FROZEN',      'Pradeep Joshi','Signatory snapshot frozen.'),
      he('h0089-08','2026-06-14T09:00:00Z','CENSUS_PRICED',        'AutoUW Engine','1,350 members priced. Billed amount: ₹1.24Cr.',              'NV-2026-BATCH-002'),
      he('h0089-07','2026-06-13T11:30:00Z','FUNDS_CONFIRMED',      'Treasury',     'NEFT202620009877 (₹14.5L) matched — MPH Float tranche.',     'NEFT202620009877'),
      he('h0089-06','2026-06-13T09:00:00Z','FUNDS_CONFIRMED',      'Treasury',     'RTGS202620009876 (₹1.10Cr) matched — employer tranche.',     'RTGS202620009876'),
      he('h0089-05','2026-06-12T10:00:00Z','DOCUMENT_APPROVED',    'Kavya Menon',  'All 5 required documents approved.',                         'DOCS'),
      he('h0089-04','2026-06-12T09:30:00Z','DOCUMENT_COLLECTED',   'Sita Krishnan','All 5 required documents collected.',                        'DOCS'),
      he('h0089-03','2026-06-12T09:10:00Z','CENSUS_UPLOADED',      'Sita Krishnan','Batch NV-2026-BATCH-002 uploaded (1,354 rows).',             'NV-2026-BATCH-002'),
      he('h0089-02','2026-06-12T09:01:00Z','REQUIREMENT_OPENED',   'System',       '5 requirements opened on proposal initiation.'),
      he('h0089-01','2026-06-12T09:00:00Z','PROPOSAL_OPENED',      'System',       'Proposal received from Navratna Steel Corporation Ltd. and opened for underwriting.'),
    ],
  },

  // PRO-2026-0074 — Bharat Crop, COMPLETED
  'PRO-2026-0074': {
    totalCount: 8,
    entries: [
      he('h0074-8','2026-05-28T09:00:00Z','STATUS_CHANGED',     'System',       'Status changed: ISSUED → COMPLETED.'),
      he('h0074-7','2026-05-27T16:00:00Z','MINT_GATE_PASSED',   'System',       'All requirements closed — proposal cleared for issuance.'),
      he('h0074-6','2026-05-24T10:00:00Z','SNAPSHOT_FROZEN',    'Nirmala Rao',  'Signatory snapshot frozen.'),
      he('h0074-5','2026-05-23T14:00:00Z','CENSUS_PRICED',      'AutoUW Engine','520 members priced. Billed amount: ₹38.8L.','BHR-2026-BATCH-001'),
      he('h0074-4','2026-05-22T08:30:00Z','FUNDS_CONFIRMED',    'Treasury',     'NEFT202610004521 (₹38.8L) matched.',        'NEFT202610004521'),
      he('h0074-3','2026-05-21T11:00:00Z','DOCUMENT_APPROVED',  'Team Lead',    'All 4 documents approved.',                 'DOCS'),
      he('h0074-2','2026-05-20T09:01:00Z','REQUIREMENT_OPENED', 'System',       '4 requirements opened on proposal initiation.'),
      he('h0074-1','2026-05-20T09:00:00Z','PROPOSAL_OPENED',    'System',       'Proposal received from Bharat Crop Sciences Pvt. Ltd. and opened for underwriting.'),
    ],
  },

  // PRO-2026-0041 — Eastwind, EXPIRED
  'PRO-2026-0041': {
    totalCount: 5,
    entries: [
      he('h0041-5','2026-06-10T00:00:00Z','PROPOSAL_EXPIRED',   'System',       'Proposal expired after 60-day inactivity window. KYC was still pending.'),
      he('h0041-4','2026-04-12T09:00:00Z','NOTE_ADDED',         'Amit Desai',   'Client awaiting Board approval for policy. Expected resolution: end of April.'),
      he('h0041-3','2026-04-10T09:00:00Z','DOCUMENT_COLLECTED', 'Amit Desai',   'MPF draft attached — not yet approved.',    'MPF'),
      he('h0041-2','2026-04-10T09:01:00Z','REQUIREMENT_OPENED', 'System',       '5 requirements opened on proposal initiation.'),
      he('h0041-1','2026-04-10T09:00:00Z','PROPOSAL_OPENED',    'System',       'Proposal received from Eastwind Logistics Pvt. Ltd. and opened for underwriting.'),
    ],
  },

  // PRO-2026-0053 — Sunrise, WITHDRAWN
  'PRO-2026-0053': {
    totalCount: 6,
    entries: [
      he('h0053-6','2026-05-03T11:00:00Z','PROPOSAL_WITHDRAWN', 'Kumar Venu',   'Proposal withdrawn by MPH. Reason: company is undergoing restructuring.'),
      he('h0053-5','2026-04-25T10:00:00Z','NOTE_ADDED',         'UW Team',      'Sanction screening returned POTENTIAL flag on one director. Awaiting MPH response.'),
      he('h0053-4','2026-04-22T09:15:00Z','DOCUMENT_COLLECTED', 'Kumar Venu',   'Sunrise_PNB_CC.pdf attached to pack.',      'CHEQUE'),
      he('h0053-3','2026-04-22T09:10:00Z','DOCUMENT_COLLECTED', 'Kumar Venu',   'Sunrise_BoardRes.pdf attached to pack.',    'BOARDRES'),
      he('h0053-2','2026-04-22T09:01:00Z','REQUIREMENT_OPENED', 'System',       '5 requirements opened on proposal initiation.'),
      he('h0053-1','2026-04-22T09:00:00Z','PROPOSAL_OPENED',    'System',       'Proposal received from Sunrise Energy Solutions Ltd. and opened for underwriting.'),
    ],
  },
};

// ─── Per-proposal documents tab seed data ─────────────────────────────────────

const DETAIL_DOCUMENTS: Record<string, DocumentsTabData> = {
  // ── DEMO PROPOSAL — nothing uploaded; MPF & Board Res need Senior Ops approval;
  // Cancelled Cheque is auto-approved (no-approval policy) to demo both flows ────
  'PRO-2026-0142': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'MISSING', 'Signed MPF required before consent can be dispatched', 'senior_ops'),
      rr('boardres','Board Resolution',            'MISSING', undefined, 'senior_ops'),
      rr('gst',     'GST Certificate',             'MISSING', undefined, 'senior_ops'),
      rr('cheque',  'Cancelled Cheque',            'MISSING', 'Bank details verification — auto-approved on upload', 'none'),
      rr('edl',     'Employee Declaration List',   'MISSING', undefined, 'senior_ops'),
    ],
    documents: [],
  },

  // PRO-2026-0097 — ready to issue; all docs present, EDL still COLLECTED (not yet approved)
  'PRO-2026-0097': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'APPROVED'),
      rr('boardres','Board Resolution',            'APPROVED'),
      rr('gst',     'GST Certificate',             'APPROVED'),
      rr('cheque',  'Cancelled Cheque',            'APPROVED'),
      rr('edl',     'Employee Declaration List',   'COLLECTED'),
      rr('kyc',     'KYC — Authorised Signatory',  'APPROVED'),
    ],
    documents: [
      dd('doc-0097-1','mpf',    'Master Proposal Form',     'MPF_Atlas_2026.pdf',            'APPROVED',  true,  '2026-06-22T10:00:00Z','Kapil Mehra',  '2026-06-20'),
      dd('doc-0097-2','boardres','Board Resolution',         'BoardRes_Atlas_Jun26.pdf',       'APPROVED',  true,  '2026-06-22T10:10:00Z','Kapil Mehra',  '2026-06-20'),
      dd('doc-0097-3','gst',    'GST Certificate',           'ATLAS_GST_27AABCA1234.pdf',     'APPROVED',  false, '2026-06-22T10:15:00Z','Kapil Mehra'),
      dd('doc-0097-4','cheque', 'Cancelled Cheque',          'ATLAS_ICICI_CC.pdf',            'APPROVED',  false, '2026-06-22T10:20:00Z','Kapil Mehra'),
      dd('doc-0097-5','edl',    'Employee Declaration List', 'Atlas_EDL_956members.xlsx',     'COLLECTED', false, '2026-06-24T14:00:00Z','Priya Nair'),
      dd('doc-0097-6','kyc',    'KYC — Authorised Signatory','Atlas_KYC_Director.pdf',        'APPROVED',  false, '2026-06-22T10:25:00Z','Kapil Mehra'),
    ],
  },

  // PRO-2026-0118 — under processing; 2 required docs still missing
  'PRO-2026-0118': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'APPROVED'),
      rr('boardres','Board Resolution',            'COLLECTED'),
      rr('gst',     'GST Certificate',             'MISSING'),
      rr('cheque',  'Cancelled Cheque',            'APPROVED'),
      rr('edl',     'Employee Declaration List',   'MISSING'),
    ],
    documents: [
      dd('doc-0118-1','mpf',    'Master Proposal Form','MPF_Vertex_2026.pdf',       'APPROVED',  true,  '2026-06-28T11:00:00Z','Rajan Pillai','2026-06-27'),
      dd('doc-0118-2','boardres','Board Resolution',   'BoardRes_Vertex.pdf',       'COLLECTED', true,  '2026-06-28T11:15:00Z','Rajan Pillai','2026-06-26'),
      dd('doc-0118-3','cheque', 'Cancelled Cheque',    'Vertex_SBI_CC.pdf',         'APPROVED',  false, '2026-06-28T11:20:00Z','Rajan Pillai'),
    ],
  },

  // PRO-2026-0089 — issued; all docs approved, full set
  'PRO-2026-0089': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'APPROVED'),
      rr('boardres','Board Resolution',            'APPROVED'),
      rr('gst',     'GST Certificate',             'APPROVED'),
      rr('cheque',  'Cancelled Cheque',            'APPROVED'),
      rr('edl',     'Employee Declaration List',   'APPROVED'),
    ],
    documents: [
      dd('doc-0089-1','mpf',    'Master Proposal Form',     'MPF_Navratna_2026.pdf',  'APPROVED', true,  '2026-06-12T09:30:00Z','Sita Krishnan','2026-06-10'),
      dd('doc-0089-2','boardres','Board Resolution',         'Navratna_BoardRes.pdf',  'APPROVED', true,  '2026-06-12T09:35:00Z','Sita Krishnan','2026-06-10'),
      dd('doc-0089-3','gst',    'GST Certificate',           'Navratna_GST.pdf',       'APPROVED', false, '2026-06-12T09:40:00Z','Sita Krishnan'),
      dd('doc-0089-4','cheque', 'Cancelled Cheque',          'Navratna_HDFC_CC.pdf',   'APPROVED', false, '2026-06-12T09:45:00Z','Sita Krishnan'),
      dd('doc-0089-5','edl',    'Employee Declaration List', 'Navratna_EDL_1350.xlsx', 'APPROVED', false, '2026-06-12T10:00:00Z','Sita Krishnan'),
    ],
  },

  // PRO-2026-0074 — completed; full set
  'PRO-2026-0074': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'APPROVED'),
      rr('boardres','Board Resolution',            'APPROVED'),
      rr('gst',     'GST Certificate',             'APPROVED'),
      rr('cheque',  'Cancelled Cheque',            'APPROVED'),
      rr('edl',     'Employee Declaration List',   'APPROVED'),
    ],
    documents: [
      dd('doc-0074-1','mpf',    'Master Proposal Form',     'MPF_Bharat_2026.pdf',     'APPROVED', true,  '2026-05-20T10:00:00Z','Nirmala Rao','2026-05-19'),
      dd('doc-0074-2','boardres','Board Resolution',         'Bharat_BoardRes.pdf',     'APPROVED', true,  '2026-05-20T10:05:00Z','Nirmala Rao','2026-05-19'),
      dd('doc-0074-3','gst',    'GST Certificate',           'Bharat_GST_29AABCB.pdf',  'APPROVED', false, '2026-05-20T10:08:00Z','Nirmala Rao'),
      dd('doc-0074-4','cheque', 'Cancelled Cheque',          'Bharat_Axis_CC.pdf',      'APPROVED', false, '2026-05-20T10:10:00Z','Nirmala Rao'),
      dd('doc-0074-5','edl',    'Employee Declaration List', 'Bharat_EDL_520.xlsx',     'APPROVED', false, '2026-05-20T10:15:00Z','Nirmala Rao'),
    ],
  },

  // PRO-2026-0041 — expired; most docs never collected
  'PRO-2026-0041': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'COLLECTED', 'Received but not approved before expiry'),
      rr('boardres','Board Resolution',            'MISSING'),
      rr('gst',     'GST Certificate',             'MISSING'),
      rr('cheque',  'Cancelled Cheque',            'MISSING'),
      rr('edl',     'Employee Declaration List',   'MISSING'),
    ],
    documents: [
      dd('doc-0041-1','mpf','Master Proposal Form','Eastwind_MPF_Draft.pdf','COLLECTED',false,'2026-04-10T09:00:00Z','Amit Desai'),
    ],
  },

  // PRO-2026-0053 — withdrawn mid-process; some docs collected, two still missing
  'PRO-2026-0053': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'APPROVED'),
      rr('boardres','Board Resolution',            'COLLECTED'),
      rr('cheque',  'Cancelled Cheque',            'APPROVED'),
      rr('gst',     'GST Certificate',             'MISSING'),
      rr('edl',     'Employee Declaration List',   'MISSING'),
    ],
    documents: [
      dd('doc-0053-1','mpf',    'Master Proposal Form','Sunrise_MPF.pdf',       'APPROVED',  true,  '2026-04-22T09:00:00Z','Kumar Venu','2026-04-21'),
      dd('doc-0053-2','boardres','Board Resolution',   'Sunrise_BoardRes.pdf',  'COLLECTED', false, '2026-04-22T09:10:00Z','Kumar Venu'),
      dd('doc-0053-3','cheque', 'Cancelled Cheque',    'Sunrise_PNB_CC.pdf',    'APPROVED',  false, '2026-04-22T09:15:00Z','Kumar Venu'),
    ],
  },

  // PRO-2026-0131 — new proposal; no documents collected yet
  'PRO-2026-0131': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'MISSING'),
      rr('boardres','Board Resolution',            'MISSING'),
      rr('gst',     'GST Certificate',             'MISSING'),
      rr('cheque',  'Cancelled Cheque',            'MISSING'),
      rr('edl',     'Employee Declaration List',   'MISSING'),
    ],
    documents: [],
  },

  // PRO-2026-0103 — Pinnacle Auto Components, READY_TO_ISSUE; all docs approved
  'PRO-2026-0103': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'APPROVED'),
      rr('boardres','Board Resolution',            'APPROVED'),
      rr('gst',     'GST Certificate',             'APPROVED'),
      rr('cheque',  'Cancelled Cheque',            'APPROVED'),
      rr('edl',     'Employee Declaration List',   'APPROVED'),
    ],
    documents: [
      dd('doc-0103-1','mpf',    'Master Proposal Form',     'MPF_Pinnacle_AC_2026.pdf',  'APPROVED', true,  '2026-06-18T11:00:00Z','Rohit Varma','2026-06-17'),
      dd('doc-0103-2','boardres','Board Resolution',         'PAC_BoardRes_Jun26.pdf',    'APPROVED', true,  '2026-06-18T11:10:00Z','Rohit Varma','2026-06-17'),
      dd('doc-0103-3','gst',    'GST Certificate',           'PAC_GST_27AACCP1234.pdf',   'APPROVED', false, '2026-06-18T11:15:00Z','Rohit Varma'),
      dd('doc-0103-4','cheque', 'Cancelled Cheque',          'PAC_Kotak_CC.pdf',          'APPROVED', false, '2026-06-18T11:20:00Z','Rohit Varma'),
      dd('doc-0103-5','edl',    'Employee Declaration List', 'PAC_EDL_42members.xlsx',    'APPROVED', false, '2026-06-20T14:00:00Z','Anjali Sinha'),
    ],
  },

  // PRO-2026-0158 — Orion Technocraft, INITIATED; no documents collected yet
  'PRO-2026-0158': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'MISSING', 'Signed MPF required before consent can be dispatched', 'senior_ops'),
      rr('boardres','Board Resolution',            'MISSING', undefined, 'senior_ops'),
      rr('gst',     'GST Certificate',             'MISSING', undefined, 'senior_ops'),
      rr('cheque',  'Cancelled Cheque',            'MISSING', 'Bank details verification — auto-approved on upload', 'none'),
      rr('edl',     'Employee Declaration List',   'MISSING', undefined, 'senior_ops'),
    ],
    documents: [],
  },

  // PRO-2026-0144 — Kestrel Power, REJECTED at intake; no requirements raised
  'PRO-2026-0144': {
    requiredPack: [],
    documents: [],
  },

  // PRO-2026-0147 — Pinnacle Pharma, INITIATED; MPF submitted with quote, rest pending
  'PRO-2026-0147': {
    requiredPack: [
      rr('mpf',     'Master Proposal Form',       'COLLECTED', 'Submitted with quote handoff bundle', 'senior_ops'),
      rr('boardres','Board Resolution',            'MISSING',   undefined, 'senior_ops'),
      rr('gst',     'GST Certificate',             'MISSING',   undefined, 'senior_ops'),
      rr('cheque',  'Cancelled Cheque',            'MISSING',   'Bank details verification — auto-approved on upload', 'none'),
      rr('edl',     'Employee Declaration List',   'MISSING',   undefined, 'senior_ops'),
    ],
    documents: [
      dd('doc-0147-1','mpf','Master Proposal Form','Pinnacle_Pharma_MPF_Draft.pdf','COLLECTED',false,'2026-07-09T15:30:00Z','Anjali Sinha'),
    ],
  },
};

// ─── Per-proposal funds tab seed data ────────────────────────────────────────

const DETAIL_FUNDS: Record<string, FundsTabData> = {
  // ── DEMO PROPOSAL — freshly created, no bill raised yet ─────────────────────
  'PRO-2026-0142': {
    requirementStatus: 'CLOSED',
    billedAmount:      60_900,
    currency:          'INR',
    floatBalance:      85_900,   // 60,900 collected + 25,000 pre-existing balance
    laneBreakdown: [
      { lane: 'STP',  label: 'Auto-priced (clean)',   lives: 17, premium: 53_850 },
      { lane: 'NSTP', label: 'Resolved at base',       lives:  2, premium:  7_050 },
    ],
    legs: [
      { id: 'leg-0142-1', source: 'EMPLOYER', label: 'Employer Contribution', expectedAmount: 60_900, collectedAmount: 60_900, status: 'REALIZED', transactionRef: 'RTGS2026MFS00201', valueDateCutoff: '2026-07-08' },
    ],
    reconciliation: [
      { id: 'rec-0142-1', amount: 60_900, utr: 'RTGS2026MFS00201', receivedAt: '2026-07-05T15:30:00Z', isRealized: true, remarks: 'Employer full payment — invoice settled' },
    ],
  },

  // PRO-2026-0097 — active (unacknowledged) shortfall on employee leg; IN_PROGRESS
  'PRO-2026-0097': {
    requirementStatus: 'IN_PROGRESS',
    billedAmount: 147_600,
    currency: 'INR',
    floatBalance: 147_200,   // 147,200 collected (400 shortfall covered by float applied)
    laneBreakdown: [
      { lane: 'STP',  label: 'Auto-priced (clean)',   lives: 27, premium: 132_600 },
      { lane: 'NSTP', label: 'Resolved at base',       lives:  3, premium:  15_000 },
    ],
    legs: [
      { id: 'leg-0097-1', source: 'EMPLOYER',  label: 'Employer Contribution', expectedAmount: 140_000, collectedAmount: 140_000, status: 'REALIZED', transactionRef: 'RTGS202630001234', valueDateCutoff: '2026-07-05' },
      { id: 'leg-0097-2', source: 'EMPLOYEE',  label: 'Employee Contribution', expectedAmount:   7_600, collectedAmount:   7_200, status: 'PARTIAL', valueDateCutoff: '2026-07-05'  },
    ],
    shortfall: { legId: 'leg-0097-2', legLabel: 'Employee Contribution', amount: 400 },
    reconciliation: [
      { id: 'rec-0097-1', amount: 140_000, utr: 'RTGS202630001234', receivedAt: '2026-07-01T10:30:00Z', isRealized: true, remarks: 'Employer initial receipt' },
      { id: 'rec-0097-2', amount:   7_200, utr: 'NEFT202630005678', receivedAt: '2026-07-01T14:15:00Z', isRealized: true, remarks: 'Employee batch — partial' },
    ],
  },

  // PRO-2026-0118 — clean, fully realized, no shortfall
  'PRO-2026-0118': {
    requirementStatus: 'CLOSED',
    billedAmount: 57_360,
    currency: 'INR',
    floatBalance: 69_860,   // 57,360 collected + 12,500 pre-existing balance
    laneBreakdown: [
      { lane: 'STP',  label: 'Auto-priced (clean)',  lives: 14, premium: 45_600 },
      { lane: 'NSTP', label: 'UW reviewed + loaded', lives:  4, premium: 11_760 },
    ],
    legs: [
      { id: 'leg-0118-1', source: 'EMPLOYER', label: 'Employer Contribution', expectedAmount: 57_360, collectedAmount: 57_360, status: 'REALIZED', transactionRef: 'NEFT202630000123', valueDateCutoff: '2026-07-06' },
    ],
    reconciliation: [
      { id: 'rec-0118-1', amount: 57_360, utr: 'NEFT202630000123', receivedAt: '2026-06-30T11:00:00Z', isRealized: true, remarks: 'Initial receipt — single employer tranche' },
    ],
  },

  // PRO-2026-0089 — shortfall acknowledged by Head of UW Ops (demo of ack'd state)
  'PRO-2026-0089': {
    requirementStatus: 'CLOSED',
    billedAmount: 403_200,
    currency: 'INR',
    floatBalance: 15_000,
    laneBreakdown: [
      { lane: 'STP', label: 'Auto-priced (clean)', lives: 50, premium: 403_200 },
    ],
    legs: [
      { id: 'leg-0089-1', source: 'EMPLOYER', label: 'Employer Contribution', expectedAmount: 390_000, collectedAmount: 390_000, status: 'REALIZED', transactionRef: 'RTGS202620009876', valueDateCutoff: '2026-07-01' },
      { id: 'leg-0089-2', source: 'MPH',      label: 'MPH Float',             expectedAmount:  15_000, collectedAmount:  13_200, status: 'PARTIAL', valueDateCutoff: '2026-07-01'  },
    ],
    shortfall: {
      legId: 'leg-0089-2', legLabel: 'MPH Float', amount: 1_800,
      ack: { name: 'Priya Iyer', role: 'Head of UW Operations', at: '2026-06-15T10:30:00Z' },
    },
    reconciliation: [
      { id: 'rec-0089-1', amount: 390_000, utr: 'RTGS202620009876', receivedAt: '2026-06-12T09:00:00Z', isRealized: true },
      { id: 'rec-0089-2', amount:  13_200, utr: 'NEFT202620009877', receivedAt: '2026-06-13T11:30:00Z', isRealized: true, remarks: 'MPH Float — partial. Shortfall acknowledged.' },
    ],
  },

  'PRO-2026-0074': {
    requirementStatus: 'CLOSED',
    billedAmount: 126_800,
    currency: 'INR',
    floatBalance: 0,
    laneBreakdown: [
      { lane: 'STP', label: 'Auto-priced (clean)', lives: 30, premium: 126_800 },
    ],
    legs: [
      { id: 'leg-0074-1', source: 'EMPLOYER', label: 'Employer Contribution', expectedAmount: 126_800, collectedAmount: 126_800, status: 'REALIZED', transactionRef: 'NEFT202610004521', valueDateCutoff: '2026-06-04' },
    ],
    reconciliation: [
      { id: 'rec-0074-1', amount: 126_800, utr: 'NEFT202610004521', receivedAt: '2026-05-22T08:30:00Z', isRealized: true },
    ],
  },

  // PRO-2026-0103 — all 42 lives priced, READY_TO_ISSUE
  'PRO-2026-0103': {
    requirementStatus: 'CLOSED',
    billedAmount: 232_960,
    currency: 'INR',
    floatBalance: 252_960,   // 232,960 collected + 20,000 pre-existing balance
    laneBreakdown: [
      { lane: 'STP',  label: 'Auto-priced (clean)',  lives: 40, premium: 224_000 },
      { lane: 'NSTP', label: 'UW reviewed',           lives:  2, premium:   8_960 },
    ],
    legs: [
      { id: 'leg-0103-1', source: 'EMPLOYER', label: 'Employer Contribution', expectedAmount: 232_960, collectedAmount: 232_960, status: 'REALIZED', transactionRef: 'RTGS2026AUTO00301', valueDateCutoff: '2026-07-07' },
    ],
    reconciliation: [
      { id: 'rec-0103-1', amount: 232_960, utr: 'RTGS2026AUTO00301', receivedAt: '2026-07-02T10:00:00Z', isRealized: true, remarks: 'Full employer contribution received' },
    ],
  },

  // PRO-2026-0041 — expired; census never completed, bill never raised
  'PRO-2026-0041': {
    requirementStatus: 'OPEN',
    billedAmount: 0,
    currency: 'INR',
    floatBalance: 0,
    legs: [],
    reconciliation: [],
  },

  // PRO-2026-0053 — withdrawn before funds check opened
  'PRO-2026-0053': {
    requirementStatus: 'CANCELLED',
    billedAmount: 0,
    currency: 'INR',
    legs: [],
    reconciliation: [],
  },

  // PRO-2026-0158 — INITIATED, census not yet started; bill not raised, float not yet funded
  'PRO-2026-0158': {
    requirementStatus: 'OPEN',
    billedAmount: 0,
    currency: 'INR',
    floatBalance: 0,
    legs: [],
    reconciliation: [],
  },

  // PRO-2026-0131 — INITIATED, freshly created; bill not raised yet
  'PRO-2026-0131': {
    requirementStatus: 'OPEN',
    billedAmount: 0,
    currency: 'INR',
    floatBalance: 0,
    legs: [],
    reconciliation: [],
  },

  // PRO-2026-0144 — REJECTED at intake, no funds raised
  'PRO-2026-0144': {
    requirementStatus: 'CANCELLED',
    billedAmount: 0,
    currency: 'INR',
    floatBalance: 0,
    legs: [],
    reconciliation: [],
  },

  // PRO-2026-0147 — INITIATED, census pre-uploaded; MPH float pre-funded ₹75k
  'PRO-2026-0147': {
    requirementStatus: 'OPEN',
    billedAmount: 0,
    currency: 'INR',
    floatBalance: 75_000,
    legs: [],
    reconciliation: [],
  },
};

// ─── Per-proposal census tab seed data ───────────────────────────────────────

// Compact member row factory
const m = (
  ref: string, name: string, age: number, gender: 'M'|'F',
  plan: string, planLabel: string, cls: 'STP'|'NSTP',
  route: MemberRoute, premium: number|undefined, open: number,
): CensusMemberRow => ({ memberRef: ref, name, age, gender, planCode: plan, planLabel, classification: cls, premium, route, openItemsCount: open });

const DETAIL_CENSUS: Record<string, CensusTabData> = {
  // ── DEMO PROPOSAL — 12 members, every branch pre-positioned ───────────────
  'PRO-2026-0142': {
    batch: {
      batchRef:    'MFS-2026-BATCH-001',
      fileName:    'meridian_census_2026.xlsx',
      uploadedBy:  'Riley Ops (Meridian FS)',
      uploadedAt:  '2026-07-02T10:00:00Z',
      lastProcessedAt: '2026-07-02T14:30:00Z',
      rowsLoaded: 28, rowsRejected: 0, rowsPending: 0,
      repairedCount: 0,
      processingRatePerMin: 0, isStalled: false,
      routeSummary: { resolved: 19, resolvedAtBase: 2, repair: 3, inAssessment: 6, rejected: 0, failed: 0, pending: 0 },
      qualityIssues: [
        { code: 'Q-001', severity: 'WARNING', affectedCount: 3, description: 'Annual salary outside accepted band for Grade B — referred to repair queue' },
        { code: 'Q-002', severity: 'INFO',    affectedCount: 1, description: 'Date of birth not supplied for 1 member — DATA_FIX raised' },
      ],
    },
    pricing: {
      requirementId:             'r0142-2',
      totalLives:                28,
      pricedLives:               19,
      gapLives:                  9,
      pricedAggregatePremium:    60_900,
      bufferPct:                 15,
      projectedAggregatePremium: 70_035,
    },
    members: [
      // ── STP: resolved, auto-priced, no action needed ──────────────────────
      { ...m('DEM-M-001','Priya Nair',     32,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',     3200,0),
        dob:'1994-03-15', contact:'priya.nair@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Senior Analyst', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade C',
        eligibilityStatus:'ELIGIBLE',
        schemePremiumType:'SINGLE', basePremium:3200,
        coverSchemeType:'GTL_FAMILY', requestedCover:4_800_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-C-FCL-V2',
        baseCover:4_800_000,
        memberRequirements:[] },
      { ...m('DEM-M-002','Rahul Bose',     28,'M','GTL-B','Group Term Life – Plan B','STP','RESOLVED',     2750,0),
        dob:'1998-07-22', contact:'rahul.bose@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Research Associate', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade C',
        eligibilityStatus:'ELIGIBLE',
        schemePremiumType:'SINGLE', basePremium:2750,
        coverSchemeType:'GTL_FAMILY', requestedCover:3_600_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-C-FCL-V2',
        baseCover:3_600_000,
        memberRequirements:[] },
      { ...m('DEM-M-003','Anita Krishnan', 35,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',     3850,0),
        dob:'1991-11-08', contact:'anita.krishnan@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Portfolio Manager', location:'Pune, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade C',
        eligibilityStatus:'ELIGIBLE',
        schemePremiumType:'SINGLE', basePremium:3850,
        coverSchemeType:'GTL_FAMILY', requestedCover:5_600_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-C-FCL-V2',
        baseCover:5_000_000,
        memberRequirements:[] },

      // ── REPAIR: Ravi Kumar — Missing DOB, blocks Classification, round 0/3 ─
      { ...m('DEM-M-004','Ravi Kumar',     41,'M','GTL-B','Group Term Life – Plan B','NSTP','REPAIR',      undefined,1),
        dob:undefined, contact:'ravi.kumar@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Compliance Officer', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade B',
        eligibilityStatus:'CONDITIONAL', eligibilityReasonCodes:['DOB_MISSING'],
        schemePremiumType:'SINGLE',
        coverSchemeType:'GTL_FAMILY', requestedCover:8_000_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-B-FCL-V2',
        df_requirementId:'mr-m004-1', df_fieldName:'dateOfBirth', df_reason:'MISSING',
        df_blocks:'CLASSIFICATION', df_currentValue:'', df_repairRoundsUsed:0, df_repairRoundsMax:3,
        repairRoundsUsed:0, repairRoundsMax:3,
        openItems:[{ id:'doi1', type:'DATA_FIX', label:'Date of birth missing in census upload' }],
        memberRequirements:[
          { id:'mr-m004-1', type:'DATA_FIX', status:'OPEN',
            openedAt:'2026-07-02T14:10:00Z', lastComputedAt:'2026-07-02T14:10:00Z',
            assignee:'Arjun Sharma', slaDate:'2026-07-09',
            df_fieldName:'dateOfBirth', df_reason:'MISSING', df_blocks:'CLASSIFICATION',
            df_currentValue:'', df_repairRoundsUsed:0, df_repairRoundsMax:3 },
        ] },

      // ── REPAIR: Sunita Devi — Out-of-Range salary, blocks Pricing, 2/3 rounds ─
      { ...m('DEM-M-005','Sunita Devi',    38,'F','GTL-B','Group Term Life – Plan B','NSTP','REPAIR',      undefined,1),
        dob:'1988-04-19', contact:'sunita.devi@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Risk Manager', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade B',
        eligibilityStatus:'CONDITIONAL', eligibilityReasonCodes:['SALARY_OUT_OF_RANGE'],
        schemePremiumType:'SINGLE',
        coverSchemeType:'GTL_FAMILY', requestedCover:10_000_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-B-FCL-V2',
        salary:120_000_000,
        df_requirementId:'mr-m005-1', df_fieldName:'annualSalary', df_reason:'OUT_OF_RANGE',
        df_blocks:'PRICING', df_currentValue:'1,20,00,000', df_repairRoundsUsed:2, df_repairRoundsMax:3,
        repairRoundsUsed:2, repairRoundsMax:3,
        openItems:[{ id:'doi2', type:'DATA_FIX', label:'Annual salary out of acceptable range — 2 repair rounds used, 1 remaining' }],
        memberRequirements:[
          { id:'mr-m005-1', type:'DATA_FIX', status:'OPEN',
            openedAt:'2026-07-02T14:11:00Z', lastComputedAt:'2026-07-02T14:11:00Z',
            assignee:'Arjun Sharma', slaDate:'2026-07-09',
            df_fieldName:'annualSalary', df_reason:'OUT_OF_RANGE',
            df_blocks:'PRICING', df_currentValue:'120000000', df_repairRoundsUsed:2, df_repairRoundsMax:3 },
        ] },

      // ── REPAIR: Deepak Verma — Malformed salary, blocks Pricing, round 0/3 ─
      { ...m('DEM-M-006','Deepak Verma',   44,'M','GTL-B','Group Term Life – Plan B','NSTP','REPAIR',      undefined,1),
        dob:'1982-09-30', contact:'deepak.verma@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Treasury Manager', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade B',
        eligibilityStatus:'CONDITIONAL', eligibilityReasonCodes:['SALARY_MALFORMED'],
        schemePremiumType:'SINGLE',
        coverSchemeType:'GTL_FAMILY', requestedCover:9_200_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-B-FCL-V2',
        df_requirementId:'mr-m006-1', df_fieldName:'annualSalary', df_reason:'MALFORMED',
        df_blocks:'PRICING', df_currentValue:'85000/pa', df_repairRoundsUsed:0, df_repairRoundsMax:3,
        repairRoundsUsed:0, repairRoundsMax:3,
        openItems:[{ id:'doi3', type:'DATA_FIX', label:'Annual salary format not recognised — value contains non-numeric characters' }],
        memberRequirements:[
          { id:'mr-m006-1', type:'DATA_FIX', status:'OPEN',
            openedAt:'2026-07-02T14:12:00Z', lastComputedAt:'2026-07-02T14:12:00Z',
            assignee:'Arjun Sharma', slaDate:'2026-07-09',
            df_fieldName:'annualSalary', df_reason:'MALFORMED',
            df_blocks:'PRICING', df_currentValue:'85000/pa', df_repairRoundsUsed:0, df_repairRoundsMax:3 },
        ] },

      // ── IN_ASSESSMENT: Arjun Mehta — ME not yet dispatched (dispatch demo) ─
      { ...m('DEM-M-007','Arjun Mehta',    52,'M','GTL-B','Group Term Life – Plan B','NSTP','IN_ASSESSMENT',undefined,1),
        dob:'1974-01-05', contact:'arjun.mehta@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Chief Risk Officer', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade A',
        eligibilityStatus:'CONDITIONAL', eligibilityReasonCodes:['ABOVE_LIMIT','AGE_BRACKET_50_PLUS'],
        schemePremiumType:'SPLIT', basePremium:4800,
        coverSchemeType:'GTL_FAMILY', requestedCover:15_000_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-A-FCL-V2',
        baseCover:5_000_000, excessCover:10_000_000, excessStatus:'REVIEW_EXCESS',
        openItems:[{ id:'doi4', type:'MEDICAL_EVIDENCE', label:'Medical evidence not yet dispatched — excess cover ₹1 Cr above NEL' }],
        memberRequirements:[
          { id:'mr-m007-1', type:'MEDICAL_EVIDENCE', status:'OPEN',
            openedAt:'2026-07-02T14:15:00Z', lastComputedAt:'2026-07-02T14:15:00Z',
            assignee:'Dr. Kavya Reddy', slaDate:'2026-07-12',
            me_kind:'MEF', me_origin:'INITIAL', me_dispatchStatus:'NOT_DISPATCHED' },
        ],
        assessmentCase:{
          caseRef:'AC-DEM-M007-001',
          openedAt:'2026-07-02T14:20:00Z',
          triggers:['ABOVE_LIMIT','MEDICAL_AGE'],
          authorityBand:'L2',
        } },

      // ── IN_ASSESSMENT: Kavita Rao — ME closed, assessment awaiting (Approve demo) ─
      { ...m('DEM-M-008','Kavita Rao',     48,'F','GTL-B','Group Term Life – Plan B','NSTP','IN_ASSESSMENT',undefined,0),
        dob:'1978-06-14', contact:'kavita.rao@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Head of Compliance', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade A',
        eligibilityStatus:'CONDITIONAL', eligibilityReasonCodes:['ABOVE_LIMIT'],
        schemePremiumType:'SPLIT', basePremium:3800,
        coverSchemeType:'GTL_FAMILY', requestedCover:12_000_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-A-FCL-V2',
        baseCover:5_000_000, excessCover:7_000_000, excessStatus:'REVIEW_EXCESS',
        memberRequirements:[
          { id:'mr-m008-1', type:'MEDICAL_EVIDENCE', status:'CLOSED',
            openedAt:'2026-07-02T14:16:00Z', lastComputedAt:'2026-07-05T11:00:00Z',
            me_kind:'MEF', me_origin:'INITIAL',
            me_dispatchStatus:'REVIEWED', me_dispatchedAt:'2026-07-03T09:00:00Z' },
        ],
        assessmentCase:{
          caseRef:'AC-DEM-M008-001',
          openedAt:'2026-07-02T14:20:00Z',
          triggers:['ABOVE_LIMIT'],
          authorityBand:'L2',
        } },

      // ── IN_ASSESSMENT: Sanjay Gupta — ME closed, Approve-with-Exclusion demo ─
      { ...m('DEM-M-009','Sanjay Gupta',   54,'M','GTL-B','Group Term Life – Plan B','NSTP','IN_ASSESSMENT',undefined,0),
        dob:'1972-02-28', contact:'sanjay.gupta@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Managing Director', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade A',
        eligibilityStatus:'CONDITIONAL', eligibilityReasonCodes:['ABOVE_LIMIT','DECLARED_CONDITION'],
        schemePremiumType:'SPLIT', basePremium:5200,
        coverSchemeType:'GTL_FAMILY', requestedCover:18_000_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-A-FCL-V2',
        baseCover:5_000_000, excessCover:13_000_000, excessStatus:'REVIEW_EXCESS',
        memberRequirements:[
          { id:'mr-m009-1', type:'MEDICAL_EVIDENCE', status:'CLOSED',
            openedAt:'2026-07-02T14:17:00Z', lastComputedAt:'2026-07-05T12:00:00Z',
            me_kind:'LAB', me_origin:'INITIAL',
            me_dispatchStatus:'REVIEWED', me_dispatchedAt:'2026-07-03T09:30:00Z' },
        ],
        assessmentCase:{
          caseRef:'AC-DEM-M009-001',
          openedAt:'2026-07-02T14:20:00Z',
          triggers:['ABOVE_LIMIT','DECLARED_CONDITION'],
          authorityBand:'L2',
        } },

      // ── IN_ASSESSMENT: Meena Iyer — ME closed, Decline demo ─
      { ...m('DEM-M-010','Meena Iyer',     46,'F','GTL-B','Group Term Life – Plan B','NSTP','IN_ASSESSMENT',undefined,0),
        dob:'1980-09-03', contact:'meena.iyer@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Chief Financial Officer', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade A',
        eligibilityStatus:'CONDITIONAL', eligibilityReasonCodes:['ABOVE_LIMIT','DECLARED_CONDITION'],
        schemePremiumType:'SPLIT', basePremium:3200,
        coverSchemeType:'GTL_FAMILY', requestedCover:11_000_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-A-FCL-V2',
        baseCover:5_000_000, excessCover:6_000_000, excessStatus:'REVIEW_EXCESS',
        memberRequirements:[
          { id:'mr-m010-1', type:'MEDICAL_EVIDENCE', status:'CLOSED',
            openedAt:'2026-07-02T14:18:00Z', lastComputedAt:'2026-07-05T13:00:00Z',
            me_kind:'MER', me_origin:'INITIAL',
            me_dispatchStatus:'REVIEWED', me_dispatchedAt:'2026-07-03T10:00:00Z' },
        ],
        assessmentCase:{
          caseRef:'AC-DEM-M010-001',
          openedAt:'2026-07-02T14:20:00Z',
          triggers:['ABOVE_LIMIT','DECLARED_CONDITION'],
          authorityBand:'L2',
        } },

      // ── IN_ASSESSMENT: Vikram Singh — Assessment APPROVED_WITH_LOADING, Cession open ─
      { ...m('DEM-M-011','Vikram Singh',   50,'M','GTL-B','Group Term Life – Plan B','NSTP','IN_ASSESSMENT',undefined,0),
        dob:'1976-05-11', contact:'vikram.singh@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Chief Operating Officer', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade A',
        eligibilityStatus:'CONDITIONAL', eligibilityReasonCodes:['ABOVE_LIMIT','AGE_BRACKET_50_PLUS'],
        schemePremiumType:'SPLIT', basePremium:5400, loadingPercent:20,
        loadingBasis:'Cardiovascular risk — age above 50 with family history of CAD',
        coverSchemeType:'GTL_FAMILY', requestedCover:16_000_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-A-FCL-V2',
        baseCover:5_000_000, excessCover:11_000_000, excessStatus:'EXCESS_BOUND',
        memberRequirements:[
          { id:'mr-m011-1', type:'MEDICAL_EVIDENCE', status:'CLOSED',
            openedAt:'2026-07-02T14:19:00Z', lastComputedAt:'2026-07-04T14:00:00Z',
            me_kind:'ECG', me_origin:'INITIAL',
            me_dispatchStatus:'REVIEWED', me_dispatchedAt:'2026-07-03T10:30:00Z' },
        ],
        assessmentCase:{
          caseRef:'AC-DEM-M011-001',
          openedAt:'2026-07-02T14:20:00Z',
          closedAt:'2026-07-05T09:00:00Z',
          triggers:['ABOVE_LIMIT','MEDICAL_AGE'],
          authorityBand:'REINSURANCE_REFERRAL',
          disposition:{
            outcome:'APPROVED_WITH_LOADING',
            loadingPercent:20,
            loadingBasis:'Cardiovascular risk — age above 50 with family history of CAD',
            recordedAt:'2026-07-05T09:00:00Z',
          },
          decisionRecord:{
            recorder:'Priya Mehta', recorderRole:'Senior Ops / Manager',
            recordedAt:'2026-07-05T09:00:00Z',
          },
        },
        cessionCase:{
          caseRef:'CC-DEM-M011-001',
          openedAt:'2026-07-05T09:30:00Z',
        } },

      // ── IN_ASSESSMENT: Anjali Desai — APPROVED_WITH_LOADING, cession reopened after prior failure ─
      { ...m('DEM-M-012','Anjali Desai',   49,'F','GTL-B','Group Term Life – Plan B','NSTP','IN_ASSESSMENT',undefined,0),
        dob:'1977-12-20', contact:'anjali.desai@meridianfs.in',
        relationship:'EMPLOYEE', occupation:'Chief Executive Officer', location:'Mumbai, Maharashtra',
        memberCategory:'ACTIVE', memberClass:'Grade A',
        eligibilityStatus:'CONDITIONAL', eligibilityReasonCodes:['ABOVE_LIMIT','DECLARED_CONDITION'],
        schemePremiumType:'SPLIT', basePremium:4600, loadingPercent:15,
        loadingBasis:'Type 2 diabetes — controlled HbA1c; loading on excess cover premium',
        coverSchemeType:'GTL_FAMILY', requestedCover:20_000_000,
        noEvidenceLimit:5_000_000, limitGridRef:'GTL-B-GRADE-A-FCL-V2',
        baseCover:5_000_000, excessCover:15_000_000, excessStatus:'EXCESS_BOUND',
        memberRequirements:[
          { id:'mr-m012-1', type:'MEDICAL_EVIDENCE', status:'CLOSED',
            openedAt:'2026-07-02T14:20:00Z', lastComputedAt:'2026-07-04T15:00:00Z',
            me_kind:'LAB', me_origin:'INITIAL',
            me_dispatchStatus:'REVIEWED', me_dispatchedAt:'2026-07-03T11:00:00Z' },
        ],
        assessmentCase:{
          caseRef:'AC-DEM-M012-001',
          openedAt:'2026-07-02T14:20:00Z',
          closedAt:'2026-07-05T10:00:00Z',
          triggers:['ABOVE_LIMIT','DECLARED_CONDITION'],
          authorityBand:'REINSURANCE_REFERRAL',
          disposition:{
            outcome:'APPROVED_WITH_LOADING',
            loadingPercent:15,
            loadingBasis:'Type 2 diabetes — controlled HbA1c; loading on excess cover premium',
            recordedAt:'2026-07-05T10:00:00Z',
          },
          decisionRecord:{
            recorder:'Priya Mehta', recorderRole:'Senior Ops / Manager',
            recordedAt:'2026-07-05T10:00:00Z',
          },
        },
        cessionCase:{
          caseRef:'CC-DEM-M012-002',
          openedAt:'2026-07-06T09:00:00Z',
          priorRounds:[
            {
              mode:'FACULTATIVE',
              reinsurerRef:'REI-SCL-001',
              reinsurerName:'Swiss Continental Life Re',
              placementFailed:true,
              failureReason:'Reinsurer declined risk — Type 2 diabetes with hospitalisation in the last 24 months exceeds their current faculty appetite.',
              recordedAt:'2026-07-05T16:30:00Z',
              recorder:'Arvind Pillai',
              recorderRole:'Actuary',
            },
          ],
        } },
      m('DEM-M-013','Varun Kapoor',28,'M','GTL-B','Group Term Life B','STP','RESOLVED',2750,0),
      m('DEM-M-014','Sneha Pillai',31,'F','GTL-B','Group Term Life B','STP','RESOLVED',3200,0),
      m('DEM-M-015','Tarun Mehta',36,'M','GTL-B','Group Term Life B','STP','RESOLVED',3850,0),
      m('DEM-M-016','Deepika Joshi',29,'F','GTL-B','Group Term Life B','STP','RESOLVED',2750,0),
      m('DEM-M-017','Rohit Verma',33,'M','GTL-B','Group Term Life B','STP','RESOLVED',3200,0),
      m('DEM-M-018','Priti Sinha',27,'F','GTL-B','Group Term Life B','STP','RESOLVED',2750,0),
      m('DEM-M-019','Mukesh Yadav',43,'M','GTL-B','Group Term Life B','STP','RESOLVED_AT_BASE',3850,0),
      m('DEM-M-020','Swati Patel',40,'F','GTL-B','Group Term Life B','STP','RESOLVED_AT_BASE',3200,0),
      m('DEM-M-021','Nikhil Das',30,'M','GTL-B','Group Term Life B','STP','RESOLVED',2750,0),
      m('DEM-M-022','Pooja Roy',34,'F','GTL-B','Group Term Life B','STP','RESOLVED',3200,0),
      m('DEM-M-023','Amarjeet Singh',38,'M','GTL-B','Group Term Life B','STP','RESOLVED',3850,0),
      m('DEM-M-024','Kavya Nair',26,'F','GTL-B','Group Term Life B','STP','RESOLVED',2750,0),
      m('DEM-M-025','Dinesh Sharma',32,'M','GTL-B','Group Term Life B','STP','RESOLVED',3200,0),
      m('DEM-M-026','Geeta Rao',35,'F','GTL-B','Group Term Life B','STP','RESOLVED',3200,0),
      m('DEM-M-027','Harish Bose',37,'M','GTL-B','Group Term Life B','STP','RESOLVED',3850,0),
      m('DEM-M-028','Anjali Desai',29,'F','GTL-B','Group Term Life B','STP','RESOLVED',2750,0),
    ],
  },

  'PRO-2026-0118': {
    batch: {
      batchRef: 'VS-2026-BATCH-001',
      uploadedAt: '2026-06-28T10:00:00Z',
      lastProcessedAt: '2026-06-28T14:30:00Z',
      rowsLoaded: 24, rowsRejected: 0, rowsPending: 0,
      processingRatePerMin: 0, isStalled: false,
      routeSummary: { resolved: 18, resolvedAtBase: 5, repair: 3, inAssessment: 2, rejected: 1, failed: 1, pending: 0 },
    },
    pricing: {
      requirementId: 'r0118-2',
      totalLives: 24,
      pricedLives: 18,
      gapLives: 4,
      pricedAggregatePremium: 57_360,
      bufferPct: 10,
      projectedAggregatePremium: 63_096,
    },
    members: [
      // Exceptions (shown by default)
      { ...m('VTX-M-005', 'Mahesh Patel',    55, 'M', 'GTL-A', 'Group Term Life A', 'NSTP', 'IN_ASSESSMENT', undefined, 2),
        dob: '1971-04-10', contact: 'mahesh.patel@vertexmfg.in', relationship: 'EMPLOYEE', occupation: 'Production Manager',
        location: 'Surat, Gujarat', memberCategory: 'ACTIVE', memberClass: 'Grade I',
        eligibilityStatus: 'CONDITIONAL', eligibilityReasonCodes: ['HYPERTENSION_DECLARED', 'AGE_BRACKET_55_PLUS'],
        schemePremiumType: 'SPLIT', basePremium: 2800,
        coverSchemeType: 'GTL_FAMILY', requestedCover: 5_000_000,
        noEvidenceLimit: 2_500_000, limitGridRef: 'GTL-A-GRADE-I-FCL-V3',
        baseCover: 2_500_000, excessCover: 2_500_000, excessStatus: 'REVIEW_EXCESS',
        openItems: [
          { id: 'voi1', type: 'MEDICAL_EVIDENCE', label: 'BP test report (last 6 months) pending' },
          { id: 'voi2', type: 'ADDITIONAL_INFO',  label: 'Treatment history for hypertension required' },
        ],
        memberRequirements: [
          { id: 'mr-m005-1', type: 'MEDICAL_EVIDENCE', status: 'IN_PROGRESS',
            openedAt: '2026-06-28T14:15:00Z', lastComputedAt: '2026-07-06T09:00:00Z',
            assignee: 'Dr. S. Bhatt (AMO)', slaDate: '2026-07-05',
            me_kind: 'LAB', me_origin: 'INITIAL',
            me_dispatchStatus: 'DISPATCHED', me_dispatchedAt: '2026-06-29T10:00:00Z' },
          { id: 'mr-m005-2', type: 'ADDITIONAL_INFO', status: 'OPEN',
            openedAt: '2026-06-28T14:20:00Z', lastComputedAt: '2026-07-06T09:00:00Z',
            slaDate: '2026-07-08',
            ai_requestClass: 'MEDICAL', ai_requestedField: 'Hypertension treatment history (last 3 years)', ai_origin: 'INITIAL' },
        ],
        assessmentCase: {
          caseRef: 'AC-VTX-M005-001',
          openedAt: '2026-06-28T14:30:00Z',
          triggers: ['ABOVE_LIMIT', 'DECLARED_CONDITION'],
          authorityBand: 'L2',
        },
      },
      { ...m('VTX-M-007', 'Deepak Sharma',   50, 'M', 'GTL-A', 'Group Term Life A', 'NSTP', 'REPAIR',        undefined, 1),
        dob: '1976-09-03', contact: 'deepak.sharma@vertexmfg.in', relationship: 'EMPLOYEE', occupation: 'Shift Supervisor',
        location: 'Surat, Gujarat', memberCategory: 'ACTIVE', memberClass: 'Grade II',
        eligibilityStatus: 'CONDITIONAL', eligibilityReasonCodes: ['INCOME_PROOF_MISMATCH'],
        schemePremiumType: 'SPLIT', basePremium: 1800,
        coverSchemeType: 'GTL_FAMILY', requestedCover: 3_000_000,
        noEvidenceLimit: 2_000_000, limitGridRef: 'GTL-A-GRADE-II-FCL-V3',
        baseCover: 2_000_000, excessCover: 1_000_000, excessStatus: 'REVIEW_EXCESS',
        repairRoundsUsed: 1, repairRoundsMax: 3,
        df_requirementId: 'mr-m007-1', df_fieldName: 'Salary Amount', df_reason: 'OUT_OF_RANGE', df_blocks: 'PRICING',
        df_currentValue: '8,20,000', df_repairRoundsUsed: 1, df_repairRoundsMax: 3,
        openItems: [{ id: 'voi3', type: 'DATA_FIX', label: 'Salary figure mismatch — HR record vs census upload' }],
        memberRequirements: [
          { id: 'mr-m007-1', type: 'DATA_FIX', status: 'OPEN',
            openedAt: '2026-06-28T14:07:00Z', lastComputedAt: '2026-07-06T09:00:00Z',
            assignee: 'Arjun Sharma', slaDate: '2026-07-07',
            df_fieldName: 'salaryAmount', df_reason: 'OUT_OF_RANGE', df_blocks: 'PRICING',
            df_currentValue: '820000', df_repairRoundsUsed: 1, df_repairRoundsMax: 3 },
        ],
      },
      { ...m('VTX-M-011', 'Suresh Iyer',     52, 'M', 'GTL-A', 'Group Term Life A', 'NSTP', 'IN_ASSESSMENT', undefined, 3),
        dob: '1974-01-28', contact: 'suresh.iyer@vertexmfg.in', relationship: 'EMPLOYEE', occupation: 'Quality Head',
        location: 'Ahmedabad, Gujarat', memberCategory: 'ACTIVE', memberClass: 'Grade I',
        eligibilityStatus: 'CONDITIONAL', eligibilityReasonCodes: ['DIABETES_TYPE2', 'AGE_BRACKET_50_PLUS', 'SMOKER_DECLARED'],
        schemePremiumType: 'SPLIT', basePremium: 2800,
        coverSchemeType: 'GTL_FAMILY', requestedCover: 5_000_000,
        noEvidenceLimit: 2_500_000, limitGridRef: 'GTL-A-GRADE-I-FCL-V3',
        baseCover: 2_500_000, excessCover: 2_500_000, excessStatus: 'REVIEW_EXCESS',
        openItems: [
          { id: 'voi4', type: 'MEDICAL_EVIDENCE', label: 'HbA1c report (last 3 months) pending' },
          { id: 'voi5', type: 'MEDICAL_EVIDENCE', label: 'Full lipid profile required' },
          { id: 'voi6', type: 'CONSENT',          label: 'Loaded-premium consent not yet signed' },
        ],
        memberRequirements: [
          { id: 'mr-m011-1', type: 'MEDICAL_EVIDENCE', status: 'IN_PROGRESS',
            openedAt: '2026-06-28T14:10:00Z', lastComputedAt: '2026-07-06T09:00:00Z',
            assignee: 'Dr. S. Bhatt (AMO)', slaDate: '2026-07-06',
            me_kind: 'LAB', me_origin: 'INITIAL',
            me_dispatchStatus: 'DISPATCHED', me_dispatchedAt: '2026-06-30T10:00:00Z' },
          { id: 'mr-m011-2', type: 'MEDICAL_EVIDENCE', status: 'OPEN',
            openedAt: '2026-07-01T10:00:00Z', lastComputedAt: '2026-07-06T09:00:00Z',
            slaDate: '2026-07-10',
            me_kind: 'LAB', me_origin: 'FURTHER', me_dispatchStatus: 'NOT_DISPATCHED' },
          { id: 'mr-m011-3', type: 'CONSENT', status: 'BLOCKED',
            openedAt: '2026-07-01T10:05:00Z', lastComputedAt: '2026-07-06T09:00:00Z',
            assignee: 'Arjun Sharma',
            dependsOn: 'Medical Evidence (HbA1c) — counter-offer terms cannot be set until lab result is reviewed',
            slaDate: '2026-07-12',
            co_consentType: 'COUNTER_OFFER_ACCEPTANCE', co_signer: 'Suresh Iyer' },
        ],
        assessmentCase: {
          caseRef: 'AC-VTX-M011-001',
          openedAt: '2026-06-28T14:45:00Z',
          triggers: ['ABOVE_LIMIT', 'DECLARED_CONDITION', 'MEDICAL_AGE'],
          authorityBand: 'L2',
          disposition: {
            outcome: 'COUNTER_OFFER',
            counterOfferTerms: '+15% loading on excess cover premium — glycaemic control monitoring clause applied.',
            recordedAt: '2026-07-04T11:30:00Z',
          },
          decisionRecord: {
            recorder: 'Anita Desai', recorderRole: 'UW Analyst L2',
            recordedAt: '2026-07-04T11:30:00Z',
          },
        },
      },
      { ...m('VTX-M-013', 'Vikash Kumar',    58, 'M', 'GTL-A', 'Group Term Life A', 'NSTP', 'REJECTED',      undefined, 0),
        dob: '1968-06-15', relationship: 'EMPLOYEE', occupation: 'Factory Manager',
        location: 'Surat, Gujarat', memberCategory: 'ACTIVE', memberClass: 'Grade I',
        eligibilityStatus: 'INELIGIBLE', eligibilityReasonCodes: ['TERMINAL_ILLNESS_DECLARED'],
        schemePremiumType: 'SPLIT',
        coverSchemeType: 'GTL_FAMILY', requestedCover: 5_000_000,
        noEvidenceLimit: 2_500_000, limitGridRef: 'GTL-A-GRADE-I-FCL-V3',
        baseCover: 2_500_000, excessCover: 2_500_000, excessStatus: 'REJECTED_EXCESS',
        openItems: [],
        assessmentCase: {
          caseRef: 'AC-VTX-M013-001',
          openedAt: '2026-06-28T15:00:00Z',
          closedAt: '2026-07-01T16:00:00Z',
          triggers: ['ELIGIBILITY_BREACH'],
          authorityBand: 'MANAGER',
          disposition: {
            outcome: 'DECLINED',
            declineReason: 'Terminal illness declared by member — ineligible for any cover under this scheme.',
            recordedAt: '2026-07-01T15:45:00Z',
          },
          decisionRecord: {
            recorder: 'Anita Desai',      recorderRole: 'UW Analyst L2',
            recordedAt: '2026-07-01T15:45:00Z',
            secondOfficer: 'Vivek Sharma', secondOfficerRole: 'UW Manager',
            secondOfficerAt: '2026-07-01T16:00:00Z',
          },
        },
      },
      { ...m('VTX-M-015', 'Ashok Tiwari',    47, 'M', 'GTL-A', 'Group Term Life A', 'NSTP', 'REPAIR',        undefined, 1),
        dob: '1979-11-20', contact: 'ashok.tiwari@vertexmfg.in', relationship: 'EMPLOYEE', occupation: 'Design Engineer',
        location: 'Vadodara, Gujarat', memberCategory: 'ACTIVE', memberClass: 'Grade II',
        eligibilityStatus: 'CONDITIONAL', eligibilityReasonCodes: ['DOB_MISMATCH'],
        schemePremiumType: 'SPLIT', basePremium: 1800,
        coverSchemeType: 'GTL_FAMILY', requestedCover: 3_000_000,
        noEvidenceLimit: 2_000_000, limitGridRef: 'GTL-A-GRADE-II-FCL-V3',
        baseCover: 2_000_000, excessCover: 1_000_000, excessStatus: 'REVIEW_EXCESS',
        repairRoundsUsed: 2, repairRoundsMax: 3,
        df_requirementId: 'mr-m015-1', df_fieldName: 'Date of Birth', df_reason: 'MALFORMED', df_blocks: 'BOTH',
        df_currentValue: '20-11-1979', df_repairRoundsUsed: 2, df_repairRoundsMax: 3,
        openItems: [{ id: 'voi7', type: 'DATA_FIX', label: 'Date of birth differs across census, HR and Aadhaar' }],
        memberRequirements: [
          { id: 'mr-m015-1', type: 'DATA_FIX', status: 'IN_PROGRESS',
            openedAt: '2026-06-28T14:04:00Z', lastComputedAt: '2026-07-06T09:00:00Z',
            assignee: 'Arjun Sharma', slaDate: '2026-07-07',
            hadRegression: true,
            df_fieldName: 'dateOfBirth', df_reason: 'MALFORMED', df_blocks: 'BOTH',
            df_currentValue: '20-11-1979', df_repairRoundsUsed: 2, df_repairRoundsMax: 3 },
        ],
      },
      { ...m('VTX-M-017', 'Rajesh Reddy',    53, 'M', 'GTL-A', 'Group Term Life A', 'NSTP', 'FAILED',        undefined, 0),
        dob: '1973-02-11', relationship: 'EMPLOYEE', occupation: 'Senior Engineer',
        location: 'Surat, Gujarat', memberCategory: 'ACTIVE', memberClass: 'Grade II',
        eligibilityStatus: 'INELIGIBLE', eligibilityReasonCodes: ['DATA_UNRESOLVABLE_AFTER_3_ROUNDS'],
        schemePremiumType: 'SPLIT',
        coverSchemeType: 'GTL_FAMILY', requestedCover: 3_500_000,
        noEvidenceLimit: 2_000_000, limitGridRef: 'GTL-A-GRADE-II-FCL-V3',
        baseCover: 2_000_000, excessCover: 1_500_000, excessStatus: 'REJECTED_EXCESS',
        repairRoundsUsed: 3, repairRoundsMax: 3, openItems: [],
      },
      m('VTX-M-003', 'Rohit Gupta',     48, 'M', 'GTL-A', 'Group Term Life A', 'STP',  'RESOLVED_AT_BASE', 4200, 0),
      m('VTX-M-009', 'Ramesh Nair',     45, 'M', 'GTL-A', 'Group Term Life A', 'STP',  'RESOLVED_AT_BASE', 4200, 0),
      // Clean STP (hidden by default — visible when toggle is off)
      m('VTX-M-001', 'Vijay Kumar',     42, 'M', 'GTL-A', 'Group Term Life A', 'STP',  'RESOLVED',  4200, 0),
      m('VTX-M-002', 'Priya Sharma',    35, 'F', 'GTL-B', 'Group Term Life B', 'STP',  'RESOLVED',  3200, 0),
      m('VTX-M-004', 'Anita Singh',     31, 'F', 'GTL-C', 'Group Term Life C', 'STP',  'RESOLVED',  2400, 0),
      m('VTX-M-006', 'Sunita Verma',    28, 'F', 'GTL-B', 'Group Term Life B', 'STP',  'RESOLVED',  3200, 0),
      m('VTX-M-008', 'Kavita Joshi',    38, 'F', 'GTL-B', 'Group Term Life B', 'STP',  'RESOLVED',  3200, 0),
      m('VTX-M-010', 'Pooja Mehta',     29, 'F', 'GTL-C', 'Group Term Life C', 'STP',  'RESOLVED',  2400, 0),
      m('VTX-M-012', 'Lakshmi Rao',     41, 'F', 'GTL-B', 'Group Term Life B', 'STP',  'RESOLVED',  3200, 0),
      m('VTX-M-014', 'Geeta Agarwal',   33, 'F', 'GTL-C', 'Group Term Life C', 'STP',  'RESOLVED',  2400, 0),
      m('VTX-M-016', 'Neha Kapoor',     26, 'F', 'GTL-B', 'Group Term Life B', 'STP',  'RESOLVED',  3200, 0),
      m('VTX-M-018', 'Meena Pillai',    36, 'F', 'GTL-B', 'Group Term Life B', 'STP',  'RESOLVED',  3200, 0),
      m('VTX-M-019', 'Sanjay Bose',     44, 'M', 'GTL-A', 'Group Term Life A', 'STP',  'RESOLVED',  4200, 0),
      m('VTX-M-020', 'Usha Tomar',      30, 'F', 'GTL-C', 'Group Term Life C', 'STP',  'RESOLVED',  2400, 0),
      { ...m('VTX-M-021', 'Sunil Mehta', 57, 'M', 'GTL-A', 'Group Term Life A', 'NSTP', 'RESOLVED', 3360, 0),
        dob: '1969-08-14', contact: 'sunil.mehta@vertexmfg.in', relationship: 'EMPLOYEE', occupation: 'Works Manager',
        location: 'Surat, Gujarat', memberCategory: 'ACTIVE', memberClass: 'Grade I',
        eligibilityStatus: 'CONDITIONAL', eligibilityReasonCodes: ['HYPERTENSION_DECLARED', 'AGE_BRACKET_55_PLUS'],
        schemePremiumType: 'SPLIT', basePremium: 2800, excessPremium: 3360,
        coverSchemeType: 'GTL_FAMILY', requestedCover: 5_000_000,
        noEvidenceLimit: 2_500_000, limitGridRef: 'GTL-A-GRADE-I-FCL-V3',
        baseCover: 2_500_000, excessCover: 2_500_000, excessStatus: 'EXCESS_BOUND',
        openItems: [], memberRequirements: [],
        assessmentCase: {
          caseRef: 'AC-VTX-M021-001',
          openedAt: '2026-06-29T10:00:00Z',
          closedAt: '2026-07-02T16:00:00Z',
          triggers: ['ABOVE_LIMIT', 'DECLARED_CONDITION', 'MEDICAL_AGE'],
          authorityBand: 'MANAGER',
          disposition: {
            outcome: 'APPROVED_WITH_LOADING',
            loadingPercent: 20,
            loadingBasis: 'Hypertension with moderate cardiovascular risk — applied to excess premium.',
            recordedAt: '2026-07-02T15:30:00Z',
          },
          decisionRecord: {
            recorder: 'Anita Desai',      recorderRole: 'UW Analyst L2',
            recordedAt: '2026-07-02T15:30:00Z',
            secondOfficer: 'Vivek Sharma', secondOfficerRole: 'UW Manager',
            secondOfficerAt: '2026-07-02T16:00:00Z',
          },
        },
        cessionCase: {
          caseRef: 'CS-VTX-M021-001',
          openedAt: '2026-07-02T17:00:00Z',
          closedAt: '2026-07-05T14:30:00Z',
          outcome: {
            mode: 'FACULTATIVE',
            reinsurerRef: 'RI-MUNICH-IN-001',
            reinsurerName: 'Munich Re (India Branch)',
            termsNote: 'Ceded ₹25,00,000 excess at 120% loading rate — accepted under individual risk facultative agreement FA-2026-0041.',
            placementFailed: false,
            recordedAt: '2026-07-05T14:30:00Z',
            recorder: 'Kiran Joshi',
            recorderRole: 'Senior Actuary',
          },
        },
      },
      { ...m('VTX-M-022', 'Kavitha Nair', 49, 'F', 'GTL-A', 'Group Term Life A', 'NSTP', 'RESOLVED', 2800, 0),
        dob: '1977-04-22', contact: 'kavitha.nair@vertexmfg.in', relationship: 'EMPLOYEE', occupation: 'Finance Controller',
        location: 'Ahmedabad, Gujarat', memberCategory: 'ACTIVE', memberClass: 'Grade I',
        eligibilityStatus: 'CONDITIONAL', eligibilityReasonCodes: ['CARDIAC_HISTORY'],
        schemePremiumType: 'SPLIT', basePremium: 2800, excessPremium: 2800,
        coverSchemeType: 'GTL_FAMILY', requestedCover: 5_000_000,
        noEvidenceLimit: 2_500_000, limitGridRef: 'GTL-A-GRADE-I-FCL-V3',
        baseCover: 2_500_000, excessCover: 2_500_000, excessStatus: 'EXCESS_BOUND',
        openItems: [], memberRequirements: [],
        assessmentCase: {
          caseRef: 'AC-VTX-M022-001',
          openedAt: '2026-06-30T10:00:00Z',
          closedAt: '2026-07-03T15:00:00Z',
          triggers: ['ABOVE_LIMIT', 'DECLARED_CONDITION'],
          authorityBand: 'L2',
          disposition: {
            outcome: 'APPROVED_WITH_EXCLUSION',
            excludedBenefits: ['Pre-existing cardiovascular conditions'],
            producedDeviationRecord: true,
            recordedAt: '2026-07-03T15:00:00Z',
          },
          decisionRecord: {
            recorder: 'Anita Desai', recorderRole: 'UW Analyst L2',
            recordedAt: '2026-07-03T15:00:00Z',
          },
        },
        deviationRecord: {
          deviationRef: 'DEV-VTX-M022-001',
          kind: 'BENEFIT_EXCLUSION',
          originalValue: 'No benefit exclusion — full sum insured applicable for all claim causes.',
          newValue: 'Pre-existing cardiovascular conditions excluded from excess cover (₹25,00,000). Base cover (₹25,00,000) remains unrestricted.',
          premiumDelta: 0,
          premiumDeltaNote: 'No premium adjustment — exclusion applied in lieu of loading; member pays standard excess premium.',
          originatorRef: 'AC-VTX-M022-001',
          originator: { name: 'Anita Desai', role: 'UW Analyst L2' },
          originatedAt: '2026-07-03T15:00:00Z',
          secondaryApprover: { name: 'Vivek Sharma', role: 'UW Manager' },
          secondaryApprovedAt: '2026-07-03T16:30:00Z',
          endorsementRef: 'END-2026-PRO0118-M022-001',
          endorsementStage: 'STAGED',
        },
      },
      // VTX-M-023 — Kavita Iyer: APPROVED_WITH_EXCLUSION, deviation pending registration/approval
      { ...m('VTX-M-023', 'Kavita Iyer', 56, 'F', 'GTL-A', 'Group Term Life A', 'NSTP', 'RESOLVED', 2800, 0),
        dob: '1970-03-12', contact: 'kavita.iyer@vertexmfg.in', relationship: 'EMPLOYEE', occupation: 'Legal Director',
        location: 'Ahmedabad, Gujarat', memberCategory: 'ACTIVE', memberClass: 'Grade I',
        eligibilityStatus: 'CONDITIONAL', eligibilityReasonCodes: ['RESPIRATORY_CONDITION_DECLARED', 'AGE_BRACKET_55_PLUS'],
        schemePremiumType: 'SPLIT', basePremium: 2800, excessPremium: 2800,
        coverSchemeType: 'GTL_FAMILY', requestedCover: 5_000_000,
        noEvidenceLimit: 2_500_000, limitGridRef: 'GTL-A-GRADE-I-FCL-V3',
        baseCover: 2_500_000, excessCover: 2_500_000, excessStatus: 'EXCESS_BOUND',
        openItems: [], memberRequirements: [],
        assessmentCase: {
          caseRef: 'AC-VTX-M023-001',
          openedAt: '2026-07-01T09:00:00Z',
          closedAt: '2026-07-06T10:00:00Z',
          triggers: ['ABOVE_LIMIT', 'DECLARED_CONDITION'],
          authorityBand: 'L2',
          disposition: {
            outcome: 'APPROVED_WITH_EXCLUSION',
            excludedBenefits: ['Pre-existing respiratory conditions (chronic asthma)'],
            producedDeviationRecord: true,
            recordedAt: '2026-07-06T10:00:00Z',
          },
          decisionRecord: {
            recorder: 'Anita Desai', recorderRole: 'UW Analyst L2',
            recordedAt: '2026-07-06T10:00:00Z',
          },
        },
      },
      // VTX-M-024 — Ramesh Sundar: APPROVED_WITH_LOADING, large excess — cession case open, no outcome yet
      { ...m('VTX-M-024', 'Ramesh Sundar', 62, 'M', 'GTL-A', 'Group Term Life A', 'NSTP', 'RESOLVED', 2800, 0),
        dob: '1964-03-05', contact: 'ramesh.sundar@vertexmfg.in', relationship: 'EMPLOYEE', occupation: 'Senior Director',
        location: 'Mumbai, Maharashtra', memberCategory: 'ACTIVE', memberClass: 'Grade I',
        eligibilityStatus: 'CONDITIONAL', eligibilityReasonCodes: ['ABOVE_LIMIT', 'MEDICAL_AGE', 'DECLARED_CONDITION'],
        schemePremiumType: 'SPLIT', basePremium: 2800, excessPremium: 3780,
        coverSchemeType: 'GTL_FAMILY', requestedCover: 7_000_000,
        noEvidenceLimit: 2_500_000, limitGridRef: 'GTL-A-GRADE-I-FCL-V3',
        baseCover: 2_500_000, excessCover: 4_500_000, excessStatus: 'EXCESS_BOUND',
        openItems: [], memberRequirements: [],
        assessmentCase: {
          caseRef: 'AC-VTX-M024-001',
          openedAt: '2026-07-05T09:00:00Z',
          closedAt: '2026-07-08T14:00:00Z',
          triggers: ['ABOVE_LIMIT', 'DECLARED_CONDITION', 'MEDICAL_AGE'],
          authorityBand: 'MANAGER',
          disposition: {
            outcome: 'APPROVED_WITH_LOADING',
            loadingPercent: 35,
            loadingBasis: 'Type 2 diabetes with controlled glycaemic profile — significant loading applied to excess cover.',
            recordedAt: '2026-07-08T13:30:00Z',
          },
          decisionRecord: {
            recorder: 'Anita Desai',      recorderRole: 'UW Analyst L2',
            recordedAt: '2026-07-08T13:30:00Z',
            secondOfficer: 'Vivek Sharma', secondOfficerRole: 'UW Manager',
            secondOfficerAt: '2026-07-08T14:00:00Z',
          },
        },
        cessionCase: {
          caseRef: 'CS-VTX-M024-001',
          openedAt: '2026-07-08T16:00:00Z',
          // No closedAt, no outcome — awaiting actuary recording
        },
      },
    ],
  },

  'PRO-2026-0097': {
    batch: {
      batchRef: 'AI-2026-BATCH-003',
      uploadedAt: '2026-06-22T09:00:00Z',
      lastProcessedAt: '2026-06-22T14:00:00Z',
      rowsLoaded: 35, rowsRejected: 0, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 27, resolvedAtBase: 5, repair: 2, inAssessment: 2, rejected: 1, failed: 0, pending: 0 },
    },
    pricing: {
      requirementId: 'r0097-2',
      totalLives: 35,
      pricedLives: 30,
      gapLives: 4,
      pricedAggregatePremium: 147_600,
      bufferPct: 5,
      projectedAggregatePremium: 154_980,
    },
    members: [
      // Exceptions
      m('ATL-M-022', 'Harish Menon',    54, 'M', 'GTL-PREM', 'GTL Premium',  'NSTP', 'IN_ASSESSMENT', undefined, 1),
      { ...m('ATL-M-035', 'Kamala Devi',     57, 'F', 'GTL-PREM', 'GTL Premium',  'NSTP', 'REPAIR',        undefined, 2),
        df_requirementId: 'df-atl-035', df_fieldName: 'Date of Birth', df_reason: 'MALFORMED' as const, df_blocks: 'BOTH' as const,
        df_currentValue: '15/09/69', df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
      m('ATL-M-048', 'Ramakrishnan V',  51, 'M', 'GTL-PREM', 'GTL Premium',  'NSTP', 'IN_ASSESSMENT', undefined, 1),
      m('ATL-M-061', 'Shanta Bai',      60, 'F', 'GTL-PREM', 'GTL Premium',  'NSTP', 'REJECTED',      undefined, 0),
      { ...m('ATL-M-074', 'Gopal Krishnan',  49, 'M', 'GTL-PREM', 'GTL Premium',  'NSTP', 'REPAIR',        undefined, 1),
        df_requirementId: 'df-atl-074', df_fieldName: 'Salary Amount', df_reason: 'OUT_OF_RANGE' as const, df_blocks: 'PRICING' as const,
        df_currentValue: '85,00,000', df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
      m('ATL-M-015', 'Renu Saxena',     44, 'F', 'GTL-STD',  'GTL Standard', 'STP',  'RESOLVED_AT_BASE', 5400, 0),
      m('ATL-M-028', 'Dinesh Sharma',   47, 'M', 'GTL-STD',  'GTL Standard', 'STP',  'RESOLVED_AT_BASE', 5400, 0),
      m('ATL-M-039', 'Pallavi Rao',     39, 'F', 'GTL-STD',  'GTL Standard', 'STP',  'RESOLVED_AT_BASE', 5400, 0),
      // Clean STP
      m('ATL-M-001', 'Avinash Gupta',   36, 'M', 'GTL-STD',  'GTL Standard', 'STP',  'RESOLVED', 5400, 0),
      m('ATL-M-002', 'Bhavna Singh',    33, 'F', 'GTL-STD',  'GTL Standard', 'STP',  'RESOLVED', 5400, 0),
      m('ATL-M-003', 'Chandan Kumar',   40, 'M', 'GTL-STD',  'GTL Standard', 'STP',  'RESOLVED', 5400, 0),
      m('ATL-M-004', 'Divya Nair',      28, 'F', 'GTL-BASE', 'GTL Base',     'STP',  'RESOLVED', 3800, 0),
      m('ATL-M-005', 'Eshan Tiwari',    45, 'M', 'GTL-STD',  'GTL Standard', 'STP',  'RESOLVED', 5400, 0),
      m('ATL-M-006', 'Fatima Shaikh',   32, 'F', 'GTL-BASE', 'GTL Base',     'STP',  'RESOLVED', 3800, 0),
      m('ATL-M-007', 'Gaurav Mehta',    38, 'M', 'GTL-STD',  'GTL Standard', 'STP',  'RESOLVED', 5400, 0),
      m('ATL-M-008','Bharat Shukla',31,'M','GTL-STD','GTL Standard','STP','RESOLVED',5400,0),
      m('ATL-M-009','Chhaya Kapoor',28,'F','GTL-BASE','GTL Base','STP','RESOLVED',3800,0),
      m('ATL-M-010','Deepak Mishra',35,'M','GTL-STD','GTL Standard','STP','RESOLVED',5400,0),
      m('ATL-M-011','Ekta Verma',30,'F','GTL-BASE','GTL Base','STP','RESOLVED',3800,0),
      m('ATL-M-012','Farida Shaikh',27,'F','GTL-BASE','GTL Base','STP','RESOLVED',3800,0),
      m('ATL-M-013','Girish Patel',40,'M','GTL-PREM','GTL Premium','STP','RESOLVED',5400,0),
      m('ATL-M-014','Hina Qureshi',33,'F','GTL-STD','GTL Standard','STP','RESOLVED',5400,0),
      m('ATL-M-016','Iqbal Ansari',38,'M','GTL-STD','GTL Standard','STP','RESOLVED',5400,0),
      m('ATL-M-017','Jyoti Tiwari',32,'F','GTL-STD','GTL Standard','STP','RESOLVED',5400,0),
      m('ATL-M-018','Kuldeep Singh',36,'M','GTL-PREM','GTL Premium','STP','RESOLVED',5400,0),
      m('ATL-M-019','Leela Devi',44,'F','GTL-STD','GTL Standard','STP','RESOLVED_AT_BASE',5400,0),
      m('ATL-M-020','Mahesh Rao',47,'M','GTL-PREM','GTL Premium','STP','RESOLVED_AT_BASE',5400,0),
      m('ATL-M-021','Nalini Nair',29,'F','GTL-BASE','GTL Base','STP','RESOLVED',3800,0),
      m('ATL-M-023','Om Prakash',37,'M','GTL-STD','GTL Standard','STP','RESOLVED',5400,0),
      m('ATL-M-024','Parveen Akhtar',31,'F','GTL-STD','GTL Standard','STP','RESOLVED',5400,0),
      m('ATL-M-025','Qamar Siddiqui',34,'M','GTL-BASE','GTL Base','STP','RESOLVED',3800,0),
      m('ATL-M-026','Radha Krishnan',28,'F','GTL-BASE','GTL Base','STP','RESOLVED',3800,0),
      m('ATL-M-027','Suresh Babu',39,'M','GTL-STD','GTL Standard','STP','RESOLVED',5400,0),
      m('ATL-M-029','Tara Devi',26,'F','GTL-BASE','GTL Base','STP','RESOLVED',3800,0),
      m('ATL-M-030','Uma Shankar',33,'M','GTL-STD','GTL Standard','STP','RESOLVED',5400,0),
    ],
  },

  'PRO-2026-0089': {
    batch: {
      batchRef: 'NV-2026-BATCH-002',
      uploadedAt: '2026-06-12T09:00:00Z',
      lastProcessedAt: '2026-06-12T16:00:00Z',
      rowsLoaded: 52, rowsRejected: 0, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 46, resolvedAtBase: 4, repair: 0, inAssessment: 0, rejected: 2, failed: 0, pending: 0 },
    },
    pricing: {
      requirementId: 'r0089-1',
      totalLives: 52,
      pricedLives: 50,
      gapLives: 0,
      pricedAggregatePremium: 403_200,
      bufferPct: 0,
      projectedAggregatePremium: 403_200,
    },
    members: [
      m('NV-M-001', 'Anand Prabhu',    43, 'M', 'GTL-ENH', 'GTL Enhanced', 'STP', 'RESOLVED', 8200, 0),
      m('NV-M-002', 'Bhagyalakshmi',   38, 'F', 'GTL-ENH', 'GTL Enhanced', 'STP', 'RESOLVED', 8200, 0),
      m('NV-M-003', 'Chandrahas M',    51, 'M', 'GTL-ENH', 'GTL Enhanced', 'STP', 'RESOLVED_AT_BASE', 6500, 0),
      m('NV-M-004','Suresh Hegde',36,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-005','Kavita Shetty',32,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-006','Ramesh Nambiar',39,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-007','Deepa Kamath',28,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-008','Anil Pai',41,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-009','Shobha Alva',35,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-010','Kishore Shenoy',44,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-011','Rekha Bhat',30,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-012','Venkatesh Rao',38,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-013','Usha Mallya',33,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-014','Girish Kamat',40,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-015','Mala Nair',27,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-016','Prakash Kini',37,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-017','Hema Anchan',31,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-018','Santosh Prabhu',42,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-019','Shanti Adiga',36,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-020','Ravi Kunder',34,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-021','Suma Rao',29,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-022','Dinesh Kamath',43,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-023','Pushpa Shetty',38,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-024','Anand Rao',35,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-025','Vijaya Hegde',32,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-026','Mohan Bhat',40,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-027','Nalini Pai',27,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-028','Sudhir Shenoy',37,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-029','Leela Nambiar',34,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-030','Praveen Anchan',39,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-031','Vimala Adiga',30,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-032','Vinod Kini',36,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-033','Santha Kamat',28,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-034','Umesh Bhat',41,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-035','Priya Shetty',33,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-036','Harish Rao',38,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-037','Deepa Nair',29,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-038','Satish Pai',44,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-039','Geetha Mallya',35,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-040','Naresh Hegde',36,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-041','Kamala Shenoy',31,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-042','Ajit Kamat',39,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-043','Rohini Kunder',27,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-044','Ashok Prabhu',42,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-045','Savita Rao',36,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-046','Narayan Kini',35,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-047','Anupama Bhat',32,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-048','Shyam Anchan',43,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED',8200,0),
      m('NV-M-049','Sharada Adiga',40,'F','GTL-ENH','GTL Enhanced','STP','RESOLVED_AT_BASE',6500,0),
      m('NV-M-050','Vivek Kamath',37,'M','GTL-ENH','GTL Enhanced','STP','RESOLVED_AT_BASE',6500,0),
      m('NV-M-051','Chandran Pillai',63,'M','GTL-ENH','GTL Enhanced','NSTP','REJECTED',undefined,0),
      m('NV-M-052','Vasantha Krishnan',59,'F','GTL-ENH','GTL Enhanced','NSTP','REJECTED',undefined,0),
    ],
  },

  'PRO-2026-0074': {
    batch: {
      batchRef: 'BHR-2026-BATCH-001',
      uploadedAt: '2026-05-20T09:00:00Z',
      lastProcessedAt: '2026-05-20T12:00:00Z',
      rowsLoaded: 32, rowsRejected: 0, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 24, resolvedAtBase: 4, repair: 0, inAssessment: 0, rejected: 2, failed: 0, pending: 0 },
    },
    pricing: {
      requirementId: 'r0074-2',
      totalLives: 32,
      pricedLives: 30,
      gapLives: 0,
      pricedAggregatePremium: 126_800,
      bufferPct: 0,
      projectedAggregatePremium: 126_800,
    },
    members: [
      {
        ...m('BHR-M-001', 'Ashwini Patil', 34, 'F', 'GTL-STD', 'GTL Standard', 'STP', 'RESOLVED', 4600, 0),
        dob: '1992-03-15', contact: 'ashwini.patil@bharatcrop.in',
        relationship: 'EMPLOYEE', occupation: 'Crop Scientist',
        location: 'Pune, Maharashtra', memberCategory: 'ACTIVE', memberClass: 'Grade III',
        salary: 780000, salaryRelevant: true,
        eligibilityStatus: 'ELIGIBLE', schemePremiumType: 'SINGLE',
        coverSchemeType: 'GTL_STD', requestedCover: 1_560_000, noEvidenceLimit: 3_000_000,
        baseCover: 1_560_000, gclAboveNml: false,
        openItems: [], memberRequirements: [],
      },
      {
        ...m('BHR-M-002', 'Balraj Singh', 46, 'M', 'GTL-STD', 'GTL Standard', 'STP', 'RESOLVED', 4600, 0),
        dob: '1980-07-22', contact: 'balraj.singh@bharatcrop.in',
        relationship: 'EMPLOYEE', occupation: 'Senior Agronomist',
        location: 'Nagpur, Maharashtra', memberCategory: 'ACTIVE', memberClass: 'Grade II',
        salary: 1150000, salaryRelevant: true,
        eligibilityStatus: 'ELIGIBLE', schemePremiumType: 'SINGLE',
        coverSchemeType: 'GTL_STD', requestedCover: 2_300_000, noEvidenceLimit: 3_000_000,
        baseCover: 2_300_000, gclAboveNml: false,
        openItems: [], memberRequirements: [],
      },
      m('BHR-M-003','Chhagan Patil',30,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-004','Dagadu More',35,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-005','Eknath Shinde',28,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-006','Fakira Jadhav',32,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-007','Ganpat Bhor',36,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-008','Haribhau Salve',29,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-009','Indubai Pol',38,'F','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-010','Janabai Nagare',31,'F','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-011','Keshav Waghmare',34,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-012','Laxman Kamble',37,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-013','Mahadev Bankar',40,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-014','Nandu Raut',26,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-015','Omkar Wable',33,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-016','Pandurang Dhole',39,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-017','Raosaheb Ghuge',41,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-018','Subhash Bhalerao',27,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-019','Tukaram Mane',35,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-020','Ulhas Kapse',30,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-021','Vimal Takle',36,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-022','Waman Bansode',43,'M','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-023','Yanki Gaikwad',28,'F','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-024','Zarina Shaikh',31,'F','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-025','Anjana Pawar',34,'F','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-026','Bhagwati Lokhande',38,'F','GTL-STD','GTL Standard','STP','RESOLVED',4200,0),
      m('BHR-M-027','Chandrakant Nagre',47,'M','GTL-STD','GTL Standard','STP','RESOLVED_AT_BASE',4200,0),
      m('BHR-M-028','Dinanath Kale',45,'M','GTL-STD','GTL Standard','STP','RESOLVED_AT_BASE',4200,0),
      m('BHR-M-029','Esha Jagtap',44,'F','GTL-STD','GTL Standard','STP','RESOLVED_AT_BASE',4200,0),
      m('BHR-M-030','Gangabai Sutar',49,'F','GTL-STD','GTL Standard','STP','RESOLVED_AT_BASE',4200,0),
      m('BHR-M-031','Harishchandra Murade',63,'M','GTL-STD','GTL Standard','NSTP','REJECTED',undefined,0),
      m('BHR-M-032','Indravati Ware',60,'F','GTL-STD','GTL Standard','NSTP','REJECTED',undefined,0),
    ],
  },

  // PRO-2026-0041 — Eastwind Logistics
  'PRO-2026-0041': {
    batch: {
      batchRef: 'EWL-2026-BATCH-001',
      uploadedAt: '2026-05-05T10:00:00Z',
      lastProcessedAt: '2026-05-05T14:30:00Z',
      rowsLoaded: 39, rowsRejected: 0, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 23, resolvedAtBase: 4, repair: 8, inAssessment: 0, rejected: 2, failed: 0, pending: 0 },
    },
    members: [
      // REPAIR members — these carry the pricing gap (salary / classification DATA_FIX blocks pricing)
      { ...m('EWL-M-043', 'Arun Pillai',      48, 'M', 'GTL-LOG', 'GTL Logistics', 'NSTP', 'REPAIR', undefined, 1),
        df_requirementId: 'df-ewl-043', df_fieldName: 'Salary Amount',    df_reason: 'OUT_OF_RANGE',  df_blocks: 'PRICING',        df_currentValue: '42,00,000',  df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
      { ...m('EWL-M-071', 'Beena Thomas',     39, 'F', 'GTL-LOG', 'GTL Logistics', 'NSTP', 'REPAIR', undefined, 1),
        df_requirementId: 'df-ewl-071', df_fieldName: 'Date of Birth',    df_reason: 'MALFORMED',     df_blocks: 'BOTH',            df_currentValue: '12/05/87',   df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
      { ...m('EWL-M-088', 'Chetan Borse',     44, 'M', 'GTL-LOG', 'GTL Logistics', 'NSTP', 'REPAIR', undefined, 1),
        df_requirementId: 'df-ewl-088', df_fieldName: 'Occupation Code',  df_reason: 'MISSING',       df_blocks: 'CLASSIFICATION',  df_currentValue: '',           df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
      { ...m('EWL-M-102', 'Devika Nair',      37, 'F', 'GTL-LOG', 'GTL Logistics', 'NSTP', 'REPAIR', undefined, 2),
        df_requirementId: 'df-ewl-102', df_fieldName: 'Salary Amount',    df_reason: 'OUT_OF_RANGE',  df_blocks: 'PRICING',         df_currentValue: '3,60,000',   df_repairRoundsUsed: 1, df_repairRoundsMax: 3 },
      { ...m('EWL-M-115', 'Farhan Siddiqui',  51, 'M', 'GTL-LOG', 'GTL Logistics', 'NSTP', 'REPAIR', undefined, 1),
        df_requirementId: 'df-ewl-115', df_fieldName: 'Plan Code',        df_reason: 'MALFORMED',     df_blocks: 'PRICING',         df_currentValue: 'GTL-LOG-X',  df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
      { ...m('EWL-M-129', 'Girija Menon',     42, 'F', 'GTL-LOG', 'GTL Logistics', 'NSTP', 'REPAIR', undefined, 1),
        df_requirementId: 'df-ewl-129', df_fieldName: 'Sum Assured',      df_reason: 'OUT_OF_RANGE',  df_blocks: 'PRICING',         df_currentValue: '1,25,00,000',df_repairRoundsUsed: 0, df_repairRoundsMax: 3 },
      // Clean STP — priced
      m('EWL-M-001', 'Harish Kumar',     34, 'M', 'GTL-DRV', 'GTL Drivers',   'STP',  'RESOLVED', 3200, 0),
      m('EWL-M-002', 'Indira Devi',      29, 'F', 'GTL-DRV', 'GTL Drivers',   'STP',  'RESOLVED', 3200, 0),
      m('EWL-M-003', 'Jayesh Patel',     36, 'M', 'GTL-DRV', 'GTL Drivers',   'STP',  'RESOLVED', 3200, 0),
      m('EWL-M-004', 'Kavita Sharma',    31, 'F', 'GTL-DRV', 'GTL Drivers',   'STP',  'RESOLVED', 3200, 0),
      m('EWL-M-005', 'Lalith Reddy',     40, 'M', 'GTL-DRV', 'GTL Drivers',   'STP',  'RESOLVED', 3200, 0),
      m('EWL-M-006', 'Mamta Singh',      33, 'F', 'GTL-DRV', 'GTL Drivers',   'STP',  'RESOLVED_AT_BASE', 2800, 0),
      m('EWL-M-007','Mangal Yadav',35,'M','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-008','Nirmala Gupta',30,'F','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-009','Omkar Singh',38,'M','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-010','Pushpa Sharma',28,'F','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-011','Quamar Ali',33,'M','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-012','Rukmini Das',31,'F','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-013','Sadanand Verma',37,'M','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-014','Tara Mishra',29,'F','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-015','Uday Pandey',40,'M','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-016','Vijaya Tiwari',26,'F','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-017','Wasim Khan',34,'M','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-018','Xena Bano',32,'F','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-019','Yashwant Pal',36,'M','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-020','Zeenat Qureshi',27,'F','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-021','Amrit Lal',39,'M','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-022','Bimla Devi',33,'F','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-023','Chandra Bhushan',41,'M','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-024','Durga Prasad',35,'M','GTL-LOG','GTL Logistics','STP','RESOLVED',3200,0),
      m('EWL-M-025','Feroze Khan',45,'M','GTL-LOG','GTL Logistics','STP','RESOLVED_AT_BASE',2800,0),
      m('EWL-M-026','Gayatri Singh',47,'F','GTL-LOG','GTL Logistics','STP','RESOLVED_AT_BASE',2800,0),
      m('EWL-M-027','Harbans Lal',44,'M','GTL-LOG','GTL Logistics','STP','RESOLVED_AT_BASE',2800,0),
      m('EWL-M-028','Itwari Kumari',46,'F','GTL-LOG','GTL Logistics','STP','RESOLVED_AT_BASE',2800,0),
      {...m('EWL-M-133','Jagmohan Das',49,'M','GTL-LOG','GTL Logistics','NSTP','REPAIR',undefined,1),df_requirementId:'df-ewl-m-133',df_fieldName:'Salary Amount',df_reason:'OUT_OF_RANGE' as const,df_blocks:'PRICING' as const,df_currentValue:'',df_repairRoundsUsed:0,df_repairRoundsMax:3},
      {...m('EWL-M-144','Kamlesh Prajapati',42,'M','GTL-LOG','GTL Logistics','NSTP','REPAIR',undefined,1),df_requirementId:'df-ewl-m-144',df_fieldName:'Date of Birth',df_reason:'MALFORMED' as const,df_blocks:'PRICING' as const,df_currentValue:'',df_repairRoundsUsed:0,df_repairRoundsMax:3},
      m('EWL-M-177','Nandkishore Sahu',61,'M','GTL-LOG','GTL Logistics','NSTP','REJECTED',undefined,0),
      m('EWL-M-188','Ojaswini Mishra',58,'F','GTL-LOG','GTL Logistics','NSTP','REJECTED',undefined,0),
      m('EWL-M-007', 'Naresh Yadav',     45, 'M', 'GTL-DRV', 'GTL Drivers',   'STP',  'RESOLVED_AT_BASE', 2800, 0),
    ],
    pricing: {
      requirementId: 'r0041-2',
      totalLives: 39,
      pricedLives: 28,
      gapLives: 8,
      pricedAggregatePremium: 87_600,
      bufferPct: 0,
      projectedAggregatePremium: 87_600,
    },
  },

  'PRO-2026-0103': {
    batch: {
      batchRef: 'AUTO-2026-BATCH-001',
      uploadedAt: '2026-06-20T09:00:00Z',
      lastProcessedAt: '2026-06-20T12:00:00Z',
      rowsLoaded: 42, rowsRejected: 0, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 40, resolvedAtBase: 2, repair: 0, inAssessment: 0, rejected: 0, failed: 0, pending: 0 },
    },
    pricing: {
      requirementId: 'r0103-2',
      totalLives: 42,
      pricedLives: 42,
      gapLives: 0,
      pricedAggregatePremium: 232_960,
      bufferPct: 0,
      projectedAggregatePremium: 232_960,
    },
    members: [
      m('AUTO-M-001','Arun Kulkarni',30,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-002','Deepak Chavan',34,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-003','Ravi Patil',38,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-004','Sanjay Thosar',42,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-005','Vikram Bendre',29,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-006','Nitin Gaikwad',36,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-007','Manoj Sonawane',31,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-008','Abhijit Jadhav',27,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-009','Pradeep Mane',40,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-010','Rahul Wagh',33,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-011','Sunil Deshmukh',37,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-012','Girish Pawar',35,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-013','Santosh Kale',39,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-014','Ganesh Shinde',28,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-015','Hemant Doke',43,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-016','Vinod More',32,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-017','Satish Bhosle',36,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-018','Umesh Jagtap',34,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-019','Dilip Salunke',38,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-020','Harish Ghule',41,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-021','Rohan Vaidya',26,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-022','Yogesh Sathe',35,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-023','Prashant Deshpande',33,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-024','Vijay Thakare',37,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-025','Kiran Nande',29,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-026','Amol Dhadke',31,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-027','Tushar Landge',36,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-028','Mahesh Bodke',40,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-029','Nilesh Garud',28,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED_AT_BASE',5600,0),
      m('AUTO-M-030','Praful Nimse',44,'M','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED_AT_BASE',5600,0),
      m('AUTO-M-031','Priya Kulkarni',28,'F','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-032','Sunita Pawar',33,'F','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-033','Kavita Shinde',30,'F','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-034','Anita More',35,'F','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-035','Meena Jadhav',27,'F','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-036','Pooja Gaikwad',31,'F','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-037','Neha Patil',29,'F','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-038','Rekha Mane',38,'F','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-039','Geeta Deshmukh',32,'F','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-040','Seema Kale',36,'F','GTL-AUTO','GTL Auto Workforce','STP','RESOLVED',5600,0),
      m('AUTO-M-041','Usha Bhosle',34,'F','GTL-AUTO','GTL Auto Workforce','NSTP','RESOLVED',4480,0),
      m('AUTO-M-042','Alka Wagh',26,'F','GTL-AUTO','GTL Auto Workforce','NSTP','RESOLVED',4480,0),
    ],
  },

  'PRO-2026-0053': {
    batch: {
      batchRef: 'SUN-2026-BATCH-001',
      uploadedAt: '2026-05-10T09:00:00Z',
      lastProcessedAt: '2026-05-10T13:00:00Z',
      rowsLoaded: 45, rowsRejected: 0, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 28, resolvedAtBase: 6, repair: 3, inAssessment: 2, rejected: 1, failed: 0, pending: 0 },
    },
    pricing: {
      requirementId: 'r0053-2',
      totalLives: 45,
      pricedLives: 39,
      gapLives: 5,
      pricedAggregatePremium: 106_960,
      bufferPct: 0,
      projectedAggregatePremium: 106_960,
    },
    members: [
      m('SUN-M-001','Aditya Birla',28,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-002','Bharti Devi',32,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-003','Chetan Kapoor',35,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-004','Dimple Khanna',29,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-005','Elan Malhotra',31,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-006','Fatima Suri',27,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-007','Ganesh Arora',36,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-008','Hema Mehra',30,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-009','Ishan Anand',33,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-010','Jalaj Chawla',38,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-011','Kamini Luthra',28,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-012','Lalit Ahuja',34,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-013','Meenu Batra',31,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-014','Neeraj Chadha',37,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-015','Oinam Singh',29,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-016','Puja Sabharwal',33,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-017','Qasim Raza',35,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-018','Ritu Taneja',27,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-019','Sagar Kohli',40,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-020','Tina Banerjee',32,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-021','Ujjawal Bedi',36,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-022','Vani Sethi',28,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-023','Waseem Siddiqui',34,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-024','Xema Mathur',30,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-025','Yuvraj Oberoi',39,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-026','Zara Madan',26,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-027','Anshul Bhargava',33,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-028','Bindu Rawat',37,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
      m('SUN-M-029','Chandresh Tyagi',44,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED_AT_BASE',2800,0),
      m('SUN-M-030','Devika Talwar',46,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED_AT_BASE',2800,0),
      m('SUN-M-031','Edal Dixit',47,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED_AT_BASE',2800,0),
      m('SUN-M-032','Firoza Mirza',43,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED_AT_BASE',2800,0),
      m('SUN-M-033','Gaurav Negi',48,'M','GTL-RETAIL','GTL Retail','STP','RESOLVED_AT_BASE',2800,0),
      m('SUN-M-034','Harshita Garg',45,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED_AT_BASE',2800,0),
      m('SUN-M-035','Indrapal Thakur',52,'M','GTL-RETAIL','GTL Retail','NSTP','RESOLVED',2240,0),
      m('SUN-M-036','Jyotsna Kasana',49,'F','GTL-RETAIL','GTL Retail','NSTP','RESOLVED',2240,0),
      m('SUN-M-037','Kulbhushan Sharma',55,'M','GTL-RETAIL','GTL Retail','NSTP','RESOLVED',2240,0),
      m('SUN-M-038','Leelavati Jain',51,'F','GTL-RETAIL','GTL Retail','NSTP','RESOLVED',2240,0),
      {...m('SUN-M-039','Mohan Goswami',38,'M','GTL-RETAIL','GTL Retail','NSTP','REPAIR',undefined,1),df_requirementId:'df-sun-m-039',df_fieldName:'Salary Amount',df_reason:'OUT_OF_RANGE' as const,df_blocks:'PRICING' as const,df_currentValue:'',df_repairRoundsUsed:0,df_repairRoundsMax:3},
      {...m('SUN-M-040','Nandita Rawat',35,'F','GTL-RETAIL','GTL Retail','NSTP','REPAIR',undefined,1),df_requirementId:'df-sun-m-040',df_fieldName:'Date of Birth',df_reason:'MALFORMED' as const,df_blocks:'PRICING' as const,df_currentValue:'',df_repairRoundsUsed:0,df_repairRoundsMax:3},
      {...m('SUN-M-041','Omveer Singh',41,'M','GTL-RETAIL','GTL Retail','NSTP','REPAIR',undefined,1),df_requirementId:'df-sun-m-041',df_fieldName:'Plan Code',df_reason:'MISSING' as const,df_blocks:'PRICING' as const,df_currentValue:'',df_repairRoundsUsed:0,df_repairRoundsMax:3},
      m('SUN-M-042','Prabha Devi',54,'F','GTL-RETAIL','GTL Retail','NSTP','IN_ASSESSMENT',undefined,1),
      m('SUN-M-043','Qutub Mirza',57,'M','GTL-RETAIL','GTL Retail','NSTP','IN_ASSESSMENT',undefined,1),
      m('SUN-M-044','Ramola Gupta',61,'F','GTL-RETAIL','GTL Retail','NSTP','REJECTED',undefined,0),
      m('SUN-M-045','Shanti Mehra',28,'F','GTL-RETAIL','GTL Retail','STP','RESOLVED',2800,0),
    ],
  },

  // ── PRO-2026-0131 – Novus Retail Pvt. Ltd. ──────────────────────────────
  'PRO-2026-0131': {
    batch: {
      batchRef: 'NVS-2026-BATCH-001',
      fileName: 'novus_census_2026.xlsx',
      uploadedBy: 'Mehul Ops (Novus)',
      uploadedAt: '2026-07-06T12:00:00Z',
      lastProcessedAt: '2026-07-06T16:00:00Z',
      rowsLoaded: 72, rowsRejected: 0, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 52, resolvedAtBase: 8, repair: 5, inAssessment: 5, rejected: 2, failed: 0, pending: 0 },
    },
    pricing: {
      requirementId: 'r0131-2',
      totalLives: 72,
      pricedLives: 60,
      gapLives: 10,
      pricedAggregatePremium: 288_000,
      bufferPct: 10,
      projectedAggregatePremium: 316_800,
    },
    members: [
      // STP RESOLVED
      m('NVS-M-001','Aarav Sharma',   24,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-002','Diya Patel',     24,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-003','Ishaan Mehta',   25,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-004','Kavya Kumar',    25,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-005','Arjun Singh',    26,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-006','Priya Joshi',    26,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-007','Rohan Verma',    27,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-008','Sneha Nair',     27,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-009','Vikram Reddy',   28,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-010','Ananya Iyer',    28,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-011','Rahul Gupta',    29,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-012','Pooja Shah',     29,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-013','Sanjay Kapoor',  30,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-014','Meera Rao',      30,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-015','Akash Pillai',   31,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-016','Deepa Desai',    31,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-017','Suresh Bose',    32,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-018','Lalita Sinha',   32,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-019','Nikhil Dubey',   33,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-020','Divya Tiwari',   33,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-021','Kiran Pandey',   34,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-022','Ritu Mishra',    34,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-023','Mohan Agarwal',  35,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-024','Gayatri Saxena', 35,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-025','Amit Bhat',      36,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-026','Sunita Kaur',    36,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-027','Vijay Malhotra', 37,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-028','Usha Chopra',    37,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-029','Rajesh Kohli',   38,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-030','Anita Arora',    38,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-031','Sachin Sharma',  39,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-032','Nisha Patel',    39,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-033','Arun Mehta',     40,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-034','Smita Kumar',    40,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-035','Naveen Singh',   41,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-036','Rekha Joshi',    41,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-037','Manoj Verma',    42,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-038','Shweta Nair',    42,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-039','Dinesh Reddy',   43,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-040','Padma Iyer',     43,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-041','Sunil Gupta',    44,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-042','Veena Shah',     44,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-043','Ashok Kapoor',   45,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-044','Geeta Rao',      45,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-045','Ravi Pillai',    46,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-046','Suman Desai',    46,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-047','Prakash Bose',   47,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-048','Mala Sinha',     47,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-049','Harish Dubey',   48,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-050','Leela Tiwari',   48,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      m('NVS-M-051','Pankaj Pandey',  50,'M','GTL-A','Group Term Life – Plan A','STP','RESOLVED',    4800,0),
      m('NVS-M-052','Jyoti Mishra',   52,'F','GTL-B','Group Term Life – Plan B','STP','RESOLVED',    5200,0),
      // NSTP RESOLVED_AT_BASE
      m('NVS-M-053','Venkat Agarwal', 50,'M','GTL-A','Group Term Life – Plan A','NSTP','RESOLVED_AT_BASE',3360,0),
      m('NVS-M-054','Radha Saxena',   51,'F','GTL-A','Group Term Life – Plan A','NSTP','RESOLVED_AT_BASE',3360,0),
      m('NVS-M-055','Girish Bhat',    52,'M','GTL-A','Group Term Life – Plan A','NSTP','RESOLVED_AT_BASE',3360,0),
      m('NVS-M-056','Kamla Kaur',     53,'F','GTL-A','Group Term Life – Plan A','NSTP','RESOLVED_AT_BASE',3360,0),
      m('NVS-M-057','Hemant Malhotra',54,'M','GTL-A','Group Term Life – Plan A','NSTP','RESOLVED_AT_BASE',3360,0),
      m('NVS-M-058','Saroj Chopra',   55,'F','GTL-A','Group Term Life – Plan A','NSTP','RESOLVED_AT_BASE',3360,0),
      m('NVS-M-059','Bharat Kohli',   57,'M','GTL-A','Group Term Life – Plan A','NSTP','RESOLVED_AT_BASE',3360,0),
      m('NVS-M-060','Savita Arora',   58,'F','GTL-A','Group Term Life – Plan A','NSTP','RESOLVED_AT_BASE',3360,0),
      // IN_ASSESSMENT
      m('NVS-M-061','Yash Sharma',    48,'M','GTL-A','Group Term Life – Plan A','NSTP','IN_ASSESSMENT',undefined,2),
      m('NVS-M-062','Puja Patel',     50,'F','GTL-A','Group Term Life – Plan A','NSTP','IN_ASSESSMENT',undefined,2),
      m('NVS-M-063','Tarun Mehta',    52,'M','GTL-A','Group Term Life – Plan A','NSTP','IN_ASSESSMENT',undefined,2),
      m('NVS-M-064','Nidhi Kumar',    54,'F','GTL-A','Group Term Life – Plan A','NSTP','IN_ASSESSMENT',undefined,2),
      m('NVS-M-065','Kunal Singh',    56,'M','GTL-A','Group Term Life – Plan A','NSTP','IN_ASSESSMENT',undefined,2),
      // REPAIR
      m('NVS-M-066','Preeti Joshi',   30,'F','GTL-B','Group Term Life – Plan B','NSTP','REPAIR',      undefined,1),
      m('NVS-M-067','Manish Verma',   33,'M','GTL-B','Group Term Life – Plan B','NSTP','REPAIR',      undefined,1),
      m('NVS-M-068','Asha Nair',      36,'F','GTL-B','Group Term Life – Plan B','NSTP','REPAIR',      undefined,1),
      m('NVS-M-069','Vinod Reddy',    40,'M','GTL-B','Group Term Life – Plan B','NSTP','REPAIR',      undefined,1),
      m('NVS-M-070','Sudha Iyer',     45,'F','GTL-B','Group Term Life – Plan B','NSTP','REPAIR',      undefined,1),
      // REJECTED
      m('NVS-M-071','Aditya Gupta',   58,'M','GTL-A','Group Term Life – Plan A','NSTP','REJECTED',    undefined,0),
      m('NVS-M-072','Seema Shah',     60,'F','GTL-A','Group Term Life – Plan A','NSTP','REJECTED',    undefined,0),
    ],
  },

  // ── PRO-2026-0147 – Pinnacle Pharma Research Ltd. ────────────────────────
  'PRO-2026-0147': {
    batch: {
      batchRef: 'PPN-2026-BATCH-001',
      fileName: 'pinnacle_pharma_census_2026.xlsx',
      uploadedBy: 'Ravi Ops (Pinnacle Pharma)',
      uploadedAt: '2026-07-10T10:00:00Z',
      lastProcessedAt: '2026-07-10T14:00:00Z',
      rowsLoaded: 58, rowsRejected: 0, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 42, resolvedAtBase: 6, repair: 4, inAssessment: 4, rejected: 2, failed: 0, pending: 0 },
    },
    pricing: {
      requirementId: 'r0147-2',
      totalLives: 58,
      pricedLives: 48,
      gapLives: 8,
      pricedAggregatePremium: 552_000,
      bufferPct: 12,
      projectedAggregatePremium: 617_600,
    },
    members: [
      // STP RESOLVED
      m('PPN-M-001','Aarav Sharma',   26,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-002','Diya Patel',     26,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-003','Ishaan Mehta',   27,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-004','Kavya Kumar',    27,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-005','Arjun Singh',    28,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-006','Priya Joshi',    28,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-007','Rohan Verma',    29,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-008','Sneha Nair',     29,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-009','Vikram Reddy',   30,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-010','Ananya Iyer',    30,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-011','Rahul Gupta',    31,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-012','Pooja Shah',     31,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-013','Sanjay Kapoor',  32,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-014','Meera Rao',      32,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-015','Akash Pillai',   33,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-016','Deepa Desai',    33,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-017','Suresh Bose',    34,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-018','Lalita Sinha',   34,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-019','Nikhil Dubey',   35,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-020','Divya Tiwari',   35,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-021','Kiran Pandey',   36,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-022','Ritu Mishra',    36,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-023','Mohan Agarwal',  37,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-024','Gayatri Saxena', 37,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-025','Amit Bhat',      38,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-026','Sunita Kaur',    38,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-027','Vijay Malhotra', 39,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-028','Usha Chopra',    39,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-029','Rajesh Kohli',   40,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-030','Anita Arora',    40,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-031','Sachin Sharma',  41,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-032','Nisha Patel',    41,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-033','Arun Mehta',     42,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-034','Smita Kumar',    42,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-035','Naveen Singh',   43,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-036','Rekha Joshi',    43,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-037','Manoj Verma',    44,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-038','Shweta Nair',    44,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-039','Dinesh Reddy',   47,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-040','Padma Iyer',     47,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      m('PPN-M-041','Sunil Gupta',    49,'M','GTL-PH-A','Group Term Life – Pharma A','STP','RESOLVED',  11200,0),
      m('PPN-M-042','Veena Shah',     50,'F','GTL-PH-B','Group Term Life – Pharma B','STP','RESOLVED',  12800,0),
      // NSTP RESOLVED_AT_BASE
      m('PPN-M-043','Ashok Kapoor',   52,'M','GTL-PH-A','Group Term Life – Pharma A','NSTP','RESOLVED_AT_BASE',8960,0),
      m('PPN-M-044','Geeta Rao',      53,'F','GTL-PH-A','Group Term Life – Pharma A','NSTP','RESOLVED_AT_BASE',8960,0),
      m('PPN-M-045','Ravi Pillai',    54,'M','GTL-PH-A','Group Term Life – Pharma A','NSTP','RESOLVED_AT_BASE',8960,0),
      m('PPN-M-046','Suman Desai',    55,'F','GTL-PH-A','Group Term Life – Pharma A','NSTP','RESOLVED_AT_BASE',8960,0),
      m('PPN-M-047','Prakash Bose',   56,'M','GTL-PH-A','Group Term Life – Pharma A','NSTP','RESOLVED_AT_BASE',8960,0),
      m('PPN-M-048','Mala Sinha',     58,'F','GTL-PH-A','Group Term Life – Pharma A','NSTP','RESOLVED_AT_BASE',8960,0),
      // IN_ASSESSMENT
      m('PPN-M-049','Harish Dubey',   50,'M','GTL-PH-A','Group Term Life – Pharma A','NSTP','IN_ASSESSMENT',undefined,2),
      m('PPN-M-050','Leela Tiwari',   52,'F','GTL-PH-A','Group Term Life – Pharma A','NSTP','IN_ASSESSMENT',undefined,2),
      m('PPN-M-051','Pankaj Pandey',  54,'M','GTL-PH-A','Group Term Life – Pharma A','NSTP','IN_ASSESSMENT',undefined,2),
      m('PPN-M-052','Jyoti Mishra',   56,'F','GTL-PH-A','Group Term Life – Pharma A','NSTP','IN_ASSESSMENT',undefined,2),
      // REPAIR
      m('PPN-M-053','Venkat Agarwal', 32,'M','GTL-PH-B','Group Term Life – Pharma B','NSTP','REPAIR',    undefined,1),
      m('PPN-M-054','Radha Saxena',   36,'F','GTL-PH-B','Group Term Life – Pharma B','NSTP','REPAIR',    undefined,1),
      m('PPN-M-055','Girish Bhat',    40,'M','GTL-PH-B','Group Term Life – Pharma B','NSTP','REPAIR',    undefined,1),
      m('PPN-M-056','Kamla Kaur',     44,'F','GTL-PH-B','Group Term Life – Pharma B','NSTP','REPAIR',    undefined,1),
      // REJECTED
      m('PPN-M-057','Hemant Malhotra',57,'M','GTL-PH-A','Group Term Life – Pharma A','NSTP','REJECTED',  undefined,0),
      m('PPN-M-058','Saroj Chopra',   60,'F','GTL-PH-A','Group Term Life – Pharma A','NSTP','REJECTED',  undefined,0),
    ],
  },

  // ── PRO-2026-0158 – Orion Technocraft Pvt. Ltd. ──────────────────────────
  'PRO-2026-0158': {
    batch: {
      batchRef: 'ORI-2026-BATCH-001',
      fileName: 'orion_tech_census_2026.xlsx',
      uploadedBy: 'Sunita Ops (Orion)',
      uploadedAt: '2026-07-15T09:00:00Z',
      lastProcessedAt: '2026-07-15T13:00:00Z',
      rowsLoaded: 65, rowsRejected: 0, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 48, resolvedAtBase: 7, repair: 5, inAssessment: 3, rejected: 2, failed: 0, pending: 0 },
    },
    pricing: {
      requirementId: 'r0158-2',
      totalLives: 65,
      pricedLives: 55,
      gapLives: 8,
      pricedAggregatePremium: 572_000,
      bufferPct: 12,
      projectedAggregatePremium: 640_640,
    },
    members: [
      // STP RESOLVED
      m('ORI-M-001','Aarav Sharma',   25,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-002','Diya Patel',     25,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-003','Ishaan Mehta',   26,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-004','Kavya Kumar',    26,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-005','Arjun Singh',    27,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-006','Priya Joshi',    27,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-007','Rohan Verma',    28,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-008','Sneha Nair',     28,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-009','Vikram Reddy',   29,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-010','Ananya Iyer',    29,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-011','Rahul Gupta',    30,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-012','Pooja Shah',     30,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-013','Sanjay Kapoor',  31,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-014','Meera Rao',      31,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-015','Akash Pillai',   32,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-016','Deepa Desai',    32,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-017','Suresh Bose',    33,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-018','Lalita Sinha',   33,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-019','Nikhil Dubey',   34,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-020','Divya Tiwari',   34,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-021','Kiran Pandey',   35,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-022','Ritu Mishra',    35,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-023','Mohan Agarwal',  36,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-024','Gayatri Saxena', 36,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-025','Amit Bhat',      37,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-026','Sunita Kaur',    37,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-027','Vijay Malhotra', 38,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-028','Usha Chopra',    38,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-029','Rajesh Kohli',   39,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-030','Anita Arora',    39,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-031','Sachin Sharma',  40,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-032','Nisha Patel',    40,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-033','Arun Mehta',     41,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-034','Smita Kumar',    41,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-035','Naveen Singh',   42,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-036','Rekha Joshi',    42,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-037','Manoj Verma',    43,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-038','Shweta Nair',    43,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-039','Dinesh Reddy',   44,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-040','Padma Iyer',     44,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-041','Sunil Gupta',    45,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-042','Veena Shah',     45,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-043','Ashok Kapoor',   46,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-044','Geeta Rao',      46,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-045','Ravi Pillai',    47,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-046','Suman Desai',    47,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      m('ORI-M-047','Prakash Bose',   49,'M','GTL-TC-A','Group Term Life – Tech A','STP','RESOLVED',  10000,0),
      m('ORI-M-048','Mala Sinha',     50,'F','GTL-TC-B','Group Term Life – Tech B','STP','RESOLVED',  12000,0),
      // NSTP RESOLVED_AT_BASE
      m('ORI-M-049','Harish Dubey',   51,'M','GTL-TC-A','Group Term Life – Tech A','NSTP','RESOLVED_AT_BASE',8000,0),
      m('ORI-M-050','Leela Tiwari',   52,'F','GTL-TC-A','Group Term Life – Tech A','NSTP','RESOLVED_AT_BASE',8000,0),
      m('ORI-M-051','Pankaj Pandey',  53,'M','GTL-TC-A','Group Term Life – Tech A','NSTP','RESOLVED_AT_BASE',8000,0),
      m('ORI-M-052','Jyoti Mishra',   54,'F','GTL-TC-A','Group Term Life – Tech A','NSTP','RESOLVED_AT_BASE',8000,0),
      m('ORI-M-053','Venkat Agarwal', 55,'M','GTL-TC-A','Group Term Life – Tech A','NSTP','RESOLVED_AT_BASE',8000,0),
      m('ORI-M-054','Radha Saxena',   56,'F','GTL-TC-A','Group Term Life – Tech A','NSTP','RESOLVED_AT_BASE',8000,0),
      m('ORI-M-055','Girish Bhat',    57,'M','GTL-TC-A','Group Term Life – Tech A','NSTP','RESOLVED_AT_BASE',8000,0),
      // IN_ASSESSMENT
      m('ORI-M-056','Kamla Kaur',     49,'F','GTL-TC-A','Group Term Life – Tech A','NSTP','IN_ASSESSMENT',undefined,2),
      m('ORI-M-057','Hemant Malhotra',52,'M','GTL-TC-A','Group Term Life – Tech A','NSTP','IN_ASSESSMENT',undefined,2),
      m('ORI-M-058','Saroj Chopra',   55,'F','GTL-TC-A','Group Term Life – Tech A','NSTP','IN_ASSESSMENT',undefined,2),
      // REPAIR
      m('ORI-M-059','Bharat Kohli',   28,'M','GTL-TC-B','Group Term Life – Tech B','NSTP','REPAIR',    undefined,1),
      m('ORI-M-060','Savita Arora',   32,'F','GTL-TC-B','Group Term Life – Tech B','NSTP','REPAIR',    undefined,1),
      m('ORI-M-061','Yash Sharma',    36,'M','GTL-TC-B','Group Term Life – Tech B','NSTP','REPAIR',    undefined,1),
      m('ORI-M-062','Puja Patel',     40,'F','GTL-TC-B','Group Term Life – Tech B','NSTP','REPAIR',    undefined,1),
      m('ORI-M-063','Tarun Mehta',    43,'M','GTL-TC-B','Group Term Life – Tech B','NSTP','REPAIR',    undefined,1),
      // REJECTED
      m('ORI-M-064','Nidhi Kumar',    56,'F','GTL-TC-A','Group Term Life – Tech A','NSTP','REJECTED',  undefined,0),
      m('ORI-M-065','Kunal Singh',    59,'M','GTL-TC-A','Group Term Life – Tech A','NSTP','REJECTED',  undefined,0),
    ],
  },

};
// ─── Per-proposal config tab seed data ───────────────────────────────────────

const DETAIL_CONFIG: Record<string, ConfigTabData> = {
  // PRO-2026-0158 — Orion Technocraft, pre-filled from quote snapshot
  'PRO-2026-0158': {
    proposalConfig: {
      requirementStatus: 'OPEN',
      fields: {
        effectiveDate:                '2026-08-15',   // from policyPeriod.from
        originalCommencementDate:     null,            // new policy
        premiumPaymentMode:           'Annual',        // from paymentMode: 'Annual – 1 Instalment'
        billingFrequency:             'Annual',
        collectionFrequency:          'Same as Billing',
        ccmPreferences:               ['Email', 'Portal'],
        deliveryPreferences:          'EMAIL',
        beneficiaryNominationDefault: 'EMPLOYEE_CHOICE',
        kycResponsibility:            'MPH',
        servicingConfig: { gracePeriodDays: 30, cdFloatDays: 15, renewal: 'AUTO', coiIssuance: true, mpsIssuance: false, rhlIssuance: false },
      },
      signers: [],
      snapshotFrozen: false,
    },
    consent: {
      requirementStatus: 'OPEN',
      channel: 'CCM_EMAIL',
      declarations: [
        { id: 'd0158-1', label: 'Free-Look Declaration' },
        { id: 'd0158-2', label: 'Section 45 (IRDA Act)', statSection: 'Section 45' },
        { id: 'd0158-3', label: 'Section 41 — Rebate Prohibition', statSection: 'Section 41' },
        { id: 'd0158-4', label: 'Benefit Illustration Acknowledgement' },
        { id: 'd0158-5', label: 'GST Undertaking' },
      ],
      esign: null,
    },
  },

  // ── DEMO PROPOSAL — config empty (fill live), consent not dispatched ───────
  'PRO-2026-0142': {
    proposalConfig: {
      requirementStatus: 'OPEN',
      fields: {},
      signers: [],
      snapshotFrozen: false,
    },
    consent: {
      requirementStatus: 'OPEN',
      channel: 'CCM_EMAIL',
      declarations: [
        { id: 'd0142-1', label: 'Free-Look Declaration' },
        { id: 'd0142-2', label: 'Section 45 (IRDA Act)',              statSection: 'Section 45' },
        { id: 'd0142-3', label: 'Section 41 — Rebate Prohibition',    statSection: 'Section 41' },
        { id: 'd0142-4', label: 'Benefit Illustration Acknowledgement' },
        { id: 'd0142-5', label: 'GST Undertaking' },
      ],
      esign: null,
    },
  },

  'PRO-2026-0097': {
    proposalConfig: {
      requirementStatus: 'CLOSED',
      fields: {
        effectiveDate:                '2026-07-01',
        originalCommencementDate:     '2024-07-01',
        premiumPaymentMode:           'Annual',
        billingFrequency:             'Annually',
        collectionFrequency:          'Annually',
        ccmPreferences:               ['CCM Email', 'Portal Notification'],
        deliveryPreferences:          'Digital — Email + Portal',
        beneficiaryNominationDefault: 'Nominee on Record',
        authorisedWaiverHolders:      ['Rahul Sharma', 'Anjali Sinha'],
        kycResponsibility:            'MPH',
        servicingConfig: { cdFloatDays: 30, gracePeriodDays: 15, renewal: 'AUTO', coiIssuance: true, mpsIssuance: false, rhlIssuance: true },
      },
      signers: [
        { id: 'sg0097-1', name: 'Arun Mehta',     role: 'Director', scope: 'Full Authority',   authorityLimit: 'Unlimited' },
        { id: 'sg0097-2', name: 'Sunita Rao',      role: 'CFO',      scope: 'Financial',        authorityLimit: '₹1Cr'     },
        { id: 'sg0097-3', name: 'Vikram Chandra',  role: 'HR Head',  scope: 'HR & Compliance',  authorityLimit: '₹50L'     },
      ],
      snapshotFrozen:   true,
      snapshotFrozenAt: '2026-07-02T11:00:00Z',
      maker:   { name: 'Rahul Sharma', role: 'MPH Relationship Manager', at: '2026-06-25T14:00:00Z' },
      checker: { name: 'Anjali Sinha', role: 'Senior Underwriter',       at: '2026-06-26T10:00:00Z' },
    },
    consent: {
      requirementStatus: 'CLOSED',
      channel: 'PORTAL',
      declarations: [
        { id: 'd0097-1', label: 'Free-Look Declaration',              acceptedBy: 'Arun Mehta', acceptedAt: '2026-07-02T11:30:00Z' },
        { id: 'd0097-2', label: 'Section 45 (IRDA Act)',              statSection: 'Section 45', acceptedBy: 'Arun Mehta', acceptedAt: '2026-07-02T11:30:00Z' },
        { id: 'd0097-3', label: 'Section 41 — Rebate Prohibition',    statSection: 'Section 41', acceptedBy: 'Arun Mehta', acceptedAt: '2026-07-02T11:30:00Z' },
        { id: 'd0097-4', label: 'Benefit Illustration Acknowledgement',                          acceptedBy: 'Arun Mehta', acceptedAt: '2026-07-02T11:30:00Z' },
        { id: 'd0097-5', label: 'GST Undertaking',                                              acceptedBy: 'Sunita Rao', acceptedAt: '2026-07-02T12:00:00Z' },
      ],
      esign: {
        provider: 'DigiSign', envelopeId: 'ENV-2026-ATL-0892', status: 'SIGNED',
        signer: 'Arun Mehta', sentAt: '2026-07-02T10:00:00Z', signedAt: '2026-07-02T11:30:00Z',
        certificateRef: 'CERT-ENV-2026-ATL-0892',
      },
      maker:   { name: 'Rahul Sharma', role: 'MPH Relationship Manager', at: '2026-07-02T10:00:00Z' },
      checker: { name: 'Anjali Sinha', role: 'Senior Underwriter',       at: '2026-07-02T13:00:00Z' },
    },
  },

  'PRO-2026-0118': {
    proposalConfig: {
      requirementStatus: 'CLOSED',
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
        servicingConfig: { cdFloatDays: 30, gracePeriodDays: 30, renewal: 'MANUAL', coiIssuance: true, mpsIssuance: false, rhlIssuance: false },
      },
      signers: [
        { id: 'sg0118-1', name: 'Rajiv Kumar', role: 'Managing Director', scope: 'Full Authority', authorityLimit: 'Unlimited' },
        { id: 'sg0118-2', name: 'Anita Singh', role: 'CFO',               scope: 'Financial',      authorityLimit: '₹75L'     },
      ],
      snapshotFrozen: false,
      maker:   { name: 'Priya Mehta',  role: 'MPH Relationship Manager', at: '2026-06-22T10:00:00Z' },
      checker: { name: 'Deepak Patel', role: 'Senior Underwriter',       at: '2026-06-23T09:00:00Z' },
    },
    consent: {
      requirementStatus: 'OPEN',
      channel: 'CCM_EMAIL',
      declarations: [
        { id: 'd0118-1', label: 'Free-Look Declaration'              },
        { id: 'd0118-2', label: 'Section 45 (IRDA Act)',              statSection: 'Section 45' },
        { id: 'd0118-3', label: 'Section 41 — Rebate Prohibition',    statSection: 'Section 41' },
        { id: 'd0118-4', label: 'Benefit Illustration Acknowledgement' },
        { id: 'd0118-5', label: 'GST Undertaking'                    },
      ],
      esign: null,
    },
  },

  'PRO-2026-0089': {
    proposalConfig: {
      requirementStatus: 'CLOSED',
      fields: {
        effectiveDate:                '2026-07-01',
        originalCommencementDate:     '2022-07-01',
        premiumPaymentMode:           'Annual',
        billingFrequency:             'Annually',
        collectionFrequency:          'Quarterly',
        ccmPreferences:               ['CCM Email', 'Portal Notification', 'Physical'],
        deliveryPreferences:          'Digital + Physical',
        beneficiaryNominationDefault: 'Nominee on Record',
        authorisedWaiverHolders:      ['Anjali Sinha', 'Meera Rao'],
        kycResponsibility:            'INSURER',
        servicingConfig: { cdFloatDays: 45, gracePeriodDays: 30, renewal: 'AUTO', coiIssuance: true, mpsIssuance: true, rhlIssuance: true },
      },
      signers: [
        { id: 'sg0089-1', name: 'Suresh Patel',  role: 'Chairman',      scope: 'Full Authority',   authorityLimit: 'Unlimited' },
        { id: 'sg0089-2', name: 'Meera Rao',     role: 'MD',            scope: 'Full Authority',   authorityLimit: '₹5Cr'     },
        { id: 'sg0089-3', name: 'Kiran Gupta',   role: 'CFO',           scope: 'Financial',        authorityLimit: '₹2Cr'     },
        { id: 'sg0089-4', name: 'Vinod Sharma',  role: 'HR Director',   scope: 'HR & Compliance',  authorityLimit: '₹1Cr'     },
      ],
      snapshotFrozen:   true,
      snapshotFrozenAt: '2026-06-28T11:00:00Z',
      maker:   { name: 'Anjali Sinha', role: 'MPH Relationship Manager', at: '2026-06-20T10:00:00Z' },
      checker: { name: 'Rahul Sharma', role: 'Senior Underwriter',       at: '2026-06-21T09:00:00Z' },
    },
    consent: {
      requirementStatus: 'CLOSED',
      channel: 'PORTAL',
      declarations: [
        { id: 'd0089-1', label: 'Free-Look Declaration',               acceptedBy: 'Suresh Patel', acceptedAt: '2026-06-28T11:00:00Z' },
        { id: 'd0089-2', label: 'Section 45 (IRDA Act)',               statSection: 'Section 45', acceptedBy: 'Suresh Patel', acceptedAt: '2026-06-28T11:00:00Z' },
        { id: 'd0089-3', label: 'Section 41 — Rebate Prohibition',     statSection: 'Section 41', acceptedBy: 'Suresh Patel', acceptedAt: '2026-06-28T11:00:00Z' },
        { id: 'd0089-4', label: 'Benefit Illustration Acknowledgement',                           acceptedBy: 'Suresh Patel', acceptedAt: '2026-06-28T11:00:00Z' },
        { id: 'd0089-5', label: 'GST Undertaking',                                               acceptedBy: 'Kiran Gupta',  acceptedAt: '2026-06-28T11:45:00Z' },
      ],
      esign: {
        provider: 'DigiSign', envelopeId: 'ENV-2026-NAV-0741', status: 'SIGNED',
        signer: 'Suresh Patel', sentAt: '2026-06-28T10:00:00Z', signedAt: '2026-06-28T11:00:00Z',
        certificateRef: 'CERT-ENV-2026-NAV-0741',
      },
      maker:   { name: 'Anjali Sinha', role: 'MPH Relationship Manager', at: '2026-06-28T10:00:00Z' },
      checker: { name: 'Rahul Sharma', role: 'Senior Underwriter',       at: '2026-06-28T14:00:00Z' },
    },
  },

  'PRO-2026-0074': {
    proposalConfig: {
      requirementStatus: 'CLOSED',
      fields: {
        effectiveDate:                '2026-06-01',
        originalCommencementDate:     null,
        premiumPaymentMode:           'Annual',
        billingFrequency:             'Annually',
        collectionFrequency:          'Annually',
        ccmPreferences:               ['CCM Email'],
        deliveryPreferences:          'Digital — Email',
        beneficiaryNominationDefault: 'Legal Heir',
        authorisedWaiverHolders:      ['Deepak Patel'],
        kycResponsibility:            'MPH',
        servicingConfig: { cdFloatDays: 30, gracePeriodDays: 15, renewal: 'MANUAL', coiIssuance: true, mpsIssuance: false, rhlIssuance: false },
      },
      signers: [
        { id: 'sg0074-1', name: 'Rajan Tiwari', role: 'Director',          scope: 'Full Authority', authorityLimit: 'Unlimited' },
        { id: 'sg0074-2', name: 'Pooja Nair',   role: 'Company Secretary', scope: 'Compliance',    authorityLimit: '₹50L'     },
      ],
      snapshotFrozen:   true,
      snapshotFrozenAt: '2026-06-05T11:00:00Z',
      maker:   { name: 'Deepak Patel', role: 'MPH Relationship Manager', at: '2026-05-22T09:00:00Z' },
      checker: { name: 'Anjali Sinha', role: 'Senior Underwriter',       at: '2026-05-23T10:00:00Z' },
    },
    consent: {
      requirementStatus: 'CLOSED',
      channel: 'CCM_EMAIL',
      declarations: [
        { id: 'd0074-1', label: 'Free-Look Declaration',               acceptedBy: 'Rajan Tiwari', acceptedAt: '2026-06-05T11:00:00Z' },
        { id: 'd0074-2', label: 'Section 45 (IRDA Act)',               statSection: 'Section 45', acceptedBy: 'Rajan Tiwari', acceptedAt: '2026-06-05T11:00:00Z' },
        { id: 'd0074-3', label: 'Section 41 — Rebate Prohibition',     statSection: 'Section 41', acceptedBy: 'Rajan Tiwari', acceptedAt: '2026-06-05T11:00:00Z' },
        { id: 'd0074-4', label: 'Benefit Illustration Acknowledgement',                           acceptedBy: 'Rajan Tiwari', acceptedAt: '2026-06-05T11:00:00Z' },
        { id: 'd0074-5', label: 'GST Undertaking',                                               acceptedBy: 'Pooja Nair',   acceptedAt: '2026-06-05T11:30:00Z' },
      ],
      esign: {
        provider: 'DigiSign', envelopeId: 'ENV-2026-BHR-0604', status: 'SIGNED',
        signer: 'Rajan Tiwari', sentAt: '2026-06-05T10:00:00Z', signedAt: '2026-06-05T11:00:00Z',
        certificateRef: 'CERT-ENV-2026-BHR-0604',
      },
      maker:   { name: 'Deepak Patel', role: 'MPH Relationship Manager', at: '2026-06-05T10:00:00Z' },
      checker: { name: 'Anjali Sinha', role: 'Senior Underwriter',       at: '2026-06-05T13:00:00Z' },
    },
  },

  'PRO-2026-0053': {
    proposalConfig: {
      requirementStatus: 'CLOSED',
      fields: {
        effectiveDate: '2026-06-01', originalCommencementDate: null,
        premiumPaymentMode: 'Annual', billingFrequency: 'Annually', collectionFrequency: 'Annually',
        ccmPreferences: ['CCM Email'], deliveryPreferences: 'Digital — Email',
        beneficiaryNominationDefault: 'Legal Heir', authorisedWaiverHolders: ['Priya Mehta'],
        kycResponsibility: 'MPH',
        servicingConfig: { cdFloatDays: 30, gracePeriodDays: 15, renewal: 'MANUAL', coiIssuance: true, mpsIssuance: false, rhlIssuance: false },
      },
      signers: [],
      snapshotFrozen: false,
      maker: { name: 'Priya Mehta', role: 'MPH Relationship Manager', at: '2026-05-07T09:00:00Z' },
      checker: { name: 'Deepak Patel', role: 'Senior Underwriter', at: '2026-05-08T10:00:00Z' },
    },
    consent: {
      requirementStatus: 'CANCELLED',
      channel: 'CCM_EMAIL',
      declarations: [
        { id: 'd0053-1', label: 'Free-Look Declaration' },
        { id: 'd0053-2', label: 'Section 45 (IRDA Act)', statSection: 'Section 45' },
        { id: 'd0053-3', label: 'Section 41 — Rebate Prohibition', statSection: 'Section 41' },
        { id: 'd0053-4', label: 'Benefit Illustration Acknowledgement' },
        { id: 'd0053-5', label: 'GST Undertaking' },
      ],
      esign: null,
    },
  },

  'PRO-2026-0041': {
    proposalConfig: {
      requirementStatus: 'OPEN',
      fields: {
        effectiveDate: '2026-07-01', originalCommencementDate: null,
        premiumPaymentMode: 'Annual', billingFrequency: 'Annually', collectionFrequency: 'Annually',
        ccmPreferences: ['CCM Email'], deliveryPreferences: 'Digital — Email',
        beneficiaryNominationDefault: 'Legal Heir', authorisedWaiverHolders: ['Rahul Sharma'],
        kycResponsibility: 'MPH',
        servicingConfig: { cdFloatDays: 30, gracePeriodDays: 15, renewal: 'MANUAL', coiIssuance: false, mpsIssuance: false, rhlIssuance: false },
      },
      signers: [],
      snapshotFrozen: false,
      maker: { name: 'Rahul Sharma', role: 'MPH Relationship Manager', at: '2026-04-20T09:00:00Z' },
      awaitingCheckFrom: 'Senior Underwriter',
    },
    consent: {
      requirementStatus: 'OPEN',
      channel: 'CCM_EMAIL',
      declarations: [
        { id: 'd0041-1', label: 'Free-Look Declaration' },
        { id: 'd0041-2', label: 'Section 45 (IRDA Act)', statSection: 'Section 45' },
        { id: 'd0041-3', label: 'Section 41 — Rebate Prohibition', statSection: 'Section 41' },
        { id: 'd0041-4', label: 'Benefit Illustration Acknowledgement' },
        { id: 'd0041-5', label: 'GST Undertaking' },
      ],
      esign: null,
    },
  },

  // PRO-2026-0103 — Pinnacle Auto Components, READY_TO_ISSUE, all gates closed
  'PRO-2026-0103': {
    proposalConfig: {
      requirementStatus: 'CLOSED',
      fields: {
        effectiveDate:                '2026-08-01',
        originalCommencementDate:     null,
        premiumPaymentMode:           'Annual',
        billingFrequency:             'Annually',
        collectionFrequency:          'Annually',
        ccmPreferences:               ['CCM Email', 'Portal Notification'],
        deliveryPreferences:          'Digital — Email + Portal',
        beneficiaryNominationDefault: 'Nominee on Record',
        authorisedWaiverHolders:      ['Anjali Sinha', 'Deepak Patel'],
        kycResponsibility:            'MPH',
        servicingConfig: { cdFloatDays: 30, gracePeriodDays: 15, renewal: 'AUTO', coiIssuance: true, mpsIssuance: false, rhlIssuance: false },
      },
      signers: [
        { id: 'sg0103-1', name: 'Harish Kapoor',   role: 'Managing Director',    scope: 'Full Authority',   authorityLimit: 'Unlimited' },
        { id: 'sg0103-2', name: 'Sheetal Bansal',   role: 'Chief Financial Officer', scope: 'Financial',    authorityLimit: '₹2Cr'     },
        { id: 'sg0103-3', name: 'Nitin Deshmukh',  role: 'VP — Human Resources', scope: 'HR & Compliance', authorityLimit: '₹75L'     },
      ],
      snapshotFrozen:   true,
      snapshotFrozenAt: '2026-07-04T10:00:00Z',
      maker:   { name: 'Anjali Sinha', role: 'MPH Relationship Manager', at: '2026-06-20T10:00:00Z' },
      checker: { name: 'Deepak Patel', role: 'Senior Underwriter',       at: '2026-06-21T09:00:00Z' },
    },
    consent: {
      requirementStatus: 'CLOSED',
      channel: 'PORTAL',
      declarations: [
        { id: 'd0103-1', label: 'Free-Look Declaration',                acceptedBy: 'Harish Kapoor',  acceptedAt: '2026-07-04T10:15:00Z' },
        { id: 'd0103-2', label: 'Section 45 (IRDA Act)',                statSection: 'Section 45',    acceptedBy: 'Harish Kapoor',  acceptedAt: '2026-07-04T10:15:00Z' },
        { id: 'd0103-3', label: 'Section 41 — Rebate Prohibition',      statSection: 'Section 41',    acceptedBy: 'Harish Kapoor',  acceptedAt: '2026-07-04T10:15:00Z' },
        { id: 'd0103-4', label: 'Benefit Illustration Acknowledgement',                               acceptedBy: 'Harish Kapoor',  acceptedAt: '2026-07-04T10:15:00Z' },
        { id: 'd0103-5', label: 'GST Undertaking',                                                   acceptedBy: 'Sheetal Bansal', acceptedAt: '2026-07-04T10:45:00Z' },
      ],
      esign: {
        provider: 'DigiSign', envelopeId: 'ENV-2026-PAC-0980', status: 'SIGNED',
        signer: 'Harish Kapoor', sentAt: '2026-07-04T09:30:00Z', signedAt: '2026-07-04T10:15:00Z',
        certificateRef: 'CERT-ENV-2026-PAC-0980',
      },
      maker:   { name: 'Anjali Sinha', role: 'MPH Relationship Manager', at: '2026-07-04T09:30:00Z' },
      checker: { name: 'Deepak Patel', role: 'Senior Underwriter',       at: '2026-07-04T11:00:00Z' },
    },
  },

  // PRO-2026-0147 — Pinnacle Pharma Research, INITIATED; party just linked, no signers yet
  'PRO-2026-0147': {
    proposalConfig: {
      requirementStatus: 'OPEN',
      fields: {
        effectiveDate:                '2026-09-01',
        originalCommencementDate:     null,
        premiumPaymentMode:           'Annual',
        billingFrequency:             'Annually',
        collectionFrequency:          'Annually',
        ccmPreferences:               ['CCM Email', 'Portal Notification'],
        deliveryPreferences:          'Digital — Email + Portal',
        beneficiaryNominationDefault: 'Nominee on Record',
        kycResponsibility:            'MPH',
        servicingConfig: { cdFloatDays: 30, gracePeriodDays: 30, renewal: 'AUTO', coiIssuance: true, mpsIssuance: false, rhlIssuance: false },
      },
      signers: [],
      snapshotFrozen: false,
    },
    consent: {
      requirementStatus: 'OPEN',
      channel: 'CCM_EMAIL',
      declarations: [
        { id: 'd0147-1', label: 'Free-Look Declaration' },
        { id: 'd0147-2', label: 'Section 45 (IRDA Act)', statSection: 'Section 45' },
        { id: 'd0147-3', label: 'Section 41 — Rebate Prohibition', statSection: 'Section 41' },
        { id: 'd0147-4', label: 'Benefit Illustration Acknowledgement' },
        { id: 'd0147-5', label: 'GST Undertaking' },
      ],
      esign: null,
    },
  },

  // PRO-2026-0131 — Novus Retail, INITIATED; freshly created, no config started
  'PRO-2026-0131': {
    proposalConfig: {
      requirementStatus: 'OPEN',
      fields: {},
      signers: [],
      snapshotFrozen: false,
    },
    consent: {
      requirementStatus: 'OPEN',
      channel: 'CCM_EMAIL',
      declarations: [
        { id: 'd0131-1', label: 'Free-Look Declaration' },
        { id: 'd0131-2', label: 'Section 45 (IRDA Act)', statSection: 'Section 45' },
        { id: 'd0131-3', label: 'Section 41 — Rebate Prohibition', statSection: 'Section 41' },
        { id: 'd0131-4', label: 'Benefit Illustration Acknowledgement' },
        { id: 'd0131-5', label: 'GST Undertaking' },
      ],
      esign: null,
    },
  },

  // PRO-2026-0144 — Kestrel Power, REJECTED at intake; no config was raised
  'PRO-2026-0144': {
    proposalConfig: {
      requirementStatus: 'CANCELLED',
      fields: {},
      signers: [],
      snapshotFrozen: false,
    },
    consent: {
      requirementStatus: 'CANCELLED',
      channel: 'CCM_EMAIL',
      declarations: [],
      esign: null,
    },
  },
};

// ─── Route handler ────────────────────────────────────────────────────────────

const COUNTS_AS_CLOSED = new Set<RequirementStatus>(['CLOSED', 'WAIVED']);

type RouteContext = { params: Promise<{ proposalId: string }> };

export async function PATCH(req: NextRequest, ctx: RouteContext) {
  const { proposalId } = await ctx.params;
  const body = await req.json() as { status?: ProposalStatus };
  if (!body.status) return NextResponse.json({ error: 'status is required' }, { status: 400 });

  const store = getStore();
  const idx = store.findIndex((p) => p.proposalId === proposalId);
  if (idx === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const updated = { ...store[idx], status: body.status } as typeof store[0];

  // When transitioning to ISSUED, initialise memberDrain from the census count so
  // the Overview member-drain panel shows a real progress bar right away.
  if (body.status === 'ISSUED' && updated.memberDrain === null) {
    const censusTotalRaw = DETAIL[proposalId]?.domain?.census?.total;
    const censusTotal = typeof censusTotalRaw === 'number' ? censusTotalRaw : 0;
    if (censusTotal > 0) {
      updated.memberDrain = { resolved: 0, total: censusTotal };
    }
  }

  store[idx] = updated;
  return NextResponse.json(updated);
}

/** Parse a formatted INR string like '₹50,00,000' → 5000000 */
function parseFclAmount(s?: string): number | undefined {
  if (!s) return undefined;
  const n = parseInt(s.replace(/[₹,\s]/g, ''), 10);
  return isNaN(n) ? undefined : n;
}

export async function GET(_req: NextRequest, ctx: RouteContext) {
  const { proposalId } = await ctx.params;
  const store = getStore();
  const base = store.find((p) => p.proposalId === proposalId);
  if (!base) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const extra = DETAIL[proposalId] ?? {
    requirements: [],
    auditLog: [],
    domain: {
      requirements: { open: 0, total: 0 },
      census: { priced: 0, total: 0 },
      funds: { billed: null, received: null },
      documents: { collected: 0, required: 0 },
      parties: { signersDesignated: 0, snapshotFrozen: false },
    },
  };

  // Compute live mintReadiness from requirements (keeps header in sync with checklist)
  const liveClosed = extra.requirements.filter((r) => COUNTS_AS_CLOSED.has(r.status)).length;
  const liveTotal  = extra.requirements.length;

  const detail: ProposalDetail = {
    ...base,
    mintReadiness: liveTotal > 0 ? { closed: liveClosed, total: liveTotal } : base.mintReadiness,
    ...extra,
    quoteSnapshotTab: DETAIL_SNAPSHOT[proposalId],
    configTab:    DETAIL_CONFIG[proposalId],
    censusTab:    (() => {
      const draft    = DETAIL_CENSUS[proposalId];
      const snapshot = DETAIL_SNAPSHOT[proposalId];
      if (!draft) return undefined;
      const fclByPlan: Record<string, number> = {};
      for (const pt of snapshot?.planTerms ?? []) {
        const code   = pt.planRef.replace(/^PLN-/, '');
        const amount = parseFclAmount(pt.noEvidenceLimit);
        if (amount != null) fclByPlan[code] = amount;
      }
      return { ...draft, fclByPlan: Object.keys(fclByPlan).length ? fclByPlan : draft.fclByPlan };
    })(),
    fundsTab:     DETAIL_FUNDS[proposalId],
    documentsTab: DETAIL_DOCUMENTS[proposalId],
    partiesTab:   DETAIL_PARTIES[proposalId],
    historyTab:   DETAIL_HISTORY[proposalId],
  };

  // Derive FCL split + route breakdown bar from per-member data in census tab
  const censusDraft = DETAIL_CENSUS[proposalId];
  if (censusDraft) {
    const ms = censusDraft.members;

    // FCL split (for metric strip)
    const covered   = ms.filter((m) => m.requestedCover != null && m.noEvidenceLimit != null);
    const withinFcl = covered.filter((m) => m.requestedCover! <= m.noEvidenceLimit!).length;
    const aboveFcl  = covered.filter((m) => m.requestedCover! >  m.noEvidenceLimit!).length;

    // Route breakdown bar (same derivation as census-tab FCL bar)
    const stp      = ms.filter((m) => (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'STP').length;
    const nstp     = ms.filter((m) => (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'NSTP').length;
    const refer    = ms.filter((m) => m.route === 'IN_ASSESSMENT').length;
    const repair   = ms.filter((m) => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED').length;
    const rejected = ms.filter((m) => m.route === 'REJECTED').length;

    detail.domain = {
      ...detail.domain,
      census: {
        ...detail.domain.census,
        ...(withinFcl + aboveFcl > 0 ? { withinFcl, aboveFcl } : {}),
        ...(stp + nstp + refer + repair + rejected > 0 ? { routeBar: { stp, nstp, refer, repair, rejected } } : {}),
      },
    };
  }

  // Derive parties KYC / sanction / VAN from DETAIL_PARTIES and merge into domain.parties
  const partiesData = DETAIL_PARTIES[proposalId];
  if (partiesData) {
    const kycStatus      = partiesData.mph?.kycStatus;
    const sanctionStatus = partiesData.mph?.sanctionStatus;
    const vanStatus: 'ADDED' | 'PENDING' | 'NOT_ADDED' = partiesData.van?.primary?.virtualAccountNo
      ? 'ADDED'
      : partiesData.van
      ? 'PENDING'
      : 'NOT_ADDED';
    detail.domain = {
      ...detail.domain,
      parties: { ...detail.domain.parties, kycStatus, sanctionStatus, vanStatus },
    };
  }

  return NextResponse.json(detail);
}
