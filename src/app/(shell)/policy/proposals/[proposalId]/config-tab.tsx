'use client';

import { useState } from 'react';
import {
  CheckCircle2, Circle, Clock, Lock, Unlock, ShieldCheck,
  XCircle, Ban, AlertTriangle, FileText, Mail, Globe,
  PenLine, User,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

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
  acceptedBy?: string;
  acceptedAt?: string;
}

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

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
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

/** Signers table */
function SignersTable({ signers, locked }: { signers: SignerRecord[]; locked: boolean }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
          Designated Signers
        </p>
        {locked && (
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded">
            <Lock className="size-2.5" /> Snapshot locked
          </span>
        )}
      </div>
      <div className="rounded-lg border border-border/40 overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-muted/30 border-b border-border/30">
              <th className="px-3 py-2 text-left font-medium text-muted-foreground">Name</th>
              <th className="px-3 py-2 text-left font-medium text-muted-foreground">Role</th>
              <th className="px-3 py-2 text-left font-medium text-muted-foreground">Scope</th>
              <th className="px-3 py-2 text-right font-medium text-muted-foreground">Authority Limit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/20">
            {signers.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                  No signers designated yet
                </td>
              </tr>
            ) : signers.map((s) => (
              <tr key={s.id} className="hover:bg-muted/20 transition-colors">
                <td className="px-3 py-2 font-medium text-foreground">{s.name}</td>
                <td className="px-3 py-2 text-muted-foreground">{s.role}</td>
                <td className="px-3 py-2 text-muted-foreground">{s.scope}</td>
                <td className="px-3 py-2 text-right text-muted-foreground">{s.authorityLimit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DealSetupSection({ section }: { section: ProposalConfigSection }) {
  const [frozen, setFrozen]   = useState(section.snapshotFrozen);
  const [frozenAt, setFrozenAt] = useState(section.snapshotFrozenAt ?? null);

  const f = section.fields;

  function handleFreeze() {
    setFrozen(true);
    setFrozenAt(new Date().toISOString());
  }

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-muted/20">
        <span className="text-sm font-semibold text-foreground">Deal Setup &amp; Signatories</span>
        <ReqStatusBadge status={section.requirementStatus} />
      </div>

      <div className="px-4 py-5 space-y-6">
        {/* ── Deal config fields ── */}
        <div>
          {f.effectiveDate               && <FieldRow label="Effective Date"                value={fmtDate(f.effectiveDate)} />}
          {f.originalCommencementDate     && <FieldRow label="Original Commencement Date"   value={fmtDate(f.originalCommencementDate)} />}
          {!f.originalCommencementDate    && f.effectiveDate && (
            <FieldRow label="Original Commencement Date" value={<span className="text-muted-foreground/60 font-normal text-xs">New policy (no prior commencement)</span>} />
          )}
          {f.premiumPaymentMode           && <FieldRow label="Premium Payment Mode"         value={f.premiumPaymentMode} />}
          {f.billingFrequency             && <FieldRow label="Billing Frequency"             value={f.billingFrequency} />}
          {f.collectionFrequency          && <FieldRow label="Collection Frequency"          value={f.collectionFrequency} />}
          {f.ccmPreferences?.length       ? <FieldRow label="CCM Preferences"               value={f.ccmPreferences.join(', ')} /> : null}
          {f.deliveryPreferences          && <FieldRow label="Delivery Preferences"          value={f.deliveryPreferences} />}
          {f.beneficiaryNominationDefault && <FieldRow label="Beneficiary Nomination Default" value={f.beneficiaryNominationDefault} />}
          {f.authorisedWaiverHolders?.length ? (
            <FieldRow
              label="Authorised Waiver Holders"
              value={f.authorisedWaiverHolders.join(', ')}
            />
          ) : null}
          {f.kycResponsibility && (
            <FieldRow
              label="KYC Responsibility"
              value={
                <span className={cn(
                  'px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide',
                  f.kycResponsibility === 'MPH'
                    ? 'bg-blue-50 text-blue-700'
                    : 'bg-violet-50 text-violet-700',
                )}>
                  {f.kycResponsibility === 'MPH' ? 'MPH (Employer)' : 'Insurer'}
                </span>
              }
            />
          )}
        </div>

        {/* ── Servicing config ── */}
        {f.servicingConfig && (
          <>
            <div className="border-t border-border/20" />
            <ServicingBlock cfg={f.servicingConfig} />
          </>
        )}

        {/* ── Signatories ── */}
        <div className="border-t border-border/20" />
        <SignersTable signers={section.signers} locked={frozen} />

        {/* ── Freeze action ── */}
        <div className="flex items-center justify-between pt-1">
          {frozen ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Lock className="size-3.5 text-green-600" />
              <span>
                Signatory snapshot frozen{frozenAt ? ` on ${fmtDate(frozenAt)}` : ''}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                variant="outline"
                disabled={section.signers.length === 0}
                onClick={handleFreeze}
                className="h-8 text-xs gap-1.5"
              >
                <Unlock className="size-3.5" />
                Freeze Signatory Snapshot
              </Button>
              {section.signers.length === 0 && (
                <span className="text-[11px] text-muted-foreground">
                  Designate at least one signer first
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <MakerCheckerStrip
        maker={section.maker}
        checker={section.checker}
        awaitingCheckFrom={section.awaitingCheckFrom}
      />
    </div>
  );
}

// ─── Section 2: Declarations & E-Sign ────────────────────────────────────────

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
  if (!esign) {
    return (
      <div className="rounded-lg border border-border/40 px-4 py-5 text-center text-sm text-muted-foreground">
        E-sign envelope not yet created.
      </div>
    );
  }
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

function DeclarationChecklist({ declarations }: { declarations: DeclarationRecord[] }) {
  return (
    <div className="space-y-2">
      {declarations.map((d) => {
        const accepted = !!d.acceptedBy;
        return (
          <div
            key={d.id}
            className={cn(
              'flex items-start gap-3 px-3 py-2.5 rounded-lg border',
              accepted ? 'border-green-200 bg-green-50/40' : 'border-border/40 bg-muted/10',
            )}
          >
            {accepted
              ? <CheckCircle2 className="size-4 text-green-600 shrink-0 mt-0.5" />
              : <Circle       className="size-4 text-muted-foreground shrink-0 mt-0.5" />
            }
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">
                {d.label}
                {d.statSection && (
                  <span className="ml-2 text-[10px] text-muted-foreground font-normal">{d.statSection}</span>
                )}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {accepted
                  ? <>Accepted by <span className="font-medium text-foreground">{d.acceptedBy}</span> · {relTime(d.acceptedAt!)}</>
                  : 'Pending acceptance'
                }
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ConsentSectionPanel({ section }: { section: ConsentSection }) {
  const channel = CHANNEL_CFG[section.channel];
  const ChannelIcon = channel.Icon;

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-muted/20">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-foreground">Declarations &amp; E-Sign</span>
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground border border-border/40 rounded px-2 py-0.5">
            <ChannelIcon className="size-2.5" />
            {channel.label}
          </span>
        </div>
        <ReqStatusBadge status={section.requirementStatus} />
      </div>

      <div className="px-4 py-5 space-y-6">
        {/* ── Statutory declarations ── */}
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-3">
            Statutory Declarations
          </p>
          <DeclarationChecklist declarations={section.declarations} />
        </div>

        {/* ── E-sign ── */}
        <div className="border-t border-border/20" />
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-3">
            Electronic Signature
          </p>
          <EsignPanel esign={section.esign} />
        </div>
      </div>

      <MakerCheckerStrip
        maker={section.maker}
        checker={section.checker}
        awaitingCheckFrom={section.awaitingCheckFrom}
      />
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function ConfigTabEmpty() {
  return (
    <div className="rounded-xl border border-border/40 px-4 py-12 flex flex-col items-center gap-2 text-muted-foreground">
      <FileText className="size-6" />
      <p className="text-sm">Proposal configuration not yet available.</p>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function ConfigTab({ configData }: { configData?: ConfigTabData }) {
  if (!configData) return <ConfigTabEmpty />;

  return (
    <div className="flex flex-col gap-6">
      <DealSetupSection   section={configData.proposalConfig} />
      <ConsentSectionPanel section={configData.consent} />
    </div>
  );
}
