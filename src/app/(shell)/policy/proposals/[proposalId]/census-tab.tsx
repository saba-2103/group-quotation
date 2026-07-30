'use client';

import { useState, useMemo, useEffect, useRef, useImperativeHandle } from 'react';
import { useCensusPricingInputStore } from '@/stores/censusPricingInputStore';
import { useProposalGwpStore } from '@/stores/proposalGwpStore';
import { useRouter } from 'next/navigation';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Upload, CheckCircle2, AlertTriangle, Loader2,
  User, X, ChevronRight, Eye, EyeOff,
  TriangleAlert, Search, Minus, FileText,
  UploadCloud, Download, Plus, AlertCircle,
  Save, ShieldOff, LayoutGrid, List, RefreshCw, ArrowRight, Lock,
  IndianRupee, Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useRole } from '@/hooks/useRole';
import { useDataFixStore } from '@/stores/dataFixStore';
import type { DataFixOutcome } from '@/stores/dataFixStore';
import { usePricingBypassStore } from '@/stores/pricingBypassStore';
import { PricingBypassPanel } from '@/components/census/PricingBypassPanel';
import type { CensusPricingData, PremiumBifurcation } from '@/components/census/PricingBypassPanel';
import { useAssessmentDispositionStore } from '@/stores/assessmentDispositionStore';

// ─── Types ────────────────────────────────────────────────────────────────────

type MemberRoute =
  | 'RESOLVED' | 'RESOLVED_AT_BASE' | 'REPAIR'
  | 'IN_ASSESSMENT' | 'REJECTED' | 'FAILED' | 'PENDING';

export type ExcessStatus =
  | 'AUTO_BOUND' | 'REVIEW_EXCESS' | 'EXCESS_BOUND' | 'REJECTED_EXCESS';

export type UwDisposition =
  | 'APPROVED' | 'APPROVED_WITH_LOADING' | 'APPROVED_WITH_EXCLUSION'
  | 'DECLINED'  | 'COUNTER_OFFER'        | 'POSTPONED';

interface RouteSummary {
  resolved: number; resolvedAtBase: number; repair: number;
  inAssessment: number; rejected: number; failed: number; pending: number;
}

type UwTrigger = 'ABOVE_LIMIT' | 'MEDICAL_AGE' | 'SUM_INSURED' | 'OCCUPATION' |
  'DECLARED_CONDITION' | 'ELIGIBILITY_BREACH';
type AuthorityBand = 'L1' | 'L2' | 'MANAGER' | 'REINSURANCE_REFERRAL';

export interface QualityIssue {
  code: string; description: string; affectedCount: number;
  severity: 'ERROR' | 'WARNING' | 'INFO';
}

export interface CensusMember {
  memberRef: string; name: string; age: number;
  gender: 'M' | 'F' | 'OTHER';
  planCode: string; planLabel: string;
  classification: 'STP' | 'NSTP';
  premium?: number | null;
  route: MemberRoute;
  openItemsCount: number;
  /** Cover-level excess status — never conflate with member route */
  excessStatus?: ExcessStatus;
  /** UW assessment disposition (seeded from API or live from store) */
  uwDisposition?: UwDisposition;
  triggers?: UwTrigger[]; authorityBand?: AuthorityBand;
  coverUnderReview?: number; caseOpenedAt?: string;
  blockingDependency?: 'MEDICAL_EVIDENCE' | 'ADDITIONAL_INFO' | null;
  df_requirementId?: string; df_fieldName?: string;
  df_reason?: 'MISSING' | 'MALFORMED' | 'OUT_OF_RANGE';
  df_blocks?: 'PRICING' | 'CLASSIFICATION' | 'BOTH';
  df_currentValue?: string; df_repairRoundsUsed?: number; df_repairRoundsMax?: number;
}

export interface CensusBatch {
  batchRef: string;
  fileName?: string;
  uploadedBy?: string;
  uploadedAt: string; lastProcessedAt: string;
  rowsLoaded: number; rowsRejected: number; rowsPending: number;
  repairedCount?: number;
  processingRatePerMin?: number; isStalled: boolean;
  routeSummary: RouteSummary;
  qualityIssues?: QualityIssue[];
}

export interface CensusTabData {
  batch: CensusBatch;
  members: CensusMember[];
  pricing?: CensusPricingData;
  /** FCL per plan code (from quote snapshot), used for the FCL split bar */
  fclByPlan?: Record<string, number>;
}

type InlineRepairValidation = { ok: true } | { ok: false; message: string };

// ─── Helpers ──────────────────────────────────────────────────────────────────

function relTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m  = Math.floor(ms / 60_000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}d ago` : `${Math.floor(d / 30)}mo ago`;
}

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtINRFull(n: number): string {
  return `₹${n.toLocaleString('en-IN')}`;
}

function isException(m: CensusMember): boolean {
  return m.route !== 'RESOLVED' || m.classification !== 'STP' || m.openItemsCount > 0;
}

function isValidCalendarDate(day: number, month: number, year: number): boolean {
  if (year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

function validateInlineRepairValue(fieldName: string | undefined, rawValue: string): InlineRepairValidation {
  const value = rawValue.trim();
  if (!value) return { ok: false, message: 'Value is required.' };

  const field = (fieldName ?? '').toLowerCase();

  if (field.includes('date') || field.includes('dob') || field.includes('birth')) {
    const ymd = value.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
    if (ymd) {
      const year = Number(ymd[1]);
      const month = Number(ymd[2]);
      const day = Number(ymd[3]);
      return isValidCalendarDate(day, month, year)
        ? { ok: true }
        : { ok: false, message: 'Invalid date. Use a real calendar date.' };
    }
    const dmy = value.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2}|\d{4})$/);
    if (dmy) {
      const day = Number(dmy[1]);
      const month = Number(dmy[2]);
      const yearRaw = Number(dmy[3]);
      const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
      return isValidCalendarDate(day, month, year)
        ? { ok: true }
        : { ok: false, message: 'Invalid date. Use DD/MM/YYYY or YYYY-MM-DD.' };
    }
    return { ok: false, message: 'Use DD/MM/YYYY or YYYY-MM-DD.' };
  }

  if (
    field.includes('salary') || field.includes('amount') || field.includes('sum')
    || field.includes('premium') || field.includes('cover')
  ) {
    return /^₹?\s?\d[\d,]*(\.\d{1,2})?$/.test(value)
      ? { ok: true }
      : { ok: false, message: 'Enter a numeric amount (e.g. 5000000 or ₹50,00,000).' };
  }

  if (field.includes('email')) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
      ? { ok: true }
      : { ok: false, message: 'Enter a valid email format.' };
  }

  if (field.includes('mobile') || field.includes('phone') || field.includes('contact')) {
    return /^\+?\d{10,15}$/.test(value.replace(/[\s()-]/g, ''))
      ? { ok: true }
      : { ok: false, message: 'Enter a valid phone number format.' };
  }

  if (field.includes('gender')) {
    return /^(M|F|O|MALE|FEMALE|OTHER)$/i.test(value)
      ? { ok: true }
      : { ok: false, message: 'Use M, F, O, Male, Female, or Other.' };
  }

  if (field.includes('id') || field.includes('code') || field.includes('plan') || field.includes('occupation')) {
    return /^[A-Za-z0-9_\-/. ]{2,}$/.test(value)
      ? { ok: true }
      : { ok: false, message: 'Use letters/numbers and common separators only.' };
  }

  return { ok: true };
}

function uwElapsed(iso: string): { text: string; isOverdue: boolean } {
  const ms   = Date.now() - new Date(iso).getTime();
  const days  = Math.floor(ms / 86_400_000);
  const hours = Math.floor(ms / 3_600_000);
  return { text: days > 0 ? `${days}d` : `${hours}h`, isOverdue: days >= 7 };
}

// ─── Constants ────────────────────────────────────────────────────────────────

type ChipCfg = { label: string; cls: string };

const ROUTE_CFG: Record<MemberRoute, ChipCfg> = {
  RESOLVED:         { label: 'Resolved',      cls: 'bg-success-subtle text-success-emphasis border-success-border'        },
  RESOLVED_AT_BASE: { label: 'At Base',        cls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border'          },
  REPAIR:           { label: 'Repair',         cls: 'bg-warning-subtle text-warning-emphasis border-warning-border'       },
  IN_ASSESSMENT:    { label: 'In Assessment',  cls: 'bg-info-subtle text-info-emphasis border-info-border'          },
  REJECTED:         { label: 'Rejected',       cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'             },
  FAILED:           { label: 'Failed',         cls: 'bg-rose-100 text-rose-800 border-rose-300'         },
  PENDING:          { label: 'Pending',        cls: 'bg-muted text-muted-foreground border-border/60'   },
};

const EXCESS_STATUS_CFG: Record<ExcessStatus, ChipCfg> = {
  AUTO_BOUND:      { label: 'Auto-bound',      cls: 'bg-success-subtle text-success-emphasis border-success-border'       },
  REVIEW_EXCESS:   { label: 'Review excess',   cls: 'bg-info-subtle text-info-emphasis border-info-border'          },
  EXCESS_BOUND:    { label: 'Excess bound',    cls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border'          },
  REJECTED_EXCESS: { label: 'Rejected excess', cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'             },
};

const TRIGGER_CFG: Record<UwTrigger, ChipCfg> = {
  ABOVE_LIMIT:        { label: 'Above Limit',       cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'           },
  MEDICAL_AGE:        { label: 'Medical Age',        cls: 'bg-warning-subtle text-warning-emphasis border-warning-border'    },
  SUM_INSURED:        { label: 'Sum Insured',        cls: 'bg-accent-3-subtle text-accent-3-emphasis border-accent-3-border' },
  OCCUPATION:         { label: 'Occupation',         cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  DECLARED_CONDITION: { label: 'Declared Condition', cls: 'bg-rose-50 text-rose-700 border-rose-200'       },
  ELIGIBILITY_BREACH: { label: 'Eligibility Breach', cls: 'bg-zinc-100 text-zinc-700 border-zinc-300'      },
};

const AUTH_BAND_CFG: Record<AuthorityBand, ChipCfg> = {
  L1:                   { label: 'L1',          cls: 'bg-success-subtle text-success-emphasis border-success-border'     },
  L2:                   { label: 'L2',          cls: 'bg-info-subtle text-info-emphasis border-info-border'        },
  MANAGER:              { label: 'Manager',      cls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border'  },
  REINSURANCE_REFERRAL: { label: 'RI Referral',  cls: 'bg-warning-subtle text-warning-emphasis border-warning-border'    },
};

const ROUTE_URGENCY: Record<MemberRoute, number> = {
  REJECTED: 0, FAILED: 1, IN_ASSESSMENT: 2, REPAIR: 3,
  RESOLVED_AT_BASE: 4, PENDING: 5, RESOLVED: 6,
};

const BLOCKS_CFG: Record<
  NonNullable<CensusMember['df_blocks']>,
  { label: string; cls: string; urgency: number; rowBorder: string; rowBg: string }
> = {
  BOTH:           { label: 'Pricing + Class', cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border',       urgency: 0, rowBorder: 'border-l-2 border-l-red-500',   rowBg: 'bg-destructive-subtle/20'   },
  PRICING:        { label: 'Pricing',          cls: 'bg-warning-subtle text-warning-emphasis border-warning-border', urgency: 1, rowBorder: 'border-l-2 border-l-amber-500', rowBg: 'bg-warning-subtle/20' },
  CLASSIFICATION: { label: 'Classification',   cls: 'bg-sky-50 text-sky-700 border-sky-200',       urgency: 2, rowBorder: 'border-l-2 border-l-sky-400',   rowBg: ''               },
};

const REASON_LABELS: Record<NonNullable<CensusMember['df_reason']>, string> = {
  MISSING: 'Missing', MALFORMED: 'Malformed', OUT_OF_RANGE: 'Out of range',
};

/** Expected schema columns for the column-mapping panel */
const SCHEMA_COLS = [
  { key: 'member_ref',       label: 'Member Reference',  required: true  },
  { key: 'first_name',       label: 'First Name',         required: true  },
  { key: 'last_name',        label: 'Last Name',          required: true  },
  { key: 'dob',              label: 'Date of Birth',      required: true  },
  { key: 'gender',           label: 'Gender',             required: true  },
  { key: 'plan_code',        label: 'Plan Code',          required: true  },
  { key: 'sum_assured',      label: 'Sum Assured',        required: true  },
  { key: 'annual_salary',    label: 'Annual Salary',      required: false },
  { key: 'occupation',       label: 'Occupation',         required: false },
  { key: 'nominee_name',     label: 'Nominee Name',       required: false },
  { key: 'nominee_relation', label: 'Nominee Relation',   required: false },
];


// ─── Atom components ──────────────────────────────────────────────────────────

function RouteChip({ route }: { route: MemberRoute }) {
  const { label, cls } = ROUTE_CFG[route];
  return <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium whitespace-nowrap', cls)}>{label}</span>;
}
function ClassificationChip({ cls: c }: { cls: 'STP' | 'NSTP' }) {
  return (
    <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-bold tracking-wide',
      c === 'STP' ? 'bg-success-subtle text-success-emphasis border-success-border' : 'bg-warning-subtle text-warning-emphasis border-warning-border')}>
      {c}
    </span>
  );
}
function ExcessStatusChip({ status }: { status: ExcessStatus }) {
  const { label, cls } = EXCESS_STATUS_CFG[status];
  return <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium whitespace-nowrap', cls)}>{label}</span>;
}
function OpenItemsBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-100 text-destructive-emphasis text-caption-sm font-semibold border border-destructive-border">
      {count}
    </span>
  );
}

// Sample rows matching FILE_HEADERS columns for the preview table
const SAMPLE_FILE_ROWS: Record<string, string>[] = [
  { member_ref: 'EMP-001', first_name: 'Arjun',   last_name: 'Mehta',   birth_date: '1988-04-12', gender: 'M', plan_code: 'PLN-GTL-A', sum_assured: '30,00,000', ctc: '8,40,000', occupation: 'Engineer',  nominee_name: 'Priya Mehta',   nominee_relation: 'Spouse'  },
  { member_ref: 'EMP-002', first_name: 'Sunita',  last_name: 'Sharma',  birth_date: '1993-11-05', gender: 'F', plan_code: 'PLN-GTL-A', sum_assured: '25,00,000', ctc: '6,00,000', occupation: 'Analyst',  nominee_name: 'Ramesh Sharma', nominee_relation: 'Father'  },
  { member_ref: 'EMP-003', first_name: 'Karthik', last_name: 'Iyer',    birth_date: '1980-08-22', gender: 'M', plan_code: 'PLN-GTL-B', sum_assured: '50,00,000', ctc: '15,00,000', occupation: 'Manager',  nominee_name: 'Deepa Iyer',    nominee_relation: 'Spouse'  },
];

// ─── Column mapping panel ─────────────────────────────────────────────────────

// Simulated file headers — dob is named "birth_date" so it doesn't auto-match
const FILE_HEADERS = ['member_ref', 'first_name', 'last_name', 'birth_date', 'gender', 'plan_code', 'sum_assured', 'ctc', 'occupation', 'nominee_name', 'nominee_relation'];

// AI suggestions: canonical key → file header that was fuzzy-matched
const SUGGESTIONS: Record<string, string> = { dob: 'birth_date' };

// Sentence case: "plan_code" → "Plan code"
const sentenceCase = (s: string) => { const w = s.replace(/_/g, ' '); return w.charAt(0).toUpperCase() + w.slice(1); };
// Title case: "plan_code" → "Plan Code"
const titleCase = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

function ColumnMappingPanel({ fileNames, onConfirm, onCancel, onReadyChange }: {
  fileNames: string[]; onConfirm: () => void; onCancel: () => void; onReadyChange?: (ready: boolean) => void;
}) {
  const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'DD-MM-YYYY', 'MM-DD-YYYY', 'DD-MMM-YYYY', 'DD/MMM/YYYY', 'YYYY-MM-DD'];
  const DATE_KEYS = new Set(['dob']);

  const makeInitialMapping = () => Object.fromEntries(
    SCHEMA_COLS.map(sc => {
      const exact = FILE_HEADERS.find(h => h === sc.key);
      return [sc.key, exact ?? SUGGESTIONS[sc.key] ?? ''];
    })
  );
  const makeInitialConfirmed = () => new Set(
    SCHEMA_COLS.filter(sc => !!FILE_HEADERS.find(h => h === sc.key)).map(sc => sc.key)
  );

  const [mappings, setMappings] = useState<Record<string, Record<string, string>>>(
    () => Object.fromEntries(fileNames.map(fn => [fn, makeInitialMapping()]))
  );
  const [confirmedKeys, setConfirmedKeys] = useState<Record<string, Set<string>>>(
    () => Object.fromEntries(fileNames.map(fn => [fn, makeInitialConfirmed()]))
  );
  const [dateFormats, setDateFormats] = useState<Record<string, string>>({});
  const [selectedFile] = useState(fileNames[0]);

  const mapping   = mappings[selectedFile]      ?? makeInitialMapping();
  const confirmed = confirmedKeys[selectedFile] ?? makeInitialConfirmed();

  const setMapping = (updater: (prev: Record<string, string>) => Record<string, string>) =>
    setMappings(prev => ({ ...prev, [selectedFile]: updater(prev[selectedFile] ?? makeInitialMapping()) }));
  const confirmKey = (key: string) =>
    setConfirmedKeys(prev => ({ ...prev, [selectedFile]: new Set([...(prev[selectedFile] ?? makeInitialConfirmed()), key]) }));

  const needsConfirm = SCHEMA_COLS.filter(sc => { const v = mapping[sc.key]; return !!v && v !== '__none__' && !confirmed.has(sc.key); });
  const autoMapped   = SCHEMA_COLS.filter(sc => { const v = mapping[sc.key]; return !!v && v !== '__none__' && confirmed.has(sc.key); });
  const unmappedCols = SCHEMA_COLS.filter(sc => { const v = mapping[sc.key]; return !v || v === '__none__'; });
  const unmappedReq  = unmappedCols.filter(sc => sc.required);
  const allReady     = needsConfirm.length === 0 && unmappedReq.length === 0;

  useEffect(() => { onReadyChange?.(allReady); }, [allReady, onReadyChange]);

  // Content-based validators: return true if the preview data looks valid for the field
  const FIELD_VALIDATORS: Record<string, (vals: string[]) => boolean> = {
    // Date: must match a date-like pattern (digits + separator)
    dob: (vals) => vals.every(v => /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(v.trim())),
    // Numeric amounts: digits with optional commas/periods/spaces
    sum_assured:   (vals) => vals.every(v => /^[\d,. ]+$/.test(v.trim())),
    annual_salary: (vals) => vals.every(v => /^[\d,. ]+$/.test(v.trim())),
    // Gender: single letter or full word only
    gender: (vals) => vals.every(v => /^(m|f|male|female|M|F|MALE|FEMALE|Male|Female|Other|OTHER)$/.test(v.trim())),
    // Name fields: only letters, spaces, hyphens (no digits, no ID-like patterns)
    first_name:       (vals) => vals.every(v => /^[A-Za-z][A-Za-z\s'.,-]*$/.test(v.trim()) && !/\d/.test(v)),
    last_name:        (vals) => vals.every(v => /^[A-Za-z][A-Za-z\s'.,-]*$/.test(v.trim()) && !/\d/.test(v)),
    nominee_name:     (vals) => vals.every(v => /^[A-Za-z][A-Za-z\s'.,-]*$/.test(v.trim()) && !/\d/.test(v)),
    // Relation: letters only, no digits
    nominee_relation: (vals) => vals.every(v => /^[A-Za-z\s]+$/.test(v.trim()) && !/\d/.test(v)),
    // Occupation: letters + spaces, no pure digits or IDs
    occupation: (vals) => vals.every(v => /^[A-Za-z\s/&(),-]+$/.test(v.trim())),
    // Flexible: any non-empty value accepted
    member_ref: (_vals) => true,
    plan_code:  (_vals) => true,
  };

  function getStatus(sc: typeof SCHEMA_COLS[0]) {
    const v = mapping[sc.key];
    if (!v || v === '__none__') return sc.required ? 'UNMAPPED_REQ' : 'UNMAPPED_OPT';
    if (!confirmed.has(sc.key)) return 'NEEDS_CONFIRM';
    if (DATE_KEYS.has(sc.key) && !dateFormats[sc.key]) return 'INVALID_FORMAT';
    // Content validation: check preview values against expected data type
    const previewVals = SAMPLE_FILE_ROWS.slice(0, 2).map(r => r[v]).filter(Boolean);
    const validator = FIELD_VALIDATORS[sc.key];
    if (validator && previewVals.length > 0 && !validator(previewVals)) return 'INVALID_FORMAT';
    return 'MAPPED';
  }

  return (
    <div className="flex flex-col gap-5">
      {/* File bar */}
      <div className="w-full rounded-xl border border-border/40 px-4 py-3 flex items-center gap-3 bg-muted/20">
        <FileText className="size-3.5 shrink-0 opacity-50" />
        <span className="flex-1 min-w-0 text-body-sm font-medium text-foreground truncate">{selectedFile}</span>
        <Button size="sm" variant="ghost" className="h-7 text-body-sm gap-1.5 shrink-0 text-muted-foreground hover:text-foreground" onClick={onCancel}>
          <RefreshCw className="size-3" /> Replace
        </Button>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Total columns',  value: FILE_HEADERS.length,   cls: 'text-foreground' },
          { label: 'Auto-mapped',    value: autoMapped.length,     cls: 'text-success-emphasis' },
          { label: 'Needs confirm',  value: needsConfirm.length,   cls: needsConfirm.length > 0 ? 'text-amber-600' : 'text-muted-foreground' },
          { label: 'Unmapped',       value: unmappedCols.length,   cls: unmappedReq.length > 0 ? 'text-red-600' : 'text-muted-foreground' },
        ].map(({ label, value, cls }) => (
          <div key={label} className="rounded-lg border border-border/60 bg-card px-3 py-2.5">
            <p className="text-caption-sm font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
            <p className={`mt-1 text-heading-lg font-bold tabular-nums ${cls}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Mapping table — Pazcare style */}
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <table className="w-full text-body-sm">
          <thead>
            <tr className="bg-muted/30 border-b border-border/30">
              {['Required Fields', 'Preview Information', 'Uploaded Columns', 'Format', 'Status'].map(h => (
                <th key={h} className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap text-muted-foreground">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/30 bg-background">
            {SCHEMA_COLS.map((sc) => {
              const v      = mapping[sc.key];
              const mapped = v && v !== '__none__';
              const status = getStatus(sc);
              const previewVals = SAMPLE_FILE_ROWS.slice(0, 2).map(r => (mapped ? r[v] : null)).filter(Boolean);
              const isDate = DATE_KEYS.has(sc.key);
              const fmt    = dateFormats[sc.key] ?? '';

              const invalidHint = DATE_KEYS.has(sc.key)
                ? 'Date values do not match\nthe selected format'
                : `Column data doesn't look like\n"${sc.label}" values`;

              const statusEl = {
                MAPPED:         <span className="inline-flex items-center gap-1 text-caption-sm font-semibold text-green-600"><CheckCircle2 className="size-3.5" /> Mapped</span>,
                NEEDS_CONFIRM: (
                  <div className="inline-flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-caption-sm font-semibold text-amber-600"><AlertCircle className="size-3.5" /> Needs confirm</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => confirmKey(sc.key)}
                    >
                      Confirm
                    </Button>
                  </div>
                ),
                INVALID_FORMAT: (
                  <div className="flex flex-col gap-0.5">
                    <span className="inline-flex items-center gap-1 text-caption-sm font-semibold text-red-600"><AlertCircle className="size-3.5" /> Invalid format</span>
                    <span className="text-[10px] text-red-500 leading-tight whitespace-pre-line">{invalidHint}</span>
                  </div>
                ),
                UNMAPPED_REQ:   <span className="inline-flex items-center gap-1 text-caption-sm font-semibold text-red-600"><AlertCircle className="size-3.5" /> Unmapped</span>,
                UNMAPPED_OPT:   <span className="text-caption-sm text-muted-foreground">—</span>,
              }[status] ?? null;

              const rowBg = status === 'NEEDS_CONFIRM' ? 'bg-amber-50/40' : status === 'UNMAPPED_REQ' || status === 'INVALID_FORMAT' ? 'bg-red-50/30' : '';

              return (
                <tr key={sc.key} className={cn('hover:bg-muted/10 transition-colors', rowBg)}>
                  {/* Pazcare field name */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium text-foreground">{sc.label}</span>
                      {sc.required && <span className="text-[10px] font-bold text-red-500 uppercase tracking-wide">Required</span>}
                    </div>
                  </td>

                  {/* Preview (2 sample values) */}
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-0.5 text-caption-sm text-muted-foreground tabular-nums">
                      {previewVals.length > 0
                        ? previewVals.map((val, i) => <span key={i}>{val}</span>)
                        : <span className="italic">—</span>}
                    </div>
                  </td>

                  {/* Excel column dropdown */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Select
                      value={v || '__none__'}
                      onValueChange={nv => {
                        setMapping(prev => ({ ...prev, [sc.key]: nv }));
                        if (nv && nv !== '__none__') confirmKey(sc.key);
                        else {
                          setConfirmedKeys(prev => {
                            const next = new Set(prev[selectedFile] ?? makeInitialConfirmed());
                            next.delete(sc.key);
                            return { ...prev, [selectedFile]: next };
                          });
                        }
                      }}
                    >
                      <SelectTrigger className={cn('w-40 h-8 text-body-sm',
                        status === 'NEEDS_CONFIRM' ? 'border-amber-300' : status === 'UNMAPPED_REQ' ? 'border-red-300' : '')}>
                        <SelectValue placeholder="Select a field" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Select a field</SelectItem>
                        {FILE_HEADERS.map(h => <SelectItem key={h} value={h}>{titleCase(h)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </td>

                  {/* Format (N/A or date format picker) */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    {isDate && mapped ? (
                      <Select value={fmt || ''} onValueChange={f => { setDateFormats(prev => ({ ...prev, [sc.key]: f })); }}>
                        <SelectTrigger className={cn('w-36 h-8 text-body-sm', !fmt ? 'border-red-300' : '')}>
                          <SelectValue placeholder="MM-DD-YYYY" />
                        </SelectTrigger>
                        <SelectContent>
                          {DATE_FORMATS.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className="text-caption-sm text-muted-foreground">N/A</span>
                    )}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3">{statusEl}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface LiveStream {
  batchRef: string; startedAt: string; lastUpdatedAt: string;
  rowsLoaded: number; rowsRejected: number;
  processingRate: number; isStalled: boolean; isDone: boolean;
}

function FileHeaderBar({ batch, stream, streamTotal, isLoading, onReplaceUpload }: {
  batch?: CensusBatch; stream?: LiveStream | null;
  streamTotal?: number; isLoading: boolean; onReplaceUpload: () => void;
}) {
  if (isLoading && !batch && !stream) {
    return (
      <div className="rounded-xl border border-border/40 p-4 flex items-center gap-4">
        <Skeleton className="size-9 rounded-lg shrink-0" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3 w-72" />
        </div>
      </div>
    );
  }
  const inFlight   = !!(stream && !stream.isDone);
  const fileName   = batch?.fileName ?? 'census_upload.xlsx';
  const uploadedBy = batch?.uploadedBy ?? 'Ops User';
  const uploadedAt = batch?.uploadedAt ?? stream?.startedAt ?? new Date().toISOString();
  const rowCount   = batch?.rowsLoaded ?? stream?.rowsLoaded ?? 0;
  const rejectCt   = batch?.rowsRejected ?? stream?.rowsRejected ?? 0;
  const total      = streamTotal ?? rowCount;
  const pct        = total > 0 ? Math.min((rowCount / total) * 100, 98) : 0;

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className="flex items-start gap-2.5 px-3 py-2.5">
        <div className={cn('size-8 rounded-lg flex items-center justify-center shrink-0',
          inFlight ? 'bg-info-subtle' : 'bg-muted/50')}>
          {inFlight
            ? <Loader2 className="size-3.5 text-blue-600 animate-spin" />
            : <Upload className="size-3.5 text-muted-foreground" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-body-sm font-semibold text-foreground truncate">{fileName}</p>
            {inFlight && (
              <span className="inline-flex items-center gap-1 text-caption-sm font-medium text-blue-600 bg-info-subtle border border-info-border px-1.5 py-0.5 rounded-full">
                <Loader2 className="size-2.5 animate-spin" /> Ingesting…
              </span>
            )}
            {!inFlight && (batch || stream?.isDone) && (
              <span className="inline-flex items-center gap-1 text-caption-sm font-medium text-success-emphasis bg-success-subtle border border-success-border px-1.5 py-0.5 rounded-full">
                <CheckCircle2 className="size-2.5" /> Complete
              </span>
            )}
          </div>
          <p className="text-caption text-muted-foreground mt-0.5">
            Uploaded by <span className="font-medium text-foreground">{uploadedBy}</span>
            {' · '}{relTime(uploadedAt)}
            {' · '}<span className="font-semibold tabular-nums">{rowCount.toLocaleString()}</span> rows ingested
            {rejectCt > 0 && <> · <span className="text-red-600 font-semibold tabular-nums">{rejectCt.toLocaleString()} rejected</span></>}
          </p>
        </div>
      </div>
      {!inFlight && (
        <div className="flex justify-end px-3 pb-2">
          <Button variant="ghost" size="sm" className="h-6 gap-1 text-caption text-muted-foreground px-2" onClick={onReplaceUpload}>
            <RefreshCw className="size-3" /> Replace
          </Button>
        </div>
      )}
      {inFlight && stream && (
        <div className="px-4 pb-3 space-y-1">
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div className={cn('h-full rounded-full transition-all duration-500',
              stream.isStalled ? 'bg-amber-400' : 'bg-blue-500')}
              style={{ width: `${pct}%` }} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-caption-sm text-muted-foreground tabular-nums">
              {rowCount.toLocaleString()} rows ingested
              {stream.processingRate > 0 && ` · ${stream.processingRate} rows/min`}
            </span>
            {stream.isStalled && (
              <span className="flex items-center gap-1 text-caption-sm text-warning-emphasis font-semibold">
                <AlertTriangle className="size-2.5" /> Stalled
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Census quality card ──────────────────────────────────────────────────────

function CensusQualityCard({ batch, isLoading }: { batch?: CensusBatch; isLoading: boolean }) {
  if (isLoading || !batch) {
    return (
      <div className="flex flex-col gap-1.5">
        {[1,2,3,4,5].map(i => <Skeleton key={i} className="h-7 rounded-lg" />)}
      </div>
    );
  }
  const total      = batch.rowsLoaded + batch.rowsRejected;
  const repaired   = batch.repairedCount ?? 0;
  const issues     = batch.qualityIssues ?? [];
  const errorCount = issues.filter(i => i.severity === 'ERROR').length;

  const rows = [
    { icon: User,          label: 'Total Rows',     value: total.toLocaleString(),                note: 'in this batch',                                                                         accent: false },
    { icon: CheckCircle2,  label: 'Ingested',       value: batch.rowsLoaded.toLocaleString(),     note: total > 0 ? `${Math.round((batch.rowsLoaded / total) * 100)}% loaded` : '—',            accent: false },
    { icon: AlertCircle,   label: 'Rejected',       value: batch.rowsRejected.toLocaleString(),   note: batch.rowsRejected > 0 ? 'need correction' : 'None',                                    accent: batch.rowsRejected > 0 },
    { icon: RefreshCw,     label: 'Repaired',       value: repaired.toLocaleString(),             note: repaired > 0 ? 'auto-fixed' : 'None',                                                   accent: false },
    { icon: AlertTriangle, label: 'Quality Issues', value: issues.length.toLocaleString(),        note: issues.length > 0 ? `${errorCount} error${errorCount !== 1 ? 's' : ''}` : 'All clear', accent: issues.length > 0 },
  ];

  return (
    <div className="flex flex-col gap-1.5">
      <div className="rounded-xl border border-border/40 overflow-hidden">
        {rows.map(({ icon: Icon, label, value, note, accent }, idx) => (
          <div key={label} className={cn(
            'flex items-center justify-between px-3 py-2 gap-3',
            idx !== rows.length - 1 && 'border-b border-border/30',
            accent ? 'bg-warning-subtle/60' : 'bg-background',
          )}>
            <div className="flex items-center gap-2 min-w-0">
              <Icon className={cn('size-3.5 shrink-0', accent ? 'text-amber-600' : 'text-muted-foreground')} aria-hidden="true" />
              <span className="text-body-sm text-muted-foreground truncate">{label}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={cn('text-body font-bold tabular-nums', accent ? 'text-warning-emphasis' : 'text-foreground')}>{value}</span>
              <span className="text-caption-sm text-muted-foreground">{note}</span>
            </div>
          </div>
        ))}
      </div>
      {issues.length > 0 && (
        <div className="rounded-xl border border-border/40 px-3 py-2.5 flex flex-col gap-1.5">
          {issues.map(issue => (
            <div key={issue.code} className="flex items-start gap-2">
              <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-micro font-bold uppercase shrink-0',
                issue.severity === 'ERROR'   ? 'bg-destructive-subtle text-destructive-emphasis border-destructive-border' :
                issue.severity === 'WARNING' ? 'bg-warning-subtle text-warning-emphasis border-warning-border' :
                                               'bg-info-subtle text-blue-600 border-info-border')}>
                {issue.severity}
              </span>
              <p className="text-caption text-foreground">
                <span className="font-semibold">{issue.affectedCount} row{issue.affectedCount !== 1 ? 's' : ''}</span>
                {' — '}{issue.description}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── FCL split bar ────────────────────────────────────────────────────────────

type BucketFilter = 'all' | 'stp' | 'nstp' | 'refer' | 'repair' | 'rejected'
  | 'repair_missing' | 'repair_malformed' | 'repair_other'
  | 'review_out_of_range' | 'review_age' | 'review_sa';

export function FclSplitBar({ members, fclByPlan, isLoading, activeFilter, onFilterChange, laneFilter = 'all' }: {
  members: CensusMember[];
  fclByPlan?: Record<string, number>;
  isLoading: boolean;
  activeFilter: BucketFilter;
  onFilterChange: (f: BucketFilter) => void;
  laneFilter?: 'all' | 'pricing' | 'repair' | 'review';
}) {
  if (isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-3 w-32" />
        <div className="grid grid-cols-3 gap-2"><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-16 rounded-xl" /></div>
      </div>
    );
  }
  const total = members.length;

  const stpCt      = members.filter(m => (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'STP').length;
  const nstpCt     = members.filter(m => (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'NSTP').length;
  const referCt    = members.filter(m => m.route === 'IN_ASSESSMENT').length;
  const repairCt   = members.filter(m => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED').length;
  const rejectedCt = members.filter(m => m.route === 'REJECTED').length;
  const repairMissingCt  = members.filter(m => m.df_reason === 'MISSING').length;
  const repairMalformedCt = members.filter(m => m.df_reason === 'MALFORMED').length;
  const reviewOutOfRangeCt = members.filter(m => m.df_reason === 'OUT_OF_RANGE').length;
  const reviewAgeCt = members.filter(m => m.df_blocks === 'CLASSIFICATION').length;
  const reviewSaCt  = members.filter(m => m.df_blocks === 'PRICING' || m.df_blocks === 'BOTH').length;

  type CardDef = { key: BucketFilter; label: string; count: number; textCls: string; activeCls: string };
  const allCards: CardDef[] = [
    { key: 'all',      label: 'All',          count: total,      textCls: 'text-foreground',            activeCls: 'border-foreground/60 bg-foreground/5' },
    { key: 'stp',      label: 'STP / FCL',    count: stpCt,      textCls: 'text-success-alt-emphasis',  activeCls: 'border-emerald-400 bg-success-alt-subtle' },
    { key: 'nstp',     label: 'NSTP resolved',count: nstpCt,     textCls: 'text-accent-2-emphasis',     activeCls: 'border-teal-400 bg-accent-2-subtle' },
    { key: 'refer',    label: 'Refer to UW',  count: referCt,    textCls: 'text-accent-3-emphasis',     activeCls: 'border-orange-400 bg-accent-3-subtle' },
    { key: 'repair',   label: 'Repair',       count: repairCt,   textCls: 'text-warning-emphasis',      activeCls: 'border-amber-400 bg-warning-subtle' },
    { key: 'rejected', label: 'Rejected',     count: rejectedCt, textCls: 'text-rose-700',              activeCls: 'border-rose-400 bg-rose-50' },
  ];
  const pricingCards: CardDef[] = [
    { key: 'all',  label: 'All',  count: stpCt + nstpCt, textCls: 'text-foreground',           activeCls: 'border-foreground/60 bg-foreground/5' },
    { key: 'stp',  label: 'STP',  count: stpCt,          textCls: 'text-success-alt-emphasis', activeCls: 'border-emerald-400 bg-success-alt-subtle' },
    { key: 'nstp', label: 'NSTP', count: nstpCt,         textCls: 'text-accent-2-emphasis',    activeCls: 'border-teal-400 bg-accent-2-subtle' },
  ];
  const repairCards: CardDef[] = [
    { key: 'repair',          label: 'All',                   count: repairCt,         textCls: 'text-foreground',         activeCls: 'border-foreground/60 bg-foreground/5' },
    { key: 'repair_missing',  label: 'Mandatory Fields Missing', count: repairMissingCt,  textCls: 'text-warning-emphasis',   activeCls: 'border-amber-400 bg-warning-subtle' },
    { key: 'repair_malformed',label: 'Wrong Format',          count: repairMalformedCt, textCls: 'text-amber-700',          activeCls: 'border-amber-300 bg-amber-50' },
  ];
  const reviewCards: CardDef[] = [
    { key: 'refer',               label: 'All',                    count: referCt,           textCls: 'text-foreground',         activeCls: 'border-foreground/60 bg-foreground/5' },
    { key: 'review_out_of_range', label: 'Out of plan boundaries', count: reviewOutOfRangeCt, textCls: 'text-accent-3-emphasis',  activeCls: 'border-orange-400 bg-accent-3-subtle' },
    { key: 'review_age',          label: 'Age above allowed limit',count: reviewAgeCt,        textCls: 'text-orange-700',         activeCls: 'border-orange-300 bg-orange-50' },
    { key: 'review_sa',           label: 'SA above allowed limit', count: reviewSaCt,         textCls: 'text-rose-700',           activeCls: 'border-rose-400 bg-rose-50' },
  ];

  const cards = laneFilter === 'pricing' ? pricingCards
    : laneFilter === 'repair' ? repairCards
    : laneFilter === 'review' ? reviewCards
    : allCards;

  const fclEntries = fclByPlan ? Object.entries(fclByPlan) : [];

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cards.length}, minmax(0, 1fr))` }}>
        {cards.map(card => {
          const isActive = activeFilter === card.key;
          const pct = total > 0 && card.key !== 'all' ? Math.round((card.count / total) * 100) : null;
          return (
            <button
              key={card.key}
              onClick={() => onFilterChange(card.key)}
              className={cn(
                'flex flex-col items-start px-3 py-2.5 rounded-xl border-2 text-left transition-all',
                isActive ? 'border-foreground/60 bg-foreground/5' : 'border-border/40 bg-background hover:border-border/70 hover:bg-muted/20',
              )}
            >
              <span className="text-caption-sm font-medium text-muted-foreground leading-tight truncate w-full">{card.label}</span>
              <div className="flex items-end justify-between w-full mt-0.5">
                <span className={cn('text-heading-sm font-bold tabular-nums leading-none', card.textCls)}>
                  {card.count}
                </span>
                {pct !== null && (
                  <span className="text-caption-sm text-muted-foreground tabular-nums">{pct}%</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Lane-completeness strip ──────────────────────────────────────────────────

const LANE_ITEMS: Array<{ key: keyof RouteSummary; label: string; cls: string }> = [
  { key: 'resolved',       label: 'Resolved',    cls: 'text-success-emphasis bg-success-subtle border-success-border'     },
  { key: 'resolvedAtBase', label: 'At Base',     cls: 'text-accent-2-emphasis bg-accent-2-subtle border-accent-2-border'        },
  { key: 'repair',         label: 'Repair',      cls: 'text-warning-emphasis bg-warning-subtle border-warning-border'     },
  { key: 'inAssessment',   label: 'Assessment',  cls: 'text-info-emphasis bg-info-subtle border-info-border'        },
  { key: 'rejected',       label: 'Rejected',    cls: 'text-destructive-emphasis bg-destructive-subtle border-destructive-border'           },
  { key: 'failed',         label: 'Failed',      cls: 'text-rose-800 bg-rose-100 border-rose-300'       },
  { key: 'pending',        label: 'Pending',     cls: 'text-muted-foreground bg-muted/50 border-border' },
];

function LaneCompletenessStrip({ batch, isLoading }: { batch?: CensusBatch; isLoading: boolean }) {
  if (isLoading || !batch) {
    return (
      <div className="flex flex-wrap gap-2 px-4 py-2.5 rounded-xl border border-border/40 bg-muted/10">
        {[1,2,3,4].map(i => <Skeleton key={i} className="h-6 w-20 rounded-md" />)}
        <Skeleton className="ml-auto h-4 w-32" />
      </div>
    );
  }
  const rs  = batch.routeSummary;
  const sum = rs.resolved + rs.resolvedAtBase + rs.repair + rs.inAssessment + rs.rejected + rs.failed + rs.pending;
  const ok  = sum === batch.rowsLoaded;
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-xl border border-border/40 bg-muted/10">
      <span className="text-caption-sm font-semibold uppercase tracking-wide text-muted-foreground shrink-0 mr-1">Lanes</span>
      {LANE_ITEMS.map(({ key, label, cls }) => {
        const val = rs[key];
        if (val === 0) return null;
        return (
          <span key={key} className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-caption-sm font-medium', cls)}>
            <span className="tabular-nums font-bold">{val.toLocaleString()}</span> {label}
          </span>
        );
      })}
      <span className="ml-auto flex items-center gap-1.5 text-caption">
        <span className="text-muted-foreground tabular-nums">
          Total: <span className="font-semibold text-foreground">{sum.toLocaleString()}</span>
        </span>
        {ok
          ? <CheckCircle2 className="size-3.5 text-green-600 shrink-0" />
          : <span className="flex items-center gap-1 text-warning-emphasis font-medium">
              <TriangleAlert className="size-3.5 shrink-0" /> Sum mismatch — expected {batch.rowsLoaded}
            </span>
        }
      </span>
    </div>
  );
}

// ─── UW Decisions metric strip ────────────────────────────────────────────────

type DecisionKey = 'STP_NOT_REFERRED' | 'PENDING' | UwDisposition;

const DECISION_TILES: Array<{ key: DecisionKey; label: string; tileCls: string; dotCls: string }> = [
  { key: 'STP_NOT_REFERRED',       label: 'STP',              tileCls: 'bg-success-subtle border-success-border',     dotCls: 'bg-green-500'   },
  { key: 'PENDING',                label: 'Pending',           tileCls: 'bg-info-subtle border-info-border',       dotCls: 'bg-blue-500'    },
  { key: 'APPROVED',               label: 'Approved',          tileCls: 'bg-success-alt-subtle border-success-alt-border', dotCls: 'bg-emerald-500' },
  { key: 'APPROVED_WITH_LOADING',  label: 'Appr. + Loading',   tileCls: 'bg-accent-2-subtle border-accent-2-border',       dotCls: 'bg-teal-500'    },
  { key: 'APPROVED_WITH_EXCLUSION',label: 'Appr. + Exclusion', tileCls: 'bg-sky-50 border-sky-200',         dotCls: 'bg-sky-500'     },
  { key: 'DECLINED',               label: 'Declined',          tileCls: 'bg-destructive-subtle border-destructive-border',         dotCls: 'bg-red-500'     },
  { key: 'COUNTER_OFFER',          label: 'Counter-offer',     tileCls: 'bg-accent-1-subtle border-accent-1-border',   dotCls: 'bg-violet-500'  },
  { key: 'POSTPONED',              label: 'Postponed',         tileCls: 'bg-warning-subtle border-warning-border',     dotCls: 'bg-amber-500'   },
];

function UwDecisionsStrip({ members, proposalId, isLoading }: {
  members: CensusMember[]; proposalId?: string; isLoading: boolean;
}) {
  const router = useRouter();
  const liveDisps = useAssessmentDispositionStore(s => s.dispositions);
  const [expanded, setExpanded] = useState<DecisionKey | null>(null);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border/40 p-4">
        <Skeleton className="h-3 w-36 mb-3" />
        <div className="flex gap-2 flex-wrap">{[1,2,3,4,5,6,7,8].map(i=><Skeleton key={i} className="h-16 w-20 rounded-xl"/>)}</div>
      </div>
    );
  }

  function getDecisionKey(m: CensusMember): DecisionKey | null {
    if (m.route !== 'IN_ASSESSMENT') {
      if ((m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'STP') return 'STP_NOT_REFERRED';
      return null;
    }
    const live = liveDisps[m.memberRef];
    if (live) return live.outcome as UwDisposition;
    if (m.uwDisposition) return m.uwDisposition;
    return 'PENDING';
  }

  const buckets = Object.fromEntries(DECISION_TILES.map(t => [t.key, [] as CensusMember[]])) as Record<DecisionKey, CensusMember[]>;
  for (const m of members) {
    const k = getDecisionKey(m);
    if (k && k in buckets) buckets[k].push(m);
  }

  const visibleTiles = DECISION_TILES.filter(t => buckets[t.key].length > 0 || t.key === 'PENDING');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {visibleTiles.map(tile => (
          <button key={tile.key}
            onClick={() => setExpanded(expanded === tile.key ? null : tile.key)}
            className={cn('flex flex-col items-start px-3 py-2.5 rounded-xl border transition-all min-w-[84px] text-left',
              tile.tileCls, expanded === tile.key ? 'ring-2 ring-offset-1 ring-ring' : 'hover:shadow-sm')}>
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className={cn('size-1.5 rounded-full', tile.dotCls)} />
              <span className="text-caption-sm font-semibold uppercase tracking-wide text-muted-foreground">{tile.label}</span>
            </div>
            <span className="text-heading font-bold tabular-nums text-foreground leading-none">{buckets[tile.key].length}</span>
            <span className="text-micro text-muted-foreground/70 mt-0.5">
              {expanded === tile.key ? '▲ collapse' : '▼ expand'}
            </span>
          </button>
        ))}
      </div>
      {expanded && buckets[expanded].length > 0 && (
        <div className="rounded-xl border border-border/40 overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 bg-muted/20 border-b border-border/20">
            <p className="text-caption font-semibold text-foreground">
              {DECISION_TILES.find(t => t.key === expanded)?.label} · {buckets[expanded].length} member{buckets[expanded].length !== 1 ? 's' : ''}
            </p>
            <button onClick={() => setExpanded(null)} className="text-muted-foreground hover:text-foreground transition-colors" aria-label="Collapse">
              <X className="size-3.5" />
            </button>
          </div>
          <div className="divide-y divide-border/10 max-h-64 overflow-y-auto">
            {buckets[expanded].map(m => (
              <div key={m.memberRef}
                className="flex items-center gap-3 px-3 py-2 hover:bg-muted/20 cursor-pointer transition-colors"
                onClick={() => proposalId && router.push(`/policy/proposals/${proposalId}/members/${m.memberRef}?tab=assessment&from=census`)}>
                <span className="font-mono text-caption-sm text-muted-foreground w-20 shrink-0">{m.memberRef}</span>
                <span className="text-body-sm font-medium text-foreground flex-1 truncate">{m.name}</span>
                <span className="text-caption-sm text-muted-foreground shrink-0">{m.planCode}</span>
                <span className="text-body-sm text-muted-foreground shrink-0 tabular-nums">{m.premium != null ? fmtINR(m.premium) : '—'}</span>
                <ChevronRight className="size-3 text-muted-foreground/40 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}


// ─── Virtualized roster ───────────────────────────────────────────────────────

export function VirtualizedRoster({
  members,
  totalRosterSize,
  proposalId,
  isLoading,
  laneFilter = 'all',
  inlineRepairEdits,
  inlineRepairErrors,
  onInlineRepairEdit,
  onInlineRepairSubmit,
}: {
  members: CensusMember[]; totalRosterSize: number;
  proposalId?: string; isLoading?: boolean;
  laneFilter?: 'all' | 'pricing' | 'repair' | 'review';
  inlineRepairEdits?: Record<string, string>;
  inlineRepairErrors?: Record<string, string>;
  onInlineRepairEdit?: (memberRef: string, value: string) => void;
  onInlineRepairSubmit?: (member: CensusMember) => void;
}) {
  const router    = useRouter();
  const parentRef = useRef<HTMLDivElement>(null);
  const ROW_H     = 44;

  const virtualizer = useVirtualizer({
    count: members.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_H,
    overscan: 15,
  });

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <div className="flex items-center gap-0 bg-muted/40 border-b border-border/30 px-1 py-2.5">
          {['Ref','Name / Identity','Plan','Class','Route','Excess','Premium','Open'].map(h => (
            <span key={h} className={cn('px-2 text-caption-sm font-semibold text-muted-foreground',
              h === 'Name / Identity' ? 'flex-1' : h === 'Premium' ? 'w-20 text-right' :
              h === 'Open' ? 'w-16 text-center' : 'w-24 shrink-0')}>{h}</span>
          ))}
        </div>
        {Array.from({ length: 8 }).map((_,i) => (
          <div key={i} className="flex items-center gap-0 px-1 py-2.5 border-b border-border/10">
            <Skeleton className="h-3 w-20 mx-2 shrink-0" />
            <div className="flex-1 px-2 space-y-1"><Skeleton className="h-3 w-32" /><Skeleton className="h-2.5 w-20" /></div>
            <Skeleton className="h-3 w-20 mx-2 shrink-0" />
            <Skeleton className="h-5 w-10 mx-2 shrink-0" />
            <Skeleton className="h-5 w-20 mx-2 shrink-0" />
            <Skeleton className="h-5 w-20 mx-2 shrink-0" />
            <Skeleton className="h-3 w-16 mx-2 shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  const HEADER_H = 40;
  const TABLE_VIEWPORT_H = 8 * ROW_H + HEADER_H;
  const isPricingLane      = laneFilter === 'pricing';
  const isRepairLane       = laneFilter === 'repair';
  const isReviewLane       = laneFilter === 'review';
  const useReferenceLayout = isPricingLane || isRepairLane || isReviewLane;

  return (
    <div className="rounded-2xl border border-border/40 bg-background overflow-hidden flex flex-col shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
      {/* Single container handles both x and y scroll — header is sticky inside it */}
      <div ref={parentRef} className="overflow-x-auto overflow-y-auto"
        style={{ height: TABLE_VIEWPORT_H, minHeight: TABLE_VIEWPORT_H, maxHeight: TABLE_VIEWPORT_H }}>
        {/* Sticky header */}
        <div className="sticky top-0 z-10 flex items-center gap-0 bg-muted border-b border-border/40 text-caption font-medium uppercase tracking-wider text-muted-foreground min-w-max">
          {useReferenceLayout ? (
            <>
              <div className="px-3 py-2.5 flex-1 min-w-[150px] sticky left-0 z-20 bg-muted">Member</div>
              <div className="px-3 py-2.5 w-16 shrink-0">Rel</div>
              <div className="px-3 py-2.5 w-12 shrink-0">Age</div>
              <div className="px-3 py-2.5 w-20 shrink-0">Plan</div>
              <div className="px-3 py-2.5 w-20 shrink-0 text-right">SI</div>
              <div className="px-3 py-2.5 w-20 shrink-0 text-right">Rate /1000</div>
              <div className="px-3 py-2.5 w-20 shrink-0 text-right">Premium</div>
              <div className="px-3 py-2.5 w-36 shrink-0">Lane / STP</div>
              <div className="px-3 py-2.5 w-24 shrink-0 text-right">Action</div>
            </>
          ) : (
            <>
              <div className="px-3 py-2.5 flex-1 min-w-[100px]">Name / Identity</div>
              <div className="px-3 py-2.5 w-16 shrink-0">Plan</div>
              <div className="px-3 py-2.5 w-12 shrink-0 text-center">Class</div>
              <div className="px-3 py-2.5 w-28 shrink-0">Route</div>
              <div className="px-3 py-2.5 w-28 shrink-0">Excess</div>
              <div className="px-3 py-2.5 w-20 shrink-0 text-right">Premium</div>
              <div className="px-3 py-2.5 w-28 shrink-0 text-center">Open</div>
              <div className="w-6 shrink-0" />
            </>
          )}
        </div>
        {/* Virtual rows / empty state */}
        {members.length === 0 ? (
          <div
            className="flex items-center justify-center text-center text-body-sm text-muted-foreground"
            style={{ height: TABLE_VIEWPORT_H - HEADER_H }}
          >
            No members available in this lane.
          </div>
        ) : (
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map(vRow => {
            const m = members[vRow.index];
            const mAny = m as CensusMember & { relation?: string; relationship?: string; requestedCover?: number };
            const relation = mAny.relation ?? mAny.relationship ?? '-';
            const siValue = m.coverUnderReview ?? mAny.requestedCover ?? null;
            const ratePerThousand = (m.premium != null && siValue && siValue > 0)
              ? Number(((m.premium * 1000) / siValue).toFixed(1))
              : null;
            return (
              <div key={vRow.key} data-index={vRow.index} ref={virtualizer.measureElement}
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${vRow.start}px)` }}
                className="group relative flex items-center gap-0 border-b border-border/40 last:border-b-0 bg-background hover:bg-[#f9f9fa] cursor-pointer transition-colors"
                onClick={() => proposalId && router.push(`/policy/proposals/${proposalId}/members/${m.memberRef}?from=census`)}>
                {isPricingLane ? (
                  <>
                    <div className="px-3 py-2 flex-1 min-w-[150px] min-w-0 sticky left-0 z-10 bg-background group-hover:bg-[#f9f9fa] transition-colors">
                      <p className="text-body-sm font-medium text-foreground truncate">{m.name}</p>
                      <p className="text-caption-sm text-muted-foreground">{m.memberRef}</p>
                    </div>
                    <div className="px-3 py-2 w-16 shrink-0 text-body-sm text-foreground">{relation}</div>
                    <div className="px-3 py-2 w-12 shrink-0 text-body-sm text-foreground">{m.age}</div>
                    <div className="px-3 py-2 w-20 shrink-0 text-body-sm font-semibold text-foreground uppercase tracking-wide">{m.planCode}</div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {siValue != null ? fmtINR(siValue) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {ratePerThousand != null ? ratePerThousand.toFixed(1) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm font-medium text-foreground">
                      {m.premium != null ? fmtINR(m.premium) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-36 shrink-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-success-subtle text-success-emphasis border-success-border">Pricing</span>
                        <ClassificationChip cls={m.classification} />
                      </div>
                    </div>
                    <div className="px-3 py-2 w-24 shrink-0 text-right" />
                  </>
                ) : isReviewLane ? (
                  <>
                    <div className="px-3 py-2 flex-1 min-w-[150px] min-w-0 sticky left-0 z-10 bg-background group-hover:bg-[#f9f9fa] transition-colors">
                      <p className="text-body-sm font-medium text-foreground truncate">{m.name}</p>
                      <p className="text-caption-sm text-muted-foreground">{m.memberRef}</p>
                    </div>
                    <div className="px-3 py-2 w-16 shrink-0 text-body-sm text-foreground">{relation}</div>
                    <div className="px-3 py-2 w-12 shrink-0 text-body-sm text-foreground">{m.age}</div>
                    <div className="px-3 py-2 w-20 shrink-0 text-body-sm font-semibold text-foreground uppercase tracking-wide">{m.planCode}</div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {siValue != null ? fmtINR(siValue) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {ratePerThousand != null ? ratePerThousand.toFixed(1) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm font-medium text-foreground">
                      {m.premium != null ? fmtINR(m.premium) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-36 shrink-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-bold tracking-wide bg-info-subtle text-info-foreground border-info-border">REVIEW</span>
                        <span className="text-caption-sm text-muted-foreground">
                          {m.df_blocks === 'CLASSIFICATION' ? 'Age above limit'
                            : (m.df_blocks === 'PRICING' || m.df_blocks === 'BOTH') ? 'SA above plan max'
                            : m.df_reason === 'OUT_OF_RANGE' ? 'Out of range'
                            : m.df_fieldName ?? ''}
                        </span>
                        <span className="text-caption-sm font-semibold text-muted-foreground">
                          {m.df_blocks === 'CLASSIFICATION' ? '→ UW' : '→ EXCEPTION'}
                        </span>
                      </div>
                    </div>
                    <div className="px-3 py-2 w-24 shrink-0 text-right" />
                  </>
                ) : isRepairLane ? (
                  <>
                    <div className="px-3 py-2 flex-1 min-w-[150px] min-w-0 sticky left-0 z-10 bg-background group-hover:bg-[#f9f9fa] transition-colors">
                      <p className="text-body-sm font-medium text-foreground truncate">{m.name || <span className="italic text-muted-foreground">— missing —</span>}</p>
                      <p className="text-caption-sm text-muted-foreground">{m.memberRef}</p>
                    </div>
                    <div className="px-3 py-2 w-16 shrink-0 text-body-sm text-foreground">{relation}</div>
                    <div className="px-3 py-2 w-12 shrink-0 text-body-sm text-foreground">
                      {m.age ?? <Minus className="size-3 text-muted-foreground/50" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-body-sm font-semibold text-foreground uppercase tracking-wide">{m.planCode}</div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {siValue != null
                        ? fmtINR(siValue)
                        : <span className="text-warning-foreground font-medium text-caption-sm">missing</span>}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {ratePerThousand != null ? ratePerThousand.toFixed(1) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm font-medium text-foreground">
                      {m.premium != null ? fmtINR(m.premium) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-36 shrink-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-bold tracking-wide bg-warning-subtle text-warning-foreground border-warning-border">REPAIR</span>
                        {m.df_fieldName && (
                          <span className="text-caption-sm text-muted-foreground">{m.df_fieldName} {m.df_reason === 'MISSING' ? 'missing' : m.df_reason === 'MALFORMED' ? 'invalid' : ''}</span>
                        )}
                      </div>
                    </div>
                    <div className="px-3 py-2 w-24 shrink-0 flex justify-end" onClick={e => e.stopPropagation()}>
                      <div className="w-full flex flex-col items-end gap-1">
                        <input
                          type="text"
                          value={inlineRepairEdits?.[m.memberRef] ?? ''}
                          onChange={(e) => onInlineRepairEdit?.(m.memberRef, e.target.value)}
                          onBlur={() => onInlineRepairSubmit?.(m)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              e.stopPropagation();
                              onInlineRepairSubmit?.(m);
                            }
                          }}
                          placeholder={m.df_fieldName ? `Fix ${m.df_fieldName}` : 'Fix value'}
                          className={cn(
                            'h-7 w-full rounded border bg-warning-subtle/50 px-2 text-caption-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber-400',
                            inlineRepairErrors?.[m.memberRef] ? 'border-destructive-border' : 'border-amber-300',
                          )}
                          aria-label={`Repair value for ${m.memberRef}`}
                        />
                        {inlineRepairErrors?.[m.memberRef] && (
                          <p className="w-full text-left text-caption-sm text-destructive-emphasis">{inlineRepairErrors[m.memberRef]}</p>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-3 py-2 flex-1 min-w-[100px] min-w-0">
                      <p className="text-body-sm font-medium text-foreground truncate">{m.name}</p>
                      <p className="text-caption-sm text-muted-foreground">{m.memberRef} · {m.gender} · {m.age}y</p>
                    </div>
                    <div className="px-3 py-2 w-16 shrink-0">
                      <p className="text-body-sm font-medium text-foreground">{m.planCode}</p>
                    </div>
                    <div className="px-3 py-2 w-12 shrink-0 flex justify-center">
                      <ClassificationChip cls={m.classification} />
                    </div>
                    <div className="px-3 py-2 w-28 shrink-0"><RouteChip route={m.route} /></div>
                    <div className="px-3 py-2 w-28 shrink-0">
                      {m.excessStatus ? <ExcessStatusChip status={m.excessStatus} /> : <Minus className="size-3 text-muted-foreground/40" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm font-medium text-foreground">
                      {m.premium != null ? fmtINR(m.premium) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-28 shrink-0 flex justify-center">
                      {(m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED') ? (
                        <div className="w-full flex flex-col gap-1" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            value={inlineRepairEdits?.[m.memberRef] ?? ''}
                            onChange={(e) => onInlineRepairEdit?.(m.memberRef, e.target.value)}
                            onBlur={() => onInlineRepairSubmit?.(m)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                onInlineRepairSubmit?.(m);
                              }
                            }}
                            placeholder={m.df_fieldName ? `Fix ${m.df_fieldName}` : 'Fix value'}
                            className={cn(
                              'h-7 w-full rounded border bg-warning-subtle/50 px-2 text-caption-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber-400',
                              inlineRepairErrors?.[m.memberRef] ? 'border-destructive-border' : 'border-amber-300',
                            )}
                            aria-label={`Repair value for ${m.memberRef}`}
                          />
                          {inlineRepairErrors?.[m.memberRef] && (
                            <p className="text-caption-sm text-destructive-emphasis">{inlineRepairErrors[m.memberRef]}</p>
                          )}
                        </div>
                      ) : <OpenItemsBadge count={m.openItemsCount} />}
                    </div>
                    <div className="w-6 shrink-0 flex justify-center">
                      <ChevronRight className="size-3.5 text-muted-foreground/30 group-hover:text-muted-foreground transition-colors" />
                    </div>
                  </>
                )}
              </div>
            );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Census dropzone ──────────────────────────────────────────────────────────

function CensusDropzone({ onFiles, onQueueChange, quoteCensusFile, ref }: { onFiles: (files: File[]) => void; onQueueChange?: (count: number) => void; quoteCensusFile?: { fileName: string; rowCount: number; uploadedAt: string; uploadedBy: string }; ref?: React.Ref<{ open: () => void }> }) {
  const [dragging, setDragging]           = useState(false);
  const [selectedSource, setSelectedSource] = useState<'quote' | 'upload'>(quoteCensusFile ? 'quote' : 'upload');
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({ open: () => inputRef.current?.click() }));

  function pickFile(incoming: FileList | null) {
    if (!incoming || incoming.length === 0) return;
    const file = incoming[0];
    onQueueChange?.(1);
    onFiles([file]);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault(); setDragging(false);
    pickFile(e.dataTransfer.files);
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Row 1: Quote census file */}
      {quoteCensusFile && (
        <div
          className={cn(
            'rounded-xl border bg-background px-4 py-3 flex items-center gap-3 cursor-pointer transition-colors',
            selectedSource === 'quote'
              ? 'border-primary/50 hover:bg-muted/20'
              : 'border-border/40 hover:bg-muted/30',
          )}
          onClick={() => setSelectedSource('quote')}
          role="button" tabIndex={0}
          onKeyDown={e => e.key === 'Enter' && setSelectedSource('quote')}
        >
          <div className={cn(
            'size-4 rounded-full border-2 flex items-center justify-center shrink-0',
            selectedSource === 'quote' ? 'border-primary' : 'border-muted-foreground/30',
          )}>
            {selectedSource === 'quote' && <div className="size-2 rounded-full bg-primary" />}
          </div>
          <FileText className="size-4 text-muted-foreground shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-body font-medium text-foreground truncate">{quoteCensusFile.fileName}</p>
            <p className="text-caption-sm text-muted-foreground mt-0.5">
              {quoteCensusFile.rowCount.toLocaleString('en-IN')} rows
              {' · '}{quoteCensusFile.uploadedBy}
              {' · '}{relTime(quoteCensusFile.uploadedAt)}
            </p>
          </div>
          <Button
            size="sm" variant="outline"
            className="h-7 text-body-sm gap-1.5 shrink-0 text-muted-foreground"
            onClick={e => e.stopPropagation()}
          >
            <Download className="size-3" /> Download
          </Button>
        </div>
      )}

      {/* Row 2 (when quote file exists): Upload new census as radio row */}
      {/* Fallback (no quote file): classic dashed dropzone */}
      {quoteCensusFile ? (
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={cn(
            'rounded-xl border bg-background px-4 py-3 flex items-center gap-3 cursor-pointer transition-colors',
            dragging
              ? 'border-primary/50 bg-primary/5'
              : selectedSource === 'upload'
              ? 'border-primary/50 hover:bg-muted/20'
              : 'border-border/40 hover:bg-muted/30',
          )}
          role="button" tabIndex={0}
          onKeyDown={e => e.key === 'Enter' && inputRef.current?.click()}
        >
          <div className={cn(
            'size-4 rounded-full border-2 flex items-center justify-center shrink-0',
            selectedSource === 'upload' ? 'border-primary' : 'border-muted-foreground/30',
          )}>
            {selectedSource === 'upload' && <div className="size-2 rounded-full bg-primary" />}
          </div>
          <UploadCloud className={cn('size-4 shrink-0', dragging ? 'text-primary/60' : 'text-muted-foreground')} />
          <div className="flex-1 min-w-0">
            <p className={cn('text-body font-medium', selectedSource === 'upload' ? 'text-foreground' : 'text-muted-foreground')}>
              Upload new census
            </p>
            <p className="text-caption-sm text-muted-foreground/60 mt-0.5">
              {dragging ? 'Drop to upload…' : 'Drop a file here or click to browse · .csv, .xlsx, .xls'}
            </p>
          </div>
        </div>
      ) : (
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={cn(
            'rounded-xl border border-dashed border-border/40 bg-muted/10 flex flex-col items-center gap-2 py-14 text-center cursor-pointer transition-all duration-150 select-none',
            dragging ? 'border-primary/60 bg-primary/5 scale-[1.01]' : 'hover:border-primary/40 hover:bg-primary/5',
          )}
          role="button" tabIndex={0}
          onKeyDown={e => e.key === 'Enter' && inputRef.current?.click()}
          aria-label="Upload census file"
        >
          <UploadCloud className={cn('size-7 transition-colors', dragging ? 'text-primary/40' : 'text-muted-foreground/25')} />
          <p className="text-body font-medium text-muted-foreground/60">{dragging ? 'Drop to upload' : 'No census loaded'}</p>
          <p className="text-caption text-muted-foreground/40">Drop a file here or click to browse</p>
        </div>
      )}

      <input ref={inputRef} type="file" accept=".csv,.xlsx,.xls" className="sr-only"
        onChange={e => { pickFile(e.target.files); e.target.value = ''; }} tabIndex={-1} />
    </div>
  );
}

// ─── UW-view components ───────────────────────────────────────────────────────

function UwTriggerChip({ trigger }: { trigger: UwTrigger }) {
  const cfg = TRIGGER_CFG[trigger];
  return <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium', cfg.cls)}>{cfg.label}</span>;
}
function AuthBandChip({ band }: { band: AuthorityBand }) {
  const cfg = AUTH_BAND_CFG[band];
  return <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-semibold', cfg.cls)}>{cfg.label}</span>;
}

function UwMemberTable({ members, totalRosterSize, proposalId }: {
  members: CensusMember[]; totalRosterSize: number; proposalId?: string;
}) {
  const router = useRouter();
  if (members.length === 0) return null;
  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-body-sm">
          <thead>
            <tr className="bg-muted/40 border-b border-border/30">
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-24">Ref</th>
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground">Name</th>
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-52">Triggers</th>
              <th className="px-3 py-2.5 text-left font-semibold text-muted-foreground w-28">Authority</th>
              <th className="px-3 py-2.5 text-right font-semibold text-muted-foreground w-32">Cover Under Review</th>
              <th className="px-3 py-2.5 text-right font-semibold text-muted-foreground w-20">Elapsed</th>
              <th className="w-6" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/15">
            {members.map(m => {
              const el      = m.caseOpenedAt ? uwElapsed(m.caseOpenedAt) : null;
              const blocking = m.blockingDependency;
              return (
                <tr key={m.memberRef} className="hover:bg-muted/20 cursor-pointer transition-colors group"
                  onClick={() => router.push(`/policy/proposals/${proposalId ?? ''}/members/${m.memberRef}?tab=assessment`)}>
                  <td className="px-3 py-2 font-mono text-muted-foreground text-caption-sm">{m.memberRef}</td>
                  <td className="px-3 py-2">
                    <p className="font-medium text-foreground">{m.name}</p>
                    <p className="text-caption-sm text-muted-foreground">{m.gender} · {m.age}y · {m.planCode}</p>
                    {blocking && (
                      <p className="flex items-center gap-1 text-caption-sm text-amber-600 mt-0.5">
                        <AlertCircle className="size-2.5 shrink-0" />
                        {blocking === 'MEDICAL_EVIDENCE' ? 'Waiting on medical evidence' : 'Waiting on additional info'}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {(m.triggers ?? []).slice(0,2).map(t => <UwTriggerChip key={t} trigger={t} />)}
                      {(m.triggers ?? []).length > 2 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-muted text-muted-foreground border-border">
                          +{(m.triggers ?? []).length - 2}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2">{m.authorityBand && <AuthBandChip band={m.authorityBand} />}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-medium">
                    {m.coverUnderReview != null && m.coverUnderReview > 0
                      ? <span className="text-foreground">{fmtINR(m.coverUnderReview)}</span>
                      : <span className="text-muted-foreground text-caption-sm">Full cover</span>
                    }
                  </td>
                  <td className="px-3 py-2 text-right">
                    {el ? (
                      <span className={cn('tabular-nums font-medium', el.isOverdue ? 'text-red-600' : 'text-muted-foreground')}>
                        {el.text}{el.isOverdue && <span className="ml-1 text-micro font-bold uppercase"> OD</span>}
                      </span>
                    ) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                  </td>
                  <td className="px-2 py-2"><ChevronRight className="size-3.5 text-muted-foreground/30 group-hover:text-muted-foreground transition-colors" /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {members.length < totalRosterSize && (
        <div className="px-4 py-2 border-t border-border/20 bg-muted/10 text-caption-sm text-muted-foreground text-center">
          Showing {members.length.toLocaleString()} sample · Full roster: {totalRosterSize.toLocaleString()} (prototype)
        </div>
      )}
    </div>
  );
}

function UwCensusView({ members, totalRosterSize, proposalId }: {
  members: CensusMember[]; totalRosterSize: number; proposalId?: string;
}) {
  const [assessmentOnly, setAssessmentOnly] = useState(true);
  const [search, setSearch] = useState('');
  const assessmentCount = members.filter(m => m.route === 'IN_ASSESSMENT').length;
  const filtered = useMemo(() => {
    let list = assessmentOnly ? members.filter(m => m.route === 'IN_ASSESSMENT') : members;
    if (search.trim()) { const q = search.trim().toLowerCase(); list = list.filter(m => m.name.toLowerCase().includes(q) || m.memberRef.toLowerCase().includes(q)); }
    return [...list].sort((a,b) => {
      if (a.blockingDependency && !b.blockingDependency) return 1;
      if (!a.blockingDependency && b.blockingDependency) return -1;
      return (a.caseOpenedAt ? new Date(a.caseOpenedAt).getTime() : 0) - (b.caseOpenedAt ? new Date(b.caseOpenedAt).getTime() : 0);
    });
  }, [members, assessmentOnly, search]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-body font-semibold text-foreground">Assessment Worklist</h3>
        <p className="text-body-sm text-muted-foreground mt-0.5">Members currently in UW assessment. Click a row to open the Assessment tab.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <input type="text" placeholder="Search name or ref…" value={search} onChange={e => setSearch(e.target.value)}
            className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-body-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        </div>
        <span className="text-body-sm text-muted-foreground">{filtered.length} shown</span>
        <label className="flex items-center gap-2 cursor-pointer ml-auto select-none">
          <button role="switch" aria-checked={assessmentOnly} onClick={() => setAssessmentOnly(v => !v)}
            className={cn('relative inline-flex h-4 w-7 items-center rounded-full transition-colors', assessmentOnly ? 'bg-primary' : 'bg-input')}>
            <span className={cn('inline-block size-3 rounded-full bg-white shadow transition-transform', assessmentOnly ? 'translate-x-3.5' : 'translate-x-0.5')} />
          </button>
          <span className="text-body-sm text-muted-foreground">{assessmentOnly ? `Needs review (${assessmentCount})` : 'Full roster'}</span>
        </label>
      </div>
      {filtered.length === 0 && (
        <div className="rounded-xl border border-border/40 px-4 py-10 flex flex-col items-center gap-2 text-muted-foreground">
          {assessmentOnly && assessmentCount === 0 ? (
            <><CheckCircle2 className="size-6 text-green-500" /><p className="text-body font-medium text-success-emphasis">No members in assessment</p>
              <button onClick={() => setAssessmentOnly(false)} className="text-body-sm text-primary hover:underline">Show full roster</button></>
          ) : <><Search className="size-5" /><p className="text-body">No members match &ldquo;{search}&rdquo;</p>
              <button onClick={() => setSearch('')} className="text-body-sm text-primary hover:underline">Clear search</button></>}
        </div>
      )}
      {filtered.length > 0 && <UwMemberTable members={filtered} totalRosterSize={totalRosterSize} proposalId={proposalId} />}
    </div>
  );
}

// ─── Repair row status badge ──────────────────────────────────────────────────

function RepairRowStatusBadge({ outcome, bypassed }: { outcome?: DataFixOutcome; bypassed: boolean }) {
  if (outcome?.phase === 'FIXED')       return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-success-subtle text-success-emphasis border-success-border"><CheckCircle2 className="size-2.5" /> Fixed</span>;
  if (outcome?.phase === 'EXHAUSTED')   return <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-red-100 text-red-800 border-red-300">Exhausted</span>;
  if (outcome?.phase === 'STILL_GAPPED')return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-warning-subtle text-warning-emphasis border-warning-border"><AlertTriangle className="size-2.5" /> Still gapped</span>;
  if (outcome?.phase === 'CHECKING')    return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-info-subtle text-blue-600 border-info-border"><Loader2 className="size-2.5 animate-spin" /> Checking</span>;
  if (bypassed) return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border"><ShieldOff className="size-2.5" /> Bypassed, open</span>;
  return <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-warning-subtle text-warning-emphasis border-warning-border">Open</span>;
}

// ─── Census repair grid ───────────────────────────────────────────────────────

type RepairFilterKey = 'ALL' | 'MISSING' | 'MALFORMED' | 'OUT_OF_RANGE' | 'BLOCKS_PRICING' | 'BLOCKS_CLASS';

const REPAIR_FILTERS: Array<{ key: RepairFilterKey; label: string }> = [
  { key: 'ALL',           label: 'All issues'      },
  { key: 'MISSING',       label: 'Missing field'   },
  { key: 'MALFORMED',     label: 'Malformed value' },
  { key: 'OUT_OF_RANGE',  label: 'Out of range'    },
  { key: 'BLOCKS_PRICING',label: 'Blocks pricing'  },
  { key: 'BLOCKS_CLASS',  label: 'Blocks class.'   },
];

function CensusRepairGrid({ members, proposalId, exceptionsOnly, search, filterKey, onFilterKeyChange }: {
  members: CensusMember[]; proposalId?: string; exceptionsOnly: boolean; search: string;
  filterKey: RepairFilterKey; onFilterKeyChange: (k: RepairFilterKey) => void;
}) {
  const [edits,      setEdits]      = useState<Record<string, string>>({});
  const [rowResults, setRowResults] = useState<Record<string, DataFixOutcome>>({});
  const [savingIds,  setSavingIds]  = useState<Set<string>>(new Set());
  const [reUploadOpen, setReUploadOpen] = useState(false);
  const reUploadRef = useRef<HTMLInputElement>(null);

  const dataFixOutcomes = useDataFixStore(s => s.outcomes);
  const submitFix       = useDataFixStore(s => s.submitFix);
  const bypassRequests  = usePricingBypassStore(s => s.requests);
  const bypassApproved  = useMemo(
    () => proposalId != null && Object.values(bypassRequests).some(r => r.proposalId === proposalId && r.status === 'APPROVED'),
    [bypassRequests, proposalId],
  );

  const repairRows = useMemo(() => {
    let list = members.filter(m => m.df_requirementId);
    if (exceptionsOnly) list = list.filter(m => m.route === 'REPAIR');
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(m => m.name.toLowerCase().includes(q) || m.memberRef.toLowerCase().includes(q));
    }
    // Apply filter chip
    if (filterKey === 'MISSING')       list = list.filter(m => m.df_reason === 'MISSING');
    if (filterKey === 'MALFORMED')     list = list.filter(m => m.df_reason === 'MALFORMED');
    if (filterKey === 'OUT_OF_RANGE')  list = list.filter(m => m.df_reason === 'OUT_OF_RANGE');
    if (filterKey === 'BLOCKS_PRICING')list = list.filter(m => m.df_blocks === 'PRICING' || m.df_blocks === 'BOTH');
    if (filterKey === 'BLOCKS_CLASS')  list = list.filter(m => m.df_blocks === 'CLASSIFICATION' || m.df_blocks === 'BOTH');
    return [...list].sort((a,b) => {
      const ua = a.df_blocks ? BLOCKS_CFG[a.df_blocks].urgency : 3;
      const ub = b.df_blocks ? BLOCKS_CFG[b.df_blocks].urgency : 3;
      return ua - ub;
    });
  }, [members, exceptionsOnly, search, filterKey]);

  const dirtyIds = repairRows
    .map(m => m.df_requirementId!)
    .filter(reqId => {
      if (!edits[reqId]?.trim()) return false;
      const outcome = dataFixOutcomes[reqId] ?? rowResults[reqId];
      if (outcome?.phase === 'FIXED' || outcome?.phase === 'EXHAUSTED' || outcome?.phase === 'CHECKING') return false;
      return !savingIds.has(reqId);
    });

  async function handleBatchSave() {
    const toSave = repairRows.filter(m => m.df_requirementId && dirtyIds.includes(m.df_requirementId));
    setSavingIds(new Set(toSave.map(m => m.df_requirementId!)));
    for (const m of toSave) {
      const reqId  = m.df_requirementId!;
      const value  = edits[reqId] ?? '';
      const rounds = m.df_repairRoundsUsed ?? 0;
      const cap    = m.df_repairRoundsMax ?? 3;
      submitFix(reqId, m.memberRef, value, rounds, cap).then(outcome => {
        setRowResults(prev => ({ ...prev, [reqId]: outcome }));
        setSavingIds(prev => { const s = new Set(prev); s.delete(reqId); return s; });
        if (outcome.phase === 'FIXED') setEdits(prev => { const e = { ...prev }; delete e[reqId]; return e; });
      });
    }
  }

  function downloadRepairSheet() {
    const rows = repairRows.map(m => [m.memberRef, m.name, m.df_fieldName ?? '', m.df_reason ?? '', m.df_currentValue ?? '']);
    const csv  = ['member_ref,name,field,reason,current_value', ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a'); a.href = url; a.download = 'repair_sheet.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  if (repairRows.length === 0 && filterKey === 'ALL') {
    return (
      <div className="rounded-xl border border-border/40 px-4 py-10 flex flex-col items-center gap-2 text-muted-foreground">
        <CheckCircle2 className="size-6 text-green-500" />
        <p className="text-body font-medium text-success-emphasis">No repair rows to show</p>
        <p className="text-body-sm">{exceptionsOnly ? 'No members in the REPAIR route.' : 'No members carry DATA_FIX requirements.'}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Re-upload dropzone (inline, collapsible) */}
      {reUploadOpen && (
        <div className="rounded-xl border border-dashed border-border/60 bg-muted/10 px-4 py-4 flex flex-col gap-2">
          <p className="text-caption font-semibold text-foreground">Re-upload corrected repair sheet</p>
          <p className="text-caption-sm text-muted-foreground">Upload the same CSV downloaded above with corrected values filled in.</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-7 text-body-sm" onClick={() => reUploadRef.current?.click()}>
              <UploadCloud className="size-3 mr-1.5" /> Choose file
            </Button>
            <button onClick={() => setReUploadOpen(false)} className="text-caption-sm text-muted-foreground hover:text-foreground ml-auto">Cancel</button>
          </div>
          <input ref={reUploadRef} type="file" accept=".csv,.xlsx" className="sr-only"
            onChange={() => setReUploadOpen(false)} />
        </div>
      )}

      {/* Batch save bar */}
      {dirtyIds.length > 0 && (
        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-warning-subtle border border-warning-border">
          <p className="text-body-sm text-warning-emphasis font-medium">
            {dirtyIds.length} unsaved edit{dirtyIds.length > 1 ? 's' : ''} — each row re-evaluates independently
          </p>
          <Button size="sm" onClick={handleBatchSave} className="h-7 text-body-sm gap-1.5 bg-amber-600 hover:bg-amber-700 text-white border-0">
            <Save className="size-3" /> Save {dirtyIds.length} change{dirtyIds.length > 1 ? 's' : ''}
          </Button>
        </div>
      )}
      {bypassApproved && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-accent-1-subtle border border-accent-1-border">
          <ShieldOff className="size-3.5 text-violet-600 mt-0.5 shrink-0" />
          <p className="text-caption text-accent-1-emphasis">
            <span className="font-semibold">Pricing bypass active</span> — rows marked &quot;Bypassed, open&quot; are priced via bypass but DATA_FIX is still required (BR-PRP-58).
          </p>
        </div>
      )}

      {/* Repair rows */}
      {repairRows.length === 0 ? (
        <div className="rounded-xl border border-border/40 px-4 py-8 flex flex-col items-center gap-2 text-muted-foreground">
          <Search className="size-5" />
          <p className="text-body">No repair rows match the selected filter.</p>
          <button onClick={() => onFilterKeyChange('ALL')} className="text-body-sm text-primary hover:underline">Clear filter</button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {repairRows.map(m => {
            const reqId   = m.df_requirementId!;
            const outcome = dataFixOutcomes[reqId] ?? rowResults[reqId];
            const isSaving = savingIds.has(reqId);
            const isDone   = outcome?.phase === 'FIXED' || outcome?.phase === 'EXHAUSTED';
            const editVal  = edits[reqId] ?? '';
            const blocksInfo = m.df_blocks ? BLOCKS_CFG[m.df_blocks] : null;
            const roundsUsed = outcome ? outcome.roundsUsed : (m.df_repairRoundsUsed ?? 0);
            const roundsCap  = m.df_repairRoundsMax ?? 3;
            const isBypassed = bypassApproved && (m.df_blocks === 'PRICING' || m.df_blocks === 'BOTH') && outcome?.phase !== 'FIXED';
            return (
              <div key={m.memberRef} className={cn(
                'rounded-xl border bg-background px-4 py-3 flex flex-col gap-2.5',
                isBypassed ? 'border-l-2 border-l-violet-500 border-border/40' : 'border-border/40',
              )}>
                {/* Row 1: identity + blocks badge */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-body-sm font-semibold text-foreground truncate">{m.name}</span>
                    <span className="font-mono text-caption-sm text-muted-foreground shrink-0">{m.memberRef}</span>
                    <span className="text-caption-sm text-muted-foreground shrink-0">{m.gender} · {m.age}y · {m.planCode}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {blocksInfo && (
                      <>
                        <span className="text-caption-sm text-muted-foreground">Blocks</span>
                        <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium', blocksInfo.cls)}>{blocksInfo.label}</span>
                      </>
                    )}
                    {isBypassed && <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded border text-micro font-medium bg-accent-1-subtle text-violet-600 border-accent-1-border"><ShieldOff className="size-2 shrink-0" /> bypass</span>}
                  </div>
                </div>

                {/* Row 2: field + reason + current value → input (inline) */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 text-caption shrink-0">
                    <span className="font-medium text-foreground">{m.df_fieldName ?? '—'}</span>
                    <span className="text-muted-foreground/40">·</span>
                    <span className="text-muted-foreground">{m.df_reason ? REASON_LABELS[m.df_reason] : '—'}</span>
                  </div>
                  {m.df_currentValue != null && (
                    <span className="inline-flex items-center px-2 py-1 rounded bg-muted border border-border/60 text-muted-foreground font-mono text-caption shrink-0">
                      {m.df_currentValue || <em className="not-italic text-muted-foreground/50">empty</em>}
                    </span>
                  )}
                  {m.df_currentValue != null && <ArrowRight className="size-3 text-muted-foreground/40 shrink-0" />}
                  {isDone ? (
                    <span className="text-caption text-muted-foreground font-mono">{outcome?.lastSubmittedValue ?? '—'}</span>
                  ) : isSaving ? (
                    <div className="flex items-center gap-1.5 text-caption text-blue-600"><Loader2 className="size-3 animate-spin" /> Checking…</div>
                  ) : (
                    <input type="text" value={editVal}
                      onChange={e => setEdits(prev => ({ ...prev, [reqId]: e.target.value }))}
                      placeholder="Type corrected value…"
                      className={cn('h-7 flex-1 min-w-0 rounded border bg-background px-2 text-caption focus:outline-none focus:ring-1 focus:ring-ring',
                        editVal.trim() ? 'border-amber-300 bg-warning-subtle/60 focus:ring-amber-400' : 'border-input hover:border-ring/40')}
                      aria-label={`Corrected ${m.df_fieldName ?? 'value'} for ${m.memberRef}`} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="text-caption-sm text-muted-foreground sr-only">
        {repairRows.length} repair row{repairRows.length !== 1 ? 's' : ''} shown
      </p>
    </div>
  );
}


// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_TOTAL = 1_240;

function _buildMockMembers(): CensusMember[] {
  const plans = [
    { code: 'GRP-TERM-A', label: 'Group Term Life – Plan A' },
    { code: 'GRP-MED-B',  label: 'Group Medical – Plan B'  },
    { code: 'GRP-GCI-C',  label: 'Group CI – Plan C'       },
  ];
  const firstNames = ['Aarav','Diya','Ishaan','Kavya','Arjun','Priya','Rohan','Sneha','Vikram','Ananya'];
  const lastNames  = ['Sharma','Patel','Mehta','Kumar','Singh','Joshi','Verma','Nair','Reddy','Iyer'];
  const genders    = ['M','F','M','F','M'] as const;
  const distribution: { route: MemberRoute; cls: 'STP'|'NSTP'; count: number; items?: number; excess?: ExcessStatus }[] = [
    { route: 'RESOLVED',         cls: 'STP',  count: 25, items: 0                      },
    { route: 'RESOLVED_AT_BASE', cls: 'NSTP', count:  5, items: 1, excess: 'AUTO_BOUND' },
    { route: 'IN_ASSESSMENT',    cls: 'NSTP', count:  8, items: 3, excess: 'REVIEW_EXCESS' },
    { route: 'REPAIR',           cls: 'NSTP', count:  7, items: 2                      },
    { route: 'REJECTED',         cls: 'NSTP', count:  3, items: 0                      },
    { route: 'FAILED',           cls: 'NSTP', count:  2, items: 0                      },
  ];
  const members: CensusMember[] = [];
  let idx = 1;
  for (const { route, cls, count, items = 0, excess } of distribution) {
    for (let i = 0; i < count; i++) {
      const fn   = firstNames[(idx * 7) % firstNames.length];
      const ln   = lastNames[(idx * 3) % lastNames.length];
      const plan = plans[idx % plans.length];
      members.push({
        memberRef: `M-${String(idx).padStart(5,'0')}`,
        name: `${fn} ${ln}`, age: 25 + (idx % 35), gender: genders[idx % genders.length],
        planCode: plan.code, planLabel: plan.label,
        classification: cls, route, openItemsCount: items,
        premium: route === 'REJECTED' || route === 'FAILED' ? null : 1_200 + (idx * 137) % 9_800,
        excessStatus: excess,
      });
      idx++;
    }
  }
  return members;
}

const MOCK_MEMBERS_50 = _buildMockMembers();

const UW_OVERLAY: Array<Partial<CensusMember>> = [
  { triggers: ['ABOVE_LIMIT'],                       authorityBand: 'L1',                   coverUnderReview: 1_500_000, caseOpenedAt: '2026-07-02T09:00:00Z', blockingDependency: null },
  { triggers: ['MEDICAL_AGE', 'DECLARED_CONDITION'], authorityBand: 'L2',                   coverUnderReview: 2_500_000, caseOpenedAt: '2026-07-01T14:00:00Z', blockingDependency: 'MEDICAL_EVIDENCE' },
  { triggers: ['SUM_INSURED'],                       authorityBand: 'L1',                   coverUnderReview:   800_000, caseOpenedAt: '2026-07-04T11:00:00Z', blockingDependency: null },
  { triggers: ['OCCUPATION'],                        authorityBand: 'L2',                   coverUnderReview: 1_200_000, caseOpenedAt: '2026-07-03T16:00:00Z', blockingDependency: 'ADDITIONAL_INFO' },
  { triggers: ['ABOVE_LIMIT', 'SUM_INSURED'],        authorityBand: 'MANAGER',              coverUnderReview: 5_000_000, caseOpenedAt: '2026-06-30T10:00:00Z', blockingDependency: null },
  { triggers: ['DECLARED_CONDITION'],                authorityBand: 'L1',                   coverUnderReview:   900_000, caseOpenedAt: '2026-07-05T09:00:00Z', blockingDependency: null },
  { triggers: ['ELIGIBILITY_BREACH'],                authorityBand: 'MANAGER',              coverUnderReview:         0, caseOpenedAt: '2026-06-28T14:00:00Z', blockingDependency: null },
  { triggers: ['MEDICAL_AGE'],                       authorityBand: 'REINSURANCE_REFERRAL', coverUnderReview: 8_500_000, caseOpenedAt: '2026-06-29T08:00:00Z', blockingDependency: 'MEDICAL_EVIDENCE' },
];

function enrichWithUwFields(members: CensusMember[]): CensusMember[] {
  let i = 0;
  return members.map(m => m.route === 'IN_ASSESSMENT' && i < UW_OVERLAY.length ? { ...m, ...UW_OVERLAY[i++] } : m);
}

const MOCK_MEMBERS_WITH_UW = enrichWithUwFields(MOCK_MEMBERS_50);

const REPAIR_OVERLAY: Partial<CensusMember>[] = [
  { df_requirementId:'df-mock-r01', df_fieldName:'Salary Amount',   df_reason:'OUT_OF_RANGE', df_blocks:'PRICING',       df_currentValue:'45,00,000',   df_repairRoundsUsed:0, df_repairRoundsMax:3 },
  { df_requirementId:'df-mock-r02', df_fieldName:'Date of Birth',   df_reason:'MALFORMED',    df_blocks:'BOTH',           df_currentValue:'32/13/89',    df_repairRoundsUsed:0, df_repairRoundsMax:3 },
  { df_requirementId:'df-mock-r03', df_fieldName:'Occupation Code', df_reason:'MISSING',      df_blocks:'CLASSIFICATION', df_currentValue:'',            df_repairRoundsUsed:0, df_repairRoundsMax:3 },
  { df_requirementId:'df-mock-r04', df_fieldName:'Plan Code',       df_reason:'MALFORMED',    df_blocks:'PRICING',        df_currentValue:'GTL-X-999',   df_repairRoundsUsed:1, df_repairRoundsMax:3 },
  { df_requirementId:'df-mock-r05', df_fieldName:'Sum Assured',     df_reason:'OUT_OF_RANGE', df_blocks:'PRICING',        df_currentValue:'9,99,99,999', df_repairRoundsUsed:0, df_repairRoundsMax:3 },
  { df_requirementId:'df-mock-r06', df_fieldName:'Gender Code',     df_reason:'MALFORMED',    df_blocks:'CLASSIFICATION', df_currentValue:'X',           df_repairRoundsUsed:0, df_repairRoundsMax:3 },
  { df_requirementId:'df-mock-r07', df_fieldName:'Employee ID',     df_reason:'MISSING',      df_blocks:'BOTH',           df_currentValue:'',            df_repairRoundsUsed:2, df_repairRoundsMax:3 },
];

function enrichWithRepairFields(members: CensusMember[]): CensusMember[] {
  let i = 0;
  return members.map(m => m.route === 'REPAIR' && i < REPAIR_OVERLAY.length ? { ...m, ...REPAIR_OVERLAY[i++] } : m);
}

const MOCK_MEMBERS_WITH_REPAIR = enrichWithRepairFields(MOCK_MEMBERS_50);

// ─── Mock stream hook ─────────────────────────────────────────────────────────

interface StreamState {
  batchRef: string; startedAt: string; lastUpdatedAt: string;
  rowsLoaded: number; rowsRejected: number;
  processingRate: number; isStalled: boolean; isDone: boolean;
}

function useMockStream(batchRef: string | null, _fileName: string | null): StreamState | null {
  const [state, setState] = useState<StreamState | null>(null);
  const stallHandled = useRef(false);
  const stallTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let isActive = true;
    if (!batchRef) { setState(null); stallHandled.current = false; return; }
    const startedAt = new Date().toISOString();
    stallHandled.current = false;
    setState({ batchRef, startedAt, lastUpdatedAt: startedAt, rowsLoaded: 0, rowsRejected: 0, processingRate: 0, isStalled: false, isDone: false });
    const id = setInterval(() => {
      setState(prev => {
        if (!prev || prev.isDone) { clearInterval(id); return prev; }
        const loaded = prev.rowsLoaded;
        const pct    = loaded / MOCK_TOTAL;
        if (pct >= 0.60 && pct < 0.62 && !stallHandled.current) {
          stallHandled.current = true;
          if (stallTimeoutRef.current) clearTimeout(stallTimeoutRef.current);
          stallTimeoutRef.current = setTimeout(() => {
            if (!isActive) return;
            setState(s => s ? { ...s, isStalled: false } : s);
            stallTimeoutRef.current = null;
          }, 800);
          return { ...prev, isStalled: true };
        }
        if (prev.isStalled) return prev;
        const tick       = 35 + Math.floor(Math.random() * 25);
        const newLoaded  = Math.min(loaded + tick, MOCK_TOTAL);
        const newRej     = prev.rowsRejected < 12 && newLoaded > 60 && Math.random() < 0.04 ? prev.rowsRejected + 1 : prev.rowsRejected;
        const elapsed    = (Date.now() - new Date(prev.startedAt).getTime()) / 60_000 || 0.001;
        const rate       = Math.round(newLoaded / elapsed);
        const isDone     = newLoaded >= MOCK_TOTAL;
        if (isDone) clearInterval(id);
        return { ...prev, rowsLoaded: newLoaded, rowsRejected: newRej, processingRate: rate, lastUpdatedAt: new Date().toISOString(), isDone };
      });
    }, 100);
    return () => {
      isActive = false;
      clearInterval(id);
      if (stallTimeoutRef.current) {
        clearTimeout(stallTimeoutRef.current);
        stallTimeoutRef.current = null;
      }
    };
  }, [batchRef]);

  return state;
}

// ─── CensusTabSkeleton ────────────────────────────────────────────────────────

export function CensusTabSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-6 w-full rounded-lg" />
      <Skeleton className="h-10 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <Skeleton className="h-9 w-full" />
        {Array.from({ length: 6 }).map((_,i) => (
          <div key={i} className="flex items-center gap-4 px-3 py-2.5 border-t border-border/10">
            <Skeleton className="h-3 w-20 shrink-0" />
            <Skeleton className="h-3 flex-1" />
            <Skeleton className="h-5 w-16 rounded shrink-0" />
            <Skeleton className="h-5 w-20 rounded shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── CensusTab ────────────────────────────────────────────────────────────────

const DEMO_PROPOSAL_IDS = new Set(['PRO-2026-0142', 'PRO-2026-0131', 'PRO-2026-0147', 'PRO-2026-0158']);
const _demoCensusPopulated = new Set<string>();

// Module-level cache — survives tab switches and proposal navigation within the session
type CensusStateCache = {
  phase: 'empty' | 'column-mapping' | 'streaming' | 'populated';
  batchRef: string | null;
  fileName: string | null;
  fileNames: string[];
};
const _censusStateCache = new Map<string, CensusStateCache>();

/**
 * Four-phase state machine:
 *  'empty'          — no file yet            → dropzone
 *  'column-mapping' — file chosen, pre-ingest → ColumnMappingPanel
 *  'streaming'      — ingest in flight        → FULL LAYOUT (isLoading per section)
 *  'populated'      — ingest complete         → FULL LAYOUT (live data)
 *
 * "Loading = completed layout": streaming and populated share the same JSX tree.
 * Each section accepts isLoading and renders skeletons while data is still arriving.
 * The user watches the same structure fill in — never sees two different UIs.
 */
export function CensusTab({ censusData, proposalId, quoteSnapshot, onPhaseChange }: {
  censusData?: CensusTabData;
  proposalId?: string;
  quoteSnapshot?: { quoteCensusFile?: { fileName: string; rowCount: number; uploadedAt: string; uploadedBy: string } };
  onPhaseChange?: (phase: 'empty' | 'column-mapping' | 'streaming' | 'populated') => void;
}) {
  // Role check ONLY — no other hooks here so early return is always safe
  const { role } = useRole();
  if (role === 'UNDERWRITER') {
    const mems  = enrichWithUwFields(censusData?.members ?? MOCK_MEMBERS_50);
    const rSize = censusData?.batch.rowsLoaded ?? MOCK_TOTAL;
    return <UwCensusView members={mems} totalRosterSize={rSize} proposalId={proposalId} />;
  }
  return (
    <CensusTabMain
      censusData={censusData}
      proposalId={proposalId}
      quoteSnapshot={quoteSnapshot}
      onPhaseChange={onPhaseChange}
    />
  );
}

/**
 * Inner component — all hooks here, no conditional returns.
 * Rendered by CensusTab for all non-UNDERWRITER roles.
 */
function CensusTabMain({ censusData, proposalId, quoteSnapshot, onPhaseChange }: {
  censusData?: CensusTabData;
  proposalId?: string;
  quoteSnapshot?: { quoteCensusFile?: { fileName: string; rowCount: number; uploadedAt: string; uploadedBy: string } };
  onPhaseChange?: (phase: 'empty' | 'column-mapping' | 'streaming' | 'populated') => void;
}) {
  const router = useRouter();
  const setGwpSnapshot = useProposalGwpStore((s) => s.setSnapshot);

  // Persist pricing inputs across tab switches (clears only on browser reload)
  const _pid = proposalId ?? '__unknown';
  const storeRepairInput = useCensusPricingInputStore((s) => s.inputs[_pid]?.repairInput ?? '');
  const storeReviewInput = useCensusPricingInputStore((s) => s.inputs[_pid]?.reviewInput ?? '');
  const setRepairInput   = useCensusPricingInputStore((s) => s.setRepairInput);
  const setReviewInput   = useCensusPricingInputStore((s) => s.setReviewInput);
  const repairInput = storeRepairInput;
  const reviewInput = storeReviewInput;

  const isDemoProposal         = DEMO_PROPOSAL_IDS.has(proposalId ?? '');
  const demoPreviouslyPopulated = isDemoProposal && !!proposalId && _demoCensusPopulated.has(proposalId);
  const _cached = proposalId ? _censusStateCache.get(proposalId) : undefined;

  const [phase,      setPhase]     = useState<'empty' | 'column-mapping' | 'streaming' | 'populated'>(
    _cached?.phase ??
    ((censusData && !isDemoProposal) ? 'populated'
      : demoPreviouslyPopulated      ? 'populated'
      : 'empty'),
  );
  const [batchRef,   setBatchRef]  = useState<string | null>(_cached?.batchRef ?? null);
  const [fileName,   setFileName]  = useState<string | null>(_cached?.fileName ?? null);
  const [fileNames,  setFileNames]  = useState<string[]>(_cached?.fileNames ?? []);
  const [showUpload, setShowUpload]= useState(false);
  const [activeView, setActiveView]= useState<'roster' | 'repair'>('roster');
  const [search,     setSearch]    = useState('');
  const [exceptionsOnly, setExceptionsOnly] = useState(false);
  const [bucketFilter, setBucketFilter]     = useState<BucketFilter>('all');
  const [repairFilter, setRepairFilter]     = useState<RepairFilterKey>('ALL');
  const [laneFilter, setLaneFilter]         = useState<'all' | 'pricing' | 'repair' | 'review'>('pricing');
  const [inlineRepairEdits, setInlineRepairEdits] = useState<Record<string, string>>({});
  const [inlineRepairErrors, setInlineRepairErrors] = useState<Record<string, string>>({});
  const repairUploadRef = useRef<HTMLInputElement>(null);
  const emptyDropzoneRef = useRef<{ open: () => void }>(null);
  const [dropzoneQueueCount, setDropzoneQueueCount] = useState(0);
  const [mappingReady, setMappingReady] = useState(false);

  // Persist key state to module-level cache so it survives tab/proposal navigation
  useEffect(() => {
    if (!proposalId) return;
    _censusStateCache.set(proposalId, { phase, batchRef, fileName, fileNames });
  }, [proposalId, phase, batchRef, fileName, fileNames]);

  // Notify parent of phase changes
  useEffect(() => { onPhaseChange?.(phase); }, [phase, onPhaseChange]);

  // Don't restart the mock stream when already populated (e.g. after tab switch / navigation)
  const stream = useMockStream(phase === 'populated' ? null : batchRef, fileName);

  // Auto-transition streaming → populated once the mock stream finishes
  useEffect(() => {
    if (stream?.isDone && phase === 'streaming') {
      const t = setTimeout(() => {
        if (isDemoProposal && proposalId) _demoCensusPopulated.add(proposalId);
        setPhase('populated');
      }, 600);
      return () => clearTimeout(t);
    }
  }, [stream?.isDone, phase, isDemoProposal, proposalId]);

  // Apply DATA_FIX store overrides to member routes
  const memberOverrides = useDataFixStore(s => s.memberOverrides);
  const resolveFixByFormat = useDataFixStore(s => s.resolveFixByFormat);
  const simulateUwApprovalToNstpResolved = useDataFixStore(s => s.simulateUwApprovalToNstpResolved);
  const simulateRepairToStpResolved = useDataFixStore(s => s.simulateRepairToStpResolved);
  const activeMembers = useMemo<CensusMember[]>(() => {
    const raw = censusData?.members ?? MOCK_MEMBERS_WITH_REPAIR;
    if (Object.keys(memberOverrides).length === 0) return raw;
    return raw.map(m => {
      const ov = memberOverrides[m.memberRef];
      if (!ov) return m;
      return { ...m, route: ov.route as MemberRoute, classification: (ov.classification ?? m.classification) as 'STP'|'NSTP', premium: ov.premium ?? m.premium, openItemsCount: ov.openItemsCount };
    });
  }, [censusData, memberOverrides]);

  const filteredRoster = useMemo(() => {
    let list = exceptionsOnly ? activeMembers.filter(isException) : activeMembers;
    if (laneFilter === 'pricing' && bucketFilter === 'all') {
      list = list.filter(m => m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE');
    }
    if (laneFilter === 'repair' && bucketFilter === 'all') {
      list = list.filter(m => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED');
    }
    if (laneFilter === 'review' && bucketFilter === 'all') {
      list = list.filter(m => m.route === 'IN_ASSESSMENT');
    }
    // Bucket filter from card selection
    if (bucketFilter !== 'all') {
      list = list.filter(m => {
        if (bucketFilter === 'stp')               return (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'STP';
        if (bucketFilter === 'nstp')              return (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'NSTP';
        if (bucketFilter === 'refer')             return m.route === 'IN_ASSESSMENT';
        if (bucketFilter === 'repair')            return m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED';
        if (bucketFilter === 'rejected')          return m.route === 'REJECTED';
        if (bucketFilter === 'repair_missing')    return m.df_reason === 'MISSING';
        if (bucketFilter === 'repair_malformed')  return m.df_reason === 'MALFORMED';
        if (bucketFilter === 'repair_other')      return (m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED') && m.df_reason !== 'MISSING' && m.df_reason !== 'MALFORMED';
        if (bucketFilter === 'review_out_of_range') return m.df_reason === 'OUT_OF_RANGE';
        if (bucketFilter === 'review_age')        return m.df_blocks === 'CLASSIFICATION';
        if (bucketFilter === 'review_sa')         return m.df_blocks === 'PRICING' || m.df_blocks === 'BOTH';
        return true;
      });
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(m => m.name.toLowerCase().includes(q) || m.memberRef.toLowerCase().includes(q) ||
        (m.route.toLowerCase().includes(q)));
    }
    return [...list].sort((a,b) => ROUTE_URGENCY[a.route] - ROUTE_URGENCY[b.route]);
  }, [activeMembers, exceptionsOnly, search, bucketFilter, laneFilter]);

  function downloadRepairCsv() {
    const repairRows = activeMembers.filter(m => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED');
    const header = ['member_ref', 'name', 'field', 'reason', 'current_value', 'corrected_value'];
    const rows = repairRows.map(m => [
      m.memberRef,
      m.name,
      m.df_fieldName ?? '',
      m.df_reason ?? '',
      m.df_currentValue ?? '',
      inlineRepairEdits[m.memberRef] ?? '',
    ]);
    const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [header, ...rows].map(r => r.map(v => esc(String(v))).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repair_sheet_${proposalId ?? 'proposal'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function uploadRepairCsv(file: File) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return;
    const parseRow = (line: string) => {
      const out: string[] = [];
      let cur = '';
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = !inQ;
        } else if (ch === ',' && !inQ) {
          out.push(cur);
          cur = '';
        } else cur += ch;
      }
      out.push(cur);
      return out.map(v => v.trim());
    };

    const headers = parseRow(lines[0]).map(h => h.toLowerCase());
    const refIdx = headers.findIndex(h => h === 'member_ref' || h === 'memberref' || h === 'member id');
    const valueIdx = headers.findIndex(h => h === 'corrected_value' || h === 'corrected value' || h === 'value' || h === 'fix_value');
    if (refIdx === -1 || valueIdx === -1) return;

    const next: Record<string, string> = {};
    for (let i = 1; i < lines.length; i++) {
      const cols = parseRow(lines[i]);
      const ref = cols[refIdx];
      const value = cols[valueIdx] ?? '';
      if (ref) next[ref] = value;
    }
    setInlineRepairEdits(prev => ({ ...prev, ...next }));
  }

  function applyInlineRepair(member: CensusMember) {
    const memberRef = member.memberRef;
    const value = (inlineRepairEdits[memberRef] ?? '').trim();
    const validation = validateInlineRepairValue(member.df_fieldName, value);
    if (!validation.ok) {
      setInlineRepairErrors(prev => ({ ...prev, [memberRef]: validation.message }));
      return;
    }

    const requirementId = member.df_requirementId ?? `inline-${memberRef}`;
    resolveFixByFormat(requirementId, memberRef, value, member.premium ?? undefined);
    setInlineRepairErrors(prev => {
      const next = { ...prev };
      delete next[memberRef];
      return next;
    });
    setInlineRepairEdits(prev => {
      const next = { ...prev };
      delete next[memberRef];
      return next;
    });
  }

  // Compute per-bucket premium totals for the single consolidated pricing panel
  const premiumBifurcation = useMemo<PremiumBifurcation>(() => ({
    stpTotal: activeMembers
      .filter(m => m.classification === 'STP' && m.route !== 'IN_ASSESSMENT' && m.premium != null)
      .reduce((s, m) => s + (m.premium ?? 0), 0),
    referredTotal: activeMembers
      .filter(m => m.route === 'IN_ASSESSMENT' && m.premium != null)
      .reduce((s, m) => s + (m.premium ?? 0), 0),
  }), [activeMembers]);

  // Derive a live pricing snapshot that reflects data-fix resolutions.
  // The API batch pricing is computed before any repairs; when a REPAIR member
  // is fixed (route → RESOLVED via memberOverrides) we add their resultPremium
  // to the aggregate and adjust the priced/gap counts accordingly.
  const livePricing = useMemo<CensusPricingData | undefined>(() => {
    if (!censusData?.pricing) {
      // Fallback for proposals without seeded pricing: derive from activeMembers
      if (!batchRef) return undefined;
      const priced = activeMembers.filter(m => (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.premium != null);
      const gap    = activeMembers.filter(m => m.route === 'IN_ASSESSMENT' || m.route === 'REPAIR' || m.route === 'FAILED');
      const agg    = priced.reduce((s, m) => s + (m.premium ?? 0), 0);
      return {
        requirementId:             'live-estimate',
        totalLives:                activeMembers.length,
        pricedLives:               priced.length,
        gapLives:                  gap.length,
        pricedAggregatePremium:    agg,
        bufferPct:                 12,
        projectedAggregatePremium: Math.round(agg * 1.12),
      };
    }
    const base = censusData.pricing;
    const fixedOverrides = Object.values(memberOverrides).filter(
      (ov) => ov.route === 'RESOLVED' || ov.route === 'RESOLVED_AT_BASE',
    );
    const additionalPricedLives = fixedOverrides.length;
    const additionalPremium     = fixedOverrides.reduce((s, ov) => s + (ov.premium ?? 0), 0);
    if (additionalPricedLives === 0) return base;
    const newAggregate = base.pricedAggregatePremium + additionalPremium;
    return {
      ...base,
      pricedLives:             base.pricedLives + additionalPricedLives,
      gapLives:                Math.max(0, base.gapLives - additionalPricedLives),
      pricedAggregatePremium:  newAggregate,
      projectedAggregatePremium: newAggregate * (1 + base.bufferPct / 100),
    };
  }, [censusData?.pricing, memberOverrides, batchRef, activeMembers]);

  const repairCountForPricing = useMemo(
    () => activeMembers.filter((m) => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED').length,
    [activeMembers],
  );
  const reviewCountForPricing = useMemo(
    () => activeMembers.filter((m) => m.route === 'IN_ASSESSMENT').length,
    [activeMembers],
  );

  const repairInputEffective = useMemo(() => {
    if (repairCountForPricing === 0) return '0';
    return repairInput;
  }, [repairInput, repairCountForPricing]);

  const reviewInputEffective = useMemo(() => {
    if (reviewCountForPricing === 0) return '0';
    return reviewInput;
  }, [reviewInput, reviewCountForPricing]);

  const repairAmountEffective = useMemo(
    () => parseFloat(repairInputEffective.replace(/,/g, '')) || 0,
    [repairInputEffective],
  );
  const reviewAmountEffective = useMemo(
    () => parseFloat(reviewInputEffective.replace(/,/g, '')) || 0,
    [reviewInputEffective],
  );

  const pricingActionsDisabled = useMemo(() => {
    const needsRepairInput = repairCountForPricing > 0;
    const needsReviewInput = reviewCountForPricing > 0;

    const hasRepairInput = repairInputEffective.trim().length > 0;
    const hasReviewInput = reviewInputEffective.trim().length > 0;

    return (needsRepairInput && !hasRepairInput) || (needsReviewInput && !hasReviewInput);
  }, [repairCountForPricing, reviewCountForPricing, repairInputEffective, reviewInputEffective]);

  // Keep proposal GWP snapshot in sync with census pricing in real time.
  useEffect(() => {
    if (!proposalId) return;

    if (!livePricing) {
      setGwpSnapshot(proposalId, {
        kind: 'gwp',
        amountInclGst: null,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    const totalBase = livePricing.pricedAggregatePremium + repairAmountEffective + reviewAmountEffective;
    const amountInclGst = totalBase > 0 ? Math.round(totalBase * 1.18) : null;
    const kind = amountInclGst == null
      ? 'gwp'
      : livePricing.gapLives === 0
        ? 'final'
        : 'provisional';

    setGwpSnapshot(proposalId, {
      kind,
      amountInclGst,
      updatedAt: new Date().toISOString(),
    });
  }, [proposalId, livePricing, repairAmountEffective, reviewAmountEffective, setGwpSnapshot]);

  // ── All remaining derived state & hooks must be declared BEFORE any early
  //    returns so hook call count is identical on every render.

  const isStreaming = phase === 'streaming' && !!stream && !stream.isDone;

  // Scale stream progress for the demo (12 actual members, not MOCK_TOTAL)
  const streamTotal   = censusData?.members?.length ? censusData.members.length : MOCK_TOTAL;
  const streamLoaded  = isDemoProposal && stream
    ? Math.min(streamTotal, Math.round((stream.rowsLoaded / MOCK_TOTAL) * streamTotal))
    : (stream?.rowsLoaded ?? 0);
  const streamRejected = isDemoProposal ? 0 : (stream?.rowsRejected ?? 0);

  // Live batch representation during streaming
  const liveBatch: CensusBatch | undefined = isStreaming && stream ? {
    batchRef: stream.batchRef, fileName: fileName ?? undefined, uploadedBy: 'Ops User',
    uploadedAt: stream.startedAt, lastProcessedAt: stream.lastUpdatedAt,
    rowsLoaded: streamLoaded, rowsRejected: streamRejected,
    rowsPending: streamTotal - streamLoaded, processingRatePerMin: stream.processingRate,
    isStalled: stream.isStalled,
    routeSummary: { resolved:0, resolvedAtBase:0, repair:0, inAssessment:0, rejected: streamRejected, failed:0, pending: streamLoaded - streamRejected },
  } : undefined;

  // Resolved batch (populated state or post-stream)
  const activeBatch: CensusBatch = censusData?.batch ?? liveBatch ?? {
    batchRef: stream?.batchRef ?? 'NR-2026-BATCH-001',
    fileName: fileName ?? undefined, uploadedBy: 'Ops User',
    uploadedAt: stream?.startedAt ?? new Date().toISOString(),
    lastProcessedAt: stream?.lastUpdatedAt ?? new Date().toISOString(),
    rowsLoaded: MOCK_TOTAL, rowsRejected: stream?.rowsRejected ?? 8, rowsPending: 0,
    processingRatePerMin: 0, isStalled: false,
    routeSummary: { resolved:25, resolvedAtBase:5, repair:7, inAssessment:8, rejected:3, failed:2, pending:0 },
  };

  // Rising member list during streaming
  const previewPool    = isDemoProposal ? (censusData?.members ?? []) : MOCK_MEMBERS_WITH_REPAIR;
  const risingMembers: CensusMember[] = isStreaming
    ? previewPool.slice(0, isDemoProposal ? streamLoaded : Math.min(MOCK_MEMBERS_50.length, Math.floor((stream?.rowsLoaded ?? 0) / 25)))
    : activeMembers;

  const displayMembers = isStreaming ? risingMembers : filteredRoster;
  const totalRosterSz  = activeBatch.rowsLoaded;

  // Use batch summary as the lane count source of truth for census cards.
  const summaryCounts = useMemo(() => {
    if (!isStreaming) {
      const total = activeMembers.length;
      const stp = activeMembers.filter(
        (m) => (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'STP',
      ).length;
      const nstp = activeMembers.filter(
        (m) => (m.route === 'RESOLVED' || m.route === 'RESOLVED_AT_BASE') && m.classification === 'NSTP',
      ).length;
      const review = activeMembers.filter((m) => m.route === 'IN_ASSESSMENT').length;
      const repair = activeMembers.filter((m) => m.route === 'REPAIR' || m.route === 'FAILED' || m.route === 'PENDING').length;
      const rejected = activeMembers.filter((m) => m.route === 'REJECTED').length;
      return { total, stp, nstp, review, repair, rejected };
    }

    const rs = activeBatch.routeSummary;
    const repair = rs.repair + rs.failed + rs.pending;
    const stp = Math.max(0, activeBatch.rowsLoaded - (rs.resolvedAtBase + rs.inAssessment + repair + rs.rejected));
    return {
      total: activeBatch.rowsLoaded,
      stp,
      nstp: rs.resolvedAtBase,
      review: rs.inAssessment,
      repair,
      rejected: rs.rejected,
    };
  }, [activeBatch, activeMembers, isStreaming]);

  // ── STATE 1: Empty ─────────────────────────────────────────────────────────
  if (phase === 'empty') {
    return (
      <div className="flex flex-col h-full">
        {/* Fixed header */}
        <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
          <h3 className="text-body font-semibold text-foreground">Census &amp; Members</h3>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" className="h-7 gap-1.5 text-body-sm text-muted-foreground" onClick={() => {
              const csv = [
                'member_ref,first_name,last_name,dob,gender,plan_code,sum_assured,annual_salary,occupation,nominee_name,nominee_relation',
                'M-00001,Aarav,Sharma,1990-04-12,M,GRP-TERM-A,500000,1200000,Software Engineer,Priya Sharma,Spouse',
              ].join('\n');
              const blob = new Blob([csv], { type: 'text/csv' });
              const url  = URL.createObjectURL(blob);
              const a    = document.createElement('a'); a.href = url; a.download = 'census_member_template.csv'; a.click();
              URL.revokeObjectURL(url);
            }}>
              <Download className="size-3.5" /> Download Template
            </Button>
            {quoteSnapshot?.quoteCensusFile ? (
              <Button size="sm" className="h-7 gap-1.5 text-body-sm" onClick={() => {
                const f = quoteSnapshot.quoteCensusFile!;
                setFileNames([f.fileName]);
                setFileName(f.fileName);
                setMappingReady(false);
                setPhase('column-mapping');
              }}>
                Proceed
              </Button>
            ) : (
              <Button size="sm" variant="outline" className="h-7 gap-1.5 text-body-sm" onClick={() => emptyDropzoneRef.current?.open()}>
                <Upload className="size-3" /> Upload Census File
              </Button>
            )}
          </div>
        </div>
        {/* Scrollable content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
          <CensusDropzone ref={emptyDropzoneRef} onQueueChange={setDropzoneQueueCount} quoteCensusFile={quoteSnapshot?.quoteCensusFile} onFiles={files => {
            const names = files.map(f => f.name);
            setFileNames(names);
            setFileName(names[0] ?? 'census_upload.xlsx');
            setMappingReady(false);
            setPhase('column-mapping');
          }} />
        </div>
      </div>
    );
  }

  // ── STATE 2: Column mapping ────────────────────────────────────────────────
  if (phase === 'column-mapping') {
    return (
      <div className="flex flex-col h-full">
        <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
          <h3 className="text-body font-semibold text-foreground">Census Intake</h3>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" className="h-7 text-body-sm text-muted-foreground"
              onClick={() => { setFileName(null); setFileNames([]); setPhase('empty'); }}
            >
              Cancel
            </Button>
            <Button size="sm" className="h-7 text-body-sm gap-1.5" disabled={!mappingReady} onClick={() => {
              const ref = isDemoProposal
                ? 'MFS-2026-BATCH-001'
                : `NR-2026-BATCH-${String(Math.floor(Math.random() * 900) + 100)}`;
              setBatchRef(ref);
              setPhase('streaming');
            }}>
              <CheckCircle2 className="size-3" /> Confirm
            </Button>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        <ColumnMappingPanel
          fileNames={fileNames.length > 0 ? fileNames : [fileName ?? 'census_upload.xlsx']}
          onReadyChange={setMappingReady}
          onConfirm={() => {
          const ref = isDemoProposal
            ? 'MFS-2026-BATCH-001'
            : `NR-2026-BATCH-${String(Math.floor(Math.random() * 900) + 100)}`;
          setBatchRef(ref);
          setPhase('streaming');
        }}
        onCancel={() => { setFileName(null); setFileNames([]); setPhase('empty'); }}
        />
        </div>
      </div>
    );
  }

  // ── STATES 3 & 4: Streaming and Populated — SAME LAYOUT ───────────────────
  //
  // The streaming state renders the full layout with isLoading=true per section.
  // As data arrives, sections fill in. The user never sees a layout swap.

  // Per-section loading gates: sections that need the full batch go dark until done
  const batchComplete  = !isStreaming;

  // Replace-upload panel (inside populated state)
  if (showUpload) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <p className="text-body font-semibold text-foreground">Upload replacement or additional batch</p>
          <button onClick={() => setShowUpload(false)} className="text-muted-foreground hover:text-foreground transition-colors" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <CensusDropzone quoteCensusFile={quoteSnapshot?.quoteCensusFile} onFiles={files => {
          const names = files.map(f => f.name);
          setFileNames(names);
          setFileName(names[0] ?? 'census_upload.xlsx');
          setShowUpload(false);
          setMappingReady(false);
          setPhase('column-mapping');
        }} />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">

      {/* Fixed header — same as empty state */}
      <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
        <h3 className="text-body font-semibold text-foreground">Census &amp; Members</h3>
        <div className="flex items-center gap-2 text-body-sm text-muted-foreground">
          <FileText className="size-3.5 shrink-0 opacity-50" />
          <span className="font-medium text-foreground truncate max-w-[200px]">
            {activeBatch.fileName ?? fileName ?? 'census_upload.xlsx'}
          </span>
          <span className="text-border">·</span>
          <span>
            {activeBatch.rowsLoaded.toLocaleString('en-IN')} rows
            {activeBatch.rowsRejected > 0 && <span className="text-red-500"> · {activeBatch.rowsRejected} rej.</span>}
          </span>
          <span className="text-border">·</span>
          <span>{activeBatch.uploadedAt ? (() => {
            const diff = Math.floor((Date.now() - new Date(activeBatch.uploadedAt).getTime()) / 60000);
            return diff < 60 ? `${diff}m ago` : diff < 1440 ? `${Math.floor(diff/60)}h ago` : `${Math.floor(diff/1440)}d ago`;
          })() : 'just now'}</span>
        </div>
      </div>
      {/* ── 2-column layout ─────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 flex gap-0 overflow-hidden px-4">

        {/* Left: members table */}
        <div className="flex-1 flex flex-col gap-4 min-w-0 pr-4 py-4 overflow-y-auto border-r border-border/40">

          {/* ── Full member roster title ─────────────────────────────── */}
          <div className="flex items-center justify-between gap-3">
            <p className="text-body font-semibold text-foreground">Full Member Roster</p>
            {censusData?.fclByPlan && Object.keys(censusData.fclByPlan).length > 0 && (
              <div className="flex gap-1.5 flex-wrap justify-end">
                {Object.entries(censusData.fclByPlan).map(([plan, limit]) => (
                  <div key={plan} className="inline-flex items-center rounded-lg bg-muted/40 border border-border/40 overflow-hidden text-body-sm">
                    <span className="px-2.5 py-1.5">
                      <span className="text-muted-foreground font-normal">Plan </span>
                      <span className="font-medium">{plan}</span>
                    </span>
                    <div className="w-px bg-border/60 self-stretch" />
                    <span className="px-2.5 py-1.5 tabular-nums">
                      <span className="text-muted-foreground font-normal">FCL </span>
                      <span className="font-semibold">{fmtINR(limit)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── Lane cards ──────────────────────────────────────────── */}
          {(() => {
            const stpCt      = summaryCounts.stp;
            const nstpCt     = summaryCounts.nstp;
            const pricedCt   = stpCt + nstpCt;
            const repairCt   = summaryCounts.repair;
            const referCt    = summaryCounts.review;
            const repairScoped = activeMembers.filter(m => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED');
            const missingCt  = repairScoped.filter(m => m.df_reason === 'MISSING').length;
            const malformedCt = repairScoped.filter(m => m.df_reason === 'MALFORMED').length;
            const otherRepairCt = Math.max(0, repairCt - missingCt - malformedCt);
            const ageBreachCt = activeMembers.filter(m => m.df_blocks === 'CLASSIFICATION').length;
            const saBreachCt  = activeMembers.filter(m => m.df_blocks === 'PRICING' || m.df_blocks === 'BOTH').length;
            const otherReviewCt = Math.max(0, referCt - ageBreachCt - saBreachCt);
            const fcl = censusData?.fclByPlan ? Object.values(censusData.fclByPlan)[0] : null;
            const stpPct  = pricedCt > 0 ? Math.round((stpCt  / pricedCt) * 100) : 0;
            const nstpPct = pricedCt > 0 ? Math.round((nstpCt / pricedCt) * 100) : 0;
            const repairMissingPct = repairCt > 0 ? Math.round((missingCt / repairCt) * 100) : 0;
            const repairMalformedPct = repairCt > 0 ? Math.round((malformedCt / repairCt) * 100) : 0;
            const repairOtherPct = repairCt > 0 ? Math.max(0, 100 - repairMissingPct - repairMalformedPct) : 0;
            const reviewAgePct = referCt > 0 ? Math.round((ageBreachCt / referCt) * 100) : 0;
            const reviewSaPct = referCt > 0 ? Math.round((saBreachCt / referCt) * 100) : 0;
            const reviewOtherPct = referCt > 0 ? Math.max(0, 100 - reviewAgePct - reviewSaPct) : 0;
            return (
              <div className="grid grid-cols-3 gap-3 pt-0.5 px-0.5">
                {/* Pricing lane */}
                <button type="button"
                  onClick={() => { setLaneFilter('pricing'); setBucketFilter('all'); }}
                  className={cn('flex flex-col rounded-xl border overflow-hidden transition-all text-left bg-background',
                    laneFilter === 'pricing'
                      ? 'border-emerald-400/60 bg-emerald-50/40 hover:border-emerald-400/70'
                      : 'border-emerald-300/50 hover:bg-emerald-50/20 hover:border-emerald-400/65')}>
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                    <div className="size-6 rounded-full flex items-center justify-center text-caption font-bold shrink-0 bg-emerald-500 text-white">
                      <IndianRupee className="size-3.5" aria-hidden />
                    </div>
                    <p className="text-body font-semibold flex-1 min-w-0 truncate text-foreground">Pricing lane</p>
                    <span className="text-heading-sm leading-none font-bold tabular-nums text-emerald-600">{pricedCt}</span>
                  </div>
                  <div className="border-t border-border/20 px-3.5 pt-3 pb-3 flex flex-col gap-2.5 flex-1">
                    <p className="text-micro uppercase tracking-widest text-muted-foreground font-semibold">Valid rows · ready for quote</p>
                    <div className="flex items-center justify-between text-caption uppercase tracking-wide font-semibold">
                      <span className="text-emerald-600">STP {stpCt}</span>
                      {fcl && <span className="text-muted-foreground">FCL {fmtINR(fcl)}</span>}
                      <span className="text-teal-600">NSTP {nstpCt}</span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden bg-muted flex">
                      <div className="bg-emerald-500 transition-all" style={{ width: `${stpPct}%` }} />
                      <div className="bg-teal-400 transition-all" style={{ width: `${nstpPct}%` }} />
                    </div>
                  </div>
                  <div className="border-t border-border/20 mt-auto">
                    <div className="flex items-center divide-x divide-border/40">
                      <div className="flex flex-col items-center flex-1 bg-muted/20 py-1.5">
                        <span className="text-caption font-semibold tabular-nums text-foreground leading-tight">{stpCt}</span>
                        <span className="text-micro text-muted-foreground uppercase tracking-wide mt-0.5">STP</span>
                      </div>
                      <div className="flex flex-col items-center flex-1 bg-muted/20 py-1.5">
                        <span className="text-caption font-semibold tabular-nums text-foreground leading-tight">{nstpCt}</span>
                        <span className="text-micro text-muted-foreground uppercase tracking-wide mt-0.5">NSTP</span>
                      </div>
                      <div className="flex flex-col items-center flex-1 bg-muted/20 py-1.5">
                        <span className="text-caption font-semibold tabular-nums text-foreground leading-tight">{fcl ? fmtINR(fcl) : 'NA'}</span>
                        <span className="text-micro text-muted-foreground uppercase tracking-wide mt-0.5">FCL</span>
                      </div>
                    </div>
                  </div>
                </button>

                {/* Repair lane */}
                <button type="button"
                  onClick={() => { setLaneFilter('repair'); setBucketFilter('repair'); }}
                  className={cn('flex flex-col rounded-xl border overflow-hidden transition-all text-left bg-background',
                    laneFilter === 'repair'
                      ? 'border-orange-400/60 bg-orange-50/40 hover:border-orange-400/70'
                      : 'border-orange-300/50 hover:bg-orange-50/20 hover:border-orange-400/65')}>
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                    <div className="size-6 rounded-full flex items-center justify-center text-caption font-bold shrink-0 bg-orange-500 text-white">
                      <Wrench className="size-3.5" aria-hidden />
                    </div>
                    <p className="text-body font-semibold flex-1 min-w-0 truncate text-foreground">Repair lane</p>
                    <span className="text-heading-sm leading-none font-bold tabular-nums text-orange-600">{repairCt}</span>
                  </div>
                  <div className="border-t border-border/20 px-3.5 pt-3 pb-3 flex flex-col gap-2.5 flex-1">
                    <p className="text-micro uppercase tracking-widest text-muted-foreground font-semibold">Blocker field missing / invalid</p>
                    <div className="h-2 rounded-full overflow-hidden bg-muted flex">
                      <div className="bg-orange-400 transition-all" style={{ width: `${repairMissingPct}%` }} />
                      <div className="bg-amber-400 transition-all" style={{ width: `${repairMalformedPct}%` }} />
                      <div className="bg-zinc-400 transition-all" style={{ width: `${repairOtherPct}%` }} />
                    </div>
                  </div>
                  <div className="border-t border-border/20 mt-auto">
                    <div className="flex items-center divide-x divide-border/40">
                      <div className="flex flex-col items-center flex-1 bg-muted/20 py-1.5">
                        <span className="text-caption font-semibold tabular-nums text-foreground leading-tight">{missingCt}</span>
                        <span className="text-micro text-muted-foreground uppercase tracking-wide mt-0.5">Missing</span>
                      </div>
                      <div className="flex flex-col items-center flex-1 bg-muted/20 py-1.5">
                        <span className="text-caption font-semibold tabular-nums text-foreground leading-tight">{malformedCt}</span>
                        <span className="text-micro text-muted-foreground uppercase tracking-wide mt-0.5">Format</span>
                      </div>
                      <div className="flex flex-col items-center flex-1 bg-muted/20 py-1.5">
                        <span className="text-caption font-semibold tabular-nums text-foreground leading-tight">{otherRepairCt}</span>
                        <span className="text-micro text-muted-foreground uppercase tracking-wide mt-0.5">Other</span>
                      </div>
                    </div>
                  </div>
                </button>

                {/* Review lane */}
                <button type="button"
                  onClick={() => { setLaneFilter('review'); setBucketFilter('refer'); }}
                  className={cn('flex flex-col rounded-xl border overflow-hidden transition-all text-left bg-background',
                    laneFilter === 'review'
                      ? 'border-blue-400/60 bg-blue-50/40 hover:border-blue-400/70'
                      : 'border-blue-300/50 hover:bg-blue-50/20 hover:border-blue-400/65')}>
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                    <div className="size-6 rounded-full flex items-center justify-center text-caption font-bold shrink-0 bg-blue-500 text-white">
                      <Eye className="size-3.5" aria-hidden />
                    </div>
                    <p className="text-body font-semibold flex-1 min-w-0 truncate text-foreground">Review lane</p>
                    <span className="text-heading-sm leading-none font-bold tabular-nums text-blue-600">{referCt}</span>
                  </div>
                  <div className="border-t border-border/20 px-3.5 pt-3 pb-3 flex flex-col gap-2.5 flex-1">
                    <p className="text-micro uppercase tracking-widest text-muted-foreground font-semibold">Policy-logic breach · routes per config</p>
                    <div className="h-2 rounded-full overflow-hidden bg-muted flex">
                      <div className="bg-blue-500 transition-all" style={{ width: `${reviewAgePct}%` }} />
                      <div className="bg-indigo-400 transition-all" style={{ width: `${reviewSaPct}%` }} />
                      <div className="bg-slate-400 transition-all" style={{ width: `${reviewOtherPct}%` }} />
                    </div>
                  </div>
                  <div className="border-t border-border/20 mt-auto">
                    <div className="flex items-center divide-x divide-border/40">
                      <div className="flex flex-col items-center flex-1 bg-muted/20 py-1.5">
                        <span className="text-caption font-semibold tabular-nums text-foreground leading-tight">{ageBreachCt}</span>
                        <span className="text-micro text-muted-foreground uppercase tracking-wide mt-0.5">Age</span>
                      </div>
                      <div className="flex flex-col items-center flex-1 bg-muted/20 py-1.5">
                        <span className="text-caption font-semibold tabular-nums text-foreground leading-tight">{saBreachCt}</span>
                        <span className="text-micro text-muted-foreground uppercase tracking-wide mt-0.5">SA</span>
                      </div>
                      <div className="flex flex-col items-center flex-1 bg-muted/20 py-1.5">
                        <span className="text-caption font-semibold tabular-nums text-foreground leading-tight">{otherReviewCt}</span>
                        <span className="text-micro text-muted-foreground uppercase tracking-wide mt-0.5">Other</span>
                      </div>
                    </div>
                  </div>
                </button>
              </div>
            );
          })()}

          {/* ── Lane header (above search) ─────────────────────────────── */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <p className="text-body font-semibold text-foreground">
                {laneFilter === 'pricing'
                  ? 'Pricing lane'
                  : laneFilter === 'repair'
                  ? 'Repair lane'
                  : laneFilter === 'review'
                  ? 'Review lane'
                  : 'Full Member Roster'}
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap justify-end">
              {laneFilter === 'review' && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 shrink-0 text-body-sm"
                  disabled={activeMembers.filter(m => m.route === 'IN_ASSESSMENT').length === 0}
                  onClick={() => {
                    const reviewMembers = activeMembers.filter(m => m.route === 'IN_ASSESSMENT');
                    simulateUwApprovalToNstpResolved(
                      reviewMembers.map((m) => ({ memberRef: m.memberRef, premium: m.premium ?? undefined })),
                    );
                  }}
                >
                  Simulate UW Approval
                </Button>
              )}
              {laneFilter === 'repair' && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 shrink-0 text-body-sm"
                    disabled={activeMembers.filter(m => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED').length === 0}
                    onClick={() => {
                      const repairMembers = activeMembers.filter(
                        (m) => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED',
                      );
                      simulateRepairToStpResolved(
                        repairMembers.map((m) => ({ memberRef: m.memberRef, premium: m.premium ?? undefined })),
                      );
                    }}
                  >
                    Simulate Repair
                  </Button>
                  <Button size="sm" variant="outline" className="h-8 shrink-0 text-body-sm gap-1.5" onClick={downloadRepairCsv}>
                    <Download className="size-3.5" /> Download repair file
                  </Button>
                  <Button size="sm" variant="outline" className="h-8 shrink-0 text-body-sm gap-1.5" onClick={() => repairUploadRef.current?.click()}>
                    <UploadCloud className="size-3.5" /> Upload repaired file
                  </Button>
                </>
              )}
            </div>
            <input
              ref={repairUploadRef}
              type="file"
              accept=".csv"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) await uploadRepairCsv(f);
                e.target.value = '';
              }}
            />
          </div>

          {/* ── Search + filter dropdown ────────────────────────────────── */}
          {(() => {
            const total = summaryCounts.total;
            const stpCt      = summaryCounts.stp;
            const nstpCt     = summaryCounts.nstp;
            const referCt    = activeMembers.filter(m => m.route === 'IN_ASSESSMENT').length;
            const repairScoped = activeMembers.filter(m => m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED');
            const repairCt   = repairScoped.length;
            const rejectedCt = summaryCounts.rejected;
            const missingCt  = repairScoped.filter(m => m.df_reason === 'MISSING').length;
            const malformedCt = repairScoped.filter(m => m.df_reason === 'MALFORMED').length;
            const otherRepairCt = Math.max(0, repairCt - missingCt - malformedCt);
            const oorCt      = activeMembers.filter(m => m.df_reason === 'OUT_OF_RANGE').length;
            const ageCt      = activeMembers.filter(m => m.df_blocks === 'CLASSIFICATION').length;
            const saCt       = activeMembers.filter(m => m.df_blocks === 'PRICING' || m.df_blocks === 'BOTH').length;

            type Opt = { value: BucketFilter; label: string; count: number };
            const opts: Opt[] = laneFilter === 'pricing'
              ? [
                  { value: 'all',  label: 'All',  count: stpCt + nstpCt },
                  { value: 'stp',  label: 'STP',  count: stpCt },
                  { value: 'nstp', label: 'NSTP', count: nstpCt },
                ]
              : laneFilter === 'repair'
              ? [
                  { value: 'repair',           label: 'All',                      count: repairCt },
                  { value: 'repair_missing',   label: 'Mandatory Fields Missing', count: missingCt },
                  { value: 'repair_malformed', label: 'Wrong Format',             count: malformedCt },
                  { value: 'repair_other',     label: 'Other Issues',             count: otherRepairCt },
                ]
              : laneFilter === 'review'
              ? [
                  { value: 'refer',               label: 'All',                     count: referCt },
                  { value: 'review_out_of_range', label: 'Out of plan boundaries',  count: oorCt },
                  { value: 'review_age',          label: 'Age above allowed limit', count: ageCt },
                  { value: 'review_sa',           label: 'SA above allowed limit',  count: saCt },
                ]
              : [
                  { value: 'all',      label: 'All',          count: total },
                  { value: 'stp',      label: 'STP / FCL',    count: stpCt },
                  { value: 'nstp',     label: 'NSTP resolved',count: nstpCt },
                  { value: 'refer',    label: 'Refer to UW',  count: referCt },
                  { value: 'repair',   label: 'Repair',       count: repairCt },
                  { value: 'rejected', label: 'Rejected',     count: rejectedCt },
                ];
            const activeOpt = opts.find(o => o.value === bucketFilter) ?? opts[0];

            return (
              <div className="flex items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                  <input type="text" placeholder="Search by member name or ID" value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-body-sm focus:outline-none focus:ring-1 focus:ring-ring" />
                  {search && <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="size-3" /></button>}
                </div>
                <Select value={bucketFilter} onValueChange={v => setBucketFilter(v as BucketFilter)}>
                  <SelectTrigger className="h-8 w-44 text-body-sm shrink-0">
                    <SelectValue>{activeOpt.label} ({activeOpt.count})</SelectValue>
                  </SelectTrigger>
                  <SelectContent align="end">
                    {opts.map(o => (
                      <SelectItem key={o.value} value={o.value}>{o.label} ({o.count})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            );
          })()}

          {/* ── Roster or repair queue ──────────────────────────────────── */}
          {activeView === 'roster' && (
            <VirtualizedRoster
              members={displayMembers}
              totalRosterSize={totalRosterSz}
              proposalId={proposalId}
              isLoading={isStreaming && displayMembers.length === 0}
              laneFilter={laneFilter}
              inlineRepairEdits={inlineRepairEdits}
              inlineRepairErrors={inlineRepairErrors}
              onInlineRepairEdit={(memberRef, value) => {
                setInlineRepairEdits(prev => ({ ...prev, [memberRef]: value }));
                setInlineRepairErrors(prev => {
                  if (!prev[memberRef]) return prev;
                  const next = { ...prev };
                  delete next[memberRef];
                  return next;
                });
              }}
              onInlineRepairSubmit={applyInlineRepair}
            />
          )}
          {activeView === 'repair' && null}

        </div>{/* end left members column */}

        {/* Right: premium */}
        <div className="w-[30%] shrink-0 flex flex-col gap-4 pl-4 py-4 overflow-y-auto">

          {/* ── Premium breakdown ───────────────────────────────────────── */}
          {livePricing ? (
            <div className="rounded-xl border border-border/40 px-4 py-3 flex flex-col gap-3">
              <h3 className="text-body font-semibold text-foreground">{livePricing.gapLives === 0 ? 'Final GWP' : 'Provisional GWP'}</h3>
              {/* Hero */}
              <div className="flex flex-col gap-1 mb-1">
                {(() => {
                  const totalBase = livePricing.pricedAggregatePremium + repairAmountEffective + reviewAmountEffective;
                  return (
                    <>
                      <span className="text-display font-bold tabular-nums text-foreground leading-none">
                        {fmtINRFull(Math.round(totalBase * 1.18))}
                      </span>
                      <p className="text-caption-sm text-muted-foreground leading-snug mt-0.5">
                        {livePricing.pricedLives} priced lives · GST @ 18% incl.{livePricing.gapLives > 0 && <> · <span className="text-amber-600">{livePricing.gapLives} gap</span></>}
                      </p>
                    </>
                  );
                })()}
              </div>

              {/* Line items */}
              <div className="border-t border-border/30 pt-2.5 flex flex-col gap-1.5">
                {(() => {
                  const totalBase = livePricing.pricedAggregatePremium + repairAmountEffective + reviewAmountEffective;
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-caption text-muted-foreground">Pricing lane · {livePricing.pricedLives} lives</span>
                        <span className="text-caption tabular-nums font-medium text-foreground">{fmtINRFull(livePricing.pricedAggregatePremium)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-caption text-muted-foreground shrink-0">Repair · {repairCountForPricing} lives</span>
                        {repairCountForPricing > 0 ? (
                          <input
                            type="text"
                            value={repairInputEffective}
                            onChange={e => setRepairInput(_pid, e.target.value)}
                            placeholder="₹ amount"
                            className="w-24 text-right text-caption tabular-nums border border-input rounded px-1.5 py-0.5 bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                          />
                        ) : (
                          <span className="text-caption tabular-nums font-medium text-foreground">₹0</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-caption text-muted-foreground shrink-0">Review · {reviewCountForPricing} lives</span>
                        {reviewCountForPricing > 0 ? (
                          <input
                            type="text"
                            value={reviewInputEffective}
                            onChange={e => setReviewInput(_pid, e.target.value)}
                            placeholder="₹ amount"
                            className="w-24 text-right text-caption tabular-nums border border-input rounded px-1.5 py-0.5 bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                          />
                        ) : (
                          <span className="text-caption tabular-nums font-medium text-foreground">₹0</span>
                        )}
                      </div>

                      {/* Base + GST */}
                      <div className="border-t border-dashed border-border/40 mt-2 pt-2.5 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-caption font-semibold text-foreground">Base premium</span>
                          <span className="text-caption tabular-nums font-semibold text-foreground">{fmtINRFull(totalBase)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-caption text-muted-foreground">GST @ 18%</span>
                          <span className="text-caption tabular-nums text-muted-foreground">{fmtINRFull(Math.round(totalBase * 0.18))}</span>
                        </div>
                      </div>

                      {/* Final GWP */}
                      <div className="border-t border-border/30 mt-2 pt-2.5 flex items-center justify-between gap-2">
                        <span className="text-body-sm font-semibold text-foreground">Final GWP (invoice amount)</span>
                        <span className="text-body font-bold tabular-nums text-foreground">{fmtINRFull(Math.round(totalBase * 1.18))}</span>
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Raise Invoice */}
              <div className="border-t border-border/30 mt-2 pt-3 flex flex-col gap-2">
                <Button variant="outline" className="w-full h-9 text-body-sm gap-1.5 text-muted-foreground" disabled={pricingActionsDisabled}>
                  <Download className="size-3.5" /> GWP Breakdown (.xlsx)
                </Button>
                <Button className="w-full h-9 text-body-sm gap-1.5"
                  disabled={pricingActionsDisabled}
                  onClick={() => {
                    const params = new URLSearchParams({ tab: 'invoice', invAmountMode: 'calculated' });
                    router.push(`/policy/proposals/${proposalId}?${params.toString()}`);
                  }}>
                  <FileText className="size-3.5" /> Raise Premium Invoice
                </Button>
                {livePricing.gapLives > 0 ? (
                  <p className="text-caption text-center text-amber-600">
                    {livePricing.gapLives} more {livePricing.gapLives === 1 ? 'life' : 'lives'} yet to be priced
                  </p>
                ) : (
                  <p className="text-caption text-center text-success-emphasis flex items-center justify-center gap-1">
                    <CheckCircle2 className="size-3" /> All {livePricing.pricedLives} lives priced
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-body font-semibold text-foreground">Premium</h3>
              <p className="text-caption text-muted-foreground">Available after census is priced.</p>
            </div>
          )}

        </div>{/* end right column */}

      </div>{/* end 2-column layout */}
    </div>
  );
}
