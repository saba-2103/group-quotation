'use client';

import { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2, Circle, Clock, Lock, ShieldCheck,
  FileText, Mail, Globe, PenLine, User,
  Plus, Trash2, Send, AlertCircle, XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from '@/components/ui/tooltip';
import { useRole } from '@/hooks/useRole';
import { useProposalConfigStore } from '@/stores/proposalConfigStore';

// ─── Types ────────────────────────────────────────────────────────────────────

type RequirementStatus =
  | 'BLOCKED' | 'OPEN' | 'IN_PROGRESS' | 'EVIDENCE_SUBMITTED'
  | 'APPROVED' | 'WAIVED' | 'CLOSED' | 'CANCELLED';

interface ServicingConfig {
  cdFloatDays?: number;
  gracePeriodDays?: number;
  renewal?: 'AUTO' | 'MANUAL';
  coiIssuance?: boolean;
  mpsIssuance?: boolean;
  rhlIssuance?: boolean;
}

interface DealConfigFields {
  effectiveDate?: string;
  originalCommencementDate?: string | null;
  premiumPaymentMode?: string;
  billingFrequency?: string;
  collectionFrequency?: string;
  ccmPreferences?: string[];
  deliveryPreferences?: string;
  beneficiaryNominationDefault?: string;
  authorisedWaiverHolders?: string[];
  kycResponsibility?: 'MPH' | 'INSURER';
  servicingConfig?: ServicingConfig;
}

export interface SignerRecord {
  id: string;
  name: string;
  role: string;
  scope: string;
  authorityLimit: string;
}

export interface ActorStamp {
  /** User ID for SoD check — optional for backward-compat with legacy mock data. */
  id?: string;
  name: string;
  role: string;
  at: string;
}

export interface ProposalConfigSection {
  requirementStatus: RequirementStatus;
  fields: DealConfigFields;
  signers: SignerRecord[];
  snapshotFrozen: boolean;
  snapshotFrozenAt?: string;
  maker?: ActorStamp;
  checker?: ActorStamp;
  awaitingCheckFrom?: string;
}

export interface DeclarationRecord {
  id: string;
  label: string;
  statSection?: string;
  sentAt?: string;
  acceptedBy?: string;
  acceptedAt?: string;
}

// Minimal shape passed from page to allow status derivation when configData is absent
interface RequirementLookup {
  typeKey: string;
  status: RequirementStatus;
}

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_PARTIES: SignerRecord[] = [
  { id: 'p1', name: 'Rajan Pillai',  role: 'Director, HR',            scope: 'Policy Acceptance', authorityLimit: 'Unlimited' },
  { id: 'p2', name: 'Vikram Anand',  role: 'Chief Financial Officer',  scope: 'Premium Authority', authorityLimit: '\u20b91 Crore'  },
  { id: 'p3', name: 'Nirmala Rao',   role: 'Compliance Head',          scope: 'KYC Authority',     authorityLimit: 'Unlimited' },
  { id: 'p4', name: 'Sita Krishnan', role: 'Chief Executive Officer',  scope: 'Full Authority',    authorityLimit: 'Unlimited' },
  { id: 'p5', name: 'Kumar Venu',    role: 'Operations Head',          scope: 'Service Authority', authorityLimit: '\u20b950 Lakh'  },
];

const DEFAULT_DECLARATIONS: DeclarationRecord[] = [
  { id: 'd1', label: 'Free-Look Period Acknowledgement' },
  { id: 'd2', label: 'Section 45 of Insurance Act',        statSection: 'IRDAI' },
  { id: 'd3', label: 'Section 41 of Insurance Act',        statSection: 'IRDAI' },
  { id: 'd4', label: 'Benefit Illustration Acknowledgement' },
  { id: 'd5', label: 'GST Undertaking' },
];

export interface EsignRecord {
  provider: string;
  envelopeId: string;
  status: 'SENT' | 'SIGNED' | 'DECLINED' | 'EXPIRED';
  signer: string;
  sentAt: string;
  signedAt?: string;
  certificateRef?: string;
}

export interface ConsentSection {
  requirementStatus: RequirementStatus;
  declarations: DeclarationRecord[];
  esign: EsignRecord | null;
  channel: 'CCM_EMAIL' | 'PORTAL' | 'WET';
  maker?: ActorStamp;
  checker?: ActorStamp;
  awaitingCheckFrom?: string;
}

export interface ConfigTabData {
  proposalConfig: ProposalConfigSection;
  consent: ConsentSection;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso?: string | null): string {
  if (!iso) return '\u2014';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function elapsedSince(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const h  = Math.floor(ms / 3_600_000);
  if (h < 1) return `${Math.floor(ms / 60_000)}m`;
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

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

// ─── Requirement status badge ─────────────────────────────────────────────────

const REQ_BADGE: Record<RequirementStatus, { label: string; cls: string }> = {
  BLOCKED:            { label: 'Blocked',            cls: 'bg-red-50 text-red-700 border-red-200'              },
  OPEN:               { label: 'Open',               cls: 'bg-muted text-muted-foreground border-border'       },
  IN_PROGRESS:        { label: 'In Progress',        cls: 'bg-amber-50 text-amber-700 border-amber-200'        },
  EVIDENCE_SUBMITTED: { label: 'Evidence Submitted', cls: 'bg-blue-50 text-blue-700 border-blue-200'           },
  APPROVED:           { label: 'Approved',           cls: 'bg-teal-50 text-teal-700 border-teal-200'           },
  WAIVED:             { label: 'Waived',             cls: 'bg-violet-50 text-violet-700 border-violet-200'     },
  CLOSED:             { label: 'Closed',             cls: 'bg-green-50 text-green-700 border-green-200'        },
  CANCELLED:          { label: 'Cancelled',          cls: 'bg-muted/50 text-muted-foreground/50 border-border' },
};

function ReqStatusBadge({ status }: { status: RequirementStatus }) {
  const { label, cls } = REQ_BADGE[status];
  return (
    <span className={cn('px-2 py-0.5 rounded-md border text-[11px] font-medium', cls)}>
      {label}
    </span>
  );
}

// ─── Shared primitives ────────────────────────────────────────────────────────

function SectionDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 pt-2">
      <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground whitespace-nowrap">
        {label}
      </span>
      <div className="flex-1 border-t border-border/30" />
    </div>
  );
}

function FormField({
  label, required, children, hint,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs font-medium text-foreground">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function FormSelect({
  value, onChange, options, placeholder, disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className={cn(
        'w-full h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground',
        'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0',
        'disabled:cursor-not-allowed disabled:opacity-50',
        !value && 'text-muted-foreground',
      )}
    >
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

/** Single full-width field row: label left, value right */
function FieldRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-2.5 border-b border-border/10 last:border-0">
      <span className="text-xs text-muted-foreground shrink-0">{label}</span>
      <span className="text-sm font-medium text-foreground text-right">
        {value ?? <span className="text-muted-foreground/60 font-normal">—</span>}
      </span>
    </div>
  );
}

/** Compact inline row used inside nested blocks */
function InlineRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 text-xs py-1">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground text-right">
        {value ?? <span className="text-muted-foreground/50 font-normal">—</span>}
      </span>
    </div>
  );
}

/** Maker / checker attribution stamp */
function ActorTag({ stamp }: { stamp: ActorStamp }) {
  return (
    <span className="flex items-center gap-1.5">
      <User className="size-3 text-muted-foreground shrink-0" />
      <span className="font-medium text-foreground">{stamp.name}</span>
      <span className="text-muted-foreground">({stamp.role})</span>
      <span className="text-muted-foreground">·</span>
      <span className="text-muted-foreground tabular-nums">{relTime(stamp.at)}</span>
    </span>
  );
}

/** Maker / checker strip at the bottom of each section card */
function MakerCheckerStrip({
  maker, checker, awaitingCheckFrom,
}: {
  maker?: ActorStamp;
  checker?: ActorStamp;
  awaitingCheckFrom?: string;
}) {
  if (!maker && !checker && !awaitingCheckFrom) return null;
  return (
    <div className="px-4 py-3 border-t border-border/20 bg-muted/10 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs">
      {maker && (
        <span className="flex items-center gap-2">
          <span className="text-muted-foreground font-medium uppercase tracking-wide text-[10px]">Maker</span>
          <ActorTag stamp={maker} />
        </span>
      )}
      {checker ? (
        <span className="flex items-center gap-2">
          <span className="text-muted-foreground font-medium uppercase tracking-wide text-[10px]">Checker</span>
          <ActorTag stamp={checker} />
        </span>
      ) : awaitingCheckFrom ? (
        <span className="flex items-center gap-1.5 text-amber-600">
          <Clock className="size-3 shrink-0" />
          Awaiting sign-off from <span className="font-medium">{awaitingCheckFrom}</span>
        </span>
      ) : null}
    </div>
  );
}

// ─── Section 1: Deal Setup & Signatories ─────────────────────────────────────

/** Servicing config nested block */
function ServicingBlock({ cfg }: { cfg: ServicingConfig }) {
  return (
    <div className="rounded-lg bg-muted/30 border border-border/30 px-4 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
        Servicing Config
      </p>
      <div className="space-y-0.5">
        {cfg.cdFloatDays != null    && <InlineRow label="CD Float"      value={`${cfg.cdFloatDays} days`} />}
        {cfg.gracePeriodDays != null && <InlineRow label="Grace Period"  value={`${cfg.gracePeriodDays} days`} />}
        {cfg.renewal               && <InlineRow label="Renewal"        value={cfg.renewal} />}
        <InlineRow label="COI Issuance" value={cfg.coiIssuance ? 'Yes' : 'No'} />
        <InlineRow label="MPS Issuance" value={cfg.mpsIssuance ? 'Yes' : 'No'} />
        <InlineRow label="RHL Issuance" value={cfg.rhlIssuance ? 'Yes' : 'No'} />
      </div>
    </div>
  );
}

function SignersTable({
  signers, locked, onRemove,
}: {
  signers: SignerRecord[];
  locked: boolean;
  onRemove?: (id: string) => void;
}) {
  return (
    <div className="rounded-lg border border-border/40 overflow-hidden">
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-muted/30 border-b border-border/30">
            <th className="px-3 py-2 text-left font-medium text-muted-foreground">Name</th>
            <th className="px-3 py-2 text-left font-medium text-muted-foreground">Role</th>
            <th className="px-3 py-2 text-left font-medium text-muted-foreground">Scope</th>
            <th className="px-3 py-2 text-right font-medium text-muted-foreground">Authority</th>
            {!locked && onRemove && <th className="px-3 py-2 w-8" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/20">
          {signers.length === 0 ? (
            <tr>
              <td colSpan={locked ? 4 : 5} className="px-3 py-6 text-center text-muted-foreground">
                No signers designated yet
              </td>
            </tr>
          ) : signers.map((s) => (
            <tr key={s.id} className="hover:bg-muted/20 transition-colors">
              <td className="px-3 py-2 font-medium text-foreground">{s.name}</td>
              <td className="px-3 py-2 text-muted-foreground">{s.role}</td>
              <td className="px-3 py-2 text-muted-foreground">{s.scope}</td>
              <td className="px-3 py-2 text-right text-muted-foreground">{s.authorityLimit}</td>
              {!locked && onRemove && (
                <td className="px-3 py-2">
                  <button
                    onClick={() => onRemove(s.id)}
                    className="text-muted-foreground hover:text-destructive transition-colors"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Module-level draft cache — survives tab switches within the same page session
type DealSetupDraft = { fields: DealConfigFields; signers: SignerRecord[] };
const _dealSetupDraftCache = new Map<string, DealSetupDraft>();

type ConsentDraft = { phase: ConsentPhase; localDecls: DeclarationRecord[]; localEsign: EsignRecord | null };
const _consentDraftCache = new Map<string, ConsentDraft>();

// OPEN — full editable form
function DealSetupOpen({
  initialFields, initialSigners, onSubmit, onDraftChange, rejectionReason,
}: {
  initialFields: DealConfigFields;
  initialSigners: SignerRecord[];
  onSubmit: (fields: DealConfigFields, signers: SignerRecord[]) => void;
  onDraftChange?: (fields: DealConfigFields, signers: SignerRecord[]) => void;
  rejectionReason?: string;
}) {
  const f = initialFields;
  const sc = f.servicingConfig ?? {};

  const [effectiveDate,      setEffectiveDate]      = useState(f.effectiveDate ?? '');
  const [noOrigCommencement, setNoOrigCommencement] = useState(f.originalCommencementDate === null);
  const [origCommencement,   setOrigCommencement]   = useState(f.originalCommencementDate ?? '');
  const [premiumMode,        setPremiumMode]        = useState(f.premiumPaymentMode ?? '');
  const [billingFreq,        setBillingFreq]        = useState(f.billingFrequency ?? '');
  const [collectionFreq,     setCollectionFreq]     = useState(f.collectionFrequency ?? '');
  const [ccmPrefs,           setCcmPrefs]           = useState<string[]>(f.ccmPreferences ?? []);
  const [deliveryPref,       setDeliveryPref]       = useState(f.deliveryPreferences ?? '');
  const [beneficiaryDefault, setBeneficiaryDefault] = useState(f.beneficiaryNominationDefault ?? '');
  const [waiverHolders,      setWaiverHolders]      = useState((f.authorisedWaiverHolders ?? []).join(', '));
  const [kycResp,            setKycResp]            = useState<'MPH' | 'INSURER' | ''>(f.kycResponsibility ?? '');
  const [cdFloat,            setCdFloat]            = useState(sc.cdFloatDays != null    ? String(sc.cdFloatDays)    : '');
  const [gracePeriod,        setGracePeriod]        = useState(sc.gracePeriodDays != null ? String(sc.gracePeriodDays) : '');
  const [renewal,            setRenewal]            = useState(sc.renewal ?? '');
  const [coiIssuance,        setCoiIssuance]        = useState(sc.coiIssuance ?? false);
  const [mpsIssuance,        setMpsIssuance]        = useState(sc.mpsIssuance ?? false);
  const [rhlIssuance,        setRhlIssuance]        = useState(sc.rhlIssuance ?? false);
  const [signers,            setSigners]            = useState<SignerRecord[]>(initialSigners);
  const [signerFrozen,       setSignerFrozen]       = useState(false);
  const [showAddSigner,      setShowAddSigner]      = useState(false);
  const [selectedParty,      setSelectedParty]      = useState('');

  // Keep draft cache fresh on every field change so tab-switches don't lose work
  const onDraftChangeRef = useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;
  useEffect(() => {
    onDraftChangeRef.current?.(
      {
        effectiveDate:               effectiveDate || undefined,
        originalCommencementDate:    noOrigCommencement ? null : (origCommencement || undefined),
        premiumPaymentMode:          premiumMode || undefined,
        billingFrequency:            billingFreq || undefined,
        collectionFrequency:         collectionFreq || undefined,
        ccmPreferences:              ccmPrefs.length > 0 ? ccmPrefs : undefined,
        deliveryPreferences:         deliveryPref || undefined,
        beneficiaryNominationDefault: beneficiaryDefault || undefined,
        authorisedWaiverHolders:     waiverHolders ? waiverHolders.split(',').map(s => s.trim()).filter(Boolean) : undefined,
        kycResponsibility:           kycResp || undefined,
        servicingConfig: {
          cdFloatDays:     cdFloat     ? Number(cdFloat)     : undefined,
          gracePeriodDays: gracePeriod ? Number(gracePeriod) : undefined,
          renewal:         (renewal as ServicingConfig['renewal']) || undefined,
          coiIssuance, mpsIssuance, rhlIssuance,
        },
      },
      signers,
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveDate, noOrigCommencement, origCommencement, premiumMode, billingFreq,
      collectionFreq, ccmPrefs, deliveryPref, beneficiaryDefault, waiverHolders, kycResp,
      cdFloat, gracePeriod, renewal, coiIssuance, mpsIssuance, rhlIssuance, signers]);

  const availableParties = MOCK_PARTIES.filter((p) => !signers.some((s) => s.id === p.id));

  function toggleCcm(val: string) {
    setCcmPrefs((prev) => prev.includes(val) ? prev.filter((v) => v !== val) : [...prev, val]);
  }

  function addSigner() {
    const party = MOCK_PARTIES.find((p) => p.id === selectedParty);
    if (!party) return;
    setSigners((prev) => [...prev, party]);
    setSelectedParty(''); setShowAddSigner(false);
  }

  function handleSubmit() {
    onSubmit(
      {
        effectiveDate:               effectiveDate || undefined,
        originalCommencementDate:    noOrigCommencement ? null : (origCommencement || undefined),
        premiumPaymentMode:          premiumMode || undefined,
        billingFrequency:            billingFreq || undefined,
        collectionFrequency:         collectionFreq || undefined,
        ccmPreferences:              ccmPrefs.length > 0 ? ccmPrefs : undefined,
        deliveryPreferences:         deliveryPref || undefined,
        beneficiaryNominationDefault: beneficiaryDefault || undefined,
        authorisedWaiverHolders:     waiverHolders ? waiverHolders.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
        kycResponsibility:           kycResp || undefined,
        servicingConfig: {
          cdFloatDays:     cdFloat     ? Number(cdFloat)     : undefined,
          gracePeriodDays: gracePeriod ? Number(gracePeriod) : undefined,
          renewal:         (renewal as ServicingConfig['renewal']) || undefined,
          coiIssuance, mpsIssuance, rhlIssuance,
        },
      },
      signers,
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Rejection reason from prior checker decision */}
      {rejectionReason && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg border border-red-200 bg-red-50/50">
          <XCircle className="size-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold text-red-800">Rejected — rework required</p>
            <p className="text-xs text-red-700 mt-0.5">{rejectionReason}</p>
          </div>
        </div>
      )}
      {/* Policy Dates */}
      <div className="flex flex-col gap-4">
        <SectionDivider label="Policy Dates" />
        <FormField label="Effective Date" required>
          <Input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="h-9 text-sm" />
        </FormField>
        <FormField label="Original Commencement Date" hint="Leave blank for new policies without a prior commencement date.">
          <Input type="date" value={origCommencement} onChange={(e) => setOrigCommencement(e.target.value)} disabled={noOrigCommencement} className="h-9 text-sm" />
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer mt-1">
            <input type="checkbox" checked={noOrigCommencement}
              onChange={(e) => { setNoOrigCommencement(e.target.checked); if (e.target.checked) setOrigCommencement(''); }}
              className="rounded border-input" />
            New policy — no original commencement date
          </label>
        </FormField>
      </div>

      {/* Premium & Billing */}
      <div className="flex flex-col gap-4">
        <SectionDivider label="Premium & Billing" />
        <FormField label="Premium Payment Mode">
          <FormSelect value={premiumMode} onChange={setPremiumMode} placeholder="Select mode…"
            options={[{value:'ANNUAL',label:'Annual'},{value:'HALF_YEARLY',label:'Half-Yearly'},{value:'QUARTERLY',label:'Quarterly'},{value:'MONTHLY',label:'Monthly'}]} />
        </FormField>
        <FormField label="Billing Frequency">
          <FormSelect value={billingFreq} onChange={setBillingFreq} placeholder="Select frequency…"
            options={[{value:'ANNUAL',label:'Annual'},{value:'HALF_YEARLY',label:'Half-Yearly'},{value:'QUARTERLY',label:'Quarterly'},{value:'MONTHLY',label:'Monthly'}]} />
        </FormField>
        <FormField label="Collection Frequency">
          <FormSelect value={collectionFreq} onChange={setCollectionFreq} placeholder="Select frequency…"
            options={[{value:'SAME_AS_BILLING',label:'Same as Billing'},{value:'ANNUAL',label:'Annual'},{value:'HALF_YEARLY',label:'Half-Yearly'},{value:'QUARTERLY',label:'Quarterly'},{value:'MONTHLY',label:'Monthly'}]} />
        </FormField>
      </div>

      {/* Communication */}
      <div className="flex flex-col gap-4">
        <SectionDivider label="Communication & Delivery" />
        <FormField label="CCM Preferences">
          <div className="flex flex-wrap gap-4">
            {['EMAIL','PORTAL','SMS','POST'].map((v) => (
              <label key={v} className="flex items-center gap-1.5 text-sm cursor-pointer">
                <input type="checkbox" checked={ccmPrefs.includes(v)} onChange={() => toggleCcm(v)} className="rounded border-input" />
                {v.charAt(0)+v.slice(1).toLowerCase()}
              </label>
            ))}
          </div>
        </FormField>
        <FormField label="Delivery Preferences">
          <FormSelect value={deliveryPref} onChange={setDeliveryPref} placeholder="Select preference…"
            options={[{value:'EMAIL',label:'Email'},{value:'PORTAL',label:'Portal'},{value:'PHYSICAL',label:'Physical'}]} />
        </FormField>
      </div>

      {/* Underwriting & KYC */}
      <div className="flex flex-col gap-4">
        <SectionDivider label="Underwriting & KYC" />
        <FormField label="Beneficiary Nomination Default">
          <FormSelect value={beneficiaryDefault} onChange={setBeneficiaryDefault} placeholder="Select default…"
            options={[{value:'EMPLOYER',label:'Employer (Assignee)'},{value:'EMPLOYEE_CHOICE',label:"Employee's Choice"},{value:'NOMINEE_FORM',label:'Nominee Declaration Form'}]} />
        </FormField>
        <FormField label="Authorised Waiver Holders" hint="Comma-separated names of individuals authorised to waive specific requirements.">
          <Input value={waiverHolders} onChange={(e) => setWaiverHolders(e.target.value)} placeholder="e.g. Priya Mehta, Rahul Sharma" className="h-9 text-sm" />
        </FormField>
        <FormField label="KYC Responsibility">
          <div className="flex gap-6">
            {(['MPH','INSURER'] as const).map((v) => (
              <label key={v} className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="radio" name="kycResp" value={v} checked={kycResp === v} onChange={() => setKycResp(v)} className="border-input" />
                {v === 'MPH' ? 'MPH (Employer)' : 'Insurer'}
              </label>
            ))}
          </div>
        </FormField>
      </div>

      {/* Servicing Config */}
      <div className="flex flex-col gap-4">
        <SectionDivider label="Servicing Config" />
        <div className="grid grid-cols-2 gap-4">
          <FormField label="CD Float (days)">
            <Input type="number" min={0} value={cdFloat} onChange={(e) => setCdFloat(e.target.value)} placeholder="e.g. 30" className="h-9 text-sm" />
          </FormField>
          <FormField label="Grace Period (days)">
            <Input type="number" min={0} value={gracePeriod} onChange={(e) => setGracePeriod(e.target.value)} placeholder="e.g. 15" className="h-9 text-sm" />
          </FormField>
        </div>
        <FormField label="Renewal Mode">
          <FormSelect value={renewal} onChange={setRenewal} placeholder="Select renewal mode…"
            options={[{value:'AUTO',label:'Automatic'},{value:'MANUAL',label:'Manual'}]} />
        </FormField>
        <div className="flex flex-wrap gap-5">
          {[
            {k:'coi',l:'COI Issuance',s:coiIssuance,fn:setCoiIssuance},
            {k:'mps',l:'MPS Issuance',s:mpsIssuance,fn:setMpsIssuance},
            {k:'rhl',l:'RHL Issuance',s:rhlIssuance,fn:setRhlIssuance},
          ].map(({k,l,s,fn}) => (
            <label key={k} className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={s} onChange={(e) => fn(e.target.checked)} className="rounded border-input" />
              {l}
            </label>
          ))}
        </div>
      </div>

      {/* Designated Signers */}
      <div className="flex flex-col gap-3">
        <SectionDivider label="Designated Signers" />
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Add at least one authorised signer before freezing the snapshot.</p>
          {!signerFrozen && !showAddSigner && availableParties.length > 0 && (
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={() => setShowAddSigner(true)}>
              <Plus className="size-3" /> Add Signer
            </Button>
          )}
        </div>
        <SignersTable signers={signers} locked={signerFrozen} onRemove={signerFrozen ? undefined : (id) => setSigners((p) => p.filter((s) => s.id !== id))} />
        {showAddSigner && (
          <div className="rounded-lg border border-border/40 bg-muted/20 px-4 py-3 flex flex-col gap-3">
            <p className="text-xs font-medium text-foreground">Select a party to designate</p>
            <FormSelect value={selectedParty} onChange={setSelectedParty} placeholder="Choose from authority register…"
              options={availableParties.map((p) => ({ value: p.id, label: `${p.name} — ${p.role}` }))} />
            <div className="flex gap-2">
              <Button size="sm" className="h-7 text-xs" disabled={!selectedParty} onClick={addSigner}>Add</Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setShowAddSigner(false); setSelectedParty(''); }}>Cancel</Button>
            </div>
          </div>
        )}
        <div className="flex items-center gap-3 pt-1">
          {signerFrozen ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="size-3.5 text-green-600" />
              Signatory snapshot frozen
            </div>
          ) : (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button size="sm" variant="outline" disabled={signers.length === 0} onClick={() => setSignerFrozen(true)} className="h-8 text-xs gap-1.5">
                      <Lock className="size-3.5" /> Freeze Signatory Snapshot
                    </Button>
                  </span>
                </TooltipTrigger>
                {signers.length === 0 && (
                  <TooltipContent side="right" className="text-xs max-w-[200px]">
                    Designate at least one signer before freezing the snapshot.
                  </TooltipContent>
                )}
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      </div>

      {/* Sticky action bar */}
      <div className="sticky bottom-0 -mx-4 bg-background border-t border-border/20 px-4 py-3 flex items-center gap-3 mt-2">
        <Button size="sm" disabled={!effectiveDate} onClick={handleSubmit} className="h-8 text-xs gap-1.5">
          Submit for Sign-off
        </Button>
        <Button size="sm" variant="ghost" className="h-8 text-xs text-muted-foreground">Save Draft</Button>
        {!effectiveDate && (
          <p className="text-[11px] text-muted-foreground ml-1">Effective date is required to submit.</p>
        )}
      </div>
    </div>
  );
}

// ─── Read-only fields block (shared by both DealSetupPending cases) ─────────
function DealSetupReadOnlyFields({ f }: { f: DealConfigFields }) {
  return (
    <div>
      {f.effectiveDate               && <FieldRow label="Effective Date"                value={fmtDate(f.effectiveDate)} />}
      {f.originalCommencementDate     && <FieldRow label="Original Commencement Date"   value={fmtDate(f.originalCommencementDate)} />}
      {f.originalCommencementDate === null && (
        <FieldRow label="Original Commencement Date" value={<span className="text-xs text-muted-foreground">New policy</span>} />
      )}
      {f.premiumPaymentMode           && <FieldRow label="Premium Payment Mode"         value={f.premiumPaymentMode} />}
      {f.billingFrequency             && <FieldRow label="Billing Frequency"             value={f.billingFrequency} />}
      {f.collectionFrequency          && <FieldRow label="Collection Frequency"          value={f.collectionFrequency} />}
      {f.ccmPreferences?.length       ? <FieldRow label="CCM Preferences"               value={f.ccmPreferences.join(', ')} /> : null}
      {f.deliveryPreferences          && <FieldRow label="Delivery Preferences"          value={f.deliveryPreferences} />}
      {f.beneficiaryNominationDefault && <FieldRow label="Beneficiary Nomination Default" value={f.beneficiaryNominationDefault} />}
      {f.authorisedWaiverHolders?.length ? <FieldRow label="Authorised Waiver Holders" value={f.authorisedWaiverHolders.join(', ')} /> : null}
      {f.kycResponsibility && (
        <FieldRow label="KYC Responsibility" value={
          <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide',
            f.kycResponsibility === 'MPH' ? 'bg-blue-50 text-blue-700' : 'bg-violet-50 text-violet-700')}>
            {f.kycResponsibility === 'MPH' ? 'MPH (Employer)' : 'Insurer'}
          </span>} />
      )}
    </div>
  );
}

// IN_PROGRESS / EVIDENCE_SUBMITTED — role-aware: Cases A / B / C
function DealSetupPending({
  section,
  proposalId,
}: {
  section: ProposalConfigSection;
  proposalId?: string;
}) {
  const { userId, userName, role } = useRole();
  const approveAction = useProposalConfigStore((s) => s.approve);
  const rejectAction  = useProposalConfigStore((s) => s.reject);
  const storeItem     = useProposalConfigStore((s) => proposalId ? s.items[proposalId] : undefined);

  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason,   setRejectReason]   = useState('');
  const [sodError,       setSodError]       = useState<string | null>(null);

  const makerId      = storeItem?.makerId ?? section.maker?.id;
  const isChecker    = role === 'SENIOR_OPS';
  const isSamePerson = !!makerId && makerId === userId;
  // Case C: has checker role AND is a different person from maker AND there's a pending item
  const canActAsChecker = isChecker && !isSamePerson && !!proposalId && storeItem?.status === 'AWAITING_CHECK';

  const f = section.fields;

  function handleApprove() {
    if (!proposalId) return;
    if (storeItem?.makerId === userId) {
      setSodError('SoD violation: you submitted this — a different Senior Ops user must approve.');
      return;
    }
    approveAction({ proposalId, checkerId: userId, checkerName: userName, checkerRole: role });
  }

  function handleReject() {
    if (!rejectReason.trim() || !proposalId) return;
    rejectAction({ proposalId, checkerId: userId, checkerName: userName, checkerRole: role, reason: rejectReason.trim() });
    setShowRejectForm(false);
    setRejectReason('');
  }

  // ── Case C: checker, different person — show actionable review panel ──────
  if (canActAsChecker) {
    return (
      <div className="flex flex-col gap-5">
        {/* Checker review banner */}
        <div className="flex items-start gap-3 px-4 py-3.5 rounded-lg border border-blue-200 bg-blue-50/60">
          <ShieldCheck className="size-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-blue-900">Pending your sign-off</p>
            <p className="text-[11px] text-blue-700 mt-0.5">
              Submitted by{' '}
              <span className="font-semibold">{storeItem.makerName}</span>
              {' ('}
              <span>{storeItem.makerRole}</span>
              {')'} on{' '}
              <span className="font-mono">{new Date(storeItem.submittedAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
            </p>
          </div>
        </div>

        {/* Read-only snapshot of submitted fields */}
        <DealSetupReadOnlyFields f={f} />
        {f.servicingConfig && <ServicingBlock cfg={f.servicingConfig} />}
        {section.signers.length > 0 && <SignersTable signers={section.signers} locked />}

        {/* Approve / Reject actions */}
        <div className="border-t border-border/20 pt-4">
          {sodError && (
            <div className="flex items-center gap-2 px-3 py-2 mb-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              <XCircle className="size-3.5 shrink-0" />
              {sodError}
            </div>
          )}
          {!showRejectForm ? (
            <div className="flex gap-2">
              <Button
                size="sm"
                className="h-8 text-xs gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white"
                onClick={handleApprove}
              >
                <CheckCircle2 className="size-3.5" /> Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs border-red-300 text-red-700 hover:bg-red-50"
                onClick={() => { setShowRejectForm(true); setSodError(null); }}
              >
                Reject
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Textarea
                rows={2}
                className="text-xs"
                placeholder="Rejection reason (required — will be shown to the maker)…"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-red-300 text-red-700 hover:bg-red-50"
                  disabled={!rejectReason.trim()}
                  onClick={handleReject}
                >
                  Confirm Reject
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => { setShowRejectForm(false); setRejectReason(''); }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Cases A & B: read-only banner (non-checker, or same person as maker) ──
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3 px-4 py-3 rounded-lg border border-amber-200 bg-amber-50/60 text-sm">
        <Clock className="size-4 text-amber-600 shrink-0" />
        <span className="text-amber-800">
          Awaiting sign-off from{' '}
          <strong>Senior Ops / Manager (Proposal)</strong>.
          {isChecker && isSamePerson
            ? ' You submitted this — a different Senior Ops user must approve or reject it.'
            : ' The maker cannot approve their own submission.'}
        </span>
      </div>
      <DealSetupReadOnlyFields f={f} />
      {f.servicingConfig && <ServicingBlock cfg={f.servicingConfig} />}
      <SignersTable signers={section.signers} locked={section.snapshotFrozen} />
    </div>
  );
}

// APPROVED / CLOSED — fully frozen
function DealSetupFrozen({ section }: { section: ProposalConfigSection }) {
  const f = section.fields;
  return (
    <div className="flex flex-col gap-5">
      {section.snapshotFrozen && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-green-50/60 border border-green-200 text-xs text-green-700">
          <Lock className="size-3.5 shrink-0" />
          Signatory snapshot frozen{section.snapshotFrozenAt ? ` · ${fmtDate(section.snapshotFrozenAt)}` : ''}
        </div>
      )}
      <div>
        {f.effectiveDate               && <FieldRow label="Effective Date"                value={fmtDate(f.effectiveDate)} />}
        {f.originalCommencementDate     && <FieldRow label="Original Commencement Date"   value={fmtDate(f.originalCommencementDate)} />}
        {f.originalCommencementDate === null && (
          <FieldRow label="Original Commencement Date" value={<span className="text-xs text-muted-foreground">New policy</span>} />
        )}
        {f.premiumPaymentMode           && <FieldRow label="Premium Payment Mode"         value={f.premiumPaymentMode} />}
        {f.billingFrequency             && <FieldRow label="Billing Frequency"             value={f.billingFrequency} />}
        {f.collectionFrequency          && <FieldRow label="Collection Frequency"          value={f.collectionFrequency} />}
        {f.ccmPreferences?.length       ? <FieldRow label="CCM Preferences"               value={f.ccmPreferences.join(', ')} /> : null}
        {f.deliveryPreferences          && <FieldRow label="Delivery Preferences"          value={f.deliveryPreferences} />}
        {f.beneficiaryNominationDefault && <FieldRow label="Beneficiary Nomination Default" value={f.beneficiaryNominationDefault} />}
        {f.authorisedWaiverHolders?.length ? <FieldRow label="Authorised Waiver Holders" value={f.authorisedWaiverHolders.join(', ')} /> : null}
        {f.kycResponsibility && (
          <FieldRow label="KYC Responsibility" value={
            <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide',
              f.kycResponsibility === 'MPH' ? 'bg-blue-50 text-blue-700' : 'bg-violet-50 text-violet-700')}>
              {f.kycResponsibility === 'MPH' ? 'MPH (Employer)' : 'Insurer'}
            </span>} />
        )}
      </div>
      {f.servicingConfig && <ServicingBlock cfg={f.servicingConfig} />}
      <SignersTable signers={section.signers} locked />
    </div>
  );
}

function DealSetupSection({
  section: initial,
  proposalId,
  proposalName,
}: {
  section: ProposalConfigSection;
  proposalId?: string;
  proposalName?: string;
}) {
  const { userId, userName, role } = useRole();
  const submitAction = useProposalConfigStore((s) => s.submit);
  const storeItem    = useProposalConfigStore((s) => proposalId ? s.items[proposalId] : undefined);

  // Store is authoritative for active approval state; fall back to API-loaded status
  const effectiveStatus: RequirementStatus =
    !storeItem                                ? initial.requirementStatus :
    storeItem.status === 'AWAITING_CHECK'     ? 'IN_PROGRESS' :
    storeItem.status === 'APPROVED'           ? 'CLOSED' :
    /* REJECTED → back to editable OPEN */      'OPEN';

  // For the pending/frozen view, use the store's immutable snapshot (what checker reviews)
  // Initialise from draft cache so in-progress edits survive tab switches
  const [localFields,  setLocalFields]  = useState<DealConfigFields>(
    () => _dealSetupDraftCache.get(proposalId ?? '')?.fields ?? initial.fields
  );
  const [localSigners, setLocalSigners] = useState<SignerRecord[]>(
    () => _dealSetupDraftCache.get(proposalId ?? '')?.signers ?? initial.signers
  );
  const pendingFields  = storeItem?.fields  ?? localFields;
  const pendingSigners = storeItem?.signers ?? localSigners;

  function handleSubmit(fields: DealConfigFields, signers: SignerRecord[]) {
    setLocalFields(fields);
    setLocalSigners(signers);
    if (proposalId) _dealSetupDraftCache.set(proposalId, { fields, signers });
    if (proposalId) {
      submitAction({
        proposalId,
        proposalName: proposalName ?? proposalId,
        makerId:      userId,
        makerName:    userName,
        makerRole:    role,
        submittedAt:  new Date().toISOString(),
        fields,
        signers,
      });
    }
  }

  const assembled = {
    ...initial,
    fields:             pendingFields  as DealConfigFields,
    signers:            pendingSigners as SignerRecord[],
    requirementStatus:  effectiveStatus,
  };
  const isOpen    = effectiveStatus === 'OPEN';
  const isPending = effectiveStatus === 'IN_PROGRESS' || effectiveStatus === 'EVIDENCE_SUBMITTED';
  const isClosed  = effectiveStatus === 'CLOSED' || effectiveStatus === 'APPROVED' || effectiveStatus === 'WAIVED';
  const rejectionReason = storeItem?.status === 'REJECTED' ? storeItem.rejectionReason : undefined;

  const makerStamp  = storeItem
    ? { name: storeItem.makerName,  role: storeItem.makerRole,  at: storeItem.submittedAt }
    : initial.maker;
  const checkerStamp = storeItem?.status === 'APPROVED'
    ? { name: storeItem.checkerName!, role: storeItem.checkerRole!, at: storeItem.checkedAt! }
    : initial.checker;

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-muted/20">
        <span className="text-sm font-semibold text-foreground">Deal Setup &amp; Signatories</span>
        <ReqStatusBadge status={effectiveStatus} />
      </div>
      <div className="px-4 py-5">
        {isOpen    && <DealSetupOpen    initialFields={localFields} initialSigners={localSigners} onSubmit={handleSubmit}
          onDraftChange={(fields, signers) => {
            if (proposalId) _dealSetupDraftCache.set(proposalId, { fields, signers });
          }}
          rejectionReason={rejectionReason} />}
        {isPending && <DealSetupPending section={assembled} proposalId={proposalId} />}
        {isClosed  && <DealSetupFrozen  section={assembled} />}
      </div>
      {(isPending || isClosed) && (
        <MakerCheckerStrip
          maker={makerStamp}
          checker={checkerStamp}
          awaitingCheckFrom={isPending ? 'Senior Ops / Manager (Proposal)' : undefined}
        />
      )}
    </div>
  );
}

// ─── Section 2: Declarations & E-Sign ────────────────────────────────────────

interface MphResponse {
  outcome: 'SIGNED' | 'DECLINED' | 'EXPIRED';
  signerName: string;
  signedAt: string;
  returnChannel: ConsentSection['channel'];
  certRef: string;
}

type ConsentPhase = 'OPEN' | 'PENDING' | 'CLOSED' | 'DECLINED' | 'EXPIRED';

const ESIGN_STATUS_CLS: Record<EsignRecord['status'], string> = {
  SENT:     'bg-blue-50 text-blue-700 border-blue-200',
  SIGNED:   'bg-green-50 text-green-700 border-green-200',
  DECLINED: 'bg-red-50 text-red-700 border-red-200',
  EXPIRED:  'bg-amber-50 text-amber-700 border-amber-200',
};

const CHANNEL_CFG = {
  CCM_EMAIL: { label: 'CCM Email',     Icon: Mail    },
  PORTAL:    { label: 'Portal',        Icon: Globe   },
  WET:       { label: 'Wet (Physical)',Icon: PenLine },
};

function EsignPanel({ esign }: { esign: EsignRecord | null }) {
  if (!esign) return null;
  return (
    <div className="rounded-lg border border-border/40 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border/20 bg-muted/20">
        <span className="flex items-center gap-2 text-xs font-medium text-foreground">
          <FileText className="size-3.5 text-muted-foreground" />
          E-sign Envelope
        </span>
        <span className={cn('px-2 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wide', ESIGN_STATUS_CLS[esign.status])}>
          {esign.status}
        </span>
      </div>
      <div className="px-3 py-3 space-y-0.5">
        <InlineRow label="Provider"    value={esign.provider} />
        <InlineRow label="Envelope ID" value={<span className="font-mono text-[11px]">{esign.envelopeId}</span>} />
        <InlineRow label="Signer"      value={esign.signer} />
        <InlineRow label="Sent"        value={fmtDate(esign.sentAt)} />
        {esign.signedAt    && <InlineRow label="Signed"      value={fmtDate(esign.signedAt)} />}
        {esign.certificateRef && (
          <InlineRow
            label="Certificate"
            value={<span className="font-mono text-[11px] text-blue-600">{esign.certificateRef}</span>}
          />
        )}
      </div>
    </div>
  );
}

// Consent OPEN — declarations "not yet sent" + dispatch action
function ConsentOpen({
  declarations, channel, onDispatch,
}: {
  declarations: DeclarationRecord[];
  channel: ConsentSection['channel'];
  onDispatch: () => void;
}) {
  const channelCfg  = CHANNEL_CFG[channel];
  const ChannelIcon = channelCfg.Icon;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-2.5 px-3 py-3 rounded-lg border border-border/30 bg-muted/20 text-xs text-muted-foreground">
        <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
        <span>
          These declarations will be dispatched to the MPH for e-signature via{' '}
          <span className="font-medium text-foreground">{channelCfg.label}</span>.
          Once dispatched, the MPH must accept each declaration before this requirement closes.
        </span>
      </div>
      <div className="space-y-2">
        {declarations.map((d) => (
          <div key={d.id} className="flex items-start gap-3 px-3 py-2.5 rounded-lg border border-border/30 bg-muted/10">
            <Circle className="size-4 text-muted-foreground/40 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">
                {d.label}
                {d.statSection && <span className="ml-2 text-[10px] text-muted-foreground font-normal">{d.statSection}</span>}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Not yet sent</p>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button size="sm" className="h-8 text-xs gap-1.5" onClick={onDispatch}>
          <Send className="size-3.5" /> Dispatch for E-Sign
        </Button>
        <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <ChannelIcon className="size-3" /> via {channelCfg.label}
        </span>
      </div>
    </div>
  );
}

// Consent IN_PROGRESS — awaiting MPH response, with "Record MPH Response" action
function ConsentInProgress({
  declarations,
  dispatchChannel,
  recording,
  onStartRecording,
  onCancelRecording,
  onSubmitResponse,
}: {
  declarations: DeclarationRecord[];
  dispatchChannel: ConsentSection['channel'];
  recording: boolean;
  onStartRecording: () => void;
  onCancelRecording: () => void;
  onSubmitResponse: (r: MphResponse) => void;
}) {
  const [outcome,       setOutcome]       = useState<MphResponse['outcome']>('SIGNED');
  const [signerName,    setSignerName]    = useState('');
  const [signedAt,      setSignedAt]      = useState('');
  const [returnChannel, setReturnChannel] = useState<ConsentSection['channel']>(dispatchChannel);
  const [certRef,       setCertRef]       = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSubmitResponse({ outcome, signerName, signedAt, returnChannel, certRef });
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Status banner */}
      <div className="flex items-start gap-3 px-3 py-3 rounded-lg border border-blue-200 bg-blue-50/50 text-sm">
        <Clock className="size-4 text-blue-500 shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-blue-800">Awaiting MPH acceptance</p>
          <p className="text-xs text-blue-600 mt-0.5">
            Declarations have been dispatched. Once the MPH responds (via CCM callback, portal, or wet-signed return), record the response below.
          </p>
        </div>
      </div>

      {/* Declaration rows */}
      <div className="space-y-2">
        {declarations.map((d) => (
          <div key={d.id} className={cn('flex items-start gap-3 px-3 py-2.5 rounded-lg border',
            d.sentAt ? 'border-blue-100 bg-blue-50/30' : 'border-border/30 bg-muted/10')}>
            {d.sentAt
              ? <Send className="size-4 text-blue-500 shrink-0 mt-0.5" />
              : <Circle className="size-4 text-muted-foreground/40 shrink-0 mt-0.5" />
            }
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">
                {d.label}
                {d.statSection && <span className="ml-2 text-[10px] text-muted-foreground font-normal">{d.statSection}</span>}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {d.sentAt ? <>Sent · <span className="tabular-nums">{elapsedSince(d.sentAt)} elapsed</span></> : 'Pending'}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Record MPH Response — collapsed/expanded */}
      {!recording ? (
        <div className="flex items-center gap-3">
          <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={onStartRecording}>
            <FileText className="size-3.5" /> Record MPH Response
          </Button>
          <span className="text-[11px] text-muted-foreground">Record the outcome once the MPH accepts, declines, or the envelope expires.</span>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 rounded-lg border border-border/40 bg-muted/10 px-4 py-4"
        >
          <p className="text-sm font-semibold text-foreground">Record MPH Response</p>

          {/* Outcome */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs">Envelope Outcome</Label>
            <div className="flex gap-3">
              {(['SIGNED', 'DECLINED', 'EXPIRED'] as const).map((o) => (
                <label key={o} className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="outcome"
                    value={o}
                    checked={outcome === o}
                    onChange={() => setOutcome(o)}
                    className="accent-foreground"
                  />
                  <span className="text-xs font-medium">{o.charAt(0) + o.slice(1).toLowerCase()}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Signer name — always shown */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs" htmlFor="mph-signer">Signer Name</Label>
            <Input
              id="mph-signer"
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              placeholder="Full name of the signatory"
              className="h-8 text-xs"
            />
          </div>

          {/* Signed-at date — only for SIGNED */}
          {outcome === 'SIGNED' && (
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs" htmlFor="mph-signed-at">Signed-at Date</Label>
              <Input
                id="mph-signed-at"
                type="date"
                value={signedAt}
                onChange={(e) => setSignedAt(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          )}

          {/* Return channel */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs" htmlFor="mph-channel">Return Channel</Label>
            <select
              id="mph-channel"
              value={returnChannel}
              onChange={(e) => setReturnChannel(e.target.value as ConsentSection['channel'])}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="CCM_EMAIL">CCM Email</option>
              <option value="PORTAL">Portal</option>
              <option value="WET">Wet (Physical)</option>
            </select>
            {returnChannel !== dispatchChannel && (
              <p className="text-[10px] text-amber-600">
                Note: dispatched via {CHANNEL_CFG[dispatchChannel].label} — returned via {CHANNEL_CFG[returnChannel].label}
              </p>
            )}
          </div>

          {/* Certificate / proof reference */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs" htmlFor="mph-cert">Certificate / Proof Reference</Label>
            <Input
              id="mph-cert"
              value={certRef}
              onChange={(e) => setCertRef(e.target.value)}
              placeholder="File reference ID or upload reference"
              className="h-8 text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Button
              type="submit"
              size="sm"
              className="h-8 text-xs"
              disabled={!signerName.trim() || (outcome === 'SIGNED' && !signedAt)}
            >
              Confirm Response
            </Button>
            <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={onCancelRecording}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

// Consent DECLINED / EXPIRED — failure state with re-dispatch action
function ConsentFailed({
  declarations,
  failureMode,
  channel,
  onRedispatch,
}: {
  declarations: DeclarationRecord[];
  failureMode: 'DECLINED' | 'EXPIRED';
  channel: ConsentSection['channel'];
  onRedispatch: () => void;
}) {
  const channelCfg  = CHANNEL_CFG[channel];
  const ChannelIcon = channelCfg.Icon;
  const isDeclining = failureMode === 'DECLINED';

  return (
    <div className="flex flex-col gap-5">
      <div className={cn(
        'flex items-start gap-3 px-3 py-3 rounded-lg border text-sm',
        isDeclining
          ? 'border-red-200 bg-red-50/50'
          : 'border-amber-200 bg-amber-50/50',
      )}>
        <XCircle className={cn('size-4 shrink-0 mt-0.5', isDeclining ? 'text-red-500' : 'text-amber-500')} />
        <div>
          <p className={cn('font-medium', isDeclining ? 'text-red-800' : 'text-amber-800')}>
            {isDeclining ? 'MPH declined — re-dispatch required' : 'Envelope expired — re-dispatch required'}
          </p>
          <p className={cn('text-xs mt-0.5', isDeclining ? 'text-red-600' : 'text-amber-600')}>
            {isDeclining
              ? 'The MPH declined the declarations. Review the reason with the MPH and re-dispatch once resolved.'
              : 'The e-sign envelope expired before the MPH completed signing. Re-dispatch to issue a new envelope.'}
          </p>
        </div>
      </div>
      <div className="space-y-2">
        {declarations.map((d) => (
          <div key={d.id} className="flex items-start gap-3 px-3 py-2.5 rounded-lg border border-border/30 bg-muted/10">
            <Circle className="size-4 text-muted-foreground/40 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">
                {d.label}
                {d.statSection && <span className="ml-2 text-[10px] text-muted-foreground font-normal">{d.statSection}</span>}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Awaiting re-dispatch</p>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button size="sm" className="h-8 text-xs gap-1.5" onClick={onRedispatch}>
          <Send className="size-3.5" /> Re-dispatch for E-Sign
        </Button>
        <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <ChannelIcon className="size-3" /> via {channelCfg.label}
        </span>
      </div>
    </div>
  );
}

// Consent CLOSED — signed state
function ConsentClosed({ section }: { section: ConsentSection }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="space-y-2">
        {section.declarations.map((d) => {
          const accepted = !!d.acceptedBy;
          return (
            <div key={d.id} className={cn('flex items-start gap-3 px-3 py-2.5 rounded-lg border',
              accepted ? 'border-green-200 bg-green-50/40' : 'border-border/40 bg-muted/10')}>
              {accepted
                ? <CheckCircle2 className="size-4 text-green-600 shrink-0 mt-0.5" />
                : <Circle       className="size-4 text-muted-foreground shrink-0 mt-0.5" />
              }
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {d.label}
                  {d.statSection && <span className="ml-2 text-[10px] text-muted-foreground font-normal">{d.statSection}</span>}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {accepted
                    ? <>Accepted by <span className="font-medium text-foreground">{d.acceptedBy}</span> · {relTime(d.acceptedAt!)}</>
                    : 'Pending acceptance'}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      {section.esign && <EsignPanel esign={section.esign} />}
    </div>
  );
}

function ConsentSectionPanel({ section: initial, proposalId }: { section: ConsentSection; proposalId?: string }) {
  const channel     = CHANNEL_CFG[initial.channel];
  const ChannelIcon = channel.Icon;

  // Derive initial phase from requirement status
  function statusToPhase(s: RequirementStatus): ConsentPhase {
    if (s === 'CLOSED' || s === 'APPROVED' || s === 'WAIVED') return 'CLOSED';
    if (s === 'IN_PROGRESS' || s === 'EVIDENCE_SUBMITTED') return 'PENDING';
    return 'OPEN';
  }

  const cached = _consentDraftCache.get(proposalId ?? '');

  const [phase,          setPhase]          = useState<ConsentPhase>(cached?.phase ?? statusToPhase(initial.requirementStatus));
  const [localDecls,     setLocalDecls]     = useState<DeclarationRecord[]>(
    cached?.localDecls ?? (initial.declarations.length > 0 ? initial.declarations : DEFAULT_DECLARATIONS),
  );
  const [localEsign,     setLocalEsign]     = useState<EsignRecord | null>(cached?.localEsign ?? initial.esign);
  const [recording,      setRecording]      = useState(false);

  // Persist to cache whenever relevant state changes
  const cacheRef = useRef({ proposalId, phase, localDecls, localEsign });
  useEffect(() => {
    cacheRef.current = { proposalId, phase, localDecls, localEsign };
    if (proposalId) _consentDraftCache.set(proposalId, { phase, localDecls, localEsign });
  }, [proposalId, phase, localDecls, localEsign]);

  function handleDispatch() {
    const now = new Date().toISOString();
    setLocalDecls((prev) => prev.map((d) => ({ ...d, sentAt: now })));
    setLocalEsign(initial.esign ?? {
      envelopeId:  `ENV-${Date.now()}`,
      status:      'SENT',
      provider:    'CCM',
      signer:      '',
      sentAt:      now,
    });
    setPhase('PENDING');
    setRecording(false);
  }

  function handleSubmitResponse(r: MphResponse) {
    if (r.outcome === 'SIGNED') {
      const now = r.signedAt ? new Date(r.signedAt).toISOString() : new Date().toISOString();
      setLocalDecls((prev) => prev.map((d) => ({
        ...d,
        acceptedBy: r.signerName || d.acceptedBy,
        acceptedAt: now,
      })));
      setLocalEsign((prev) => prev
        ? { ...prev, status: 'SIGNED', signer: r.signerName, signedAt: now, certificateRef: r.certRef || prev.certificateRef }
        : null
      );
      setPhase('CLOSED');
    } else {
      // DECLINED or EXPIRED — reset declarations to un-accepted, update envelope status
      setLocalDecls((prev) => prev.map((d) => ({ ...d, acceptedBy: undefined, acceptedAt: undefined, sentAt: undefined })));
      setLocalEsign((prev) => prev
        ? { ...prev, status: r.outcome as 'DECLINED' | 'EXPIRED' }
        : null
      );
      setPhase(r.outcome as 'DECLINED' | 'EXPIRED');
    }
    setRecording(false);
  }

  // Derive badge status from phase
  const badgeStatus: RequirementStatus =
    phase === 'CLOSED'                ? 'CLOSED'      :
    phase === 'PENDING'               ? 'IN_PROGRESS' :
    (phase === 'DECLINED' || phase === 'EXPIRED') ? 'OPEN' :
    /* OPEN */                          'OPEN';

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-muted/20">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-foreground">Declarations &amp; E-Sign</span>
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground border border-border/40 rounded px-2 py-0.5">
            <ChannelIcon className="size-2.5" />
            {channel.label}
          </span>
        </div>
        <ReqStatusBadge status={badgeStatus} />
      </div>
      <div className="px-4 py-5">
        {phase === 'OPEN' && (
          <ConsentOpen declarations={localDecls} channel={initial.channel} onDispatch={handleDispatch} />
        )}
        {phase === 'PENDING' && (
          <ConsentInProgress
            declarations={localDecls}
            dispatchChannel={initial.channel}
            recording={recording}
            onStartRecording={() => setRecording(true)}
            onCancelRecording={() => setRecording(false)}
            onSubmitResponse={handleSubmitResponse}
          />
        )}
        {phase === 'CLOSED' && (
          <ConsentClosed section={{ ...initial, declarations: localDecls, esign: localEsign, requirementStatus: 'CLOSED' }} />
        )}
        {(phase === 'DECLINED' || phase === 'EXPIRED') && (
          <ConsentFailed
            declarations={localDecls}
            failureMode={phase}
            channel={initial.channel}
            onRedispatch={handleDispatch}
          />
        )}
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function ConfigTab({
  configData,
  requirements = [],
  proposalId,
  proposalName,
}: {
  configData?: ConfigTabData;
  requirements?: RequirementLookup[];
  proposalId?: string;
  proposalName?: string;
}) {
  function reqStatus(typeKey: string): RequirementStatus {
    return requirements.find((r) => r.typeKey === typeKey)?.status ?? 'OPEN';
  }

  const configSection: ProposalConfigSection = configData?.proposalConfig ?? {
    requirementStatus: reqStatus('PROPOSAL_CONFIG'),
    fields:            {},
    signers:           [],
    snapshotFrozen:    false,
  };

  const consentSection: ConsentSection = configData?.consent ?? {
    requirementStatus: reqStatus('CONSENT'),
    declarations:      DEFAULT_DECLARATIONS,
    esign:             null,
    channel:           'CCM_EMAIL',
  };

  return (
    <div className="flex flex-col gap-6">
      <DealSetupSection    section={configSection} proposalId={proposalId} proposalName={proposalName} />
      <ConsentSectionPanel section={consentSection} proposalId={proposalId} />
    </div>
  );
}
