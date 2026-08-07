'use client';

import { Lock, Info, CheckCircle2, AlertCircle, XCircle, CreditCard, Landmark, MapPin, Mail, Phone, Hash, ShieldCheck, ShieldAlert, ShieldX, ArrowRight, Copy, X, Search, UserPlus, Building, Users, Settings2, Plus, Pencil, Inbox, Clock, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ConfigTabData } from './config-tab';
import { useProposalConfigStore } from '@/stores/proposalConfigStore';
import { usePartyVerifStore } from '@/stores/partyVerifStore';
import { useState, useEffect } from 'react';

// ─── VAN request store (module-level, survives tab switches) ──────────────────
type VanRequestState = 'NONE' | 'PENDING' | 'ADDED';
const _vanRequestStore = new Map<string, VanRequestState>();
const _vanListeners = new Set<() => void>();
function setVanState(proposalId: string, state: VanRequestState) {
  _vanRequestStore.set(proposalId, state);
  _vanListeners.forEach(fn => fn());
}
function useVanRequestState(proposalId?: string): [VanRequestState, (s: VanRequestState) => void] {
  const [state, setState] = useState<VanRequestState>(
    () => (proposalId ? _vanRequestStore.get(proposalId) : undefined) ?? 'NONE'
  );
  useEffect(() => {
    const handler = () => setState((proposalId ? _vanRequestStore.get(proposalId) : undefined) ?? 'NONE');
    _vanListeners.add(handler);
    return () => { _vanListeners.delete(handler); };
  }, [proposalId]);
  const set = (s: VanRequestState) => { if (proposalId) setVanState(proposalId, s); };
  return [state, set];
}

// ─── Preferred intermediary store (module-level) ──────────────────────────────
// Maps proposalId → index of preferred intermediary
const _preferredStore = new Map<string, number>();
const _preferredListeners = new Set<() => void>();
function setPreferred(proposalId: string, idx: number) {
  _preferredStore.set(proposalId, idx);
  _preferredListeners.forEach(fn => fn());
}
function usePreferredIntermediary(proposalId?: string): [number | undefined, (idx: number) => void] {
  const [idx, setIdx] = useState<number | undefined>(
    () => proposalId ? _preferredStore.get(proposalId) : undefined
  );
  useEffect(() => {
    const handler = () => setIdx(proposalId ? _preferredStore.get(proposalId) : undefined);
    _preferredListeners.add(handler);
    return () => { _preferredListeners.delete(handler); };
  }, [proposalId]);
  const set = (i: number) => { if (proposalId) setPreferred(proposalId, i); };
  return [idx, set];
}

// ─── Party link cache (survives tab switches, cleared on page reload) ─────────
type PartyEntry = typeof PARTY_REGISTRY[number];
const _partyLinkCache = new Map<string, PartyEntry>();
const _partyLinkListeners = new Set<() => void>();
function setPartyLink(proposalId: string, party: PartyEntry) {
  _partyLinkCache.set(proposalId, party);
  _partyLinkListeners.forEach(fn => fn());
}
export function useLinkedParty(proposalId?: string): PartyEntry | undefined {
  const [party, setParty] = useState<PartyEntry | undefined>(
    () => proposalId ? _partyLinkCache.get(proposalId) : undefined
  );
  useEffect(() => {
    const handler = () => setParty(proposalId ? _partyLinkCache.get(proposalId) : undefined);
    _partyLinkListeners.add(handler);
    return () => { _partyLinkListeners.delete(handler); };
  }, [proposalId]);
  return party;
}

// ─── Mock client registry ─────────────────────────────────────────────────────

const PARTY_REGISTRY = [
  { partyRef: 'PTY-2026-0063', companyName: 'Novus Retail Pvt. Ltd.',          cin: 'U52100MH2015PTC267321', city: 'Mumbai',     industry: 'Retail',          gstin: '27AABCN5678F1ZP', pan: 'AABCN5678F' },
  { partyRef: 'PTY-2025-0091', companyName: 'Novus Tech Services Pvt. Ltd.',    cin: 'U72200MH2017PTC301245', city: 'Mumbai',     industry: 'IT Services',     gstin: '27AABCN5679F1ZQ', pan: 'AABCN5679F' },
  { partyRef: 'PTY-2024-0147', companyName: 'Novus Infrastructure Ltd.',        cin: 'L45201MH2012PLC198034', city: 'Pune',       industry: 'Infrastructure',  gstin: '27AABCN5680F1ZR', pan: 'AABCN5680F' },
  { partyRef: 'PTY-2026-0082', companyName: 'Pinnacle Pharma Research Ltd.',    cin: 'L24230MH2014PLC251032', city: 'Pune',       industry: 'Pharmaceuticals', gstin: '27AABCP1111F1ZA', pan: 'AABCP1111F' },
  { partyRef: 'PTY-2025-0144', companyName: 'Pinnacle Life Sciences Pvt. Ltd.', cin: 'U24230MH2016PTC288450', city: 'Mumbai',     industry: 'Life Sciences',   gstin: '27AABCP1112F1ZB', pan: 'AABCP1112F' },
  { partyRef: 'PTY-2024-0211', companyName: 'Pinnacle Biotech India Ltd.',      cin: 'L21091TG2011PLC076543', city: 'Hyderabad',  industry: 'Biotechnology',   gstin: '36AABCP1113F1ZC', pan: 'AABCP1113F' },
];

// ─── Client search panel ──────────────────────────────────────────────────────

function scoreSimilarity(a: string, b: string): number {
  // Strip legal suffixes and split into meaningful words
  const clean = (s: string) => s.toLowerCase()
    .replace(/\b(pvt|ltd|private|limited|corp|corporation|services|solutions|india|co)\b\.?/g, '')
    .split(/\s+/).filter(Boolean);
  const aWords = clean(a);
  const bWords = clean(b);
  let score = 0;
  for (const w of aWords) {
    if (bWords.some((bw) => bw.startsWith(w) || w.startsWith(bw))) score += w.length;
  }
  return score;
}

type PartyEntry = typeof PARTY_REGISTRY[number];

function ClientSearchPanel({ proposalId, employerName, quoteSnapshot, onLinked, pending, setPending }: {
  proposalId?: string;
  employerName?: string;
  quoteSnapshot?: { quoteId: string; quoteVersionId: string; handoffAt: string };
  onLinked?: (party: PartyEntry) => void;
  pending: PartyEntry | null;
  setPending: (p: PartyEntry | null) => void;
}) {
  const [query, setQuery] = useState('');

  // Rank by similarity to the quote's employer name, then filter by search
  const ranked = [...PARTY_REGISTRY].sort((a, b) =>
    scoreSimilarity(b.companyName, employerName ?? '') - scoreSimilarity(a.companyName, employerName ?? '')
  );

  // Extract the leading brand/group word from the employer name (e.g. "Pinnacle" / "Novus")
  const groupWord = employerName
    ? employerName.toLowerCase()
        .replace(/\b(pvt|ltd|private|limited|corp|corporation|services|solutions|india|co)\b\.?/g, '')
        .split(/\s+/).filter(Boolean)[0]
    : null;
  const grouped = groupWord
    ? ranked.filter(p => p.companyName.toLowerCase().startsWith(groupWord))
    : ranked;

  const filtered = grouped.filter((p) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return p.companyName.toLowerCase().includes(q)
      || p.city.toLowerCase().includes(q)
      || p.industry.toLowerCase().includes(q)
      || p.partyRef.toLowerCase().includes(q)
      || p.gstin.toLowerCase().includes(q);
  });

  const topScore = employerName ? scoreSimilarity(grouped[0]?.companyName ?? '', employerName) : 0;

  return (
    <div className="flex gap-0 min-h-full">
      {/* Left column: no-client state OR pending-link preview */}
      <div className="flex flex-col gap-4 flex-1 min-w-0 px-4 py-4 border-r border-border/40">
        {pending ? (
          <>
            {/* Full MPH-style preview card */}
            <div className="rounded-xl border border-border/40 overflow-hidden bg-background">
              <div className="px-5 pt-4 pb-4">
                <div className="mb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-heading-sm font-bold text-foreground leading-tight tracking-tight">{pending.companyName}</h2>
                    <span className="shrink-0 font-mono text-caption-sm font-semibold text-foreground/70 bg-muted border border-border px-2 py-0.5 rounded-md">{pending.partyRef}</span>
                  </div>
                  <p className="flex items-center gap-1.5 mt-0.5 font-mono text-body-sm text-muted-foreground">
                    CIN: {pending.cin}
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-4 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-caption font-medium px-2.5 py-1 rounded-lg border bg-warning-subtle text-warning-emphasis border-warning-border">
                    <AlertCircle className="size-3.5" />KYC · Pending
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-caption font-medium px-2.5 py-1 rounded-lg border bg-success-subtle text-success-emphasis border-success-border">
                    <ShieldCheck className="size-3.5" />Sanction · Clean
                  </span>
                </div>
                <div className="mt-5 grid grid-cols-2 divide-x divide-border/40">
                  <div className="flex items-start gap-2.5 px-4 py-3 bg-background">
                    <MapPin className="size-3 text-muted-foreground mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-caption-sm uppercase tracking-wide font-medium text-muted-foreground mb-0.5">City</p>
                      <p className="text-body-sm text-foreground">{pending.city}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 px-4 py-3 bg-background">
                    <Building className="size-3 text-muted-foreground mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-caption-sm uppercase tracking-wide font-medium text-muted-foreground mb-0.5">Industry</p>
                      <p className="text-body-sm text-foreground">{pending.industry}</p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="px-5 py-2.5 border-t border-border/40 bg-muted/10">
                <p className="flex items-center gap-1.5 text-caption-sm text-muted-foreground/50">
                  <Info className="size-3 shrink-0" />Preview — will be confirmed as linked party
                </p>
              </div>
            </div>

            {/* Client · From Quote card retained */}
            <div className="rounded-xl border border-border/40 overflow-hidden bg-background">
              <div className="px-4 py-3 border-b border-border/30 bg-muted/20 flex items-center justify-between">
                <p className="text-body-sm font-semibold text-muted-foreground uppercase tracking-wide">Client · From Quote</p>
                {quoteSnapshot && <span className="text-caption-sm font-mono text-muted-foreground/60">{quoteSnapshot.quoteId}</span>}
              </div>
              <div className="px-4 py-3 flex items-start gap-3">
                <div className="size-8 rounded-full bg-muted/60 flex items-center justify-center shrink-0">
                  <Building className="size-3.5 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-body font-semibold text-foreground">{employerName ?? '—'}</p>
                  <p className="text-caption text-muted-foreground mt-0.5">
                    Name as entered at quote stage
                    {quoteSnapshot && <> · Handoff {new Date(quoteSnapshot.handoffAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</>}
                  </p>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* No client linked banner */}
            <div className="rounded-xl border border-dashed border-border/60 bg-muted/10 px-4 py-4 flex items-start gap-3">
              <div className="size-8 rounded-full bg-muted flex items-center justify-center shrink-0 mt-0.5">
                <Building className="size-3.5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-body font-semibold text-foreground">No client linked</p>
                <p className="text-body-sm text-muted-foreground mt-0.5">No Master Policyholder (MPH) assigned yet. Link an existing client or create a new one.</p>
              </div>
            </div>

            {/* Quote-derived client info */}
            <div className="rounded-xl border border-border/40 overflow-hidden bg-background">
              <div className="px-4 py-3 border-b border-border/30 bg-muted/20 flex items-center justify-between">
                <p className="text-body-sm font-semibold text-muted-foreground uppercase tracking-wide">Client · From Quote</p>
                {quoteSnapshot && (
                  <span className="text-caption-sm font-mono text-muted-foreground/60">{quoteSnapshot.quoteId}</span>
                )}
              </div>
              <div className="px-4 py-3 flex items-start gap-3">
                <div className="size-8 rounded-full bg-muted/60 flex items-center justify-center shrink-0">
                  <Building className="size-3.5 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-body font-semibold text-foreground">{employerName ?? '—'}</p>
                  <p className="text-caption text-muted-foreground mt-0.5">
                    Name as entered at quote stage
                    {quoteSnapshot && <> · Handoff {new Date(quoteSnapshot.handoffAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</>}
                  </p>
                  <p className="text-caption-sm text-amber-600 mt-1.5">Not yet confirmed — link to a party master record</p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Right column: Link Existing Client search */}
      <div className="flex-1 min-w-0 flex flex-col gap-3 px-4 py-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-body font-semibold text-foreground">Link Existing Client</p>
            <p className="text-caption text-muted-foreground mt-0.5">
              {query.trim()
                ? <>Showing results for <span className="font-medium text-foreground">{query.trim()}</span></>
                : employerName
                ? <>Showing best matches for <span className="font-medium text-foreground">{employerName}</span></>
                : 'Search for a client to link'}
            </p>
          </div>
          <Button variant="outline" size="sm" className="gap-1.5">
            <UserPlus className="size-3.5" /> Create New Client
          </Button>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Refine search by name, city, industry or GSTIN…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-body rounded-lg border border-border/60 bg-background focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring/60 placeholder:text-muted-foreground/50"
          />
        </div>

        {/* Results */}
        <div className="rounded-xl border border-border/40 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-body text-muted-foreground">No clients match your search.</div>
          ) : (
            <div className="divide-y divide-border/20">
              {filtered.slice(0, 8).map((c, i) => {
                const score = employerName ? scoreSimilarity(c.companyName, employerName) : 0;
                const isBestMatch = i === 0 && score > 0 && score === topScore;
                return (
                  <div key={c.partyRef} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors group">
                    <div className="size-7 rounded-full bg-muted/60 flex items-center justify-center shrink-0">
                      <Building className="size-3.5 text-muted-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-body font-medium text-foreground truncate">{c.companyName}</p>
                        {isBestMatch && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-micro font-bold uppercase tracking-wide bg-[#0070f3] text-white shrink-0">Best Match</span>
                        )}
                      </div>
                      <p className="text-caption text-muted-foreground mt-0.5">{c.city} · {c.industry} · <span className="font-mono">{c.partyRef}</span></p>
                    </div>
                    <Button variant="secondary" size="sm" className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                      onClick={() => setPending(c)}>
                      Link
                    </Button>
                  </div>
                );
              })}
              {filtered.length > 8 && (
                <div className="px-4 py-2.5 text-center text-body-sm text-muted-foreground bg-muted/10">
                  +{filtered.length - 8} more — refine your search
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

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
  gstin?: string;
  pan?: string;
  /** Populated by Party module when sanctionStatus = POTENTIAL */
  potentialMatches?: { listName: string; matchedName: string; score: number }[];
}

export interface VanBankAccount {
  bankName: string;
  accountType: string;
  accountName: string;
  virtualAccountNo?: string;
  ifsc?: string;
  micr?: string;
  swift?: string;
  bankAddress?: string;
}

export interface VanDetails {
  primary: VanBankAccount;
  secondary?: VanBankAccount;
}

export interface PartiesTabData {
  mph: MphIdentity;
  van?: VanDetails;
}

// ─── Config maps ──────────────────────────────────────────────────────────────

const KYC_CFG: Record<KycStatus, {
  label: string;
  cls: string;
  icon: React.FC<{ className?: string }>;
}> = {
  VERIFIED: { label: 'Verified', cls: 'bg-success-subtle text-success-emphasis border-success-border', icon: CheckCircle2 },
  PENDING:  { label: 'Pending',  cls: 'bg-warning-subtle text-warning-emphasis border-warning-border', icon: AlertCircle  },
  LAPSED:   { label: 'Lapsed',   cls: 'bg-destructive-subtle   text-destructive-emphasis   border-destructive-border',   icon: XCircle      },
};

const SANCTION_CFG: Record<SanctionStatus, { label: string; cls: string }> = {
  CLEAN:     { label: 'Clean',     cls: 'bg-success-subtle text-success-emphasis border-success-border' },
  POTENTIAL: { label: 'Potential', cls: 'bg-warning-subtle text-warning-emphasis border-warning-border' },
  CONFIRMED: { label: 'Confirmed', cls: 'bg-destructive-subtle   text-destructive-emphasis   border-destructive-border'   },
};

// ─── MPH Identity panel ───────────────────────────────────────────────────────

const SANCTION_ICON: Record<SanctionStatus, React.FC<{ className?: string }>> = {
  CLEAN:     ShieldCheck,
  POTENTIAL: ShieldAlert,
  CONFIRMED: ShieldX,
};

function MphIdentityPanel({ mph, configData, proposalId, kycRequirementId, proposalStatus }: { mph: MphIdentity; configData?: ConfigTabData; proposalId?: string; kycRequirementId?: string; proposalStatus?: string }) {
  const setOverride = usePartyVerifStore((s) => s.setOverride);

  // Seed from store so state survives tab switches (store persists until reload)
  const [localKyc, setLocalKyc] = useState<KycStatus>(() => {
    if (kycRequirementId) {
      const stored = usePartyVerifStore.getState().overrides[kycRequirementId];
      if (stored) return stored.kycStatus;
    }
    return mph.kycStatus;
  });
  const [localSanction, setLocalSanction] = useState<SanctionStatus>(() => {
    if (kycRequirementId) {
      const stored = usePartyVerifStore.getState().overrides[kycRequirementId];
      if (stored) return stored.sanctionStatus;
    }
    return mph.sanctionStatus;
  });

  const kyc      = KYC_CFG[localKyc];
  const san      = SANCTION_CFG[localSanction];
  const KycIcon  = kyc.icon;
  const SanIcon  = SANCTION_ICON[localSanction];

  function toggleKyc() {
    const next = localKyc === 'VERIFIED' ? 'PENDING' : 'VERIFIED';
    setLocalKyc(next);
    if (kycRequirementId) {
      setOverride(kycRequirementId, { kycStatus: next, sanctionStatus: localSanction, active: mph.active ?? true });
    }
  }
  function toggleSanction() {
    const next = localSanction === 'CLEAN' ? 'POTENTIAL' : 'CLEAN';
    setLocalSanction(next);
    if (kycRequirementId) {
      setOverride(kycRequirementId, { kycStatus: localKyc, sanctionStatus: next, active: mph.active ?? true });
    }
  }

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden bg-background">

      {/* ── Name + status row ── */}
      <div className="px-5 pt-4 pb-4">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-heading-sm font-bold text-foreground leading-tight tracking-tight">
                {mph.companyName}
              </h2>
              {mph.partyRef && (
                <span className="shrink-0 font-mono text-caption-sm font-semibold text-foreground/70 bg-muted border border-border px-2 py-0.5 rounded-md">
                  {mph.partyRef}
                </span>
              )}
            </div>
          </div>
          {/* Profile badge + action — top right */}
          <div className="flex items-center gap-2 shrink-0">
            {proposalStatus === 'INITIATED' && proposalId !== 'PRO-2026-0147'
              ? <>
                  <span className="shrink-0 inline-flex items-center gap-1.5 text-caption font-medium px-2.5 py-1 rounded-lg border bg-muted text-muted-foreground border-border/60"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>Profile · Not completed</span>
                  <button type="button" className="inline-flex items-center gap-1.5 text-caption font-medium px-2.5 py-1 rounded-lg border border-foreground/20 bg-background text-foreground hover:bg-muted/40 transition-colors">Complete <ArrowRight className="size-3" /></button>
                </>
              : <>
                  <span className="shrink-0 inline-flex items-center gap-1.5 text-caption font-medium px-2.5 py-1 rounded-lg border bg-success-subtle text-success-emphasis border-success-border"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>Profile · Completed</span>
                  <button type="button" className="inline-flex items-center gap-1.5 text-caption font-medium px-2.5 py-1 rounded-lg border border-border/60 bg-background text-foreground hover:bg-muted/40 transition-colors"><Pencil className="size-3" /> Edit Profile</button>
                </>
            }
          </div>
        </div>

        {/* ── Compliance badges ── */}
        <div className="flex items-center gap-2 mt-4 flex-wrap">
          <button
            type="button"
            onClick={toggleKyc}
            title="Click to toggle KYC status (demo)"
            className={cn(
              'inline-flex items-center gap-1.5 text-caption font-medium px-2.5 py-1 rounded-lg border cursor-pointer transition-opacity hover:opacity-70',
              kyc.cls,
            )}
          >
            <KycIcon className="size-3.5" />
            KYC · {kyc.label}
          </button>
          <button
            type="button"
            onClick={toggleSanction}
            title="Click to toggle Sanction status (demo)"
            className={cn(
              'inline-flex items-center gap-1.5 text-caption font-medium px-2.5 py-1 rounded-lg border cursor-pointer transition-opacity hover:opacity-70',
              san.cls,
            )}
          >
            <SanIcon className="size-3.5" />
            Sanction · {san.label}
          </button>
        </div>

        {/* ── Sanction potential matches ── */}
        {mph.potentialMatches && mph.potentialMatches.length > 0 && (
          <div className="mt-4 rounded-xl border border-warning-border bg-warning-subtle px-4 py-3 space-y-1.5">
            <p className="text-caption font-semibold uppercase tracking-wide text-amber-800 mb-2">
              Potential Sanction Matches
            </p>
            {mph.potentialMatches.map((m, i) => (
              <div key={i} className="flex items-center justify-between text-body-sm">
                <span className="text-amber-900">
                  <span className="font-medium">{m.listName}</span>
                  <span className="mx-1.5 text-amber-400">·</span>
                  {m.matchedName}
                </span>
                <span className="font-mono font-semibold text-warning-emphasis">{m.score}%</span>
              </div>
            ))}
          </div>
        )}

        {/* ── Detail row ── */}
        {(mph.contactName || mph.contactEmail || mph.registeredAddress) && (
          <div className="mt-5 grid grid-cols-3 divide-x divide-border/40">
            {mph.contactName && (
              <div className="flex items-start gap-2.5 px-4 py-3 bg-background">
                <Phone className="size-3 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-caption-sm uppercase tracking-wide font-medium text-muted-foreground mb-0.5">Contact Person</p>
                  <p className="text-body-sm text-foreground">{mph.contactName}</p>
                </div>
              </div>
            )}
            {mph.contactEmail && (
              <div className="flex items-start gap-2.5 px-4 py-3 bg-background">
                <Mail className="size-3 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-caption-sm uppercase tracking-wide font-medium text-muted-foreground mb-0.5">Email</p>
                  <p className="text-body-sm text-foreground break-all">{mph.contactEmail}</p>
                </div>
              </div>
            )}
            {mph.registeredAddress && (
              <div className="flex items-start gap-2.5 px-4 py-3 bg-background">
                <MapPin className="size-3 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-caption-sm uppercase tracking-wide font-medium text-muted-foreground mb-0.5">Registered Address</p>
                  <p className="text-body-sm text-foreground">{mph.registeredAddress}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Signers ── */}
      </div>

      {/* ── Footer ── */}
      <div className="px-5 py-2.5 border-t border-border/40 bg-muted/10">
        <p className="flex items-center gap-1.5 text-caption-sm text-muted-foreground/50">
          <Info className="size-3 shrink-0" />
          Party master record — sourced from the Party module. Read-only.
        </p>
      </div>
    </div>
  );
}

// ─── Contact mini panel ─────────────────────────────────────────────────────

function ContactMini({ mph }: { mph: MphIdentity }) {
  if (!mph.contactEmail && !mph.registeredAddress) return null;
  return (
    <div className="rounded-xl border border-border/40 overflow-hidden bg-background">
      <div className="divide-y divide-border/40">
        {mph.contactEmail && (
          <div className="flex items-start gap-3 px-4 py-2.5">
            <Mail className="size-3 text-muted-foreground mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-caption-sm uppercase tracking-wide font-medium text-muted-foreground mb-0.5">Email</p>
              <p className="text-body-sm text-foreground break-all">{mph.contactEmail}</p>
            </div>
          </div>
        )}
        {mph.registeredAddress && (
          <div className="flex items-start gap-3 px-4 py-2.5">
            <MapPin className="size-3 text-muted-foreground mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-caption-sm uppercase tracking-wide font-medium text-muted-foreground mb-0.5">Registered Address</p>
              <p className="text-body-sm text-foreground">{mph.registeredAddress}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── VAN Details panel ───────────────────────────────────────────────────────

const CARD_BG = [
  'border border-border/30',
  'border border-border/30',
];

function BankCard({ bank, index }: { bank: VanBankAccount; index: number }) {
  const cardBg = CARD_BG[index % CARD_BG.length];
  const formatted = bank.virtualAccountNo ?? '—— —— ————';

  return (
    <div className="rounded-2xl bg-muted/50 p-2 flex flex-col gap-2">
      {/* ── Credit card ── */}
      <div className={cn(
        'relative rounded-xl p-4 overflow-hidden select-none',
        cardBg,
      )}
        style={{ background: 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 40%, #f1f3f5 70%, #dee2e6 100%)' }}
      >
        {/* subtle dot pattern */}
        <div className="absolute inset-0"
          style={{ backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.04) 1px, transparent 1px)', backgroundSize: '18px 18px' }}
        />
        {/* Top row: chip + bank name + type badge */}
        <div className="relative flex items-start justify-between mb-5">
          <div className="flex items-center gap-2">
            <Landmark className="size-5 text-zinc-400" />
            <span className="text-body font-semibold text-zinc-800 tracking-wide">{bank.bankName}</span>
          </div>
          <span className="text-caption-sm font-medium px-2 py-0.5 rounded-full bg-zinc-200/60 text-zinc-600 border border-zinc-300/60 tracking-wide">
            {bank.accountType}
          </span>
        </div>
        {/* Virtual account number */}
        <p className="relative font-mono text-heading-sm font-bold tracking-[0.18em] text-zinc-800 mb-4">
          {formatted}
        </p>
        {/* Account name */}
        <p className="relative text-caption-sm uppercase tracking-widest text-zinc-400 truncate mb-4">
          {bank.accountName}
        </p>

        {/* ── Banking codes grid — inside card ── */}
        {(bank.ifsc || bank.micr || bank.swift) && (
          <div className="relative grid grid-cols-3 gap-2 pt-3 border-t border-zinc-300/60">
            {bank.ifsc && (
              <div className="flex flex-col gap-0.5">
                <span className="text-micro uppercase tracking-wide font-semibold text-zinc-400">IFSC</span>
                <span className="font-mono text-caption text-zinc-700">{bank.ifsc}</span>
              </div>
            )}
            {bank.micr && (
              <div className="flex flex-col gap-0.5">
                <span className="text-micro uppercase tracking-wide font-semibold text-zinc-400">MICR</span>
                <span className="font-mono text-caption text-zinc-700">{bank.micr}</span>
              </div>
            )}
            {bank.swift && (
              <div className="flex flex-col gap-0.5">
                <span className="text-micro uppercase tracking-wide font-semibold text-zinc-400">SWIFT</span>
                <span className="font-mono text-caption text-zinc-700">{bank.swift}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Bank address — inside the gray container ── */}
      {bank.bankAddress && (
        <div className="flex items-start gap-2 text-body-sm text-muted-foreground px-1 pb-2">
          <MapPin className="size-3 shrink-0 mt-0.5" />
          <span>{bank.bankAddress}</span>
        </div>
      )}
    </div>
  );
}

function VanDetailsPanel({ van, onShowVanEmail }: { van: VanDetails; onShowVanEmail?: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      {/* VAN Details header row */}
      <div className="flex items-center justify-between">
        <p className="text-body font-semibold text-foreground">VAN Details</p>
        <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground hover:text-foreground" onClick={onShowVanEmail}>
          VAN Email Template <ArrowRight className="size-3" />
        </Button>
      </div>
      <div className={cn('grid gap-5', van.secondary ? 'grid-cols-2' : 'grid-cols-1')} style={van.secondary ? undefined : { maxWidth: '50%' }}>
        <div className="flex flex-col gap-3">
          <p className="text-body-sm font-medium text-muted-foreground">Primary VAN</p>
          <BankCard bank={van.primary} index={0} />
        </div>
        {van.secondary && (
          <div className="flex flex-col gap-3">
            <p className="text-body-sm font-medium text-muted-foreground">Secondary VAN</p>
            <BankCard bank={van.secondary} index={1} />
          </div>
        )}
      </div>
    </div>
  );
}

// ─── VAN Section (handles all 3 states) ──────────────────────────────────────

// Pre-seeded VAN for when the demo "approves" the request for PRO-2026-0131
const PRO_0131_VAN: VanDetails = {
  primary: {
    bankName:         'Kotak Mahindra Bank',
    accountType:      'Current',
    accountName:      'Novus Retail Pvt. Ltd.',
    virtualAccountNo: '9060010015000131',
    ifsc:             'KKBK0000137',
    micr:             '400485001',
    swift:            'KKBKINBBXXX',
    bankAddress:      'Kotak Mahindra Bank, Goregaon Branch, Mumbai – 400 063',
  },
};

function VanSection({
  van: seedVan,
  proposalId,
  onShowVanEmail,
}: {
  van?: VanDetails;
  proposalId?: string;
  onShowVanEmail?: () => void;
}) {
  const [vanState, setVanState] = useVanRequestState(proposalId);

  // If seed data already has a VAN (other proposals), always show it
  if (seedVan) {
    return <VanDetailsPanel van={seedVan} onShowVanEmail={onShowVanEmail} />;
  }

  // ── Empty state ──
  if (vanState === 'NONE') {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <p className="text-body font-semibold text-foreground">VAN Details</p>
        </div>
        <div className="rounded-xl border border-dashed border-border/50 bg-muted/10 px-5 py-10 flex flex-col items-center gap-3 text-center" style={{ maxWidth: '50%' }}>
          <div className="size-10 rounded-full bg-muted/50 flex items-center justify-center">
            <Inbox className="size-5 text-muted-foreground/40" />
          </div>
          <div>
            <p className="text-body font-medium text-foreground">No VAN assigned yet</p>
            <p className="text-body-sm text-muted-foreground mt-0.5">Request a Virtual Account Number from treasury</p>
          </div>
          <Button size="sm" variant="outline" className="mt-1 gap-1.5" onClick={() => setVanState('PENDING')}>
            <CreditCard className="size-3.5" /> Request VAN
          </Button>
        </div>
      </div>
    );
  }

  // ── Pending state ──
  if (vanState === 'PENDING') {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <p className="text-body font-semibold text-foreground">VAN Details</p>
        </div>
        <div style={{ maxWidth: '50%' }}>
          <div className="rounded-2xl bg-muted/50 p-2 flex flex-col gap-2">
            {/* Mirrors BankCard layout exactly, but with placeholder rectangles */}
            <div
              className="relative rounded-xl p-4 overflow-hidden select-none border border-border/30"
              style={{ background: 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 40%, #f1f3f5 70%, #dee2e6 100%)' }}
            >
              <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.04) 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
              {/* Top row: icon + placeholder name + Pending badge */}
              <div className="relative flex items-start justify-between mb-5">
                <div className="flex items-center gap-2">
                  <Landmark className="size-5 text-zinc-300" />
                  <div className="h-4 w-28 rounded bg-zinc-200/80" />
                </div>
                <button
                  type="button"
                  title="Click to simulate treasury approval"
                  onClick={() => setVanState('ADDED')}
                  className="inline-flex items-center gap-1.5 text-caption font-semibold px-2.5 py-0.5 rounded-full border bg-amber-100 text-amber-700 border-amber-300 hover:bg-amber-200 transition-colors cursor-pointer shrink-0"
                >
                  <span className="size-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
                  Pending Approval
                </button>
              </div>
              {/* Virtual account number placeholder */}
              <div className="h-6 w-48 rounded bg-zinc-200/80 mb-4" />
              {/* Account name placeholder */}
              <div className="h-3 w-36 rounded bg-zinc-200/60 mb-4" />
              {/* Codes grid */}
              <div className="relative grid grid-cols-3 gap-2 pt-3 border-t border-zinc-300/60">
                {['IFSC', 'MICR', 'SWIFT'].map(lbl => (
                  <div key={lbl} className="flex flex-col gap-0.5">
                    <span className="text-micro uppercase tracking-wide font-semibold text-zinc-300">{lbl}</span>
                    <div className="h-3 rounded bg-zinc-200/80 w-4/5" />
                  </div>
                ))}
              </div>
            </div>
            {/* Address row placeholder */}
            <div className="flex items-start gap-2 px-1 pb-2">
              <MapPin className="size-3 shrink-0 mt-0.5 text-zinc-300" />
              <div className="h-3 w-40 rounded bg-zinc-200/60" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Added state — show the VAN card ──
  const resolvedVan = proposalId === 'PRO-2026-0131' ? PRO_0131_VAN : undefined;
  if (!resolvedVan) return null;
  return <VanDetailsPanel van={resolvedVan} onShowVanEmail={onShowVanEmail} />;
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
    <div className="flex items-start gap-3 px-4 py-3.5 rounded-xl border border-success-border bg-success-subtle">
      <Lock className="size-4 text-green-600 shrink-0 mt-0.5" />
      <div>
        <p className="text-body font-semibold text-green-800">Snapshot frozen</p>
        <p className="text-body-sm text-success-emphasis mt-0.5">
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
    <div className="flex items-start gap-3 px-4 py-3.5 rounded-xl border border-warning-border bg-warning-subtle">
      <Info className="size-4 text-amber-600 shrink-0 mt-0.5" />
      <div>
        <p className="text-body font-semibold text-amber-800">Snapshot not yet frozen</p>
        <p className="text-body-sm text-warning-emphasis mt-0.5">
          Signers are designated but the signatory snapshot has not been frozen.
          Signer designation and snapshot freezing are managed in the{' '}
          <span className="font-medium">Proposal Config</span> tab.
        </p>
      </div>
    </div>
  );
}

// ─── Designated signers section ───────────────────────────────────────────────

function DesignatedSignersSection({ configData, proposalId, onGoToConfig }: { configData?: ConfigTabData; proposalId?: string; onGoToConfig?: () => void }) {
  const storeItem = useProposalConfigStore((s) => proposalId ? s.items[proposalId] : undefined);

  if (!configData) {
    return (
      <div className="rounded-xl border border-border px-5 py-8 text-center">
        <p className="text-body text-muted-foreground">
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
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-body font-semibold text-foreground">Designated Signers</p>
          {onGoToConfig && (
            <Button size="sm" variant="ghost" className="h-7 text-body-sm gap-1.5 text-muted-foreground hover:text-foreground" onClick={onGoToConfig}>
              <Plus className="size-3" /> Add
            </Button>
          )}
        </div>
        <div className="rounded-xl border border-dashed border-border/50 bg-muted/10 px-5 py-8 flex flex-col items-center gap-3 text-center">
          <Users className="size-5 text-muted-foreground/30" />
          <div>
            <p className="text-body font-medium text-foreground">No signers added yet</p>
            <p className="text-body-sm text-muted-foreground mt-0.5">Add designated signers in Proposal Setup</p>
          </div>
          {onGoToConfig && (
            <Button size="sm" variant="outline" className="h-7 text-body-sm gap-1.5 mt-1" onClick={onGoToConfig}>
              <Settings2 className="size-3" /> Go to Proposal Setup
            </Button>
          )}
        </div>
      </div>
    );
  }

  const frozenDateStr = snapshotFrozenAt
    ? new Date(snapshotFrozenAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-body font-semibold text-foreground">{isFrozen ? 'Frozen Signers' : 'Designated Signers'}</p>
        {isFrozen && (frozenBy || frozenDateStr) && (
          <p className="text-body-sm text-muted-foreground">
            {frozenBy && `By ${frozenBy}`}{frozenBy && frozenDateStr && ' on '}{frozenDateStr}
          </p>
        )}
      </div>
      <div className="grid grid-cols-4 gap-2">
      {signers.map((signer) => {
        const initials = signer.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase();
        return (
          <div
            key={signer.id}
            className="flex flex-col items-center gap-3 rounded-xl border border-border/40 bg-background p-5 text-center"
          >
            {/* Avatar */}
            <div className="size-14 rounded-full bg-muted flex items-center justify-center">
              <span className="text-body-lg font-semibold text-muted-foreground">{initials}</span>
            </div>
            {/* Name + role */}
            <div>
              <p className="text-body font-semibold text-foreground leading-tight">{signer.name}</p>
              <p className="text-body-sm text-muted-foreground mt-0.5">{signer.role}</p>
            </div>
            {/* Scope badge */}
            <span className="text-caption font-medium px-3 py-1 rounded-full bg-muted/60 text-muted-foreground border border-border/40">
              {signer.scope}
            </span>
            {/* Authority limit */}
            <div className="flex items-center justify-center gap-1.5 w-full border-t border-border/40 pt-3">
              <span className="font-mono text-body-sm font-semibold text-foreground/70">{signer.authorityLimit}</span>
            </div>
          </div>
        );
      })}
      </div>
    </div>
  );
}

// ─── Email preview panel ──────────────────────────────────────────────────────

function BankTableRow({ label, b1, b2 }: { label: string; b1?: string; b2?: string }) {
  if (!b1 && !b2) return null;
  return (
    <tr className="border-t border-gray-200">
      <td className="py-2 pr-3 text-body-sm text-gray-500 font-medium align-top whitespace-nowrap">{label}</td>
      <td className="py-2 pr-3 text-body-sm text-gray-800 align-top">{b1 ?? '—'}</td>
      <td className="py-2 text-body-sm text-gray-800 align-top">{b2 ?? '—'}</td>
    </tr>
  );
}

export function PartyEmailPreview({ mph, van, onClose }: { mph: MphIdentity; van: VanDetails; onClose?: () => void }) {
  const [copied, setCopied] = useState(false);

  const maskedNo = (no?: string) => no ?? '—';

  const plainText = [
    mph.gstin || mph.pan ? `GST/PAN : ${[mph.gstin, mph.pan].filter(Boolean).join(' / ')}` : '',
    '',
    'Dear Sir/Madam,',
    '',
    `Please find below details to transfer insurance premium in advance to ${mph.companyName}`,
    '',
    ['Particulars', 'Bank 1', van.secondary ? 'Bank 2' : ''].join('\t'),
    ['Bank Name', van.primary.bankName, van.secondary?.bankName ?? ''].join('\t'),
    ['Account Type', van.primary.accountType, van.secondary?.accountType ?? ''].join('\t'),
    ['Account Name', van.primary.accountName, van.secondary?.accountName ?? ''].join('\t'),
    ['Virtual Account No', maskedNo(van.primary.virtualAccountNo), maskedNo(van.secondary?.virtualAccountNo)].join('\t'),
    ['IFSC', van.primary.ifsc ?? '', van.secondary?.ifsc ?? ''].join('\t'),
    ['MICR', van.primary.micr ?? '', van.secondary?.micr ?? ''].join('\t'),
    ['SWIFT', van.primary.swift ?? '', van.secondary?.swift ?? ''].join('\t'),
    ['Bank Address', van.primary.bankAddress ?? '', van.secondary?.bankAddress ?? ''].join('\t'),
  ].filter((l, i) => i < 2 || l).join('\n');

  function handleCopy() {
    navigator.clipboard.writeText(plainText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header bar */}
      <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-border/40">
        <p className="text-body font-semibold text-foreground">VAN Email Template</p>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" className="gap-1 text-body-sm text-muted-foreground h-6 px-2" onClick={handleCopy}>
            <Copy className="size-3" />
            {copied ? 'Copied!' : 'Copy'}
          </Button>
          <Button variant="ghost" size="sm" className="text-muted-foreground h-6 w-6 px-0" onClick={onClose}>
            <X className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* Gray canvas — mimics quote letter viewer */}
      <div className="flex-1 overflow-y-auto" style={{ background: 'rgb(241, 241, 243)' }}>
        <div style={{
          margin: '20px 12px',
          padding: '24px',
          background: 'white',
          borderRadius: '4px',
          boxShadow: 'rgba(0,0,0,0.08) 0px 1px 4px',
          lineHeight: 1.6,
          fontSize: '13px',
        }}>
          {/* GST/PAN */}
          {(mph.gstin || mph.pan) && (
            <p className="text-caption text-gray-600 mb-3">
              <span className="font-medium">GST/PAN</span> : {[mph.gstin, mph.pan].filter(Boolean).join(' / ')}
            </p>
          )}

          <p className="text-[12px] text-gray-700 mb-2">Dear Sir/Madam,</p>

          <p className="text-[12px] text-gray-700 mb-4">
            Please find below the bank details to transfer insurance premium in advance to{' '}
            <span className="font-semibold text-gray-900">{mph.companyName}</span>.
          </p>

          {/* Bank details table */}
          <div className="overflow-x-auto rounded border border-gray-200">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr style={{ background: 'rgb(249,250,251)' }}>
                  <th className="py-2 px-3 text-caption font-semibold text-gray-600 border-b border-gray-200">Particulars</th>
                  <th className="py-2 pr-3 text-caption font-semibold text-gray-600 border-b border-gray-200">Bank 1</th>
                  {van.secondary && <th className="py-2 pr-3 text-caption font-semibold text-gray-600 border-b border-gray-200">Bank 2</th>}
                </tr>
              </thead>
              <tbody>
                {[
                  { label: 'Bank Name',          b1: van.primary.bankName,         b2: van.secondary?.bankName },
                  { label: 'Account Type',       b1: van.primary.accountType,      b2: van.secondary?.accountType },
                  { label: 'Account Name',       b1: van.primary.accountName,      b2: van.secondary?.accountName },
                  { label: 'Virtual Account No', b1: maskedNo(van.primary.virtualAccountNo), b2: van.secondary ? maskedNo(van.secondary.virtualAccountNo) : undefined },
                  { label: 'IFSC',               b1: van.primary.ifsc,             b2: van.secondary?.ifsc },
                  { label: 'MICR',               b1: van.primary.micr,             b2: van.secondary?.micr },
                  { label: 'SWIFT',              b1: van.primary.swift,            b2: van.secondary?.swift },
                  { label: 'Bank Address',       b1: van.primary.bankAddress,      b2: van.secondary?.bankAddress },
                ].map(r => (
                  <tr key={r.label} className="border-t border-gray-100 even:bg-gray-50/50">
                    <td className="py-2 px-3 text-caption text-gray-500 font-medium align-top whitespace-nowrap">{r.label}</td>
                    <td className="py-2 pr-3 text-caption text-gray-800 align-top">{r.b1 ?? '—'}</td>
                    {van.secondary && <td className="py-2 pr-3 text-caption text-gray-800 align-top">{r.b2 ?? '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
  employerName,
  quoteSnapshot,
  onShowVanEmail,
  onGoToConfig,
  kycRequirementId,
  proposalStatus,
}: {
  partiesData?: PartiesTabData;
  configData?: ConfigTabData;
  proposalId?: string;
  employerName?: string;
  quoteSnapshot?: {
    quoteId: string;
    quoteVersionId: string;
    handoffAt: string;
    broker?: string;
    intermediaries?: { role: string; name: string; code?: string; preferred?: boolean }[];
    subsidiaries?: { name: string; code?: string; billingSplit?: string }[];
    locations?: { city: string; state: string }[];
    insurer?: string;
    tpa?: string;
    productName?: string;
    salesRM?: { empId: string; name: string };
    servicingRM?: { empId: string; name: string };
  };
  onShowVanEmail?: () => void;
  onGoToConfig?: () => void;
  kycRequirementId?: string;
  proposalStatus?: string;
}) {
  const [linkedParty,  setLinkedPartyState] = useState<PartyEntry | null>(
    () => (proposalId ? (_partyLinkCache.get(proposalId) ?? null) : null)
  );
  const [pendingParty, setPendingParty] = useState<PartyEntry | null>(null);
  const [billingBySubsidiaryKey, setBillingBySubsidiaryKey] = useState<Record<string, string>>({});

  const billingOptions = ['Headcount', 'Premium', 'Equal Split', 'Custom'];

  function setLinkedParty(party: PartyEntry) {
    setLinkedPartyState(party);
    if (proposalId) setPartyLink(proposalId, party);
  }

  // Build effective party data — always defined
  // Priority: linked registry entry > partiesData from API > synthetic fallback from quote/employer
  const effectiveParties: PartiesTabData = linkedParty
    ? {
        mph: {
          companyName:       linkedParty.companyName,
          cin:               linkedParty.cin,
          partyRef:          linkedParty.partyRef,
          kycStatus:         'PENDING' as const,
          sanctionStatus:    'CLEAN'   as const,
          active:            true,
          gstin:             linkedParty.gstin,
          pan:               linkedParty.pan,
          registeredAddress: `${linkedParty.city} — registered address on file`,
          contactName:       'Contact on file',
          contactEmail:      `ops@${linkedParty.companyName.toLowerCase().replace(/[^a-z]/g, '')}.com`,
        },
        van: {
          primary: {
            bankName:         'HDFC Bank',
            accountType:      'Current',
            accountName:      linkedParty.companyName,
            virtualAccountNo: `9005${linkedParty.partyRef.replace(/\D/g, '').slice(-8).padStart(12, '0')}`,
            ifsc:             'HDFC0001234',
            micr:             '400240002',
            swift:            'HDFCINBBXXX',
            bankAddress:      `HDFC Bank, ${linkedParty.city} Main Branch`,
          },
        },
      }
    : partiesData ?? {
        // Synthetic fallback — party name from quote, profile not yet filled
        mph: {
          companyName:    employerName ?? (quoteSnapshot ? 'Client from Quote' : 'Unknown Employer'),
          cin:            '',
          partyRef:       '',
          kycStatus:      'PENDING' as const,
          sanctionStatus: 'CLEAN'   as const,
          active:         true,
        },
      };

  return (
    <div className="flex flex-col h-full">
      {/* Fixed header */}
      <div className="shrink-0 bg-background px-4 pt-4 pb-3 border-b border-border/40 flex items-center justify-between">
        <p className="text-body font-semibold text-foreground">Party Details</p>
        {proposalStatus === 'INITIATED' && proposalId !== 'PRO-2026-0147' ? (
          <Button variant="outline" size="sm" className="gap-1 text-body-sm h-7">
            Complete Profile <ArrowRight className="size-3" />
          </Button>
        ) : (
          <Button variant="ghost" size="sm" className="gap-1 text-body-sm text-muted-foreground h-6 px-2">
            Party Profile <ArrowRight className="size-3" />
          </Button>
        )}
      </div>
      {/* Scrollable content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        <div className="flex flex-col gap-5">
          {/* Party identity + signers */}
          <div className="flex flex-col gap-5">
            <MphIdentityPanel mph={effectiveParties.mph} configData={configData} proposalId={proposalId} kycRequirementId={kycRequirementId} proposalStatus={proposalStatus} />

            {quoteSnapshot && (() => {
              const subsidiaries = quoteSnapshot.subsidiaries ?? [];
              return (
                <div className="rounded-xl border border-border/40 bg-background px-4 py-3.5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-body font-semibold text-foreground">Subsidiaries</p>
                    <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground hover:text-foreground">
                      Go to Subsidiaries <ArrowRight className="size-3" />
                    </Button>
                  </div>
                  {subsidiaries.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border/50 bg-muted/10 px-4 py-3 text-body-sm text-muted-foreground">
                      No subsidiaries captured for this quote.
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {subsidiaries.map((sub, i) => (
                        <div key={`${sub.name}-${i}`} className="rounded-xl border border-border/40 bg-muted/10 p-4 flex flex-col gap-2.5">
                          <div>
                            <p className="text-body font-semibold text-foreground leading-tight">{sub.name}</p>
                            <p className="text-caption text-muted-foreground mt-0.5">From quote setup</p>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="col-span-2">
                              <p className="text-caption-sm uppercase tracking-wide text-muted-foreground mb-0.5">Code</p>
                              <p className="text-body-sm font-mono text-foreground/80">{sub.code ?? '—'}</p>
                            </div>
                            <div className="col-span-2">
                              <p className="text-caption-sm uppercase tracking-wide text-muted-foreground mb-0.5">Billing</p>
                              {(() => {
                                const key = `${sub.code ?? sub.name}-${i}`;
                                const selected = billingBySubsidiaryKey[key] ?? sub.billingSplit ?? 'Headcount';
                                const options = billingOptions.includes(selected)
                                  ? billingOptions
                                  : [selected, ...billingOptions];
                                return (
                                  <Select
                                    value={selected}
                                    onValueChange={(value) => {
                                      setBillingBySubsidiaryKey((prev) => ({ ...prev, [key]: value }));
                                    }}
                                  >
                                    <SelectTrigger className="h-8 w-full text-body-sm">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {options.map((option) => (
                                        <SelectItem key={option} value={option}>{option}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {quoteSnapshot && (() => {
              const locations = quoteSnapshot.locations ?? [];
              return (
                <div className="rounded-xl border border-border/40 bg-background px-4 py-3.5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-body font-semibold text-foreground">Locations</p>
                    {locations.length > 0 && (
                      <span className="text-caption text-muted-foreground tabular-nums">{locations.length} covered</span>
                    )}
                  </div>
                  {locations.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border/50 bg-muted/10 px-4 py-3 text-body-sm text-muted-foreground">
                      No locations captured for this quote.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {locations.map((loc, i) => (
                        <div
                          key={`${loc.city}-${i}`}
                          className="rounded-lg border border-border/40 bg-muted/10 px-3 py-2 flex flex-col"
                        >
                          <p className="text-body-sm font-medium text-foreground leading-tight">{loc.city}</p>
                          <p className="text-caption text-muted-foreground mt-0.5">{loc.state}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Intermediary + Relationship Managers (RMs) — split sections */}
          {quoteSnapshot && (() => {
            type Card = { role: string; name: string; empId?: string; code?: string };
            const intermediaryCards: Card[] = [];
            const rmCards: Card[] = [];

            if (quoteSnapshot.intermediaries && quoteSnapshot.intermediaries.length > 0) {
              quoteSnapshot.intermediaries.forEach(i => intermediaryCards.push({ role: i.role, name: i.name, code: i.code }));
            } else if (quoteSnapshot.broker) {
              intermediaryCards.push({ role: 'Broker', name: quoteSnapshot.broker });
            }

            if (quoteSnapshot.salesRM) {
              rmCards.push({ role: 'Sales RM', name: quoteSnapshot.salesRM.name, empId: quoteSnapshot.salesRM.empId });
            }
            if (quoteSnapshot.servicingRM) {
              rmCards.push({ role: 'Servicing RM', name: quoteSnapshot.servicingRM.name, empId: quoteSnapshot.servicingRM.empId });
            }

            const renderCards = (cards: Card[]) => (
              <div className="grid gap-3 grid-cols-4">
                {cards.map((card, i) => {
                  const initials = card.name.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase();
                  return (
                    <div key={`${card.role}-${i}`} className="relative flex flex-col items-center gap-3 rounded-xl border border-border/40 bg-background p-5 text-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="absolute top-2 right-2 size-7 p-0 text-muted-foreground hover:text-foreground"
                        aria-label={`Edit ${card.role}`}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <div className="size-12 rounded-full bg-muted flex items-center justify-center shrink-0">
                        <span className="text-body font-semibold text-muted-foreground">{initials}</span>
                      </div>
                      <div>
                        <p className="text-body font-semibold text-foreground leading-tight">{card.name}</p>
                        <p className="text-body-sm text-muted-foreground mt-0.5">{card.role}</p>
                      </div>
                      {(card.empId || card.code) && (
                        <div className="flex items-center justify-center gap-1.5 w-full border-t border-border/40 pt-3">
                          <span className="font-mono text-caption font-semibold text-muted-foreground/70">{card.empId ?? card.code}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );

            if (intermediaryCards.length === 0 && rmCards.length === 0) return null;

            return (
              <div className="flex flex-col gap-5">
                {intermediaryCards.length > 0 && (
                  <div className="flex flex-col gap-3">
                    <p className="text-body font-semibold text-foreground">Intermediary</p>
                    {renderCards(intermediaryCards)}
                  </div>
                )}

                {rmCards.length > 0 && (
                  <div className="flex flex-col gap-3">
                    <p className="text-body font-semibold text-foreground">Relationship Managers (RMs)</p>
                    {renderCards(rmCards)}
                  </div>
                )}
              </div>
            );
          })()}

          {/* VAN details — full width below */}
          <VanSection van={effectiveParties.van} proposalId={proposalId} onShowVanEmail={onShowVanEmail} />
        </div>
      </div>
    </div>
  );
}
