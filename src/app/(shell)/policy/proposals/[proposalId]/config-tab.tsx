'use client';

import { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2, Circle, Clock, Lock, ShieldCheck,
  FileText, Mail, Globe, PenLine, User,
  Plus, Trash2, Send, AlertCircle, XCircle,
  Calendar, CreditCard, Wrench, Users,
} from 'lucide-react';
import { useProposalConfigStore } from '@/stores/proposalConfigStore';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from '@/components/ui/tooltip';
import { useRole } from '@/hooks/useRole';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';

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
  BLOCKED:            { label: 'Blocked',            cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'              },
  OPEN:               { label: 'Open',               cls: 'bg-muted text-muted-foreground border-border'       },
  IN_PROGRESS:        { label: 'In Progress',        cls: 'bg-warning-subtle text-warning-emphasis border-warning-border'        },
  EVIDENCE_SUBMITTED: { label: 'Evidence Submitted', cls: 'bg-info-subtle text-info-emphasis border-info-border'           },
  APPROVED:           { label: 'Approved',           cls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border'           },
  WAIVED:             { label: 'Waived',             cls: 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border'     },
  CLOSED:             { label: 'Closed',             cls: 'bg-success-subtle text-success-emphasis border-success-border'        },
  CANCELLED:          { label: 'Cancelled',          cls: 'bg-muted/50 text-muted-foreground/50 border-border' },
};

function ReqStatusBadge({ status }: { status: RequirementStatus }) {
  const { label, cls } = REQ_BADGE[status];
  return (
    <span className={cn('px-2.5 py-1 rounded-full border text-caption-sm font-semibold uppercase tracking-wide', cls)}>
      {label}
    </span>
  );
}

// ─── Shared primitives ────────────────────────────────────────────────────────

function SectionDivider({ label, icon: Icon }: { label: string; icon?: React.FC<{ className?: string }> }) {
  return (
    <div className="flex items-center gap-2">
      {Icon && <Icon className="size-3.5 text-muted-foreground shrink-0" />}
      <p className="text-body font-semibold text-foreground">{label}</p>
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
      <Label className="text-body-sm font-medium text-foreground">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </Label>
      {children}
      {hint && <p className="text-caption text-muted-foreground">{hint}</p>}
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
    <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger className="h-9 text-body">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Single full-width field row: label left, value right */
function FieldRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-2.5 border-b border-border/10 last:border-0">
      <span className="text-body-sm text-muted-foreground shrink-0">{label}</span>
      <span className="text-body font-medium text-foreground text-right">
        {value ?? <span className="text-muted-foreground/60 font-normal">—</span>}
      </span>
    </div>
  );
}

/** Compact inline row used inside nested blocks */
function InlineRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 text-body-sm py-1">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground text-right">
        {value ?? <span className="text-muted-foreground/50 font-normal">—</span>}
      </span>
    </div>
  );
}

/** Maker / checker attribution stamp */
function ActorTag({ stamp }: { stamp: ActorStamp }) {
  const initials = stamp.name.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span className="flex items-center gap-1.5">
      <div className="size-5 rounded-full bg-muted flex items-center justify-center shrink-0 text-micro font-bold text-foreground/60">
        {initials}
      </div>
      <span className="font-medium text-foreground">{stamp.name}</span>
      <span className="text-caption text-muted-foreground">· {stamp.role} · {relTime(stamp.at)}</span>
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
    <div className="rounded-xl border border-border/40 bg-muted/50 px-4 py-3 flex items-center justify-between gap-4 text-body-sm">
      {/* Maker — left */}
      {maker ? (
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-micro font-bold uppercase tracking-wider text-muted-foreground bg-background border border-border/60 px-1.5 py-0.5 rounded shrink-0">Maker</span>
          <ActorTag stamp={maker} />
        </div>
      ) : <div />}

      {/* Checker — right */}
      {checker ? (
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-micro font-bold uppercase tracking-wider text-success-alt-emphasis bg-success-alt-subtle border border-success-alt-border px-1.5 py-0.5 rounded shrink-0">Checker</span>
          <ActorTag stamp={checker} />
        </div>
      ) : awaitingCheckFrom ? (
        <span className="flex items-center gap-1.5 text-amber-600 shrink-0">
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
      <p className="text-caption-sm font-semibold uppercase tracking-wide text-muted-foreground mb-2">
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
  if (signers.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 rounded-xl border border-dashed border-border/50 bg-muted/10">
        <Users className="size-5 text-muted-foreground/30" />
        <p className="text-body-sm text-muted-foreground">No signers designated yet</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {signers.map((s) => {
        const initials = s.name.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase();
        return (
          <div key={s.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-border/40 bg-muted/10 hover:bg-muted/20 transition-colors">
            <div className="size-8 rounded-full bg-muted flex items-center justify-center shrink-0 text-body-sm font-bold text-foreground/60">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-body font-semibold text-foreground leading-tight">{s.name}</p>
              <p className="text-body-sm text-muted-foreground">{s.role}</p>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <span className="text-caption-sm font-medium text-foreground/70 bg-muted px-2 py-0.5 rounded-full">{s.scope}</span>
              <span className="text-caption-sm text-muted-foreground tabular-nums">{s.authorityLimit}</span>
            </div>
            {!locked && onRemove && (
              <button
                onClick={() => onRemove(s.id)}
                className="ml-1 p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

// Module-level draft cache — survives tab switches within the same page session
type DealSetupDraft = { fields: DealConfigFields; signers: SignerRecord[] };
const _dealSetupDraftCache = new Map<string, DealSetupDraft>();

type ConsentDraft = { phase: ConsentPhase; localDecls: DeclarationRecord[]; localEsign: EsignRecord | null };
const _consentDraftCache = new Map<string, ConsentDraft>();
const _consentListeners = new Set<() => void>();

function notifyConsentListeners() { _consentListeners.forEach(fn => fn()); }

export function getConsentDraft(proposalId: string): ConsentDraft | undefined {
  return _consentDraftCache.get(proposalId);
}

export function useConsentDraft(proposalId: string): ConsentDraft | undefined {
  const [, rerender] = useState(0);
  useEffect(() => {
    const fn = () => rerender(n => n + 1);
    _consentListeners.add(fn);
    return () => { _consentListeners.delete(fn); };
  }, []);
  return _consentDraftCache.get(proposalId);
}

// ─── Config submit action registry ───────────────────────────────────────────
type ConfigSubmitAction = { canSubmit: boolean; doSubmit: () => void } | null;
const _configSubmitMap = new Map<string, ConfigSubmitAction>();
const _configSubmitListeners = new Set<() => void>();
function setConfigSubmitAction(proposalId: string, action: ConfigSubmitAction) {
  _configSubmitMap.set(proposalId, action);
  _configSubmitListeners.forEach(fn => fn());
}
export function useConfigSubmitAction(proposalId?: string) {
  const [action, setAction] = useState<ConfigSubmitAction>(
    () => (proposalId ? (_configSubmitMap.get(proposalId) ?? null) : null)
  );
  useEffect(() => {
    const handler = () => setAction(proposalId ? (_configSubmitMap.get(proposalId) ?? null) : null);
    _configSubmitListeners.add(handler);
    handler();
    return () => { _configSubmitListeners.delete(handler); };
  }, [proposalId]);
  return action;
}

// ─── Config checker action registry ──────────────────────────────────────────
type ConfigCheckerAction = { onApprove: () => void; onReject: (reason: string) => void } | null;
const _configCheckerMap = new Map<string, ConfigCheckerAction>();
const _configCheckerListeners = new Set<() => void>();
function setConfigCheckerAction(proposalId: string, action: ConfigCheckerAction) {
  _configCheckerMap.set(proposalId, action);
  _configCheckerListeners.forEach(fn => fn());
}
export function useConfigCheckerAction(proposalId?: string) {
  const [action, setAction] = useState<ConfigCheckerAction>(
    () => (proposalId ? (_configCheckerMap.get(proposalId) ?? null) : null)
  );
  useEffect(() => {
    const handler = () => setAction(proposalId ? (_configCheckerMap.get(proposalId) ?? null) : null);
    _configCheckerListeners.add(handler);
    handler();
    return () => { _configCheckerListeners.delete(handler); };
  }, [proposalId]);
  return action;
}

// ─── Config summary state registry ───────────────────────────────────────────
export interface ConfigSummaryState {
  effectiveDate: string;
  premiumMode: string;
  billingFreq: string;
  collectionFreq: string;
  ccmPrefs: string[];
  deliveryPref: string;
  kycResp: string;
  renewal: string;
  coiIssuance: boolean;
  mpsIssuance: boolean;
  rhlIssuance: boolean;
  beneficiaryDefault: string;
  gracePeriod: string;
  cdFloat: string;
}
const _configSummaryMap = new Map<string, ConfigSummaryState>();
const _configSummaryListeners = new Set<() => void>();
function setConfigSummaryState(proposalId: string, state: ConfigSummaryState) {
  _configSummaryMap.set(proposalId, state);
  _configSummaryListeners.forEach(fn => fn());
}
export function useConfigSummaryState(proposalId?: string) {
  const [state, setState] = useState<ConfigSummaryState | undefined>(
    () => (proposalId ? _configSummaryMap.get(proposalId) : undefined)
  );
  useEffect(() => {
    let live = true;
    const handler = () => {
      if (live) setState(proposalId ? _configSummaryMap.get(proposalId) : undefined);
    };
    _configSummaryListeners.add(handler);
    handler(); // pick up any state already set before this listener registered
    return () => {
      live = false;
      _configSummaryListeners.delete(handler);
    };
  }, [proposalId]);
  return state;
}
function DealSetupOpen({
  initialFields, initialSigners, onSubmit, onDraftChange, rejectionReason, proposalId,
}: {
  initialFields: DealConfigFields;
  initialSigners: SignerRecord[];
  onSubmit: (fields: DealConfigFields, signers: SignerRecord[]) => void;
  onDraftChange?: (fields: DealConfigFields, signers: SignerRecord[]) => void;
  rejectionReason?: string;
  proposalId?: string;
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

  // Register submit action for page-level header button
  useEffect(() => {
    if (!proposalId) return;
    setConfigSubmitAction(proposalId, { canSubmit: !!effectiveDate, doSubmit: handleSubmit });
    return () => setConfigSubmitAction(proposalId, null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposalId, effectiveDate]);

  // Push live state to summary registry on every field change
  useEffect(() => {
    if (!proposalId) return;
    setConfigSummaryState(proposalId, {
      effectiveDate, premiumMode, billingFreq, collectionFreq,
      ccmPrefs, deliveryPref, kycResp, renewal,
      coiIssuance, mpsIssuance, rhlIssuance,
      beneficiaryDefault, gracePeriod, cdFloat,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposalId, effectiveDate, premiumMode, billingFreq, collectionFreq,
      ccmPrefs, deliveryPref, kycResp, renewal, coiIssuance, mpsIssuance, rhlIssuance,
      beneficiaryDefault, gracePeriod, cdFloat]);

  return (
    <div className="flex flex-col gap-4">
      {/* Rejection reason from prior checker decision */}
      {rejectionReason && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg border border-destructive-border bg-destructive-subtle/50">
          <XCircle className="size-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-body-sm font-semibold text-red-800">Rejected — rework required</p>
            <p className="text-body-sm text-destructive-emphasis mt-0.5">{rejectionReason}</p>
          </div>
        </div>
      )}
      {/* Policy Dates */}
      <div className="flex flex-col gap-3">
      <SectionDivider label="Policy Dates" icon={Calendar}/>
      <div className="rounded-xl border border-border/40 bg-background px-4 py-4 flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-4">
          <FormField label="Effective Date" required>
            <Input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="h-10 text-body" />
          </FormField>
          <FormField label="Policy End Date">
            <Input
              type="date"
              disabled
              value={effectiveDate ? (() => { const d = new Date(effectiveDate); d.setFullYear(d.getFullYear() + 1); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })() : ''}
              className="h-10 text-body bg-muted/30"
            />
            <p className="text-caption text-muted-foreground mt-1">Auto-calculated: effective date + 1 year.</p>
          </FormField>
          <FormField label="Original Commencement Date" hint="Leave blank for new policies without a prior commencement date.">
            <Input type="date" value={origCommencement} onChange={(e) => setOrigCommencement(e.target.value)} disabled={noOrigCommencement} className="h-10 text-body" />
            <label className="flex items-center gap-2 text-body-sm text-muted-foreground cursor-pointer mt-1">
              <input type="checkbox" checked={noOrigCommencement}
                onChange={(e) => { setNoOrigCommencement(e.target.checked); if (e.target.checked) setOrigCommencement(''); }}
                className="rounded border-input" />
              New policy — no original commencement date
            </label>
          </FormField>
        </div>
      </div>
      </div>

      {/* Premium & Billing */}
      <div className="flex flex-col gap-3">
      <SectionDivider label="Premium & Billing" icon={CreditCard}/>
      <div className="rounded-xl border border-border/40 bg-background px-4 py-4 flex flex-col gap-5">
        <FormField label="Premium Payment Mode">
          <div className="grid grid-cols-4 gap-2">
            {([
              {v:'ANNUAL',      l:'Annual',      s:'Yearly'},
              {v:'HALF_YEARLY', l:'Half-Yearly', s:'2× / yr'},
              {v:'QUARTERLY',   l:'Quarterly',   s:'4× / yr'},
              {v:'MONTHLY',     l:'Monthly',     s:'12× / yr'},
            ] as const).map(({v,l,s}) => (
              <button key={v} type="button"
                onClick={() => setPremiumMode(premiumMode === v ? '' : v)}
                className={cn(
                  'flex flex-col items-center gap-0.5 rounded-xl border-2 py-2.5 px-1.5 text-center transition-all',
                  premiumMode === v
                    ? 'border-foreground/50 bg-muted/60 shadow-sm'
                    : 'border-border bg-card hover:border-foreground/20 hover:bg-muted/30',
                )}
              >
                <span className="text-body-sm font-semibold text-foreground">{l}</span>
                <span className="text-caption-sm text-muted-foreground leading-tight">{s}</span>
              </button>
            ))}
          </div>
        </FormField>
        <FormField label="Billing Frequency">
          <div className="grid grid-cols-4 gap-2">
            {([
              {v:'ANNUAL',      l:'Annual',      s:'Yearly'},
              {v:'HALF_YEARLY', l:'Half-Yearly', s:'2× / yr'},
              {v:'QUARTERLY',   l:'Quarterly',   s:'4× / yr'},
              {v:'MONTHLY',     l:'Monthly',     s:'12× / yr'},
            ] as const).map(({v,l,s}) => (
              <button key={v} type="button"
                onClick={() => setBillingFreq(billingFreq === v ? '' : v)}
                className={cn(
                  'flex flex-col items-center gap-0.5 rounded-xl border-2 py-2.5 px-1.5 text-center transition-all',
                  billingFreq === v
                    ? 'border-foreground/50 bg-muted/60 shadow-sm'
                    : 'border-border bg-card hover:border-foreground/20 hover:bg-muted/30',
                )}
              >
                <span className="text-body-sm font-semibold text-foreground">{l}</span>
                <span className="text-caption-sm text-muted-foreground leading-tight">{s}</span>
              </button>
            ))}
          </div>
        </FormField>
        <FormField label="Collection Frequency">
          <div className="flex flex-wrap gap-2">
            {([
              {v:'SAME_AS_BILLING', l:'Same as Billing'},
              {v:'ANNUAL',          l:'Annual'},
              {v:'HALF_YEARLY',     l:'Half-Yearly'},
              {v:'QUARTERLY',       l:'Quarterly'},
              {v:'MONTHLY',         l:'Monthly'},
            ] as const).map(({v,l}) => (
              <button key={v} type="button"
                onClick={() => setCollectionFreq(collectionFreq === v ? '' : v)}
                className={cn(
                  'px-3 py-1.5 rounded-full border-2 text-body-sm font-medium transition-all',
                  collectionFreq === v
                    ? 'border-foreground/50 bg-muted/60 text-foreground shadow-sm'
                    : 'border-border bg-card hover:border-foreground/20 hover:bg-muted/30 text-muted-foreground',
                )}
              >
                {l}
              </button>
            ))}
          </div>
        </FormField>
      </div>
      </div>

      {/* Communication */}
      <div className="flex flex-col gap-3">
      <SectionDivider label="Communication & Delivery" icon={Mail}/>
      <div className="rounded-xl border border-border/40 bg-background px-4 py-4 flex flex-col gap-4">
        <FormField label="CCM Preferences">
          <div className="flex flex-wrap gap-2">
            {['EMAIL','PORTAL','SMS','POST'].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => toggleCcm(v)}
                className={cn(
                  'px-3 py-1.5 rounded-full border text-body-sm font-medium transition-all',
                  ccmPrefs.includes(v)
                    ? 'bg-foreground text-background border-foreground shadow-sm'
                    : 'bg-background text-muted-foreground border-border/60 hover:border-foreground/30 hover:text-foreground',
                )}
              >
                {v.charAt(0)+v.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </FormField>
        <FormField label="Delivery Preferences">
          <div className="grid grid-cols-3 gap-2">
            {([
              {v:'EMAIL',    l:'Email',    Icon:Mail   },
              {v:'PORTAL',   l:'Portal',   Icon:Globe  },
              {v:'PHYSICAL', l:'Physical', Icon:PenLine},
            ] as const).map(({v,l,Icon}) => (
              <button key={v} type="button"
                onClick={() => setDeliveryPref(deliveryPref === v ? '' : v)}
                className={cn(
                  'flex flex-col items-center gap-1.5 rounded-xl border-2 py-3 px-2 text-center transition-all',
                  deliveryPref === v
                    ? 'border-foreground/50 bg-muted/60 shadow-sm'
                    : 'border-border bg-card hover:border-foreground/20 hover:bg-muted/30',
                )}
              >
                <Icon className={cn('size-4', deliveryPref === v ? 'text-foreground' : 'text-muted-foreground')} />
                <span className="text-body-sm font-semibold text-foreground">{l}</span>
              </button>
            ))}
          </div>
        </FormField>
      </div>
      </div>

      {/* Underwriting & KYC */}
      <div className="flex flex-col gap-3">
      <SectionDivider label="Underwriting & KYC" icon={ShieldCheck}/>
      <div className="rounded-xl border border-border/40 bg-background px-4 py-4 flex flex-col gap-4">
        <FormField label="Beneficiary Nomination Default">
          <div className="flex flex-col gap-2">
            {([
              {v:'EMPLOYER',        l:'Employer (Assignee)',      s:'Premium-paying employer assigned as beneficiary'},
              {v:'EMPLOYEE_CHOICE', l:"Employee's Choice",        s:'Member nominates their own beneficiary'},
              {v:'NOMINEE_FORM',    l:'Nominee Declaration Form', s:'Formal declaration submitted at inception'},
            ] as const).map(({v,l,s}) => (
              <button key={v} type="button"
                onClick={() => setBeneficiaryDefault(beneficiaryDefault === v ? '' : v)}
                className={cn(
                  'flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition-all',
                  beneficiaryDefault === v
                    ? 'border-foreground/50 bg-muted/60 shadow-sm'
                    : 'border-border bg-card hover:border-foreground/20 hover:bg-muted/30',
                )}
              >
                <div className={cn(
                  'size-4 rounded-full border-2 flex items-center justify-center shrink-0',
                  beneficiaryDefault === v ? 'border-foreground bg-foreground' : 'border-muted-foreground/30 bg-transparent',
                )}>
                  {beneficiaryDefault === v && <span className="size-1.5 rounded-full bg-background block" />}
                </div>
                <div className="min-w-0">
                  <p className="text-body-sm font-semibold text-foreground">{l}</p>
                  <p className="text-caption-sm text-muted-foreground leading-snug mt-0.5">{s}</p>
                </div>
              </button>
            ))}
          </div>
        </FormField>
        <FormField label="Authorised Waiver Holders" hint="Comma-separated names of individuals authorised to waive specific requirements.">
          <Input value={waiverHolders} onChange={(e) => setWaiverHolders(e.target.value)} placeholder="e.g. Priya Mehta, Rahul Sharma" className="h-10 text-body" />
        </FormField>
        <FormField label="KYC Responsibility">
          <div className="inline-flex rounded-lg border border-border/50 overflow-hidden w-fit">
            {(['MPH', 'INSURER'] as const).map((v, i) => (
              <button
                key={v}
                type="button"
                onClick={() => setKycResp(v)}
                className={cn(
                  'px-4 py-2 text-body-sm font-medium transition-all',
                  i > 0 && 'border-l border-border/50',
                  kycResp === v
                    ? 'bg-foreground text-background'
                    : 'bg-background text-muted-foreground hover:text-foreground hover:bg-muted/50',
                )}
              >
                {v === 'MPH' ? 'MPH (Employer)' : 'Insurer'}
              </button>
            ))}
          </div>
        </FormField>
      </div>
      </div>

      {/* Servicing Config */}
      <div className="flex flex-col gap-3">
      <SectionDivider label="Servicing Config" icon={Wrench}/>
      <div className="rounded-xl border border-border/40 bg-background px-4 py-4 flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-4">
          <FormField label="CD Float (days)">
            <Input type="number" min={0} value={cdFloat} onChange={(e) => setCdFloat(e.target.value)} placeholder="e.g. 30" className="h-10 text-body" />
          </FormField>
          <FormField label="Grace Period (days)">
            <Input type="number" min={0} value={gracePeriod} onChange={(e) => setGracePeriod(e.target.value)} placeholder="e.g. 15" className="h-10 text-body" />
          </FormField>
        </div>
        <FormField label="Renewal Mode">
          <div className="grid grid-cols-2 gap-2">
            {([
              {v:'AUTO',   l:'Automatic', s:'Auto-renews at year end'},
              {v:'MANUAL', l:'Manual',    s:'Operator confirms each renewal'},
            ] as const).map(({v,l,s}) => (
              <button key={v} type="button"
                onClick={() => setRenewal(renewal === v ? '' : v)}
                className={cn(
                  'flex flex-col items-start gap-0.5 rounded-xl border-2 p-3 text-left transition-all',
                  renewal === v
                    ? 'border-foreground/50 bg-muted/60 shadow-sm'
                    : 'border-border bg-card hover:border-foreground/20 hover:bg-muted/30',
                )}
              >
                <span className="text-body-sm font-semibold text-foreground">{l}</span>
                <span className="text-caption-sm text-muted-foreground leading-snug">{s}</span>
              </button>
            ))}
          </div>
        </FormField>
        <div className="flex flex-wrap gap-5">
          {[
            {k:'coi',l:'COI Issuance',s:coiIssuance,fn:setCoiIssuance},
            {k:'mps',l:'MPS Issuance',s:mpsIssuance,fn:setMpsIssuance},
            {k:'rhl',l:'RHL Issuance',s:rhlIssuance,fn:setRhlIssuance},
          ].map(({k,l,s,fn}) => (
            <button
              key={k}
              type="button"
              role="switch"
              aria-checked={s}
              onClick={() => fn(!s)}
              className="flex items-center gap-2.5"
            >
              <div className={cn(
                'relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200',
                s ? 'bg-foreground' : 'bg-muted-foreground/25',
              )}>
                <span className={cn(
                  'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200',
                  s ? 'translate-x-4' : 'translate-x-0',
                )} />
              </div>
              <span className={cn('text-body-sm font-medium', s ? 'text-foreground' : 'text-muted-foreground')}>{l}</span>
            </button>
          ))}
        </div>
      </div>
      </div>

      {/* Sticky action bar removed — button is in the page-level header */}
    </div>
  );
}

// ─── Exported summary panel (rendered at page level beside the scroll container)
export function ConfigSummaryPanel({ proposalId, proposalName }: { proposalId?: string; proposalName?: string }) {
  const s = useConfigSummaryState(proposalId);
  if (!s) return null;
  const { effectiveDate, premiumMode, billingFreq, collectionFreq,
          ccmPrefs, deliveryPref, kycResp, renewal,
          coiIssuance, mpsIssuance, rhlIssuance,
          beneficiaryDefault, gracePeriod, cdFloat } = s;
  // All 8 required fields must be set for green
  const allComplete = !!(effectiveDate && premiumMode && billingFreq && deliveryPref &&
                         kycResp && renewal && beneficiaryDefault && gracePeriod);
  // Partial: at least one of the 8 is set
  const anyFilled   = !!(effectiveDate || premiumMode || billingFreq || deliveryPref ||
                         kycResp || renewal || beneficiaryDefault || gracePeriod);

  // Helpers
  const hasName = !!(proposalName && proposalName.trim());
  const initials = hasName
    ? proposalName!.trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : null;
  const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const endDate = effectiveDate
    ? (() => { const d = new Date(effectiveDate); d.setFullYear(d.getFullYear() + 1); d.setDate(d.getDate() - 1); return fmt(d.toISOString()); })()
    : null;
  const fmtMode = (v: string) => v.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase());

  // Premium mode colour
  const modeClr =
    premiumMode === 'ANNUAL'      ? 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border' :
    premiumMode === 'HALF_YEARLY' ? 'bg-info-subtle text-info-emphasis border-info-border' :
    premiumMode === 'QUARTERLY'   ? 'bg-warning-subtle text-warning-emphasis border-warning-border' :
    premiumMode === 'MONTHLY'     ? 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border' :
    'bg-muted text-muted-foreground border-border';

  // Delivery colour
  const delivClr =
    deliveryPref === 'EMAIL'      ? 'bg-info-subtle text-info-emphasis border-info-border' :
    deliveryPref === 'PORTAL'     ? 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border' :
    deliveryPref === 'PHYSICAL'   ? 'bg-warning-subtle text-warning-emphasis border-warning-border' :
    'bg-muted text-muted-foreground border-border';

  return (
    <div className="w-72 shrink-0 border-l border-border/40 bg-muted/5 overflow-y-auto px-4 py-4">
      <div className={cn(
        'rounded-2xl border bg-card shadow-md overflow-hidden transition-colors duration-500',
        allComplete ? 'border-emerald-600/30' : anyFilled ? 'border-amber-400/40' : 'border-border/70',
      )}>

        {/* ── Header: client name ──────────────────────────────── */}
        <div className={cn(
          'px-5 pt-5 pb-4 bg-gradient-to-b transition-colors duration-500',
          allComplete ? 'from-emerald-50/70 to-transparent' : anyFilled ? 'from-amber-50/50 to-transparent' : 'from-muted/40 to-transparent',
        )}>
          <div className="flex items-start gap-3">
            <div className={cn(
              'flex items-center justify-center rounded-xl size-10 text-body font-bold shrink-0 transition-colors',
              hasName ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground/40',
            )}>
              {hasName ? initials : (
                <svg xmlns="http://www.w3.org/2000/svg" className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path d="M10 12h4M10 8h4M14 21v-3a2 2 0 0 0-4 0v3M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
                </svg>
              )}
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              {hasName ? (
                <h2 className="text-body-lg font-bold leading-tight text-foreground break-words">{proposalName}</h2>
              ) : (
                <h2 className="text-body-lg font-bold leading-tight text-muted-foreground/30 italic select-none">Client name</h2>
              )}
              {proposalId && (
                <span className="inline-flex items-center rounded border bg-background px-1.5 py-0.5 text-caption-sm font-mono text-muted-foreground/70 mt-1.5">
                  {proposalId}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="h-px bg-border/40" />

        {/* ── Policy Period ───────────────────────────────────── */}
        <div className="px-5 py-4">
          <p className="text-micro font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2">Policy period</p>
          {effectiveDate ? (
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-body font-semibold tabular-nums text-foreground">{fmt(effectiveDate)}</span>
                <span className="text-muted-foreground/40 text-body-sm">→</span>
                <span className="text-body font-semibold tabular-nums text-foreground">{endDate}</span>
              </div>
              <p className="text-caption-sm text-muted-foreground">1 year policy</p>
            </div>
          ) : <p className="text-body-sm text-muted-foreground/40">—</p>}
        </div>

        <div className="h-px bg-border/40" />

        {/* ── Payment ─────────────────────────────────────────── */}
        <div className="px-5 py-4">
          <p className="text-micro font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2">Payment</p>
          {premiumMode ? (
            <div className="space-y-1.5">
              <span className={cn('inline-flex items-center text-caption font-semibold rounded-lg px-2.5 py-1 border', modeClr)}>
                {fmtMode(premiumMode)}
              </span>
              {(billingFreq || collectionFreq) && (
                <p className="text-caption-sm text-muted-foreground">
                  {[billingFreq && billingFreq !== premiumMode ? `${fmtMode(billingFreq)} billing` : null,
                    collectionFreq && collectionFreq !== 'SAME_AS_BILLING' ? `${fmtMode(collectionFreq)} collection` : null,
                  ].filter(Boolean).join(' · ') || 'Same billing & collection'}
                </p>
              )}
            </div>
          ) : <p className="text-body-sm text-muted-foreground/40">—</p>}
        </div>

        <div className="h-px bg-border/40" />

        {/* ── Delivery ────────────────────────────────────────── */}
        <div className="px-5 py-4">
          <p className="text-micro font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2">Delivery</p>
          {deliveryPref ? (
            <div className="space-y-1.5">
              <span className={cn('inline-flex items-center text-caption font-semibold rounded-lg px-2.5 py-1 border', delivClr)}>
                {fmtMode(deliveryPref)}
              </span>
              {ccmPrefs.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {ccmPrefs.map(p => (
                    <span key={p} className="text-caption-sm bg-muted/60 border border-border/40 rounded px-1.5 py-0.5 text-muted-foreground">{p}</span>
                  ))}
                </div>
              )}
            </div>
          ) : <p className="text-body-sm text-muted-foreground/40">—</p>}
        </div>

        {/* ── Compliance ─────────────────────────────────────── */}
        {(beneficiaryDefault || kycResp) && (
          <>
          <div className="h-px bg-border/40" />
          <div className="px-5 py-4">
            <p className="text-micro font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2">Compliance</p>
            <div className="space-y-1.5">
              {kycResp && (
                <div className="flex items-center justify-between">
                  <span className="text-caption-sm text-muted-foreground/70">KYC</span>
                  <span className={cn(
                    'text-caption-sm font-medium px-1.5 py-0.5 rounded border',
                    kycResp === 'MPH' ? 'bg-info-subtle text-info-emphasis border-info-border' : 'bg-accent-1-subtle text-accent-1-emphasis border-accent-1-border',
                  )}>{kycResp === 'MPH' ? 'Employer' : 'Insurer'}</span>
                </div>
              )}
              {beneficiaryDefault && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-caption-sm text-muted-foreground/70 shrink-0">Beneficiary</span>
                  <span className="text-caption-sm font-medium text-foreground text-right truncate">
                    {beneficiaryDefault === 'EMPLOYER_ASSIGNEE' ? 'Employer (Assignee)' :
                     beneficiaryDefault === 'EMPLOYEE_CHOICE'  ? "Employee's Choice" :
                     beneficiaryDefault === 'NOMINEE_FORM'     ? 'Nominee Declaration' :
                     beneficiaryDefault}
                  </span>
                </div>
              )}
            </div>
          </div>
          </>
        )}

        <div className="h-px bg-border/40" />

        {/* ── Servicing ───────────────────────────────────────── */}
        <div className="px-5 py-4">
          <p className="text-micro font-semibold uppercase tracking-[0.15em] text-muted-foreground/70 mb-2">Servicing</p>
          {(renewal || gracePeriod || cdFloat || coiIssuance || mpsIssuance || rhlIssuance) ? (
            <div className="space-y-1.5">
              {renewal && (
                <span className={cn(
                  'inline-flex items-center text-caption font-semibold rounded-lg px-2.5 py-1 border',
                  renewal === 'AUTO' ? 'bg-success-alt-subtle text-success-alt-emphasis border-success-alt-border' : 'bg-muted text-muted-foreground border-border',
                )}>
                  {renewal === 'AUTO' ? 'Auto-renew' : 'Manual renewal'}
                </span>
              )}
              {(gracePeriod || cdFloat) && (
                <p className="text-caption-sm text-muted-foreground">
                  {[gracePeriod ? `${gracePeriod}d grace` : null,
                    cdFloat    ? `${cdFloat}d float`  : null,
                  ].filter(Boolean).join(' · ')}
                </p>
              )}
              <div className="flex flex-wrap gap-1">
                {coiIssuance && <span className="text-caption-sm bg-muted/60 border border-border/40 rounded px-1.5 py-0.5 text-muted-foreground">COI</span>}
                {mpsIssuance && <span className="text-caption-sm bg-muted/60 border border-border/40 rounded px-1.5 py-0.5 text-muted-foreground">MPS</span>}
                {rhlIssuance && <span className="text-caption-sm bg-muted/60 border border-border/40 rounded px-1.5 py-0.5 text-muted-foreground">RHL</span>}
              </div>
            </div>
          ) : <p className="text-body-sm text-muted-foreground/40">—</p>}
        </div>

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
        <FieldRow label="Original Commencement Date" value={<span className="text-body-sm text-muted-foreground">New policy</span>} />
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
          <span className={cn('px-1.5 py-0.5 rounded text-caption-sm font-semibold uppercase tracking-wide',
            f.kycResponsibility === 'MPH' ? 'bg-info-subtle text-info-emphasis' : 'bg-accent-1-subtle text-accent-1-emphasis')}>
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
  // Demo: skip same-person SoD guard so role-switching in a single session works
  const canActAsChecker = isChecker && !!proposalId && storeItem?.status === 'AWAITING_CHECK';

  // Register/deregister checker actions for page-level header buttons
  useEffect(() => {
    if (!proposalId) return;
    if (canActAsChecker) {
      setConfigCheckerAction(proposalId, { onApprove: handleApprove, onReject: handleReject });
    } else {
      setConfigCheckerAction(proposalId, null);
    }
    return () => setConfigCheckerAction(proposalId, null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposalId, canActAsChecker]);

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
        <div className="flex items-start gap-3 px-4 py-3.5 rounded-lg border border-info-border bg-info-subtle/60">
          <ShieldCheck className="size-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-body font-semibold text-blue-900">Pending your sign-off</p>
            <p className="text-caption text-info-emphasis mt-0.5">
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

        {/* Approve / Reject actions moved to page-level header */}
      </div>
    );
  }

  // ── Cases A & B: read-only banner (non-checker, or same person as maker) ──
  return (
    <div className="flex flex-col gap-5">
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
    <div className="flex flex-col gap-4">

      {/* ── Policy Terms ───────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-body font-semibold text-foreground">Policy Terms</p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {f.effectiveDate && (
            <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5">
              <p className="text-caption-sm text-muted-foreground">Effective Date</p>
              <p className="text-body font-semibold text-foreground">{fmtDate(f.effectiveDate)}</p>
            </div>
          )}
          <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5">
            <p className="text-caption-sm text-muted-foreground">Original Commencement</p>
            <p className="text-body font-semibold text-foreground">
              {f.originalCommencementDate ? fmtDate(f.originalCommencementDate) : <span className="text-muted-foreground font-normal">New policy</span>}
            </p>
          </div>
          {f.premiumPaymentMode && (
            <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5">
              <p className="text-caption-sm text-muted-foreground">Payment Mode</p>
              <p className="text-body font-semibold text-foreground">{f.premiumPaymentMode}</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Billing & Collection ────────────────────────────────────────── */}
      {(f.billingFrequency || f.collectionFrequency || f.servicingConfig?.cdFloatDays) && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="text-body font-semibold text-foreground">Billing & Collection</p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {f.billingFrequency && (
              <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5">
                <p className="text-caption-sm text-muted-foreground">Billing Frequency</p>
                <p className="text-body font-semibold text-foreground">{f.billingFrequency}</p>
              </div>
            )}
            {f.collectionFrequency && (
              <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5">
                <p className="text-caption-sm text-muted-foreground">Collection Frequency</p>
                <p className="text-body font-semibold text-foreground">{f.collectionFrequency}</p>
              </div>
            )}
            {f.servicingConfig?.cdFloatDays != null && (
              <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5">
                <p className="text-caption-sm text-muted-foreground">CD Float</p>
                <p className="text-body font-semibold text-foreground">{f.servicingConfig.cdFloatDays} days</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Compliance & Delivery ───────────────────────────────────────── */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-body font-semibold text-foreground">Compliance & Delivery</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {f.kycResponsibility && (
            <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-1">
              <p className="text-caption-sm text-muted-foreground">KYC Responsibility</p>
              <span className={cn('self-start px-2 py-0.5 rounded text-caption font-semibold uppercase tracking-wide',
                f.kycResponsibility === 'MPH' ? 'bg-info-subtle text-info-emphasis' : 'bg-accent-1-subtle text-accent-1-emphasis')}>
                {f.kycResponsibility === 'MPH' ? 'MPH (Employer)' : 'Insurer'}
              </span>
            </div>
          )}
          {f.deliveryPreferences && (
            <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5">
              <p className="text-caption-sm text-muted-foreground">Delivery Preferences</p>
              <p className="text-body font-semibold text-foreground">{f.deliveryPreferences}</p>
            </div>
          )}
          {f.ccmPreferences?.length ? (
            <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-1.5">
              <p className="text-caption-sm text-muted-foreground">CCM Preferences</p>
              <div className="flex flex-wrap gap-1">
                {f.ccmPreferences.map(p => (
                  <span key={p} className="text-caption font-medium px-2 py-0.5 rounded-full bg-muted/60 border border-border/40 text-foreground/80">{p}</span>
                ))}
              </div>
            </div>
          ) : null}
          {f.beneficiaryNominationDefault && (
            <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5">
              <p className="text-caption-sm text-muted-foreground">Beneficiary Nomination</p>
              <p className="text-body font-semibold text-foreground">{f.beneficiaryNominationDefault}</p>
            </div>
          )}
          {f.authorisedWaiverHolders?.length ? (
            <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-1.5">
              <p className="text-caption-sm text-muted-foreground">Authorised Waiver Holders</p>
              <div className="flex flex-wrap gap-1">
                {f.authorisedWaiverHolders.map(h => (
                  <span key={h} className="text-caption font-medium px-2 py-0.5 rounded-full bg-muted/60 border border-border/40 text-foreground/80">{h}</span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* ── Servicing Config ────────────────────────────────────────────── */}
      {f.servicingConfig && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="text-body font-semibold text-foreground">Servicing</p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {f.servicingConfig.gracePeriodDays != null && (
              <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5">
                <p className="text-caption-sm text-muted-foreground">Grace Period</p>
                <p className="text-body font-semibold text-foreground">{f.servicingConfig.gracePeriodDays} days</p>
              </div>
            )}
            {f.servicingConfig.renewal && (
              <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-0.5">
                <p className="text-caption-sm text-muted-foreground">Renewal</p>
                <p className="text-body font-semibold text-foreground">{f.servicingConfig.renewal}</p>
              </div>
            )}
            <div className="rounded-lg border border-border/30 bg-muted/5 px-3 py-2.5 flex flex-col gap-1.5">
              <p className="text-caption-sm text-muted-foreground">Issuance</p>
              <div className="flex flex-wrap gap-1">
                {f.servicingConfig.coiIssuance && <span className="text-caption font-medium px-2 py-0.5 rounded-full bg-success-subtle border border-success-border text-success-emphasis">COI</span>}
                {f.servicingConfig.mpsIssuance && <span className="text-caption font-medium px-2 py-0.5 rounded-full bg-success-subtle border border-success-border text-success-emphasis">MPS</span>}
                {f.servicingConfig.rhlIssuance && <span className="text-caption font-medium px-2 py-0.5 rounded-full bg-success-subtle border border-success-border text-success-emphasis">RHL</span>}
                {!f.servicingConfig.coiIssuance && !f.servicingConfig.mpsIssuance && !f.servicingConfig.rhlIssuance && (
                  <span className="text-body-sm text-muted-foreground">None</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Signatories ─────────────────────────────────────────────────── */}
      {section.signers.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="text-body font-semibold text-foreground">Signatories</p>
            {section.snapshotFrozenAt && (
              <p className="text-body-sm text-muted-foreground">Frozen {fmtDate(section.snapshotFrozenAt)}</p>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {section.signers.map((signer) => {
              const initials = signer.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase();
              return (
                <div key={signer.id} className="flex flex-col items-center gap-3 rounded-xl border border-border/40 bg-background p-4 text-center">
                  <div className="size-12 rounded-full bg-muted flex items-center justify-center">
                    <span className="text-body font-semibold text-muted-foreground">{initials}</span>
                  </div>
                  <div>
                    <p className="text-body font-semibold text-foreground leading-tight">{signer.name}</p>
                    <p className="text-caption text-muted-foreground mt-0.5">{signer.role}</p>
                  </div>
                  <span className="text-caption-sm font-medium px-2.5 py-0.5 rounded-full bg-muted/60 text-muted-foreground border border-border/40">
                    {signer.scope}
                  </span>
                  <div className="w-full border-t border-border/40 pt-2">
                    <span className="font-mono text-caption font-semibold text-foreground/70">{signer.authorityLimit}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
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
    <div className="flex flex-col gap-4">
      <div>
        {isOpen    && <DealSetupOpen    initialFields={localFields} initialSigners={localSigners} onSubmit={handleSubmit}
          proposalId={proposalId}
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
  SENT:     'bg-info-subtle text-info-emphasis border-info-border',
  SIGNED:   'bg-success-subtle text-success-emphasis border-success-border',
  DECLINED: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border',
  EXPIRED:  'bg-warning-subtle text-warning-emphasis border-warning-border',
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
        <span className="flex items-center gap-2 text-body-sm font-medium text-foreground">
          <FileText className="size-3.5 text-muted-foreground" />
          E-sign Envelope
        </span>
        <span className={cn('px-2 py-0.5 rounded border text-caption-sm font-semibold uppercase tracking-wide', ESIGN_STATUS_CLS[esign.status])}>
          {esign.status}
        </span>
      </div>
      <div className="px-3 py-3 space-y-0.5">
        <InlineRow label="Provider"    value={esign.provider} />
        <InlineRow label="Envelope ID" value={<span className="font-mono text-caption">{esign.envelopeId}</span>} />
        <InlineRow label="Signer"      value={esign.signer} />
        <InlineRow label="Sent"        value={fmtDate(esign.sentAt)} />
        {esign.signedAt    && <InlineRow label="Signed"      value={fmtDate(esign.signedAt)} />}
        {esign.certificateRef && (
          <InlineRow
            label="Certificate"
            value={<span className="font-mono text-caption text-blue-600">{esign.certificateRef}</span>}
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
      <div className="flex items-start gap-2.5 px-3 py-3 rounded-lg border border-border/30 bg-muted/20 text-body-sm text-muted-foreground">
        <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
        <span>
          These declarations will be dispatched to the MPH for e-signature via{' '}
          <span className="font-medium text-foreground">{channelCfg.label}</span>.
          Once dispatched, the MPH must accept each declaration before this requirement closes.
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {declarations.map((d) => (
          <div key={d.id} className="rounded-xl border border-border flex flex-col overflow-hidden">
            <div className="p-3 flex flex-col gap-2.5 flex-1">
              {/* Icon + badge row */}
              <div className="flex items-start justify-between gap-2">
                <div className="size-8 rounded-lg flex items-center justify-center shrink-0 bg-muted">
                  <Circle className="size-4 text-muted-foreground/40" />
                </div>
                <span className="text-caption font-medium px-2 py-0.5 rounded-full border shrink-0 bg-muted/50 text-muted-foreground border-border/60">
                  Not yet sent
                </span>
              </div>
              {/* Label + statutory tag */}
              <div className="flex-1">
                <p className="text-body-sm font-semibold leading-snug text-foreground">{d.label}</p>
                {d.statSection && (
                  <span className="inline-block mt-1 text-caption-sm font-medium text-muted-foreground bg-muted/50 border border-border/40 px-1.5 py-0.5 rounded">
                    IRDAI
                  </span>
                )}
              </div>
            </div>
            <div className="border-t border-border/40 px-3 py-2">
              <p className="text-caption-sm text-muted-foreground">Pending dispatch</p>
            </div>
          </div>
        ))}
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
      <div className="flex items-start gap-3 px-3 py-3 rounded-lg border border-info-border bg-info-subtle/50 text-body">
        <Clock className="size-4 text-blue-500 shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-blue-800">Awaiting MPH acceptance</p>
          <p className="text-body-sm text-blue-600 mt-0.5">
            Declarations have been dispatched. Once the MPH responds (via CCM callback, portal, or wet-signed return), record the response below.
          </p>
        </div>
      </div>

      {/* Declaration cards */}
      <div className="grid grid-cols-3 gap-3">
        {declarations.map((d) => {
          const isSent = !!d.sentAt;
          return (
            <div key={d.id} className={cn(
              'rounded-xl border flex flex-col overflow-hidden',
              isSent ? 'border-info-border' : 'border-border',
            )}>
              <div className="p-3 flex flex-col gap-2.5 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className={cn('size-8 rounded-lg flex items-center justify-center shrink-0', isSent ? 'bg-info-subtle' : 'bg-muted')}>
                    {isSent
                      ? <Send className="size-4 text-blue-500" />
                      : <Circle className="size-4 text-muted-foreground/40" />
                    }
                  </div>
                  <span className={cn(
                    'text-caption font-medium px-2 py-0.5 rounded-full border shrink-0',
                    isSent
                      ? 'bg-info-subtle text-info-emphasis border-info-border'
                      : 'bg-muted/50 text-muted-foreground border-border/60',
                  )}>
                    {isSent ? 'Sent' : 'Pending'}
                  </span>
                </div>
                <div className="flex-1">
                  <p className="text-body-sm font-semibold leading-snug text-foreground">{d.label}</p>
                  {d.statSection && (
                    <span className="inline-block mt-1 text-caption-sm font-medium text-muted-foreground bg-muted/50 border border-border/40 px-1.5 py-0.5 rounded">
                      IRDAI
                    </span>
                  )}
                </div>
              </div>
              <div className="border-t border-border/40 px-3 py-2">
                <p className="text-caption-sm text-muted-foreground tabular-nums">
                  {isSent ? <>Sent · {elapsedSince(d.sentAt!)} elapsed</> : 'Awaiting dispatch'}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Record MPH Response — collapsed/expanded */}
      {!recording ? (
        <div className="flex items-center gap-3">
          <Button size="sm" variant="outline" className="h-8 text-body-sm gap-1.5" onClick={onStartRecording}>
            <FileText className="size-3.5" /> Record MPH Response
          </Button>
          <span className="text-caption text-muted-foreground">Record the outcome once the MPH accepts, declines, or the envelope expires.</span>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 rounded-lg border border-border/40 bg-muted/10 px-4 py-4"
        >
          <p className="text-body font-semibold text-foreground">Record MPH Response</p>

          {/* Outcome */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-body-sm">Envelope Outcome</Label>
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
                  <span className="text-body-sm font-medium">{o.charAt(0) + o.slice(1).toLowerCase()}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Signer name — always shown */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-body-sm" htmlFor="mph-signer">Signer Name</Label>
            <Input
              id="mph-signer"
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              placeholder="Full name of the signatory"
              className="h-8 text-body-sm"
            />
          </div>

          {/* Signed-at date — only for SIGNED */}
          {outcome === 'SIGNED' && (
            <div className="flex flex-col gap-1.5">
              <Label className="text-body-sm" htmlFor="mph-signed-at">Signed-at Date</Label>
              <Input
                id="mph-signed-at"
                type="date"
                value={signedAt}
                onChange={(e) => setSignedAt(e.target.value)}
                className="h-8 text-body-sm"
              />
            </div>
          )}

          {/* Return channel */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-body-sm" htmlFor="mph-channel">Return Channel</Label>
            <select
              id="mph-channel"
              value={returnChannel}
              onChange={(e) => setReturnChannel(e.target.value as ConsentSection['channel'])}
              className="h-8 rounded-md border border-input bg-background px-2 text-body-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="CCM_EMAIL">CCM Email</option>
              <option value="PORTAL">Portal</option>
              <option value="WET">Wet (Physical)</option>
            </select>
            {returnChannel !== dispatchChannel && (
              <p className="text-caption-sm text-amber-600">
                Note: dispatched via {CHANNEL_CFG[dispatchChannel].label} — returned via {CHANNEL_CFG[returnChannel].label}
              </p>
            )}
          </div>

          {/* Certificate / proof reference */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-body-sm" htmlFor="mph-cert">Certificate / Proof Reference</Label>
            <Input
              id="mph-cert"
              value={certRef}
              onChange={(e) => setCertRef(e.target.value)}
              placeholder="File reference ID or upload reference"
              className="h-8 text-body-sm"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Button
              type="submit"
              size="sm"
              className="h-8 text-body-sm"
              disabled={!signerName.trim() || (outcome === 'SIGNED' && !signedAt)}
            >
              Confirm Response
            </Button>
            <Button type="button" size="sm" variant="ghost" className="h-8 text-body-sm" onClick={onCancelRecording}>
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
        'flex items-start gap-3 px-3 py-3 rounded-lg border text-body',
        isDeclining
          ? 'border-destructive-border bg-destructive-subtle/50'
          : 'border-warning-border bg-warning-subtle/50',
      )}>
        <XCircle className={cn('size-4 shrink-0 mt-0.5', isDeclining ? 'text-red-500' : 'text-amber-500')} />
        <div>
          <p className={cn('font-medium', isDeclining ? 'text-red-800' : 'text-amber-800')}>
            {isDeclining ? 'MPH declined — re-dispatch required' : 'Envelope expired — re-dispatch required'}
          </p>
          <p className={cn('text-body-sm mt-0.5', isDeclining ? 'text-red-600' : 'text-amber-600')}>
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
              <p className="text-body font-medium text-foreground">
                {d.label}
                {d.statSection && <span className="ml-2 text-caption-sm text-muted-foreground font-normal">{d.statSection}</span>}
              </p>
              <p className="text-caption text-muted-foreground mt-0.5">Awaiting re-dispatch</p>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button size="sm" className="h-8 text-body-sm gap-1.5" onClick={onRedispatch}>
          <Send className="size-3.5" /> Re-dispatch for E-Sign
        </Button>
        <span className="flex items-center gap-1 text-caption text-muted-foreground">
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
      <div className="flex flex-col gap-1">
        {section.declarations.map((d) => {
          const accepted = !!d.acceptedBy;
          return (
            <div key={d.id} className="flex items-start gap-3 py-2">
              {accepted
                ? <CheckCircle2 className="size-4 text-green-600 shrink-0 mt-0.5" />
                : <Circle       className="size-4 text-muted-foreground shrink-0 mt-0.5" />
              }
              <div className="flex-1 min-w-0">
                <p className="text-body font-medium text-foreground">
                  {d.label}
                  {d.statSection && <span className="ml-2 text-caption-sm text-muted-foreground font-normal">{d.statSection}</span>}
                </p>
                <p className="text-caption-sm text-muted-foreground mt-0.5">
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

export function ConsentSectionPanel({ section: initial, proposalId }: { section: ConsentSection; proposalId?: string }) {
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
    if (proposalId) { _consentDraftCache.set(proposalId, { phase, localDecls, localEsign }); notifyConsentListeners(); }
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
    <>
      {/* Header with contextual action */}
      <div className="shrink-0 flex items-center justify-between px-4 pt-4 pb-3 border-b border-border/40">
        <p className="text-body font-semibold text-foreground">Declarations</p>
        {phase === 'OPEN' && (
          <div className="flex items-center gap-2">
            <Button size="sm" className="h-7 text-body-sm gap-1.5" onClick={handleDispatch}>
              <Send className="size-3.5" /> Dispatch for E-Sign
            </Button>
          </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto">
      <div className="px-4 py-4">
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
    </>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function ConfigTab({
  configData,
  requirements = [],
  proposalId,
  proposalName,
  hideHeader,
}: {
  configData?: ConfigTabData;
  requirements?: RequirementLookup[];
  proposalId?: string;
  proposalName?: string;
  hideHeader?: boolean;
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

  const frozenChecker = configSection.checker;
  const frozenAt = configSection.snapshotFrozenAt;
  const frozenDateStr = frozenAt
    ? new Date(frozenAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  return (
    <div className="flex flex-col gap-4">
      {!hideHeader && (
      <div className="flex items-center justify-between">
        <p className="text-body font-semibold text-foreground">Proposal Setup</p>
        {configSection.snapshotFrozen && (frozenChecker || frozenDateStr) && (
          <p className="text-body-sm text-muted-foreground">
            {frozenChecker && `By ${frozenChecker.name}`}{frozenChecker && frozenDateStr && ' on '}{frozenDateStr}
          </p>
        )}
      </div>
      )}
      <DealSetupSection section={configSection} proposalId={proposalId} proposalName={proposalName} />
    </div>
  );
}
