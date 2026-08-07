// Session overlay for quote-version list mutations (delete / duplicate).
//
// Each page mounts its own RfqBundleProvider and refetches the bundle from the mock API,
// so a deletion or duplication held only in bundle state disappears as soon as the user
// navigates. This module records those mutations at module scope and the provider replays
// them onto every fetched bundle, so they survive tab switches and page changes and clear
// only on a full app reload.

import type { Plan, PriceRun, QuoteVersion, RateCardResult, RfqBundle } from '@/lib/types';

interface VersionOverlay {
  deletedIds: string[];
  addedVersions: QuoteVersion[];
  addedPlans: Plan[];
  gradeAllocations: Record<string, Record<string, string>>;
  pricingByVersion: Record<string, PriceRun>;
  rateCards: Record<string, Record<string, RateCardResult>>;
  /** Version promoted to primary this session, if any. */
  activeVersionId?: string;
  /** Status changes made this session, by version id. */
  statusById: Record<string, QuoteVersion['status']>;
}

const _overlays = new Map<string, VersionOverlay>();

function overlayFor(rfqId: string): VersionOverlay {
  let o = _overlays.get(rfqId);
  if (!o) {
    o = { deletedIds: [], addedVersions: [], addedPlans: [], gradeAllocations: {}, pricingByVersion: {}, rateCards: {}, statusById: {} };
    _overlays.set(rfqId, o);
  }
  return o;
}

/** Promote a version to primary for the rest of the session. */
export function setActiveVersionInSession(rfqId: string, versionId: string) {
  overlayFor(rfqId).activeVersionId = versionId;
}

/** Record a version status change so it survives navigation. */
export function setVersionStatusInSession(
  rfqId: string,
  versionId: string,
  status: QuoteVersion['status'],
) {
  overlayFor(rfqId).statusById[versionId] = status;
}

export function deleteVersionInSession(rfqId: string, versionId: string) {
  const o = overlayFor(rfqId);
  if (!o.deletedIds.includes(versionId)) o.deletedIds.push(versionId);
  delete o.statusById[versionId];
  if (o.activeVersionId === versionId) o.activeVersionId = undefined;
  // A duplicate created this session is removed outright rather than tombstoned.
  o.addedVersions = o.addedVersions.filter((v) => v.id !== versionId);
  o.addedPlans = o.addedPlans.filter((p) => p.quoteVersionId !== versionId);
  delete o.gradeAllocations[versionId];
  delete o.pricingByVersion[versionId];
  delete o.rateCards[versionId];
}

export function addVersionInSession(
  rfqId: string,
  version: QuoteVersion,
  parts: {
    plans?: Plan[];
    gradeAllocations?: Record<string, string>;
    priceRun?: PriceRun | null;
    rateCards?: Record<string, RateCardResult> | null;
  } = {},
) {
  const o = overlayFor(rfqId);
  o.addedVersions.push(version);
  if (parts.plans?.length) o.addedPlans.push(...parts.plans);
  if (parts.gradeAllocations) o.gradeAllocations[version.id] = parts.gradeAllocations;
  if (parts.priceRun) o.pricingByVersion[version.id] = parts.priceRun;
  if (parts.rateCards) o.rateCards[version.id] = parts.rateCards;
}

/** Highest version number known for this rfq, including session-added versions. */
export function nextVersionNo(rfqId: string, existing: QuoteVersion[]): number {
  const all = [...existing, ...overlayFor(rfqId).addedVersions];
  return all.reduce((max, v) => Math.max(max, v.versionNo), 0) + 1;
}

/** Replay recorded deletions and additions onto a freshly fetched bundle. */
export function applyVersionSessionOverlay(rfqId: string, bundle: RfqBundle): RfqBundle {
  const o = _overlays.get(rfqId);
  if (!o) return bundle;
  const isDeleted = (id: string) => o.deletedIds.includes(id);

  const quoteVersions = [
    ...(bundle.quoteVersions ?? []).filter((v) => !isDeleted(v.id)),
    ...o.addedVersions,
  ]
    .map((v) => (o.statusById[v.id] ? { ...v, status: o.statusById[v.id] } : v))
    .sort((a, b) => a.versionNo - b.versionNo);

  const plans = [
    ...(bundle.plans ?? []).filter((p) => !isDeleted(p.quoteVersionId)),
    ...o.addedPlans,
  ];

  const gradeAllocations: Record<string, Record<string, string>> = { ...(bundle.gradeAllocations ?? {}) };
  o.deletedIds.forEach((id) => { delete gradeAllocations[id]; });
  Object.assign(gradeAllocations, o.gradeAllocations);

  const byVersion: Record<string, PriceRun> = { ...(bundle.actuaryPricing?.byVersion ?? {}) };
  o.deletedIds.forEach((id) => { delete byVersion[id]; });
  Object.assign(byVersion, o.pricingByVersion);

  const rateCards: Record<string, Record<string, RateCardResult>> = { ...(bundle.actuaryPricing?.rateCards ?? {}) };
  o.deletedIds.forEach((id) => { delete rateCards[id]; });
  Object.assign(rateCards, o.rateCards);

  // A session promotion wins over the server copy; never leave activeVersionId pointing at
  // a deleted version.
  const preferred = o.activeVersionId ?? bundle.activeVersionId;
  const activeVersionId = isDeleted(preferred)
    ? (quoteVersions[quoteVersions.length - 1]?.id ?? '')
    : preferred;

  return {
    ...bundle,
    quoteVersions,
    plans,
    gradeAllocations,
    activeVersionId,
    actuaryPricing: { ...bundle.actuaryPricing, byVersion, rateCards },
  };
}
