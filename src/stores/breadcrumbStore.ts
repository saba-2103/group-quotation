import { create } from 'zustand';

interface VirtualCrumb {
  label: string;
  href: string;
}

interface BreadcrumbState {
  /** Map of URL path segment → human-readable label override. */
  labels: Record<string, string>;
  setLabel: (segment: string, label: string) => void;
  clearLabels: () => void;
  /** Map of URL path segment → href override (replaces the computed href). */
  hrefs: Record<string, string>;
  setHref: (segment: string, href: string) => void;
  clearHref: (segment: string) => void;
  /**
   * Virtual crumbs to inject after a given segment.
   * e.g. insertAfter['policy'] = { label: 'Quotes', href: '/policy/quotes' }
   * inserts a "Quotes" breadcrumb between the policy crumb and the next one.
   */
  insertAfter: Record<string, VirtualCrumb>;
  setInsertAfter: (segment: string, crumb: VirtualCrumb) => void;
  clearInsertAfter: (segment: string) => void;
}

export const useBreadcrumbStore = create<BreadcrumbState>((set) => ({
  labels: {},
  setLabel: (segment, label) =>
    set((s) => ({ labels: { ...s.labels, [segment]: label } })),
  clearLabels: () => set({ labels: {} }),
  hrefs: {},
  setHref: (segment, href) =>
    set((s) => ({ hrefs: { ...s.hrefs, [segment]: href } })),
  clearHref: (segment) =>
    set((s) => { const next = { ...s.hrefs }; delete next[segment]; return { hrefs: next }; }),
  insertAfter: {},
  setInsertAfter: (segment, crumb) =>
    set((s) => ({ insertAfter: { ...s.insertAfter, [segment]: crumb } })),
  clearInsertAfter: (segment) =>
    set((s) => {
      const next = { ...s.insertAfter };
      delete next[segment];
      return { insertAfter: next };
    }),
}));
