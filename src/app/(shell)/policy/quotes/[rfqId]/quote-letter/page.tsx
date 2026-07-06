'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Download, FileText, Loader2, AlertTriangle, ArrowRight, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { RfqBundleProvider, useRfqBundle } from '@/context/RfqBundleContext';
import { useBreadcrumbStore } from '@/stores/breadcrumbStore';
import { useHandoffStore } from '@/stores/handoffStore';
import { useRole } from '@/hooks/useRole';
import { VersionStatus, SumAssuredBasis, HandoffKind, HandoffStatus } from '@/lib/types';
import type { Plan, QuoteVersion } from '@/lib/types';

function fmtINR(n: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n); }
function fmtDate(iso?: string | null) { if (!iso) return '—'; return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); }
function fmtGenDate(d: Date) { return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
function saBasisLabel(plan: Plan): string { if (plan.sumAssuredBasis === SumAssuredBasis.FLAT) return `Flat ${fmtINR(plan.flatSi ?? 0)} per life`; if (plan.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE) return `Multiple of salary — ${plan.salaryMultiple ?? '—'}×`; return 'Grade slab — see schedule'; }
function uwMethodLabel(plan: Plan): string { return (plan.uwMethod ?? '').toUpperCase() === 'STP' ? 'Pre-approved (STP)' : 'Underwriter reviewed'; }

interface LetterFields {
  greeting: string; openingBody: string; subjectSuffix: string;
  validityDays: string; additionalConditions: string;
  signatoryName: string; signatoryDesignation: string; footerNote: string;
  // Insurer block
  companyName: string; companyAddress: string; companyIrdai: string;
  // Addressee block
  toName: string; toAddress: string;
  // Reference
  refNumber: string;
}
const DEFAULT_FIELDS: LetterFields = {
  greeting: 'Dear Sir / Madam,',
  openingBody: 'Thank you for the opportunity to quote for your Group Term Life Insurance requirements. We are pleased to present our indicative terms for your consideration based on the information provided.',
  subjectSuffix: 'Group Term Life Insurance — Indicative Quotation',
  validityDays: '30',
  additionalConditions: '',
  signatoryName: 'Priya Raghavan',
  signatoryDesignation: 'Head — Group Life Underwriting',
  footerNote: '',
  companyName: 'Anaira Life Insurance Co. Ltd.',
  companyAddress: 'Unit 12, Bandra Kurla Complex, Mumbai 400 051',
  companyIrdai: 'IRDAI Reg. No. 142',
  toName: '',
  toAddress: '',
  refNumber: '',
};
const INSURER = { name: 'Anaira Life Insurance Co. Ltd.', address: 'Unit 12, Bandra Kurla Complex, Mumbai 400 051', irdai: 'IRDAI Reg. No. 142' };

function FreezeGatePrompt({ rfqId }: { rfqId: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-col items-center justify-center h-64 gap-4 text-center px-8">
      <AlertTriangle className="size-8 text-amber-500" />
      <div>
        <p className="text-sm font-semibold text-foreground">Quote version not frozen</p>
        <p className="text-sm text-muted-foreground mt-1 max-w-sm leading-relaxed">This section is locked until a quote version is frozen. Freeze the broker-aligned version on Quote Versions to unlock policy creation.</p>
      </div>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => router.push(`/policy/quotes/${rfqId}?tab=versions`)}>Go to Quote Versions <ArrowRight className="size-3.5" /></Button>
    </div>
  );
}

function DataPlaceholder({ label }: { label: string }) {
  return (
    <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-4 py-5 mb-6">
      <p className="text-xs text-gray-400 text-center">{label} — will populate on Generate</p>
    </div>
  );
}

function LetterDocument({ frozenVersion, rfqId, generatedAt, fields, isPreview }: { frozenVersion: QuoteVersion; rfqId: string; generatedAt: Date | null; fields: LetterFields; isPreview: boolean; }) {
  const { bundle } = useRfqBundle();
  const { getTasksForRfq } = useHandoffStore();
  if (!bundle) return null;
  const plans = bundle.plans.filter((p) => p.quoteVersionId === frozenVersion.id);
  const pricing = bundle.actuaryPricing?.byVersion?.[frozenVersion.id] ?? null;
  const uwTasks = getTasksForRfq(rfqId).filter((t) => t.versionId === frozenVersion.id && t.kind === HandoffKind.UW && t.status === HandoffStatus.PUBLISHED && t.publishedNote);
  const validUntil = generatedAt ? new Date(generatedAt.getTime() + Number(fields.validityDays || 30) * 86_400_000) : null;
  const displayDate = generatedAt ?? new Date();
  const totalPremium = pricing ? pricing.finalPremiumInclGst : 0;
  const totalGst = Math.round(totalPremium - totalPremium / 1.18);
  const totalNet = totalPremium - totalGst;
  const mphProfile = bundle.mphProfile;
  const claimsExp = bundle.claimsExperience;
  const headcount = bundle.headcountData;
  const EXCLUSIONS = ['Death resulting from suicide or self-inflicted injury within the first 12 months of cover.','Death arising directly or indirectly from war, invasion, act of foreign enemy, hostilities, civil war, rebellion, or military action.','Death resulting from participation in any criminal or illegal act.','Any pre-existing condition not disclosed at the time of inception (subject to standard GTL waiver provisions).','Death arising from the influence of alcohol, non-prescribed narcotics, or controlled substances.'];
  const cc = 'px-3 py-2 border border-gray-200 text-sm';
  return (
    <div style={{ maxWidth: 760, margin: '32px auto', padding: '48px', background: 'white', borderRadius: 4, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', lineHeight: 1.6, fontSize: 15 }}>
      <div className="flex items-start justify-between mb-8 pb-6 border-b border-gray-200">
        <div><p className="text-lg font-black">{fields.companyName}</p><p className="text-xs text-gray-500 mt-0.5">{fields.companyAddress}</p><p className="text-xs text-gray-500">{fields.companyIrdai}</p></div>
        <div className="text-right"><p className="text-xs text-gray-500">Date</p><p className="text-sm font-semibold">{fmtDate(displayDate.toISOString())}</p></div>
      </div>
      <div className="mb-5">
        <p className="font-semibold text-sm">To,</p>
        <p className="text-sm">{fields.toName || bundle.employerName}</p>
        <p className="text-xs text-gray-500 whitespace-pre-line">{fields.toAddress}</p>
      </div>
      <div className="mb-5 text-sm space-y-0.5">
        <p><span className="font-medium">Ref:</span> {fields.refNumber || rfqId.toUpperCase()}</p>
        <p><span className="font-medium">Quote valid until:</span> {validUntil ? fmtDate(validUntil.toISOString()) : <span className="text-gray-400 italic">Calculated on Generate</span>}</p>
      </div>
      <p className="font-bold text-sm mb-4">Re: {fields.subjectSuffix} for {bundle.employerName}</p>
      <p className="text-sm mb-1">{fields.greeting}</p>
      <p className="text-sm mb-6 leading-relaxed">{fields.openingBody}</p>
      <p className="font-semibold text-sm mb-2">Coverage Summary</p>
      {isPreview ? <DataPlaceholder label="Coverage Summary" /> : (
      <table className="w-full border-collapse mb-6">
        <thead><tr style={{ background: '#f4f4f5' }}>{['Plan Name','Sum Insured Basis','SA per Life','Eligible Lives','UW Method'].map((h) => <th key={h} className="text-left px-3 py-2 text-xs font-bold border border-gray-200">{h}</th>)}</tr></thead>
        <tbody>{plans.map((p, i) => (<tr key={p.planId} style={{ background: i % 2 ? '#fafafa' : 'white' }}><td className={cn(cc,'font-medium')}>{p.name}</td><td className={cn(cc,'text-gray-600')}>{saBasisLabel(p)}</td><td className={cn(cc,'tabular-nums')}>{p.sumAssuredBasis === SumAssuredBasis.FLAT ? fmtINR(p.flatSi ?? 0) : p.sumAssuredBasis === SumAssuredBasis.SALARY_MULTIPLE ? `${p.salaryMultiple ?? '—'}× CTC` : 'Per grade'}</td><td className={cn(cc,'tabular-nums')}>{p.lives?.toLocaleString('en-IN') ?? headcount?.totalLives?.toLocaleString('en-IN') ?? '—'}</td><td className={cc}>{uwMethodLabel(p)}</td></tr>))}</tbody>
      </table>
      )}
      <p className="font-semibold text-sm mb-2">Premium Schedule</p>
      {isPreview ? <DataPlaceholder label="Premium Schedule" /> : (
      <table className="w-full border-collapse mb-6">
        <thead><tr style={{ background: '#f4f4f5' }}>{['Plan Name','Annual Premium (₹)','GST 18% (₹)','Total incl. GST (₹)','Premium Basis'].map((h) => <th key={h} className="text-left px-3 py-2 text-xs font-bold border border-gray-200">{h}</th>)}</tr></thead>
        <tbody>{plans.map((p, i) => { const pp = pricing?.byPlanRich?.[p.planId] ?? null; const net = pp ? pp.finalInclGST / 1.18 : 0; const gst = Math.round(net * 0.18); return (<tr key={p.planId} style={{ background: i % 2 ? '#fafafa' : 'white' }}><td className={cn(cc,'font-medium')}>{p.name}</td><td className={cn(cc,'tabular-nums text-right')}>{fmtINR(Math.round(net))}</td><td className={cn(cc,'tabular-nums text-right')}>{fmtINR(gst)}</td><td className={cn(cc,'tabular-nums text-right font-semibold')}>{fmtINR(Math.round(net + gst))}</td><td className={cn(cc,'text-gray-600')}>Per member per annum</td></tr>); })}<tr style={{ background: '#f0fdf4', fontWeight: 700 }}><td className={cn(cc,'font-bold')}>Total</td><td className={cn(cc,'tabular-nums text-right')}>{fmtINR(totalNet)}</td><td className={cn(cc,'tabular-nums text-right')}>{fmtINR(totalGst)}</td><td className={cn(cc,'tabular-nums text-right font-bold')}>{fmtINR(totalPremium)}</td><td className={cc} /></tr></tbody>
      </table>
      )}
      <p className="font-semibold text-sm mb-2">Key Rating Factors</p>
      {isPreview ? <DataPlaceholder label="Key Rating Factors" /> : (
      <div className="text-sm mb-6 space-y-1 text-gray-600">
        <p><span className="text-gray-900 font-medium">Industry:</span> {bundle.industry ?? '—'}</p>
        {mphProfile && (<><p><span className="text-gray-900 font-medium">Hazard class:</span> {mphProfile.hazardClass}</p><p><span className="text-gray-900 font-medium">Occupational mix:</span> White-collar {mphProfile.whiteCollarPct}% / Blue-collar {mphProfile.blueCollarPct}%{mphProfile.hazardousRoles ? ' / Hazardous roles present' : ''}</p></>)}
        <p><span className="text-gray-900 font-medium">Sum insured basis:</span> {plans[0] ? saBasisLabel(plans[0]) : '—'}</p>
        <p><span className="text-gray-900 font-medium">Pricing basis:</span> {claimsExp?.years?.length ? 'Experience-rated (claims data provided)' : 'Standard actuarial assumptions'}</p>
      </div>
      )}
      {(uwTasks.length > 0 || fields.additionalConditions.trim()) && (<><p className="font-semibold text-sm mb-2">Underwriting Conditions</p><p className="text-sm text-gray-600 mb-2">This quotation is subject to the following underwriting conditions:</p><ul className="list-disc list-inside text-sm text-gray-600 mb-6 space-y-1">{uwTasks.map((t) => <li key={t.taskId}>{t.publishedNote}</li>)}{fields.additionalConditions.trim().split('\n').filter(Boolean).map((c, i) => <li key={`c${i}`}>{c}</li>)}</ul></>)}
      <p className="font-semibold text-sm mb-2">Exclusions</p>
      <ol className="list-decimal list-inside text-sm text-gray-600 mb-6 space-y-1">{EXCLUSIONS.map((ex, i) => <li key={i}>{ex}</li>)}</ol>
      <p className="font-semibold text-sm mb-1">Quote Validity</p>
      <p className="text-sm text-gray-600 mb-6">This quotation is valid for {fields.validityDays || '30'} days from the date above, subject to no material change in the risk profile of the group.</p>
      {fields.footerNote.trim() && <p className="text-sm text-gray-600 mb-6 italic">{fields.footerNote}</p>}
      <div className="pt-6 border-t border-gray-200">
        <p className="text-sm font-medium">For {fields.companyName}</p>
        <div className="mt-8 mb-2 border-b border-gray-400 w-48" />
        <p className="text-sm font-semibold">{fields.signatoryName}</p>
        <p className="text-sm text-gray-500">{fields.signatoryDesignation}</p>
        <p className="text-sm text-gray-500 mt-0.5">Date: {fmtDate(displayDate.toISOString())}</p>
      </div>
    </div>
  );
}

function FieldsPanel({ fields, onChange }: { fields: LetterFields; onChange: (f: LetterFields) => void }) {
  const set = (key: keyof LetterFields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...fields, [key]: e.target.value });
  const sections: Array<{ group?: string; label: string; key: keyof LetterFields; type: 'input' | 'textarea'; hint?: string }> = [
    { group: 'Insurer', label: 'Company name',    key: 'companyName',    type: 'input' },
    {                   label: 'Address',          key: 'companyAddress', type: 'input' },
    {                   label: 'IRDAI / Reg. no.', key: 'companyIrdai',   type: 'input' },
    { group: 'Addressee', label: 'To — name',     key: 'toName',         type: 'input', hint: 'Defaults to employer name from deal data' },
    {                     label: 'To — address',   key: 'toAddress',      type: 'textarea', hint: 'Client postal address' },
    { group: 'Reference', label: 'Ref. number',   key: 'refNumber',      type: 'input', hint: 'Defaults to the RFQ ID' },
    { group: 'Letter text', label: 'Greeting',    key: 'greeting',       type: 'input' },
    {                       label: 'Opening paragraph', key: 'openingBody', type: 'textarea' },
    {                       label: 'Subject suffix',    key: 'subjectSuffix', type: 'input', hint: 'Prefixed with “Re:” and the employer name' },
    {                       label: 'Validity (days)',   key: 'validityDays',  type: 'input', hint: 'Number of days this quote is valid' },
    {                       label: 'Additional UW conditions', key: 'additionalConditions', type: 'textarea', hint: 'One condition per line.' },
    { group: 'Signatory', label: 'Name',        key: 'signatoryName',        type: 'input' },
    {                     label: 'Designation',  key: 'signatoryDesignation', type: 'input' },
    {                     label: 'Footer note',  key: 'footerNote',           type: 'textarea', hint: 'Optional italic note at the bottom.' },
  ];
  let lastGroup = '';
  return (
    <div className="w-72 shrink-0 border-l border-border/40 bg-muted/5 overflow-y-auto">
      <div className="sticky top-0 bg-background border-t border-b border-border/40 px-4 py-3 z-10">
        <p className="text-sm font-semibold text-foreground">Letter Wordings</p>
        <p className="text-[11px] text-muted-foreground mt-0.5">Customise text phrases. Quote data is auto-generated.</p>
      </div>
      <div className="flex flex-col gap-5 px-4 py-4">
        {sections.map(({ group, label, key, type, hint }) => {
          const showGroup = group && group !== lastGroup;
          if (showGroup) lastGroup = group!;
          return (
            <>
              {showGroup && (
                <p key={`g-${group}`} className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/60 pt-1">{group}</p>
              )}
              <div key={key} className="flex flex-col gap-1.5">
                <Label className="text-xs font-medium">{label}</Label>
                {type === 'textarea' ? <Textarea value={fields[key]} onChange={set(key)} rows={3} className="text-xs resize-none" /> : <Input value={fields[key]} onChange={set(key)} className="text-xs h-8" />}
                {hint && <p className="text-[10px] text-muted-foreground leading-snug">{hint}</p>}
              </div>
            </>
          );
        })}
      </div>
    </div>
  );
}

function QuoteLetterInner({ rfqId }: { rfqId: string }) {
  const { bundle } = useRfqBundle();
  const { role } = useRole();
  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const [generatedAt, setGeneratedAt] = useState<Date | null>(null);
  const [generating, setGenerating] = useState(false);
  const [fields, setFields] = useState<LetterFields>(DEFAULT_FIELDS);
  const [fieldsPrefilled, setFieldsPrefilled] = useState(false);

  useEffect(() => { if (bundle) setLabel(rfqId, `${rfqId.toUpperCase()} · ${bundle.employerName}`); }, [rfqId, bundle, setLabel]);

  // Prefill editable fields from bundle on first load
  useEffect(() => {
    if (!bundle || fieldsPrefilled) return;
    setFields((f) => ({
      ...f,
      toName: bundle.employerName ?? '',
      toAddress: '',
      refNumber: rfqId.toUpperCase(),
    }));
    setFieldsPrefilled(true);
  }, [bundle, rfqId, fieldsPrefilled]);
  if (!bundle) return null;
  const frozenVersion = bundle.quoteVersions.find((v) => v.status === VersionStatus.FROZEN) ?? null;
  const canEdit = role === 'SALES' || role === 'ADMIN';
  const handleGenerate = () => { setGenerating(true); setTimeout(() => { setGeneratedAt(new Date()); setGenerating(false); }, 1200); };
  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="bg-background shrink-0">
        <div className="flex items-start gap-2 px-4 py-3">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{bundle.employerName}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">{rfqId.toUpperCase()}{bundle.lob && <>{' · '}{bundle.lob}</>}{' · '}Quote Letter</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
            {canEdit && (<Button size="sm" className="gap-1.5" onClick={handleGenerate} disabled={generating}>{generating ? <Loader2 className="size-3.5 animate-spin" /> : generatedAt ? <RefreshCw className="size-3.5" /> : <FileText className="size-3.5" />}{generating ? 'Generating…' : generatedAt ? 'Regenerate' : 'Generate'}</Button>)}
            <Button size="sm" variant="outline" className="gap-1.5" disabled={!generatedAt} title={!generatedAt ? 'Generate the letter first' : undefined}><Download className="size-3.5" /> Download PDF</Button>
          </div>
        </div>
        {generatedAt && (
          <div className="flex items-center justify-between px-4 py-1.5 border-t border-b border-border/30">
            <p className="text-[11px] text-amber-700">Letter content is auto-generated. To correct a value, edit the relevant screen and regenerate.</p>
            <p className="text-[11px] text-muted-foreground shrink-0 ml-4">Generated: {fmtGenDate(generatedAt)}</p>
          </div>
        )}
      </div>
      {!frozenVersion ? (
        <div className="flex-1 overflow-y-auto"><FreezeGatePrompt rfqId={rfqId} /></div>
      ) : (
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto" style={{ background: '#f1f1f3' }}>
            {generating ? (
              <div style={{ maxWidth: 760, margin: '32px auto', padding: '48px', background: 'white', borderRadius: 4, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minHeight: 900 }}>
                <div className="space-y-4 animate-pulse">{[80,55,40,100,60,120,60,80,140,60,80,50,60].map((w,i) => <div key={i} className="h-3 rounded bg-muted" style={{ width: `${w}%` }} />)}</div>
              </div>
            ) : (
              <LetterDocument frozenVersion={frozenVersion} rfqId={rfqId} generatedAt={generatedAt} fields={fields} isPreview={!generatedAt} />
            )}
          </div>
          <FieldsPanel fields={fields} onChange={setFields} />
        </div>
      )}
    </div>
  );
}

export default function QuoteLetterPage() {
  const { rfqId } = useParams<{ rfqId: string }>();
  return (
    <RfqBundleProvider rfqId={rfqId}>
      <QuoteLetterInner rfqId={rfqId} />
    </RfqBundleProvider>
  );
}
