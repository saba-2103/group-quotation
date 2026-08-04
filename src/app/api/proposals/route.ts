import { NextResponse, type NextRequest } from 'next/server';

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
  brokerName?: string;
  finalPremiumInclGst?: number;
  createdAt: string;
  /** Quote snapshot captured at handoff. Shaped as QuoteSnapshotTabData, which is
   *  declared in the detail route; kept loose here to avoid duplicating that type. */
  quoteSnapshot?: Record<string, unknown>;
}

// Stored on globalThis so the in-memory list survives hot-reload in dev
declare global {
  // eslint-disable-next-line no-var
  var __proposalsMockStore: ProposalSummary[] | undefined;
}

const SEED: ProposalSummary[] = [
  // 0 ── Just handed off — client already linked from quote ──────────────────
  {
    proposalId: 'PRO-2026-0158',
    rfqId: 'rfq-d021',
    versionId: 'v2-d021',
    employerName: 'Orion Technocraft Pvt. Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'INITIATED',
    mintReadiness: { closed: 1, total: 5 },
    memberDrain: null,
    slaDate: '2026-08-01T18:00:00Z',
    owner: 'Priya Mehta',
    brokerName: 'WTW India',
    createdAt: '2026-07-15T08:00:00Z',
  },

  // 1 ── Freshly created from quote handoff ────────────────────────────────────
  {
    proposalId: 'PRO-2026-0131',
    rfqId: 'rfq-d004',
    versionId: 'v5-d004',
    employerName: 'Novus Retail Pvt. Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'INITIATED',
    mintReadiness: { closed: 0, total: 5 },
    memberDrain: null,
    slaDate: '2026-07-25T18:00:00Z',
    owner: 'Priya Mehta',
    brokerName: 'Gallagher India',
    createdAt: '2026-07-06T11:30:00Z',
  },

  // 2 ── Handoff validation failed — proposal rejected at intake ───────────────
  {
    proposalId: 'PRO-2026-0144',
    rfqId: 'rfq-d015',
    versionId: 'v2-d015',
    employerName: 'Kestrel Power Transmission Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'REJECTED',
    mintReadiness: { closed: 0, total: 0 },
    memberDrain: null,
    owner: 'Riley Ops',
    brokerName: 'Aon India',
    createdAt: '2026-07-08T10:00:00Z',
  },

  // 3 ── Freshly initiated — census file pre-uploaded at quote stage ─────────────
  {
    proposalId: 'PRO-2026-0147',
    rfqId: 'rfq-d017',
    versionId: 'v3-d017',
    employerName: 'Pinnacle Pharma Research Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'INITIATED',
    mintReadiness: { closed: 0, total: 5 },
    memberDrain: null,
    slaDate: '2026-07-28T18:00:00Z',
    owner: 'Anjali Sinha',
    brokerName: 'JLT India',
    createdAt: '2026-07-10T09:30:00Z',
  },

  // 4 ── Payment received — invoice raised & fully paid, census pending ─────────
  {
    proposalId: 'PRO-2026-0142',
    rfqId: 'rfq-demo-01',
    versionId: 'v1-demo-01',
    employerName: 'Meridian Financial Services Pvt. Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'UNDER_PROCESSING',
    mintReadiness: { closed: 2, total: 6 },
    memberDrain: null,
    slaDate: '2026-08-15T18:00:00Z',
    owner: 'Riley Ops',
    brokerName: 'Aon India',
    finalPremiumInclGst: 4_200_000,
    createdAt: '2026-07-01T09:00:00Z',
  },

  // 4 ── Payment + census done — docs & KYC still in flight ─────────────────────
  {
    proposalId: 'PRO-2026-0118',
    rfqId: 'rfq-d005',
    versionId: 'v1-d005',
    employerName: 'Vertex Steelworks Pvt. Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'UNDER_PROCESSING',
    mintReadiness: { closed: 4, total: 6 },
    memberDrain: null,
    slaDate: '2026-07-20T18:00:00Z',
    owner: 'Priya Mehta',
    brokerName: 'Marsh India',
    finalPremiumInclGst: 5_524_800,
    createdAt: '2026-06-21T10:00:00Z',
  },

  // 5 ── Ready to issue — all 6 mint-gate requirements closed ───────────────────
  {
    proposalId: 'PRO-2026-0097',
    rfqId: 'rfq-d004',
    versionId: 'v1-d004',
    employerName: 'Vertex Steelworks Pvt Ltd',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'READY_TO_ISSUE',
    mintReadiness: { closed: 6, total: 6 },
    memberDrain: null,
    slaDate: '2026-07-14T18:00:00Z',
    owner: 'Rahul Sharma',
    brokerName: 'WTW India',
    finalPremiumInclGst: 8_283_600,
    createdAt: '2026-06-22T14:00:00Z',
  },

  // 6 ── Ready to issue — second case, awaiting issuance action ─────────────────
  {
    proposalId: 'PRO-2026-0103',
    rfqId: 'rfq-d008',
    versionId: 'v3-d008',
    employerName: 'Pinnacle Auto Components Pvt. Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'READY_TO_ISSUE',
    mintReadiness: { closed: 6, total: 6 },
    memberDrain: null,
    slaDate: '2026-07-18T18:00:00Z',
    owner: 'Anjali Sinha',
    brokerName: 'JLT India',
    finalPremiumInclGst: 10_530_000,
    createdAt: '2026-06-15T09:00:00Z',
  },

  // 7 ── Issued — policy live, member drain in progress ─────────────────────────
  {
    proposalId: 'PRO-2026-0089',
    rfqId: 'rfq-d010',
    versionId: 'v1-d010',
    employerName: 'Navratna Steel Corporation Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'ISSUED',
    mintReadiness: { closed: 6, total: 6 },
    memberDrain: { resolved: 1240, total: 1350 },
    slaDate: '2026-07-20T18:00:00Z',
    owner: 'Anjali Sinha',
    brokerName: 'Marsh India',
    finalPremiumInclGst: 12_450_000,
    createdAt: '2026-06-10T09:00:00Z',
  },

  // 8 ── Completed — all members resolved, policy closed ───────────────────────
  {
    proposalId: 'PRO-2026-0074',
    rfqId: 'rfq-d011',
    versionId: 'v1-d011',
    employerName: 'Bharat Crop Sciences Pvt. Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'COMPLETED',
    mintReadiness: { closed: 6, total: 6 },
    memberDrain: { resolved: 520, total: 520 },
    owner: 'Deepak Patel',
    brokerName: 'Aon India',
    finalPremiumInclGst: 3_875_000,
    createdAt: '2026-05-18T09:00:00Z',
  },

  // 9 ── Withdrawn — client withdrew mid-processing ─────────────────────────────
  {
    proposalId: 'PRO-2026-0053',
    rfqId: 'rfq-d012',
    versionId: 'v1-d012',
    employerName: 'Sunrise Energy Solutions Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'WITHDRAWN',
    mintReadiness: { closed: 2, total: 5 },
    memberDrain: null,
    owner: 'Priya Mehta',
    brokerName: 'WTW India',
    createdAt: '2026-05-05T09:00:00Z',
  },

  // 10 ── Expired — SLA deadline breached with open requirements ────────────────
  {
    proposalId: 'PRO-2026-0041',
    rfqId: 'rfq-d013',
    versionId: 'v1-d013',
    employerName: 'Eastwind Logistics Pvt. Ltd.',
    lob: 'GTL',
    schemeType: 'EMPLOYER_OBLIGATORY',
    status: 'EXPIRED',
    mintReadiness: { closed: 1, total: 5 },
    memberDrain: null,
    slaDate: '2026-06-25T18:00:00Z',
    owner: 'Rahul Sharma',
    brokerName: 'Gallagher India',
    createdAt: '2026-04-20T09:00:00Z',
  },
];

function getStore(): ProposalSummary[] {
  const store = (globalThis.__proposalsMockStore ??= structuredClone(SEED));
  // Non-persistent demo rule: PRO-2026-0097 should always rehydrate as READY_TO_ISSUE.
  const pinned = store.find((p) => p.proposalId === 'PRO-2026-0097') as (ProposalSummary & { completionSummary?: unknown }) | undefined;
  if (pinned) {
    pinned.status = 'READY_TO_ISSUE';
    pinned.memberDrain = null;
    if ('completionSummary' in pinned) delete pinned.completionSummary;
  }
  return store;
}

export function resetProposalsStore() {
  globalThis.__proposalsMockStore = undefined;
}

export { getStore };

export function GET() {
  return NextResponse.json(getStore());
}

export async function POST(req: NextRequest) {
  const body = await req.json() as Partial<ProposalSummary>;
  if (!body.proposalId || !body.rfqId || !body.employerName) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }
  const store = getStore();
  // Prevent duplicates
  if (store.find(p => p.proposalId === body.proposalId)) {
    return NextResponse.json(store.find(p => p.proposalId === body.proposalId));
  }
  const entry: ProposalSummary = {
    proposalId: body.proposalId,
    rfqId: body.rfqId,
    versionId: body.versionId ?? '',
    employerName: body.employerName,
    lob: body.lob ?? 'GTL',
    schemeType: body.schemeType ?? 'EMPLOYER_OBLIGATORY',
    status: body.status ?? 'INITIATED',
    mintReadiness: body.mintReadiness ?? { closed: 0, total: 5 },
    memberDrain: body.memberDrain ?? null,
    slaDate: body.slaDate,
    // Owner is a display string. Tolerate a { name } object from callers holding a
    // SalesOwner — storing it raw would crash the detail page when React renders it.
    owner: typeof body.owner === 'object' && body.owner !== null
      ? (body.owner as { name?: string }).name
      : body.owner,
    brokerName: body.brokerName,
    finalPremiumInclGst: body.finalPremiumInclGst,
    createdAt: body.createdAt ?? new Date().toISOString(),
    quoteSnapshot: body.quoteSnapshot,
  };
  store.push(entry);
  return NextResponse.json(entry, { status: 201 });
}
