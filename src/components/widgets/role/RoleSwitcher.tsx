'use client';

import {
  Building2,
  ChevronDown,
  Stethoscope,
  UserCheck,
  UserCog,
  UserRound,
  Users,
  Wrench,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useRole } from '@/hooks/useRole';
import { useAuth } from '@/hooks/useAuth';
import { ROLE_SWITCHER_PERSONAS, type RoleSwitcherPersona } from '@/types/group-pas/roles';

function personaIcon(p: RoleSwitcherPersona) {
  switch (p.role) {
    case 'SALES':        return UserRound;
    case 'UNDERWRITER':  return ShieldCheck;
    case 'ACTUARY':
    case 'ACTUARIAL':    return TrendingUp;
    case 'OPS':          return UserCog;
    case 'SENIOR_OPS':   return UserCheck;
    case 'OPS_MEMBER':   return UserRound;
    case 'MEDICAL_OPS':  return Stethoscope;
    case 'ADMIN':        return Wrench;
    case 'BROKER':       return Users;
    case 'MPH':          return Building2;
    default:             return UserRound;
  }
}

function personaDescription(p: RoleSwitcherPersona): string {
  if (p.role === 'SALES') {
    const level = p.salesLevel ?? 0;
    if (level <= 1) return `L${level} — Entry/junior rep. Can author and submit quotes; cannot freeze versions.`;
    if (level <= 3) return `L${level} — Rep with freeze rights. Can finalise and freeze versions.`;
    if (level === 4) return 'L4 Supervisor — Manages reps, decides escalations, never receives deals.';
    return 'L5 Head — Full funnel oversight. Decides ladder escalations.';
  }
  switch (p.role) {
    case 'UNDERWRITER':  return 'Reviews referred risks; gives APPROVED / CONDITIONS / DECLINED decisions.';
    case 'ACTUARY':
    case 'ACTUARIAL':    return 'Prices plans, authors rate cards and clause carve-outs.';
    case 'OPS':          return 'Proposal-level ops: requirement work, member intake, census, funds. Cannot approve/waive.';
    case 'SENIOR_OPS':   return 'Second sign-off tier: requirement approve/waive, financial view, census bypass, mint execute.';
    case 'OPS_MEMBER':   return 'Member/repair scope only: DATA_FIX, CONSENT, PAYMENT, DOCUMENT_COLLECTION. No Funds or Parties access.';
    case 'MEDICAL_OPS':  return 'Works MEDICAL_EVIDENCE requirements only. My Work pre-filtered to medical type.';
    case 'ADMIN':        return 'System administration and configuration.';
    case 'BROKER':       return 'External intermediary — redirected to broker portal.';
    case 'MPH':          return 'Master Policyholder — redirected to MPH portal.';
    default:             return p.role;
  }
}

// Group personas for display
const INTERNAL_PERSONAS = ROLE_SWITCHER_PERSONAS.filter(
  (p) => !['BROKER', 'MPH'].includes(p.role),
);
const EXTERNAL_PERSONAS = ROLE_SWITCHER_PERSONAS.filter(
  (p) => ['BROKER', 'MPH'].includes(p.role),
);

export function RoleSwitcher() {
  const { role, salesLevel } = useRole();
  const { switchPersona } = useAuth();

  const active = ROLE_SWITCHER_PERSONAS.find(
    (p) => p.role === role && (p.salesLevel ?? -1) === (role === 'SALES' ? (salesLevel ?? 0) : -1),
  ) ?? ROLE_SWITCHER_PERSONAS[0];

  const ActiveIcon = personaIcon(active);
  const activeLabel = active.role === 'SALES' ? `Sales L${active.salesLevel ?? 0}` : active.label;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          aria-label={`Active role: ${activeLabel}. Click to change.`}
        >
          <ActiveIcon className="h-4 w-4" />
          <span className="hidden sm:inline">{activeLabel}</span>
          <ChevronDown className="h-4 w-4 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-h-[min(480px,80dvh)] overflow-y-auto">
        <DropdownMenuLabel>Switch active role</DropdownMenuLabel>
        <DropdownMenuSeparator />

        {/* Internal roles */}
        {INTERNAL_PERSONAS.map((p) => {
          const Icon = personaIcon(p);
          const isCurrent = p.id === active.id;
          const label = p.role === 'SALES' ? `Sales L${p.salesLevel ?? 0}` : p.label;
          return (
            <DropdownMenuItem
              key={p.id}
              onSelect={() => switchPersona(p)}
              className="flex items-start gap-2"
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="flex flex-col min-w-0">
                <span className="font-medium text-sm">
                  {label}
                  {isCurrent && (
                    <span className="ml-2 text-xs text-muted-foreground">(active)</span>
                  )}
                </span>
                <span className="text-xs text-muted-foreground leading-snug">
                  {personaDescription(p)}
                </span>
              </div>
            </DropdownMenuItem>
          );
        })}

        {/* External roles */}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 py-1">
          External
        </DropdownMenuLabel>
        {EXTERNAL_PERSONAS.map((p) => {
          const Icon = personaIcon(p);
          const isCurrent = p.id === active.id;
          return (
            <DropdownMenuItem
              key={p.id}
              onSelect={() => switchPersona(p)}
              className="flex items-start gap-2"
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="flex flex-col min-w-0">
                <span className="font-medium text-sm">
                  {p.label}
                  {isCurrent && (
                    <span className="ml-2 text-xs text-muted-foreground">(active)</span>
                  )}
                </span>
                <span className="text-xs text-muted-foreground leading-snug">
                  {personaDescription(p)}
                </span>
              </div>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
