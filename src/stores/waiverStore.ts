import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

export type WaiverStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type WaiverEventKind =
  | 'REQUIREMENT_WAIVER_REQUESTED'
  | 'REQUIREMENT_WAIVER_APPROVED'
  | 'REQUIREMENT_WAIVER_REJECTED';

export interface WaiverRequest {
  id: string;
  requirementId: string;
  requirementLabel: string;
  requirementType: string;         // typeKey (proposal-scope) or type (member-scope)
  scopeType: 'PROPOSAL' | 'MEMBER';
  proposalId: string;
  memberRef?: string;
  memberName?: string;
  isMintGating?: boolean;
  priorStatus: 'OPEN' | 'IN_PROGRESS' | 'EVIDENCE_SUBMITTED';
  reason: string;                  // audited per BR-PRP-13 — never optional
  makerId: string;
  makerName: string;
  makerRole: string;
  requestedAt: string;
  status: WaiverStatus;
  // Set on decision
  checkerId?: string;
  checkerName?: string;
  checkerRole?: string;
  decidedAt?: string;
  rejectionReason?: string;
}

export interface WaiverHistoryEvent {
  id: string;
  ts: string;
  event: WaiverEventKind;
  actor: string;
  target: string;
  detail: string;
  proposalId: string;
}

// ─── Store ────────────────────────────────────────────────────────────────────

interface WaiverStoreState {
  requests: Record<string, WaiverRequest>;
  historyEvents: WaiverHistoryEvent[];
  submit:  (req: Omit<WaiverRequest, 'id' | 'requestedAt' | 'status'>) => WaiverRequest;
  approve: (id: string, checker: { checkerId: string; checkerName: string; checkerRole: string }) => void;
  reject:  (id: string, checker: { checkerId: string; checkerName: string; checkerRole: string }, rejectionReason: string) => void;
  getByRequirement:    (requirementId: string) => WaiverRequest | undefined;
  getPending:          () => WaiverRequest[];
  getHistoryByProposal:(proposalId: string) => WaiverHistoryEvent[];
}

function shortId() {
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}

// ─── Demo seed ────────────────────────────────────────────────────────────────
// PRO-2026-0118, r0118-5 (Signatories & Consent, OPEN) — pending waiver request from Riley Ops

const SEED: Record<string, WaiverRequest> = {
  'WVR-DEMO1': {
    id: 'WVR-DEMO1',
    requirementId: 'r0118-5',
    requirementLabel: 'Signatories & Consent',
    requirementType: 'SIGNATORIES',
    scopeType: 'PROPOSAL',
    proposalId: 'PRO-2026-0118',
    isMintGating: true,
    priorStatus: 'OPEN',
    reason:
      'Primary signatory (Director, Finance) is travelling internationally until 15 Jul — requesting temporary waiver to allow census processing and KYC to continue in parallel so the mint schedule is not blocked.',
    makerId: 'usr-ops-001',
    makerName: 'Riley Ops',
    makerRole: 'Ops Member',
    requestedAt: '2026-07-06T14:30:00Z',
    status: 'PENDING',
  },
};

// ─── Implementation ───────────────────────────────────────────────────────────

export const useWaiverStore = create<WaiverStoreState>((set, get) => ({
  requests:      SEED,
  historyEvents: [],

  submit: (reqData) => {
    const id  = `WVR-${shortId()}`;
    const now = new Date().toISOString();
    const req: WaiverRequest = { ...reqData, id, requestedAt: now, status: 'PENDING' };
    const event: WaiverHistoryEvent = {
      id:          `he-${shortId()}`,
      ts:          now,
      event:       'REQUIREMENT_WAIVER_REQUESTED',
      actor:       reqData.makerName,
      target:      reqData.requirementLabel,
      detail:      `Waiver requested — reason: "${reqData.reason}"`,
      proposalId:  reqData.proposalId,
    };
    set((s) => ({
      requests:      { ...s.requests, [id]: req },
      historyEvents: [...s.historyEvents, event],
    }));
    return req;
  },

  approve: (id, checker) => {
    const req = get().requests[id];
    if (!req || req.status !== 'PENDING') return;
    const now     = new Date().toISOString();
    const updated: WaiverRequest = { ...req, status: 'APPROVED', ...checker, decidedAt: now };
    const event: WaiverHistoryEvent = {
      id:         `he-${shortId()}`,
      ts:         now,
      event:      'REQUIREMENT_WAIVER_APPROVED',
      actor:      checker.checkerName,
      target:     req.requirementLabel,
      detail:     `Waiver approved by ${checker.checkerName} (${checker.checkerRole}). Requirement "${req.requirementLabel}" waived and auto-closed. Original reason: "${req.reason}"`,
      proposalId: req.proposalId,
    };
    set((s) => ({
      requests:      { ...s.requests, [id]: updated },
      historyEvents: [...s.historyEvents, event],
    }));
  },

  reject: (id, checker, rejectionReason) => {
    const req = get().requests[id];
    if (!req || req.status !== 'PENDING') return;
    const now     = new Date().toISOString();
    const updated: WaiverRequest = { ...req, status: 'REJECTED', ...checker, decidedAt: now, rejectionReason };
    const event: WaiverHistoryEvent = {
      id:         `he-${shortId()}`,
      ts:         now,
      event:      'REQUIREMENT_WAIVER_REJECTED',
      actor:      checker.checkerName,
      target:     req.requirementLabel,
      detail:     `Waiver rejected by ${checker.checkerName} — "${rejectionReason}". Requirement returns to ${req.priorStatus} status.`,
      proposalId: req.proposalId,
    };
    set((s) => ({
      requests:      { ...s.requests, [id]: updated },
      historyEvents: [...s.historyEvents, event],
    }));
  },

  getByRequirement: (requirementId) =>
    Object.values(get().requests)
      .filter((r) => r.requirementId === requirementId)
      .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime())
      [0],

  getPending: () =>
    Object.values(get().requests).filter((r) => r.status === 'PENDING'),

  getHistoryByProposal: (proposalId) =>
    get().historyEvents
      .filter((e) => e.proposalId === proposalId)
      .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime()),
}));
