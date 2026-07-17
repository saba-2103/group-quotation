'use client';

import { useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft, EllipsisVertical, FileCheck2, Calendar, User,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from '@/components/ui/dropdown-menu';

// ─── Types ─────────────────────────────────────────────────────────────────────

type IssuanceStatus = 'PENDING' | 'IN_PROGRESS' | 'ISSUED' | 'REJECTED';

interface IssuanceDetail {
  id: string;
  policyNo: string;
  client: string;
  lob: string;
  proposalId: string;
  rfqId: string;
  status: IssuanceStatus;
  premium: number;
  inceptionDate: string;
  assignedTo: string;
  createdAt: string;
}

// ─── Mock data ──────────────────────────────────────────────────────────────────

const MOCK_DETAIL: Record<string, IssuanceDetail> = {
  'ISS-2026-0089': {
    id: 'ISS-2026-0089',
    policyNo: 'GTL-NV-2026-4521',
    client: 'Navratna Steel Works Ltd',
    lob: 'GTL',
    proposalId: 'PRO-2026-0089',
    rfqId: 'RFQ-D010',
    status: 'ISSUED',
    premium: 12450000,
    inceptionDate: '2026-07-04T10:00:00Z',
    assignedTo: 'Anjali Sinha',
    createdAt: '2026-07-04T10:00:00Z',
  },
};

// ─── Tabs ──────────────────────────────────────────────────────────────────────

type TabKey = 'policy' | 'members';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'policy',  label: 'Policy Details' },
  { key: 'members', label: 'Members' },
];

const VALID_TABS = new Set<string>(TABS.map((t) => t.key));

// ─── Helpers ───────────────────────────────────────────────────────────────────

function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ─── Status chip ────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<IssuanceStatus, { label: string; cls: string }> = {
  PENDING:     { label: 'Pending',     cls: 'bg-muted text-muted-foreground border-border/40' },
  IN_PROGRESS: { label: 'In Progress', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  ISSUED:      { label: 'Issued',      cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  REJECTED:    { label: 'Rejected',    cls: 'bg-red-50 text-red-700 border-red-200' },
};

function StatusChip({ status }: { status: IssuanceStatus }) {
  const { label, cls } = STATUS_CONFIG[status];
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium', cls)}>
      <FileCheck2 className="size-3 shrink-0" />
      {label}
    </span>
  );
}

// ─── Empty tab placeholder ─────────────────────────────────────────────────────

function EmptyTab({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full min-h-[40vh] gap-2 text-center">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <p className="text-xs text-muted-foreground">Content coming soon.</p>
    </div>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function IssuanceDetailPage() {
  const { issuanceId } = useParams<{ issuanceId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get('tab') ?? '';
  const activeTab: TabKey = VALID_TABS.has(tabParam) ? (tabParam as TabKey) : 'policy';

  function setTab(tab: TabKey) {
    const p = new URLSearchParams(searchParams.toString());
    p.set('tab', tab);
    router.replace(`?${p.toString()}`, { scroll: false });
  }

  const [, setDropdownOpen] = useState(false);

  const record = MOCK_DETAIL[issuanceId];

  if (!record) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3 text-center">
        <p className="text-sm font-medium text-foreground">Issuance record not found</p>
        <Button variant="outline" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="size-3.5 mr-1.5" /> Back
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="bg-background shrink-0">

        {/* Title block */}
        <div className="flex items-start gap-2 px-4 py-3">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {record.client}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              <span className="font-mono font-semibold text-primary">{record.policyNo}</span>
              {record.lob && <>{' · '}{record.lob}</>}
              {record.proposalId && (
                <>{' · '}Proposal{' '}
                  <button
                    className="font-medium text-foreground underline underline-offset-2 hover:text-primary transition-colors"
                    onClick={() => router.push(`/policy/proposals/${record.proposalId}`)}
                  >
                    {record.proposalId}
                  </button>
                </>
              )}
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <StatusChip status={record.status} />
            <span className="text-sm font-semibold text-foreground tabular-nums">
              {fmtINR(record.premium)}
            </span>
            <DropdownMenu onOpenChange={setDropdownOpen}>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="size-9 shrink-0 shadow-sm">
                  <EllipsisVertical className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem className="text-xs">View audit log</DropdownMenuItem>
                <DropdownMenuItem
                  className="text-xs"
                  onClick={() => router.push(`/policy/proposals/${record.proposalId}`)}
                >
                  Open proposal
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Meta row */}
        <div className="flex items-center justify-between px-4 pb-3 gap-4 border-b border-border/40">
          <div className="flex items-center gap-2">
            {record.assignedTo && (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                <User className="size-2.5 text-muted-foreground" />
                <span className="text-muted-foreground">Assigned</span>
                <span className="font-medium text-foreground">{record.assignedTo}</span>
              </span>
            )}
            {record.rfqId && (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-border/40">
                <span className="text-muted-foreground">RFQ</span>
                <span className="font-medium text-foreground">{record.rfqId}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Calendar className="size-3 text-muted-foreground shrink-0" />
            <span className="text-[10px] text-muted-foreground">Inception</span>
            <span className="text-[10px] font-medium text-foreground">{fmtDate(record.inceptionDate)}</span>
          </div>
        </div>
      </div>

      {/* ── Tab bar + content ───────────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">

        {/* Tab bar */}
        <div className="shrink-0 px-4 pt-3 pb-2 border-b border-border/40">
          <div className="flex items-center gap-1 bg-muted rounded-lg p-1">
            {TABS.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={cn(
                  'px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-all',
                  activeTab === key
                    ? 'bg-background shadow-sm text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
          {activeTab === 'policy'  && <EmptyTab label="Policy Details" />}
          {activeTab === 'members' && <EmptyTab label="Members" />}
        </div>
      </div>
    </div>
  );
}
