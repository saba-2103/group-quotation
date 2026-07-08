'use client';

// Route guard HOC and hook for the Group PAS – Group Quotation module.
// All guards are client-enforced (per spec).

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useRole } from '@/hooks/useRole';
import type { UserRole, SalesLevel } from '@/types/group-pas/roles';
import { isInternalRole } from '@/lib/permissions';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RouteGuardConfig {
  /** Roles allowed to access this route. Empty array = all internal roles. */
  allowedRoles: UserRole[];
  /** Minimum sales level required (only checked when role === 'SALES'). */
  minSalesLevel?: SalesLevel;
  /** Where to redirect on failure. Defaults to /rfqs. */
  redirectTo?: string;
}

// ─── Route guard map ─────────────────────────────────────────────────────────

const OPS_AND_ABOVE: UserRole[] = ['SALES', 'UNDERWRITER', 'ACTUARY', 'ACTUARIAL', 'OPS', 'SENIOR_OPS', 'OPS_MEMBER', 'MEDICAL_OPS', 'ADMIN', 'UW_MANAGER'];

export const routeGuards: Record<string, RouteGuardConfig> = {
  '/rfqs': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/new': {
    allowedRoles: ['SALES', 'ADMIN'],
  },
  '/rfqs/[rfqId]': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/key-data': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/additional-info': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/subsidiaries': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/census-workbench': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/members': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/headcount': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/claims-experience': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/profile': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/versions': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/versions/[versionId]/freeze': {
    allowedRoles: ['SALES', 'ADMIN'],
    minSalesLevel: 2,
  },
  '/rfqs/[rfqId]/plans': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/commercial-rate-card': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/scenarios': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/sales-dispatch': {
    allowedRoles: ['SALES', 'ADMIN'],
    minSalesLevel: 1,
  },
  '/rfqs/[rfqId]/sales-dispatch/raise': {
    allowedRoles: ['SALES', 'ADMIN'],
    minSalesLevel: 1,
  },
  '/rfqs/[rfqId]/negotiation': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/negotiation/accept': {
    allowedRoles: ['SALES', 'ADMIN'],
    minSalesLevel: 2,
  },
  '/rfqs/[rfqId]/negotiation/decline': {
    allowedRoles: ['SALES', 'ADMIN'],
    minSalesLevel: 2,
  },
  '/rfqs/[rfqId]/policy-config': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/policy-details': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/policy-flags': {
    allowedRoles: ['SALES', 'ADMIN'],
    minSalesLevel: 2,
  },
  '/rfqs/[rfqId]/documents': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/quote-pack': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/quote-letter': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/issuance': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/rfqs/[rfqId]/final-placement': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/plan-templates': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/plan-templates/new': {
    allowedRoles: ['ADMIN'],
  },
  '/products': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/my-desk': {
    allowedRoles: OPS_AND_ABOVE,
  },
  '/sales-cockpit': {
    allowedRoles: ['SALES', 'ADMIN'],
    minSalesLevel: 5,
  },
  '/sales-cockpit/assignment': {
    allowedRoles: ['SALES', 'ADMIN'],
    minSalesLevel: 5,
  },
};

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * useRouteGuard — redirect if the current user is not authorized.
 *
 * @param allowedRoles   List of roles that may view this page.
 * @param minSalesLevel  Minimum sales level required (SALES only).
 * @param redirectTo     Destination on access denial. Defaults to /rfqs.
 */
export function useRouteGuard(
  allowedRoles: UserRole[],
  minSalesLevel?: SalesLevel,
  redirectTo = '/rfqs',
): void {
  const { currentRole, salesLevel } = useRole();
  const router = useRouter();

  useEffect(() => {
    // External roles are always redirected
    if (!isInternalRole(currentRole)) {
      router.replace(redirectTo);
      return;
    }
    if (!allowedRoles.includes(currentRole)) {
      router.replace(redirectTo);
      return;
    }
    if (
      currentRole === 'SALES' &&
      minSalesLevel !== undefined &&
      salesLevel < minSalesLevel
    ) {
      router.replace(redirectTo);
    }
  }, [currentRole, salesLevel, allowedRoles, minSalesLevel, redirectTo, router]);
}

// ─── HOC ──────────────────────────────────────────────────────────────────────

/**
 * withRouteGuard — wraps a page component with an access check.
 *
 * Usage:
 *   export default withRouteGuard(MyPage, { allowedRoles: ['SALES', 'ADMIN'] });
 */
export function withRouteGuard<P extends object>(
  Component: React.ComponentType<P>,
  config: RouteGuardConfig,
): React.FC<P> {
  const Guarded: React.FC<P> = (props) => {
    useRouteGuard(
      config.allowedRoles,
      config.minSalesLevel,
      config.redirectTo ?? '/rfqs',
    );
    return <Component {...props} />;
  };
  Guarded.displayName = `withRouteGuard(${Component.displayName ?? Component.name})`;
  return Guarded;
}
