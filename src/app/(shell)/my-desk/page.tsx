'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, ChevronRight, RefreshCw, Loader2, ShieldCheck, Briefcase, Stethoscope, Wrench, Zap } from 'lucide-react';
import { useEscalationStore } from '@/stores/escalationStore';
import { useProposalConfigStore } from '@/stores/proposalConfigStore';
import { useDeviationStore } from '@/stores/deviationStore';
import { useWaiverStore } from '@/stores/waiverStore';
import { usePricingBypassStore } from '@/stores/pricingBypassStore';
import { useShortfallStore } from '@/stores/shortfallStore';
import { useMintStore } from '@/stores/mintStore';
import { useRole } from '@/hooks/useRole';
import { canDecideEscalation } from '@/lib/permissions';
import { getRfqs } from '@/lib/api/quotation-client';
import { EscalationStatus, RfqStatus, type RfqBase, type Escalation } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

// ─── Status → pending action label ────────────────────────────────────────────

function getPendingAction(rfq: RfqBase): string {
  switch (rfq.statusStage) {
    case RfqStatus.DATA_PENDING:
    case RfqStatus.CENSUS_CLEANED:
    case RfqStatus.EXPERIENCE_NORMALIZED:
      return 'Complete census / data';
    case RfqStatus.BENEFITS_READY:
      return 'Awaiting pricing';
    case RfqStatus.PRICING:
    case RfqStatus.PRICING_IN_PROGRESS:
      return 'Awaiting pricing';
    case RfqStatus.UW_REVIEW:
      return 'Awaiting UW';
    case RfqStatus.QUOTE_GENERATED:
      return 'Needs freeze';
    case RfqStatus.SHARED:
    case RfqStatus.NEGOTIATION:
      return 'Negotiation active';
    case RfqStatus.FINAL:
      return 'Ready to issue';
    case RfqStatus.ISSUED:
      return 'Issued';
    case RfqStatus.REJECTED:
      return 'Lost / Rejected';
    default:
      return rfq.statusStage;
  }
}

// ─── Status chip ──────────────────────────────────────────────────────────────

const STAGE_STYLES: Partial<Record<RfqStatus, string>> = {
  [RfqStatus.DATA_PENDING]:    'bg-slate-100 text-slate-700',
  [RfqStatus.BENEFITS_READY]:  'bg-blue-50 text-blue-700',
  [RfqStatus.PRICING]:         'bg-purple-50 text-purple-700',
  [RfqStatus.PRICING_IN_PROGRESS]: 'bg-purple-50 text-purple-700',
  [RfqStatus.UW_REVIEW]:       'bg-amber-50 text-amber-700',
  [RfqStatus.QUOTE_GENERATED]: 'bg-cyan-50 text-cyan-700',
  [RfqStatus.NEGOTIATION]:     'bg-indigo-50 text-indigo-700',
  [RfqStatus.FINAL]:           'bg-green-50 text-green-700',
  [RfqStatus.ISSUED]:          'bg-green-100 text-green-800',
  [RfqStatus.REJECTED]:        'bg-red-50 text-red-700',
};

const ESC_KIND_LABELS: Record<string, string> = {
  FREEZE_VERSION: 'Freeze',
  EXTRA_DISCOUNT: 'Extra Discount',
  POLICY_FLAG: 'Policy Flag',
  REFERRAL: 'Referral',
};

// ─── Escalation Row ───────────────────────────────────────────────────────────

function EscalationRow({
  esc,
  rfqs,
  canDecide,
  userName,
}: {
  esc: Escalation;
  rfqs: RfqBase[];
  canDecide: boolean;
  userName: string;
}) {
  const { decide } = useEscalationStore();
  const [open, setOpen] = useState(false);
  const [decisionNote, setDecisionNote] = useState('');
  const [deciding, setDeciding] = useState(false);

  const rfq = rfqs.find((r) => r.rfqId === esc.rfqId);

  async function handleDecide(approved: boolean) {
    setDeciding(true);
    decide(esc.id, {
      status: approved ? EscalationStatus.APPROVED : EscalationStatus.REJECTED,
      decidedBy: userName,
      decisionNote,
    });
    setDeciding(false);
    setOpen(false);
  }

  return (
    <div className="border-b border-border/30 last:border-0">
      <div className="flex items-start gap-3 px-4 py-3">
        <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-0.5 text-xs">
          <div>
            <span className="text-muted-foreground block text-[10px]">Kind</span>
            <span className="font-medium">{ESC_KIND_LABELS[esc.kind] ?? esc.kind}</span>
          </div>
          <div>
            <span className="text-muted-foreground block text-[10px]">Client</span>
            <span className="font-medium truncate">{rfq?.employerName ?? esc.rfqId}</span>
          </div>
          <div>
            <span className="text-muted-foreground block text-[10px]">Requested by</span>
            <span>{esc.requestedBy}</span>
          </div>
          <div>
            <span className="text-muted-foreground block text-[10px]">Date</span>
            <span>{new Date(esc.requestedAt).toLocaleDateString('en-IN')}</span>
          </div>
          <div className="col-span-2 sm:col-span-4 mt-0.5">
            <span className="text-muted-foreground">{esc.subject}</span>
          </div>
        </div>
        {canDecide && (
          <Button
            size="sm" variant="outline"
            className="shrink-0 text-[11px] h-7 px-2"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? 'Cancel' : 'Decide'}
          </Button>
        )}
      </div>

      {open && (
        <div className="px-4 pb-4 space-y-2 bg-muted/20 border-t border-border/20">
          <Textarea
            rows={2}
            className="text-xs"
            placeholder="Decision note (optional)…"
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              size="sm" variant="outline"
              className="border-green-300 text-green-800 hover:bg-green-50 text-xs"
              disabled={deciding}
              onClick={() => handleDecide(true)}
            >
              <CheckCircle2 className="size-3.5 mr-1" /> Approve
            </Button>
            <Button
              size="sm" variant="outline"
              className="border-red-300 text-red-800 hover:bg-red-50 text-xs"
              disabled={deciding}
              onClick={() => handleDecide(false)}
            >
              Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

// ── Proposal-work types ───────────────────────────────────────────────────────
type PropSummary   = { proposalId: string; employerName: string; status: string };
type PropDealReq   = { id: string; typeKey: string; label: string; status: string; assignee?: string; slaDate?: string; openedAt: string; lastComputedAt: string; dependsOn?: string };
type PropMemberReq = { id: string; type: string; status: string; openedAt: string; lastComputedAt: string; assignee?: string; slaDate?: string; me_kind?: string; me_origin?: string; me_dispatchStatus?: string; me_dispatchedAt?: string; ai_requestClass?: string };
type PropMemberSlim = { memberRef: string; name: string; memberRequirements?: PropMemberReq[] };
type PropDetail    = { requirements: PropDealReq[]; censusTab?: { members: PropMemberSlim[] } };
type DealWorkItem   = { proposalId: string; employerName: string; req: PropDealReq };
type MemberWorkItem = { proposalId: string; employerName: string; memberRef: string; memberName: string; req: PropMemberReq };

// ── Proposal-work helpers ─────────────────────────────────────────────────────
const REQ_TAB: Record<string, string> = {
  PROPOSAL_CONFIG: 'config', CENSUS_PRICING: 'census',
  FUNDS_RECEIPT: 'funds',    FUNDS_INITIAL: 'funds',
  SIGNATORIES: 'parties',    DOCUMENT_COLLECTION: 'documents',
  KYC_VERIFICATION: 'requirements',
};

const REQ_STATUS_CLS: Record<string, string> = {
  OPEN:              'bg-amber-50 text-amber-700',
  IN_PROGRESS:       'bg-blue-50 text-blue-700',
  BLOCKED:           'bg-red-50 text-red-700',
  EVIDENCE_SUBMITTED:'bg-cyan-50 text-cyan-700',
  APPROVED:          'bg-green-50 text-green-700',
  CLOSED:            'bg-green-50 text-green-700',
  WAIVED:            'bg-violet-50 text-violet-700',
};

const ME_KIND_LABELS: Record<string, string> = {
  MEF: 'Med Exam Form', MER: 'Med Exam Report', ECG: 'ECG',
  LAB: 'Lab Report',    TMT: 'TMT',              ECHO: 'Echo',
  XRAY: 'Chest X-Ray',  OTHER: 'Evidence',
};

const ACTIVE_PROP_STATUSES = new Set(['INITIATED', 'UNDER_PROCESSING', 'READY_TO_ISSUE']);
const ACTIVE_REQ_STATUSES  = new Set(['OPEN', 'IN_PROGRESS', 'BLOCKED', 'EVIDENCE_SUBMITTED']);
const MEMBER_OPS_TYPES     = new Set(['DATA_FIX', 'CONSENT', 'PAYMENT', 'DOCUMENT_COLLECTION']);

const MEMBER_REQ_TYPE_LABELS: Record<string, string> = {
  DATA_FIX: 'Data Fix', CONSENT: 'Consent',
  PAYMENT: 'Payment',   DOCUMENT_COLLECTION: 'Doc Collection',
};

function slaStatus(slaDate: string | undefined): { label: string; overdue: boolean } {
  if (!slaDate) return { label: '—', overdue: false };
  const daysDiff = Math.ceil((new Date(slaDate).getTime() - Date.now()) / 86_400_000);
  if (daysDiff < 0) return { label: `${Math.abs(daysDiff)}d overdue`, overdue: true };
  if (daysDiff === 0) return { label: 'due today', overdue: false };
  return { label: `${daysDiff}d left`, overdue: false };
}

export default function MyDeskPage() {
  const router = useRouter();
  const { role, salesLevel, userId, userName } = useRole();
  const { escalations } = useEscalationStore();
  const [rfqs, setRfqs] = useState<RfqBase[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  function load() {
    setLoading(true);
    setFetchError(null);
    getRfqs()
      .then(setRfqs)
      .catch((e: unknown) => setFetchError(e instanceof Error ? e.message : 'Failed to load deals'))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  // ── Proposal-work data (OPS / OPS_MEMBER / MEDICAL_OPS) ────────────────────
  const isOps       = role === 'OPS';
  const isOpsRepair = role === 'OPS_MEMBER';
  const isMedOps    = role === 'MEDICAL_OPS';
  const isProposalWorker = isOps || isOpsRepair || isMedOps;

  const [proposals,   setProposals]   = useState<PropSummary[]>([]);
  const [propDetails, setPropDetails] = useState<Map<string, PropDetail>>(new Map());
  const [propLoading, setPropLoading] = useState(false);

  useEffect(() => {
    if (!isProposalWorker) return;
    setPropLoading(true);
    void fetch('/api/proposals')
      .then((r) => r.json() as Promise<PropSummary[]>)
      .then(async (list) => {
        setProposals(list);
        const active = list.filter((p) => ACTIVE_PROP_STATUSES.has(p.status));
        const entries = await Promise.all(
          active.map(async (p) => {
            const d = await fetch(`/api/proposals/${p.proposalId}`).then((r) => r.json()) as PropDetail;
            return [p.proposalId, d] as const;
          }),
        );
        setPropDetails(new Map(entries));
      })
      .catch(() => {})
      .finally(() => setPropLoading(false));
  }, [role]); // re-fetch when role switches

  const dealWorkItems = useMemo<DealWorkItem[]>(() => {
    if (!isOps) return [];
    const items: DealWorkItem[] = [];
    for (const [proposalId, detail] of propDetails) {
      const emp = proposals.find((p) => p.proposalId === proposalId)?.employerName ?? proposalId;
      for (const req of detail.requirements) {
        if (!ACTIVE_REQ_STATUSES.has(req.status)) continue;
        if (req.assignee !== userName) continue;
        items.push({ proposalId, employerName: emp, req });
      }
    }
    return items.sort((a, b) => {
      const aOv = slaStatus(a.req.slaDate).overdue ? 1 : 0;
      const bOv = slaStatus(b.req.slaDate).overdue ? 1 : 0;
      if (aOv !== bOv) return bOv - aOv; // overdue first
      return new Date(a.req.openedAt).getTime() - new Date(b.req.openedAt).getTime();
    });
  }, [isOps, userName, propDetails, proposals]);

  const memberWorkItems = useMemo<MemberWorkItem[]>(() => {
    if (!isOpsRepair) return [];
    const items: MemberWorkItem[] = [];
    for (const [proposalId, detail] of propDetails) {
      const emp = proposals.find((p) => p.proposalId === proposalId)?.employerName ?? proposalId;
      for (const member of detail.censusTab?.members ?? []) {
        for (const req of member.memberRequirements ?? []) {
          if (!ACTIVE_REQ_STATUSES.has(req.status)) continue;
          if (!MEMBER_OPS_TYPES.has(req.type)) continue;
          if (req.assignee !== userName) continue;
          items.push({ proposalId, employerName: emp, memberRef: member.memberRef, memberName: member.name, req });
        }
      }
    }
    return items;
  }, [isOpsRepair, userName, propDetails, proposals]);

  const medicalWorkItems = useMemo<MemberWorkItem[]>(() => {
    if (!isMedOps) return [];
    const items: MemberWorkItem[] = [];
    for (const [proposalId, detail] of propDetails) {
      const emp = proposals.find((p) => p.proposalId === proposalId)?.employerName ?? proposalId;
      for (const member of detail.censusTab?.members ?? []) {
        for (const req of member.memberRequirements ?? []) {
          if (!ACTIVE_REQ_STATUSES.has(req.status)) continue;
          if (req.type !== 'MEDICAL_EVIDENCE' && !(req.type === 'ADDITIONAL_INFO' && req.ai_requestClass === 'MEDICAL')) continue;
          items.push({ proposalId, employerName: emp, memberRef: member.memberRef, memberName: member.name, req });
        }
      }
    }
    // Sort: overdue dispatches → FURTHER rounds → INITIAL items
    return items.sort((a, b) => {
      const now = Date.now();
      const aOvr = a.req.me_dispatchStatus === 'DISPATCHED' && a.req.slaDate && new Date(a.req.slaDate).getTime() < now ? 0 : 1;
      const bOvr = b.req.me_dispatchStatus === 'DISPATCHED' && b.req.slaDate && new Date(b.req.slaDate).getTime() < now ? 0 : 1;
      if (aOvr !== bOvr) return aOvr - bOvr;
      const aFurther = a.req.me_origin === 'FURTHER' ? 0 : 1;
      const bFurther = b.req.me_origin === 'FURTHER' ? 0 : 1;
      return aFurther - bFurther;
    });
  }, [isMedOps, propDetails, proposals]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48 gap-2 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" /> Loading your desk…
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-3">
        <AlertTriangle className="size-6 text-destructive" />
        <p className="text-sm text-muted-foreground">{fetchError}</p>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="size-3.5 mr-1.5" /> Retry
        </Button>
      </div>
    );
  }

  const myRfqs = rfqs.filter((r) => r.salesOwner?.userId === userId);
  const isSupervisor = canDecideEscalation(role, salesLevel);

  // Proposal-config sign-off queue — visible only to SENIOR_OPS
  const pendingSignoffs = useProposalConfigStore((s) => s.getPending());
  const isProposalChecker = role === 'SENIOR_OPS';

  // Deviation approvals worklist — visible only to UW_MANAGER
  const pendingDeviations = useDeviationStore((s) => s.getPending());
  const isUwManager = role === 'UW_MANAGER';

  // Waiver approvals worklist — visible only to SENIOR_OPS
  const pendingWaivers = useWaiverStore((s) => s.getPending());

  // Pricing bypass worklist — SENIOR_OPS; subscribe to stable records, derive in useMemo
  const bypassReqs    = usePricingBypassStore((s) => s.requests);
  const pendingBypasses = useMemo(
    () => Object.values(bypassReqs).filter(r => r.status === 'PENDING'),
    [bypassReqs],
  );

  // Proceed-on-shortfall worklist — SENIOR_OPS
  const shortfallReqs    = useShortfallStore((s) => s.requests);
  const pendingShortfalls = useMemo(
    () => Object.values(shortfallReqs).filter(r => r.status === 'PENDING'),
    [shortfallReqs],
  );

  // Mint & Handoff approvals — SENIOR_OPS
  const mintReqs    = useMintStore((s) => s.requests);
  const pendingMints = useMemo(
    () => Object.values(mintReqs).filter(r => r.status === 'PENDING'),
    [mintReqs],
  );

  // Escalations: L4+ sees all pending, others see only their own RFQs
  const myEscalations = escalations.filter((e) => {
    if (e.status !== EscalationStatus.PENDING) return false;
    if (isSupervisor) return true;
    return myRfqs.some((r) => r.rfqId === e.rfqId);
  });

  const openDeals = myRfqs.filter((r) =>
    r.statusStage !== RfqStatus.ISSUED && r.statusStage !== RfqStatus.REJECTED
  );
  const pendingAction = myRfqs.filter((r) =>
    [RfqStatus.QUOTE_GENERATED, RfqStatus.FINAL, RfqStatus.NEGOTIATION].includes(r.statusStage)
  );
  // Overdue SLA = deals still in intake/pricing for demo purposes
  const overdueSla = myRfqs.filter((r) =>
    [RfqStatus.DATA_PENDING, RfqStatus.PRICING, RfqStatus.PRICING_IN_PROGRESS].includes(r.statusStage)
  );

  return (
    <div className="flex flex-col gap-6 p-6 max-w-[960px] mx-auto">
      <div>
        <h1 className="text-xl font-bold tracking-tight">My Desk</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {userName} · {role}{salesLevel !== undefined ? ` L${salesLevel}` : ''}
        </p>
      </div>

      {/* ─── KPI Strip ─────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Open deals', value: openDeals.length, icon: ChevronRight, color: 'text-primary' },
          { label: 'Pending my action', value: pendingAction.length, icon: Clock, color: 'text-amber-600' },
          { label: 'Overdue SLA', value: overdueSla.length, icon: AlertTriangle, color: 'text-red-600' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-border bg-card px-5 py-4 flex items-start gap-3">
            <kpi.icon className={cn('size-5 mt-0.5 shrink-0', kpi.color)} />
            <div>
              <p className="text-2xl font-bold">{kpi.value}</p>
              <p className="text-xs text-muted-foreground">{kpi.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ─── Proposal Work (OPS / OPS_MEMBER / MEDICAL_OPS) ─────────────── */}
      {isProposalWorker && (() => {
        const workCount = isMedOps ? medicalWorkItems.length : isOpsRepair ? memberWorkItems.length : dealWorkItems.length;
        const SectionIcon = isMedOps ? Stethoscope : isOpsRepair ? Wrench : Briefcase;
        const sectionTitle = isMedOps ? 'Medical Evidence Inbox' : isOpsRepair ? 'My Member Requirements' : 'My Proposal Requirements';
        const iconCls = isMedOps ? 'text-teal-600' : isOpsRepair ? 'text-amber-600' : 'text-blue-600';
        return (
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <SectionIcon className={cn('size-4', iconCls)} />
                {sectionTitle}
              </h2>
              <span className="text-xs text-muted-foreground">
                {propLoading ? 'Loading…' : `${workCount} item${workCount !== 1 ? 's' : ''}`}
              </span>
            </div>

            {propLoading ? (
              <div className="flex items-center justify-center h-20 gap-2 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </div>

            ) : isOps ? (
              /* ── Deal-level requirements table ── */
              dealWorkItems.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-5 py-8 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-green-500" /> No items need your attention right now.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/40">
                        {['Proposal', 'Requirement', 'Status', 'SLA'].map((h) => (
                          <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                        ))}
                        <th className="w-5" />
                      </tr>
                    </thead>
                    <tbody>
                      {dealWorkItems.map(({ proposalId, employerName, req }) => {
                        const { label: slaLbl, overdue } = slaStatus(req.slaDate);
                        const destTab = REQ_TAB[req.typeKey] ?? 'requirements';
                        return (
                          <tr
                            key={req.id}
                            className="border-b border-border/20 last:border-0 hover:bg-muted/20 cursor-pointer transition-colors"
                            onClick={() => router.push(`/policy/proposals/${proposalId}?tab=${destTab}`)}
                          >
                            <td className="px-4 py-3">
                              <p className="font-medium truncate max-w-[180px]">{employerName}</p>
                              <p className="text-[10px] font-mono text-muted-foreground">{proposalId}</p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium">{req.label}</p>
                              {req.dependsOn && (
                                <p className="text-[10px] text-muted-foreground mt-0.5">Blocked on: {req.dependsOn}</p>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className={cn(
                                'text-[10px] font-medium px-2 py-0.5 rounded-full',
                                REQ_STATUS_CLS[req.status] ?? 'bg-muted text-muted-foreground',
                              )}>
                                {req.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className={cn(
                                'text-[10px] font-medium px-2 py-0.5 rounded-full',
                                overdue ? 'bg-red-50 text-red-700' : 'bg-muted/60 text-muted-foreground',
                              )}>
                                {slaLbl}
                              </span>
                            </td>
                            <td className="px-2 py-3">
                              <ChevronRight className="size-3.5 text-muted-foreground/40" />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )

            ) : isOpsRepair ? (
              /* ── Member-scope requirements table ── */
              memberWorkItems.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-5 py-8 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-green-500" /> No items need your attention right now.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/40">
                        {['Member', 'Proposal', 'Type', 'Status', 'SLA'].map((h) => (
                          <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                        ))}
                        <th className="w-5" />
                      </tr>
                    </thead>
                    <tbody>
                      {memberWorkItems.map(({ proposalId, employerName, memberRef, memberName, req }) => {
                        const { label: slaLbl, overdue } = slaStatus(req.slaDate);
                        return (
                          <tr
                            key={req.id}
                            className="border-b border-border/20 last:border-0 hover:bg-muted/20 cursor-pointer transition-colors"
                            onClick={() => router.push(`/policy/proposals/${proposalId}/members/${memberRef}?tab=requirements`)}
                          >
                            <td className="px-4 py-3">
                              <p className="font-medium">{memberName}</p>
                              <p className="text-[10px] font-mono text-muted-foreground">{memberRef}</p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="truncate max-w-[140px] text-muted-foreground">{employerName}</p>
                              <p className="text-[10px] font-mono text-muted-foreground">{proposalId}</p>
                            </td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {MEMBER_REQ_TYPE_LABELS[req.type] ?? req.type}
                            </td>
                            <td className="px-4 py-3">
                              <span className={cn(
                                'text-[10px] font-medium px-2 py-0.5 rounded-full',
                                REQ_STATUS_CLS[req.status] ?? 'bg-muted text-muted-foreground',
                              )}>
                                {req.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className={cn(
                                'text-[10px] font-medium px-2 py-0.5 rounded-full',
                                overdue ? 'bg-red-50 text-red-700' : 'bg-muted/60 text-muted-foreground',
                              )}>
                                {slaLbl}
                              </span>
                            </td>
                            <td className="px-2 py-3">
                              <ChevronRight className="size-3.5 text-muted-foreground/40" />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )

            ) : (
              /* ── Medical evidence inbox (MEDICAL_OPS primary view) ── */
              medicalWorkItems.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-5 py-8 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-green-500" /> No items need your attention right now.
                </div>
              ) : (
                <div className="divide-y divide-border/20">
                  {medicalWorkItems.map(({ proposalId, employerName, memberRef, memberName, req }) => {
                    const { label: slaLbl, overdue } = slaStatus(req.slaDate);
                    const isOverdueDispatch = req.me_dispatchStatus === 'DISPATCHED' && overdue;
                    const kindLabel = req.type === 'ADDITIONAL_INFO'
                      ? 'Additional Info (Medical)'
                      : req.me_kind ? (ME_KIND_LABELS[req.me_kind] ?? req.me_kind) : 'Medical Evidence';
                    const dispatchLabel: Record<string, string> = {
                      NOT_DISPATCHED: 'Not dispatched', DISPATCHED: 'Dispatched',
                      RECEIVED: 'Received', REVIEWED: 'Reviewed',
                    };
                    return (
                      <div
                        key={req.id}
                        className={cn(
                          'flex items-start gap-4 px-4 py-3 hover:bg-muted/20 cursor-pointer transition-colors',
                          isOverdueDispatch && 'border-l-4 border-l-red-400 bg-red-50/10',
                        )}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter') router.push(`/policy/proposals/${proposalId}/members/${memberRef}?tab=requirements`); }}
                        onClick={() => router.push(`/policy/proposals/${proposalId}/members/${memberRef}?tab=requirements`)}
                      >
                        <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-xs">
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Member</span>
                            <span className="font-medium block">{memberName}</span>
                            <span className="text-[10px] font-mono text-muted-foreground">{memberRef}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Proposal</span>
                            <span className="block truncate">{employerName}</span>
                            <span className="text-[10px] font-mono text-muted-foreground">{proposalId}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Evidence</span>
                            <span className="font-medium">{kindLabel}</span>
                            {req.me_origin && (
                              <span className={cn(
                                'ml-1.5 text-[9px] font-bold uppercase px-1 py-0.5 rounded',
                                req.me_origin === 'FURTHER' ? 'bg-amber-100 text-amber-700' : 'bg-blue-50 text-blue-700',
                              )}>
                                {req.me_origin}
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Status</span>
                            <span className={cn(
                              'text-[10px] font-medium px-2 py-0.5 rounded-full',
                              REQ_STATUS_CLS[req.status] ?? 'bg-muted text-muted-foreground',
                            )}>
                              {req.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          {req.me_dispatchStatus && (
                            <div>
                              <span className="text-[10px] text-muted-foreground block">Dispatch</span>
                              <span className={cn('text-xs', isOverdueDispatch ? 'text-red-700 font-medium' : 'text-muted-foreground')}>
                                {dispatchLabel[req.me_dispatchStatus] ?? req.me_dispatchStatus}
                              </span>
                            </div>
                          )}
                          <div>
                            <span className="text-[10px] text-muted-foreground block">SLA</span>
                            <span className={cn(
                              'text-[10px] font-medium px-2 py-0.5 rounded-full',
                              overdue ? 'bg-red-50 text-red-700' : 'bg-muted/60 text-muted-foreground',
                            )}>
                              {slaLbl}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="size-3.5 text-muted-foreground/40 shrink-0 mt-1" />
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        );
      })()}

      {/* ─── Approvals Worklist (Senior Ops / Manager only) ────────────── */}
      {isProposalChecker && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="size-4 text-blue-600" />
              Approvals — Deal Setup Sign-off
            </h2>
            <span className="text-xs text-muted-foreground">{pendingSignoffs.length} pending</span>
          </div>
          {pendingSignoffs.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted-foreground text-center">
              No Deal Setup submissions awaiting your sign-off.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/40">
                    {['Proposal', 'Action Type', 'Maker', 'Submitted', 'Age'].map((h) => (
                      <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                    ))}
                    <th className="w-5" />
                  </tr>
                </thead>
                <tbody>
                  {pendingSignoffs.map((item) => {
                    const submittedAt = new Date(item.submittedAt);
                    const ageMs       = Date.now() - submittedAt.getTime();
                    const ageH        = Math.floor(ageMs / 3_600_000);
                    const ageLabel    = ageH < 24
                      ? `${ageH}h ago`
                      : `${Math.floor(ageH / 24)}d ago`;
                    const isSelf      = item.makerId === userId;
                    return (
                      <tr
                        key={item.proposalId}
                        className={cn(
                          'border-b border-border/20 last:border-0 transition-colors',
                          isSelf
                            ? 'opacity-50 cursor-not-allowed'
                            : 'hover:bg-muted/20 cursor-pointer',
                        )}
                        title={isSelf ? 'You submitted this — a different Senior Ops user must approve' : undefined}
                        onClick={() => {
                          if (!isSelf) {
                            router.push(`/policy/proposals/${item.proposalId}?tab=config`);
                          }
                        }}
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">{item.proposalName}</p>
                          <p className="text-[10px] font-mono text-muted-foreground">{item.proposalId}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">Deal Setup Sign-off</td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{item.makerName}</p>
                          <p className="text-[10px] text-muted-foreground">{item.makerRole}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {submittedAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn(
                            'text-[10px] font-medium px-2 py-0.5 rounded-full',
                            ageH > 48 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700',
                          )}>
                            {ageLabel}
                          </span>
                        </td>
                        <td className="px-2 py-3">
                          {!isSelf && <ChevronRight className="size-3.5 text-muted-foreground/40" />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── Deviation Approvals Worklist (UW Manager only) ────────────── */}
      {isUwManager && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="size-4 text-violet-600" />
              Approvals — Member Deviations
            </h2>
            <span className="text-xs text-muted-foreground">{pendingDeviations.length} pending</span>
          </div>
          {pendingDeviations.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted-foreground text-center">
              No member deviation registrations awaiting your sign-off.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/40">
                    {['Member', 'Proposal', 'Action Type', 'Originator', 'Submitted', 'Age'].map((h) => (
                      <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                    ))}
                    <th className="w-5" />
                  </tr>
                </thead>
                <tbody>
                  {pendingDeviations.map((item) => {
                    const submittedAt = new Date(item.submittedAt);
                    const ageMs  = Date.now() - submittedAt.getTime();
                    const ageH   = Math.floor(ageMs / 3_600_000);
                    const ageLabel = ageH < 24 ? `${ageH}h ago` : `${Math.floor(ageH / 24)}d ago`;
                    const isSelf = item.originatorId === userId;
                    return (
                      <tr
                        key={item.id}
                        className={cn(
                          'border-b border-border/20 last:border-0 transition-colors',
                          isSelf
                            ? 'opacity-50 cursor-not-allowed'
                            : 'hover:bg-muted/20 cursor-pointer',
                        )}
                        title={isSelf ? 'You submitted this — a different UW Manager must approve' : undefined}
                        onClick={() => {
                          if (!isSelf) {
                            router.push(
                              `/policy/proposals/${item.proposalId}/members/${item.memberRef}?tab=deviation`,
                            );
                          }
                        }}
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">{item.memberName}</p>
                          <p className="text-[10px] font-mono text-muted-foreground">{item.memberRef}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-muted-foreground">{item.proposalId}</td>
                        <td className="px-4 py-3 text-muted-foreground">Member Deviation</td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{item.originatorName}</p>
                          <p className="text-[10px] text-muted-foreground">{item.originatorRole}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {submittedAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn(
                            'text-[10px] font-medium px-2 py-0.5 rounded-full',
                            ageH > 48 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700',
                          )}>
                            {ageLabel}
                          </span>
                        </td>
                        <td className="px-2 py-3">
                          {!isSelf && <ChevronRight className="size-3.5 text-muted-foreground/40" />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── Medical Evidence Waiver Approvals (UW Manager only — BR-PRP-43) ── */}
      {isUwManager && pendingWaivers.filter(w => w.requirementType === 'MEDICAL_EVIDENCE').length > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="size-4 text-violet-600" />
              Approvals — Medical Evidence Waivers
            </h2>
            <span className="text-xs text-muted-foreground">
              {pendingWaivers.filter(w => w.requirementType === 'MEDICAL_EVIDENCE').length} pending
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/40">
                  {['Proposal', 'Member', 'Requirement', 'Reason', 'Age'].map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                  ))}
                  <th className="w-5" />
                </tr>
              </thead>
              <tbody>
                {pendingWaivers.filter(w => w.requirementType === 'MEDICAL_EVIDENCE').map((waiver) => {
                  const requestedAt = new Date(waiver.requestedAt);
                  const ageMs    = Date.now() - requestedAt.getTime();
                  const ageH     = Math.floor(ageMs / 3_600_000);
                  const ageLabel = ageH < 24 ? `${ageH}h ago` : `${Math.floor(ageH / 24)}d ago`;
                  const isSelf   = waiver.makerId === userId;
                  const destPath = waiver.scopeType === 'MEMBER' && waiver.memberRef
                    ? `/policy/proposals/${waiver.proposalId}/members/${waiver.memberRef}?tab=requirements`
                    : `/policy/proposals/${waiver.proposalId}?tab=requirements`;
                  return (
                    <tr
                      key={waiver.id}
                      className={cn(
                        'border-b border-border/20 last:border-0 transition-colors',
                        isSelf
                          ? 'opacity-50 cursor-not-allowed'
                          : 'hover:bg-muted/20 cursor-pointer',
                      )}
                      title={isSelf ? 'You submitted this — a different UW Manager must approve' : undefined}
                      onClick={() => { if (!isSelf) router.push(destPath); }}
                    >
                      <td className="px-4 py-3 font-mono text-[10px] text-muted-foreground">{waiver.proposalId}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {waiver.memberName
                          ? <><p className="font-medium text-foreground">{waiver.memberName}</p><p className="text-[10px] font-mono">{waiver.memberRef}</p></>
                          : <span className="text-muted-foreground/40">—</span>
                        }
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">{waiver.requirementLabel}</p>
                        {waiver.isMintGating && (
                          <span className="text-[9px] font-bold uppercase text-amber-700">Mint-gating</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground max-w-[200px]">
                        <p className="truncate" title={waiver.reason}>{waiver.reason}</p>
                        <p className="text-[10px] mt-0.5">by {waiver.makerName}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn(
                          'text-[10px] font-medium px-2 py-0.5 rounded-full',
                          ageH > 48 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700',
                        )}>
                          {ageLabel}
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        {!isSelf && <ChevronRight className="size-3.5 text-muted-foreground/40" />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── Requirement Waiver Approvals Worklist (Senior Ops / Manager only) */}
      {isProposalChecker && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="size-4 text-violet-600" />
              Approvals — Requirement Waivers
            </h2>
            <span className="text-xs text-muted-foreground">{pendingWaivers.filter(w => w.requirementType !== 'MEDICAL_EVIDENCE').length} pending</span>
          </div>
          {pendingWaivers.filter(w => w.requirementType !== 'MEDICAL_EVIDENCE').length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted-foreground text-center">
              No requirement waiver requests awaiting your sign-off.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/40">
                    {['Proposal', 'Member', 'Requirement', 'Action Type', 'Reason', 'Age'].map((h) => (
                      <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                    ))}
                    <th className="w-5" />
                  </tr>
                </thead>
                <tbody>
                  {pendingWaivers.filter(w => w.requirementType !== 'MEDICAL_EVIDENCE').map((waiver) => {
                    const requestedAt = new Date(waiver.requestedAt);
                    const ageMs    = Date.now() - requestedAt.getTime();
                    const ageH     = Math.floor(ageMs / 3_600_000);
                    const ageLabel = ageH < 24 ? `${ageH}h ago` : `${Math.floor(ageH / 24)}d ago`;
                    const isSelf   = waiver.makerId === userId;
                    const destPath = waiver.scopeType === 'MEMBER' && waiver.memberRef
                      ? `/policy/proposals/${waiver.proposalId}/members/${waiver.memberRef}?tab=requirements`
                      : `/policy/proposals/${waiver.proposalId}?tab=requirements`;
                    return (
                      <tr
                        key={waiver.id}
                        className={cn(
                          'border-b border-border/20 last:border-0 transition-colors',
                          isSelf
                            ? 'opacity-50 cursor-not-allowed'
                            : 'hover:bg-muted/20 cursor-pointer',
                        )}
                        title={isSelf ? 'You submitted this — a different Senior Ops / Manager must approve' : undefined}
                        onClick={() => { if (!isSelf) router.push(destPath); }}
                      >
                        <td className="px-4 py-3">
                          <p className="font-mono text-[10px] text-muted-foreground">{waiver.proposalId}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {waiver.memberName
                            ? <><p className="font-medium text-foreground">{waiver.memberName}</p><p className="text-[10px] font-mono">{waiver.memberRef}</p></>
                            : <span className="text-muted-foreground/40">—</span>
                          }
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">{waiver.requirementLabel}</p>
                          {waiver.isMintGating && (
                            <span className="text-[9px] font-bold uppercase text-amber-700">Mint-gating</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">Requirement Waiver</td>
                        <td className="px-4 py-3 text-muted-foreground max-w-[200px]">
                          <p className="truncate" title={waiver.reason}>{waiver.reason}</p>
                          <p className="text-[10px] mt-0.5">by {waiver.makerName}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn(
                            'text-[10px] font-medium px-2 py-0.5 rounded-full',
                            ageH > 48 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700',
                          )}>
                            {ageLabel}
                          </span>
                        </td>
                        <td className="px-2 py-3">
                          {!isSelf && <ChevronRight className="size-3.5 text-muted-foreground/40" />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── Pricing Bypass Approvals Worklist (Senior Ops only) ────────── */}
      {isProposalChecker && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="size-4 text-amber-600" />
              Approvals — Pricing Bypass
            </h2>
            <span className="text-xs text-muted-foreground">{pendingBypasses.length} pending</span>
          </div>
          {pendingBypasses.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted-foreground text-center">
              No pricing bypass requests awaiting your sign-off.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/40">
                    {['Proposal', 'Mode', 'Bypass Amount', 'Maker', 'Submitted', 'Age'].map((h) => (
                      <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                    ))}
                    <th className="w-5" />
                  </tr>
                </thead>
                <tbody>
                  {pendingBypasses.map((item) => {
                    const submittedAt = new Date(item.requestedAt);
                    const ageMs   = Date.now() - submittedAt.getTime();
                    const ageH    = Math.floor(ageMs / 3_600_000);
                    const ageLabel = ageH < 24 ? `${ageH}h ago` : `${Math.floor(ageH / 24)}d ago`;
                    const isSelf  = item.makerId === userId;
                    return (
                      <tr
                        key={item.id}
                        className={cn(
                          'border-b border-border/20 last:border-0 transition-colors',
                          isSelf ? 'opacity-50 cursor-not-allowed' : 'hover:bg-muted/20 cursor-pointer',
                        )}
                        title={isSelf ? 'You submitted this — a different Senior Ops user must approve' : undefined}
                        onClick={() => {
                          if (!isSelf) router.push(`/policy/proposals/${item.proposalId}?tab=census`);
                        }}
                      >
                        <td className="px-4 py-3 font-mono text-[10px] text-muted-foreground">{item.proposalId}</td>
                        <td className="px-4 py-3 text-muted-foreground">{item.mode === 'PER_MEMBER' ? 'Per-Member' : 'Lump-Sum'}</td>
                        <td className="px-4 py-3 font-mono font-medium">
                          {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(item.totalBypassAmount)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{item.makerName}</p>
                          <p className="text-[10px] text-muted-foreground">{item.makerRole}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {submittedAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn(
                            'text-[10px] font-medium px-2 py-0.5 rounded-full',
                            ageH > 48 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700',
                          )}>{ageLabel}</span>
                        </td>
                        <td className="px-2 py-3">
                          {!isSelf && <ChevronRight className="size-3.5 text-muted-foreground/40" />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── Proceed on Shortfall Approvals Worklist (Senior Ops only) ───── */}
      {isProposalChecker && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="size-4 text-violet-600" />
              Approvals — Proceed on Shortfall
            </h2>
            <span className="text-xs text-muted-foreground">{pendingShortfalls.length} pending</span>
          </div>
          {pendingShortfalls.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted-foreground text-center">
              No proceed-on-shortfall requests awaiting your sign-off.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/40">
                    {['Proposal', 'Shortfall', 'Received', 'Maker', 'Submitted', 'Age'].map((h) => (
                      <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                    ))}
                    <th className="w-5" />
                  </tr>
                </thead>
                <tbody>
                  {pendingShortfalls.map((item) => {
                    const submittedAt = new Date(item.requestedAt);
                    const ageMs    = Date.now() - submittedAt.getTime();
                    const ageH     = Math.floor(ageMs / 3_600_000);
                    const ageLabel = ageH < 24 ? `${ageH}h ago` : `${Math.floor(ageH / 24)}d ago`;
                    const isSelf   = item.makerId === userId;
                    const fmt = (n: number) =>
                      new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
                    return (
                      <tr
                        key={item.id}
                        className={cn(
                          'border-b border-border/20 last:border-0 transition-colors',
                          isSelf ? 'opacity-50 cursor-not-allowed' : 'hover:bg-muted/20 cursor-pointer',
                        )}
                        title={isSelf ? 'You submitted this — a different Senior Ops user must approve' : undefined}
                        onClick={() => {
                          if (!isSelf) router.push(`/policy/proposals/${item.proposalId}?tab=funds`);
                        }}
                      >
                        <td className="px-4 py-3 font-mono text-[10px] text-muted-foreground">{item.proposalId}</td>
                        <td className="px-4 py-3 font-mono font-medium text-red-700">{fmt(item.shortfallAmount)}</td>
                        <td className="px-4 py-3 font-mono font-medium">{fmt(item.receivedAmount)}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{item.makerName}</p>
                          <p className="text-[10px] text-muted-foreground">{item.makerRole}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {submittedAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn(
                            'text-[10px] font-medium px-2 py-0.5 rounded-full',
                            ageH > 48 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700',
                          )}>{ageLabel}</span>
                        </td>
                        <td className="px-2 py-3">
                          {!isSelf && <ChevronRight className="size-3.5 text-muted-foreground/40" />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── Mint & Handoff Approvals Worklist (Senior Ops only) ────────── */}
      {isProposalChecker && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Zap className="size-4 text-emerald-600" />
              Approvals — Mint &amp; Handoff
            </h2>
            <span className="text-xs text-muted-foreground">{pendingMints.length} pending</span>
          </div>
          {pendingMints.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted-foreground text-center">
              No mint requests awaiting your sign-off.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/40">
                    {['Proposal', 'Maker', 'Submitted', 'Age'].map((h) => (
                      <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                    ))}
                    <th className="w-5" />
                  </tr>
                </thead>
                <tbody>
                  {pendingMints.map((item) => {
                    const submittedAt = new Date(item.submittedAt);
                    const ageMs  = Date.now() - submittedAt.getTime();
                    const ageH   = Math.floor(ageMs / 3_600_000);
                    const ageLabel = ageH < 24 ? `${ageH}h ago` : `${Math.floor(ageH / 24)}d ago`;
                    const isSelf = item.makerId === userId;
                    return (
                      <tr
                        key={item.id}
                        className={cn(
                          'border-b border-border/20 last:border-0 transition-colors',
                          isSelf
                            ? 'opacity-50 cursor-not-allowed'
                            : 'hover:bg-muted/20 cursor-pointer',
                        )}
                        title={isSelf ? 'You submitted this — a different Senior Ops user must approve' : undefined}
                        onClick={() => {
                          if (!isSelf) router.push(`/policy/proposals/${item.proposalId}/mint`);
                        }}
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">{item.proposalName}</p>
                          <p className="text-[10px] font-mono text-muted-foreground">{item.proposalId}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{item.makerName}</p>
                          <p className="text-[10px] text-muted-foreground">{item.makerRole}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {submittedAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn(
                            'text-[10px] font-medium px-2 py-0.5 rounded-full',
                            ageH > 48 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700',
                          )}>
                            {ageLabel}
                          </span>
                        </td>
                        <td className="px-2 py-3">
                          {!isSelf && <ChevronRight className="size-3.5 text-muted-foreground/40" />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── Active Deals List ─────────────────────────────────────────────── */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Active Deals</h2>
          <span className="text-xs text-muted-foreground">{myRfqs.length} deal{myRfqs.length !== 1 ? 's' : ''}</span>
        </div>
        {myRfqs.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground text-center">
            No deals assigned to you yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/40">
                  {['Client', 'Stage', 'Last updated', 'Pending action'].map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {myRfqs.map((rfq) => (
                  <tr
                    key={rfq.rfqId}
                    className="border-b border-border/20 last:border-0 hover:bg-muted/20 cursor-pointer"
                    onClick={() => router.push(`/rfqs/${rfq.rfqId}`)}
                  >
                    <td className="px-4 py-3 font-medium">{rfq.employerName}</td>
                    <td className="px-4 py-3">
                      <span className={cn(
                        'text-[10px] font-medium px-2 py-0.5 rounded-full',
                        STAGE_STYLES[rfq.statusStage] ?? 'bg-muted text-muted-foreground'
                      )}>
                        {rfq.statusStage.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(rfq.updatedAt).toLocaleDateString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{getPendingAction(rfq)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── Escalations Queue ─────────────────────────────────────────────── */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            {isSupervisor ? 'Escalations Inbox (all book)' : 'Escalations Queue'}
          </h2>
          <span className="text-xs text-muted-foreground">{myEscalations.length} pending</span>
        </div>
        {myEscalations.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground text-center">
            No pending escalations.
          </p>
        ) : (
          <div>
            {myEscalations.map((esc) => (
              <EscalationRow
                key={esc.id}
                esc={esc}
                rfqs={rfqs}
                canDecide={isSupervisor}
                userName={userName}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
