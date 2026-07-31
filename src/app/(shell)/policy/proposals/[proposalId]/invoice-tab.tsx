'use client';

import { Download, AlertTriangle, Building, FileText, Users, CheckCircle2, IndianRupee, Clock, ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useInvoiceFormStore } from '@/stores/invoiceFormStore';
import { useProposalInvoiceAmountStore } from '@/stores/proposalInvoiceAmountStore';
import { useProposalGwpStore } from '@/stores/proposalGwpStore';
import { useProposalRaisedInvoiceStore } from '@/stores/proposalRaisedInvoiceStore';

// ─── Invoice history store (module-level, survives tab switches) ──────────────
interface InvoiceRecord {
  invoiceNo: string;
  raisedAt: string;
  amount: number;
  source: 'quote' | 'census';
  status: 'PENDING' | 'PAID' | 'PARTIAL';
}
const _invoiceHistory = new Map<string, InvoiceRecord[]>();
const _invoiceListeners = new Set<() => void>();
function pushInvoice(proposalId: string, record: InvoiceRecord) {
  const existing = _invoiceHistory.get(proposalId) ?? [];
  _invoiceHistory.set(proposalId, [record, ...existing]);
  _invoiceListeners.forEach(fn => fn());
}
function useInvoiceHistory(proposalId?: string): InvoiceRecord[] {
  const [records, setRecords] = useState<InvoiceRecord[]>(() => (proposalId ? _invoiceHistory.get(proposalId) ?? [] : []));
  useEffect(() => {
    const handler = () => setRecords(proposalId ? _invoiceHistory.get(proposalId) ?? [] : []);
    _invoiceListeners.add(handler);
    return () => { _invoiceListeners.delete(handler); };
  }, [proposalId]);
  return records;
}

// ─── Seed invoice history for proposals with billing ─────────────────────────
// Run once at module load. Only adds if not already populated.
;(function seedHistory() {
  const seeds: Record<string, InvoiceRecord[]> = {
    'PRO-2026-0097': [
      { invoiceNo: 'ACM20260097-01', raisedAt: '2026-07-02T11:00:00Z', amount: 174_168, source: 'census', status: 'PAID' },
    ],
    'PRO-2026-0118': [
      { invoiceNo: 'ACM20260118-01', raisedAt: '2026-07-01T09:30:00Z', amount: 67_685, source: 'census', status: 'PAID' },
    ],
    'PRO-2026-0089': [
      { invoiceNo: 'ACM20260089-01', raisedAt: '2026-06-10T10:00:00Z', amount: 475_776, source: 'census', status: 'PARTIAL' },
      { invoiceNo: 'ACM20260089-02', raisedAt: '2026-06-14T09:00:00Z', amount: 2_124, source: 'census', status: 'PENDING' },
    ],
    'PRO-2026-0074': [
      { invoiceNo: 'ACM20260074-01', raisedAt: '2026-05-21T10:00:00Z', amount: 149_624, source: 'census', status: 'PAID' },
    ],
    'PRO-2026-0103': [
      { invoiceNo: 'ACM20260103-01', raisedAt: '2026-07-03T10:00:00Z', amount: 274_893, source: 'census', status: 'PAID' },
    ],
    'PRO-2026-0142': [
      { invoiceNo: 'ACM20260142-01', raisedAt: '2026-07-06T10:00:00Z', amount: 71_862, source: 'census', status: 'PAID' },
    ],
    'PRO-2026-0147': [
      { invoiceNo: 'ACM20260147-01', raisedAt: '2026-07-11T10:00:00Z', amount: 165_200, source: 'census', status: 'PENDING' },
    ],
  };
  for (const [id, records] of Object.entries(seeds)) {
    if (!_invoiceHistory.has(id)) _invoiceHistory.set(id, records);
  }
})();

// ─── Invoice preview sync store ──────────────────────────────────────────────
interface PreviewState { amount: number; source: 'quote' | 'census'; billedAmount?: number; }
const _previewState  = new Map<string, PreviewState>();
const _previewListeners = new Set<() => void>();
function setPreviewState(proposalId: string, s: PreviewState) {
  _previewState.set(proposalId, s);
  _previewListeners.forEach(fn => fn());
}

// ─── Selected invoice store ───────────────────────────────────────────────────
const _selectedInvoice = new Map<string, string | null>(); // proposalId → invoiceNo
const _selectedListeners = new Set<() => void>();
function setSelectedInvoice(proposalId: string, invoiceNo: string | null) {
  _selectedInvoice.set(proposalId, invoiceNo);
  _selectedListeners.forEach(fn => fn());
}
function useSelectedInvoice(proposalId: string): string | null {
  const [sel, setSel] = useState<string | null>(() => _selectedInvoice.get(proposalId) ?? null);
  useEffect(() => {
    const h = () => setSel(_selectedInvoice.get(proposalId) ?? null);
    _selectedListeners.add(h);
    return () => { _selectedListeners.delete(h); };
  }, [proposalId]);
  return sel;
}
function usePreviewState(proposalId: string, fallback: number): PreviewState {
  const [state, setState] = useState<PreviewState>(() => _previewState.get(proposalId) ?? { amount: fallback, source: 'census', billedAmount: fallback });
  useEffect(() => {
    const h = () => setState(_previewState.get(proposalId) ?? { amount: fallback, source: 'census', billedAmount: fallback });
    _previewListeners.add(h);
    return () => { _previewListeners.delete(h); };
  }, [proposalId, fallback]);
  return state;
}

interface MphSummary {
  companyName: string;
  gstin?: string;
  pan?: string;
  registeredAddress?: string;
}

interface VanSummary {
  primary: {
    bankName: string;
    accountName: string;
    virtualAccountNo?: string;
    ifsc?: string;
  };
}

interface InvoiceTabProps {
  proposalId: string;
  employerName: string;
  premium?: number;
  billedAmount?: number;
  inceptionDate?: string;
  mph?: MphSummary;
  van?: VanSummary;
  selectedRecord?: InvoiceRecord | null;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtINR(n: number): string {
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function deriveAmounts(totalInclGst: number) {
  // A + 0.1A = total  →  A = total / 1.1
  const totalPremium = totalInclGst / 1.1;
  const basePremium  = totalPremium / 1.18;
  const gst          = totalPremium - basePremium;
  const cdReplenish  = totalInclGst - totalPremium;
  return { basePremium, gst, totalPremium, cdReplenish, totalInclGst };
}

// ─── Invoice Preview ──────────────────────────────────────────────────────────

export function InvoicePreview({ proposalId, employerName, premium, billedAmount, inceptionDate, mph, van, selectedRecord: _sr }: InvoiceTabProps) {
  const today     = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const baseInvoiceNo = `ACM${proposalId.replace('PRO-', '').replace(/-/g, '')}`;

  // Read selected invoice from shared store
  const selNo   = useSelectedInvoice(proposalId);
  const allHist = useInvoiceHistory(proposalId);
  const selRec  = selNo ? allHist.find(r => r.invoiceNo === selNo) ?? null : null;

  // When a history record is selected, use its amount; otherwise use the live preview state
  const fallbackAmt = billedAmount ?? premium ?? 0;
  const preview     = usePreviewState(proposalId, fallbackAmt);
  const selectedAmt = selRec ? selRec.amount : (preview.amount ?? 0);
  const invoiceNo   = selRec ? selRec.invoiceNo : baseInvoiceNo;
  const invoiceDate = selRec
    ? new Date(selRec.raisedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : today;

  // Live form fields from store
  const form = useInvoiceFormStore((s) => s.getForm(proposalId));

  // Compute invoice lines: always derive from selectedAmt
  const baseForLines  = Math.round(selectedAmt / 1.18);
  const gstForLines   = selectedAmt - baseForLines;
  const gwpForLines   = selectedAmt;
  const cdReplenish   = 0;
  const totalInvoice  = gwpForLines;

  // Effective VAN details based on form.selectedVan
  const vanDetails = (() => {
    if (form.selectedVan === 'van1' && van) return van.primary;
    if (form.selectedVan === 'van2') return { bankName: 'Secondary VAN', accountName: form.mphName || employerName, virtualAccountNo: undefined, ifsc: undefined };
    return { bankName: 'Bharti AXA Pooled', accountName: 'Bharti AXA Life Insurance Co. Ltd.', virtualAccountNo: undefined, ifsc: undefined };
  })();

  const hsnDisplay = form.hsnCode || '997132';
  const posDisplay = form.placeOfSupply || 'Maharashtra';

  const cc = 'px-3 py-2 border border-gray-200 text-body';

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">

      {/* Subtitle row */}
      <div className="shrink-0 flex items-center justify-between px-4 pt-4 pb-3 border-b border-border/40">
        <p className="text-body font-semibold text-foreground">Invoice Preview</p>
        <Button size="sm" variant="outline" className="gap-1.5">
          <Download className="size-3.5" />
          Download
        </Button>
      </div>

      {/* Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto" style={{ background: '#f1f1f3' }}>

      {/* Paper — scaled down to 70% */}
      <div style={{ transformOrigin: 'top center', transform: 'scale(0.85)', marginBottom: '-15%' }}>
      <div style={{ maxWidth: 560, margin: '20px auto', padding: '28px', background: 'white', borderRadius: 4, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', lineHeight: 1.5, fontSize: 12 }}>

        {/* Header */}
        <div className="flex items-start justify-between mb-8 pb-6 border-b border-gray-200">
          <div>
            <p className="text-heading-sm font-black">{form.companyName || 'Insurer Name'}</p>
            {form.companyAddress && <p className="text-body-sm text-gray-500 mt-0.5">{form.companyAddress}</p>}
            {form.companyBranchAddress && <p className="text-body-sm text-gray-500">{form.companyBranchAddress}</p>}
            {form.companyGstin && <p className="text-body-sm text-gray-500">GSTIN: {form.companyGstin} · IRDAI Reg. No. 142</p>}
          </div>
          <div className="text-right">
            <p className="text-body-sm text-gray-500">Invoice No.</p>
            <p className="text-body font-semibold">{invoiceNo}</p>
            <p className="text-body-sm text-gray-500 mt-1">Date of Issue</p>
            <p className="text-body font-semibold">{invoiceDate}</p>
          </div>
        </div>

        {/* Document title */}
        <p className="font-bold text-body mb-4">PROFORMA INVOICE</p>

        {/* Bill To */}
        <div className="mb-5">
          <p className="font-semibold text-body">To,</p>
          <p className="text-body font-semibold">{form.mphName || employerName}</p>
          {form.mphAddress && <p className="text-body-sm text-gray-500 whitespace-pre-line">{form.mphAddress}</p>}
          {form.mphGstin && <p className="text-body">GST IN: {form.mphGstin}</p>}
        </div>

        {/* Description of services */}
        <p className="font-semibold text-body mb-2">Description of Services</p>
        <p className="text-body text-gray-600 mb-6">Life insurance services (excluding reinsurance services)</p>

        {/* Premium Schedule */}
        <p className="font-semibold text-body mb-2">Premium Schedule</p>
        <table className="w-full border-collapse mb-2">
          <thead>
            <tr style={{ background: '#f4f4f5' }}>
              <th className="text-left px-3 py-2 text-body-sm font-bold border border-gray-200" style={{ width: '70%' }}>Description</th>
              <th className="text-right px-3 py-2 text-body-sm font-bold border border-gray-200">Amount (in Rs.)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={cc}>Base Premium</td>
              <td className={`${cc} text-right tabular-nums`}>{selectedAmt > 0 ? fmtINR(baseForLines) : '—'}</td>
            </tr>
            <tr>
              <td className={cc}>GST @ 18%</td>
              <td className={`${cc} text-right tabular-nums`}>{selectedAmt > 0 ? fmtINR(gstForLines) : '—'}</td>
            </tr>
            <tr>
              <td className={cc}>Total Premium (A)</td>
              <td className={`${cc} text-right tabular-nums`}>{selectedAmt > 0 ? fmtINR(gwpForLines) : '—'}</td>
            </tr>
            {cdReplenish > 0 && (
              <tr>
                <td className={cc}>CD Replenishment (B)</td>
                <td className={`${cc} text-right tabular-nums`}>{fmtINR(cdReplenish)}</td>
              </tr>
            )}
            <tr style={{ background: '#f0fdf4', fontWeight: 700 }}>
              <td className={`${cc} font-bold`}>Total Invoice Amount{cdReplenish > 0 ? ' (A+B)' : ''}</td>
              <td className={`${cc} text-right tabular-nums font-bold`}>{selectedAmt > 0 ? fmtINR(totalInvoice) : '—'}</td>
            </tr>
          </tbody>
        </table>
        <p className="text-body-sm text-gray-500 mb-6">
          Place of Supply: {posDisplay} · Policy Inception: {fmtDate(inceptionDate)} · HSN / SAC:{' '}
          <span className="font-semibold text-gray-800">{hsnDisplay}</span>
        </p>

        {/* Payment / Bank Details */}
        <p className="font-semibold text-body mb-1">Payment Details</p>
        {vanDetails ? (
          <div className="text-body text-gray-600 mb-6 space-y-0.5">
            <p><span className="text-gray-900 font-medium">Account Holder:</span> {vanDetails.accountName}</p>
            <p><span className="text-gray-900 font-medium">Bank Name:</span> {vanDetails.bankName}</p>
            {vanDetails.virtualAccountNo && <p><span className="text-gray-900 font-medium">Account No.:</span> {vanDetails.virtualAccountNo}</p>}
            {vanDetails.ifsc && <p><span className="text-gray-900 font-medium">IFSC Code:</span> {vanDetails.ifsc}</p>}
          </div>
        ) : (
          <p className="text-body text-gray-400 italic mb-6">Bank details not available.</p>
        )}

        {/* Signatory */}
        <div className="pt-6 border-t border-gray-200">
          <p className="text-body font-medium">For {form.companyName || 'Insurer Name'}</p>
          <div className="mt-8 mb-2 border-b border-gray-400 w-48" />
          <p className="text-body font-semibold">Authorised Signatory</p>
          <p className="text-body text-gray-500">Group Business Division</p>
          <p className="text-body text-gray-500 mt-0.5">Date: {today}</p>
        </div>

      </div>
      </div>

      {/* Footer note */}
      <p className="text-center text-caption-sm text-gray-400 italic my-3">
        System-generated proforma invoice · For internal review only · All amounts in INR
      </p>

      </div>{/* end canvas */}
    </div>
  );
}

// ─── Right editing column ─────────────────────────────────────────────────────

export interface InvoiceEditingColProps {
  proposalId?: string;
  partyLinked?: boolean;
  quoteSnapshot?: { quoteId: string; quoteVersionId: string; quotedPremium?: number; quotedLives?: number };
  census?: { priced: number; total: number };
  billedAmount?: number;
  receivedAmount?: number;
  floatBalance?: number;
  mph?: { companyName?: string; registeredAddress?: string; gstin?: string };
  van?: { primary: { bankName: string; accountName: string; virtualAccountNo?: string; ifsc?: string } };
  onGoToParties?: () => void;
  onGoToCensus?: () => void;
}

export function InvoiceEditingCol({
  proposalId,
  partyLinked,
  quoteSnapshot,
  census,
  billedAmount,
  receivedAmount,
  floatBalance,
  mph,
  van,
  onGoToParties,
  onGoToCensus,
}: InvoiceEditingColProps) {
  const searchParams = useSearchParams();
  const pid = proposalId ?? '__unknown';

  // ── Persistent form store ──
  const seedIfEmpty = useInvoiceFormStore((s) => s.seedIfEmpty);
  const setField    = useInvoiceFormStore((s) => s.setField);
  const form        = useInvoiceFormStore((s) => s.getForm(pid));
  const lastPrefillKeyRef = useRef<string>('');
  const addRaisedInvoice = useProposalRaisedInvoiceStore((s) => s.add);

  // Seed store from props on first render for this proposal
  useEffect(() => {
    seedIfEmpty(pid, {
      mphName:    mph?.companyName       ?? '',
      mphAddress: mph?.registeredAddress ?? '',
      mphGstin:   mph?.gstin             ?? '',
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pid]);

  // ── Amount + panel state ──
  const [panel, setPanel] = useState<'create' | 'history'>('create');
  const history = useInvoiceHistory(proposalId);
  const [selectedInvoiceNo, setSelectedInvoiceNoLocal] = useState<string | null>(
    () => _selectedInvoice.get(pid) ?? (history[0]?.invoiceNo ?? null)
  );

  const setSelectedInvoiceNo = (no: string | null) => {
    setSelectedInvoiceNoLocal(no);
    setSelectedInvoice(pid, no);
  };

  useEffect(() => {
    if (history.length > 0 && !selectedInvoiceNo) setSelectedInvoiceNo(history[0].invoiceNo);
  }, [history, selectedInvoiceNo]);

  const gwpInclGst    = billedAmount ? billedAmount + Math.round(billedAmount * 0.18) : 0;
  const paidAmt       = receivedAmount ?? 0;
  const invoiceAmountSnapshot = useProposalInvoiceAmountStore((s) => s.byProposalId[pid]);
  const fallbackRemaining = Math.max(0, gwpInclGst - paidAmt - (floatBalance ?? 0));
  const remaining = invoiceAmountSnapshot
    ? Math.max(0, Math.round(invoiceAmountSnapshot.toBeCollected))
    : fallbackRemaining;
  const quotedPremium = quoteSnapshot?.quotedPremium ?? 0;
  const gwpSnapshot = useProposalGwpStore((s) => s.byProposalId[pid]);
  const calculatedAmount = gwpSnapshot?.amountInclGst != null && gwpSnapshot.amountInclGst > 0
    ? Math.round(gwpSnapshot.amountInclGst)
    : 0;
  const calculatedLabel = gwpSnapshot?.kind === 'provisional'
    ? 'Provisional GWP'
    : gwpSnapshot?.kind === 'final'
      ? 'Final GWP'
      : 'GWP';

  const invoiceAmtForMode = () => {
    if (form.amountMode === 'quoted')     return quotedPremium;
    if (form.amountMode === 'calculated') return calculatedAmount;
    if (form.amountMode === 'remaining')  return remaining;
    return parseFloat(form.customAmt.replace(/,/g, '')) || 0;
  };

  // URL-driven prefill from proposal tabs (e.g. provisional GWP button).
  useEffect(() => {
    if (!proposalId) return;
    if (searchParams.get('tab') !== 'invoice') return;

    const mode = searchParams.get('invAmountMode');
    const amtParam = searchParams.get('invCustomAmt');
    const key = `${mode ?? ''}|${amtParam ?? ''}`;
    if (lastPrefillKeyRef.current === key) return;

    if (mode === 'calculated') {
      setField(pid, 'amountMode', 'calculated');
    }

    if (mode === 'remaining') {
      setField(pid, 'amountMode', 'remaining');
    }

    if (mode === 'custom') {
      setField(pid, 'amountMode', 'custom');
      const raw = (amtParam ?? '').replace(/,/g, '').trim();
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        const rounded = Math.round(parsed);
        setField(pid, 'customAmt', String(rounded));
        setPreviewState(proposalId, { amount: rounded, source: 'quote', billedAmount });
      }
    }

    lastPrefillKeyRef.current = key;
  }, [proposalId, pid, searchParams, billedAmount, setField]);

  useEffect(() => {
    if (!proposalId) return;
    setPreviewState(proposalId, { amount: invoiceAmtForMode(), source: 'quote', billedAmount });
  }, [proposalId, form.amountMode, form.customAmt, quotedPremium, calculatedAmount, remaining, billedAmount]);

  function fmtCr(n: number) { return `₹${n.toLocaleString('en-IN')}`; }

  const fieldCls = 'w-full rounded-md border border-input bg-background px-3 py-1.5 text-body-sm focus:outline-none focus:ring-2 focus:ring-ring/30';
  const labelCls = 'text-[10px] font-semibold uppercase tracking-widest text-muted-foreground';

  return (
    <div className="shrink-0 min-h-0 border-r border-border/40 bg-muted/5 flex flex-col" style={{ width: '40%' }}>
      {/* Fixed header + tab switcher */}
      <div className="shrink-0 bg-background border-b border-border/40 px-4 flex items-center" style={{ height: 61 }}>
        <Tabs value={panel} onValueChange={(v) => setPanel(v as 'create' | 'history')} className="w-full">
          <TabsList variant="default" className="w-full">
            <TabsTrigger value="create" variant="default" className="flex-1">Create Invoice</TabsTrigger>
            <TabsTrigger value="history" variant="default" className="flex-1">
              <span className="flex items-center gap-1.5">
                History
                {history.length > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[16px] h-[16px] rounded-full text-caption-sm font-semibold px-1 bg-muted text-muted-foreground">
                    {history.length}
                  </span>
                )}
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* ── Create Invoice panel ─────────────────────────────────────────── */}
      {panel === 'create' && (<>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-2">
        <div className="flex flex-col gap-4">

          {/* Party not linked warning */}
          {!partyLinked && (
            <div className="rounded-xl border border-warning-border bg-warning-subtle/60 px-4 py-3.5 flex items-start gap-3">
              <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-body font-semibold text-amber-900">Client not linked</p>
                <p className="text-body-sm text-amber-800/80 mt-0.5">A Master Policyholder must be linked before an invoice can be raised.</p>
                {onGoToParties && (
                  <Button variant="outline" size="sm" className="mt-2.5 gap-1.5 text-amber-800 border-amber-300 hover:bg-amber-100" onClick={onGoToParties}>
                    <Building className="size-3.5" /> Link Client
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* ── Company (Insurer) fields ── */}
          <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20">
              <p className="text-body-sm font-semibold text-muted-foreground uppercase tracking-wide">Company (Insurer)</p>
            </div>
            <div className="px-4 py-3 flex flex-col gap-3">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={form.useBhartiAxa}
                  onChange={(e) => {
                    setField(pid, 'useBhartiAxa', e.target.checked);
                    if (e.target.checked) setField(pid, 'companyName', 'Bharti AXA Life Insurance Co. Ltd.');
                  }}
                  className="accent-blue-600 size-3.5" />
                <span className="text-body-sm text-foreground">Use company name as <strong>Bharti AXA</strong></span>
              </label>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>Company Name <span className="text-destructive">*</span></label>
                <input className={fieldCls} value={form.companyName}
                  onChange={e => { setField(pid, 'companyName', e.target.value); setField(pid, 'useBhartiAxa', false); }}
                  placeholder="Insurer company name" />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>Company Address</label>
                <textarea className={`${fieldCls} resize-none`} rows={2} value={form.companyAddress}
                  onChange={e => setField(pid, 'companyAddress', e.target.value)} placeholder="Registered address" />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>Company Branch Address</label>
                <input className={fieldCls} value={form.companyBranchAddress}
                  onChange={e => setField(pid, 'companyBranchAddress', e.target.value)} placeholder="Branch / issuing office address" />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>Company GSTIN</label>
                <input className={`${fieldCls} font-mono`} value={form.companyGstin}
                  onChange={e => setField(pid, 'companyGstin', e.target.value.toUpperCase())} placeholder="15-digit GSTIN" />
              </div>
            </div>
          </div>

          {/* ── MPH fields ── */}
          <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20">
              <p className="text-body-sm font-semibold text-muted-foreground uppercase tracking-wide">Master Policyholder (MPH)</p>
            </div>
            <div className="px-4 py-3 flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className={labelCls}>MPH Name <span className="text-destructive">*</span></label>
                <input className={fieldCls} value={form.mphName}
                  onChange={e => setField(pid, 'mphName', e.target.value)} placeholder="Company / policyholder name" />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>MPH Address</label>
                <textarea className={`${fieldCls} resize-none`} rows={2} value={form.mphAddress}
                  onChange={e => setField(pid, 'mphAddress', e.target.value)} placeholder="Registered address" />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>MPH GSTIN</label>
                <input className={`${fieldCls} font-mono`} value={form.mphGstin}
                  onChange={e => setField(pid, 'mphGstin', e.target.value.toUpperCase())} placeholder="15-digit GSTIN" />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>Place of Supply</label>
                <input className={fieldCls} value={form.placeOfSupply}
                  onChange={e => setField(pid, 'placeOfSupply', e.target.value)}
                  placeholder="Auto from address (e.g. Maharashtra)" />
                <p className="text-[10px] text-muted-foreground">Defaults to state from MPH address if blank.</p>
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>HSN Code / Service Account</label>
                <input className={`${fieldCls} font-mono`} value={form.hsnCode}
                  onChange={e => setField(pid, 'hsnCode', e.target.value)} placeholder="e.g. 997132" />
              </div>
            </div>
          </div>

          {/* ── VAN selection ── */}
          <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20">
              <p className="text-body-sm font-semibold text-muted-foreground uppercase tracking-wide">Payment Account (VAN)</p>
            </div>
            <div className="p-3 flex flex-col gap-1.5">
              {([  
                { key: 'van1' as const,    label: 'VAN 1',           sub: van?.primary?.bankName ?? 'Primary VAN',    acNo: van?.primary?.virtualAccountNo, ifsc: van?.primary?.ifsc },
                { key: 'van2' as const,    label: 'VAN 2',           sub: 'Secondary VAN',                            acNo: null, ifsc: null },
                { key: 'generic' as const, label: 'Generic Account', sub: 'Bharti AXA Pooled',                        acNo: null, ifsc: null },
              ]).map(({ key, label, sub, acNo, ifsc }) => (
                <label key={key} className={cn(
                  'flex items-start gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors',
                  form.selectedVan === key ? 'border-blue-300 bg-info-subtle/60' : 'border-border/40 hover:bg-muted/30',
                )}>
                  <input type="radio" name="vanMode" checked={form.selectedVan === key}
                    onChange={() => setField(pid, 'selectedVan', key)} className="accent-blue-600 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-body-sm font-medium text-foreground">{label}</p>
                    <p className="text-caption-sm text-muted-foreground">{sub}</p>
                    {acNo && <p className="text-caption-sm font-mono text-muted-foreground mt-0.5">{acNo}{ifsc ? ` · ${ifsc}` : ''}</p>}
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* ── Invoice Amount ── */}
          <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border/20 bg-muted/20">
              <p className="text-body-sm font-semibold text-muted-foreground uppercase tracking-wide">Invoice Amount</p>
            </div>
            <div className="p-3 flex flex-col gap-1.5">
              {([
                { key: 'quoted' as const,     label: 'Quoted Premium',          amount: quotedPremium > 0 ? fmtCr(quotedPremium) : undefined },
                { key: 'calculated' as const, label: calculatedLabel,            amount: calculatedAmount > 0 ? `${fmtCr(calculatedAmount)} incl. GST` : undefined },
                { key: 'remaining' as const,  label: 'To be Collected',          amount: remaining > 0 ? `${fmtCr(remaining)} incl. GST` : (remaining === 0 && gwpInclGst > 0 ? '✓ Nil' : undefined) },
                { key: 'custom' as const,     label: 'Custom',                   amount: undefined },
              ] as const).map(({ key, label, amount }) => (
                <label key={key} className={cn(
                  'flex items-center gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors',
                  form.amountMode === key ? 'border-blue-300 bg-info-subtle/60' : 'border-border/40 hover:bg-muted/30',
                )}>
                  <input type="radio" name="amountMode" checked={form.amountMode === key}
                    onChange={() => setField(pid, 'amountMode', key)} className="accent-blue-600" />
                  <span className="flex-1 text-body-sm font-medium text-foreground">{label}</span>
                  {amount && <span className="text-body-sm tabular-nums text-muted-foreground">{amount}</span>}
                </label>
              ))}
              {form.amountMode === 'custom' && (
                <div className="relative mt-1">
                  <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                  <input type="text" placeholder="Enter amount"
                    value={form.customAmt}
                    onChange={e => {
                      setField(pid, 'customAmt', e.target.value);
                      if (proposalId) {
                        const n = parseFloat(e.target.value.replace(/,/g, '')) || 0;
                        setPreviewState(proposalId, { amount: n, source: 'quote', billedAmount });
                      }
                    }}
                    className="w-full pl-8 pr-3 py-2 text-body rounded-lg border border-border/60 bg-background focus:outline-none focus:ring-2 focus:ring-ring/30" />
                </div>
              )}
            </div>
          </div>

        </div>
      </div>
      {/* Pinned CTA */}
      <div className="shrink-0 px-4 pb-4 pt-2 border-t border-border/40 bg-muted/5">
        <Button
          className="w-full gap-1.5"
          disabled={!partyLinked || !quoteSnapshot}
          onClick={() => {
            if (!proposalId || !partyLinked || !quoteSnapshot) return;
            const amt = invoiceAmtForMode();
            const seq = (_invoiceHistory.get(proposalId)?.length ?? 0) + 1;
            const newInvoiceNo = `ACM${proposalId.replace('PRO-', '').replace(/-/g, '')}-${String(seq).padStart(2, '0')}`;
            pushInvoice(proposalId, {
              invoiceNo: newInvoiceNo,
              raisedAt: new Date().toISOString(),
              amount: amt,
              source: 'quote',
              status: 'PENDING',
            });
            if (amt > 0) addRaisedInvoice(proposalId, amt);
            setSelectedInvoiceNo(newInvoiceNo);
            setPanel('history');
          }}
        >
          <FileText className="size-3.5" />
          Raise Proforma Invoice
        </Button>
      </div>
      </>)}

      {/* ── History panel ────────────────────────────────────────────────── */}
      {panel === 'history' && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          {history.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-16 text-center px-4">
              <Clock className="size-5 text-muted-foreground/30" />
              <p className="text-body font-medium text-muted-foreground">No invoices raised yet</p>
              <p className="text-body-sm text-muted-foreground/60">Invoices you raise will appear here.</p>
              <button
                onClick={() => setPanel('create')}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border text-body-sm font-medium text-foreground bg-background hover:bg-muted/40 transition-colors"
              >
                Create invoice →
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-0.5 p-2">
              {history.map((inv) => {
                const isSelected = inv.invoiceNo === selectedInvoiceNo;
                return (
                  <button
                    key={inv.invoiceNo}
                    type="button"
                    onClick={() => setSelectedInvoiceNo(inv.invoiceNo)}
                    className={cn(
                      'w-full text-left flex items-start justify-between gap-3 px-3 py-2.5 rounded-lg transition-colors',
                      isSelected
                        ? 'bg-muted text-foreground'
                        : 'text-foreground hover:bg-muted/50',
                    )}
                  >
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <p className="text-body-sm font-mono font-semibold text-foreground">{inv.invoiceNo}</p>
                        <span className={cn(
                          'text-caption-sm font-medium px-1.5 py-0.5 rounded-full border',
                          inv.status === 'PAID'    ? 'bg-success-subtle text-success-emphasis border-success-border' :
                          inv.status === 'PARTIAL' ? 'bg-warning-subtle text-warning-emphasis border-warning-border' :
                                                    'bg-muted/50 text-muted-foreground border-border/40',
                        )}>{inv.status}</span>
                      </div>
                      <p className="text-caption-sm text-muted-foreground">
                        {new Date(inv.raisedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                        {' · '}{inv.source === 'census' ? 'Census price' : 'Quote price'}
                      </p>
                    </div>
                    <span className="text-body font-semibold tabular-nums text-foreground shrink-0">{fmtCr(inv.amount)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
