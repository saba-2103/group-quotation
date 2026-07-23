'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  LayoutDashboard, ClipboardList, Shield, ShieldCheck, ArrowRightLeft, GitFork,
  User, Calendar, Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { MemberCockpitTab } from './cockpit-tab';
import { MemberRequirementsTab } from './requirements-tab';
import type { MemberRequirementRow, MemberReqStatus } from './requirements-tab';
import { MemberCoverTab } from './cover-tab';
import { MemberAssessmentTab } from './assessment-tab';
import type { MemberAssessmentCase } from './assessment-tab';
import { MemberCessionTab } from './cession-tab';
import type { MemberCessionCase } from './cession-tab';
import { MemberDeviationTab } from './deviation-tab';
import type { MemberDeviationRecord } from './deviation-tab';
import { useAssessmentDispositionStore } from '@/stores/assessmentDispositionStore';
import { useDataFixStore } from '@/stores/dataFixStore';
import { useMedicalEvidenceStore } from '@/stores/medicalEvidenceStore';
import { ProposalSideNav } from '../../side-nav';
import type { TabKey as SideNavTabKey } from '../../side-nav';
import { useCessionStore } from '@/stores/cessionStore';
import { useDeviationStore } from '@/stores/deviationStore';

// ─── Types ────────────────────────────────────────────────────────────────────

type MemberRoute =
  | 'RESOLVED' | 'RESOLVED_AT_BASE' | 'REPAIR'
  | 'IN_ASSESSMENT' | 'REJECTED' | 'FAILED' | 'PENDING';

interface CensusMemberRow {
  memberRef: string;
  name: string;
  age: number;
  gender: 'M' | 'F' | 'OTHER';
  planCode: string;
  planLabel: string;
  classification: 'STP' | 'NSTP';
  premium?: number;
  route: MemberRoute;
  openItemsCount: number;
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

type MemberTab = 'cockpit' | 'requirements' | 'cover' | 'assessment' | 'cession' | 'deviation';

const VALID_TABS = new Set<string>([
  'cockpit', 'requirements', 'cover', 'assessment', 'cession', 'deviation',
]);

const MEMBER_TABS: { key: MemberTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { key: 'cockpit',      label: 'Member Cockpit', icon: LayoutDashboard  },
  { key: 'requirements', label: 'Requirements',   icon: ClipboardList    },
  { key: 'cover',        label: 'Cover',          icon: Shield           },
  { key: 'assessment',   label: 'Assessment',     icon: ShieldCheck      },
  { key: 'cession',      label: 'Cession',        icon: ArrowRightLeft   },
  { key: 'deviation',    label: 'Deviation',      icon: GitFork          },
];

// ─── Member resolution ───────────────────────────────────────────────────────

/**
 * Only these requirement types count toward member resolution.
 * Proposal-scope types (CENSUS_PRICING, PRICING_BYPASS) must never trigger
 * member resolution — even when closed via a Pricing Bypass (BR-PRP-58).
 */
const MEMBER_SCOPE_REQ_TYPES = new Set<string>([
  'DATA_FIX', 'MEDICAL_EVIDENCE', 'ADDITIONAL_INFO',
  'CONSENT', 'PAYMENT', 'DOCUMENT_COLLECTION',
]);

/** Statuses that are treated as "closed" when counting open requirements. */
const TERMINAL_REQ_STATUSES = new Set<string>([
  'CLOSED', 'APPROVED', 'WAIVED', 'CANCELLED',
]);

/**
 * Derives the effective member route, open-item count, and requirements from
 * all relevant store states. Implements the complete resolution trigger set:
 *
 *  A – Immediate terminals:
 *       A1 DATA_FIX rounds exhausted (EXHAUSTED) → FAILED
 *       A2 UW disposition = Declined              → REJECTED
 *  B – Standard resolution: all member-scope reqs closed + no gates → RESOLVED
 *  C – Deviation gate: APPROVED_WITH_EXCLUSION blocks until deviation approved
 *  D – Cession regression: placement failure re-opens assessment until re-decided
 *  E – CENSUS_PRICING / PRICING_BYPASS (proposal-scope) never trigger member resolve
 */
function deriveResolution(
  raw:          CensusMemberRow,
  meEntries:    Record<string, { phase: string }>,
  dataFixOv:    { route: string; openItemsCount: number; repairRoundsUsed: number; classification?: string; premium?: number } | undefined,
  liveDisp:     { outcome: string } | undefined,
  cessionItem:  { placementFailed: boolean } | undefined,
  deviationItem: { status: string } | undefined,
): Partial<CensusMemberRow> {

  // ── A1: DATA_FIX EXHAUSTED → FAILED (immediate terminal) ─────────────────
  if (dataFixOv?.route === 'FAILED') {
    return { route: 'FAILED', openItemsCount: 0, repairRoundsUsed: dataFixOv.repairRoundsUsed };
  }

  // ── A2: UW DECLINED → REJECTED (immediate terminal) ──────────────────────
  if (liveDisp?.outcome === 'DECLINED') {
    return { route: 'REJECTED', openItemsCount: 0 };
  }

  // ── DATA_FIX FIXED → RESOLVED (store override, short-circuit) ────────────
  if (dataFixOv?.route === 'RESOLVED') {
    return {
      route:            'RESOLVED',
      openItemsCount:   0,
      classification:   (dataFixOv.classification ?? raw.classification) as 'STP' | 'NSTP',
      premium:          dataFixOv.premium ?? raw.premium,
      repairRoundsUsed: dataFixOv.repairRoundsUsed,
    };
  }

  // ── Build effective requirements with ME ROUTED → CLOSED cascade ──────────
  const effectiveReqs = (raw.memberRequirements ?? []).map(r => {
    if (r.type === 'MEDICAL_EVIDENCE' && meEntries[r.id]?.phase === 'ROUTED') {
      return { ...r, status: 'CLOSED' as MemberReqStatus };
    }
    return r;
  });

  // ── E: Count only member-scope requirements (never proposal-scope) ─────────
  const openMemberReqs = effectiveReqs.filter(
    r => MEMBER_SCOPE_REQ_TYPES.has(r.type) && !TERMINAL_REQ_STATUSES.has(r.status),
  );

  // ── C: Deviation gate ─────────────────────────────────────────────────────
  // APPROVED_WITH_EXCLUSION blocks resolution until deviation is finalised.
  const hasExclusion      = liveDisp?.outcome === 'APPROVED_WITH_EXCLUSION';
  const deviationApproved = deviationItem?.status === 'APPROVED';
  const deviationBlocking = hasExclusion && !deviationApproved;

  // ── D: Cession regression ─────────────────────────────────────────────────
  // Placement failure re-opens assessment; a new live disposition clears it.
  const seedPriorFailed = raw.cessionCase?.priorRounds?.at(-1)?.placementFailed ?? false;
  const cessionFailed   = cessionItem?.placementFailed ?? seedPriorFailed;
  const cessionReopened = cessionFailed && !liveDisp;

  // ── B: Standard resolution check ─────────────────────────────────────────
  const allClear = openMemberReqs.length === 0 && !deviationBlocking && !cessionReopened;

  if (!allClear) {
    const openCount =
      openMemberReqs.length +
      (deviationBlocking ? 1 : 0) +
      (cessionReopened   ? 1 : 0);
    return {
      route:              cessionReopened ? 'IN_ASSESSMENT' : raw.route,
      openItemsCount:     openCount,
      memberRequirements: effectiveReqs,
    };
  }

  // ── All clear: advance to RESOLVED ───────────────────────────────────────
  const shouldAdvance =
    raw.route === 'RESOLVED_AT_BASE' ||
    raw.route === 'IN_ASSESSMENT'    ||
    raw.route === 'REPAIR'           ||
    raw.route === 'PENDING';
  const resolvedRoute: MemberRoute = shouldAdvance ? 'RESOLVED' : raw.route;

  return {
    route:              resolvedRoute,
    openItemsCount:     0,
    memberRequirements: effectiveReqs,
  };
}

// ─── Display config ───────────────────────────────────────────────────────────

const ROUTE_CFG: Record<MemberRoute, { label: string; cls: string; dotCls: string }> = {
  RESOLVED:         { label: 'Resolved',      cls: 'bg-success-subtle  text-success-emphasis  border-success-border',  dotCls: 'bg-green-500'  },
  RESOLVED_AT_BASE: { label: 'At Base',       cls: 'bg-accent-2-subtle   text-accent-2-emphasis   border-accent-2-border',   dotCls: 'bg-teal-500'   },
  REPAIR:           { label: 'Repair',        cls: 'bg-warning-subtle  text-warning-emphasis  border-warning-border',  dotCls: 'bg-amber-500'  },
  IN_ASSESSMENT:    { label: 'In Assessment', cls: 'bg-info-subtle   text-info-emphasis   border-info-border',   dotCls: 'bg-blue-500'   },
  REJECTED:         { label: 'Rejected',      cls: 'bg-destructive-subtle    text-destructive-emphasis    border-destructive-border',    dotCls: 'bg-red-500'    },
  FAILED:           { label: 'Failed',        cls: 'bg-rose-50   text-rose-800   border-rose-200',   dotCls: 'bg-rose-700'   },
  PENDING:          { label: 'Pending',       cls: 'bg-muted     text-muted-foreground border-border', dotCls: 'bg-gray-400' },
};

const CLASSIFICATION_CFG: Record<'STP' | 'NSTP', string> = {
  STP:  'bg-muted text-muted-foreground border-border',
  NSTP: 'bg-warning-subtle text-warning-emphasis border-warning-border',
};

const ROUTE_URGENCY: Record<MemberRoute, number> = {
  REJECTED: 0, FAILED: 1, IN_ASSESSMENT: 2,
  REPAIR: 3, RESOLVED_AT_BASE: 4, PENDING: 5, RESOLVED: 6,
};

// ─── Compact member card (left panel) ────────────────────────────────────────

function CompactMemberCard({
  member,
  isActive,
  onClick,
}: {
  member: CensusMemberRow;
  isActive: boolean;
  onClick: () => void;
}) {
  const rc = ROUTE_CFG[member.route];

  return (
    <button
      onClick={onClick}
      className={cn(
        'relative flex items-start gap-2 px-3 py-2 rounded-sm text-body-sm transition-colors text-left w-full',
        isActive
          ? 'text-foreground font-medium bg-border'
          : 'text-foreground/60 hover:bg-sidebar-accent hover:text-foreground',
      )}
    >
      <span className={cn('size-2 rounded-full shrink-0 mt-1', rc.dotCls)} />
      <div className="flex-1 min-w-0 flex flex-col gap-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-body-sm font-medium text-foreground truncate leading-tight">{member.name}</span>
          {member.classification === 'NSTP' && (
            <span className="shrink-0 text-micro font-bold text-warning-emphasis bg-warning-subtle border border-warning-border px-1 py-0.5 rounded uppercase leading-none">
              NSTP
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className="font-mono text-caption-sm text-muted-foreground leading-tight">{member.memberRef}</span>
          {member.openItemsCount > 0 && (
            <>
              <span className="text-muted-foreground/30 text-caption-sm">·</span>
              <span className="text-caption-sm font-semibold text-red-600">
                {member.openItemsCount} item{member.openItemsCount !== 1 ? 's' : ''}
              </span>
            </>
          )}
        </div>
      </div>
    </button>
  );
}

// ─── Header skeleton ──────────────────────────────────────────────────────────

function HeaderSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-7 w-56 bg-muted/50 rounded mb-1.5" />
      <div className="h-4 w-40 bg-muted/40 rounded" />
    </div>
  );
}

// ─── Module-level scroll position cache (survives component remounts) ─────────
// Keyed by proposalId so different proposals don't share the same position.
const _listScrollCache: Record<string, number> = {};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function MemberDetailPage() {
  const params       = useParams();
  const router       = useRouter();
  const searchParams = useSearchParams();

  const proposalId = params.proposalId as string;
  const memberId   = params.memberId   as string;

  // Tab state — URL-driven
  const tabParam  = searchParams.get('tab') ?? 'cockpit';
  const activeTab = (VALID_TABS.has(tabParam) ? tabParam : 'cockpit') as MemberTab;

  // Which proposal-level nav item should appear active in the sidebar
  const fromParam      = searchParams.get('from');
  const sidebarActive  = fromParam === 'census' ? 'census' : 'members';

  function setActiveTab(tab: MemberTab) {
    const fromSuffix = fromParam ? `&from=${fromParam}` : '';
    router.replace(
      `/policy/proposals/${proposalId}/members/${memberId}?tab=${tab}${fromSuffix}`,
      { scroll: false },
    );
  }

  // Data
  const [members, setMembers]           = useState<CensusMemberRow[]>([]);
  const [employerName, setEmployerName] = useState('');
  const [requirements, setRequirements] = useState<{ id: string; typeKey: string; status: string }[]>([]);
  const [proposalMeta, setProposalMeta] = useState<{
    proposalId: string; lob?: string; rfqId?: string;
    owner?: string; slaDate?: string;
    mintReadiness: { closed: number; total: number };
    createdAt?: string;
  } | null>(null);
  const [loading, setLoading]           = useState(true);

  useEffect(() => {
    if (!proposalId) return;
    const controller = new AbortController();
    fetch(`/api/proposals/${proposalId}`, { signal: controller.signal })
      .then(r => r.json())
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((data: any) => {
        setMembers(data.censusTab?.members ?? []);
        setEmployerName(data.employerName ?? '');
        setRequirements(data.requirements ?? []);
        setProposalMeta({
          proposalId: data.proposalId,
          lob:        data.lob,
          rfqId:      data.rfqId,
          owner:      data.owner,
          slaDate:    data.slaDate,
          mintReadiness: data.mintReadiness ?? { closed: 0, total: 0 },
          createdAt:  data.createdAt,
        });
      })
      .catch(() => {/* aborted or failed — ignore */})
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [proposalId]);

  // Store reads — all feed into the resolution state machine
  const memberOverrides     = useDataFixStore((s) => s.memberOverrides);
  const meEntries           = useMedicalEvidenceStore((s) => s.entries);
  const assessmentDispositions = useAssessmentDispositionStore((s) => s.dispositions);
  const cessionItems        = useCessionStore((s) => s.items);
  const deviationItems      = useDeviationStore((s) => s.items);

  const member = useMemo(() => {
    const raw = members.find(m => m.memberRef === memberId);
    if (!raw) return undefined;

    // 1. Merge live disposition from Assessment tab into assessmentCase
    const liveDisposition = assessmentDispositions[raw.memberRef];
    const assessmentCase  = liveDisposition && raw.assessmentCase
      ? { ...raw.assessmentCase, disposition: liveDisposition }
      : raw.assessmentCase;
    const withAssessmentMerge = assessmentCase !== raw.assessmentCase
      ? { ...raw, assessmentCase }
      : raw;

    // 2. Run comprehensive resolution state machine (rules A–E)
    const resolution = deriveResolution(
      withAssessmentMerge,
      meEntries,
      memberOverrides[raw.memberRef],
      liveDisposition,
      cessionItems[raw.memberRef],
      deviationItems[raw.memberRef],
    );

    return { ...withAssessmentMerge, ...resolution };
  }, [members, memberId, memberOverrides, meEntries, assessmentDispositions, cessionItems, deviationItems]);

  const [memberSearch, setMemberSearch] = useState('');
  const [sortAlpha, setSortAlpha] = useState(false);

  const sortedMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const filtered = q
      ? members.filter(m =>
          m.name.toLowerCase().includes(q) ||
          m.memberRef.toLowerCase().includes(q)
        )
      : members;
    return [...filtered].sort((a, b) =>
      sortAlpha
        ? a.name.localeCompare(b.name)
        : ROUTE_URGENCY[a.route] - ROUTE_URGENCY[b.route]
    );
  }, [members, memberSearch, sortAlpha]);

  const rc = member ? ROUTE_CFG[member.route] : null;

  // Preserve left-panel scroll position across member navigations (even remounts)
  const listScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = listScrollRef.current;
    if (!el) return;
    const saved = _listScrollCache[proposalId] ?? 0;
    // rAF defers until after the browser has painted the list
    const id = requestAnimationFrame(() => { el.scrollTop = saved; });
    return () => cancelAnimationFrame(id);
  }, [memberId, proposalId, loading]);

  // SLA helper — mirrors proposal detail page
  function fmtSlaShort(iso: string) {
    const diff = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
    if (diff < 0)  return { text: `${Math.abs(diff)}d overdue`, cls: 'text-red-600' };
    if (diff === 0) return { text: 'Due today',                 cls: 'text-amber-600' };
    if (diff <= 3)  return { text: `${diff}d left`,             cls: 'text-amber-600' };
    return { text: `${diff}d left`, cls: 'text-muted-foreground' };
  }
  function fmtDate(iso?: string) {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });
  }
  const sla      = proposalMeta?.slaDate ? fmtSlaShort(proposalMeta.slaDate) : null;
  const mintPct  = proposalMeta ? Math.round((proposalMeta.mintReadiness.closed / Math.max(proposalMeta.mintReadiness.total, 1)) * 100) : 0;

  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* ── Header — identical to proposal detail page ────────────────── */}
      <div className="bg-background shrink-0">

        {/* Title block — employer name + proposal ID, same as proposal page */}
        <div className="flex items-start gap-2 px-4 py-3">
          <div className="flex-1 min-w-0">
            {loading ? (
              <HeaderSkeleton />
            ) : (
              <>
                <h1 className="text-heading-lg font-semibold tracking-tight text-foreground">
                  {employerName}
                </h1>
                <p className="text-body text-muted-foreground mt-0.5">
                  {proposalMeta?.proposalId ?? proposalId}
                  {proposalMeta?.lob && <>{' · '}{proposalMeta.lob}</>}
                  {proposalMeta?.rfqId && <>{' · '}Linked to{' '}<span className="font-medium text-foreground">{proposalMeta.rfqId.toUpperCase()}</span></>}
                </p>
              </>
            )}
          </div>

          {/* Right: member status + premium */}
          {!loading && member && rc && (
            <div className="flex flex-col items-end gap-1.5 shrink-0 mt-0.5">
              <span className={cn(
                'inline-flex items-center gap-1.5 text-body-sm font-semibold px-2.5 py-1 rounded-lg border',
                rc.dotCls === 'bg-green-500'  ? 'bg-success-subtle text-success-emphasis border-success-border' :
                rc.dotCls === 'bg-red-500'    ? 'bg-destructive-subtle text-destructive-emphasis border-destructive-border' :
                rc.dotCls === 'bg-amber-500'  ? 'bg-warning-subtle text-warning-emphasis border-warning-border' :
                rc.dotCls === 'bg-blue-500'   ? 'bg-info-subtle text-info-emphasis border-info-border' :
                'bg-muted text-muted-foreground border-border/40',
              )}>
                <span className={cn('size-1.5 rounded-full shrink-0', rc.dotCls)} />
                {rc.label}
              </span>
              {member.premium != null && (
                <span className="text-body font-semibold text-foreground tabular-nums">
                  ₹{member.premium.toLocaleString('en-IN')}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Meta row — owner, SLA, mint readiness, created date — same as proposal page */}
        <div className="flex items-center justify-between px-4 pb-3 gap-4 border-b border-border/40">
          <div className="flex items-center gap-2">
            {proposalMeta?.owner && (
              <span className="inline-flex items-center gap-1 text-caption-sm px-2 py-0.5 rounded-full border border-border/40">
                <User className="size-2.5 text-muted-foreground" />
                <span className="text-muted-foreground">Owner</span>
                <span className="font-medium text-foreground">{proposalMeta.owner}</span>
              </span>
            )}
            {sla && (
              <span className={cn(
                'inline-flex items-center gap-1 text-caption-sm px-2 py-0.5 rounded-full border',
                sla.cls === 'text-red-600'   ? 'border-destructive-border bg-destructive-subtle' :
                sla.cls === 'text-amber-600' ? 'border-warning-border bg-warning-subtle' :
                'border-border/40',
              )}>
                <Clock className={cn('size-2.5', sla.cls)} />
                <span className={cn('font-medium', sla.cls)}>{sla.text}</span>
              </span>
            )}
          </div>

          {proposalMeta && (
            <div className="flex items-center gap-5">
              <div className="flex items-center gap-2 rounded-md px-1.5 py-0.5">
                <span className="text-caption-sm text-muted-foreground">Mint</span>
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: proposalMeta.mintReadiness.total }).map((_, i) => (
                    <div key={i} className={cn('w-3 h-1.5 rounded-sm transition-all',
                      i < proposalMeta.mintReadiness.closed
                        ? (mintPct === 100 ? 'bg-emerald-500' : 'bg-blue-400')
                        : 'bg-muted',
                    )} />
                  ))}
                </div>
                <span className="text-caption-sm font-medium text-foreground tabular-nums">
                  {proposalMeta.mintReadiness.closed}/{proposalMeta.mintReadiness.total}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <Calendar className="size-3 text-muted-foreground shrink-0" />
                <span className="text-caption-sm text-muted-foreground">Created</span>
                <span className="text-caption-sm font-medium text-foreground">{fmtDate(proposalMeta.createdAt)}</span>
              </div>
            </div>
          )}
        </div>
      </div>

            {/* ── Body: proposal nav + member list + right tabs ─────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* Proposal nav sidebar */}
        <ProposalSideNav
          activeTab={sidebarActive}
          onTabChange={(key: SideNavTabKey) =>
            router.push(`/policy/proposals/${proposalId}?tab=${key}`)
          }
          requirements={requirements as any}
        />

        {/* Left: member switcher */}
        <div className="w-60 shrink-0 border-r border-border/40 flex flex-col overflow-hidden">
          <div className="shrink-0 border-b border-border/40">
            {/* Title row */}
            <div className="flex items-center justify-between px-4 h-[44px]">
              <h3 className="text-body font-semibold text-foreground">Members</h3>
              <div className="flex items-center gap-1.5">
                {!loading && (
                  <span className="text-caption text-muted-foreground">{sortedMembers.length}</span>
                )}
                <button
                  type="button"
                  onClick={() => setSortAlpha(v => !v)}
                  title={sortAlpha ? 'Sort by status' : 'Sort A–Z'}
                  className={cn(
                    'size-6 flex items-center justify-center rounded-md transition-colors text-body-sm font-bold',
                    sortAlpha
                      ? 'bg-foreground text-background'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                  )}
                >
                  Az
                </button>
              </div>
            </div>
            {/* Search */}
            <div className="px-3 pb-2.5">
              <input
                type="text"
                value={memberSearch}
                onChange={e => setMemberSearch(e.target.value)}
                placeholder="Search members…"
                className="h-7 w-full rounded-md border border-input bg-transparent px-2.5 text-body-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring/50"
              />
            </div>
          </div>

          <div
            ref={listScrollRef}
            className="flex-1 overflow-y-auto p-3 flex flex-col gap-1"
            onScroll={e => { _listScrollCache[proposalId] = e.currentTarget.scrollTop; }}
          >
            {loading ? (
              [...Array(6)].map((_, i) => (
                <div key={i} className="h-[52px] rounded-lg bg-muted/40 animate-pulse" />
              ))
            ) : sortedMembers.length === 0 ? (
              <p className="text-body-sm text-muted-foreground text-center py-8">
                No members loaded for this proposal.
              </p>
            ) : (
              sortedMembers.map(m => (
                <CompactMemberCard
                  key={m.memberRef}
                  member={m}
                  isActive={m.memberRef === memberId}
                  onClick={() => {
                    // Capture scroll position immediately — don't rely on onScroll event timing
                    if (listScrollRef.current) {
                      _listScrollCache[proposalId] = listScrollRef.current.scrollTop;
                    }
                    router.push(
                      `/policy/proposals/${proposalId}/members/${m.memberRef}?tab=${activeTab}`,
                      { scroll: false },
                    );
                  }}
                />
              ))
            )}
          </div>
        </div>

        {/* Right: tab bar + content */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">

          {/* Tab bar — pill style, matching proposal detail page pattern */}
          <div className="shrink-0 px-4 pt-3 pb-2 border-b border-border/40">
            <div className="flex items-center gap-1 bg-muted rounded-lg p-1 overflow-x-auto scrollbar-none">
              {MEMBER_TABS.map(({ key, label }) => {
                // Determine if this tab has relevant data for the current member
                const hasData = !member ? true : (() => {
                  if (key === 'assessment') return !!member.assessmentCase;
                  if (key === 'cession')    return !!member.cessionCase;
                  if (key === 'deviation')  return !!member.deviationRecord;
                  if (key === 'cover')      return !!member.coverSchemeType;
                  if (key === 'requirements') return (member.memberRequirements?.length ?? 0) > 0 || member.openItemsCount > 0;
                  return true;
                })();
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={cn(
                      'relative px-3 py-1.5 rounded-md text-body-sm font-medium whitespace-nowrap transition-all',
                      activeTab === key
                        ? 'bg-background shadow-sm text-foreground'
                        : hasData
                        ? 'text-muted-foreground hover:text-foreground'
                        : 'text-muted-foreground/40 hover:text-muted-foreground/70',
                    )}
                  >
                    {label}
                    {hasData && key !== 'cockpit' && (
                      <span className="absolute top-1 right-1 size-1.5 rounded-full bg-blue-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab content — all tabs stay mounted so in-progress state survives tab switches.
              key=memberId ensures a full remount when navigating to a different member. */}
          <div className="flex-1 min-h-0 overflow-y-auto" key={memberId}>
            {member && (
              <>
                <div className={activeTab !== 'cockpit' ? 'hidden' : ''}>
                  <MemberCockpitTab member={member} proposalId={proposalId} />
                </div>
                <div className={activeTab !== 'requirements' ? 'hidden' : ''}>
                  <MemberRequirementsTab
                    requirements={member.memberRequirements ?? []}
                    memberBasePremium={member.basePremium}
                  />
                </div>
                <div className={activeTab !== 'cover' ? 'hidden' : ''}>
                  <MemberCoverTab member={member} />
                </div>
                <div className={activeTab !== 'assessment' ? 'hidden' : ''}>
                  <MemberAssessmentTab member={member} />
                </div>
                <div className={activeTab !== 'cession' ? 'hidden' : ''}>
                  <MemberCessionTab member={member} />
                </div>
                <div className={activeTab !== 'deviation' ? 'hidden' : ''}>
                  <MemberDeviationTab member={member} />
                </div>
              </>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
