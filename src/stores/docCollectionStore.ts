import { create } from 'zustand';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LocalUpload {
  id: string;
  requirementId: string;
  docTypeKey: string;
  docTypeLabel: string;
  fileName: string;
  hasWetSig: boolean;
  signedOn?: string;              // ISO date string
  signerRef?: string;             // signer id from frozen snapshot
  signerName?: string;
  uploadedAt: string;             // ISO datetime
  uploadedBy: string;
  uploadedByRole: string;
  // Inline validation flags
  wetSigInvalid?: boolean;
  wetSigInvalidReason?: string;   // 'AFTER_EFFECTIVE_DATE' | 'SIGNER_NOT_IN_SNAPSHOT'
}

interface DocCollectionStoreState {
  /** requirementId → array of local uploads for this session */
  uploads: Record<string, LocalUpload[]>;
  add: (upload: Omit<LocalUpload, 'id' | 'uploadedAt'>) => void;
  remove: (requirementId: string, uploadId: string) => void;
  getUploads: (requirementId: string) => LocalUpload[];
}

function shortId() {
  return Math.random().toString(36).slice(2, 9);
}

export const useDocCollectionStore = create<DocCollectionStoreState>((set, get) => ({
  uploads: {},

  add: (upload) => {
    const newUpload: LocalUpload = {
      ...upload,
      id:         shortId(),
      uploadedAt: new Date().toISOString(),
    };
    set((s) => ({
      uploads: {
        ...s.uploads,
        [upload.requirementId]: [...(s.uploads[upload.requirementId] ?? []), newUpload],
      },
    }));
  },

  remove: (requirementId, uploadId) => {
    set((s) => ({
      uploads: {
        ...s.uploads,
        [requirementId]: (s.uploads[requirementId] ?? []).filter((u) => u.id !== uploadId),
      },
    }));
  },

  getUploads: (requirementId) => get().uploads[requirementId] ?? [],
}));
