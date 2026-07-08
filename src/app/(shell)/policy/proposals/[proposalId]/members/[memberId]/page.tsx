'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  LayoutDashboard, ClipboardList, Shield, ShieldCheck, ArrowRightLeft, GitFork,
  User, Calendar,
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
  RESOLVED:         { label: 'Resolved',      cls: 'bg-green-50  text-green-700  border-green-200',  dotCls: 'bg-green-500'  },
  RESOLVED_AT_BASE: { label: 'At Base',       cls: 'bg-teal-50   text-teal-700   border-teal-200',   dotCls: 'bg-teal-500'   },
  REPAIR:           { label: 'Repair',        cls: 'bg-amber-50  text-amber-700  border-amber-200',  dotCls: 'bg-amber-500'  },
  IN_ASSESSMENT:    { label: 'In Assessment', cls: 'bg-blue-50   text-blue-700   border-blue-200',   dotCls: 'bg-blue-500'   },
  REJECTED:         { label: 'Rejected',      cls: 'bg-red-50    text-red-700    border-red-200',    dotCls: 'bg-red-500'    },
  FAILED:           { label: 'Failed',        cls: 'bg-rose-50   text-rose-800   border-rose-200',   dotCls: 'bg-rose-700'   },
  PENDING:          { label: 'Pending',       cls: 'bg-muted     text-muted-foreground border-border', dotCls: 'bg-gray-400' },
};

const CLASSIFICATION_CFG: Record<'STP' | 'NSTP', string> = {
  STP:  'bg-muted text-muted-foreground border-border',
  NSTP: 'bg-amber-50 text-amber-700 border-amber-200',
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
        'w-full text-left rounded-lg border px-3 py-2.5 transition-all',
        isActive
          ? 'border-border bg-background shadow-sm'
          : 'border-transparent hover:border-border/50 hover:bg-muted/30',
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className={cn('size-2 rounded-full shrink-0', rc.dotCls)} />
        <span className="text-sm font-medium text-foreground truncate">{member.name}</span>
        {member.classification === 'NSTP' && (
          <span className="shrink-0 text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1 py-0.5 rounded uppercase">
            NSTP
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5 mt-0.5 pl-[14px]">
        <span className="font-mono text-[10px] text-muted-foreground">{member.memberRef}</span>
        {member.openItemsCount > 0 && (
          <>
            <span className="text-muted-foreground/30 text-[10px]">·</span>
            <span className="text-[10px] font-semibold text-red-600">
              {member.openItemsCount} item{member.openItemsCount !== 1 ? 's' : ''}
            </span>
          </>
        )}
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

  function setActiveTab(tab: MemberTab) {
    router.replace(
      `/policy/proposals/${proposalId}/members/${memberId}?tab=${tab}`,
      { scroll: false },
    );
  }

  // Data
  const [members, setMembers]           = useState<CensusMemberRow[]>([]);
  const [employerName, setEmployerName] = useState('');
  const [loading, setLoading]           = useState(true);

  useEffect(() => {
    if (!proposalId) return;
    fetch(`/api/proposals/${proposalId}`)
      .then(r => r.json())
      .then(data => {
        setMembers(data.censusTab?.members ?? []);
        setEmployerName(data.employerName ?? '');
      })
      .finally(() => setLoading(false));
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

  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => ROUTE_URGENCY[a.route] - ROUTE_URGENCY[b.route]),
    [members],
  );

  const rc = member ? ROUTE_CFG[member.route] : null;

  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* ── Header — matches proposal detail page structure ──────────────── */}
      <div className="bg-background shrink-0">

        {/* Title block */}
        <div className="flex items-start gap-2 px-4 py-3">
          <div className="flex-1 min-w-0">
            {loading ? (
              <HeaderSkeleton />
            ) : member ? (
              <>
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                  {member.name}
                  <span className="text-lg font-normal text-muted-foreground ml-2">
                    {member.memberRef}
                  </span>
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {employerName}
                  {member.planLabel && <>{' · '}{member.planLabel}</>}
                </p>
              </>
            ) : (
              <>
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                  {employerName || proposalId}
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Member <span className="font-mono">{memberId}</span> not found.
                </p>
              </>
            )}
          </div>

          {/* Premium — like proposal’s finalPremiumInclGst */}
          {!loading && member?.premium != null && (
            <span className="text-sm font-semibold text-foreground tabular-nums mt-0.5 shrink-0">
              ₹{member.premium.toLocaleString('en-IN')}
            </span>
          )}
        </div>

        {/* Meta row — same structure as proposal detail page */}
        <div className="flex items-center justify-between px-4 pb-3 gap-4 border-b border-border/40">
          {/* Left: plan pill + route pill (like Owner + SLA) */}
          <div className="flex items-center gap-2">
            {!loading && member && (
              <>
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                  <User className="size-2.5 text-muted-foreground" />
                  <span className="text-muted-foreground">Plan</span>
                  <span className="font-medium text-foreground">{member.planLabel}</span>
                </span>
                {rc && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                    <span className={cn('size-1.5 rounded-full shrink-0', rc.dotCls)} />
                    <span className="font-medium text-foreground">{rc.label}</span>
                  </span>
                )}
              </>
            )}
          </div>

          {/* Right: requirements progress + gender/age (like Mint readiness + Created date) */}
          {!loading && member && (
            <div className="flex items-center gap-5">
              {(member.memberRequirements?.length ?? 0) > 0 && (() => {
                const total  = member.memberRequirements!.length;
                const closed = total - member.openItemsCount;
                return (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground">Items</span>
                    <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn('h-full rounded-full transition-all',
                          member.openItemsCount === 0 ? 'bg-emerald-500' : 'bg-blue-400',
                        )}
                        style={{ width: `${Math.round((closed / total) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-foreground tabular-nums">
                      {closed}/{total}
                    </span>
                  </div>
                );
              })()}
              <div className="flex items-center gap-1">
                <Calendar className="size-3 text-muted-foreground shrink-0" />
                <span className="text-[10px] text-muted-foreground">
                  {member.gender === 'M' ? 'Male' : member.gender === 'F' ? 'Female' : 'Other'},{' '}
                  {member.age} yrs
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Body: left member list + right tabs ─────────────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* Left: member switcher */}
        <div className="w-60 shrink-0 border-r border-border/40 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 h-[56px] shrink-0 border-b border-border/40">
            <h3 className="text-sm font-semibold text-foreground">Members</h3>
            {!loading && (
              <span className="text-[11px] text-muted-foreground">{sortedMembers.length}</span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-1">
            {loading ? (
              [...Array(6)].map((_, i) => (
                <div key={i} className="h-[52px] rounded-lg bg-muted/40 animate-pulse" />
              ))
            ) : sortedMembers.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">
                No members loaded for this proposal.
              </p>
            ) : (
              sortedMembers.map(m => (
                <CompactMemberCard
                  key={m.memberRef}
                  member={m}
                  isActive={m.memberRef === memberId}
                  onClick={() =>
                    router.push(
                      `/policy/proposals/${proposalId}/members/${m.memberRef}?tab=${activeTab}`,
                    )
                  }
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
              {MEMBER_TABS.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-all',
                    activeTab === key
                      ? 'bg-background shadow-sm text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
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
