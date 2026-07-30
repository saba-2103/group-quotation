import { create } from 'zustand';

export interface InvoiceFormFields {
  useBhartiAxa: boolean;
  companyName: string;
  companyAddress: string;
  companyBranchAddress: string;
  companyGstin: string;
  mphName: string;
  mphAddress: string;
  mphGstin: string;
  placeOfSupply: string;
  hsnCode: string;
  selectedVan: 'van1' | 'van2' | 'generic';
  amountMode: 'quoted' | 'calculated' | 'remaining' | 'custom';
  customAmt: string;
}

const DEFAULTS: InvoiceFormFields = {
  useBhartiAxa:         true,
  companyName:          'Bharti AXA Life Insurance Co. Ltd.',
  companyAddress:       'Unit 12B, 12th Floor, One BKC, Bandra Kurla Complex, Bandra East, Mumbai – 400 051',
  companyBranchAddress: '',
  companyGstin:         '27AAAAI1234F1Z5',
  mphName:              '',
  mphAddress:           '',
  mphGstin:             '',
  placeOfSupply:        '',
  hsnCode:              '997132',
  selectedVan:          'van1',
  amountMode:           'quoted',
  customAmt:            '',
};

interface InvoiceFormStore {
  /** proposalId → form fields */
  forms: Record<string, InvoiceFormFields>;
  getForm:  (proposalId: string) => InvoiceFormFields;
  setField: <K extends keyof InvoiceFormFields>(proposalId: string, key: K, value: InvoiceFormFields[K]) => void;
  /** Seed only if this proposal has no stored form yet */
  seedIfEmpty: (proposalId: string, seed: Partial<InvoiceFormFields>) => void;
}

export const useInvoiceFormStore = create<InvoiceFormStore>((set, get) => ({
  forms: {},

  getForm: (proposalId) => get().forms[proposalId] ?? { ...DEFAULTS },

  setField: (proposalId, key, value) =>
    set((s) => ({
      forms: {
        ...s.forms,
        [proposalId]: { ...(s.forms[proposalId] ?? { ...DEFAULTS }), [key]: value },
      },
    })),

  seedIfEmpty: (proposalId, seed) => {
    if (get().forms[proposalId]) return; // already has live data — don't overwrite
    set((s) => ({
      forms: {
        ...s.forms,
        [proposalId]: { ...DEFAULTS, ...seed },
      },
    }));
  },
}));
