'use client';

import { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronLeft, ChevronRight, ChevronDown, Check, AlertTriangle, Plus, Trash2, Lock,
  Info, Loader2, Banknote, TrendingUp, LayoutList, TrendingDown, Minus,
  User, Users, Home, Zap, FileCheck, Activity, Phone,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { RfqBundleProvider, useRfqBundle } from '@/context/RfqBundleContext';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  SumAssuredBasis, CoverPattern, LivesCovered, FclPattern,
  VersionStatus, PlanHandoffStatus,
} from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PRODUCT_CATALOG, RATE_CARDS } from '@/lib/constants';
import { PLAN_VARIANTS, PLAN_RIDERS, productNameFor, variantLabelFor, riderDef } from '@/lib/data/gtl-products';
import { SiRuleBuilder, describeSiRule, emptySiRule } from '@/components/rules/SiRuleBuilder';
import type { SiRule } from '@/components/rules/SiRuleBuilder';
import { useQuoteSetupState } from '../../quote-status-stores';
import { usePlanWizardVersion } from '@/stores/planWizardVersionStore';
import { useBreadcrumbStore } from '@/stores/breadcrumbStore';

// ─── Constants ────────────────────────────────────────────────────────────────

const BENEFIT_OPTIONS = [
  'Death Benefit', 'Accidental Death Rider', 'Critical Illness Rider',
  'Terminal Illness Benefit', 'Total & Permanent Disability', 'Waiver of Premium',
];
const EMPLOYMENT_TYPES = ['PERMANENT', 'CONTRACT', 'PROBATION', 'PART_TIME'];
const UW_METHODS = [
  { value: 'STP',          icon: Zap,       label: 'STP',          desc: 'Straight-through — no medical evidence' },
  { value: 'NSTP',         icon: FileCheck, label: 'NSTP',         desc: 'Non-STP — evidence of insurability required' },
  { value: 'FULL_MEDICAL', icon: Activity,  label: 'Full Medical', desc: 'Full medical underwriting per member' },
  { value: 'TELE_UW',      icon: Phone,     label: 'Tele-UW',      desc: 'Telephonic underwriting for eligible' },
] as const;
const EVIDENCE_PACKS = [
  { value: 'WITHIN_FCL_MINIMAL', label: 'Within FCL — Minimal', sub: 'Lives within FCL; no EOI required' },
  { value: 'STANDARD_EOI',       label: 'Standard EOI',          sub: 'Evidence of insurability form' },
  { value: 'EXTENDED_EOI',       label: 'Extended EOI',          sub: 'Extended questionnaire + GP report' },
  { value: 'JUMBO',              label: 'Jumbo',                  sub: 'Full medical + financial underwriting' },
];
const STEPS = [
  { key: 'riders',      label: 'Product & Variant' },
  { key: 'benefits',    label: 'Benefits & Exclusions' },
  { key: 'eligibility', label: 'Member Eligibility' },
  { key: 'sa',          label: 'Sum Assured' },
  { key: 'fcl',         label: 'Free Cover Limit' },
  { key: 'pricing',     label: 'Pricing' },
  { key: 'deviations',  label: 'Deviation' },
] as const;
type StepKey = (typeof STEPS)[number]['key'];

// ─── State ────────────────────────────────────────────────────────────────────

interface GradeSARow {
  grade: string;
  lives: number;
  avgSalary: number;
  basis: 'FLAT' | 'MULTIPLE';
  value: string;
}

const FALLBACK_GRADES: GradeSARow[] = [
  { grade: 'STAFF',    lives: 380, avgSalary: 450000,  basis: 'MULTIPLE', value: '3' },
  { grade: 'SENIOR',   lives: 240, avgSalary: 800000,  basis: 'MULTIPLE', value: '3' },
  { grade: 'MANAGER',  lives: 220, avgSalary: 1500000, basis: 'MULTIPLE', value: '3' },
  { grade: 'DIRECTOR', lives: 116, avgSalary: 3000000, basis: 'MULTIPLE', value: '3' },
];

const GRADED_SA_METHODS = ['GRADED', 'SALARY_MULTIPLE_GRADED', 'COMBINATION'];

/**
 * Rate cards carry the base cover rows plus a per-card rider tariff. Rider rows
 * are NOT part of `base` — the rate table appends only the riders the plan has
 * actually selected in step 1, so the card always reflects the real cover.
 */
const RATE_CARD_DETAILS: Record<string, {
  subtitle: string;
  base: { component: string; type: string; rate: number }[];
  riderRates: Record<string, number>;
}> = {
  'RC-STD-2026': {
    subtitle: 'Salary multiple up to 5× · FCL cap ₹50 L · up to 10,000 lives',
    base: [
      { component: 'Death Benefit (Lump Sum)',     type: 'Base product',     rate: 1.25 },
      { component: 'Terminal Illness',             type: 'Included benefit', rate: 0.05 },
    ],
    riderRates: { ADR: 0.15, ADPTD: 0.22, CI: 0.45, TPD: 0.18, WP: 0.08 },
  },
  'RC-EXP-2026': {
    subtitle: 'Salary multiple up to 4× · FCL cap ₹75 L · up to 5,000 lives',
    base: [
      { component: 'Death Benefit (Lump Sum)',     type: 'Base product',     rate: 1.10 },
      { component: 'Terminal Illness',             type: 'Included benefit', rate: 0.05 },
    ],
    riderRates: { ADR: 0.15, ADPTD: 0.22, CI: 0.45, TPD: 0.18, WP: 0.08 },
  },
  'RC-PREF-2026': {
    subtitle: 'Salary multiple up to 3× · FCL cap ₹1 Cr · up to 2,000 lives',
    base: [
      { component: 'Death Benefit (Lump Sum)',     type: 'Base product',     rate: 0.95 },
      { component: 'Terminal Illness',             type: 'Included benefit', rate: 0.04 },
    ],
    riderRates: { ADR: 0.12, ADPTD: 0.18, CI: 0.38, TPD: 0.15, WP: 0.06 },
  },
};

/** Per-mille rate for a rider under a given card, falling back to its filed rate. */
function riderRateFor(cardRef: string, code: string): number {
  return RATE_CARD_DETAILS[cardRef]?.riderRates[code] ?? riderDef(code)?.rate ?? 0;
}

/**
 * Rate-table rows for a plan: the card's base cover plus one row per selected
 * rider. Blended rate is the sum, which is what the plan is actually priced at.
 */
function buildRateRows(cardRef: string, selectedRiders: readonly string[]) {
  const details = RATE_CARD_DETAILS[cardRef];
  if (!details) return { rows: [], blended: 0 };
  const riderRows = PLAN_RIDERS
    .filter((r) => selectedRiders.includes(r.code))
    .map((r) => ({ component: r.label, type: 'Rider · add-on', rate: riderRateFor(cardRef, r.code) }));
  const rows = [...details.base, ...riderRows];
  const blended = Math.round(rows.reduce((sum, r) => sum + r.rate, 0) * 100) / 100;
  return { rows, blended };
}

function fmtAmount(n: number): string {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

interface WizardState {
  planNumber: string; planName: string; productCode: string;
  effectiveFrom: string; effectiveTo: string; subsidiaryScope: string;
  coverPattern: CoverPattern; sumAssuredBasis: SumAssuredBasis;
  flatSi: string; salaryMultiple: string; benefits: string[];
  minEntryAge: string; maxEntryAge: string; cessationAge: string;
  livesCovered: LivesCovered; employmentTypes: string[];
  uwMethod: string; fclInherited: boolean; fclPattern: FclPattern;
  evidencePack: string; rateCardRef: string;
  // SA & FCL
  saAllocationMethod: string;
  /** How sum assured is derived — fixed, census column, formula or grid. */
  siRule: SiRule;
  fclAllocationMethod: string;
  flatFclAmount: string;
  requestFclDeviation: boolean;
  customFclAmount: string;
  fclDeviationReason: string;
  // Benefits & Exclusions
  terminalIllnessBenefit: boolean;
  waivePreExisting: boolean;
  preExistingWaiverScope: string;
  preExistingWaiverReason: string;
  // Product & Variant
  variantId: string;
  // Riders
  selectedRiders: string[];
}
interface Deviation { id: string; scope: string; what: string; baseline: string; negotiated: string; reason: string; }

const INITIAL: WizardState = {
  planNumber: '', planName: '', productCode: 'GTL-EMP-001',
  effectiveFrom: '', effectiveTo: '', subsidiaryScope: 'WHOLE_GROUP',
  coverPattern: CoverPattern.LEVEL, sumAssuredBasis: SumAssuredBasis.FLAT,
  flatSi: '', salaryMultiple: '3', benefits: ['Death Benefit'],
  minEntryAge: '18', maxEntryAge: '65', cessationAge: '70',
  livesCovered: LivesCovered.MEMBER_ONLY, employmentTypes: ['PERMANENT'],
  uwMethod: 'STP', fclInherited: true, fclPattern: FclPattern.OVERALL,
  evidencePack: 'WITHIN_FCL_MINIMAL', rateCardRef: '',
  saAllocationMethod: 'FLAT', siRule: emptySiRule(), fclAllocationMethod: 'FLAT',
  flatFclAmount: '5000000', requestFclDeviation: false,
  customFclAmount: '', fclDeviationReason: '',
  terminalIllnessBenefit: true, waivePreExisting: false,
  preExistingWaiverScope: 'ALL_MEMBERS', preExistingWaiverReason: '',
  variantId: '', selectedRiders: [],
};

/**
 * Prefill for "start from template" in the wizard. Each entry covers every step
 * the wizard walks — product/variant, benefits, eligibility, SA and FCL — so a
 * templated plan opens complete rather than half-empty.
 */
const WIZARD_TEMPLATES: Record<string, Partial<WizardState>> = {
  GTL_GRADE_SLAB: {
    planName: 'Grade Slab Cover',
    productCode: 'GTL-EMP-001',
    variantId: 'VARIANT_1',
    selectedRiders: [],
    sumAssuredBasis: SumAssuredBasis.GRADE_SLAB,
    coverPattern: CoverPattern.LEVEL,
    benefits: ['Death Benefit'],
    terminalIllnessBenefit: false,
    minEntryAge: '18', maxEntryAge: '65', cessationAge: '70',
    livesCovered: LivesCovered.MEMBER_ONLY,
    employmentTypes: ['PERMANENT'],
    uwMethod: 'STP',
    evidencePack: 'WITHIN_FCL_MINIMAL',
    saAllocationMethod: 'GRADED',
    fclInherited: false,
    fclPattern: FclPattern.OVERALL,
    fclAllocationMethod: 'FLAT',
    flatFclAmount: '5000000',
  },
  GTL_SALARY_MULT: {
    planName: 'Salary Multiple',
    productCode: 'GTL-EMP-001',
    variantId: 'VARIANT_2',
    selectedRiders: ['ADR'],
    sumAssuredBasis: SumAssuredBasis.SALARY_MULTIPLE,
    coverPattern: CoverPattern.LEVEL,
    salaryMultiple: '3',
    benefits: ['Death Benefit'],
    terminalIllnessBenefit: true,
    minEntryAge: '18', maxEntryAge: '65', cessationAge: '70',
    livesCovered: LivesCovered.MEMBER_ONLY,
    employmentTypes: ['PERMANENT'],
    uwMethod: 'STP',
    evidencePack: 'WITHIN_FCL_MINIMAL',
    saAllocationMethod: 'FLAT',
    fclInherited: false,
    fclPattern: FclPattern.OVERALL,
    fclAllocationMethod: 'FLAT',
    flatFclAmount: '5000000',
  },
  GTL_FLAT: {
    planName: 'Flat Cover',
    productCode: 'GTL-EMP-001',
    variantId: 'VARIANT_1',
    selectedRiders: [],
    sumAssuredBasis: SumAssuredBasis.FLAT,
    coverPattern: CoverPattern.LEVEL,
    flatSi: '500000',
    benefits: ['Death Benefit'],
    terminalIllnessBenefit: false,
    minEntryAge: '18', maxEntryAge: '65', cessationAge: '70',
    livesCovered: LivesCovered.MEMBER_ONLY,
    employmentTypes: ['PERMANENT'],
    uwMethod: 'STP',
    evidencePack: 'WITHIN_FCL_MINIMAL',
    saAllocationMethod: 'FLAT',
    fclInherited: false,
    fclPattern: FclPattern.OVERALL,
    fclAllocationMethod: 'FLAT',
    flatFclAmount: '5000000',
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs font-medium">{label}{required && <span className="text-destructive ml-0.5">*</span>}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-[10px] font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function DeviationStep({ devs, setDevs }: { devs: Deviation[]; setDevs: React.Dispatch<React.SetStateAction<Deviation[]>> }) {
  const WHAT_OPTIONS = [
    { value: 'eligibility', label: 'Eligibility override (age band / lives / group size)' },
    { value: 'benefit',     label: 'Benefit — include / restore' },
    { value: 'exclusion',   label: 'Exclusion — add / waive' },
    { value: 'clause',      label: 'Clause — custom wording' },
    { value: 'sa-cap',      label: 'Sum-assured cap' },
    { value: 'waiting',     label: 'Waiting period' },
    { value: 'pricing',     label: 'Pricing / loading' },
    { value: 'other',       label: 'Other' },
  ];
  const SUB_OPTIONS: Record<string, { value: string; label: string }[]> = {
    eligibility: [
      { value: 'max-entry-age', label: 'Max entry age' },
      { value: 'min-entry-age', label: 'Min entry age' },
      { value: 'max-exit-age',  label: 'Max exit age' },
      { value: 'group-size',    label: 'Minimum group size' },
      { value: 'aaw',           label: 'Actively-at-work' },
    ],
    benefit:  [{ value: 'include', label: 'Include benefit' }, { value: 'restore', label: 'Restore benefit' }],
    exclusion:[{ value: 'add',     label: 'Add exclusion' },   { value: 'waive',   label: 'Waive exclusion' }],
    pricing:  [{ value: 'loading', label: 'Loading rate' },    { value: 'discount', label: 'Discount rate' }],
    waiting:  [{ value: 'wait-first', label: 'First 30 days waiting' }, { value: 'wait-specific', label: 'Specific illness waiting' }],
    'sa-cap': [{ value: 'overall-cap', label: 'Overall SA cap' }, { value: 'per-member-cap', label: 'Per-member cap' }],
    clause:   [{ value: 'custom-wording', label: 'Custom wording' }, { value: 'carve-out', label: 'Carve-out clause' }],
    other:    [{ value: 'other-misc', label: 'Miscellaneous' }],
  };

  const BASELINES: Record<string, string> = {
    'max-entry-age':   '65 years',
    'min-entry-age':   '18 years',
    'max-exit-age':    '70 years',
    'group-size':      '50 lives',
    'aaw':             'Required',
    'include':         'Not included',
    'restore':         'Excluded',
    'add':             'Not applied',
    'waive':           'Applied (24 months)',
    'loading':         'Standard rate',
    'discount':        '0%',
    'wait-first':      '30 days',
    'wait-specific':   'Disease-specific',
    'overall-cap':     'No cap',
    'per-member-cap':  'No cap',
    'custom-wording':  'Standard wording',
    'carve-out':       'None',
    'other-misc':      '—',
  };

  const NEGOTIATED_HINTS: Record<string, string> = {
    'max-entry-age':   'e.g. 70 years',
    'min-entry-age':   'e.g. 15 years',
    'max-exit-age':    'e.g. 75 years',
    'group-size':      'e.g. 25 lives',
    'aaw':             'e.g. Waived for all',
    'include':         'e.g. Terminal Illness Benefit',
    'restore':         'e.g. Critical Illness',
    'add':             'e.g. Named exclusion clause',
    'waive':           'e.g. Waive pre-existing conditions',
    'loading':         'e.g. 1.25 per mille',
    'discount':        'e.g. 10%',
    'wait-first':      'e.g. 0 days / Waived',
    'wait-specific':   'e.g. Waived for all members',
    'overall-cap':     'e.g. ₹2 Cr',
    'per-member-cap':  'e.g. ₹50 L',
    'custom-wording':  'Describe the new wording',
    'carve-out':       'Describe the carve-out',
    'other-misc':      'Describe the deviation',
  };

  const [scope, setScope]       = useState<'WHOLE_PLAN' | 'SPECIFIC'>('WHOLE_PLAN');
  const [what, setWhat]         = useState('eligibility');
  const [subWhat, setSubWhat]   = useState('max-entry-age');
  const [negotiated, setNegotiated] = useState('');
  const [reason, setReason]     = useState('');

  const subOpts = SUB_OPTIONS[what] ?? [];
  const baseline = BASELINES[subWhat] ?? '—';
  const negotiatedHint = NEGOTIATED_HINTS[subWhat] ?? 'e.g. 70 years / Include / ₹75,00,000';
  const canAdd = !!negotiated.trim() && !!reason.trim();

  function addDev() {
    if (!canAdd) return;
    const whatLabel = WHAT_OPTIONS.find(o => o.value === what)?.label ?? what;
    const subLabel  = subOpts.find(o => o.value === subWhat)?.label ?? '';
    setDevs((ds) => [...ds, {
      id: Math.random().toString(36).slice(2, 9),
      scope: scope === 'WHOLE_PLAN' ? 'WHOLE_PLAN' : 'MEMBERS',
      what: subLabel ? `${whatLabel} › ${subLabel}` : whatLabel,
      baseline,
      negotiated,
      reason,
    }]);
    setNegotiated('');
    setReason('');
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Raise form */}
      <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4">
        <div>
          <p className="text-sm font-semibold mb-1">Raise a deviation</p>
          <p className="text-[11.5px] text-muted-foreground">Structure the ask so UW / Actuary can decide fast. Baseline pulls from the current plan; you fill in what you&apos;d like negotiated.</p>
        </div>

        {/* 1. Scope */}
        <div>
          <p className="text-[10.5px] uppercase font-semibold text-muted-foreground mb-1.5">1 · Who does it apply to?</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setScope('WHOLE_PLAN')}
              className={cn('h-9 rounded-xl border-2 text-xs font-medium transition-colors', scope === 'WHOLE_PLAN' ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted/30')}>
              Whole plan
            </button>
            <button type="button" onClick={() => setScope('SPECIFIC')}
              className={cn('h-9 rounded-xl border-2 text-xs font-medium transition-colors', scope === 'SPECIFIC' ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted/30')}>
              Specific member(s)
            </button>
          </div>
        </div>

        {/* 2. What */}
        <div>
          <p className="text-[10.5px] uppercase font-semibold text-muted-foreground mb-1.5">2 · What is being deviated?</p>
          <div className="grid grid-cols-2 gap-2">
            <Select value={what} onValueChange={(v) => { setWhat(v); setSubWhat(SUB_OPTIONS[v]?.[0]?.value ?? ''); }}>
              <SelectTrigger className="h-9 rounded-xl text-xs w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {WHAT_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {subOpts.length > 0 && (
              <Select value={subWhat} onValueChange={setSubWhat}>
                <SelectTrigger className="h-9 rounded-xl text-xs w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {subOpts.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {/* 3. Baseline → Negotiated */}
        <div>
          <p className="text-[10.5px] uppercase font-semibold text-muted-foreground mb-1.5">3 · Baseline → Negotiated</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border bg-muted/20 px-3 py-2">
              <p className="text-[10px] uppercase text-muted-foreground mb-0.5">Baseline</p>
              <p className="text-sm font-semibold">{baseline}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-muted-foreground mb-0.5">Negotiated value</p>
              <Input value={negotiated} onChange={(e) => setNegotiated(e.target.value)}
                placeholder={negotiatedHint} className="h-9 text-xs w-full" />
            </div>
          </div>
        </div>

        {/* Reason */}
        <div>
          <p className="text-[10.5px] uppercase font-semibold text-muted-foreground mb-1">Reason (goes to underwriter)</p>
          <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="Why this exception is warranted…"
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring resize-none" />
        </div>

        <div className="flex items-center justify-between border-t border-border/40 pt-3">
          <button type="button" className="text-[11.5px] font-medium text-primary hover:underline">
            Not in the list? Raise as a comment
          </button>
          <Button size="sm" disabled={!canAdd} onClick={addDev} className="gap-1.5">
            <Plus className="size-3.5" /> Raise deviation
          </Button>
        </div>
      </div>

      {/* Raised list */}
      {devs.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold mb-3">Raised ({devs.length})</p>
          <div className="rounded-xl border border-border divide-y divide-border/40">
            {devs.map((dev) => (
              <div key={dev.id} className="p-3 flex items-start gap-3">
                <span className="text-[9.5px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 shrink-0 mt-0.5">MEDIUM</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold truncate">{dev.scope.replace(/_/g, ' ')} · <span className="font-normal">{dev.what}</span></p>
                  {dev.negotiated && <p className="text-[11px] text-muted-foreground mt-0.5">Negotiated: {dev.negotiated}</p>}
                  <p className="text-[11px] text-muted-foreground italic mt-0.5">{dev.reason}</p>
                </div>
                <button type="button" onClick={() => setDevs((ds) => ds.filter((d) => d.id !== dev.id))}
                  className="p-1 rounded hover:bg-muted text-muted-foreground shrink-0">
                  <Trash2 className="size-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Wizard ───────────────────────────────────────────────────────────────────

function PlanWizardInner({ rfqId }: { rfqId: string }) {
  const { bundle, updateBundle } = useRfqBundle();
  const router = useRouter();
  const searchParams = useSearchParams();

  const planId    = searchParams.get('planId')    ?? undefined;
  const versionId = searchParams.get('versionId') ?? '';
  const templateId = searchParams.get('template')  ?? undefined;
  const isEdit    = !!planId;

  const existingPlan = isEdit && bundle ? bundle.plans.find((p) => p.planId === planId) : undefined;

  // Product is chosen in Quote Setup and shown read-only here. Prefer the live
  // quote-setup store; fall back to the bundle for quotes whose setup tab has
  // not been mounted in this session.
  const quoteSetup = useQuoteSetupState(rfqId);
  const quoteProductCode = quoteSetup?.productName
    || (bundle as (typeof bundle & { productName?: string }))?.productName
    || '';
  const quoteProductName = productNameFor(quoteProductCode);
  // Rider tariffs are card-specific; the pricing step uses this same card.
  const activeRateCardRef = RATE_CARDS[0].ref;

  const [step, setStep] = useState<StepKey>('riders');
  const [visited, setVisited] = useState<number[]>(() => isEdit ? STEPS.map((_, i) => i) : [0]);
  const [ws, setWs] = useState<WizardState>(() => {
    if (existingPlan) {
      return {
        ...INITIAL,
        planNumber: existingPlan.planNumber ?? '', planName: existingPlan.name ?? '',
        productCode: existingPlan.productCode ?? '', variantId: existingPlan.variantId ?? '',
        selectedRiders: (existingPlan.riders ?? []).map((r) => r.code),
        effectiveFrom: existingPlan.effectiveFrom ?? '',
        effectiveTo: existingPlan.effectiveTo ?? '', subsidiaryScope: existingPlan.subsidiaryScope ?? 'WHOLE_GROUP',
        coverPattern: existingPlan.coverPattern, sumAssuredBasis: existingPlan.sumAssuredBasis,
        flatSi: String(existingPlan.flatSi ?? ''), salaryMultiple: String(existingPlan.salaryMultiple ?? '3'),
        benefits: [...existingPlan.benefits], minEntryAge: String(existingPlan.minEntryAge ?? '18'),
        maxEntryAge: String(existingPlan.maxEntryAge ?? '60'), cessationAge: String(existingPlan.cessationAge ?? '65'),
        livesCovered: existingPlan.livesCovered ?? LivesCovered.MEMBER_ONLY,
        employmentTypes: existingPlan.allowedEmploymentTypes ?? ['PERMANENT'],
        uwMethod: existingPlan.uwMethod ?? 'STP', fclInherited: existingPlan.fclInherited ?? true,
        fclPattern: existingPlan.fclPatternOverride ?? FclPattern.OVERALL,
        evidencePack: existingPlan.evidencePack ?? 'WITHIN_FCL_MINIMAL', rateCardRef: existingPlan.rateCardRef ?? '',
        flatFclAmount: String(existingPlan.flatFclAmount ?? INITIAL.flatFclAmount),
        terminalIllnessBenefit: existingPlan.terminalIllnessBenefit ?? INITIAL.terminalIllnessBenefit,
      };
    }
    const prefill = templateId ? (WIZARD_TEMPLATES[templateId] ?? {}) : {};
    return { ...INITIAL, ...prefill };
  });
  const [devs, setDevs] = useState<Deviation[]>([]);
  const [gradeRows, setGradeRows] = useState<GradeSARow[]>(FALLBACK_GRADES);
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const sourceGrades = bundle?.headcountData?.grades;
    if (!sourceGrades?.length) return;
    setGradeRows(sourceGrades.map((g) => ({
      grade: g.grade, lives: g.lives, avgSalary: g.avgSalary ?? 0,
      basis: 'MULTIPLE' as const, value: '3',
    })));
  }, [bundle]);

  if (!bundle) return null;

  const activeVersion = bundle.quoteVersions?.find((v) => v.id === versionId);

  // ── Breadcrumb: Policy > Quotes > Quote > Version > New Plan ──
  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const setHref  = useBreadcrumbStore((s) => s.setHref);
  const clearHref = useBreadcrumbStore((s) => s.clearHref);

  useEffect(() => {
    setLabel(rfqId, `${rfqId.toUpperCase()} · ${bundle.employerName}`);
    if (activeVersion) {
      setLabel('plans', `V${activeVersion.versionNo} · ${activeVersion.name}`);
      setHref('plans', `/policy/quotes/${rfqId}/${versionId}`);
    }
    setLabel('new', isEdit ? 'Edit Plan' : 'New Plan');
    return () => {
      clearHref('plans');
      setLabel('plans', '');
      setLabel('new', '');
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rfqId, versionId, activeVersion?.id, bundle.employerName]);

  const isFrozen = activeVersion?.status === VersionStatus.FROZEN;
  const activeSubsidiaries = (bundle.subsidiaries ?? []).filter((s: import('@/lib/types').Subsidiary) => s.status === 'ACTIVE');
  const appetite = bundle.mphAppetite;

  const upd = <K extends keyof WizardState>(key: K) => (val: WizardState[K]) =>
    setWs((s) => ({ ...s, [key]: val }));

  function patchGradeRow(i: number, p: Partial<GradeSARow>) {
    setGradeRows((rows) => rows.map((r, j) => j === i ? { ...r, ...p } : r));
  }

  const isGradedSA = GRADED_SA_METHODS.includes(ws.saAllocationMethod);

  const computedGradeTotalSA = isGradedSA
    ? gradeRows.reduce((sum, r) => {
        const val = Number(r.value) || 0;
        return sum + (r.basis === 'MULTIPLE' ? val * r.avgSalary * r.lives : val * r.lives);
      }, 0)
    : 0;

  const currentIdx = STEPS.findIndex((s) => s.key === step);

  function canProceed(from: StepKey): boolean {
    switch (from) {
      case 'riders':      return !!ws.variantId;
      case 'benefits':    return true;
      case 'eligibility': { const min = Number(ws.minEntryAge); const max = Number(ws.maxEntryAge); const ces = Number(ws.cessationAge); return min > 0 && max > min && ces >= max; }
      case 'sa':          return true;
      case 'fcl':         return !!ws.flatFclAmount;
      case 'pricing':     return true;
      case 'deviations':  return true;
    }
  }

  function isStepComplete(idx: number): boolean { return canProceed(STEPS[idx].key as StepKey); }

  function goToStep(key: StepKey) {
    const targetIdx = STEPS.findIndex((s) => s.key === key);
    setVisited((prev) => { const s = new Set(prev); s.add(currentIdx); s.add(targetIdx); return Array.from(s); });
    setStep(key);
  }

  const facts = [!!ws.productCode, !!ws.effectiveFrom && !!ws.effectiveTo, !!ws.sumAssuredBasis, ws.benefits.length > 0, Number(ws.minEntryAge) < Number(ws.maxEntryAge), !!ws.uwMethod, true];
  const completeness = Math.round((facts.filter(Boolean).length / 7) * 100);
  const stepsDone = STEPS.filter((_, i) => isStepComplete(i) && visited.includes(i) && i !== currentIdx).length;
  const allDone   = STEPS.every((_, i) => isStepComplete(i));
  const hasStarted = !!ws.productCode || !!ws.planName || !!ws.effectiveFrom;
  const isLastStep = currentIdx === STEPS.length - 1;
  const backUrl = versionId ? `/policy/quotes/${rfqId}/${versionId}` : `/policy/quotes/${rfqId}`;

  async function handleSave() {
    if (isFrozen) return;
    setSaving(true); setSaveError(null);
    const payload: Partial<import('@/lib/types').Plan> = {
      quoteVersionId: versionId, planNumber: ws.planNumber, name: ws.planName || ws.productCode,
      productCode: ws.productCode, variantId: ws.variantId || undefined,
      effectiveFrom: ws.effectiveFrom, effectiveTo: ws.effectiveTo,
      subsidiaryScope: ws.subsidiaryScope === 'WHOLE_GROUP' ? undefined : ws.subsidiaryScope,
      coverPattern: ws.coverPattern, sumAssuredBasis: ws.sumAssuredBasis,
      flatSi:         ws.sumAssuredBasis === SumAssuredBasis.FLAT            ? Number(ws.flatSi)         : undefined,
      salaryMultiple: ws.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE ? Number(ws.salaryMultiple) : undefined,
      benefits: ws.benefits, excludedClauses: [], minEntryAge: Number(ws.minEntryAge),
      riders: ws.selectedRiders.map((code) => {
        const def = riderDef(code);
        return {
          code,
          label: def?.label ?? code,
          trigger: def?.trigger ?? '',
          funding: 'EMPLOYER_PAID' as const,
          saBasis: ws.sumAssuredBasis,
        };
      }),
      maxEntryAge: Number(ws.maxEntryAge), cessationAge: Number(ws.cessationAge),
      livesCovered: ws.livesCovered, allowedEmploymentTypes: ws.employmentTypes,
      uwMethod: ws.uwMethod as import('@/lib/types').Plan['uwMethod'],
      fclInherited: ws.fclInherited, fclPatternOverride: ws.fclInherited ? undefined : ws.fclPattern,
      evidencePack: ws.evidencePack as import('@/lib/types').Plan['evidencePack'],
      flatFclAmount: Number(ws.flatFclAmount) || undefined,
      terminalIllnessBenefit: ws.terminalIllnessBenefit,
      rateCardRef: RATE_CARDS[0]?.ref || undefined, handoffStatus: PlanHandoffStatus.DRAFT, completeness,
    };
    try {
      let savedPlanId = planId ?? '';
      if (isEdit && planId) {
        const res = await fetch(`/api/rfqs/${rfqId}/plans/${planId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (!res.ok) throw new Error(await res.text());
        const updated = await res.json();
        updateBundle({ plans: bundle.plans.map((p) => p.planId === planId ? updated : p) });
        savedPlanId = planId;
      } else {
        const res = await fetch(`/api/rfqs/${rfqId}/plans`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (!res.ok) throw new Error(await res.text());
        const created = await res.json();
        updateBundle({ plans: [...bundle.plans, created] });
        savedPlanId = created.planId;
      }
      // Persist deviations raised in the wizard
      if (devs.length > 0) {
        const WHAT_TO_KIND: Record<string, import('@/lib/types').DeviationKind> = {
          eligibility: 'ELIGIBILITY_OVERRIDE' as import('@/lib/types').DeviationKind,
          benefit: 'BENEFIT' as import('@/lib/types').DeviationKind,
          exclusion: 'EXCLUSION' as import('@/lib/types').DeviationKind,
          clause: 'OTHER' as import('@/lib/types').DeviationKind,
          'sa-cap': 'SI_CAP' as import('@/lib/types').DeviationKind,
          waiting: 'WAITING_PERIOD' as import('@/lib/types').DeviationKind,
          pricing: 'PRICING' as import('@/lib/types').DeviationKind,
          other: 'OTHER' as import('@/lib/types').DeviationKind,
        };
        const newDeviations: import('@/lib/types').Deviation[] = devs.map((d) => ({
          id: d.id,
          rfqId,
          planId: savedPlanId,
          scope: d.scope === 'WHOLE_PLAN' ? ('WHOLE_PLAN' as import('@/lib/types').DeviationScope) : ('NAMED_MEMBERS' as import('@/lib/types').DeviationScope),
          kind: WHAT_TO_KIND[d.what] ?? ('OTHER' as import('@/lib/types').DeviationKind),
          itemLabel: d.what,
          baselineValue: d.baseline,
          negotiatedValue: d.negotiated,
          reason: d.reason,
          approvalStage: 'PENDING_UW' as import('@/lib/types').DeviationApprovalStage,
          approvalHistory: [],
          createdBy: 'current-user',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }));
        updateBundle({ deviations: [...(bundle.deviations ?? []), ...newDeviations] });
      }
      router.push(backUrl);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed');
    } finally { setSaving(false); }
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background">
      {/* Header */}
      <div className="shrink-0 border-b border-border/40">
        <PageHeader
          title={isEdit ? 'Edit Plan' : 'New Plan'}
          subtitle={`${bundle.employerName} · ${rfqId.toUpperCase()}`}
          actions={
            <>
              {isFrozen && <span className="text-xs text-muted-foreground flex items-center gap-1.5"><Lock className="size-3" /> Frozen</span>}
              {saveError && <span className="text-xs text-destructive max-w-xs truncate">{saveError}</span>}
              <Button variant="ghost" size="sm" onClick={() => router.push(backUrl)}>Cancel</Button>
              <Button size="sm" disabled={saving || isFrozen} onClick={handleSave} className="gap-1">
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                {isEdit ? 'Save changes' : 'Save plan'}
              </Button>
            </>
          }
        />
      </div>

      {/* 3-col body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left — vertical stepper */}
        <div className="w-52 shrink-0 border-r border-border/40 px-4 py-4 overflow-y-auto overflow-x-hidden">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-foreground">
                Steps ({STEPS.filter((_, i) => isStepComplete(i) && i !== currentIdx && visited.includes(i)).length}/{STEPS.length})
              </h3>
            </div>
            {STEPS.map(({ key, label }, idx) => {
              const isCurrent   = idx === currentIdx;
              const isDone      = isStepComplete(idx) && !isCurrent && visited.includes(idx);
              const isClickable = isDone || isCurrent || visited.includes(idx);
              return (
                <button key={key} type="button" disabled={!isClickable} onClick={() => isClickable && goToStep(key)}
                  className={cn('flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs transition-colors w-full min-w-0',
                    isCurrent ? 'bg-primary/10 text-foreground font-semibold' : isDone ? 'text-foreground hover:bg-muted cursor-pointer' : isClickable ? 'text-muted-foreground hover:bg-muted cursor-pointer' : 'text-muted-foreground/40 cursor-not-allowed')}>
                  <span className={cn('flex size-5 items-center justify-center rounded-full text-[10px] font-bold shrink-0',
                    isCurrent ? 'bg-primary/15 text-foreground' : isDone ? 'bg-primary/20 text-primary' : 'bg-muted/30 text-muted-foreground/40')}>
                    {isDone ? <Check className="size-3" /> : idx + 1}
                  </span>
                  <span className="truncate min-w-0">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center — step content + nav footer */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-4 py-4">
            <h2 className="text-sm font-semibold text-foreground mb-4">{STEPS[currentIdx].label}</h2>

            {/* ── Step: riders (Product & Variant) ──────────────────────── */}
            {step === 'riders' && (
              <div className="flex flex-col gap-4">
                {/* Product details — product is fixed by Quote Setup; pick the filed variant here */}
                <div className="rounded-xl border border-border bg-card p-5">
                  <h3 className="text-sm font-semibold mb-1">Product details</h3>
                  <p className="text-[11px] text-muted-foreground mb-4">
                    Product is carried over from Quote Setup. Choose the filed variant this plan is written on.
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    {/* Full width — filed product names are long and must stay readable */}
                    <div className="col-span-2 flex flex-col gap-1.5">
                      <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Product Name</label>
                      <div className="h-9 flex items-center rounded-md border border-input bg-muted/40 px-3 text-sm text-foreground/80">
                        <span className="truncate" title={quoteProductName || undefined}>
                          {quoteProductName || '— not set in Quote Setup —'}
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">From Quote Setup</p>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Variant <span className="text-destructive">*</span>
                      </label>
                      <Select value={ws.variantId} onValueChange={upd('variantId')}>
                        <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="— select variant —" /></SelectTrigger>
                        <SelectContent>
                          {PLAN_VARIANTS.map((v) => (
                            <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-[10px] text-muted-foreground">
                        {PLAN_VARIANTS.find((v) => v.id === ws.variantId)?.description ?? 'Riders unlock once a variant is chosen'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Riders — only offered once a variant is chosen, since the filed
                    variant determines which add-ons are available. */}
                {ws.variantId && (
                  <div className="rounded-xl border border-border bg-card p-5">
                    <h3 className="text-sm font-semibold mb-1">Riders</h3>
                    <p className="text-[11px] text-muted-foreground mb-4">Optional add-ons priced per mille of Sum Assured.</p>
                    <div className="grid grid-cols-2 gap-2">
                      {PLAN_RIDERS.map((rider) => {
                        const active = ws.selectedRiders.includes(rider.code);
                        const rate = riderRateFor(activeRateCardRef, rider.code);
                        return (
                          <label key={rider.code}
                            className={cn('flex items-start gap-3 rounded-xl border p-3 transition-colors cursor-pointer',
                              active ? 'border-primary/60 bg-primary/5' : 'border-border hover:bg-muted/20')}>
                            <input type="checkbox" checked={active}
                              onChange={(e) => upd('selectedRiders')(e.target.checked ? [...ws.selectedRiders, rider.code] : ws.selectedRiders.filter((r) => r !== rider.code))}
                              className="mt-0.5" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold">{rider.label}</span>
                                <span className="text-[11px] tabular-nums text-muted-foreground shrink-0">{rate.toFixed(2)} per mille</span>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-3">
                      Selected riders are added to the rate card in the Pricing step.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* ── Step: benefits ──────────────────────────────────────────────── */}
            {step === 'benefits' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-border bg-card p-5">
                  <h3 className="text-sm font-semibold mb-4">Benefits · {1 + (ws.terminalIllnessBenefit ? 1 : 0)} selected</h3>
                  <div className="flex flex-col gap-2">
                    <label className="flex items-start gap-3 rounded-xl border-2 p-3 border-emerald-500/60 bg-emerald-500/5 cursor-default">
                      <input type="checkbox" checked disabled className="mt-0.5 accent-emerald-600" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">Death Benefit (Lump Sum)</span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 uppercase">Included</span>
                        </div>
                      </div>
                    </label>
                    <label className="flex items-start gap-3 rounded-xl border-2 p-3 cursor-pointer border-emerald-500/60 bg-emerald-500/5">
                      <input type="checkbox" checked={ws.terminalIllnessBenefit} onChange={(e) => upd('terminalIllnessBenefit')(e.target.checked)} className="mt-0.5 accent-emerald-600" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">Terminal Illness</span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground uppercase">Default</span>
                        </div>
                      </div>
                    </label>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-card p-5">
                  <h3 className="text-sm font-semibold mb-4">Exclusions</h3>
                  <div className="flex flex-col gap-1.5">
                    {['War & Terrorism', 'Suicide within 12 months'].map((ex) => (
                      <div key={ex} className="flex items-start gap-2 rounded-xl border border-border/70 bg-muted/10 px-3 py-2">
                        <AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-muted-foreground" />
                        <div className="flex-1 flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-medium">{ex}</span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground uppercase">Always applies</span>
                        </div>
                      </div>
                    ))}
                    <div className="flex items-start gap-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/40 px-3 py-2">
                      <AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-amber-600" />
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-medium">Pre-existing conditions (24 months)</span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 uppercase">Waivable</span>
                        </div>
                        <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-1 cursor-pointer">
                          <input type="checkbox" checked={ws.waivePreExisting} onChange={(e) => upd('waivePreExisting')(e.target.checked)} className="h-3 w-3" />
                          Waive for this plan
                        </label>
                        {ws.waivePreExisting && (
                          <div className="mt-2 flex flex-col gap-2.5 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                            <div className="text-[10px] font-semibold text-amber-700 uppercase tracking-wide">Waiver details</div>
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Applies to</label>
                              <Select value={ws.preExistingWaiverScope} onValueChange={upd('preExistingWaiverScope')}>
                                <SelectTrigger className="h-8 text-xs w-full"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="ALL_MEMBERS">All members</SelectItem>
                                  <SelectItem value="NEW_JOINERS">New joiners only</SelectItem>
                                  <SelectItem value="SPECIFIC_GRADES">Specific grades</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Reason / justification <span className="text-destructive">*</span></label>
                              <textarea
                                value={ws.preExistingWaiverReason}
                                onChange={(e) => upd('preExistingWaiverReason')(e.target.value)}
                                placeholder="e.g. Client requested full waiver — clean claims history over 3 years"
                                rows={2}
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring resize-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── Step: eligibility ─────────────────────────────────────────── */}
            {step === 'eligibility' && (() => {
              const min = Number(ws.minEntryAge); const max = Number(ws.maxEntryAge); const ces = Number(ws.cessationAge);
              const ageViolation = min >= max || max > ces;
              return (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-5">
                  <div>
                    <h3 className="text-sm font-semibold mb-1">Member eligibility</h3>
                    <p className="text-[11px] text-muted-foreground">Fields relevant to <span className="inline-block px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px] font-bold">GTL</span>. Bounded by the product envelope.</p>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    {[
                      { label: 'Minimum age at entry', value: ws.minEntryAge, onChange: (v: string) => upd('minEntryAge')(v), hint: 'Product floor: 18' },
                      { label: 'Maximum age at entry', value: ws.maxEntryAge, onChange: (v: string) => upd('maxEntryAge')(v), hint: 'Product ceiling: 65' },
                      { label: 'Cessation age',         value: ws.cessationAge,  onChange: (v: string) => upd('cessationAge')(v),  hint: 'Product ceiling: 70' },
                    ].map(({ label, value, onChange, hint }) => (
                      <Field key={label} label={label} hint={hint}>
                        <Input type="number" value={value} onChange={(e) => onChange(e.target.value)}
                          className={cn('h-9 text-sm', ageViolation && 'border-destructive')} />
                      </Field>
                    ))}
                  </div>
                  {ageViolation && (
                    <div className="flex items-center gap-2 text-xs text-destructive bg-destructive/5 rounded-lg border border-destructive/20 px-3 py-2">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      Min entry age must be less than max, which must be ≤ cessation age.
                    </div>
                  )}
                  <p className="text-[11px] text-muted-foreground">Filed envelope: entry 18–65 · cessation ≤ 70 · group ≥ 10</p>
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Allowed employment types">
                      <div className="grid grid-cols-2 gap-2">
                        {EMPLOYMENT_TYPES.map((et) => {
                          const active = ws.employmentTypes.includes(et);
                          return (
                            <label key={et} className={cn('flex items-center gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors', active ? 'border-primary/60 bg-primary/5' : 'border-border hover:bg-muted/20')}>
                              <input type="checkbox" checked={active}
                                onChange={() => upd('employmentTypes')(active ? ws.employmentTypes.filter((x) => x !== et) : [...ws.employmentTypes, et])} />
                              {et}
                            </label>
                          );
                        })}
                      </div>
                    </Field>
                    <Field label="Lives covered">
                      <Select value={ws.livesCovered} onValueChange={(v) => upd('livesCovered')(v as LivesCovered)}>
                        <SelectTrigger className="h-9 text-sm w-full"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={LivesCovered.MEMBER_ONLY}>Member only</SelectItem>
                          <SelectItem value={LivesCovered.MEMBER_SPOUSE}>Member + spouse</SelectItem>
                          <SelectItem value={LivesCovered.FAMILY_VARIANTS}>Member + spouse + children</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>
                  <div className="rounded-xl border border-border/50 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
                    Minimum group size is set at the <b>Quote</b> level and applies to all plans in this quote.
                  </div>
                </div>
              );
            })()}

            {/* ── Step: sa (Sum Assured) ────────────────────────────────────── */}
            {step === 'sa' && (
              <div className="rounded-xl border border-border bg-card p-5">
                <h3 className="text-sm font-semibold mb-1">Sum Assured</h3>
                <p className="text-[11px] text-muted-foreground mb-4">Sourced from census file (per member).</p>
                <div className="flex flex-col gap-4">
                  {isGradedSA ? (
                    <div className="mt-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">Grade-level allocation</p>
                      <table className="w-full text-[11.5px]">
                        <thead>
                          <tr className="text-[10px] uppercase text-muted-foreground">
                            <th className="text-left px-1 pb-1.5 font-semibold tracking-wide">Grade</th>
                            <th className="text-right px-1 pb-1.5 font-semibold tracking-wide">Lives</th>
                            <th className="text-left px-1 pb-1.5 font-semibold tracking-wide">Basis</th>
                            <th className="text-right px-1 pb-1.5 font-semibold tracking-wide">Value</th>
                            <th className="text-right px-1 pb-1.5 font-semibold tracking-wide">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {gradeRows.map((row, i) => {
                            const val = Number(row.value) || 0;
                            const rowTotal = row.basis === 'MULTIPLE'
                              ? val * row.avgSalary * row.lives
                              : val * row.lives;
                            return (
                              <tr key={row.grade} className="border-t border-border">
                                <td className="px-1 py-1.5 font-medium">{row.grade}</td>
                                <td className="px-1 py-1.5 text-right tabular-nums text-muted-foreground">{row.lives}</td>
                                <td className="px-1 py-1.5">
                                  <Select value={row.basis} onValueChange={(v) => patchGradeRow(i, { basis: v as 'FLAT' | 'MULTIPLE' })}>
                                    <SelectTrigger className="h-7 text-[11px] w-full max-w-[130px]"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="FLAT">Flat SA (₹)</SelectItem>
                                      <SelectItem value="MULTIPLE">× salary</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </td>
                                <td className="px-1 py-1.5 text-right">
                                  <input
                                    inputMode="decimal"
                                    step="0.5"
                                    value={row.value}
                                    onChange={(e) => patchGradeRow(i, { value: e.target.value })}
                                    className="h-7 w-20 rounded-md border border-input bg-background px-2 text-right tabular-nums text-[11px] focus:outline-none focus:ring-1 focus:ring-ring"
                                  />
                                </td>
                                <td className="px-1 py-1.5 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                                  {fmtAmount(rowTotal)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-border">
                            <td colSpan={4} className="px-1 py-1.5 text-[10px] font-semibold uppercase text-muted-foreground tracking-wide">Grand total</td>
                            <td className="px-1 py-1.5 text-right tabular-nums font-semibold">{fmtAmount(computedGradeTotalSA)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  ) : (
                    <SiRuleBuilder value={ws.siRule} onChange={upd('siRule')} />
                  )}
                </div>
              </div>
            )}

            {/* ── Step: fcl (Free Cover Limit) ─────────────────────────────── */}
            {step === 'fcl' && (
              <div className="rounded-xl border border-border bg-card p-5">
                <h3 className="text-sm font-semibold mb-1">Free Cover Limit</h3>
                <p className="text-[11px] text-muted-foreground mb-4">Above this limit, medical UW is required per member.</p>
                <div className="flex flex-col gap-4">
                  {ws.fclAllocationMethod === 'FLAT' && (
                    <Field label="Flat FCL">
                      <div className="inline-flex flex-col gap-1.5 items-start">
                        <Select value={ws.flatFclAmount} onValueChange={upd('flatFclAmount')}>
                          <SelectTrigger className="h-8 tabular-nums text-xs w-48"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {[['1000000','₹10 L'],['1500000','₹15 L'],['2000000','₹20 L'],['2500000','₹25 L'],['3000000','₹30 L'],['5000000','₹50 L'],['7500000','₹75 L'],['10000000','₹1 Cr'],['15000000','₹1.5 Cr'],['20000000','₹2 Cr']].map(([val, lbl]) => (
                              <SelectItem key={val} value={val}>{lbl}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
                          <input type="checkbox" checked={ws.requestFclDeviation} onChange={(e) => upd('requestFclDeviation')(e.target.checked)} className="h-3 w-3" />
                          Request deviation (custom FCL)
                        </label>
                        {ws.requestFclDeviation && (
                          <div className="mt-2 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3 w-full max-w-sm">
                            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-amber-700 uppercase tracking-wide">
                              <AlertTriangle className="size-3 shrink-0" />
                              Deviation request — will be routed to UW / Actuary
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Custom FCL amount (₹)</label>
                              <Input
                                type="number"
                                min={0}
                                step={100000}
                                value={ws.customFclAmount}
                                onChange={(e) => upd('customFclAmount')(e.target.value)}
                                placeholder="Enter custom FCL amount"
                                className="h-8 text-xs tabular-nums"
                              />
                              {ws.customFclAmount && (
                                <p className="text-[10px] text-muted-foreground">= {fmtAmount(Number(ws.customFclAmount))}</p>
                              )}
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Reason for deviation <span className="text-destructive">*</span></label>
                              <textarea
                                value={ws.fclDeviationReason}
                                onChange={(e) => upd('fclDeviationReason')(e.target.value)}
                                placeholder="Business justification — e.g. client negotiated higher FCL based on clean claims history"
                                rows={3}
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring resize-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </Field>
                  )}
                </div>
              </div>
            )}

            {/* ── Step: pricing ─────────────────────────────────────────────── */}
            {step === 'pricing' && (
              <div className="flex flex-col gap-4">
                <p className="text-xs text-muted-foreground">The applicable rate card for this plan is shown below. Any target / discount for the deal is captured at the <b>version</b> level in Negotiation.</p>
                {(() => {
                  const card = RATE_CARDS[0];
                  const details = RATE_CARD_DETAILS[card.ref];
                  // Rider rows and the blended rate follow the step-1 selection.
                  const { rows, blended } = buildRateRows(card.ref, ws.selectedRiders);
                  return (
                    <div className="rounded-xl border border-border bg-card overflow-hidden">
                      <div className="px-4 py-3 border-b border-border/40 flex items-center justify-between">
                        <div>
                          <p className="text-sm font-semibold">{card.name}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">{details?.subtitle ?? ''}</p>
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">{card.ref}</span>
                      </div>
                      <div className="px-4 py-3 flex flex-wrap gap-x-6 gap-y-1 text-[11px] border-b border-border/40 bg-muted/30">
                        <span><span className="text-muted-foreground">Insurer:</span> <span className="font-medium">{card.insurer}</span></span>
                        <span><span className="text-muted-foreground">Blended rate:</span> <span className="font-medium tabular-nums">{blended.toFixed(2)} ‰</span></span>
                        <span><span className="text-muted-foreground">GST:</span> <span className="font-medium">{card.gstPct}%</span></span>
                        <span><span className="text-muted-foreground">Effective:</span> <span className="font-medium">{card.effectiveFrom} → {card.effectiveTo}</span></span>
                      </div>
                      {details && (
                        <div className="px-4 py-3">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Rate table</p>
                            <p className="text-[10px] text-muted-foreground">
                              {ws.selectedRiders.length > 0
                                ? `Base cover + ${ws.selectedRiders.length} rider${ws.selectedRiders.length > 1 ? 's' : ''}`
                                : 'Base cover only \u2014 no riders selected'}
                            </p>
                          </div>
                          <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                            <thead className="bg-muted text-[10px] uppercase tracking-wide text-muted-foreground">
                              <tr>
                                <th className="text-left px-3 py-2">Component</th>
                                <th className="text-left px-3 py-2">Type</th>
                                <th className="text-right px-3 py-2">Rate (per mille)</th>
                              </tr>
                            </thead>
                            <tbody className="bg-card">
                              {rows.map((row) => (
                                <tr key={row.component} className="border-t border-border">
                                  <td className="px-3 py-2 font-medium">{row.component}</td>
                                  <td className="px-3 py-2 text-muted-foreground">{row.type}</td>
                                  <td className="px-3 py-2 text-right tabular-nums font-medium">{row.rate.toFixed(2)}</td>
                                </tr>
                              ))}
                              <tr className="border-t-2 border-border bg-muted/30">
                                <td className="px-3 py-2 font-semibold" colSpan={2}>Blended rate</td>
                                <td className="px-3 py-2 text-right tabular-nums font-semibold">{blended.toFixed(2)}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })()}
                {/* No rate card here fits — route straight to raising a deviation
                    rather than leaving the request implicit. */}
                <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 flex items-center justify-between gap-3">
                  <p className="text-xs text-foreground flex-1 min-w-0">Need a new rate card that isn&apos;t listed above?</p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="bg-background shrink-0"
                    onClick={() => goToStep('deviations')}
                  >
                    Request new rate card
                  </Button>
                </div>
              </div>
            )}

            {/* ── Step: deviations ──────────────────────────────────────────── */}
            {step === 'deviations' && <DeviationStep devs={devs} setDevs={setDevs} />}
          </div>

          {/* Nav footer */}
          <div className="shrink-0 flex items-center justify-between border-t border-border/40 px-5 py-3">
            {currentIdx > 0 && (
              <Button variant="outline" size="sm" onClick={() => goToStep(STEPS[currentIdx - 1].key)} className="gap-1">
                <ChevronLeft className="size-3.5" /> Previous
              </Button>
            )}
            {!isLastStep && (
              <Button size="sm" disabled={!canProceed(step)} onClick={() => goToStep(STEPS[currentIdx + 1].key)} className="gap-1 ml-auto">
                Next <ChevronRight className="size-3.5" />
              </Button>
            )}
          </div>
        </div>

        {/* Right — live summary */}
        <div className="w-72 shrink-0 border-l border-border/40 bg-muted/5 overflow-y-auto px-4 py-4">
          <div className={cn('rounded-2xl border bg-card shadow-sm overflow-hidden transition-colors duration-500', allDone ? 'border-emerald-600/30' : hasStarted ? 'border-amber-400/40' : 'border-border/70')}>
            {/* Identity */}
            <div className={cn('px-5 pt-5 pb-4 bg-gradient-to-b transition-colors duration-500', allDone ? 'from-emerald-50/70 to-transparent' : hasStarted ? 'from-amber-50/50 to-transparent' : 'from-muted/40 to-transparent')}>
              {/* Falls back to the product carried over from Quote Setup before the
                  plan has been named. */}
              {(ws.planName || quoteProductName) ? (
                <h2 className="text-lg font-bold leading-snug text-foreground break-words">{ws.planName || quoteProductName}</h2>
              ) : (
                <h2 className="text-lg font-bold leading-snug text-muted-foreground/40 italic select-none">Untitled plan</h2>
              )}
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {ws.planNumber && <span className="inline-flex items-center rounded border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground/80">{ws.planNumber}</span>}
                {ws.productCode && <span className="inline-flex items-center rounded border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground/80">{ws.productCode}</span>}
              </div>
            </div>
            <div className="h-px bg-border/40" />
            {/* Product & Variant */}
            <div className="px-5 py-4">
              <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2.5">Product & Variant</p>
              {visited.includes(0) ? (
                <div className="space-y-2">
                  {/* Only when the card heading isn't already showing the product. */}
                  {quoteProductName && ws.planName && (
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[10px] text-muted-foreground shrink-0">Product</p>
                      <p className="text-xs font-semibold text-right truncate" title={quoteProductName}>{quoteProductName}</p>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[10px] text-muted-foreground shrink-0">Variant</p>
                    {ws.variantId
                      ? <p className="text-xs font-semibold">{variantLabelFor(ws.variantId)}</p>
                      : <p className="text-xs text-muted-foreground/60">Not selected</p>}
                  </div>
                  {ws.selectedRiders.length > 0 ? (
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[10px] text-muted-foreground shrink-0">Riders</p>
                      <p className="text-xs font-semibold">{ws.selectedRiders.length} selected</p>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground/60">No riders selected</p>
                  )}
                </div>
              ) : <p className="text-xs text-muted-foreground/40">—</p>}
            </div>
            <div className="h-px bg-border/40" />
            {/* Benefits */}
            <div className="px-5 py-4">
              <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2.5">Benefits & Exclusions</p>
              {visited.includes(1) ? (
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[10px] text-muted-foreground shrink-0">Death Benefit</p>
                    <p className="text-xs font-semibold text-emerald-700">Included</p>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[10px] text-muted-foreground shrink-0">Terminal Illness</p>
                    <p className="text-xs font-semibold">{ws.terminalIllnessBenefit ? 'Included' : 'Not selected'}</p>
                  </div>
                </div>
              ) : <p className="text-xs text-muted-foreground/40">—</p>}
            </div>
            <div className="h-px bg-border/40" />
            {/* Eligibility */}
            <div className="px-5 py-4">
              <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2.5">Eligibility</p>
              {visited.includes(2) ? (
                <div className="rounded-xl border border-dashed border-border/60 bg-muted/25 p-2.5">
                  <div className="grid grid-cols-2 gap-x-2 gap-y-2">
                    {([
                      ['Entry age', ws.minEntryAge && ws.maxEntryAge ? `${ws.minEntryAge}–${ws.maxEntryAge}` : '—'],
                      ['Cessation', ws.cessationAge || '—'],
                      ['Lives', (ws.livesCovered as string).replace(/_/g, ' ')],
                      ['Employment', ws.employmentTypes.length ? `${ws.employmentTypes.length} types` : '—'],
                    ] as const).map(([k, v]) => (
                      <div key={k}>
                        <p className="text-[9px] uppercase tracking-wider text-muted-foreground/60">{k}</p>
                        <p className="text-[11px] font-semibold text-foreground">{v}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : <p className="text-xs text-muted-foreground/40">—</p>}
            </div>
            <div className="h-px bg-border/40" />
            {/* SA & FCL */}
            <div className="px-5 py-4">
              <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2.5">SA & FCL</p>
              {(visited.includes(3) || visited.includes(4)) ? (
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[10px] text-muted-foreground shrink-0">SA method</p>
                    <p className="text-xs font-semibold truncate max-w-[120px]">{ws.saAllocationMethod.replace(/_/g, ' ')}</p>
                  </div>
                  {isGradedSA ? (
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[10px] text-muted-foreground shrink-0">Total SA</p>
                      <p className="text-xs font-semibold tabular-nums">{fmtAmount(computedGradeTotalSA)}</p>
                    </div>
                  ) : (
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[10px] text-muted-foreground shrink-0">SI rule</p>
                      <p className="text-xs font-semibold truncate max-w-[140px]" title={describeSiRule(ws.siRule)}>
                        {describeSiRule(ws.siRule)}
                      </p>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[10px] text-muted-foreground shrink-0">FCL</p>
                    <p className="text-xs font-semibold tabular-nums">₹{Number(ws.flatFclAmount).toLocaleString('en-IN')}</p>
                  </div>
                </div>
              ) : <p className="text-xs text-muted-foreground/40">—</p>}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}


// ─── V1 Wizard ─────────────────────────────────────────────────────────────────────────

function PlanWizardV1Inner({ rfqId }: { rfqId: string }) {
  const { bundle, updateBundle } = useRfqBundle();
  const router = useRouter();
  const searchParams = useSearchParams();

  const planId     = searchParams.get('planId')    ?? undefined;
  const versionId  = searchParams.get('versionId') ?? '';
  const templateId = searchParams.get('template')  ?? undefined;
  const isEdit     = !!planId;

  const [step, setStep]           = useState<StepKey>('product');
  const [visited, setVisited]     = useState<number[]>(() => isEdit ? STEPS.map((_, i) => i) : [0]);
  const [ws, setWs]               = useState<WizardState>(() => {
    const prefill = templateId ? (WIZARD_TEMPLATES[templateId] ?? {}) : {};
    return { ...INITIAL, ...prefill };
  });
  const [devs, setDevs]           = useState<Deviation[]>([]);
  const [saving, setSaving]       = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (!bundle) return null;

  const activeVersion = bundle.quoteVersions?.find((v) => v.id === versionId);
  const isFrozen      = activeVersion?.status === VersionStatus.FROZEN;

  const upd        = <K extends keyof WizardState>(key: K) => (val: WizardState[K]) => setWs((s) => ({ ...s, [key]: val }));
  const currentIdx = STEPS.findIndex((s) => s.key === step);

  function canProceed(from: StepKey): boolean {
    switch (from) {
      case 'product':     return !!ws.productCode && !!ws.effectiveFrom;
      case 'coverage':    return !!ws.sumAssuredBasis && ws.benefits.length > 0 &&
        (ws.sumAssuredBasis !== SumAssuredBasis.FLAT || !!ws.flatSi) &&
        (ws.sumAssuredBasis !== SumAssuredBasis.SALARY_MULTIPLE || !!ws.salaryMultiple);
      case 'eligibility': { const min = Number(ws.minEntryAge), max = Number(ws.maxEntryAge), ces = Number(ws.cessationAge); return min > 0 && max > min && ces >= max; }
      case 'uw':          return !!ws.uwMethod && !!ws.evidencePack;
      case 'ratecard':    return true;
      case 'deviations':  return true;
    }
  }

  function isStepComplete(idx: number) { return canProceed(STEPS[idx].key as StepKey); }

  function goToStep(key: StepKey) {
    const targetIdx = STEPS.findIndex((s) => s.key === key);
    setVisited((prev) => { const s = new Set(prev); s.add(currentIdx); s.add(targetIdx); return Array.from(s); });
    setStep(key);
  }

  const isLastStep = currentIdx === STEPS.length - 1;
  const backUrl    = versionId ? `/policy/quotes/${rfqId}/${versionId}` : `/policy/quotes/${rfqId}`;

  async function handleSave() {
    if (isFrozen) return;
    setSaving(true); setSaveError(null);
    const facts = [!!ws.productCode, !!ws.effectiveFrom && !!ws.effectiveTo, !!ws.sumAssuredBasis, ws.benefits.length > 0, Number(ws.minEntryAge) < Number(ws.maxEntryAge), !!ws.uwMethod, true];
    const completeness = Math.round((facts.filter(Boolean).length / 7) * 100);
    const payload: Partial<import('@/lib/types').Plan> = {
      quoteVersionId: versionId, planNumber: ws.planNumber, name: ws.planName || ws.productCode,
      productCode: ws.productCode, effectiveFrom: ws.effectiveFrom, effectiveTo: ws.effectiveTo,
      subsidiaryScope: ws.subsidiaryScope === 'WHOLE_GROUP' ? undefined : ws.subsidiaryScope,
      coverPattern: ws.coverPattern, sumAssuredBasis: ws.sumAssuredBasis,
      flatSi:         ws.sumAssuredBasis === SumAssuredBasis.FLAT            ? Number(ws.flatSi)         : undefined,
      salaryMultiple: ws.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE ? Number(ws.salaryMultiple) : undefined,
      benefits: ws.benefits, excludedClauses: [], minEntryAge: Number(ws.minEntryAge),
      maxEntryAge: Number(ws.maxEntryAge), cessationAge: Number(ws.cessationAge),
      livesCovered: ws.livesCovered, allowedEmploymentTypes: ws.employmentTypes,
      uwMethod: ws.uwMethod as import('@/lib/types').Plan['uwMethod'],
      fclInherited: ws.fclInherited, fclPatternOverride: ws.fclInherited ? undefined : ws.fclPattern,
      evidencePack: ws.evidencePack as import('@/lib/types').Plan['evidencePack'],
      rateCardRef: RATE_CARDS[0]?.ref || undefined, handoffStatus: PlanHandoffStatus.DRAFT, completeness,
    };
    try {
      if (isEdit && planId) {
        const res = await fetch(`/api/rfqs/${rfqId}/plans/${planId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (!res.ok) throw new Error(await res.text());
        const updated = await res.json();
        updateBundle({ plans: bundle.plans.map((p) => p.planId === planId ? updated : p) });
      } else {
        const res = await fetch(`/api/rfqs/${rfqId}/plans`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (!res.ok) throw new Error(await res.text());
        const created = await res.json();
        updateBundle({ plans: [...bundle.plans, created] });
      }
      router.push(backUrl);
    } catch (err) { setSaveError(err instanceof Error ? err.message : 'Save failed'); }
    finally { setSaving(false); }
  }

  function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
      <button type="button" onClick={onClick}
        className={cn('rounded-lg border px-3 py-2 text-xs font-medium transition-colors text-center',
          active ? 'border-foreground/40 bg-muted/60 text-foreground' : 'border-border text-muted-foreground hover:border-foreground/20 hover:text-foreground')}>
        {children}
      </button>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background">
      <div className="shrink-0 border-b border-border/40">
        <PageHeader
          title={isEdit ? 'Edit Plan' : 'New Plan'}
          subtitle={`${bundle.employerName} · ${rfqId.toUpperCase()}`}
          actions={
            <>
              {isFrozen && <span className="text-xs text-muted-foreground flex items-center gap-1.5"><Lock className="size-3" /> Frozen</span>}
              {saveError && <span className="text-xs text-destructive max-w-xs truncate">{saveError}</span>}
              <Button variant="ghost" size="sm" onClick={() => router.push(backUrl)}>Cancel</Button>
              <Button size="sm" disabled={saving || isFrozen} onClick={handleSave} className="gap-1">
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                {isEdit ? 'Save changes' : 'Save plan'}
              </Button>
            </>
          }
        />
      </div>
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left — stepper */}
        <div className="w-52 shrink-0 border-r border-border/40 px-3 py-4 overflow-y-auto overflow-x-hidden">
          <div className="flex flex-col gap-1">
            <div className="text-[10px] text-muted-foreground mb-2 font-medium">
              {STEPS.filter((_, i) => isStepComplete(i) && i !== currentIdx && visited.includes(i)).length} / {STEPS.length} complete
            </div>
            {STEPS.map(({ key, label }, idx) => {
              const isCurrent   = idx === currentIdx;
              const isDone      = isStepComplete(idx) && !isCurrent && visited.includes(idx);
              const isClickable = isDone || isCurrent || visited.includes(idx);
              return (
                <button key={key} type="button" disabled={!isClickable} onClick={() => isClickable && goToStep(key)}
                  className={cn('flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs transition-colors w-full min-w-0',
                    isCurrent ? 'bg-primary/10 text-foreground font-semibold' : isDone ? 'text-foreground hover:bg-muted cursor-pointer' : isClickable ? 'text-muted-foreground hover:bg-muted cursor-pointer' : 'text-muted-foreground/40 cursor-not-allowed')}>
                  <span className={cn('flex size-5 items-center justify-center rounded-full text-[10px] font-bold shrink-0',
                    isCurrent ? 'bg-primary/15 text-foreground' : isDone ? 'bg-primary/20 text-primary' : 'bg-muted/30 text-muted-foreground/40')}>
                    {isDone ? <Check className="size-3" /> : idx + 1}
                  </span>
                  <span className="truncate min-w-0">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
        {/* Center — content + nav */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-4 py-4">
            <h2 className="text-sm font-semibold text-foreground mb-4">{STEPS[currentIdx].label}</h2>

            {step === 'product' && (
              <div className="flex flex-col gap-4">
                <Field label="Product" required>
                  <div className="flex flex-col gap-1.5">
                    {PRODUCT_CATALOG.map((prod) => (
                      <label key={prod.id} className={cn('flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors',
                        ws.productCode === prod.id ? 'border-foreground/40 bg-muted/50' : 'border-border hover:border-foreground/20 hover:bg-muted/20')}>
                        <input type="radio" name="product" checked={ws.productCode === prod.id}
                          onChange={() => { upd('productCode')(prod.id); if (!ws.planName) upd('planName')(prod.name); }}
                          className="accent-neutral-800 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-foreground">{prod.name}</p>
                          <p className="text-[10px] text-muted-foreground">{prod.description}</p>
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground/60 shrink-0">{prod.id}</span>
                      </label>
                    ))}
                  </div>
                </Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Plan number"><Input value={ws.planNumber} onChange={(e) => upd('planNumber')(e.target.value)} placeholder="P001" className="h-8 text-xs" /></Field>
                  <Field label="Plan name" required><Input value={ws.planName} onChange={(e) => upd('planName')(e.target.value)} placeholder="e.g. GTL Staff Plan" className="h-8 text-xs" /></Field>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Effective from" required><Input type="date" value={ws.effectiveFrom} onChange={(e) => upd('effectiveFrom')(e.target.value)} className="h-8 text-xs" /></Field>
                  <Field label="Effective to" required><Input type="date" value={ws.effectiveTo} onChange={(e) => upd('effectiveTo')(e.target.value)} className="h-8 text-xs" /></Field>
                </div>
              </div>
            )}

            {step === 'coverage' && (
              <div className="flex flex-col gap-4">
                <Field label="Cover pattern" required>
                  <div className="grid grid-cols-2 gap-2">
                    {([CoverPattern.LEVEL, CoverPattern.REDUCING] as const).map((v) => (
                      <Pill key={v} active={ws.coverPattern === v} onClick={() => upd('coverPattern')(v)}>
                        {v === CoverPattern.LEVEL ? 'Level' : 'Reducing'}
                      </Pill>
                    ))}
                  </div>
                </Field>
                <Field label="Sum assured basis" required>
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      { val: SumAssuredBasis.FLAT,            label: 'Flat SI' },
                      { val: SumAssuredBasis.SALARY_MULTIPLE, label: 'Salary ×' },
                      { val: SumAssuredBasis.GRADE_SLAB,      label: 'Grade slab' },
                    ] as const).map(({ val, label }) => (
                      <Pill key={val} active={ws.sumAssuredBasis === val} onClick={() => upd('sumAssuredBasis')(val)}>{label}</Pill>
                    ))}
                  </div>
                </Field>
                {ws.sumAssuredBasis === SumAssuredBasis.FLAT && (
                  <Field label="Flat sum insured" required>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground select-none">₹</span>
                      <Input type="number" min={0} step={100000} value={ws.flatSi} onChange={(e) => upd('flatSi')(e.target.value)} placeholder="5000000" className="pl-7 h-9 text-sm" />
                    </div>
                  </Field>
                )}
                {ws.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE && (
                  <Field label="Salary multiple" required>
                    <div className="relative">
                      <Input type="number" min={1} step={0.5} value={ws.salaryMultiple} onChange={(e) => upd('salaryMultiple')(e.target.value)} placeholder="3" className="pr-[4.5rem] h-9 text-sm" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground select-none">× salary</span>
                    </div>
                  </Field>
                )}
                <Field label="Benefits" required>
                  <div className="flex flex-wrap gap-2">
                    {BENEFIT_OPTIONS.map((b) => {
                      const active = ws.benefits.includes(b);
                      return (
                        <button key={b} type="button" disabled={b === 'Death Benefit'}
                          onClick={() => b !== 'Death Benefit' && upd('benefits')(active ? ws.benefits.filter((x) => x !== b) : [...ws.benefits, b])}
                          className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all',
                            active ? 'border-foreground/50 bg-foreground text-background' : 'border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                            b === 'Death Benefit' && 'cursor-not-allowed')}>
                          {active && <Check className="size-3" />}
                          {b}
                        </button>
                      );
                    })}
                  </div>
                </Field>
              </div>
            )}

            {step === 'eligibility' && (
              <div className="flex flex-col gap-4">
                <Field label="Age band" required>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { label: 'Min entry', value: ws.minEntryAge, onChange: (v: string) => upd('minEntryAge')(v) },
                      { label: 'Max entry', value: ws.maxEntryAge, onChange: (v: string) => upd('maxEntryAge')(v) },
                      { label: 'Cessation', value: ws.cessationAge, onChange: (v: string) => upd('cessationAge')(v) },
                    ].map(({ label, value, onChange }) => (
                      <div key={label} className="flex flex-col gap-1">
                        <span className="text-[10px] font-medium text-muted-foreground">{label}</span>
                        <div className="relative">
                          <Input type="number" value={value} onChange={(e) => onChange(e.target.value)} className="pr-8 h-9 text-sm" />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground select-none">yrs</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Field>
                <Field label="Lives covered" required>
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      { val: LivesCovered.MEMBER_ONLY,   label: 'Member only' },
                      { val: LivesCovered.MEMBER_SPOUSE, label: 'Member + Spouse' },
                      { val: LivesCovered.FAMILY_VARIANTS, label: 'Family' },
                    ] as const).map(({ val, label }) => (
                      <Pill key={val} active={ws.livesCovered === val} onClick={() => upd('livesCovered')(val)}>{label}</Pill>
                    ))}
                  </div>
                </Field>
                <Field label="Employment types" required>
                  <div className="flex flex-wrap gap-2">
                    {EMPLOYMENT_TYPES.map((et) => {
                      const active = ws.employmentTypes.includes(et);
                      return (
                        <button key={et} type="button"
                          onClick={() => upd('employmentTypes')(active ? ws.employmentTypes.filter((x) => x !== et) : [...ws.employmentTypes, et])}
                          className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all',
                            active ? 'border-foreground/50 bg-foreground text-background' : 'border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground')}>
                          {active && <Check className="size-3" />}
                          {et}
                        </button>
                      );
                    })}
                  </div>
                </Field>
              </div>
            )}

            {step === 'uw' && (
              <div className="flex flex-col gap-4">
                <Field label="UW method" required>
                  <div className="grid grid-cols-2 gap-2">
                    {UW_METHODS.map(({ value, label }) => (
                      <Pill key={value} active={ws.uwMethod === value} onClick={() => upd('uwMethod')(value)}>{label}</Pill>
                    ))}
                  </div>
                </Field>
                <Field label="FCL posture">
                  <div className="flex items-center gap-3 mb-2">
                    <button type="button" onClick={() => upd('fclInherited')(!ws.fclInherited)}
                      className={cn('relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors', ws.fclInherited ? 'bg-primary' : 'bg-muted')}>
                      <span className={cn('inline-block size-4 rounded-full bg-white shadow transition-transform', ws.fclInherited ? 'translate-x-4' : 'translate-x-0')} />
                    </button>
                    <span className="text-xs">{ws.fclInherited ? 'Inherited from version/quote policy' : 'Override — select pattern below'}</span>
                  </div>
                  {!ws.fclInherited && (
                    <div className="flex flex-wrap gap-2">
                      {([FclPattern.OVERALL, FclPattern.BY_GRADE, FclPattern.BY_AGE_BAND, FclPattern.BY_GENDER] as const).map((pat) => (
                        <Pill key={pat} active={ws.fclPattern === pat} onClick={() => upd('fclPattern')(pat)}>{pat.replace(/_/g, ' ')}</Pill>
                      ))}
                    </div>
                  )}
                </Field>
                <Field label="Evidence pack" required>
                  <div className="flex flex-col gap-1.5">
                    {EVIDENCE_PACKS.map((ep) => (
                      <label key={ep.value} className={cn('flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors',
                        ws.evidencePack === ep.value ? 'border-foreground/40 bg-muted/50' : 'border-border hover:border-foreground/20 hover:bg-muted/20')}>
                        <input type="radio" name="evidencePack" checked={ws.evidencePack === ep.value} onChange={() => upd('evidencePack')(ep.value)} className="accent-neutral-800 shrink-0" />
                        <div>
                          <p className="text-xs font-medium text-foreground">{ep.label}</p>
                          <p className="text-[10px] text-muted-foreground">{ep.sub}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </Field>
              </div>
            )}

            {step === 'ratecard' && (
              <div className="flex flex-col gap-4">
                <p className="text-xs text-muted-foreground">The applicable rate card for this plan is shown below.</p>
                {(() => {
                  const card = RATE_CARDS[0];
                  const details = RATE_CARD_DETAILS[card.ref];
                  // Legacy wizard has no rider picker — show the full filed tariff.
                  const { rows, blended } = buildRateRows(card.ref, PLAN_RIDERS.map((r) => r.code));
                  return (
                    <div className="rounded-xl border border-border bg-card overflow-hidden">
                      <div className="px-4 py-3 border-b border-border/40 flex items-center justify-between">
                        <div>
                          <p className="text-sm font-semibold">{card.name}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">{details?.subtitle ?? ''}</p>
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">{card.ref}</span>
                      </div>
                      <div className="px-4 py-3 flex flex-wrap gap-x-6 gap-y-1 text-[11px] border-b border-border/40 bg-muted/30">
                        <span><span className="text-muted-foreground">Insurer:</span> <span className="font-medium">{card.insurer}</span></span>
                        <span><span className="text-muted-foreground">Blended rate:</span> <span className="font-medium tabular-nums">{blended.toFixed(2)} ‰</span></span>
                        <span><span className="text-muted-foreground">GST:</span> <span className="font-medium">{card.gstPct}%</span></span>
                        <span><span className="text-muted-foreground">Effective:</span> <span className="font-medium">{card.effectiveFrom} → {card.effectiveTo}</span></span>
                      </div>
                      {details && (
                        <div className="px-4 py-3">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">Rate table</p>
                          <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                            <thead className="bg-muted text-[10px] uppercase tracking-wide text-muted-foreground">
                              <tr>
                                <th className="text-left px-3 py-2">Component</th>
                                <th className="text-left px-3 py-2">Type</th>
                                <th className="text-right px-3 py-2">Rate (per mille)</th>
                              </tr>
                            </thead>
                            <tbody className="bg-card">
                              {rows.map((row) => (
                                <tr key={row.component} className="border-t border-border">
                                  <td className="px-3 py-2 font-medium">{row.component}</td>
                                  <td className="px-3 py-2 text-muted-foreground">{row.type}</td>
                                  <td className="px-3 py-2 text-right tabular-nums font-medium">{row.rate.toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {step === 'deviations' && <DeviationStep devs={devs} setDevs={setDevs} />}
          </div>
          <div className="shrink-0 flex items-center justify-between border-t border-border/40 px-5 py-3">
            {currentIdx > 0 && (
              <Button variant="outline" size="sm" onClick={() => goToStep(STEPS[currentIdx - 1].key)} className="gap-1">
                <ChevronLeft className="size-3.5" /> Previous
              </Button>
            )}
            {!isLastStep && (
              <Button size="sm" disabled={!canProceed(step)} onClick={() => goToStep(STEPS[currentIdx + 1].key)} className="gap-1 ml-auto">
                Next <ChevronRight className="size-3.5" />
              </Button>
            )}
          </div>
        </div>
        {/* Right — simple summary */}
        <div className="w-72 shrink-0 border-l border-border/40 bg-muted/5 overflow-y-auto px-4 py-4">
          <div className="rounded-xl border bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border/40 bg-muted/10">
              <h2 className={cn('text-sm font-bold leading-snug break-words', ws.planName ? 'text-foreground' : 'text-muted-foreground/40 italic')}>
                {ws.planName || 'Untitled plan'}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                {ws.planNumber && <span className="inline-flex items-center rounded border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground/80">{ws.planNumber}</span>}
                {ws.productCode && <span className="inline-flex items-center rounded border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground/80">{ws.productCode}</span>}
              </div>
            </div>
            <div className="px-4 py-3 flex flex-col gap-2.5">
              {([
                ['Effective from', ws.effectiveFrom || '—'],
                ['Effective to',   ws.effectiveTo   || '—'],
                ['Cover pattern',  ws.coverPattern?.replace(/_/g, ' ') || '—'],
                ['Sum assured',    ws.sumAssuredBasis === SumAssuredBasis.FLAT ? '₹' + Number(ws.flatSi || 0).toLocaleString('en-IN') : ws.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE ? ws.salaryMultiple + '× salary' : ws.sumAssuredBasis === SumAssuredBasis.GRADE_SLAB ? 'Grade slab' : '—'],
                ['Lives covered',  (ws.livesCovered as string)?.replace(/_/g, ' ') || '—'],
                ['UW method',      ws.uwMethod || '—'],
                ['Rate card',      RATE_CARDS[0]?.name || '—'],
              ] as const).map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-2">
                  <p className="text-[10px] text-muted-foreground shrink-0">{k}</p>
                  <p className="text-xs font-medium text-foreground text-right truncate">{v}</p>
                </div>
              ))}
              {ws.benefits.length > 0 && (
                <div>
                  <p className="text-[10px] text-muted-foreground mb-1">Benefits</p>
                  <div className="flex flex-wrap gap-1">
                    {ws.benefits.slice(0, 4).map((b) => <span key={b} className="text-[9px] rounded-full bg-muted border px-2 py-0.5 text-muted-foreground">{b}</span>)}
                    {ws.benefits.length > 4 && <span className="text-[9px] text-muted-foreground/60">+{ws.benefits.length - 4} more</span>}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────────────

function PlanWizardRouter({ rfqId }: { rfqId: string }) {
  const { version } = usePlanWizardVersion();
  return version === 1 ? <PlanWizardV1Inner rfqId={rfqId} /> : <PlanWizardInner rfqId={rfqId} />;
}

export default function PlanWizardPage() {
  const params = useParams<{ rfqId: string }>();
  const rfqId = params.rfqId;
  return (
    <RfqBundleProvider rfqId={rfqId}>
      <Suspense>
        <PlanWizardRouter rfqId={rfqId} />
      </Suspense>
    </RfqBundleProvider>
  );
}
