import type {
  ClaimsExperience,
  CensusSummary,
  Document as RfqDocument,
  HandoffTask,
  HeadcountData,
  Member,
  Plan,
  RfqBase,
  RfqBundle,
  Subsidiary,
  QuoteLocation,
} from '@/lib/types';
import {
  BusinessType,
  CensusQuality,
  CoverPattern,
  DocumentStatus,
  DocumentType,
  FclPattern,
  IntermediaryType,
  LivesCovered,
  LobType,
  NegotiationKind,
  NegotiationParty,
  ParticipationType,
  PlanHandoffStatus,
  PlanStructure,
  PricingBasis,
  QuoteSegment,
  RfqStatus,
  SchemeType,
  SchemeUsage,
  SumAssuredBasis,
  TermBasis,
  VersionStatus,
} from '@/lib/types';
import {
  bundle as demoBundleBase,
  plans as demoPlans,
  documents as demoDocs,
  subsidiaries as demoSubs,
  members as demoMembers,
  RFQ_ID as DEMO_RFQ_ID,
} from '@/mock/seed';

const SEED_RFQS: Record<string, RfqBase> = {

};

const SEED_PLANS: Record<string, Plan> = {

};

const SEED_DOCUMENTS: Record<string, RfqDocument[]> = {

};

const SEED_SUBSIDIARIES: Record<string, Subsidiary[]> = {

};

// Locations are captured independently of subsidiaries; seeded per demo RFQ stage.
const SEED_LOCATIONS: Record<string, QuoteLocation[]> = {
  'rfq-d001': [],
  'rfq-d002': [
    { locationId: 'loc-d002-1', city: 'Mumbai', state: 'Maharashtra' },
    { locationId: 'loc-d002-2', city: 'Pune', state: 'Maharashtra' },
  ],
  'rfq-d003': [
    { locationId: 'loc-d003-1', city: 'Delhi NCR', state: 'Delhi' },
    { locationId: 'loc-d003-2', city: 'Chennai', state: 'Tamil Nadu' },
    { locationId: 'loc-d003-3', city: 'Bengaluru', state: 'Karnataka' },
  ],
  'rfq-d004': [
    { locationId: 'loc-d004-1', city: 'Surat', state: 'Gujarat' },
    { locationId: 'loc-d004-2', city: 'Ahmedabad', state: 'Gujarat' },
    { locationId: 'loc-d004-3', city: 'Rajkot', state: 'Gujarat' },
  ],
  'rfq-d005': [
    { locationId: 'loc-d005-1', city: 'Kolkata', state: 'West Bengal' },
    { locationId: 'loc-d005-2', city: 'Bhubaneswar', state: 'Odisha' },
  ],
  'rfq-d006': [
    { locationId: 'loc-d006-1', city: 'Bengaluru', state: 'Karnataka' },
    { locationId: 'loc-d006-2', city: 'Hyderabad', state: 'Telangana' },
    { locationId: 'loc-d006-3', city: 'Pune', state: 'Maharashtra' },
  ],
};

const SEED_MEMBERS: Record<string, Member[]> = {

};

const SEED_CLAIMS_EXPERIENCE: Record<string, ClaimsExperience> = {

};

interface RfqMockStore {
  rfqs: Record<string, RfqBase>;
  plans: Record<string, Plan>;
  documents: Record<string, RfqDocument[]>;
  subsidiaries: Record<string, Subsidiary[]>;
  locations: Record<string, QuoteLocation[]>;
  members: Record<string, Member[]>;
  claimsExperience: Record<string, ClaimsExperience>;
  handoffs: Record<string, HandoffTask>;
}

declare global {
  // eslint-disable-next-line no-var
  var __rfqMockStore: RfqMockStore | undefined;
}

export const rfqMockStore: RfqMockStore =
  globalThis.__rfqMockStore ??
  (globalThis.__rfqMockStore = {
    rfqs: structuredClone(SEED_RFQS),
    plans: structuredClone(SEED_PLANS),
    documents: structuredClone(SEED_DOCUMENTS),
    subsidiaries: structuredClone(SEED_SUBSIDIARIES),
    locations: structuredClone(SEED_LOCATIONS),
    members: structuredClone(SEED_MEMBERS),
    claimsExperience: structuredClone(SEED_CLAIMS_EXPERIENCE),
    handoffs: {},
  });

export function uid(): string {
  return Math.random().toString(36).slice(2, 11);
}

export function now(): string {
  return new Date().toISOString();
}

export function plansForRfq(rfqId: string): Plan[] {
  return Object.values(rfqMockStore.plans).filter((plan) => plan.rfqId === rfqId);
}

export function docsForRfq(rfqId: string): RfqDocument[] {
  return rfqMockStore.documents[rfqId] ?? [];
}

export function subsForRfq(rfqId: string): Subsidiary[] {
  return rfqMockStore.subsidiaries[rfqId] ?? [];
}

export function locationsForRfq(rfqId: string): QuoteLocation[] {
  return rfqMockStore.locations[rfqId] ?? [];
}

export function membersForRfq(rfqId: string): Member[] {
  return rfqMockStore.members[rfqId] ?? [];
}

export function buildRfqBundle(rfqId: string): RfqBundle | null {
  const base = rfqMockStore.rfqs[rfqId];
  if (!base) return null;
  return {
    ...base,
    plans: plansForRfq(rfqId),
    members: membersForRfq(rfqId),
    subsidiaries: subsForRfq(rfqId),
    locations: locationsForRfq(rfqId),
    documents: docsForRfq(rfqId),
    claimsExperience: rfqMockStore.claimsExperience[rfqId],
  };
}

export function resetRfqMockStore(): void {
  rfqMockStore.rfqs = structuredClone(SEED_RFQS);
  rfqMockStore.plans = structuredClone(SEED_PLANS);
  rfqMockStore.documents = structuredClone(SEED_DOCUMENTS);
  rfqMockStore.subsidiaries = structuredClone(SEED_SUBSIDIARIES);
  rfqMockStore.locations = structuredClone(SEED_LOCATIONS);
  rfqMockStore.members = structuredClone(SEED_MEMBERS);
  rfqMockStore.claimsExperience = structuredClone(SEED_CLAIMS_EXPERIENCE);
  rfqMockStore.handoffs = {};
}

export function updateHeadcountData(rfqId: string, data: HeadcountData): RfqBase | null {
  const rfq = rfqMockStore.rfqs[rfqId];
  if (!rfq) return null;
  rfqMockStore.rfqs[rfqId] = {
    ...rfq,
    headcountData: data,
    updatedAt: now(),
  };
  return rfqMockStore.rfqs[rfqId];
}