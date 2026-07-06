'use client';

import Link from 'next/link';
import { CheckCircle2, AlertCircle, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

type MemberRoute =
  | 'RESOLVED' | 'RESOLVED_AT_BASE' | 'REPAIR'
  | 'IN_ASSESSMENT' | 'REJECTED' | 'FAILED' | 'PENDING';

export interface CockpitMember {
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
  // Identity
  dob?: string;
  contact?: string;
  relationship?: 'EMPLOYEE' | 'SPOUSE' | 'CHILD' | 'PARENT' | 'BORROWER' | 'CO_BORROWER' | 'GUARANTOR' | 'DEPENDENT';
  occupation?: string;
  location?: string;
  memberCategory?: 'ACTIVE' | 'RETIRED' | 'CONTINGENT' | 'DEPENDENT_ONLY';
  memberClass?: string;
  salary?: number;
  salaryRelevant?: boolean;
  // Plan
  eligibilityStatus?: 'ELIGIBLE' | 'INELIGIBLE' | 'CONDITIONAL';
  eligibilityReasonCodes?: string[];
  // Premium
  basePremium?: number;
  excessPremium?: number;
  schemePremiumType?: 'SPLIT' | 'SINGLE';
  // Resolution
  repairRoundsUsed?: number;
  repairRoundsMax?: number;
  // Open items
  openItems?: { id: string; type: string; label: string }[];
}

// ─── Display labels / config ──────────────────────────────────────────────────

const GENDER_LABELS: Record<string, string> = {
  M: 'Male', F: 'Female', OTHER: 'Other / Not disclosed',
};

const RELATIONSHIP_LABELS: Record<string, string> = {
  EMPLOYEE: 'Employee (Principal)',
  SPOUSE: 'Spouse',
  CHILD: 'Child',
  PARENT: 'Parent',
  BORROWER: 'Borrower',
  CO_BORROWER: 'Co-Borrower',
  GUARANTOR: 'Guarantor',
  DEPENDENT: 'Dependent',
};

const CATEGORY_LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  RETIRED: 'Retired',
  CONTINGENT: 'Contingent',
  DEPENDENT_ONLY: 'Dependent-Only',
};

const ROUTE_LONG_LABELS: Record<MemberRoute, string> = {
  RESOLVED:         'Resolved — cover is active',
  RESOLVED_AT_BASE: 'Resolved at base sum — cover active at scheme minimum',
  REPAIR:           'In Repair — data or document issue under correction',
  IN_ASSESSMENT:    'Under Assessment — UW review in progress',
  REJECTED:         'Rejected — cover was declined by underwriting',
  FAILED:           'Failed — terminal rejection after all repair rounds',
  PENDING:          'Pending — not yet evaluated',
};

const ELIGIBILITY_CFG: Record<string, { label: string; cls: string }> = {
  ELIGIBLE:    { label: 'Eligible',    cls: 'bg-green-50 text-green-700 border-green-200' },
  INELIGIBLE:  { label: 'Ineligible',  cls: 'bg-red-50   text-red-700   border-red-200'   },
  CONDITIONAL: { label: 'Conditional', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
};

const CLASSIFICATION_CFG: Record<string, { label: string; cls: string }> = {
  STP:  { label: 'STP — Straight-Through Processing', cls: 'bg-muted text-muted-foreground border-border' },
  NSTP: { label: 'NSTP — Requires Manual Review',    cls: 'bg-amber-50 text-amber-700 border-amber-200' },
};

const ITEM_TYPE_LABELS: Record<string, string> = {
  DATA_FIX:              'Data fix',
  MEDICAL_EVIDENCE:      'Medical evidence',
  ADDITIONAL_INFO:       'Additional information',
  CONSENT:               'Consent',
  PAYMENT:               'Payment',
  DOCUMENT_COLLECTION:   'Document collection',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number) {
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ─── Shared sub-components ────────────────────────────────────────────────────

function PanelCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border/40 bg-card overflow-hidden">
      <div className="px-4 py-2.5 border-b border-border/30 bg-muted/20">
        <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">{title}</h4>
      </div>
      <div className="px-4 divide-y divide-border/20">{children}</div>
    </div>
  );
}

function KVRow({ label, value, mono = false }: {
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-1.5 text-xs gap-3">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={cn(
        'font-medium text-foreground text-right truncate max-w-[60%]',
        mono && 'font-mono text-[11px]',
      )}>
        {value ?? '—'}
      </span>
    </div>
  );
}

// ─── Panel 1: Identity ────────────────────────────────────────────────────────

function IdentityPanel({ member }: { member: CockpitMember }) {
  return (
    <PanelCard title="Identity">
      <KVRow label="Member Ref"      value={member.memberRef} mono />
      {member.contact    && <KVRow label="Contact"        value={member.contact} />}
      {member.dob        && <KVRow label="Date of Birth"  value={fmtDate(member.dob)} />}
      <KVRow label="Age"             value={`${member.age} years`} />
      <KVRow label="Gender"          value={GENDER_LABELS[member.gender]} />
      {member.relationship && (
        <KVRow label="Relationship"  value={RELATIONSHIP_LABELS[member.relationship]} />
      )}
      {member.occupation && <KVRow label="Occupation"    value={member.occupation} />}
      {member.location   && <KVRow label="Location"      value={member.location} />}
      {member.memberCategory && (
        <KVRow label="Member Category" value={CATEGORY_LABELS[member.memberCategory]} />
      )}
      {member.memberClass && <KVRow label="Member Class" value={member.memberClass} />}
      {member.salaryRelevant && member.salary != null && (
        <KVRow label="Annual Salary" value={fmtINR(member.salary)} />
      )}
    </PanelCard>
  );
}

// ─── Panel 2: Plan & Classification ──────────────────────────────────────────

function PlanPanel({ member }: { member: CockpitMember }) {
  const eligCfg = member.eligibilityStatus ? ELIGIBILITY_CFG[member.eligibilityStatus] : null;
  const clsCfg  = CLASSIFICATION_CFG[member.classification];

  return (
    <PanelCard title="Plan &amp; Classification">
      <KVRow label="Plan Code" value={member.planCode} mono />
      <KVRow label="Plan"      value={member.planLabel} />

      {/* Classification */}
      <div className="flex items-center justify-between py-1.5 text-xs gap-3">
        <span className="text-muted-foreground shrink-0">Classification</span>
        <span className={cn('text-[11px] font-medium px-1.5 py-0.5 rounded border', clsCfg.cls)}>
          {clsCfg.label}
        </span>
      </div>

      {/* Eligibility */}
      {eligCfg && (
        <>
          <div className="flex items-center justify-between py-1.5 text-xs gap-3">
            <span className="text-muted-foreground shrink-0">Eligibility</span>
            <span className={cn('text-[11px] font-medium px-1.5 py-0.5 rounded border', eligCfg.cls)}>
              {eligCfg.label}
            </span>
          </div>

          {/* Reason codes — only shown when not ELIGIBLE */}
          {member.eligibilityStatus !== 'ELIGIBLE' && member.eligibilityReasonCodes && member.eligibilityReasonCodes.length > 0 && (
            <div className="py-2 flex flex-col gap-1">
              <span className="text-[10px] text-muted-foreground uppercase tracking-wide font-semibold">Reason codes</span>
              <div className="flex flex-wrap gap-1 mt-0.5">
                {member.eligibilityReasonCodes.map(code => (
                  <span key={code} className="text-[10px] font-mono bg-muted px-1.5 py-0.5 rounded border border-border text-muted-foreground">
                    {code}
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </PanelCard>
  );
}

// ─── Panel 3: Premium ────────────────────────────────────────────────────────

function PremiumPanel({ member }: { member: CockpitMember }) {
  const notPriced = (
    <span className="text-muted-foreground italic text-[11px]">Not yet priced</span>
  );

  const isSplit = member.schemePremiumType === 'SPLIT';

  return (
    <PanelCard title="Premium">
      {isSplit ? (
        <>
          <KVRow
            label="Base Premium"
            value={member.basePremium != null ? fmtINR(member.basePremium) : notPriced}
          />
          <KVRow
            label="Excess / Loading Premium"
            value={member.excessPremium != null ? fmtINR(member.excessPremium) : notPriced}
          />
          {/* Subtotal — de-emphasised since total is already in the page header */}
          {member.premium != null && (
            <div className="flex items-center justify-between py-1.5 text-xs gap-3 text-muted-foreground">
              <span>Total (base + excess)</span>
              <span className="font-medium">{fmtINR(member.premium)}</span>
            </div>
          )}
        </>
      ) : (
        <KVRow
          label="Annual Premium"
          value={member.premium != null ? fmtINR(member.premium) : notPriced}
        />
      )}
    </PanelCard>
  );
}

// ─── Repair rounds indicator ──────────────────────────────────────────────────

function RepairRoundsBar({ used, max }: { used: number; max: number }) {
  const remaining    = max - used;
  const isLastAttempt = remaining === 1;
  const isExhausted  = remaining <= 0;

  return (
    <div className="py-2 flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        {Array.from({ length: max }).map((_, i) => (
          <span
            key={i}
            className={cn(
              'size-2.5 rounded-full',
              i < used
                ? isExhausted ? 'bg-red-500' : 'bg-amber-500'
                : 'bg-border',
            )}
          />
        ))}
        <span className="text-xs text-muted-foreground ml-1">
          {used} of {max} repair attempt{max !== 1 ? 's' : ''} used
        </span>
      </div>

      {isLastAttempt && (
        <div className="flex items-start gap-1.5 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-2">
          <AlertTriangle className="size-3 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-[11px] text-amber-800 font-medium leading-snug">
            Last attempt remaining — member fails terminally if this round does not resolve.
          </p>
        </div>
      )}

      {isExhausted && (
        <div className="flex items-start gap-1.5 rounded-md bg-red-50 border border-red-200 px-2.5 py-2">
          <AlertCircle className="size-3 text-red-600 mt-0.5 shrink-0" />
          <p className="text-[11px] text-red-800 font-medium leading-snug">
            All repair rounds exhausted — member has failed terminally.
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Panel 4: Resolution Status ───────────────────────────────────────────────

function ResolutionPanel({ member }: { member: CockpitMember }) {
  const isInRepair = member.route === 'REPAIR' || (member.repairRoundsUsed != null && member.repairRoundsUsed > 0);

  return (
    <PanelCard title="Resolution Status">
      <div className="flex items-start justify-between py-1.5 text-xs gap-3">
        <span className="text-muted-foreground shrink-0">Current State</span>
        <span className="font-medium text-foreground text-right leading-snug max-w-[65%]">
          {ROUTE_LONG_LABELS[member.route]}
        </span>
      </div>

      {isInRepair && member.repairRoundsUsed != null && (
        <RepairRoundsBar
          used={member.repairRoundsUsed}
          max={member.repairRoundsMax ?? 3}
        />
      )}
    </PanelCard>
  );
}

// ─── Panel 5: Open Items Summary ─────────────────────────────────────────────

const OPEN_ITEM_POSITIVE_MSG: Partial<Record<MemberRoute, string>> = {
  RESOLVED:         'No open items — this member is fully resolved.',
  RESOLVED_AT_BASE: 'No open items — member resolved at base sum.',
  REJECTED:         'No pending items — member was declined by underwriting.',
  FAILED:           'No pending items — member has failed terminally.',
};

function OpenItemsPanel({ member, proposalId }: { member: CockpitMember; proposalId: string }) {
  const reqTabHref = `/policy/proposals/${proposalId}/members/${member.memberRef}?tab=requirements`;

  // No open items
  if (member.openItemsCount === 0) {
    const msg = OPEN_ITEM_POSITIVE_MSG[member.route] ?? 'No open items.';
    return (
      <PanelCard title="Open Items">
        <div className="flex items-start gap-2.5 py-3">
          <CheckCircle2 className="size-4 text-green-500 mt-0.5 shrink-0" />
          <p className="text-xs text-muted-foreground leading-snug">{msg}</p>
        </div>
      </PanelCard>
    );
  }

  // Has open items
  const items = member.openItems ?? [];

  return (
    <PanelCard title={`Open Items (${member.openItemsCount})`}>
      {items.length > 0 ? (
        <div className="py-1.5 flex flex-col gap-1">
          {items.map((item) => (
            <Link
              key={item.id}
              href={reqTabHref}
              className="flex items-start gap-2 px-2 py-1.5 rounded-md hover:bg-muted/50 transition-colors group"
            >
              <span className="text-[10px] font-semibold text-muted-foreground bg-muted border border-border px-1 py-0.5 rounded shrink-0 mt-0.5 group-hover:border-primary/30">
                {ITEM_TYPE_LABELS[item.type] ?? item.type}
              </span>
              <span className="text-xs text-foreground leading-snug">{item.label}</span>
            </Link>
          ))}
        </div>
      ) : (
        // openItemsCount > 0 but openItems array not seeded — show count + link
        <div className="py-2">
          <Link href={reqTabHref} className="flex items-center gap-1.5 text-xs text-primary hover:underline">
            View {member.openItemsCount} open requirement{member.openItemsCount !== 1 ? 's' : ''} →
          </Link>
        </div>
      )}
    </PanelCard>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function MemberCockpitTab({
  member,
  proposalId,
}: {
  member: CockpitMember;
  proposalId: string;
}) {
  return (
    <div className="p-5 flex flex-col gap-4 max-w-[820px] mx-auto">
      {/* Row 1: Identity — full width */}
      <IdentityPanel member={member} />

      {/* Row 2: Plan & Classification | Premium */}
      <div className="grid grid-cols-2 gap-4">
        <PlanPanel    member={member} />
        <PremiumPanel member={member} />
      </div>

      {/* Row 3: Resolution Status | Open Items */}
      <div className="grid grid-cols-2 gap-4">
        <ResolutionPanel member={member} proposalId={proposalId} />
        <OpenItemsPanel  member={member} proposalId={proposalId} />
      </div>
    </div>
  );
}
