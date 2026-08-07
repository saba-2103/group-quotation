'use client';

// Shared census member roster.
//
// Extracted from the proposals Census tab so the quotes census wizard's Repair step can use
// the same table — same columns, same lane chips, same inline repair input — instead of a
// separate stack of one-issue-per-block tables. Lane-specific column layouts live here so
// both flows stay in step when either changes.

import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronRight, Minus } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

export type MemberRoute =
  | 'RESOLVED' | 'RESOLVED_AT_BASE' | 'REPAIR'
  | 'IN_ASSESSMENT' | 'REJECTED' | 'FAILED' | 'PENDING';

export type ExcessStatus =
  | 'AUTO_BOUND' | 'REVIEW_EXCESS' | 'EXCESS_BOUND' | 'REJECTED_EXCESS';

export type UwDisposition =
  | 'APPROVED' | 'APPROVED_WITH_LOADING' | 'APPROVED_WITH_EXCLUSION'
  | 'DECLINED'  | 'COUNTER_OFFER'        | 'POSTPONED';

export type UwTrigger = 'ABOVE_LIMIT' | 'MEDICAL_AGE' | 'SUM_INSURED' | 'OCCUPATION' |
  'DECLARED_CONDITION' | 'ELIGIBILITY_BREACH';

export type AuthorityBand = 'L1' | 'L2' | 'MANAGER' | 'REINSURANCE_REFERRAL';

export type LaneFilter = 'all' | 'pricing' | 'repair' | 'review';

export interface CensusMember {
  memberRef: string; name: string; age: number;
  gender: 'M' | 'F' | 'OTHER';
  planCode: string; planLabel: string;
  classification: 'STP' | 'NSTP';
  premium?: number | null;
  route: MemberRoute;
  openItemsCount: number;
  /** Cover-level excess status — never conflate with member route */
  excessStatus?: ExcessStatus;
  /** UW assessment disposition (seeded from API or live from store) */
  uwDisposition?: UwDisposition;
  triggers?: UwTrigger[]; authorityBand?: AuthorityBand;
  coverUnderReview?: number; caseOpenedAt?: string;
  blockingDependency?: 'MEDICAL_EVIDENCE' | 'ADDITIONAL_INFO' | null;
  df_requirementId?: string; df_fieldName?: string;
  df_reason?: 'MISSING' | 'MALFORMED' | 'OUT_OF_RANGE';
  df_blocks?: 'PRICING' | 'CLASSIFICATION' | 'BOTH';
  df_currentValue?: string; df_repairRoundsUsed?: number; df_repairRoundsMax?: number;
}

export type InlineRepairValidation = { ok: true } | { ok: false; message: string };

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function fmtINR(n: number): string {
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)}Cr`;
  if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function isValidCalendarDate(day: number, month: number, year: number): boolean {
  if (year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

/** Field-aware validation for the inline repair input, keyed off the field's name. */
export function validateInlineRepairValue(fieldName: string | undefined, rawValue: string): InlineRepairValidation {
  const value = rawValue.trim();
  if (!value) return { ok: false, message: 'Value is required.' };

  const field = (fieldName ?? '').toLowerCase();

  if (field.includes('date') || field.includes('dob') || field.includes('birth')) {
    const ymd = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (ymd) {
      const year = Number(ymd[1]);
      const month = Number(ymd[2]);
      const day = Number(ymd[3]);
      return isValidCalendarDate(day, month, year)
        ? { ok: true }
        : { ok: false, message: 'Invalid date. Use a real calendar date.' };
    }
    const dmy = value.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})$/);
    if (dmy) {
      const day = Number(dmy[1]);
      const month = Number(dmy[2]);
      const yearRaw = Number(dmy[3]);
      const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
      return isValidCalendarDate(day, month, year)
        ? { ok: true }
        : { ok: false, message: 'Invalid date. Use DD/MM/YYYY or YYYY-MM-DD.' };
    }
    return { ok: false, message: 'Use DD/MM/YYYY or YYYY-MM-DD.' };
  }

  if (
    field.includes('salary') || field.includes('amount') || field.includes('sum')
    || field.includes('premium') || field.includes('cover')
  ) {
    return /^₹?\s?\d[\d,]*(\.\d{1,2})?$/.test(value)
      ? { ok: true }
      : { ok: false, message: 'Enter a numeric amount (e.g. 5000000 or ₹50,00,000).' };
  }

  if (field.includes('email')) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
      ? { ok: true }
      : { ok: false, message: 'Enter a valid email format.' };
  }

  if (field.includes('mobile') || field.includes('phone') || field.includes('contact')) {
    return /^\+?\d{10,15}$/.test(value.replace(/[\s()-]/g, ''))
      ? { ok: true }
      : { ok: false, message: 'Enter a valid phone number format.' };
  }

  if (field.includes('gender')) {
    return /^(M|F|O|MALE|FEMALE|OTHER)$/i.test(value)
      ? { ok: true }
      : { ok: false, message: 'Use M, F, O, Male, Female, or Other.' };
  }

  if (field.includes('id') || field.includes('code') || field.includes('plan') || field.includes('occupation')) {
    return /^[A-Za-z0-9_\-/. ]{2,}$/.test(value)
      ? { ok: true }
      : { ok: false, message: 'Use letters/numbers and common separators only.' };
  }

  return { ok: true };
}

// ─── Chips ────────────────────────────────────────────────────────────────────

type ChipCfg = { label: string; cls: string };

const ROUTE_CFG: Record<MemberRoute, ChipCfg> = {
  RESOLVED:         { label: 'Resolved',      cls: 'bg-success-subtle text-success-emphasis border-success-border'        },
  RESOLVED_AT_BASE: { label: 'At Base',        cls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border'          },
  REPAIR:           { label: 'Repair',         cls: 'bg-warning-subtle text-warning-emphasis border-warning-border'       },
  IN_ASSESSMENT:    { label: 'In Assessment',  cls: 'bg-info-subtle text-info-emphasis border-info-border'          },
  REJECTED:         { label: 'Rejected',       cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'             },
  FAILED:           { label: 'Failed',         cls: 'bg-rose-100 text-rose-800 border-rose-300'         },
  PENDING:          { label: 'Pending',        cls: 'bg-muted text-muted-foreground border-border/60'   },
};

const EXCESS_STATUS_CFG: Record<ExcessStatus, ChipCfg> = {
  AUTO_BOUND:      { label: 'Auto-bound',      cls: 'bg-success-subtle text-success-emphasis border-success-border'       },
  REVIEW_EXCESS:   { label: 'Review excess',   cls: 'bg-info-subtle text-info-emphasis border-info-border'          },
  EXCESS_BOUND:    { label: 'Excess bound',    cls: 'bg-accent-2-subtle text-accent-2-emphasis border-accent-2-border'          },
  REJECTED_EXCESS: { label: 'Rejected excess', cls: 'bg-destructive-subtle text-destructive-emphasis border-destructive-border'             },
};

export function RouteChip({ route }: { route: MemberRoute }) {
  const { label, cls } = ROUTE_CFG[route];
  return <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium whitespace-nowrap', cls)}>{label}</span>;
}
export function ClassificationChip({ cls: c }: { cls: 'STP' | 'NSTP' }) {
  return (
    <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-bold tracking-wide',
      c === 'STP' ? 'bg-success-subtle text-success-emphasis border-success-border' : 'bg-warning-subtle text-warning-emphasis border-warning-border')}>
      {c}
    </span>
  );
}
export function ExcessStatusChip({ status }: { status: ExcessStatus }) {
  const { label, cls } = EXCESS_STATUS_CFG[status];
  return <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium whitespace-nowrap', cls)}>{label}</span>;
}
export function OpenItemsBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-100 text-destructive-emphasis text-caption-sm font-semibold border border-destructive-border">
      {count}
    </span>
  );
}

// ─── Roster ───────────────────────────────────────────────────────────────────

export function VirtualizedRoster({
  members,
  totalRosterSize,
  proposalId,
  isLoading,
  laneFilter = 'all',
  inlineRepairEdits,
  inlineRepairErrors,
  onInlineRepairEdit,
  onInlineRepairSubmit,
}: {
  members: CensusMember[]; totalRosterSize: number;
  proposalId?: string; isLoading?: boolean;
  laneFilter?: LaneFilter;
  inlineRepairEdits?: Record<string, string>;
  inlineRepairErrors?: Record<string, string>;
  onInlineRepairEdit?: (memberRef: string, value: string) => void;
  onInlineRepairSubmit?: (member: CensusMember) => void;
}) {
  const router    = useRouter();
  const parentRef = useRef<HTMLDivElement>(null);
  const ROW_H     = 44;

  const virtualizer = useVirtualizer({
    count: members.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_H,
    overscan: 15,
  });

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <div className="flex items-center gap-0 bg-muted/40 border-b border-border/30 px-1 py-2.5">
          {['Ref','Name / Identity','Plan','Class','Route','Excess','Premium','Open'].map(h => (
            <span key={h} className={cn('px-2 text-caption-sm font-semibold text-muted-foreground',
              h === 'Name / Identity' ? 'flex-1' : h === 'Premium' ? 'w-20 text-right' :
              h === 'Open' ? 'w-16 text-center' : 'w-24 shrink-0')}>{h}</span>
          ))}
        </div>
        {Array.from({ length: 8 }).map((_,i) => (
          <div key={i} className="flex items-center gap-0 px-1 py-2.5 border-b border-border/10">
            <Skeleton className="h-3 w-20 mx-2 shrink-0" />
            <div className="flex-1 px-2 space-y-1"><Skeleton className="h-3 w-32" /><Skeleton className="h-2.5 w-20" /></div>
            <Skeleton className="h-3 w-20 mx-2 shrink-0" />
            <Skeleton className="h-5 w-10 mx-2 shrink-0" />
            <Skeleton className="h-5 w-20 mx-2 shrink-0" />
            <Skeleton className="h-5 w-20 mx-2 shrink-0" />
            <Skeleton className="h-3 w-16 mx-2 shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  const HEADER_H = 40;
  const TABLE_VIEWPORT_H = 8 * ROW_H + HEADER_H;
  const isPricingLane      = laneFilter === 'pricing';
  const isRepairLane       = laneFilter === 'repair';
  const isReviewLane       = laneFilter === 'review';
  const useReferenceLayout = isPricingLane || isRepairLane || isReviewLane;

  return (
    <div className="rounded-2xl border border-border/40 bg-background overflow-hidden flex flex-col shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
      {/* Single container handles both x and y scroll — header is sticky inside it */}
      <div ref={parentRef} className="overflow-x-auto overflow-y-auto"
        style={{ height: TABLE_VIEWPORT_H, minHeight: TABLE_VIEWPORT_H, maxHeight: TABLE_VIEWPORT_H }}>
        {/* Sticky header */}
        <div className="sticky top-0 z-10 flex items-center gap-0 bg-muted border-b border-border/40 text-caption font-medium uppercase tracking-wider text-muted-foreground min-w-max">
          {useReferenceLayout ? (
            <>
              <div className="px-3 py-2.5 flex-1 min-w-[150px] sticky left-0 z-20 bg-muted">Member</div>
              <div className="px-3 py-2.5 w-16 shrink-0">Rel</div>
              <div className="px-3 py-2.5 w-12 shrink-0">Age</div>
              <div className="px-3 py-2.5 w-20 shrink-0">Plan</div>
              <div className="px-3 py-2.5 w-20 shrink-0 text-right">SI</div>
              <div className="px-3 py-2.5 w-20 shrink-0 text-right">Rate /1000</div>
              <div className="px-3 py-2.5 w-20 shrink-0 text-right">Premium</div>
              <div className="px-3 py-2.5 w-36 shrink-0">Lane / STP</div>
              <div className="px-3 py-2.5 w-24 shrink-0 text-right">Action</div>
            </>
          ) : (
            <>
              <div className="px-3 py-2.5 flex-1 min-w-[100px]">Name / Identity</div>
              <div className="px-3 py-2.5 w-16 shrink-0">Plan</div>
              <div className="px-3 py-2.5 w-12 shrink-0 text-center">Class</div>
              <div className="px-3 py-2.5 w-28 shrink-0">Route</div>
              <div className="px-3 py-2.5 w-28 shrink-0">Excess</div>
              <div className="px-3 py-2.5 w-20 shrink-0 text-right">Premium</div>
              <div className="px-3 py-2.5 w-28 shrink-0 text-center">Open</div>
              <div className="w-6 shrink-0" />
            </>
          )}
        </div>
        {/* Virtual rows / empty state */}
        {members.length === 0 ? (
          <div
            className="flex items-center justify-center text-center text-body-sm text-muted-foreground"
            style={{ height: TABLE_VIEWPORT_H - HEADER_H }}
          >
            No members available in this lane.
          </div>
        ) : (
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map(vRow => {
            const m = members[vRow.index];
            const mAny = m as CensusMember & { relation?: string; relationship?: string; requestedCover?: number };
            const relation = mAny.relation ?? mAny.relationship ?? '-';
            const siValue = m.coverUnderReview ?? mAny.requestedCover ?? null;
            const ratePerThousand = (m.premium != null && siValue && siValue > 0)
              ? Number(((m.premium * 1000) / siValue).toFixed(1))
              : null;
            return (
              <div key={vRow.key} data-index={vRow.index} ref={virtualizer.measureElement}
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${vRow.start}px)` }}
                className="group relative flex items-center gap-0 border-b border-border/40 last:border-b-0 bg-background hover:bg-[#f9f9fa] cursor-pointer transition-colors"
                onClick={() => proposalId && router.push(`/policy/proposals/${proposalId}/members/${m.memberRef}?from=census`)}>
                {isPricingLane ? (
                  <>
                    <div className="px-3 py-2 flex-1 min-w-[150px] min-w-0 sticky left-0 z-10 bg-background group-hover:bg-[#f9f9fa] transition-colors">
                      <p className="text-body-sm font-medium text-foreground truncate">{m.name}</p>
                      <p className="text-caption-sm text-muted-foreground">{m.memberRef}</p>
                    </div>
                    <div className="px-3 py-2 w-16 shrink-0 text-body-sm text-foreground">{relation}</div>
                    <div className="px-3 py-2 w-12 shrink-0 text-body-sm text-foreground">{m.age}</div>
                    <div className="px-3 py-2 w-20 shrink-0 text-body-sm font-semibold text-foreground uppercase tracking-wide">{m.planCode}</div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {siValue != null ? fmtINR(siValue) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {ratePerThousand != null ? ratePerThousand.toFixed(1) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm font-medium text-foreground">
                      {m.premium != null ? fmtINR(m.premium) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-36 shrink-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-medium bg-success-subtle text-success-emphasis border-success-border">Pricing</span>
                        <ClassificationChip cls={m.classification} />
                      </div>
                    </div>
                    <div className="px-3 py-2 w-24 shrink-0 text-right" />
                  </>
                ) : isReviewLane ? (
                  <>
                    <div className="px-3 py-2 flex-1 min-w-[150px] min-w-0 sticky left-0 z-10 bg-background group-hover:bg-[#f9f9fa] transition-colors">
                      <p className="text-body-sm font-medium text-foreground truncate">{m.name}</p>
                      <p className="text-caption-sm text-muted-foreground">{m.memberRef}</p>
                    </div>
                    <div className="px-3 py-2 w-16 shrink-0 text-body-sm text-foreground">{relation}</div>
                    <div className="px-3 py-2 w-12 shrink-0 text-body-sm text-foreground">{m.age}</div>
                    <div className="px-3 py-2 w-20 shrink-0 text-body-sm font-semibold text-foreground uppercase tracking-wide">{m.planCode}</div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {siValue != null ? fmtINR(siValue) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {ratePerThousand != null ? ratePerThousand.toFixed(1) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm font-medium text-foreground">
                      {m.premium != null ? fmtINR(m.premium) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-36 shrink-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-bold tracking-wide bg-info-subtle text-info-foreground border-info-border">REVIEW</span>
                        <span className="text-caption-sm text-muted-foreground">
                          {m.df_blocks === 'CLASSIFICATION' ? 'Age above limit'
                            : (m.df_blocks === 'PRICING' || m.df_blocks === 'BOTH') ? 'SA above plan max'
                            : m.df_reason === 'OUT_OF_RANGE' ? 'Out of range'
                            : m.df_fieldName ?? ''}
                        </span>
                        <span className="text-caption-sm font-semibold text-muted-foreground">
                          {m.df_blocks === 'CLASSIFICATION' ? '→ UW' : '→ EXCEPTION'}
                        </span>
                      </div>
                    </div>
                    <div className="px-3 py-2 w-24 shrink-0 text-right" />
                  </>
                ) : isRepairLane ? (
                  <>
                    <div className="px-3 py-2 flex-1 min-w-[150px] min-w-0 sticky left-0 z-10 bg-background group-hover:bg-[#f9f9fa] transition-colors">
                      <p className="text-body-sm font-medium text-foreground truncate">{m.name || <span className="italic text-muted-foreground">— missing —</span>}</p>
                      <p className="text-caption-sm text-muted-foreground">{m.memberRef}</p>
                    </div>
                    <div className="px-3 py-2 w-16 shrink-0 text-body-sm text-foreground">{relation}</div>
                    <div className="px-3 py-2 w-12 shrink-0 text-body-sm text-foreground">
                      {m.age ?? <Minus className="size-3 text-muted-foreground/50" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-body-sm font-semibold text-foreground uppercase tracking-wide">{m.planCode}</div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {siValue != null
                        ? fmtINR(siValue)
                        : <span className="text-warning-foreground font-medium text-caption-sm">missing</span>}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm text-foreground">
                      {ratePerThousand != null ? ratePerThousand.toFixed(1) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm font-medium text-foreground">
                      {m.premium != null ? fmtINR(m.premium) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-36 shrink-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-caption-sm font-bold tracking-wide bg-warning-subtle text-warning-foreground border-warning-border">REPAIR</span>
                        {m.df_fieldName && (
                          <span className="text-caption-sm text-muted-foreground">{m.df_fieldName} {m.df_reason === 'MISSING' ? 'missing' : m.df_reason === 'MALFORMED' ? 'invalid' : ''}</span>
                        )}
                      </div>
                    </div>
                    <div className="px-3 py-2 w-24 shrink-0 flex justify-end" onClick={e => e.stopPropagation()}>
                      <div className="w-full flex flex-col items-end gap-1">
                        <input
                          type="text"
                          value={inlineRepairEdits?.[m.memberRef] ?? ''}
                          onChange={(e) => onInlineRepairEdit?.(m.memberRef, e.target.value)}
                          onBlur={() => onInlineRepairSubmit?.(m)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              e.stopPropagation();
                              onInlineRepairSubmit?.(m);
                            }
                          }}
                          placeholder={m.df_fieldName ? `Fix ${m.df_fieldName}` : 'Fix value'}
                          className={cn(
                            'h-7 w-full rounded border bg-warning-subtle/50 px-2 text-caption-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber-400',
                            inlineRepairErrors?.[m.memberRef] ? 'border-destructive-border' : 'border-amber-300',
                          )}
                          aria-label={`Repair value for ${m.memberRef}`}
                        />
                        {inlineRepairErrors?.[m.memberRef] && (
                          <p className="w-full text-left text-caption-sm text-destructive-emphasis">{inlineRepairErrors[m.memberRef]}</p>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-3 py-2 flex-1 min-w-[100px] min-w-0">
                      <p className="text-body-sm font-medium text-foreground truncate">{m.name}</p>
                      <p className="text-caption-sm text-muted-foreground">{m.memberRef} · {m.gender} · {m.age}y</p>
                    </div>
                    <div className="px-3 py-2 w-16 shrink-0">
                      <p className="text-body-sm font-medium text-foreground">{m.planCode}</p>
                    </div>
                    <div className="px-3 py-2 w-12 shrink-0 flex justify-center">
                      <ClassificationChip cls={m.classification} />
                    </div>
                    <div className="px-3 py-2 w-28 shrink-0"><RouteChip route={m.route} /></div>
                    <div className="px-3 py-2 w-28 shrink-0">
                      {m.excessStatus ? <ExcessStatusChip status={m.excessStatus} /> : <Minus className="size-3 text-muted-foreground/40" />}
                    </div>
                    <div className="px-3 py-2 w-20 shrink-0 text-right tabular-nums text-body-sm font-medium text-foreground">
                      {m.premium != null ? fmtINR(m.premium) : <Minus className="size-3 text-muted-foreground/50 ml-auto" />}
                    </div>
                    <div className="px-3 py-2 w-28 shrink-0 flex justify-center">
                      {(m.route === 'REPAIR' || m.route === 'PENDING' || m.route === 'FAILED') ? (
                        <div className="w-full flex flex-col gap-1" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            value={inlineRepairEdits?.[m.memberRef] ?? ''}
                            onChange={(e) => onInlineRepairEdit?.(m.memberRef, e.target.value)}
                            onBlur={() => onInlineRepairSubmit?.(m)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                onInlineRepairSubmit?.(m);
                              }
                            }}
                            placeholder={m.df_fieldName ? `Fix ${m.df_fieldName}` : 'Fix value'}
                            className={cn(
                              'h-7 w-full rounded border bg-warning-subtle/50 px-2 text-caption-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber-400',
                              inlineRepairErrors?.[m.memberRef] ? 'border-destructive-border' : 'border-amber-300',
                            )}
                            aria-label={`Repair value for ${m.memberRef}`}
                          />
                          {inlineRepairErrors?.[m.memberRef] && (
                            <p className="text-caption-sm text-destructive-emphasis">{inlineRepairErrors[m.memberRef]}</p>
                          )}
                        </div>
                      ) : <OpenItemsBadge count={m.openItemsCount} />}
                    </div>
                    <div className="w-6 shrink-0 flex justify-center">
                      <ChevronRight className="size-3.5 text-muted-foreground/30 group-hover:text-muted-foreground transition-colors" />
                    </div>
                  </>
                )}
              </div>
            );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
