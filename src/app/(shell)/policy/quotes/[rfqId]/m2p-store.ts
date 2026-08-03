/**
 * Shared Member-to-Plan (M2P) store.
 * Session-level persistence: survives tab switches, resets on page reload.
 * Used by both the Quote Detail page (Member Groups tab) and the Version Detail page.
 */

export interface M2PRow {
  id: string;
  location: string;
  ageBand: string;
  gender: string;
  groupName: string;
}

const _m2pStore: Record<string, M2PRow[]> = {};
const _m2pListeners = new Set<() => void>();

export function getM2PRows(rfqId: string): M2PRow[] {
  return _m2pStore[rfqId] ?? [];
}

export function setM2PRows(rfqId: string, rows: M2PRow[]) {
  _m2pStore[rfqId] = rows;
  _m2pListeners.forEach(fn => fn());
}

export function subscribeM2P(fn: () => void) {
  _m2pListeners.add(fn);
  return () => { _m2pListeners.delete(fn); };
}

/** Hook to reactively read M2P rows for a given rfqId */
export function useM2PRows(rfqId: string): M2PRow[] {
  // Using require('react') to avoid "use client" directive in this shared file
  const { useState, useEffect } = require('react');
  const [rows, setRows] = useState<M2PRow[]>(() => getM2PRows(rfqId));
  useEffect(() => {
    const handler = () => setRows(getM2PRows(rfqId));
    return subscribeM2P(handler);
  }, [rfqId]);
  return rows;
}

/** Seed M2P rows for an rfqId only if none exist yet */
export function seedM2PIfEmpty(rfqId: string, rows: M2PRow[]) {
  if (_m2pStore[rfqId] && _m2pStore[rfqId].length > 0) return;
  _m2pStore[rfqId] = rows;
}

// ── Seed data for demo quotes ──────────────────────────────────────────────────

// rfq-d001: Atlas Infrastructure — 4 grades → 2 groups (Staff+Senior, Manager+Director)
seedM2PIfEmpty('rfq-d001', [
  { id: 'm2p-d001-1', location: 'Delhi',     ageBand: 'Any', gender: 'Any', groupName: 'Staff & Senior' },
  { id: 'm2p-d001-2', location: 'Chennai',   ageBand: 'Any', gender: 'Any', groupName: 'Staff & Senior' },
  { id: 'm2p-d001-3', location: 'Delhi',     ageBand: 'Any', gender: 'Any', groupName: 'Management' },
  { id: 'm2p-d001-4', location: 'Chennai',   ageBand: 'Any', gender: 'Any', groupName: 'Management' },
]);

// rfq-d002: Meridian Pharma — 2 grades → 2 groups
seedM2PIfEmpty('rfq-d002', [
  { id: 'm2p-d002-1', location: 'Mumbai',    ageBand: 'Any', gender: 'Any', groupName: 'Staff' },
  { id: 'm2p-d002-2', location: 'Mumbai',    ageBand: 'Any', gender: 'Any', groupName: 'Manager' },
]);

// rfq-d003: Pinnacle Freight — 2 grades → 2 groups
seedM2PIfEmpty('rfq-d003', [
  { id: 'm2p-d003-1', location: 'Mumbai',    ageBand: 'Any', gender: 'Any', groupName: 'Operations' },
  { id: 'm2p-d003-2', location: 'Mumbai',    ageBand: 'Any', gender: 'Any', groupName: 'Supervisor' },
]);

// rfq-d005: Vertex Steelworks — 4 grades → 2 groups (Shop Floor+Supervisor, Management+Director)
seedM2PIfEmpty('rfq-d005', [
  { id: 'm2p-d005-1', location: 'Surat',     ageBand: 'Any', gender: 'Any', groupName: 'Shop Floor' },
  { id: 'm2p-d005-2', location: 'Surat',     ageBand: '18–30', gender: 'Male', groupName: 'Shop Floor' },
  { id: 'm2p-d005-3', location: 'Surat',     ageBand: 'Any', gender: 'Any', groupName: 'Management' },
]);

// rfq-d004 and rfq-d006: early-stage quotes — no member groups yet (empty)
