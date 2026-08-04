// Shared duplicate / delete for quote versions.
//
// Used from the quote page's version cards, the deal-cockpit card, and the version detail
// page's action menu, so all three behave identically. Each mutation is recorded in the
// session overlay (see @/lib/version-session-store) as well as patched into bundle state,
// so it survives navigation and clears only on a full app reload.

import { VersionStatus, type QuoteVersion, type RfqBundle } from '@/lib/types';
import { addVersionInSession, deleteVersionInSession, nextVersionNo } from '@/lib/version-session-store';
import { cloneVersionCache, clearVersionCache, resolveVersionMeta } from './version-detail-store';

type UpdateBundle = (patch: Partial<RfqBundle>) => void;

/** Deep-copy a version: plans, plan allocations, pricing, member groups, name and note. */
export function duplicateVersion(
  bundle: RfqBundle,
  updateBundle: UpdateBundle,
  source: QuoteVersion,
): QuoteVersion {
  const rfqId = bundle.rfqId;
  const plans = bundle.plans ?? [];
  const quoteVersions = bundle.quoteVersions ?? [];
  const meta = resolveVersionMeta(rfqId, source.id, source.name, source.note);
  const stamp = Date.now();
  const newId = `${source.id}-copy-${stamp}`;

  // Plans are re-keyed so the copy owns its own records rather than aliasing the source's.
  const planIdMap: Record<string, string> = {};
  const copiedPlans = plans
    .filter((p) => p.quoteVersionId === source.id)
    .map((p, i) => {
      const newPlanId = `${p.planId}-copy-${stamp}-${i}`;
      planIdMap[p.planId] = newPlanId;
      return { ...p, planId: newPlanId, quoteVersionId: newId };
    });

  const srcAlloc = bundle.gradeAllocations?.[source.id] ?? {};
  const newAlloc = Object.fromEntries(
    Object.entries(srcAlloc).map(([groupKey, planId]) => [groupKey, planIdMap[planId] ?? planId]),
  );

  const srcPrice = bundle.actuaryPricing?.byVersion?.[source.id] ?? null;
  const srcCards = bundle.actuaryPricing?.rateCards?.[source.id] ?? null;
  const newCards = srcCards
    ? Object.fromEntries(Object.entries(srcCards).map(([planId, rc]) => [planIdMap[planId] ?? planId, rc]))
    : null;

  const newVersion: QuoteVersion = {
    ...source,
    id: newId,
    versionNo: nextVersionNo(rfqId, quoteVersions),
    name: `${meta.name} copy`,
    note: meta.note,
    // A copy is always a fresh draft — inheriting SENT/FROZEN would misreport its state.
    status: VersionStatus.DRAFT,
    createdAt: new Date().toISOString(),
  };

  addVersionInSession(rfqId, newVersion, {
    plans: copiedPlans,
    gradeAllocations: newAlloc,
    priceRun: srcPrice,
    rateCards: newCards,
  });
  // Member groups live in the version-detail cache, keyed per version.
  cloneVersionCache(`${rfqId}-${source.id}`, `${rfqId}-${newId}`, {
    versionName: newVersion.name,
    versionNote: newVersion.note ?? '',
  });

  updateBundle({
    quoteVersions: [...quoteVersions, newVersion],
    plans: [...plans, ...copiedPlans],
    gradeAllocations: { ...(bundle.gradeAllocations ?? {}), [newId]: newAlloc },
    actuaryPricing: {
      ...bundle.actuaryPricing,
      byVersion: { ...(bundle.actuaryPricing?.byVersion ?? {}), ...(srcPrice ? { [newId]: srcPrice } : {}) },
      rateCards: { ...(bundle.actuaryPricing?.rateCards ?? {}), ...(newCards ? { [newId]: newCards } : {}) },
    },
  });
  return newVersion;
}

export function deleteVersion(bundle: RfqBundle, updateBundle: UpdateBundle, versionId: string) {
  const rfqId = bundle.rfqId;
  deleteVersionInSession(rfqId, versionId);
  clearVersionCache(`${rfqId}-${versionId}`);
  updateBundle({
    quoteVersions: (bundle.quoteVersions ?? []).filter((v) => v.id !== versionId),
    plans: (bundle.plans ?? []).filter((p) => p.quoteVersionId !== versionId),
  });
}
