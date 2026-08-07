'use client';

import { useState, useReducer, useEffect } from 'react';

// ─── Quote Setup Status Store ─────────────────────────────────────────────────

export interface QuoteSetupFields {
  chain: 'direct' | 'intermediated' | null;
  salesPerson: string;
  servicingRm: string;
  intSearch: string;
  /** Intermediary type label ('Broker', 'Agent', 'Corporate Agent', 'Bank') — feeds the header badge. */
  intType: string;
  productName: string;
  schemeType: string;
  participationType: string;
  psd: string;
  mphLinked: boolean;
  industryFilled: boolean;
}

const QS_DEFAULTS: QuoteSetupFields = {
  chain: null, salesPerson: '', servicingRm: '', intSearch: '', intType: '',
  productName: '', schemeType: '', participationType: '', psd: '',
  mphLinked: false, industryFilled: false,
};

const _quoteSetupMap = new Map<string, QuoteSetupFields>();
const _quoteSetupListeners = new Set<() => void>();

export function setQuoteSetupField<K extends keyof QuoteSetupFields>(
  rfqId: string, key: K, value: QuoteSetupFields[K],
) {
  const prev = _quoteSetupMap.get(rfqId) ?? { ...QS_DEFAULTS };
  _quoteSetupMap.set(rfqId, { ...prev, [key]: value });
  _quoteSetupListeners.forEach(fn => fn());
}

export function seedQuoteSetupIfEmpty(rfqId: string, fields: Partial<QuoteSetupFields>) {
  if (_quoteSetupMap.has(rfqId)) return;
  _quoteSetupMap.set(rfqId, { ...QS_DEFAULTS, ...fields });
  _quoteSetupListeners.forEach(fn => fn());
}

export function hydrateQuoteSetupMissing(rfqId: string, fields: Partial<QuoteSetupFields>) {
  const prev = _quoteSetupMap.get(rfqId) ?? { ...QS_DEFAULTS };
  const next: QuoteSetupFields = {
    chain: prev.chain ?? fields.chain ?? null,
    salesPerson: prev.salesPerson.trim() !== '' ? prev.salesPerson : (fields.salesPerson ?? ''),
    servicingRm: prev.servicingRm.trim() !== '' ? prev.servicingRm : (fields.servicingRm ?? ''),
    intSearch: prev.intSearch.trim() !== '' ? prev.intSearch : (fields.intSearch ?? ''),
    intType: prev.intType.trim() !== '' ? prev.intType : (fields.intType ?? ''),
    productName: prev.productName.trim() !== '' ? prev.productName : (fields.productName ?? ''),
    schemeType: prev.schemeType.trim() !== '' ? prev.schemeType : (fields.schemeType ?? ''),
    participationType: prev.participationType.trim() !== '' ? prev.participationType : (fields.participationType ?? ''),
    psd: prev.psd.trim() !== '' ? prev.psd : (fields.psd ?? ''),
    mphLinked: prev.mphLinked || (fields.mphLinked ?? false),
    industryFilled: prev.industryFilled || (fields.industryFilled ?? false),
  };
  _quoteSetupMap.set(rfqId, next);
  _quoteSetupListeners.forEach(fn => fn());
}

export function useQuoteSetupState(rfqId: string): QuoteSetupFields | undefined {
  const [, forceUpdate] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    _quoteSetupListeners.add(forceUpdate);
    return () => { _quoteSetupListeners.delete(forceUpdate); };
  }, [rfqId]);
  return _quoteSetupMap.get(rfqId);
}

export function quoteSetupStatus(s: QuoteSetupFields | undefined): 'ok' | 'warn' | undefined {
  if (!s) return undefined;
  const anyFilled = s.chain != null || !!s.salesPerson || !!s.servicingRm || !!s.productName || !!s.schemeType || !!s.participationType || !!s.psd || s.mphLinked || s.industryFilled;
  if (!anyFilled) return undefined;
  const allFilled =
    s.mphLinked &&
    s.chain != null &&
    s.salesPerson.trim() !== '' &&
    s.servicingRm.trim() !== '' &&
    (s.chain !== 'intermediated' || s.intSearch.trim() !== '') &&
    s.productName !== '' &&
    s.schemeType !== '' &&
    s.participationType !== '' &&
    s.psd !== '' &&
    s.industryFilled;
  return allFilled ? 'ok' : 'warn';
}

// ─── Census Status Store ──────────────────────────────────────────────────────

export interface CensusStatusFields {
  mode: 'headcount' | 'upload' | null;
  headcountLives: number;
  headcountDeclared: boolean;
  uploadStep: 1 | 2 | 3 | 4;
  uploadPublished: boolean;
  uploadedFile: string | null;
  colMap: Record<string, string>;
  excluded: string[];
  search: string;
}

const CENSUS_DEFAULTS: CensusStatusFields = {
  mode: null, headcountLives: 0, headcountDeclared: false,
  uploadStep: 1 as const, uploadPublished: false,
  uploadedFile: null, colMap: {}, excluded: [], search: '',
};

const _censusStatusMap = new Map<string, CensusStatusFields>();
const _censusStatusListeners = new Set<() => void>();

export function setCensusStatusField<K extends keyof CensusStatusFields>(
  rfqId: string, key: K, value: CensusStatusFields[K],
) {
  const prev = _censusStatusMap.get(rfqId) ?? { ...CENSUS_DEFAULTS };
  _censusStatusMap.set(rfqId, { ...prev, [key]: value });
  _censusStatusListeners.forEach(fn => fn());
}

export function getCensusState(rfqId: string): CensusStatusFields {
  return _censusStatusMap.get(rfqId) ?? { ...CENSUS_DEFAULTS };
}

export function useCensusStatusState(rfqId: string): CensusStatusFields | undefined {
  const [, forceUpdate] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    _censusStatusListeners.add(forceUpdate);
    return () => { _censusStatusListeners.delete(forceUpdate); };
  }, [rfqId]);
  return _censusStatusMap.get(rfqId);
}

export function computeCensusStatus(s: CensusStatusFields | undefined): 'ok' | 'warn' | undefined {
  if (!s || s.mode === null) return undefined;
  if (s.mode === 'headcount' && s.headcountLives > 0 && s.headcountDeclared) return 'ok';
  if (s.mode === 'upload' && s.uploadPublished) return 'ok';
  return 'warn';
}
