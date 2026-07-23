'use client';

import { Download, AlertTriangle, Building, FileText, Users, CheckCircle2, IndianRupee, Clock, ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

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

// ─── Invoice Tab ──────────────────────────────────────────────────────────────
// Styled to match quote-letter/page.tsx document design.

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
  inceptionDate?: string;
  mph?: MphSummary;
  van?: VanSummary;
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

export function InvoicePreview({ proposalId, employerName, premium, inceptionDate, mph, van }: InvoiceTabProps) {
  const today     = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const invoiceNo = `ACM${proposalId.replace('PRO-', '').replace(/-/g, '')}`;
  const amounts   = premium ? deriveAmounts(premium) : null;
  const cc        = 'px-3 py-2 border border-gray-200 text-body';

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

      {/* Paper */}
      <div style={{ maxWidth: 560, margin: '20px auto', padding: '28px', background: 'white', borderRadius: 4, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', lineHeight: 1.5, fontSize: 12 }}>

        {/* Header */}
        <div className="flex items-start justify-between mb-8 pb-6 border-b border-gray-200">
          <div>
            <p className="text-heading-sm font-black">ACME Insurance Co. Ltd.</p>
            <p className="text-body-sm text-gray-500 mt-0.5">Unit 12B, 12th Floor, One BKC, Bandra Kurla Complex, Bandra East, Mumbai – 400 051</p>
            <p className="text-body-sm text-gray-500">GSTIN: 27AAAAI1234F1Z5 · IRDAI Reg. No. 142</p>
          </div>
          <div className="text-right">
            <p className="text-body-sm text-gray-500">Invoice No.</p>
            <p className="text-body font-semibold">{invoiceNo}</p>
            <p className="text-body-sm text-gray-500 mt-1">Date of Issue</p>
            <p className="text-body font-semibold">{today}</p>
          </div>
        </div>

        {/* Document title */}
        <p className="font-bold text-body mb-4">PROFORMA INVOICE</p>

        {/* Bill To */}
        <div className="mb-5">
          <p className="font-semibold text-body">To,</p>
          <p className="text-body font-semibold">{mph?.companyName ?? employerName}</p>
          {mph?.registeredAddress && (
            <p className="text-body-sm text-gray-500 whitespace-pre-line">{mph.registeredAddress}</p>
          )}
          {mph?.gstin && <p className="text-body">GST IN: {mph.gstin}</p>}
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
              <td className={`${cc} text-right tabular-nums`}>{amounts ? fmtINR(amounts.basePremium) : '—'}</td>
            </tr>
            <tr>
              <td className={cc}>GST @ 18%</td>
              <td className={`${cc} text-right tabular-nums`}>{amounts ? fmtINR(amounts.gst) : '—'}</td>
            </tr>
            <tr>
              <td className={cc}>Total Premium (A)</td>
              <td className={`${cc} text-right tabular-nums`}>{amounts ? fmtINR(amounts.totalPremium) : '—'}</td>
            </tr>
            <tr>
              <td className={cc}>CD Replenishment (B)</td>
              <td className={`${cc} text-right tabular-nums`}>{amounts ? fmtINR(amounts.cdReplenish) : '—'}</td>
            </tr>
            <tr style={{ background: '#f0fdf4', fontWeight: 700 }}>
              <td className={`${cc} font-bold`}>Total Invoice Amount (A+B)</td>
              <td className={`${cc} text-right tabular-nums font-bold`}>{amounts ? fmtINR(amounts.totalInclGst) : '—'}</td>
            </tr>
          </tbody>
        </table>
        <p className="text-body-sm text-gray-500 mb-6">
          Place of Supply: Maharashtra · Policy Inception: {fmtDate(inceptionDate)} · HSN / SAC:{' '}
          <span className="font-semibold text-gray-800">997132</span>
        </p>

        {/* Payment / Bank Details */}
        <p className="font-semibold text-body mb-1">Payment Details</p>
        {van ? (
          <div className="text-body text-gray-600 mb-6 space-y-0.5">
            <p><span className="text-gray-900 font-medium">Account Holder:</span> {van.primary.accountName}</p>
            <p><span className="text-gray-900 font-medium">Bank Name:</span> {van.primary.bankName}</p>
            <p><span className="text-gray-900 font-medium">Account No.:</span> {van.primary.virtualAccountNo ?? '—'}</p>
            <p><span className="text-gray-900 font-medium">IFSC Code:</span> {van.primary.ifsc ?? '—'}</p>
          </div>
        ) : (
          <p className="text-body text-gray-400 italic mb-6">Bank details not available.</p>
        )}

        {/* Signatory */}
        <div className="pt-6 border-t border-gray-200">
          <p className="text-body font-medium">For ACME Insurance Co. Ltd.</p>
          <div className="mt-8 mb-2 border-b border-gray-400 w-48" />
          <p className="text-body font-semibold">Authorised Signatory</p>
          <p className="text-body text-gray-500">Group Business Division</p>
          <p className="text-body text-gray-500 mt-0.5">Date: {today}</p>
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
  onGoToParties,
  onGoToCensus,
}: InvoiceEditingColProps) {
  const [amountMode, setAmountMode] = useState<'full' | 'remaining' | 'custom'>('full');
  const [customAmt, setCustomAmt] = useState('');
  const [source, setSource] = useState<'quote' | 'census'>(census && census.priced > 0 ? 'census' : 'quote');
  const [panel, setPanel] = useState<'create' | 'history'>('create');
  const history = useInvoiceHistory(proposalId);

  const censusDone   = census && census.priced > 0;
  const fullAmt      = billedAmount ?? quoteSnapshot?.quotedPremium ?? 0;
  const paidAmt      = receivedAmount ?? 0;
  const remaining    = Math.max(0, fullAmt - paidAmt);

  function fmtCr(n: number) {
    if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
    if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
    return `₹${n.toLocaleString('en-IN')}`;
  }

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
      {/* Scrollable cards */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-2">
        <div className="flex flex-col gap-4">

        {/* ── Party not linked ──────────────────────────────────────────── */}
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

        {/* ── Invoice source ───────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'quote' as const,  label: 'Quote Price',  sub: 'From handoff snapshot', Icon: FileText },
              { key: 'census' as const, label: 'Census Price', sub: 'Post-census pricing',   Icon: Users   },
            ].map(({ key, label, sub, Icon }) => (
              <button
                key={key}
                onClick={() => setSource(key)}
                className={cn(
                  'flex flex-col gap-1 p-3 rounded-lg border text-left transition-colors',
                  source === key
                    ? 'border-blue-300 bg-info-subtle/60'
                    : 'border-border/40 bg-muted/10 hover:bg-muted/30',
                )}
              >
                <div className="flex items-center gap-1.5">
                  <Icon className="size-3.5 text-muted-foreground" />
                  <span className="text-body-sm font-semibold text-foreground">{label}</span>
                  {source === key && <CheckCircle2 className="size-3 text-blue-500 ml-auto" />}
                </div>
                <p className="text-caption-sm text-muted-foreground">{sub}</p>
              </button>
            ))}
          </div>

        {/* ── Source data summary ──────────────────────────────────────── */}        {source === 'census' && !censusDone && (
          <div className="rounded-xl border border-warning-border bg-warning-subtle/60 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-body font-semibold text-amber-900">Census not yet priced</p>
              <p className="text-body-sm text-amber-800/80 mt-0.5">Upload and price the member census before raising a census-based invoice.</p>
              <Button variant="outline" size="sm" className="mt-2.5 gap-1.5 text-amber-800 border-amber-300 hover:bg-amber-100" onClick={onGoToCensus}>
                <Users className="size-3.5" /> Go to Census
              </Button>
            </div>
          </div>
        )}        {source === 'quote' && quoteSnapshot && (
          <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
            <div className="px-4 py-3 border-b border-border/20 bg-muted/20">
              <p className="text-body-sm font-semibold text-muted-foreground uppercase tracking-wide">Quote Data</p>
              <p className="text-caption-sm font-mono text-muted-foreground/60 mt-0.5">{quoteSnapshot.quoteId} · {quoteSnapshot.quoteVersionId}</p>
            </div>
            <div className="divide-y divide-border/20">
              <div className="flex items-center justify-between px-4 py-2.5 text-body-sm">
                <span className="text-muted-foreground">Estimated Lives</span>
                <span className="font-semibold tabular-nums">{quoteSnapshot.quotedLives?.toLocaleString('en-IN') ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5 text-body-sm">
                <span className="text-muted-foreground">Quoted Premium</span>
                <span className="font-semibold tabular-nums">{quoteSnapshot.quotedPremium ? fmtCr(quoteSnapshot.quotedPremium) : '—'}</span>
              </div>
            </div>
          </div>
        )}

        {source === 'census' && census && (
          <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
            <div className="px-4 py-3 border-b border-border/20 bg-muted/20">
              <p className="text-body-sm font-semibold text-muted-foreground uppercase tracking-wide">Census Data</p>
            </div>
            <div className="divide-y divide-border/20">
              <div className="flex items-center justify-between px-4 py-2.5 text-body-sm">
                <span className="text-muted-foreground">Lives (priced)</span>
                <span className="font-semibold tabular-nums">{census.priced.toLocaleString('en-IN')} / {census.total.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5 text-body-sm">
                <span className="text-muted-foreground">Priced Premium</span>
                <span className="font-semibold tabular-nums">{billedAmount ? fmtCr(billedAmount) : '—'}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5 text-body-sm">
                <span className="text-muted-foreground">To be collected</span>
                <span className={cn('font-semibold tabular-nums', paidAmt >= fullAmt ? 'text-emerald-600' : 'text-amber-600')}>
                  {fmtCr(paidAmt)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ── Amount to invoice ────────────────────────────────────────── */}
        <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
          <div className="px-4 py-3 border-b border-border/20 bg-muted/20">
            <p className="text-body-sm font-semibold text-muted-foreground uppercase tracking-wide">Invoice Amount</p>
          </div>
          <div className="p-3 flex flex-col gap-1.5">
            {source === 'quote' ? (
              /* Quote source — single fixed option */
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-blue-300 bg-info-subtle/60 cursor-pointer">
                <input type="radio" name="amountMode" checked readOnly className="accent-blue-600" />
                <span className="flex-1 text-body-sm font-medium text-foreground">Quote Price</span>
                <span className="text-body-sm tabular-nums text-muted-foreground">
                  {quoteSnapshot?.quotedPremium ? fmtCr(quoteSnapshot.quotedPremium) : '—'}
                </span>
              </label>
            ) : (
              /* Census source — three options */
              <>
                {[
                  { key: 'full' as const,      label: 'Final GWP',        amount: fmtCr(fullAmt) },
                  { key: 'remaining' as const, label: 'To be Collected',  amount: remaining > 0 ? fmtCr(remaining) : 'Fully paid' },
                  { key: 'custom' as const,    label: 'Custom Amount',    amount: null },
                ].map(({ key, label, amount }) => (
                  <label key={key} className={cn(
                    'flex items-center gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors',
                    amountMode === key ? 'border-blue-300 bg-info-subtle/60' : 'border-border/40 hover:bg-muted/30',
                  )}>
                    <input type="radio" name="amountMode" checked={amountMode === key} onChange={() => setAmountMode(key)} className="accent-blue-600" />
                    <span className="flex-1 text-body-sm font-medium text-foreground">{label}</span>
                    {amount && <span className="text-body-sm tabular-nums text-muted-foreground">{amount}</span>}
                  </label>
                ))}
              </>
            )}
            {amountMode === 'custom' && (
              <div className="relative mt-1">
                <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  placeholder="Enter amount"
                  value={customAmt}
                  onChange={(e) => setCustomAmt(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-body rounded-lg border border-border/60 bg-background focus:outline-none focus:ring-2 focus:ring-ring/30"
                />
              </div>
            )}
          </div>
        </div>

        {/* ── Raise invoice CTA ─────────────────────────────────────────── */}
        </div>
      </div>
      {/* Pinned CTA */}
      <div className="shrink-0 px-4 pb-4 pt-2 border-t border-border/40 bg-muted/5">
        <Button
          className="w-full gap-1.5"
          disabled={!partyLinked || !quoteSnapshot}
          onClick={() => {
            if (!proposalId || !partyLinked || !quoteSnapshot) return;
            const invoiceAmt = amountMode === 'remaining' ? remaining
              : amountMode === 'custom' ? (parseFloat(customAmt.replace(/,/g, '')) || 0)
              : fullAmt;
            const seq = (_invoiceHistory.get(proposalId)?.length ?? 0) + 1;
            pushInvoice(proposalId, {
              invoiceNo: `ACM${proposalId.replace('PRO-', '').replace(/-/g, '')}-${String(seq).padStart(2, '0')}`,
              raisedAt: new Date().toISOString(),
              amount: invoiceAmt,
              source,
              status: 'PENDING',
            });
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
                className="mt-1 text-body-sm font-medium text-primary hover:underline"
              >
                Create invoice →
              </button>
            </div>
          ) : (
            <div className="divide-y divide-border/20">
              {history.map((inv) => (
                <div key={inv.invoiceNo} className="px-4 py-3.5 flex items-start justify-between gap-3 hover:bg-muted/20 transition-colors">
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
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-body font-semibold tabular-nums text-foreground">{fmtCr(inv.amount)}</span>
                    <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-muted-foreground">
                      <Download className="size-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
