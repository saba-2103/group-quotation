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
  census:       { priced: number; total: number };
  funds:        { billed: number | null; received: number | null };
  documents:    { collected: number; required: number };
  parties:      { signersDesignated: number; snapshotFrozen: boolean };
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
}

// ─── Documents-tab types ─────────────────────────────────────────────────────

type RequiredDocStatus = 'MISSING' | 'COLLECTED' | 'APPROVED';
type DocStatus = 'COLLECTED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';

interface RequiredDocItem {
  typeKey: string; label: string; description?: string;
  status: RequiredDocStatus;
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
}

interface PartiesTabData { mph: MphIdentity; }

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

interface ProposalDetail extends ProposalSummary {
  requirements: RequirementRow[];
  auditLog: AuditEntry[];
  domain: DomainSummary;
  memberDrainIsStalled?: boolean;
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
};

const DETAIL: Record<string, DetailExtra> = {
  'PRO-2026-0097': {
    requirements: [
      { id: 'r0097-1', typeKey: 'PROPOSAL_CONFIG',   label: 'Deal Setup',                status: 'CLOSED',      lastComputedAt: '2026-06-25T09:00:00Z', isMintGating: true, assignee: 'Rahul Sharma',  openedAt: '2026-06-22T14:00:00Z' },
      { id: 'r0097-2', typeKey: 'CENSUS_PRICING',    label: 'Census & Pricing',           status: 'CLOSED',      lastComputedAt: '2026-06-28T14:00:00Z', isMintGating: true, assignee: 'Deepak Patel',  openedAt: '2026-06-22T14:00:00Z' },
      { id: 'r0097-3', typeKey: 'KYC_VERIFICATION',  label: 'KYC & AML Verification',     status: 'CLOSED',      lastComputedAt: '2026-06-30T10:00:00Z', isMintGating: true, assignee: 'Anjali Sinha',  openedAt: '2026-06-22T14:00:00Z' },
      { id: 'r0097-4', typeKey: 'FUNDS_RECEIPT',     label: 'Funds Receipt',              status: 'CLOSED',      lastComputedAt: '2026-07-01T14:00:00Z', isMintGating: true,                            openedAt: '2026-06-22T14:00:00Z' },
      { id: 'r0097-5', typeKey: 'SIGNATORIES',       label: 'Signatories & Consent',      status: 'CLOSED',      lastComputedAt: '2026-07-02T11:00:00Z', isMintGating: true, assignee: 'Rahul Sharma',  openedAt: '2026-06-22T14:00:00Z' },
      { id: 'r0097-6', typeKey: 'POLICY_LOCK',       label: 'Policy Configuration Lock',  status: 'OPEN',        lastComputedAt: '2026-07-06T08:00:00Z', isMintGating: true, assignee: 'Anjali Sinha',  openedAt: '2026-07-04T08:00:00Z', slaDate: '2026-07-09' },
    ],
    auditLog: [
      { id: 'a0097-1', eventType: 'REQUIREMENT_CLOSED',    actor: 'Rahul Sharma',  ts: '2026-07-02T11:00:00Z', note: 'All 3 signatories confirmed and snapshot frozen' },
      { id: 'a0097-2', eventType: 'REQUIREMENT_CLOSED',    actor: 'System',        ts: '2026-07-01T14:00:00Z', note: 'Full funds receipt of ₹82.8L confirmed via RTGS' },
      { id: 'a0097-3', eventType: 'REQUIREMENT_CLOSED',    actor: 'Anjali Sinha',  ts: '2026-06-30T10:00:00Z', note: 'KYC & AML check passed — all 956 members cleared' },
      { id: 'a0097-4', eventType: 'REQUIREMENT_CLOSED',    actor: 'Deepak Patel',  ts: '2026-06-28T14:00:00Z', note: 'Census & pricing approved — 956 lives, ₹82.8L gross' },
      { id: 'a0097-5', eventType: 'PROPOSAL_INITIATED',    actor: 'Rahul Sharma',  ts: '2026-06-22T14:00:00Z', note: 'Proposal PRO-2026-0097 initiated from RFQ-D001 / V11' },
    ],
    domain: {
      requirements: { open: 1,   total: 6   },
      census:       { priced: 956, total: 956 },
      funds:        { billed: 8283600,  received: 8283600  },
      documents:    { collected: 6, required: 6 },
      parties:      { signersDesignated: 3, snapshotFrozen: true },
    },
    memberDrainIsStalled: false,
  },

  'PRO-2026-0118': {
    requirements: [
      { id: 'r0118-1', typeKey: 'PROPOSAL_CONFIG',      label: 'Deal Setup',                status: 'CLOSED',      lastComputedAt: '2026-06-22T10:00:00Z', isMintGating: true, assignee: 'Priya Mehta',   openedAt: '2026-06-21T10:00:00Z' },
      { id: 'r0118-2', typeKey: 'CENSUS_PRICING',       label: 'Census & Pricing',           status: 'CLOSED',      lastComputedAt: '2026-06-28T14:00:00Z', isMintGating: true, assignee: 'Deepak Patel',  openedAt: '2026-06-21T10:00:00Z' },
      { id: 'r0118-3', typeKey: 'FUNDS_INITIAL',        label: 'Initial Funds Receipt',      status: 'CLOSED',      lastComputedAt: '2026-07-03T09:00:00Z', isMintGating: true,                            openedAt: '2026-06-21T10:00:00Z' },
      { id: 'r0118-4', typeKey: 'KYC_VERIFICATION',     label: 'KYC & AML Verification',     status: 'IN_PROGRESS', lastComputedAt: '2026-07-04T11:00:00Z', isMintGating: true, assignee: 'Priya Mehta',   openedAt: '2026-06-21T10:00:00Z', slaDate: '2026-07-05' },
      { id: 'r0118-5', typeKey: 'DOCUMENT_COLLECTION',  label: 'Document Collection',        status: 'OPEN',        lastComputedAt: '2026-07-05T09:30:00Z', isMintGating: true, assignee: 'Priya Mehta',   openedAt: '2026-07-05T09:30:00Z', slaDate: '2026-07-08', hadRegression: true },
      { id: 'r0118-6', typeKey: 'SIGNATORIES',          label: 'Signatories & Consent',      status: 'BLOCKED',     lastComputedAt: '2026-07-05T09:30:00Z', isMintGating: true,                            openedAt: '2026-06-21T10:00:00Z', dependsOn: 'Document Collection' },
    ],
    auditLog: [
      { id: 'a0118-1', eventType: 'REQUIREMENT_REGRESSION', actor: 'System',       ts: '2026-07-05T09:30:00Z', note: 'Document Collection reopened — submitted policy document rejected after compliance review' },
      { id: 'a0118-2', eventType: 'REQUIREMENT_IN_PROGRESS', actor: 'Priya Mehta', ts: '2026-07-04T11:00:00Z', note: 'KYC verification package submitted to compliance desk' },
      { id: 'a0118-3', eventType: 'REQUIREMENT_CLOSED',     actor: 'System',       ts: '2026-07-03T09:00:00Z', note: 'Initial funds receipt of ₹55.2L confirmed via NEFT' },
      { id: 'a0118-4', eventType: 'REQUIREMENT_CLOSED',     actor: 'Deepak Patel', ts: '2026-06-28T14:00:00Z', note: 'Census & pricing run approved — 428 lives, ₹55.2L gross' },
      { id: 'a0118-5', eventType: 'PROPOSAL_INITIATED',     actor: 'Priya Mehta',  ts: '2026-06-21T10:00:00Z', note: 'Proposal PRO-2026-0118 initiated from RFQ-D005 / V1 (Vertex Steelworks Pvt Ltd)' },
    ],
    domain: {
      requirements: { open: 3,   total: 6   },
      census:       { priced: 428, total: 428 },
      funds:        { billed: 5524800, received: 5524800 },
      documents:    { collected: 2, required: 4 },
      parties:      { signersDesignated: 2, snapshotFrozen: false },
    },
    memberDrainIsStalled: false,
  },

  'PRO-2026-0089': {
    requirements: [
      { id: 'r0089-1', typeKey: 'PROPOSAL_CONFIG',   label: 'Deal Setup',                status: 'CLOSED', lastComputedAt: '2026-06-12T10:00:00Z' },
      { id: 'r0089-2', typeKey: 'CENSUS_PRICING',    label: 'Census & Pricing',           status: 'CLOSED', lastComputedAt: '2026-06-18T14:00:00Z' },
      { id: 'r0089-3', typeKey: 'KYC_VERIFICATION',  label: 'KYC & AML Verification',     status: 'CLOSED', lastComputedAt: '2026-06-22T09:00:00Z' },
      { id: 'r0089-4', typeKey: 'FUNDS_RECEIPT',     label: 'Funds Receipt',              status: 'CLOSED', lastComputedAt: '2026-07-01T14:00:00Z' },
      { id: 'r0089-5', typeKey: 'SIGNATORIES',       label: 'Signatories & Consent',      status: 'CLOSED', lastComputedAt: '2026-06-28T11:00:00Z' },
      { id: 'r0089-6', typeKey: 'POLICY_LOCK',       label: 'Policy Configuration Lock',  status: 'CLOSED', lastComputedAt: '2026-07-03T16:00:00Z' },
    ],
    auditLog: [
      { id: 'a0089-1', eventType: 'POLICY_ISSUED',         actor: 'System',        ts: '2026-07-04T10:00:00Z', note: 'Policy GTL-NV-2026-4521 issued and cover activated for 1,350 members' },
      { id: 'a0089-2', eventType: 'REQUIREMENT_CLOSED',    actor: 'Anjali Sinha',  ts: '2026-07-03T16:00:00Z', note: 'Policy Configuration Lock finalised — all terms locked' },
      { id: 'a0089-3', eventType: 'REQUIREMENT_CLOSED',    actor: 'System',        ts: '2026-07-01T14:00:00Z', note: '₹1.24Cr received in full — RTGS confirmed' },
      { id: 'a0089-4', eventType: 'SIGNATORY_COMPLETED',   actor: 'System',        ts: '2026-06-28T11:00:00Z', note: 'All 4 signatories e-signed — consent snapshot frozen' },
      { id: 'a0089-5', eventType: 'PROPOSAL_INITIATED',    actor: 'Anjali Sinha',  ts: '2026-06-10T09:00:00Z', note: 'Proposal PRO-2026-0089 initiated from RFQ-D010 / V1' },
    ],
    domain: {
      requirements: { open: 0,    total: 6    },
      census:       { priced: 1350, total: 1350 },
      funds:        { billed: 12450000, received: 12450000 },
      documents:    { collected: 7, required: 7 },
      parties:      { signersDesignated: 4, snapshotFrozen: true },
    },
    memberDrainIsStalled: false,
  },

  'PRO-2026-0074': {
    requirements: [
      { id: 'r0074-1', typeKey: 'PROPOSAL_CONFIG',   label: 'Deal Setup',                status: 'CLOSED', lastComputedAt: '2026-05-20T09:00:00Z' },
      { id: 'r0074-2', typeKey: 'CENSUS_PRICING',    label: 'Census & Pricing',           status: 'CLOSED', lastComputedAt: '2026-05-25T14:00:00Z' },
      { id: 'r0074-3', typeKey: 'KYC_VERIFICATION',  label: 'KYC & AML Verification',     status: 'CLOSED', lastComputedAt: '2026-05-28T10:00:00Z' },
      { id: 'r0074-4', typeKey: 'FUNDS_RECEIPT',     label: 'Funds Receipt',              status: 'CLOSED', lastComputedAt: '2026-06-02T14:00:00Z' },
      { id: 'r0074-5', typeKey: 'SIGNATORIES',       label: 'Signatories & Consent',      status: 'CLOSED', lastComputedAt: '2026-06-05T11:00:00Z' },
      { id: 'r0074-6', typeKey: 'POLICY_LOCK',       label: 'Policy Configuration Lock',  status: 'CLOSED', lastComputedAt: '2026-06-08T09:00:00Z' },
    ],
    auditLog: [
      { id: 'a0074-1', eventType: 'POLICY_ISSUED',      actor: 'System',       ts: '2026-06-10T09:00:00Z', note: 'Policy GTL-BC-2026-3887 completed — all 520 members resolved' },
      { id: 'a0074-2', eventType: 'REQUIREMENT_CLOSED', actor: 'Deepak Patel', ts: '2026-06-08T09:00:00Z', note: 'Policy Configuration Lock finalised' },
      { id: 'a0074-3', eventType: 'REQUIREMENT_CLOSED', actor: 'System',       ts: '2026-06-02T14:00:00Z', note: '₹38.8L received in full' },
      { id: 'a0074-4', eventType: 'REQUIREMENT_CLOSED', actor: 'Deepak Patel', ts: '2026-05-25T14:00:00Z', note: 'Census & pricing approved — 520 lives' },
      { id: 'a0074-5', eventType: 'PROPOSAL_INITIATED', actor: 'Deepak Patel', ts: '2026-05-18T09:00:00Z', note: 'Proposal PRO-2026-0074 initiated from RFQ-D011 / V1' },
    ],
    domain: {
      requirements: { open: 0,   total: 6   },
      census:       { priced: 520, total: 520 },
      funds:        { billed: 3875000, received: 3875000 },
      documents:    { collected: 5, required: 5 },
      parties:      { signersDesignated: 2, snapshotFrozen: true },
    },
    memberDrainIsStalled: false,
  },

  'PRO-2026-0053': {
    requirements: [
      { id: 'r0053-1', typeKey: 'PROPOSAL_CONFIG',   label: 'Deal Setup',                status: 'CLOSED',    lastComputedAt: '2026-05-07T09:00:00Z' },
      { id: 'r0053-2', typeKey: 'CENSUS_PRICING',    label: 'Census & Pricing',           status: 'CLOSED',    lastComputedAt: '2026-05-12T14:00:00Z' },
      { id: 'r0053-3', typeKey: 'KYC_VERIFICATION',  label: 'KYC & AML Verification',     status: 'CANCELLED', lastComputedAt: '2026-05-20T10:00:00Z' },
      { id: 'r0053-4', typeKey: 'FUNDS_RECEIPT',     label: 'Funds Receipt',              status: 'CANCELLED', lastComputedAt: '2026-05-20T10:00:00Z' },
      { id: 'r0053-5', typeKey: 'SIGNATORIES',       label: 'Signatories & Consent',      status: 'CANCELLED', lastComputedAt: '2026-05-20T10:00:00Z' },
      { id: 'r0053-6', typeKey: 'POLICY_LOCK',       label: 'Policy Configuration Lock',  status: 'CANCELLED', lastComputedAt: '2026-05-20T10:00:00Z' },
    ],
    auditLog: [
      { id: 'a0053-1', eventType: 'PROPOSAL_WITHDRAWN', actor: 'Priya Mehta',  ts: '2026-05-20T10:00:00Z', note: 'Proposal withdrawn by MPH — client chose competitor pricing' },
      { id: 'a0053-2', eventType: 'REQUIREMENT_CLOSED', actor: 'Deepak Patel', ts: '2026-05-12T14:00:00Z', note: 'Census & pricing approved — 284 lives' },
      { id: 'a0053-3', eventType: 'REQUIREMENT_CLOSED', actor: 'Priya Mehta',  ts: '2026-05-07T09:00:00Z', note: 'Deal setup completed' },
      { id: 'a0053-4', eventType: 'PROPOSAL_INITIATED', actor: 'Priya Mehta',  ts: '2026-05-05T09:00:00Z', note: 'Proposal PRO-2026-0053 initiated from RFQ-D012 / V1' },
      { id: 'a0053-5', eventType: 'PROPOSAL_INITIATED', actor: 'System',       ts: '2026-05-05T08:00:00Z', note: 'Mint-gate requirements raised (6 types)' },
    ],
    domain: {
      requirements: { open: 0,   total: 2   },
      census:       { priced: 284, total: 284 },
      funds:        { billed: null, received: null },
      documents:    { collected: 1, required: 3 },
      parties:      { signersDesignated: 0, snapshotFrozen: false },
    },
  },

  'PRO-2026-0041': {
    requirements: [
      { id: 'r0041-1', typeKey: 'PROPOSAL_CONFIG',   label: 'Deal Setup',                status: 'CLOSED',    lastComputedAt: '2026-04-22T09:00:00Z' },
      { id: 'r0041-2', typeKey: 'CENSUS_PRICING',    label: 'Census & Pricing',           status: 'OPEN',      lastComputedAt: '2026-06-25T18:00:00Z' },
      { id: 'r0041-3', typeKey: 'KYC_VERIFICATION',  label: 'KYC & AML Verification',     status: 'OPEN',      lastComputedAt: '2026-06-25T18:00:00Z' },
      { id: 'r0041-4', typeKey: 'FUNDS_RECEIPT',     label: 'Funds Receipt',              status: 'CANCELLED', lastComputedAt: '2026-06-25T18:00:00Z' },
      { id: 'r0041-5', typeKey: 'SIGNATORIES',       label: 'Signatories & Consent',      status: 'BLOCKED',   lastComputedAt: '2026-06-25T18:00:00Z', dependsOn: 'Census & Pricing' },
      { id: 'r0041-6', typeKey: 'POLICY_LOCK',       label: 'Policy Configuration Lock',  status: 'CANCELLED', lastComputedAt: '2026-06-25T18:00:00Z' },
    ],
    auditLog: [
      { id: 'a0041-1', eventType: 'PROPOSAL_EXPIRED',   actor: 'System',        ts: '2026-06-25T18:00:00Z', note: 'Proposal expired — SLA deadline reached with outstanding requirements' },
      { id: 'a0041-2', eventType: 'REQUIREMENT_OPENED', actor: 'System',        ts: '2026-05-10T09:00:00Z', note: 'Census & Pricing requirement raised — awaiting actuary run' },
      { id: 'a0041-3', eventType: 'REQUIREMENT_CLOSED', actor: 'Rahul Sharma',  ts: '2026-04-22T09:00:00Z', note: 'Deal setup completed' },
      { id: 'a0041-4', eventType: 'PROPOSAL_INITIATED', actor: 'Rahul Sharma',  ts: '2026-04-20T09:00:00Z', note: 'Proposal PRO-2026-0041 initiated from RFQ-D013 / V1' },
      { id: 'a0041-5', eventType: 'PROPOSAL_INITIATED', actor: 'System',        ts: '2026-04-20T08:30:00Z', note: 'Mint-gate requirements raised (6 types)' },
    ],
    domain: {
      requirements: { open: 3,   total: 4   },
      census:       { priced: 0,   total: 312 },
      funds:        { billed: null, received: null },
      documents:    { collected: 0, required: 4 },
      parties:      { signersDesignated: 0, snapshotFrozen: false },
    },
  },

  // PRO-2026-0131 — Novus Retail, INITIATED (fresh from quote)
  'PRO-2026-0131': {
    requirements: [
      { id: 'r0131-1', typeKey: 'PROPOSAL_CONFIG',  label: 'Deal Setup',               status: 'OPEN', lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, assignee: 'Priya Mehta', openedAt: '2026-07-06T11:30:00Z', slaDate: '2026-07-10' },
      { id: 'r0131-2', typeKey: 'CENSUS_PRICING',   label: 'Census & Pricing',          status: 'BLOCKED', lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, openedAt: '2026-07-06T11:30:00Z', dependsOn: 'Deal Setup' },
      { id: 'r0131-3', typeKey: 'KYC_VERIFICATION', label: 'KYC & AML Verification',    status: 'BLOCKED', lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, openedAt: '2026-07-06T11:30:00Z', dependsOn: 'Deal Setup' },
      { id: 'r0131-4', typeKey: 'FUNDS_RECEIPT',    label: 'Funds Receipt',             status: 'BLOCKED', lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, openedAt: '2026-07-06T11:30:00Z', dependsOn: 'Census & Pricing' },
      { id: 'r0131-5', typeKey: 'SIGNATORIES',      label: 'Signatories & Consent',     status: 'BLOCKED', lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, openedAt: '2026-07-06T11:30:00Z', dependsOn: 'Deal Setup' },
      { id: 'r0131-6', typeKey: 'POLICY_LOCK',      label: 'Policy Configuration Lock', status: 'BLOCKED', lastComputedAt: '2026-07-06T11:30:00Z', isMintGating: true, openedAt: '2026-07-06T11:30:00Z', dependsOn: 'Deal Setup' },
    ],
    auditLog: [
      { id: 'a0131-1', eventType: 'PROPOSAL_INITIATED', actor: 'System',       ts: '2026-07-06T11:30:00Z', note: 'Mint-gate requirements raised (6 types)' },
      { id: 'a0131-2', eventType: 'PROPOSAL_INITIATED', actor: 'Priya Mehta',  ts: '2026-07-06T11:30:00Z', note: 'Proposal PRO-2026-0131 initiated from RFQ-D004 / V5' },
    ],
    domain: {
      requirements: { open: 1, total: 6 },
      census:        { priced: 0, total: 0 },
      funds:         { billed: null, received: null },
      documents:     { collected: 0, required: 0 },
      parties:       { signersDesignated: 0, snapshotFrozen: false },
    },
  },
};

// ─── Per-proposal documents tab seed data ────────────────────────────────────

// Compact factory helpers
const rr = (
  typeKey: string, label: string, status: RequiredDocStatus, description?: string,
): RequiredDocItem => ({ typeKey, label, status, ...(description ? { description } : {}) });

const dd = (
  id: string, typeKey: string, typeLabel: string, fileName: string,
  status: DocStatus, wetSig: boolean, attachedAt: string, attachedBy: string,
  signedOn?: string,
): AttachedDoc => ({
  id, typeKey, typeLabel, fileName, status, hasWetSignature: wetSig,
  attachedAt, attachedBy, ...(signedOn ? { signedOn } : {}),
});

// ─── Per-proposal parties tab seed data ───────────────────────────────────────

const DETAIL_PARTIES: Record<string, PartiesTabData> = {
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
  },
  'PRO-2026-0118': {
    mph: {
      companyName: 'Vertex Steelworks Pvt. Ltd.',
      cin: 'U27310GJ2003PTC043211',
      partyRef: 'PTY-2026-0041',
      kycStatus: 'VERIFIED',
      sanctionStatus: 'CLEAN',
      active: true,
      registeredAddress: 'Plot 14, Industrial Area Phase II, Surat – 395 010',
      contactName: 'Rajan Pillai (CFO)',
      contactEmail: 'rajan.pillai@vertexsteel.com',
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
      he('h0118-04','2026-06-28T10:00:00Z','CENSUS_UPLOADED',      'Rajan Pillai', 'Batch VS-2026-BATCH-001 uploaded (431 rows).',                'VS-2026-BATCH-001'),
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
      he('h0097-18','2026-07-01T16:00:00Z','MINT_GATE_PASSED',     'System',       'All 6 requirements closed — proposal cleared for issuance.'),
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
      he('h0097-02','2026-06-20T09:01:00Z','REQUIREMENT_OPENED',   'System',       '6 requirements opened on proposal initiation.'),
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
      rr('cheque',  'Cancelled Cheque',            'APPROVED'),
      rr('edl',     'Employee Declaration List',   'APPROVED'),
    ],
    documents: [
      dd('doc-0074-1','mpf',    'Master Proposal Form',     'MPF_Bharat_2026.pdf',  'APPROVED', true,  '2026-05-20T10:00:00Z','Nirmala Rao','2026-05-19'),
      dd('doc-0074-2','boardres','Board Resolution',         'Bharat_BoardRes.pdf',  'APPROVED', true,  '2026-05-20T10:05:00Z','Nirmala Rao','2026-05-19'),
      dd('doc-0074-3','cheque', 'Cancelled Cheque',          'Bharat_Axis_CC.pdf',   'APPROVED', false, '2026-05-20T10:10:00Z','Nirmala Rao'),
      dd('doc-0074-4','edl',    'Employee Declaration List', 'Bharat_EDL_520.xlsx',  'APPROVED', false, '2026-05-20T10:15:00Z','Nirmala Rao'),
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
};

// ─── Per-proposal funds tab seed data ────────────────────────────────────────

const DETAIL_FUNDS: Record<string, FundsTabData> = {
  // PRO-2026-0097 — active (unacknowledged) shortfall on employee leg; IN_PROGRESS
  'PRO-2026-0097': {
    requirementStatus: 'IN_PROGRESS',
    billedAmount: 8_283_600,
    currency: 'INR',
    legs: [
      { id: 'leg-0097-1', source: 'EMPLOYER',  label: 'Employer Contribution', expectedAmount: 7_500_000, collectedAmount: 7_500_000, status: 'REALIZED', transactionRef: 'RTGS202630001234' },
      { id: 'leg-0097-2', source: 'EMPLOYEE',  label: 'Employee Contribution', expectedAmount:   783_600, collectedAmount:   743_600, status: 'PARTIAL'  },
      { id: 'leg-0097-3', source: 'FLOAT',     label: 'Float Account',         expectedAmount:         0, collectedAmount:         0, status: 'WAIVED'   },
    ],
    shortfall: { legId: 'leg-0097-2', legLabel: 'Employee Contribution', amount: 40_000 },
    reconciliation: [
      { id: 'rec-0097-1', amount: 7_500_000, utr: 'RTGS202630001234', receivedAt: '2026-07-01T10:30:00Z', isRealized: true, remarks: 'Employer initial receipt' },
      { id: 'rec-0097-2', amount:   743_600, utr: 'NEFT202630005678', receivedAt: '2026-07-01T14:15:00Z', isRealized: true, remarks: 'Employee batch — partial' },
    ],
  },

  // PRO-2026-0118 — clean, fully realized, no shortfall
  'PRO-2026-0118': {
    requirementStatus: 'CLOSED',
    billedAmount: 5_524_800,
    currency: 'INR',
    legs: [
      { id: 'leg-0118-1', source: 'EMPLOYER', label: 'Employer Contribution', expectedAmount: 5_524_800, collectedAmount: 5_524_800, status: 'REALIZED', transactionRef: 'NEFT202630000123' },
    ],
    reconciliation: [
      { id: 'rec-0118-1', amount: 5_524_800, utr: 'NEFT202630000123', receivedAt: '2026-06-30T11:00:00Z', isRealized: true, remarks: 'Initial receipt — single employer tranche' },
    ],
  },

  // PRO-2026-0089 — shortfall acknowledged by Head of UW Ops (demo of ack'd state)
  'PRO-2026-0089': {
    requirementStatus: 'CLOSED',
    billedAmount: 12_450_000,
    currency: 'INR',
    legs: [
      { id: 'leg-0089-1', source: 'EMPLOYER', label: 'Employer Contribution', expectedAmount: 11_000_000, collectedAmount: 11_000_000, status: 'REALIZED', transactionRef: 'RTGS202620009876' },
      { id: 'leg-0089-2', source: 'MPH',      label: 'MPH Float',             expectedAmount:  1_550_000, collectedAmount:  1_450_000, status: 'PARTIAL'  },
      { id: 'leg-0089-3', source: 'FLOAT',    label: 'Group Float',           expectedAmount:          0, collectedAmount:          0, status: 'WAIVED'   },
    ],
    shortfall: {
      legId: 'leg-0089-2', legLabel: 'MPH Float', amount: 100_000,
      ack: { name: 'Priya Iyer', role: 'Head of UW Operations', at: '2026-06-15T10:30:00Z' },
    },
    reconciliation: [
      { id: 'rec-0089-1', amount: 11_000_000, utr: 'RTGS202620009876', receivedAt: '2026-06-12T09:00:00Z', isRealized: true },
      { id: 'rec-0089-2', amount:  1_450_000, utr: 'NEFT202620009877', receivedAt: '2026-06-13T11:30:00Z', isRealized: true, remarks: 'MPH Float — partial. Shortfall acknowledged.' },
    ],
  },

  // PRO-2026-0074 — clean
  'PRO-2026-0074': {
    requirementStatus: 'CLOSED',
    billedAmount: 3_880_000,
    currency: 'INR',
    legs: [
      { id: 'leg-0074-1', source: 'EMPLOYER', label: 'Employer Contribution', expectedAmount: 3_880_000, collectedAmount: 3_880_000, status: 'REALIZED', transactionRef: 'NEFT202610004521' },
    ],
    reconciliation: [
      { id: 'rec-0074-1', amount: 3_880_000, utr: 'NEFT202610004521', receivedAt: '2026-05-22T08:30:00Z', isRealized: true },
    ],
  },

  // PRO-2026-0041 — blocked: census never completed
  'PRO-2026-0041': {
    requirementStatus: 'BLOCKED',
    blockedOn: 'Census & Pricing',
    billedAmount: 0,
    currency: 'INR',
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
};

// ─── Per-proposal census tab seed data ───────────────────────────────────────

// Compact member row factory
const m = (
  ref: string, name: string, age: number, gender: 'M'|'F',
  plan: string, planLabel: string, cls: 'STP'|'NSTP',
  route: MemberRoute, premium: number|undefined, open: number,
): CensusMemberRow => ({ memberRef: ref, name, age, gender, planCode: plan, planLabel, classification: cls, premium, route, openItemsCount: open });

const DETAIL_CENSUS: Record<string, CensusTabData> = {
  'PRO-2026-0118': {
    batch: {
      batchRef: 'VS-2026-BATCH-001',
      uploadedAt: '2026-06-28T10:00:00Z',
      lastProcessedAt: '2026-06-28T14:30:00Z',
      rowsLoaded: 428, rowsRejected: 3, rowsPending: 12,
      processingRatePerMin: 0, isStalled: true,
      routeSummary: { resolved: 360, resolvedAtBase: 25, repair: 18, inAssessment: 14, rejected: 8, failed: 3, pending: 0 },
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
        openItems: [{ id: 'voi3', type: 'DATA_FIX', label: 'Salary figure mismatch — HR record vs census upload' }],
        memberRequirements: [
          { id: 'mr-m007-1', type: 'DATA_FIX', status: 'OPEN',
            openedAt: '2026-06-28T14:07:00Z', lastComputedAt: '2026-07-06T09:00:00Z',
            assignee: 'Priya Mehta (Data Operations)', slaDate: '2026-07-07',
            df_fieldName: 'salaryAmount', df_reason: 'OUT_OF_RANGE', df_blocks: 'PRICING' },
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
        openItems: [{ id: 'voi7', type: 'DATA_FIX', label: 'Date of birth differs across census, HR and Aadhaar' }],
        memberRequirements: [
          { id: 'mr-m015-1', type: 'DATA_FIX', status: 'IN_PROGRESS',
            openedAt: '2026-06-28T14:04:00Z', lastComputedAt: '2026-07-06T09:00:00Z',
            assignee: 'Priya Mehta (Data Operations)', slaDate: '2026-07-07',
            hadRegression: true,
            df_fieldName: 'dateOfBirth', df_reason: 'MALFORMED', df_blocks: 'BOTH' },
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
    ],
  },

  'PRO-2026-0097': {
    batch: {
      batchRef: 'AI-2026-BATCH-003',
      uploadedAt: '2026-06-22T09:00:00Z',
      lastProcessedAt: '2026-06-22T14:00:00Z',
      rowsLoaded: 956, rowsRejected: 2, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 842, resolvedAtBase: 68, repair: 26, inAssessment: 12, rejected: 8, failed: 0, pending: 0 },
    },
    members: [
      // Exceptions
      m('ATL-M-022', 'Harish Menon',    54, 'M', 'GTL-PREM', 'GTL Premium',  'NSTP', 'IN_ASSESSMENT', undefined, 1),
      m('ATL-M-035', 'Kamala Devi',     57, 'F', 'GTL-PREM', 'GTL Premium',  'NSTP', 'REPAIR',        undefined, 2),
      m('ATL-M-048', 'Ramakrishnan V',  51, 'M', 'GTL-PREM', 'GTL Premium',  'NSTP', 'IN_ASSESSMENT', undefined, 1),
      m('ATL-M-061', 'Shanta Bai',      60, 'F', 'GTL-PREM', 'GTL Premium',  'NSTP', 'REJECTED',      undefined, 0),
      m('ATL-M-074', 'Gopal Krishnan',  49, 'M', 'GTL-PREM', 'GTL Premium',  'NSTP', 'REPAIR',        undefined, 1),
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
    ],
  },

  'PRO-2026-0089': {
    batch: {
      batchRef: 'NV-2026-BATCH-002',
      uploadedAt: '2026-06-12T09:00:00Z',
      lastProcessedAt: '2026-06-12T16:00:00Z',
      rowsLoaded: 1350, rowsRejected: 4, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 1240, resolvedAtBase: 62, repair: 0, inAssessment: 0, rejected: 31, failed: 17, pending: 0 },
    },
    members: [
      m('NV-M-001', 'Anand Prabhu',    43, 'M', 'GTL-ENH', 'GTL Enhanced', 'STP', 'RESOLVED', 8200, 0),
      m('NV-M-002', 'Bhagyalakshmi',   38, 'F', 'GTL-ENH', 'GTL Enhanced', 'STP', 'RESOLVED', 8200, 0),
      m('NV-M-003', 'Chandrahas M',    51, 'M', 'GTL-ENH', 'GTL Enhanced', 'STP', 'RESOLVED_AT_BASE', 6500, 0),
    ],
  },

  'PRO-2026-0074': {
    batch: {
      batchRef: 'BHR-2026-BATCH-001',
      uploadedAt: '2026-05-20T09:00:00Z',
      lastProcessedAt: '2026-05-20T12:00:00Z',
      rowsLoaded: 520, rowsRejected: 1, rowsPending: 0,
      isStalled: false,
      routeSummary: { resolved: 480, resolvedAtBase: 28, repair: 0, inAssessment: 0, rejected: 12, failed: 0, pending: 0 },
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
    ],
  },
};

// ─── Per-proposal config tab seed data ───────────────────────────────────────

const DETAIL_CONFIG: Record<string, ConfigTabData> = {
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
};

// ─── Route handler ────────────────────────────────────────────────────────────

const COUNTS_AS_CLOSED = new Set<RequirementStatus>(['CLOSED', 'WAIVED']);

type RouteContext = { params: Promise<{ proposalId: string }> };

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
    configTab:    DETAIL_CONFIG[proposalId],
    censusTab:    DETAIL_CENSUS[proposalId],
    fundsTab:     DETAIL_FUNDS[proposalId],
    documentsTab: DETAIL_DOCUMENTS[proposalId],
    partiesTab:   DETAIL_PARTIES[proposalId],
    historyTab:   DETAIL_HISTORY[proposalId],
  };

  return NextResponse.json(detail);
}
