'use client';

import {
  CheckCircle2, Clock, Lock,
  Bookmark, LayoutDashboard, Settings2, Users, CreditCard,
  FileText, Building2, History, Receipt, BookOpen, NotebookPen,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

export type TabKey =
  | 'overview' | 'snapshot' | 'config' | 'census'
  | 'requirements' | 'funds' | 'documents' | 'parties'
  | 'history' | 'invoice' | 'policy' | 'members' | 'notes';

import type { RequirementRow } from './overview-tab';

export type MilestoneStatus = 'COMPLETED' | 'IN_PROGRESS' | 'LOCKED' | 'NOT_STARTED';

// ─── Constants ────────────────────────────────────────────────────────────────

const TABS: { key: TabKey; label: string; icon: React.FC<{ className?: string }>; description?: string }[] = [
  { key: 'snapshot',  label: 'Quote Snapshot',  icon: Bookmark        },
  { key: 'overview',  label: 'Overview',         icon: LayoutDashboard },
  { key: 'config',    label: 'Proposal Setup',   icon: Settings2,      description: 'Deal config & signatories' },
  { key: 'census',    label: 'Census & Members', icon: Users,          description: 'Upload & price members'    },
  { key: 'funds',     label: 'Payments',         icon: CreditCard,     description: 'Funds & payments'          },
  { key: 'documents', label: 'Documents',        icon: FileText,       description: 'Collect required docs'     },
  { key: 'parties',   label: 'Party Details',    icon: Building2,      description: 'KYC, VAN & parties'        },
  { key: 'history',   label: 'History',          icon: History         },
  { key: 'notes',     label: 'Notes',            icon: NotebookPen     },
  { key: 'invoice',   label: 'Invoice',          icon: Receipt         },
  { key: 'policy',    label: 'Master Policy',    icon: BookOpen,       description: 'Policy terms & readiness'  },
  { key: 'members',   label: 'Members',           icon: Users,          description: 'Member roster & status'    },
];

const TAB_REQ_KEYS: Partial<Record<TabKey, string[]>> = {
  config:    ['PROPOSAL_CONFIG'],
  census:    ['CENSUS_PRICING'],
  funds:     ['FUNDS_RECEIPT'],
  documents: ['DOCUMENT_COLLECTION'],
  parties:   [],
};

export const TAB_GROUPS: { label: string; keys: TabKey[] }[] = [
  { label: 'Dashboard', keys: ['overview', 'snapshot', 'invoice'] },
  { label: 'Workflow',  keys: ['parties', 'config', 'census', 'funds', 'documents'] },
  { label: 'Issuance',  keys: ['policy', 'members'] },
  { label: 'Others',    keys: ['history', 'notes'] },
];

const MILESTONE_ICON_CLS: Record<MilestoneStatus, string> = {
  COMPLETED:   'bg-emerald-100 text-emerald-600',
  IN_PROGRESS: 'bg-amber-100 text-amber-600',
  NOT_STARTED: 'bg-muted/60 text-muted-foreground',
  LOCKED:      'bg-muted/30 text-muted-foreground/40',
};
const MILESTONE_ICON_ACTIVE = 'bg-foreground text-background';

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function deriveMilestone(reqs: RequirementRow[], keys: string[]): MilestoneStatus {
  const matching = reqs.filter((r) => keys.includes(r.typeKey));
  if (matching.length === 0) return 'NOT_STARTED';
  if (matching.every((r) => r.status === 'CLOSED' || r.status === 'WAIVED')) return 'COMPLETED';
  if (matching.some((r) => r.status === 'BLOCKED')) return 'LOCKED';
  if (matching.some((r) => r.status === 'IN_PROGRESS' || r.status === 'CLOSED' || r.status === 'WAIVED')) return 'IN_PROGRESS';
  return 'NOT_STARTED';
}

function MilestoneIndicator({ status }: { status: MilestoneStatus | null }) {
  if (!status) return null;
  if (status === 'COMPLETED')   return <CheckCircle2 className="size-3 shrink-0 text-emerald-500" />;
  if (status === 'IN_PROGRESS') return <Clock className="size-3 shrink-0 text-amber-500" />;
  if (status === 'LOCKED')      return <Lock className="size-2.5 shrink-0 text-muted-foreground/40" />;
  return (
    <svg className="size-3 shrink-0 text-muted-foreground/30" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
}

// ─── ProposalSideNav ──────────────────────────────────────────────────────────

export interface ProposalSideNavProps {
  /** Currently active tab key — used to highlight the active item. */
  activeTab: string;
  /** Called when a nav item is clicked. Receives the tab key. */
  onTabChange: (key: TabKey) => void;
  /** Proposal requirements — drives milestone indicators. Optional. */
  requirements?: RequirementRow[];
  /** Extra milestone overrides (e.g. parties KYC/sanction state). */
  partiesMilestone?: MilestoneStatus | null;
  /** Snapshot/config/census milestone overrides from parent. */
  overrides?: Partial<Record<TabKey, MilestoneStatus | null>>;
}

export function ProposalSideNav({
  activeTab,
  onTabChange,
  requirements = [],
  partiesMilestone,
  overrides = {},
}: ProposalSideNavProps) {
  return (
    <div className="shrink-0 w-[240px] border-r border-border/40 flex flex-col gap-2 overflow-y-auto scrollbar-none px-3 py-4">
      {TAB_GROUPS.map(({ label: groupLabel, keys }) => {
        const groupTabs = keys.map((k) => TABS.find((t) => t.key === k)!);
        return (
          <div key={groupLabel} className="flex flex-col mb-1">
            <p className="px-3 pt-0 pb-1 text-caption-sm font-semibold uppercase tracking-wider text-muted-foreground/60 select-none">
              {groupLabel}
            </p>
            {groupTabs.map(({ key, label, icon: Icon, description }) => {
              const reqKeys = TAB_REQ_KEYS[key];
              const derivedMilestone: MilestoneStatus | null = reqKeys
                ? deriveMilestone(requirements, reqKeys)
                : key === 'snapshot' ? 'COMPLETED' : null;

              const milestone: MilestoneStatus | null =
                key in overrides         ? (overrides[key as TabKey] ?? null) :
                key === 'parties' && partiesMilestone !== undefined ? partiesMilestone :
                derivedMilestone;

              const isActive   = activeTab === key;
              const isLocked   = milestone === 'LOCKED';
              const isWorkflow = groupLabel === 'Workflow' || groupLabel === 'Issuance';

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onTabChange(key)}
                  className={cn(
                    'relative flex items-center gap-2 px-3 py-2 rounded-sm text-body-sm transition-colors text-left w-full',
                    isActive
                      ? 'text-foreground font-medium bg-border'
                      : isLocked
                      ? 'text-foreground/30 hover:bg-sidebar-accent hover:text-foreground/50'
                      : 'text-foreground/60 hover:bg-sidebar-accent hover:text-foreground',
                  )}
                >
                  {isWorkflow ? (
                    <span className={cn(
                      'size-6 rounded-full flex items-center justify-center shrink-0 transition-colors',
                      isActive
                        ? MILESTONE_ICON_ACTIVE
                        : milestone ? MILESTONE_ICON_CLS[milestone] : 'bg-muted/60 text-muted-foreground',
                    )}>
                      <Icon className="size-3 shrink-0" aria-hidden />
                    </span>
                  ) : (
                    <Icon className="size-4 shrink-0" aria-hidden />
                  )}
                  {isWorkflow && description ? (
                    <span className="flex-1 min-w-0 flex flex-col gap-0">
                      <span className="truncate leading-tight">{label}</span>
                      <span className="truncate text-caption-sm text-muted-foreground leading-tight font-normal">{description}</span>
                    </span>
                  ) : (
                    <span className="flex-1 truncate">{label}</span>
                  )}
                  {isWorkflow && <MilestoneIndicator status={milestone} />}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
