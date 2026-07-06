'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useBreadcrumbStore } from '@/stores/breadcrumbStore';

/** Sub-pages that live directly under /policy/ and are NOT rfq detail pages. */
const KNOWN_SUBPAGES = new Set([
  'quotes', 'explore', 'dashboard', 'workbench', 'approvals', 'referrals',
  'member-quotes', 'proposals', 'issuance', 'documents',
  'analytics', 'reports', 'health', 'clients', 'products', 'plan-templates',
]);

export default function PolicyLayout({ children }: { children: React.ReactNode }) {
  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const setInsertAfter = useBreadcrumbStore((s) => s.setInsertAfter);
  const clearInsertAfter = useBreadcrumbStore((s) => s.clearInsertAfter);
  const pathname = usePathname();

  useEffect(() => {
    setLabel('policy', 'Policy');
  }, [setLabel]);

  useEffect(() => {
    // For rfq/version detail pages (/policy/[rfqId] or /policy/[rfqId]/[versionId])
    // inject a virtual "Quotes" crumb between "Policy" and the rfqId.
    const segments = pathname.split('/').filter(Boolean);
    const afterPolicy = segments[1]; // segment immediately after 'policy'
    if (afterPolicy && !KNOWN_SUBPAGES.has(afterPolicy)) {
      setInsertAfter('policy', { label: 'Quotes', href: '/policy/quotes' });
    } else {
      clearInsertAfter('policy');
    }
  }, [pathname, setInsertAfter, clearInsertAfter]);

  return <>{children}</>;
}
