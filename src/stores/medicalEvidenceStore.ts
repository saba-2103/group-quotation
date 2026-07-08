import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Phase of the Medical Evidence workbench for a single requirement */
export type MeWorkbenchPhase =
  | 'DISPATCH'  // Stage 2: awaiting dispatch (initial or further round)
  | 'WAITING'   // Between 2–3: dispatched, results not yet received
  | 'INGEST'    // Stage 3: entering structured results
  | 'QC'        // Stage 4: QC checklist review + accept/reject
  | 'ROUTED';   // Stage 5 complete: routed to UW, requirement auto-closes

export interface MeResultParam {
  id: string;
  parameter: string;
  value: string;
  unit: string;
  referenceRange: string;
  /** Auto-derived: true when value falls outside referenceRange */
  isAbnormal: boolean;
}

export interface MeQcItem {
  paramId: string;
  /** undefined = not reviewed yet */
  decision: 'ACCEPTED' | 'QUERIED' | undefined;
  note: string;
}

export interface MeWorkbenchEntry {
  requirementId: string;
  phase: MeWorkbenchPhase;
  /** Origin of the current dispatch round */
  currentOrigin: 'INITIAL' | 'FURTHER';
  /** 1-based counter — increments on each FURTHER re-dispatch */
  roundNumber: number;
  // Dispatch
  dispatchMode?: 'API' | 'MANUAL';
  vendorName?: string;
  vendorOrderId?: string;
  dispatchedAt?: string;
  // Ingest
  results: MeResultParam[];
  // QC
  qcItems: MeQcItem[];
  qcStatus?: 'PASSED' | 'FAILED';
  qcRejectionReason?: string;
  // Route
  routedAt?: string;
}

interface MedicalEvidenceStoreState {
  /** requirementId → live workbench entry */
  entries: Record<string, MeWorkbenchEntry>;

  dispatch: (
    requirementId: string,
    mode: 'API' | 'MANUAL',
    vendorName: string,
    vendorOrderId: string | undefined,
    origin: 'INITIAL' | 'FURTHER',
    roundNumber: number,
  ) => void;

  markResultsReceived: (requirementId: string) => void;

  submitResults: (requirementId: string, results: MeResultParam[]) => void;

  submitQc: (
    requirementId: string,
    items: MeQcItem[],
    decision: 'PASSED' | 'FAILED',
    rejectionReason?: string,
  ) => void;

  routeToUw: (requirementId: string) => void;

  getEntry: (requirementId: string) => MeWorkbenchEntry | undefined;
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useMedicalEvidenceStore = create<MedicalEvidenceStoreState>((set, get) => ({
  entries: {},

  dispatch: (requirementId, mode, vendorName, vendorOrderId, origin, roundNumber) => {
    const autoOrderId = mode === 'API'
      ? `API-ORD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
      : vendorOrderId;

    const entry: MeWorkbenchEntry = {
      requirementId,
      phase:         'WAITING',
      currentOrigin: origin,
      roundNumber,
      dispatchMode:  mode,
      vendorName:    vendorName.trim() || undefined,
      vendorOrderId: autoOrderId,
      dispatchedAt:  new Date().toISOString(),
      results:       [],
      qcItems:       [],
    };
    set((s) => ({ entries: { ...s.entries, [requirementId]: entry } }));
  },

  markResultsReceived: (requirementId) => {
    set((s) => {
      const prev = s.entries[requirementId];
      if (!prev) return s;
      return {
        entries: {
          ...s.entries,
          [requirementId]: { ...prev, phase: 'INGEST' },
        },
      };
    });
  },

  submitResults: (requirementId, results) => {
    set((s) => {
      const prev = s.entries[requirementId];
      if (!prev) return s;
      const qcItems: MeQcItem[] = results.map((r) => ({
        paramId:  r.id,
        decision: undefined,
        note:     '',
      }));
      return {
        entries: {
          ...s.entries,
          [requirementId]: { ...prev, phase: 'QC', results, qcItems },
        },
      };
    });
  },

  submitQc: (requirementId, items, decision, rejectionReason) => {
    set((s) => {
      const prev = s.entries[requirementId];
      if (!prev) return s;

      if (decision === 'PASSED') {
        return {
          entries: {
            ...s.entries,
            [requirementId]: { ...prev, qcItems: items, qcStatus: 'PASSED' },
          },
        };
      }

      // FAILED — route back to DISPATCH as FURTHER round
      return {
        entries: {
          ...s.entries,
          [requirementId]: {
            ...prev,
            phase:               'DISPATCH',
            currentOrigin:       'FURTHER',
            roundNumber:         prev.roundNumber + 1,
            qcItems:             items,
            qcStatus:            'FAILED',
            qcRejectionReason:   rejectionReason,
            // Clear dispatch/ingest fields for the new round
            dispatchMode:        undefined,
            vendorName:          undefined,
            vendorOrderId:       undefined,
            dispatchedAt:        undefined,
            results:             [],
          },
        },
      };
    });
  },

  routeToUw: (requirementId) => {
    set((s) => {
      const prev = s.entries[requirementId];
      if (!prev) return s;
      return {
        entries: {
          ...s.entries,
          [requirementId]: {
            ...prev,
            phase:    'ROUTED',
            routedAt: new Date().toISOString(),
          },
        },
      };
    });
  },

  getEntry: (requirementId) => get().entries[requirementId],
}));

// ─── Helpers (re-exported for component use) ──────────────────────────────────

/**
 * Auto-derive whether a value falls outside a reference range.
 * Supports:
 *   - "3.5-5.0"  or  "3.5–5.0"
 *   - "< 200"    or  "≤200"
 *   - "> 60"     or  "≥60"
 * Returns false when parsing is not possible.
 */
export function isOutOfRange(valueStr: string, refRange: string): boolean {
  const val = parseFloat(valueStr.replace(/[^0-9.\-]/g, ''));
  if (isNaN(val)) return false;

  const clean = refRange.trim();

  // Range: "3.5–5.0" or "3.5-5.0"
  const rangeMatch = clean.match(/^(\d+\.?\d*)\s*[-–]\s*(\d+\.?\d*)/);
  if (rangeMatch) {
    const lo = parseFloat(rangeMatch[1]);
    const hi = parseFloat(rangeMatch[2]);
    return val < lo || val > hi;
  }

  // Upper bound: "< 200" or "≤ 200"
  const upperMatch = clean.match(/^([<≤])\s*(\d+\.?\d*)/);
  if (upperMatch) {
    const bound = parseFloat(upperMatch[2]);
    return upperMatch[1] === '≤' ? val > bound : val >= bound;
  }

  // Lower bound: "> 60" or "≥ 60"
  const lowerMatch = clean.match(/^([>≥])\s*(\d+\.?\d*)/);
  if (lowerMatch) {
    const bound = parseFloat(lowerMatch[2]);
    return lowerMatch[1] === '≥' ? val < bound : val <= bound;
  }

  return false;
}
