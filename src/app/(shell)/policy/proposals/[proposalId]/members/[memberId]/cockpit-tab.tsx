'use client';

import Link from 'next/link';
import { CheckCircle2, AlertCircle, AlertTriangle, MapPin, Briefcase, CalendarDays, Mail, IndianRupee, Tag, GraduationCap } from 'lucide-react';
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
  ELIGIBLE:    { label: 'Eligible',    cls: 'bg-success-subtle text-success-emphasis border-success-border' },
  INELIGIBLE:  { label: 'Ineligible',  cls: 'bg-destructive-subtle   text-destructive-emphasis   border-destructive-border'   },
  CONDITIONAL: { label: 'Conditional', cls: 'bg-warning-subtle text-warning-emphasis border-warning-border' },
};

const CLASSIFICATION_CFG: Record<string, { label: string; cls: string }> = {
  STP:  { label: 'STP — Straight-Through Processing', cls: 'bg-muted text-muted-foreground border-border' },
  NSTP: { label: 'NSTP — Requires Manual Review',    cls: 'bg-warning-subtle text-warning-emphasis border-warning-border' },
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
        <h4 className="text-caption-sm font-semibold text-muted-foreground uppercase tracking-wider">{title}</h4>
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
    <div className="flex items-center justify-between py-1.5 text-body-sm gap-3">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={cn(
        'font-medium text-foreground text-right truncate max-w-[60%]',
        mono && 'font-mono text-caption',
      )}>
        {value ?? '—'}
      </span>
    </div>
  );
}

// ─── Panel 1: Identity card ───────────────────────────────────────────────────

function IdentityPanel({ member }: { member: CockpitMember }) {
  const initials = member.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase();
  const catCls = member.memberCategory === 'ACTIVE'     ? 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border' :
                 member.memberCategory === 'RETIRED'    ? 'bg-sky-50 text-sky-700 border-sky-200' :
                 member.memberCategory === 'CONTINGENT' ? 'bg-warning-subtle text-warning-emphasis border-warning-border' :
                 'bg-muted text-muted-foreground border-border';
  const catLabel = member.memberCategory ? CATEGORY_LABELS[member.memberCategory] : null;
  const eligCfg  = member.eligibilityStatus ? ELIGIBILITY_CFG[member.eligibilityStatus] : null;
  const clsCfg   = CLASSIFICATION_CFG[member.classification];
  const basePremium  = member.basePremium  ?? 0;
  const excessPremium = member.excessPremium ?? 0;
  const totalPremium = basePremium + excessPremium;

  return (
    <div className="rounded-2xl overflow-hidden border border-border/40 shadow-sm bg-card">

      {/* ── Identity header — name, age, gender primary ────────────────── */}
      <div className="px-5 pt-5 pb-4 border-b border-border/20">
        <div className="flex items-start gap-3">
          <div className="size-9 rounded-lg bg-foreground/[0.07] flex items-center justify-center shrink-0 ring-1 ring-border/50 mt-0.5">
            <span className="text-body-sm font-bold text-foreground/60">{initials}</span>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-foreground font-bold text-body-lg leading-tight truncate">{member.name}</h3>
            <p className="text-body-sm text-muted-foreground mt-0.5">
              {member.age} yrs · {GENDER_LABELS[member.gender]}
            </p>
          </div>
          {catLabel && (
            <span className={cn('text-caption-sm font-medium px-1.5 py-0.5 rounded border shrink-0 mt-0.5', catCls)}>{catLabel}</span>
          )}
        </div>

        {/* Secondary personal strip — very muted, small */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-mono text-caption-sm text-muted-foreground/60">{member.memberRef}</span>
          {member.relationship && <span className="text-caption-sm text-muted-foreground/50">{RELATIONSHIP_LABELS[member.relationship]}</span>}
          {member.dob && <span className="font-mono text-caption-sm text-muted-foreground/40">b. {fmtDate(member.dob)}</span>}
          {(member.occupation || member.location) && (
            <span className="text-caption-sm text-muted-foreground/50 truncate">
              {[member.occupation, member.location].filter(Boolean).join(' · ')}
            </span>
          )}
        </div>
      </div>

      {/* ── Coverage — primary focus ────────────────────────────────────── */}
      <div className="px-5 pt-4 pb-5">
        {/* Plan name + classification */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <p className="text-micro font-semibold uppercase tracking-[0.15em] text-muted-foreground/50 mb-1">Plan</p>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-caption-sm bg-muted border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">{member.planCode}</span>
              <span className="text-body font-semibold text-foreground">{member.planLabel}</span>
            </div>
          </div>
          {/* Premium — largest number on the card */}
          {totalPremium > 0 && (
            <div className="text-right shrink-0">
              <p className="text-micro font-semibold uppercase tracking-[0.15em] text-muted-foreground/50 mb-1">Annual Premium</p>
              <p className="text-heading font-bold text-foreground leading-none">{fmtINR(totalPremium)}</p>
              {excessPremium > 0 && (
                <p className="text-caption-sm text-muted-foreground/60 mt-0.5">
                  {fmtINR(basePremium)} base + {fmtINR(excessPremium)} loading
                </p>
              )}
            </div>
          )}
        </div>

        {/* Cover amounts if available */}
        {(member.baseCover != null || member.requestedCover != null) && (
          <div className="flex gap-4 mb-3 pb-3 border-b border-border/20">
            {member.baseCover != null && (
              <div>
                <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground/50">Base Cover</p>
                <p className="text-body-sm font-semibold text-foreground mt-0.5">{fmtINR(member.baseCover)}</p>
              </div>
            )}
            {member.excessCover != null && member.excessCover > 0 && (
              <div>
                <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground/50">Excess Cover</p>
                <p className="text-body-sm font-semibold text-foreground mt-0.5">{fmtINR(member.excessCover)}</p>
              </div>
            )}
            {member.requestedCover != null && member.baseCover == null && (
              <div>
                <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground/50">Sum Assured</p>
                <p className="text-body-sm font-semibold text-foreground mt-0.5">{fmtINR(member.requestedCover)}</p>
              </div>
            )}
          </div>
        )}

        {/* Status badges + supporting facts */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={cn('text-caption-sm font-medium px-1.5 py-0.5 rounded border', clsCfg.cls)}>
              {member.classification === 'STP' ? 'STP' : 'NSTP'}
            </span>
            {eligCfg && (
              <span className={cn('text-caption-sm font-medium px-1.5 py-0.5 rounded border', eligCfg.cls)}>
                {eligCfg.label}
              </span>
            )}
          </div>
          {/* Class + salary as fine print */}
          <div className="text-right">
            {member.memberClass && (
              <span className="text-caption-sm text-muted-foreground/60">{member.memberClass}</span>
            )}
            {member.salaryRelevant && member.salary != null && (
              <span className="text-caption-sm text-muted-foreground/50 ml-2">{fmtINR(member.salary)} p.a.</span>
            )}
          </div>
        </div>
      </div>
    </div>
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
      <div className="flex items-center justify-between py-1.5 text-body-sm gap-3">
        <span className="text-muted-foreground shrink-0">Classification</span>
        <span className={cn('text-caption font-medium px-1.5 py-0.5 rounded border', clsCfg.cls)}>
          {clsCfg.label}
        </span>
      </div>

      {/* Eligibility */}
      {eligCfg && (
        <>
          <div className="flex items-center justify-between py-1.5 text-body-sm gap-3">
            <span className="text-muted-foreground shrink-0">Eligibility</span>
            <span className={cn('text-caption font-medium px-1.5 py-0.5 rounded border', eligCfg.cls)}>
              {eligCfg.label}
            </span>
          </div>

          {/* Reason codes — only shown when not ELIGIBLE */}
          {member.eligibilityStatus !== 'ELIGIBLE' && member.eligibilityReasonCodes && member.eligibilityReasonCodes.length > 0 && (
            <div className="py-2 flex flex-col gap-1">
              <span className="text-caption-sm text-muted-foreground uppercase tracking-wide font-semibold">Reason codes</span>
              <div className="flex flex-wrap gap-1 mt-0.5">
                {member.eligibilityReasonCodes.map(code => (
                  <span key={code} className="text-caption-sm font-mono bg-muted px-1.5 py-0.5 rounded border border-border text-muted-foreground">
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
    <span className="text-muted-foreground italic text-caption">Not yet priced</span>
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
            <div className="flex items-center justify-between py-1.5 text-body-sm gap-3 text-muted-foreground">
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
        <span className="text-body-sm text-muted-foreground ml-1">
          {used} of {max} repair attempt{max !== 1 ? 's' : ''} used
        </span>
      </div>

      {isLastAttempt && (
        <div className="flex items-start gap-1.5 rounded-md bg-warning-subtle border border-warning-border px-2.5 py-2">
          <AlertTriangle className="size-3 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-caption text-amber-800 font-medium leading-snug">
            Last attempt remaining — member fails terminally if this round does not resolve.
          </p>
        </div>
      )}

      {isExhausted && (
        <div className="flex items-start gap-1.5 rounded-md bg-destructive-subtle border border-destructive-border px-2.5 py-2">
          <AlertCircle className="size-3 text-red-600 mt-0.5 shrink-0" />
          <p className="text-caption text-red-800 font-medium leading-snug">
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
      <div className="flex items-start justify-between py-1.5 text-body-sm gap-3">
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
          <p className="text-body-sm text-muted-foreground leading-snug">{msg}</p>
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
              <span className="text-caption-sm font-semibold text-muted-foreground bg-muted border border-border px-1 py-0.5 rounded shrink-0 mt-0.5 group-hover:border-primary/30">
                {ITEM_TYPE_LABELS[item.type] ?? item.type}
              </span>
              <span className="text-body-sm text-foreground leading-snug">{item.label}</span>
            </Link>
          ))}
        </div>
      ) : (
        // openItemsCount > 0 but openItems array not seeded — show count + link
        <div className="py-2">
          <Link href={reqTabHref} className="flex items-center gap-1.5 text-body-sm text-primary hover:underline">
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
    <div className="p-5 flex flex-col gap-4 ">
      {/* Row 1: Identity (includes plan + premium) — full width */}
      <IdentityPanel member={member} />

      {/* Row 2: Resolution Status | Open Items */}
      <div className="grid grid-cols-2 gap-4">
        <ResolutionPanel member={member} proposalId={proposalId} />
        <OpenItemsPanel  member={member} proposalId={proposalId} />
      </div>
    </div>
  );
}
