'use client';

import { useState } from 'react';
import {
  CheckCircle2, AlertCircle, XCircle, ShieldAlert,
  RefreshCw, Building2, Info, AlertTriangle, Ban,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePartyVerifStore, type KycStatus, type SanctionStatus } from '@/stores/partyVerifStore';

// ─── Props ────────────────────────────────────────────────────────────────────

export interface PartyVerifWorkbenchProps {
  requirementId: string;
  proposalId: string;
  partyData?: {
    companyName: string;
    partyRef: string;
    kycStatus: KycStatus;
    sanctionStatus: SanctionStatus;
    active: boolean;
    potentialMatches?: { listName: string; matchedName: string; score: number }[];
  };
  role: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const KYC_CFG: Record<KycStatus, { label: string; cls: string; icon: React.FC<{ className?: string }> }> = {
  VERIFIED: { label: 'Verified', cls: 'bg-green-50 text-green-700 border-green-200', icon: CheckCircle2 },
  PENDING:  { label: 'Pending',  cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: AlertCircle  },
  LAPSED:   { label: 'Lapsed',   cls: 'bg-red-50   text-red-700   border-red-200',   icon: XCircle      },
};

const SANCTION_CFG: Record<SanctionStatus, { label: string; cls: string }> = {
  CLEAN:     { label: 'Clean',     cls: 'bg-green-50 text-green-700 border-green-200' },
  POTENTIAL: { label: 'Potential', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  CONFIRMED: { label: 'Confirmed', cls: 'bg-red-50   text-red-700   border-red-200'   },
};

function fmtTime(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function PartyVerifWorkbench({ requirementId, proposalId, partyData, role }: PartyVerifWorkbenchProps) {
  const recheckFn     = usePartyVerifStore((s) => s.recheck);
  const getEffective  = usePartyVerifStore((s) => s.getEffective);
  const [rechecking,  setRechecking] = useState(false);

  const canRecheck = ['OPS', 'SENIOR_OPS', 'OPS_MEMBER', 'MEDICAL_OPS'].includes(role);

  // Effective status (store override takes precedence over API data)
  const fallback = partyData
    ? { kycStatus: partyData.kycStatus, sanctionStatus: partyData.sanctionStatus, active: partyData.active }
    : { kycStatus: 'PENDING' as KycStatus, sanctionStatus: 'CLEAN' as SanctionStatus, active: true };

  const effective = getEffective(requirementId, fallback);
  const kycCfg    = KYC_CFG[effective.kycStatus];
  const sanCfg    = SANCTION_CFG[effective.sanctionStatus];
  const KycIcon   = kycCfg.icon;

  const isAllClear = effective.kycStatus === 'VERIFIED'
    && effective.sanctionStatus === 'CLEAN'
    && effective.active;

  function handleRecheck() {
    setRechecking(true);
    setTimeout(() => {
      recheckFn(requirementId, effective);
      setRechecking(false);
    }, 900); // brief simulated delay
  }

  // ── No party data ──────────────────────────────────────────────────────────

  if (!partyData) {
    return (
      <div className="flex items-center gap-2 px-3 py-4 rounded-lg border border-border bg-muted/10">
        <Info className="size-4 text-muted-foreground/40 shrink-0" />
        <p className="text-xs text-muted-foreground">
          Party data not yet loaded — try refreshing the page.
        </p>
      </div>
    );
  }

  // ── CONFIRMED sanction — hard block ───────────────────────────────────────

  if (effective.sanctionStatus === 'CONFIRMED') {
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-red-300 bg-red-50 overflow-hidden">
          <div className="flex items-start gap-3 px-4 py-3.5 border-b border-red-200">
            <Ban className="size-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-900">Sanction hit confirmed — proposal blocked</p>
              <p className="text-xs text-red-700 mt-0.5">
                This proposal cannot proceed until the sanction matter is resolved outside this module.
                No action is available from here.
              </p>
            </div>
          </div>
          <div className="px-4 py-3 bg-red-50/50 space-y-2">
            <PartyIdentityRow partyData={partyData} />
          </div>
        </div>
        <ModuleNote />
      </div>
    );
  }

  // ── POTENTIAL sanction ─────────────────────────────────────────────────────

  const showPotentialBanner = effective.sanctionStatus === 'POTENTIAL';

  // ── All-clear ─────────────────────────────────────────────────────────────

  if (isAllClear) {
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-3 px-3 py-3 rounded-lg border border-green-200 bg-green-50">
          <CheckCircle2 className="size-4 text-green-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-green-800">Party check complete — all clear</p>
            <p className="text-xs text-green-700 mt-0.5">
              KYC verified, sanction clean, party active. Requirement will auto-close.
            </p>
            {effective.lastCheckedAt && (
              <p className="text-[10px] text-green-600 mt-1">
                Last checked: {fmtTime(effective.lastCheckedAt)}
              </p>
            )}
          </div>
        </div>
        <PartyIdentityCard
          partyData={partyData}
          effectiveKyc={effective.kycStatus}
          effectiveSanction={effective.sanctionStatus}
          effectiveActive={effective.active}
        />
        <ModuleNote />
      </div>
    );
  }

  // ── Default (pending / lapsed / potential) ─────────────────────────────────

  return (
    <div className="space-y-4">
      {/* KYC Pending notice */}
      {effective.kycStatus !== 'VERIFIED' && (
        <div className="flex items-start gap-2.5 px-3 py-3 rounded-lg border border-amber-200 bg-amber-50">
          <AlertCircle className="size-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold text-amber-900">
              {effective.kycStatus === 'PENDING'
                ? 'KYC pending — awaiting Party module verification'
                : 'KYC lapsed — re-verification required by Party module'}
            </p>
            <p className="text-[10px] text-amber-700 mt-0.5">
              This is not an Ops action. The Party module drives KYC — this screen can only trigger a status re-check.
            </p>
          </div>
        </div>
      )}

      {/* Potential sanction notice */}
      {showPotentialBanner && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 overflow-hidden">
          <div className="flex items-start gap-2.5 px-3 py-3 border-b border-amber-200">
            <ShieldAlert className="size-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-amber-900">Potential sanction match detected</p>
              <p className="text-[10px] text-amber-700 mt-0.5">
                Under review by the Party module. This cannot be cleared from here.
              </p>
            </div>
          </div>
          {partyData.potentialMatches && partyData.potentialMatches.length > 0 && (
            <div className="px-3 py-2.5 space-y-1.5">
              {partyData.potentialMatches.map((m, i) => (
                <div key={i} className="flex items-center justify-between text-[11px]">
                  <div>
                    <span className="font-medium text-foreground">{m.matchedName}</span>
                    <span className="text-muted-foreground"> · {m.listName}</span>
                  </div>
                  <span className={cn(
                    'px-1.5 py-0.5 rounded text-[10px] font-medium',
                    m.score >= 80 ? 'bg-red-100 text-red-700' : m.score >= 60 ? 'bg-amber-100 text-amber-700' : 'bg-muted text-muted-foreground',
                  )}>
                    {m.score}% match
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Party identity card */}
      <PartyIdentityCard
        partyData={partyData}
        effectiveKyc={effective.kycStatus}
        effectiveSanction={effective.sanctionStatus}
        effectiveActive={effective.active}
      />

      {/* Re-check action */}
      {canRecheck && effective.sanctionStatus !== 'CONFIRMED' && (
        <div className="space-y-1">
          <button
            type="button"
            onClick={handleRecheck}
            disabled={rechecking}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-md border border-border bg-background hover:bg-muted/40 text-xs font-medium text-foreground transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn('size-3.5', rechecking && 'animate-spin')} />
            {rechecking ? 'Checking with Party module…' : 'Check Party Status'}
          </button>
          <p className="text-[10px] text-muted-foreground text-center">
            Triggers a re-fetch from the Party module. Ops cannot approve or clear any check result.
          </p>
          {effective.lastCheckedAt && (
            <p className="text-[10px] text-muted-foreground/60 text-center">
              Last checked: {fmtTime(effective.lastCheckedAt)}
            </p>
          )}
        </div>
      )}

      <ModuleNote />
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PartyIdentityRow({ partyData }: { partyData: NonNullable<PartyVerifWorkbenchProps['partyData']> }) {
  return (
    <div className="flex items-center gap-2">
      <Building2 className="size-3.5 text-muted-foreground shrink-0" />
      <span className="text-xs font-medium text-foreground">{partyData.companyName}</span>
      <span className="font-mono text-[10px] text-muted-foreground">{partyData.partyRef}</span>
    </div>
  );
}

function PartyIdentityCard({
  partyData, effectiveKyc, effectiveSanction, effectiveActive,
}: {
  partyData: NonNullable<PartyVerifWorkbenchProps['partyData']>;
  effectiveKyc: KycStatus;
  effectiveSanction: SanctionStatus;
  effectiveActive: boolean;
}) {
  const kycCfg  = KYC_CFG[effectiveKyc];
  const sanCfg  = SANCTION_CFG[effectiveSanction];
  const KycIcon = kycCfg.icon;

  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border/50">
        <Building2 className="size-4 text-muted-foreground shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">{partyData.companyName}</p>
          <p className="font-mono text-[10px] text-muted-foreground">{partyData.partyRef}</p>
        </div>
        <span className={cn(
          'shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-md border',
          effectiveActive
            ? 'bg-green-50 text-green-700 border-green-200'
            : 'bg-muted/50 text-muted-foreground/50 border-border/40',
        )}>
          {effectiveActive ? 'Active' : 'Inactive'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-0 divide-x divide-border/50">
        <div className="px-4 py-3">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium mb-1.5">KYC</p>
          <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium', kycCfg.cls)}>
            <KycIcon className="size-3" /> {kycCfg.label}
          </span>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium mb-1.5">Sanctions</p>
          <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-medium', sanCfg.cls)}>
            {sanCfg.label}
          </span>
        </div>
      </div>
    </div>
  );
}

function ModuleNote() {
  return (
    <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground/60">
      <Info className="size-3 shrink-0" />
      Party master record sourced from the Party module (§8.5). Ops cannot adjudicate KYC or sanction outcomes.
    </p>
  );
}
