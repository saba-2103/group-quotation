'use client';

import { Lock, Info, CheckCircle2, AlertCircle, XCircle, Building2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ConfigTabData } from './config-tab';
import { useProposalConfigStore } from '@/stores/proposalConfigStore';

// ─── Types ────────────────────────────────────────────────────────────────────

type KycStatus      = 'VERIFIED' | 'PENDING' | 'LAPSED';
type SanctionStatus = 'CLEAN' | 'POTENTIAL' | 'CONFIRMED';

interface MphIdentity {
  companyName: string;
  cin: string;
  partyRef: string;
  kycStatus: KycStatus;
  sanctionStatus: SanctionStatus;
  active: boolean;
  registeredAddress?: string;
  contactName?: string;
  contactEmail?: string;
  /** Populated by Party module when sanctionStatus = POTENTIAL */
  potentialMatches?: { listName: string; matchedName: string; score: number }[];
}

export interface PartiesTabData {
  mph: MphIdentity;
}

// ─── Config maps ──────────────────────────────────────────────────────────────

const KYC_CFG: Record<KycStatus, {
  label: string;
  cls: string;
  icon: React.FC<{ className?: string }>;
}> = {
  VERIFIED: { label: 'Verified', cls: 'bg-green-50 text-green-700 border-green-200', icon: CheckCircle2 },
  PENDING:  { label: 'Pending',  cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: AlertCircle  },
  LAPSED:   { label: 'Lapsed',   cls: 'bg-red-50   text-red-700   border-red-200',   icon: XCircle      },
};

const SANCTION_CFG: Record<SanctionStatus, { label: string; cls: string }> = {
  CLEAN:     { label: 'Clean',     cls: 'bg-green-50 text-green-700 border-green-200' },
  POTENTIAL: { label: 'Potential', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  CONFIRMED: { label: 'Confirmed', cls: 'bg-red-50   text-red-700   border-red-200'   },
};

// ─── MPH Identity panel ───────────────────────────────────────────────────────

function MphIdentityPanel({ mph }: { mph: MphIdentity }) {
  const kyc     = KYC_CFG[mph.kycStatus];
  const san     = SANCTION_CFG[mph.sanctionStatus];
  const KycIcon = kyc.icon;

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
          Master Policy Holder
        </p>
        <span className="font-mono text-[10px] text-muted-foreground/60">{mph.partyRef}</span>
      </div>

      <div className="px-5 py-4">
        {/* Company name + active badge */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center justify-center size-9 rounded-lg bg-muted border border-border shrink-0">
              <Building2 className="size-4 text-muted-foreground" />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground leading-snug">
                {mph.companyName}
              </p>
              <p className="font-mono text-xs text-muted-foreground mt-0.5">{mph.cin}</p>
            </div>
          </div>
          <span className={cn(
            'shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-md border',
            mph.active
              ? 'bg-green-50 text-green-700 border-green-200'
              : 'bg-muted/50 text-muted-foreground/50 border-border/40',
          )}>
            {mph.active ? 'Active' : 'Inactive'}
          </span>
        </div>

        {/* KYC + Sanction */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="rounded-lg border border-border px-4 py-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1.5">
              KYC Status
            </p>
            <span className={cn('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium', kyc.cls)}>
              <KycIcon className="size-3" />
              {kyc.label}
            </span>
          </div>
          <div className="rounded-lg border border-border px-4 py-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1.5">
              Sanction Check
            </p>
            <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium', san.cls)}>
              {san.label}
            </span>
          </div>
        </div>

        {/* Contact + address */}
        {(mph.contactName || mph.registeredAddress) && (
          <div className="space-y-1 text-xs text-muted-foreground border-t border-border/50 pt-3">
            {mph.contactName && (
              <p>
                <span className="font-medium text-foreground/70">Contact: </span>
                {mph.contactName}
                {mph.contactEmail && (
                  <span className="text-muted-foreground/70"> · {mph.contactEmail}</span>
                )}
              </p>
            )}
            {mph.registeredAddress && (
              <p>
                <span className="font-medium text-foreground/70">Registered: </span>
                {mph.registeredAddress}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="px-5 py-2.5 border-t border-border/50 bg-muted/10">
        <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground/60">
          <Info className="size-3 shrink-0" />
          Party master record — sourced from the Party module. Read-only reference on this tab.
        </p>
      </div>
    </div>
  );
}

// ─── Snapshot status banner ───────────────────────────────────────────────────

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function SnapshotFrozenBanner({ frozenAt, frozenBy }: {
  frozenAt: string;
  frozenBy?: string;
}) {
  return (
    <div className="flex items-start gap-3 px-4 py-3.5 rounded-xl border border-green-200 bg-green-50">
      <Lock className="size-4 text-green-600 shrink-0 mt-0.5" />
      <div>
        <p className="text-sm font-semibold text-green-800">Snapshot frozen</p>
        <p className="text-xs text-green-700 mt-0.5">
          Frozen on{' '}<span className="font-medium">{fmtDate(frozenAt)}</span>
          {frozenBy && <> · <span className="font-medium">{frozenBy}</span></>}.
          {' '}The signer list below is locked.
        </p>
      </div>
    </div>
  );
}

function SnapshotNotFrozenBanner() {
  return (
    <div className="flex items-start gap-3 px-4 py-3.5 rounded-xl border border-amber-200 bg-amber-50">
      <Info className="size-4 text-amber-600 shrink-0 mt-0.5" />
      <div>
        <p className="text-sm font-semibold text-amber-800">Snapshot not yet frozen</p>
        <p className="text-xs text-amber-700 mt-0.5">
          Signers are designated but the signatory snapshot has not been frozen.
          Signer designation and snapshot freezing are managed in the{' '}
          <span className="font-medium">Proposal Config</span> tab.
        </p>
      </div>
    </div>
  );
}

// ─── Designated signers section ───────────────────────────────────────────────

function DesignatedSignersSection({ configData, proposalId }: { configData?: ConfigTabData; proposalId?: string }) {
  const storeItem = useProposalConfigStore((s) => proposalId ? s.items[proposalId] : undefined);

  if (!configData) {
    return (
      <div className="rounded-xl border border-border px-5 py-8 text-center">
        <p className="text-sm text-muted-foreground">
          Proposal Config not yet loaded.
        </p>
      </div>
    );
  }

  const { snapshotFrozen, snapshotFrozenAt, checker } = configData.proposalConfig;
  // Prefer live store signers (updated when config form is submitted) over stale API data
  const signers = storeItem?.signers ?? configData.proposalConfig.signers;
  const isFrozen = storeItem ? storeItem.status === 'APPROVED' : snapshotFrozen;

  // Determine who froze it — checker is the approver in config
  const frozenBy = checker?.name
    ? `${checker.name}${checker.role ? ` (${checker.role})` : ''}`
    : undefined;

  if (signers.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/10 px-5 py-10 flex flex-col items-center gap-2 text-center">
        <Lock className="size-5 text-muted-foreground/40" />
        <p className="text-sm font-medium text-muted-foreground">No signers designated yet</p>
        <p className="text-xs text-muted-foreground/70">
          Configure signer designation in the <span className="font-medium">Proposal Config</span> tab.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Snapshot status banner */}
      {isFrozen ? (
        <SnapshotFrozenBanner
          frozenAt={snapshotFrozenAt ?? new Date().toISOString()}
          frozenBy={frozenBy}
        />
      ) : (
        <SnapshotNotFrozenBanner />
      )}

      {/* Read-only signers table */}
      <div className="rounded-xl border border-border overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            Designated Signers
          </p>
          {isFrozen && (
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-green-700 bg-green-50 border border-green-200 px-1.5 py-0.5 rounded">
              <Lock className="size-2.5" />
              Frozen
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/10">
                <th className="px-5 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Name
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Role
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Scope
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Authority Limit
                </th>
                {isFrozen && <th className="px-4 py-2.5 w-8" />}
              </tr>
            </thead>
            <tbody>
              {signers.map((signer, i) => (
                <tr
                  key={signer.id}
                  className={cn(
                    'border-b border-border/50 last:border-b-0',
                    i % 2 === 1 && 'bg-muted/5',
                    isFrozen && 'opacity-80',
                  )}
                >
                  <td className="px-5 py-3 font-medium text-foreground">{signer.name}</td>
                  <td className="px-4 py-3 text-foreground/70">{signer.role}</td>
                  <td className="px-4 py-3 text-foreground/70">{signer.scope}</td>
                  <td className="px-4 py-3 font-mono text-sm text-foreground/70">{signer.authorityLimit}</td>
                  {isFrozen && (
                    <td className="px-4 py-3">
                      <Lock className="size-3 text-green-500 shrink-0" />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-2.5 border-t border-border/50 bg-muted/10">
          <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground/60">
            <Info className="size-3 shrink-0" />
            {isFrozen
              ? 'Snapshot locked. To revise, unfreeze in the Proposal Config tab (requires 2nd sign-off).'
              : 'Signer designation and snapshot freezing are managed in the Proposal Config tab only.'
            }
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

export function PartiesTabSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse">
      <div className="h-44 rounded-xl bg-muted/50" />
      <div className="h-12 rounded-xl bg-muted/50" />
      <div className="h-40 rounded-xl bg-muted/50" />
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function PartiesTab({
  partiesData,
  configData,
  proposalId,
}: {
  partiesData?: PartiesTabData;
  configData?: ConfigTabData;
  proposalId?: string;
}) {
  if (!partiesData) return <PartiesTabSkeleton />;

  return (
    <div className="flex flex-col gap-5">
      <MphIdentityPanel mph={partiesData.mph} />
      <DesignatedSignersSection configData={configData} proposalId={proposalId} />
    </div>
  );
}
