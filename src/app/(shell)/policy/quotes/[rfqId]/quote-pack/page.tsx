'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle, ArrowRight, CheckCircle2, XCircle, Clock,
  Lock, FileText, Loader2, ExternalLink, CheckSquare, Square,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { RfqBundleProvider, useRfqBundle } from '@/context/RfqBundleContext';
import { useBreadcrumbStore } from '@/stores/breadcrumbStore';
import { useHandoffStore } from '@/stores/handoffStore';
import { useRole } from '@/hooks/useRole';
import {
  VersionStatus, SumAssuredBasis, HandoffKind, HandoffStatus,
  BusinessType, DocumentType, DocumentStatus,
} from '@/lib/types';
import type { Plan, QuoteVersion } from '@/lib/types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtINR(n: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n); }
function fmtDate(iso?: string | null) { if (!iso) return '—'; return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); }
function fmtDateTime(iso?: string | null) { if (!iso) return '—'; const d = new Date(iso); return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
function saBasisLabel(plan: Plan): string { if (plan.sumAssuredBasis === SumAssuredBasis.FLAT) return `Flat ${fmtINR(plan.flatSi ?? 0)} per life`; if (plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE) return `Multiple of salary — ${plan.salaryMultiple ?? '—'}×`; return 'Grade slab'; }
function uwMethodLabel(plan: Plan): string { return (plan.uwMethod ?? '').toUpperCase() === 'STP' ? 'Pre-approved (STP)' : 'Underwriter reviewed'; }
function bizLabel(bt: string) { const m: Record<string,string> = { NEW: 'New Business', RENEWAL: 'Renewal', TAKEOVER: 'Takeover' }; return m[bt] ?? bt; }

// ─── Pack status ──────────────────────────────────────────────────────────────

type PackStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
interface PackState {
  status: PackStatus;
  generatedAt: string | null;
  submittedBy: string | null;
  approvedBy: string | null; approvedAt: string | null;
  rejectedBy: string | null; rejectedAt: string | null; rejectionNote: string | null;
}
const INITIAL_PACK: PackState = { status: 'DRAFT', generatedAt: null, submittedBy: null, approvedBy: null, approvedAt: null, rejectedBy: null, rejectedAt: null, rejectionNote: null };

// ─── Freeze gate ──────────────────────────────────────────────────────────────

function FreezeGatePrompt({ rfqId }: { rfqId: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-col items-center justify-center h-64 gap-4 text-center px-8">
      <AlertTriangle className="size-8 text-amber-500" />
      <div>
        <p className="text-sm font-semibold">Quote version not frozen</p>
        <p className="text-sm text-muted-foreground mt-1 max-w-sm leading-relaxed">This section is locked until a quote version is frozen.</p>
      </div>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => router.push(`/policy/quotes/${rfqId}?tab=versions`)}>Go to Quote Versions <ArrowRight className="size-3.5" /></Button>
    </div>
  );
}

// ─── Approval aside ───────────────────────────────────────────────────────────

function ApprovalAside({ pack, onApprove, onReject, rfqId }: {
  pack: PackState; rfqId: string;
  onApprove: () => void; onReject: (note: string) => void;
}) {
  const { role } = useRole();
  const router = useRouter();
  const [rejectNote, setRejectNote] = useState('');
  const [showReject, setShowReject] = useState(false);
  const isUW = role === 'UNDERWRITER';

  const base = 'rounded-xl border p-4 flex flex-col gap-3';

  if (pack.status === 'DRAFT') return (
    <div className={cn(base, 'border-border bg-muted/20')}>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Approval Status</p>
      <div className="flex items-center gap-2 text-muted-foreground"><Clock className="size-4 shrink-0" /><p className="text-sm">Pack not yet generated.</p></div>
      <p className="text-[11px] text-muted-foreground">Generate the pack to submit for underwriter approval.</p>
    </div>
  );

  if (pack.status === 'PENDING_APPROVAL') return (
    <div className={cn(base, 'border-amber-200 bg-amber-50')}>
      <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide">Approval Status</p>
      <div className="flex items-center gap-2 text-amber-700"><Clock className="size-4 shrink-0" /><p className="text-sm font-semibold">Awaiting UW Approval</p></div>
      {pack.submittedBy && <p className="text-[11px] text-amber-600">Submitted by {pack.submittedBy} at {fmtDateTime(pack.generatedAt)}</p>}
      {isUW && !showReject && (
        <div className="flex flex-col gap-2 pt-1 border-t border-amber-200">
          <Button size="sm" className="w-full gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={onApprove}><CheckCircle2 className="size-3.5" /> Approve Pack</Button>
          <Button size="sm" variant="outline" className="w-full gap-1.5 border-red-300 text-red-600 hover:bg-red-50" onClick={() => setShowReject(true)}><XCircle className="size-3.5" /> Reject Pack</Button>
        </div>
      )}
      {isUW && showReject && (
        <div className="flex flex-col gap-2 pt-1 border-t border-amber-200">
          <textarea className="w-full rounded border border-red-300 px-2 py-1.5 text-xs resize-none focus:outline-none focus:ring-1 focus:ring-red-400" rows={3} placeholder="Rejection reason (required)" value={rejectNote} onChange={e => setRejectNote(e.target.value)} />
          <div className="flex gap-2">
            <Button size="sm" className="flex-1 bg-red-600 hover:bg-red-700 text-white" disabled={!rejectNote.trim()} onClick={() => { onReject(rejectNote); setShowReject(false); setRejectNote(''); }}>Confirm Reject</Button>
            <Button size="sm" variant="ghost" className="flex-1" onClick={() => setShowReject(false)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );

  if (pack.status === 'APPROVED') return (
    <div className={cn(base, 'border-emerald-200 bg-emerald-50')}>
      <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Approval Status</p>
      <div className="flex items-center gap-2 text-emerald-700"><CheckCircle2 className="size-4 shrink-0" /><p className="text-sm font-semibold">Approved</p></div>
      <p className="text-[11px] text-emerald-600">by {pack.approvedBy} · {fmtDateTime(pack.approvedAt)}</p>
      <button className="text-[11px] text-emerald-700 underline text-left flex items-center gap-1" onClick={() => router.push(`/policy/quotes/${rfqId}/issuance`)}>Issuance unlocked <ArrowRight className="size-3" /></button>
      {isUW && (
        <div className="pt-1 border-t border-emerald-200">
          <Button size="sm" variant="outline" className="w-full gap-1.5 border-red-300 text-red-600 hover:bg-red-50 text-xs" onClick={() => onReject('')}><XCircle className="size-3" /> Return to Draft</Button>
        </div>
      )}
    </div>
  );

  return (
    <div className={cn(base, 'border-red-200 bg-red-50')}>
      <p className="text-xs font-semibold text-red-600 uppercase tracking-wide">Approval Status</p>
      <div className="flex items-center gap-2 text-red-600"><XCircle className="size-4 shrink-0" /><p className="text-sm font-semibold">Rejected</p></div>
      <p className="text-[11px] text-red-600">by {pack.rejectedBy} · {fmtDateTime(pack.rejectedAt)}</p>
      {pack.rejectionNote && <p className="text-xs text-red-700 bg-red-100 rounded px-2 py-1.5 leading-relaxed">{pack.rejectionNote}</p>}
      <p className="text-[11px] text-muted-foreground">Pack returned to draft. Revise and regenerate to resubmit.</p>
    </div>
  );
}

// ─── Section shell ────────────────────────────────────────────────────────────

function Section({ label, caption, children }: { label: string; caption?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
        {caption && <p className="text-[11px] text-muted-foreground mt-0.5">{caption}</p>}
      </div>
      {children}
      <div className="h-px bg-border/40 mt-1" />
    </div>
  );
}

function KV({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="text-xs text-muted-foreground w-36 shrink-0">{label}</span>
      <span className="text-xs text-foreground flex-1">{value ?? '—'}</span>
    </div>
  );
}

// ─── Inner page ───────────────────────────────────────────────────────────────

function QuotePackInner({ rfqId }: { rfqId: string }) {
  const { bundle } = useRfqBundle();
  const { role } = useRole();
  const { getTasksForRfq } = useHandoffStore();
  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const router = useRouter();

  const [pack, setPack] = useState<PackState>(INITIAL_PACK);
  const [confirmRegen, setConfirmRegen] = useState(false);

  useEffect(() => { if (bundle) setLabel(rfqId, `${rfqId.toUpperCase()} · ${bundle.employerName}`); }, [rfqId, bundle, setLabel]);

  if (!bundle) return null;

  const frozenVersion = bundle.quoteVersions.find((v) => v.status === VersionStatus.FROZEN) ?? null;
  if (!frozenVersion) return <div className="p-6"><FreezeGatePrompt rfqId={rfqId} /></div>;

  const plans = bundle.plans.filter((p) => p.quoteVersionId === frozenVersion.id);
  const pricing = bundle.actuaryPricing?.byVersion?.[frozenVersion.id] ?? null;
  const mphProfile = bundle.mphProfile;
  const mphAppetite = bundle.mphAppetite;
  const headcount = bundle.headcountData;
  const claimsExp = bundle.claimsExperience;
  const docs = bundle.documents ?? [];
  const uwTasks = getTasksForRfq(rfqId).filter(t => t.versionId === frozenVersion.id && t.kind === HandoffKind.UW && t.status === HandoffStatus.PUBLISHED);

  const allPriced = plans.length > 0 && plans.every(p => !!pricing?.byPlanRich?.[p.planId] || !!pricing?.byPlan?.[p.planId]);
  const totalPremium = pricing ? pricing.finalPremiumInclGst : 0;
  const totalGst = Math.round(totalPremium - totalPremium / 1.18);
  const totalNet = totalPremium - totalGst;

  // Document checklist
  type DocItem = { label: string; type: DocumentType | string };
  const requiredDocs: DocItem[] = [
    { label: 'Quote Slip', type: 'QUOTE_SLIP' },
    { label: 'Census', type: DocumentType.CENSUS },
    { label: 'Broker Correspondence', type: 'BROKER_CORRESPONDENCE' },
    { label: 'Signed Acceptance', type: DocumentType.QUOTE_ACCEPTANCE },
  ];
  const missingCount = requiredDocs.filter(rd => !docs.some(d => d.type === rd.type)).length;
  const hasSignedAcceptance = docs.some(d => d.type === DocumentType.QUOTE_ACCEPTANCE && d.status === DocumentStatus.SIGNED);

  const isSales = role === 'SALES' || role === 'ADMIN';
  const isUW = role === 'UNDERWRITER';
  const isApproved = pack.status === 'APPROVED';
  const isDraftOrRejected = pack.status === 'DRAFT' || pack.status === 'REJECTED';
  const isPending = pack.status === 'PENDING_APPROVAL';

  const handleGenerate = () => {
    setPack({ status: 'PENDING_APPROVAL', generatedAt: new Date().toISOString(), submittedBy: 'Current User', approvedBy: null, approvedAt: null, rejectedBy: null, rejectedAt: null, rejectionNote: null });
  };
  const handleRegen = () => {
    setPack(p => ({ ...p, status: 'PENDING_APPROVAL', generatedAt: new Date().toISOString(), approvedBy: null, approvedAt: null, rejectedBy: null, rejectedAt: null, rejectionNote: null }));
    setConfirmRegen(false);
  };
  const handleApprove = () => {
    setPack(p => ({ ...p, status: 'APPROVED', approvedBy: 'UW Reviewer', approvedAt: new Date().toISOString() }));
  };
  const handleReject = (note: string) => {
    setPack(p => ({ ...p, status: note ? 'REJECTED' : 'DRAFT', rejectedBy: note ? 'UW Reviewer' : null, rejectedAt: note ? new Date().toISOString() : null, rejectionNote: note || null }));
  };

  const validUntil = bundle.effectiveDate ? fmtDate(new Date(new Date(bundle.effectiveDate).getTime() + 30 * 86_400_000).toISOString()) : '—';

  const cellCls = 'px-3 py-2 border border-gray-200 text-xs';

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Title block */}
      <div className="bg-background shrink-0">
        <div className="flex items-start gap-2 px-4 py-3">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">{bundle.employerName}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">{rfqId.toUpperCase()}{bundle.lob && <>{' · '}{bundle.lob}</>}{' · '}Quote Pack</p>
          </div>
        </div>
      </div>

      {/* Two-column body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* Left — scrollable content */}
        <div className="flex-1 min-w-0 overflow-y-auto">
          <div className="flex flex-col min-h-full">
            <div className="flex-1 px-5 py-5 flex flex-col gap-6">

              {/* Approved lock banner */}
              {isApproved && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5">
                  <Lock className="size-3.5 text-emerald-600 shrink-0" />
                  <p className="text-xs font-medium text-emerald-700">Pack approved and locked — {fmtDate(pack.approvedAt)}</p>
                </div>
              )}

              {/* § 1 Deal Identity */}
              <Section label="Deal">
                <KV label="Employer" value={bundle.employerName} />
                <KV label="RFQ ID" value={rfqId.toUpperCase()} />
                <KV label="Business type" value={bizLabel(bundle.businessType)} />
                <KV label="Effective date" value={fmtDate(bundle.effectiveDate)} />
                <KV label="Line of business" value={bundle.lob} />
              </Section>

              {/* § 2 MPH Profile & Appetite */}
              <Section label="Risk Profile">
                <KV label="Industry" value={bundle.industry ?? '—'} />
                <KV label="Employee count" value={headcount?.totalLives?.toLocaleString('en-IN') ?? bundle.censusSummary?.totalLives?.toLocaleString('en-IN') ?? '—'} />
                {mphProfile && (
                  <>
                    <KV label="Hazard class" value={
                      <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold', mphProfile.hazardClass === 'LOW' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : mphProfile.hazardClass === 'MEDIUM' ? 'bg-amber-50 border-amber-200 text-amber-700' : 'bg-red-50 border-red-200 text-red-600')}>
                        {mphProfile.hazardClass}
                      </span>
                    } />
                    <KV label="Occupation mix" value={`White-collar ${mphProfile.whiteCollarPct}% / Blue-collar ${mphProfile.blueCollarPct}%${mphProfile.hazardousRoles ? ' / Hazardous roles' : ''}`} />
                    <KV label="Geographic zones" value={`${mphProfile.zones} zone${mphProfile.zones !== 1 ? 's' : ''}`} />
                  </>
                )}
                {mphAppetite && (
                  <div className="flex flex-col gap-2 mt-2 pt-3 border-t border-border/40">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Appetite Envelope <span className="font-normal normal-case tracking-normal text-muted-foreground/60">— stamped by rule engine</span></p>
                    <KV label="Category" value={mphAppetite.category} />
                    <KV label="Max discount" value={`${mphAppetite.maxDiscountPct}%`} />
                    <KV label="UW authority band" value={mphAppetite.uwAuthorityBand} />
                    <KV label="STP eligibility" value={
                      mphAppetite.uwAuthorityBand?.toUpperCase().includes('SALES')
                        ? <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 border-emerald-200 text-emerald-700">Straight-through</span>
                        : <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold bg-amber-50 border-amber-200 text-amber-700">Referral required</span>
                    } />
                    <KV label="Evaluated at" value={fmtDateTime(mphAppetite.evaluatedAt)} />
                  </div>
                )}
              </Section>

              {/* § 3 Plans */}
              <Section label="Plans & Coverage">
                {plans.length === 0 && <p className="text-xs text-muted-foreground italic">No plans on this version.</p>}
                {plans.map((plan) => {
                  const pp = pricing?.byPlanRich?.[plan.planId] ?? null;
                  const bp = pricing?.byPlan?.[plan.planId] ?? null;
                  const premium = pp ? pp.finalInclGST : bp ? bp.premium : null;
                  const planUwTasks = uwTasks.filter(t => t.planId === plan.planId);
                  return (
                    <div key={plan.planId} className="rounded-lg border border-border bg-card px-4 py-3 flex flex-col gap-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">{plan.name}</p>
                          {plan.productCode && <p className="text-[11px] text-muted-foreground font-mono">{plan.productCode}</p>}
                        </div>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-muted border border-border/40 text-muted-foreground shrink-0">{uwMethodLabel(plan)}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mt-1">
                        <KV label="SA basis" value={saBasisLabel(plan)} />
                        <KV label="Eligible lives" value={plan.lives?.toLocaleString('en-IN') ?? headcount?.totalLives?.toLocaleString('en-IN') ?? '—'} />
                        <KV label="Evidence pack" value={plan.evidencePack?.replace(/_/g, ' ') ?? '—'} />
                        <KV label="Premium" value={premium !== null
                          ? <span className="font-semibold">{fmtINR(premium)}</span>
                          : <span className="text-amber-600 font-medium">Not yet priced</span>} />
                      </div>
                      {planUwTasks.length > 0 && planUwTasks.some(t => t.publishedNote) && (
                        <div className="mt-1.5 pt-1.5 border-t border-border/30">
                          <p className="text-[10px] font-semibold text-muted-foreground mb-1">Underwriting conditions:</p>
                          <ul className="list-disc list-inside text-[11px] text-muted-foreground space-y-0.5">
                            {planUwTasks.filter(t => t.publishedNote).map(t => <li key={t.taskId}>{t.publishedNote}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </Section>

              {/* § 4 Premium Schedule */}
              <Section label="Premium">
                <table className="w-full border-collapse">
                  <thead><tr style={{ background: '#f4f4f5' }}>{['Plan', 'Annual Premium (₹)', 'GST 18% (₹)', 'Total incl. GST (₹)', 'Basis'].map(h => <th key={h} className="text-left px-3 py-2 text-[10px] font-bold border border-gray-200">{h}</th>)}</tr></thead>
                  <tbody>
                    {plans.map((plan, i) => {
                      const pp = pricing?.byPlanRich?.[plan.planId] ?? null;
                      const bp = pricing?.byPlan?.[plan.planId] ?? null;
                      const total = pp ? pp.finalInclGST : bp ? Math.round(bp.premium * 1.18) : null;
                      const net = total ? Math.round(total / 1.18) : null;
                      const gst = net ? Math.round(net * 0.18) : null;
                      return (
                        <tr key={plan.planId} style={{ background: i % 2 ? '#fafafa' : 'white' }}>
                          <td className={cellCls}>{plan.name}</td>
                          <td className={cn(cellCls, 'tabular-nums text-right')}>{net !== null ? fmtINR(net) : <span className="text-amber-600">Pending</span>}</td>
                          <td className={cn(cellCls, 'tabular-nums text-right')}>{gst !== null ? fmtINR(gst) : '—'}</td>
                          <td className={cn(cellCls, 'tabular-nums text-right font-semibold')}>{total !== null ? fmtINR(total) : '—'}</td>
                          <td className={cn(cellCls, 'text-muted-foreground')}>Per member per annum</td>
                        </tr>
                      );
                    })}
                    <tr style={{ background: '#f0fdf4', fontWeight: 700 }}>
                      <td className={cn(cellCls, 'font-bold')}>Total</td>
                      <td className={cn(cellCls, 'tabular-nums text-right')}>{fmtINR(totalNet)}</td>
                      <td className={cn(cellCls, 'tabular-nums text-right')}>{fmtINR(totalGst)}</td>
                      <td className={cn(cellCls, 'tabular-nums text-right font-bold')}>{fmtINR(totalPremium)}</td>
                      <td className={cellCls} />
                    </tr>
                  </tbody>
                </table>
              </Section>

              {/* § 5 Rating Basis */}
              <Section label="Rating Basis" caption="The basis on which this quotation has been prepared.">
                <KV label="Industry" value={bundle.industry ?? '—'} />
                {mphProfile && (
                  <>
                    <KV label="Hazard class" value={mphProfile.hazardClass} />
                    <KV label="Occupation mix" value={`WC ${mphProfile.whiteCollarPct}% / BC ${mphProfile.blueCollarPct}%${mphProfile.hazardousRoles ? ' / Hazardous' : ''}`} />
                  </>
                )}
                <KV label="SA basis" value={plans[0] ? saBasisLabel(plans[0]) : '—'} />
                <KV label="Pricing basis" value={claimsExp?.years?.length ? 'Experience-rated' : 'Standard assumptions'} />
              </Section>

              {/* § 6 Validity */}
              <Section label="Validity">
                <KV label="Quote valid until" value={validUntil} />
                <KV label="Terms & conditions" value={<span className="text-primary text-xs">Standard GTL T&amp;C Rev 2026-01</span>} />
              </Section>

              {/* § 7 Documents checklist */}
              <Section label="Attached Documents">
                <div className="flex flex-col gap-2">
                  {requiredDocs.map((rd) => {
                    const found = docs.find(d => d.type === rd.type);
                    return (
                      <div key={rd.label} className="flex items-center gap-2">
                        {found ? <CheckSquare className="size-4 text-emerald-600 shrink-0" /> : <Square className="size-4 text-muted-foreground/40 shrink-0" />}
                        <span className={cn('text-xs', found ? 'text-foreground' : 'text-muted-foreground')}>{rd.label}</span>
                        {!found && (
                          <button className="ml-auto text-[11px] text-primary flex items-center gap-0.5" onClick={() => router.push(`/policy/quotes/${rfqId}?tab=documents`)}>
                            Attach <ArrowRight className="size-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-muted-foreground">Signed acceptance:</span>
                  {hasSignedAcceptance
                    ? <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">Received</span>
                    : <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">Pending</span>}
                </div>
              </Section>

            </div>

            {/* Sticky action bar */}
            {isSales && !isApproved && (
              <div className="sticky bottom-0 bg-background border-t border-border/40 px-5 py-3 flex flex-col gap-2">
                {missingCount > 0 && (pack.status === 'DRAFT' || pack.status === 'REJECTED') && (
                  <p className="text-[11px] text-amber-700 flex items-center gap-1.5"><AlertTriangle className="size-3.5 shrink-0" />{missingCount} required document{missingCount !== 1 ? 's' : ''} missing — broker may not be able to proceed.</p>
                )}
                {isDraftOrRejected && (
                  <div className="flex items-center gap-2">
                    <Button size="sm" className="gap-1.5" onClick={handleGenerate} disabled={!allPriced} title={!allPriced ? 'All plans must be priced before generating the pack' : undefined}>
                      <FileText className="size-3.5" /> Generate Pack
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => router.push(`/policy/quotes/${rfqId}`)}>Cancel</Button>
                  </div>
                )}
                {isPending && !confirmRegen && (
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setConfirmRegen(true)}>
                      <Loader2 className="size-3.5" /> Regenerate Pack
                    </Button>
                    <span className="text-[11px] text-muted-foreground">Pack submitted — awaiting UW approval</span>
                  </div>
                )}
                {isPending && confirmRegen && (
                  <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
                    <p className="text-xs text-amber-800">Regenerating will reset UW approval — the underwriter will need to re-approve. Continue?</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" className="border-amber-400 text-amber-700" onClick={handleRegen}>Regenerate</Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmRegen(false)}>Cancel</Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right — sticky aside */}
        <div className="w-80 shrink-0 border-l border-border/40 bg-muted/5 overflow-y-auto">
          <div className="sticky top-0 p-4">
            <ApprovalAside pack={pack} rfqId={rfqId} onApprove={handleApprove} onReject={handleReject} />
          </div>
        </div>

      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function QuotePackPage() {
  const { rfqId } = useParams<{ rfqId: string }>();
  return (
    <RfqBundleProvider rfqId={rfqId}>
      <QuotePackInner rfqId={rfqId} />
    </RfqBundleProvider>
  );
}
