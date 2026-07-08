import { NextResponse } from 'next/server';

type ProposalStatus =
  | 'INITIATED' | 'UNDER_PROCESSING' | 'READY_TO_ISSUE' | 'ISSUED'
  | 'COMPLETED' | 'WITHDRAWN' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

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

// Stored on globalThis so the in-memory list survives hot-reload in dev
declare global {
  // eslint-disable-next-line no-var
  var __proposalsMockStore: ProposalSummary[] | undefined;
}

const SEED: ProposalSummary[] = [
  // ── DEMO PROPOSAL — deliberately seeded for live walk-through ──────────────
  {
    proposalId: 'PRO-2026-0142',
    rfqId: 'rfq-demo-01',
    versionId: 'v1-demo-01',
    employerName: 'Meridian Financial Services Pvt. Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'UNDER_PROCESSING',
    mintReadiness: { closed: 0, total: 6 },
    memberDrain: null,
    slaDate: '2026-08-15T18:00:00Z',
    owner: 'Riley Ops',
    createdAt: '2026-07-01T09:00:00Z',
  },
  {
    proposalId: 'PRO-2026-0131',
    rfqId: 'rfq-d004',
    versionId: 'v5-d004',
    employerName: 'Novus Retail Pvt Ltd',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'INITIATED',
    mintReadiness: { closed: 0, total: 6 },
    memberDrain: null,
    slaDate: '2026-07-25T18:00:00Z',
    owner: 'Priya Mehta',
    createdAt: '2026-07-06T11:30:00Z',
  },
  {
    proposalId: 'PRO-2026-0118',
    rfqId: 'rfq-d005',
    versionId: 'v1-d005',
    employerName: 'Vertex Steelworks Pvt Ltd',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'UNDER_PROCESSING',
    mintReadiness: { closed: 3, total: 6 },
    memberDrain: null,
    slaDate: '2026-07-14T18:00:00Z',
    owner: 'Priya Mehta',
    finalPremiumInclGst: 5524800,
    createdAt: '2026-06-21T10:00:00Z',
  },
  {
    proposalId: 'PRO-2026-0097',
    rfqId: 'rfq-d001',
    versionId: 'v11-d001',
    employerName: 'Atlas Infrastructure Ltd',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'READY_TO_ISSUE',
    mintReadiness: { closed: 5, total: 6 },
    memberDrain: null,
    slaDate: '2026-07-07T18:00:00Z',
    owner: 'Rahul Sharma',
    finalPremiumInclGst: 8283600,
    createdAt: '2026-06-22T14:00:00Z',
  },
  {
    proposalId: 'PRO-2026-0089',
    rfqId: 'rfq-d010',
    versionId: 'v1-d010',
    employerName: 'Navratna Steel Works Ltd',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'ISSUED',
    mintReadiness: { closed: 6, total: 6 },
    memberDrain: { resolved: 1240, total: 1350 },
    slaDate: '2026-07-20T18:00:00Z',
    owner: 'Anjali Sinha',
    finalPremiumInclGst: 12450000,
    createdAt: '2026-06-10T09:00:00Z',
  },
  {
    proposalId: 'PRO-2026-0074',
    rfqId: 'rfq-d011',
    versionId: 'v1-d011',
    employerName: 'Bharat Crop Sciences Ltd',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'COMPLETED',
    mintReadiness: { closed: 6, total: 6 },
    memberDrain: { resolved: 520, total: 520 },
    owner: 'Deepak Patel',
    finalPremiumInclGst: 3875000,
    createdAt: '2026-05-18T09:00:00Z',
  },
  {
    proposalId: 'PRO-2026-0053',
    rfqId: 'rfq-d012',
    versionId: 'v1-d012',
    employerName: 'Sunrise Retail Chains Pvt Ltd',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'WITHDRAWN',
    mintReadiness: { closed: 2, total: 6 },
    memberDrain: null,
    owner: 'Priya Mehta',
    finalPremiumInclGst: 2100000,
    createdAt: '2026-05-05T09:00:00Z',
  },
  {
    proposalId: 'PRO-2026-0041',
    rfqId: 'rfq-d013',
    versionId: 'v1-d013',
    employerName: 'Eastwind Logistics Pvt Ltd',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'EXPIRED',
    mintReadiness: { closed: 1, total: 6 },
    memberDrain: null,
    slaDate: '2026-06-25T18:00:00Z',
    owner: 'Rahul Sharma',
    finalPremiumInclGst: 4200000,
    createdAt: '2026-04-20T09:00:00Z',
  },
];

function getStore(): ProposalSummary[] {
  return (globalThis.__proposalsMockStore ??= structuredClone(SEED));
}

export { getStore };

export function GET() {
  return NextResponse.json(getStore());
}
