'use client';

// Shared column-mapping step for census intake.
//
// Originally built for the proposals Census tab; the quotes census wizard's Map step used a
// simpler, unrelated bespoke grid (8 hardcoded fields, no confirm/status workflow, no format
// validation). Both flows now share this one component so a census upload maps the same way
// — same required fields, same auto-match/confirm/invalid-format states — wherever it's used.

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

/** Expected schema columns for the column-mapping panel */
export const SCHEMA_COLS = [
  { key: 'member_ref',       label: 'Member Reference',  required: true  },
  { key: 'first_name',       label: 'First Name',         required: true  },
  { key: 'last_name',        label: 'Last Name',          required: true  },
  { key: 'dob',              label: 'Date of Birth',      required: true  },
  { key: 'gender',           label: 'Gender',             required: true  },
  { key: 'plan_code',        label: 'Plan Code',          required: true  },
  { key: 'sum_assured',      label: 'Sum Assured',        required: true  },
  { key: 'annual_salary',    label: 'Annual Salary',      required: false },
  { key: 'occupation',       label: 'Occupation',         required: false },
  { key: 'nominee_name',     label: 'Nominee Name',       required: false },
  { key: 'nominee_relation', label: 'Nominee Relation',   required: false },
];

// Simulated file headers — dob is named "birth_date" so it doesn't auto-match
const FILE_HEADERS = ['member_ref', 'first_name', 'last_name', 'birth_date', 'gender', 'plan_code', 'sum_assured', 'ctc', 'occupation', 'nominee_name', 'nominee_relation'];

// AI suggestions: canonical key → file header that was fuzzy-matched
const SUGGESTIONS: Record<string, string> = { dob: 'birth_date' };

// Sample rows matching FILE_HEADERS columns for the preview table
const SAMPLE_FILE_ROWS: Record<string, string>[] = [
  { member_ref: 'EMP-001', first_name: 'Arjun',   last_name: 'Mehta',   birth_date: '1988-04-12', gender: 'M', plan_code: 'PLN-GTL-A', sum_assured: '30,00,000', ctc: '8,40,000', occupation: 'Engineer',  nominee_name: 'Priya Mehta',   nominee_relation: 'Spouse'  },
  { member_ref: 'EMP-002', first_name: 'Sunita',  last_name: 'Sharma',  birth_date: '1993-11-05', gender: 'F', plan_code: 'PLN-GTL-A', sum_assured: '25,00,000', ctc: '6,00,000', occupation: 'Analyst',  nominee_name: 'Ramesh Sharma', nominee_relation: 'Father'  },
  { member_ref: 'EMP-003', first_name: 'Karthik', last_name: 'Iyer',    birth_date: '1980-08-22', gender: 'M', plan_code: 'PLN-GTL-B', sum_assured: '50,00,000', ctc: '15,00,000', occupation: 'Manager',  nominee_name: 'Deepa Iyer',    nominee_relation: 'Spouse'  },
];

// Title case: "plan_code" → "Plan Code"
const titleCase = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

export function ColumnMappingPanel({ fileNames, onConfirm, onCancel, onReadyChange }: {
  fileNames: string[]; onConfirm: () => void; onCancel: () => void; onReadyChange?: (ready: boolean) => void;
}) {
  const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'DD-MM-YYYY', 'MM-DD-YYYY', 'DD-MMM-YYYY', 'DD/MMM/YYYY', 'YYYY-MM-DD'];
  const DATE_KEYS = new Set(['dob']);

  const makeInitialMapping = () => Object.fromEntries(
    SCHEMA_COLS.map(sc => {
      const exact = FILE_HEADERS.find(h => h === sc.key);
      return [sc.key, exact ?? SUGGESTIONS[sc.key] ?? ''];
    })
  );
  const makeInitialConfirmed = () => new Set(
    SCHEMA_COLS.filter(sc => !!FILE_HEADERS.find(h => h === sc.key)).map(sc => sc.key)
  );

  const [mappings, setMappings] = useState<Record<string, Record<string, string>>>(
    () => Object.fromEntries(fileNames.map(fn => [fn, makeInitialMapping()]))
  );
  const [confirmedKeys, setConfirmedKeys] = useState<Record<string, Set<string>>>(
    () => Object.fromEntries(fileNames.map(fn => [fn, makeInitialConfirmed()]))
  );
  const [dateFormats, setDateFormats] = useState<Record<string, string>>({});
  const [selectedFile] = useState(fileNames[0]);

  const mapping   = mappings[selectedFile]      ?? makeInitialMapping();
  const confirmed = confirmedKeys[selectedFile] ?? makeInitialConfirmed();

  const setMapping = (updater: (prev: Record<string, string>) => Record<string, string>) =>
    setMappings(prev => ({ ...prev, [selectedFile]: updater(prev[selectedFile] ?? makeInitialMapping()) }));
  const confirmKey = (key: string) =>
    setConfirmedKeys(prev => ({ ...prev, [selectedFile]: new Set([...(prev[selectedFile] ?? makeInitialConfirmed()), key]) }));

  const needsConfirm = SCHEMA_COLS.filter(sc => { const v = mapping[sc.key]; return !!v && v !== '__none__' && !confirmed.has(sc.key); });
  const autoMapped   = SCHEMA_COLS.filter(sc => { const v = mapping[sc.key]; return !!v && v !== '__none__' && confirmed.has(sc.key); });
  const unmappedCols = SCHEMA_COLS.filter(sc => { const v = mapping[sc.key]; return !v || v === '__none__'; });
  const unmappedReq  = unmappedCols.filter(sc => sc.required);
  const allReady     = needsConfirm.length === 0 && unmappedReq.length === 0;

  useEffect(() => { onReadyChange?.(allReady); }, [allReady, onReadyChange]);

  // Content-based validators: return true if the preview data looks valid for the field
  const FIELD_VALIDATORS: Record<string, (vals: string[]) => boolean> = {
    // Date: must match a date-like pattern (digits + separator)
    dob: (vals) => vals.every(v => /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(v.trim())),
    // Numeric amounts: digits with optional commas/periods/spaces
    sum_assured:   (vals) => vals.every(v => /^[\d,. ]+$/.test(v.trim())),
    annual_salary: (vals) => vals.every(v => /^[\d,. ]+$/.test(v.trim())),
    // Gender: single letter or full word only
    gender: (vals) => vals.every(v => /^(m|f|male|female|M|F|MALE|FEMALE|Male|Female|Other|OTHER)$/.test(v.trim())),
    // Name fields: only letters, spaces, hyphens (no digits, no ID-like patterns)
    first_name:       (vals) => vals.every(v => /^[A-Za-z][A-Za-z\s'.,-]*$/.test(v.trim()) && !/\d/.test(v)),
    last_name:        (vals) => vals.every(v => /^[A-Za-z][A-Za-z\s'.,-]*$/.test(v.trim()) && !/\d/.test(v)),
    nominee_name:     (vals) => vals.every(v => /^[A-Za-z][A-Za-z\s'.,-]*$/.test(v.trim()) && !/\d/.test(v)),
    // Relation: letters only, no digits
    nominee_relation: (vals) => vals.every(v => /^[A-Za-z\s]+$/.test(v.trim()) && !/\d/.test(v)),
    // Occupation: letters + spaces, no pure digits or IDs
    occupation: (vals) => vals.every(v => /^[A-Za-z\s/&(),-]+$/.test(v.trim())),
    // Flexible: any non-empty value accepted
    member_ref: (_vals) => true,
    plan_code:  (_vals) => true,
  };

  function getStatus(sc: typeof SCHEMA_COLS[0]) {
    const v = mapping[sc.key];
    if (!v || v === '__none__') return sc.required ? 'UNMAPPED_REQ' : 'UNMAPPED_OPT';
    if (!confirmed.has(sc.key)) return 'NEEDS_CONFIRM';
    if (DATE_KEYS.has(sc.key) && !dateFormats[sc.key]) return 'INVALID_FORMAT';
    // Content validation: check preview values against expected data type
    const previewVals = SAMPLE_FILE_ROWS.slice(0, 2).map(r => r[v]).filter(Boolean);
    const validator = FIELD_VALIDATORS[sc.key];
    if (validator && previewVals.length > 0 && !validator(previewVals)) return 'INVALID_FORMAT';
    return 'MAPPED';
  }

  return (
    <div className="flex flex-col gap-5">
      {/* File bar */}
      <div className="w-full rounded-xl border border-border/40 px-4 py-3 flex items-center gap-3 bg-muted/20">
        <FileText className="size-3.5 shrink-0 opacity-50" />
        <span className="flex-1 min-w-0 text-body-sm font-medium text-foreground truncate">{selectedFile}</span>
        <Button size="sm" variant="ghost" className="h-7 text-body-sm gap-1.5 shrink-0 text-muted-foreground hover:text-foreground" onClick={onCancel}>
          <RefreshCw className="size-3" /> Replace
        </Button>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Total columns',  value: FILE_HEADERS.length,   cls: 'text-foreground' },
          { label: 'Auto-mapped',    value: autoMapped.length,     cls: 'text-success-emphasis' },
          { label: 'Needs confirm',  value: needsConfirm.length,   cls: needsConfirm.length > 0 ? 'text-amber-600' : 'text-muted-foreground' },
          { label: 'Unmapped',       value: unmappedCols.length,   cls: unmappedReq.length > 0 ? 'text-red-600' : 'text-muted-foreground' },
        ].map(({ label, value, cls }) => (
          <div key={label} className="rounded-lg border border-border/60 bg-card px-3 py-2.5">
            <p className="text-caption-sm font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
            <p className={`mt-1 text-heading-lg font-bold tabular-nums ${cls}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Mapping table — Pazcare style */}
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <table className="w-full text-body-sm">
          <thead>
            <tr className="bg-muted/30 border-b border-border/30">
              {['Required Fields', 'Preview Information', 'Uploaded Columns', 'Format', 'Status'].map(h => (
                <th key={h} className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap text-muted-foreground">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/30 bg-background">
            {SCHEMA_COLS.map((sc) => {
              const v      = mapping[sc.key];
              const mapped = v && v !== '__none__';
              const status = getStatus(sc);
              const previewVals = SAMPLE_FILE_ROWS.slice(0, 2).map(r => (mapped ? r[v] : null)).filter(Boolean);
              const isDate = DATE_KEYS.has(sc.key);
              const fmt    = dateFormats[sc.key] ?? '';

              const invalidHint = DATE_KEYS.has(sc.key)
                ? 'Date values do not match\nthe selected format'
                : `Column data doesn't look like\n"${sc.label}" values`;

              const statusEl = {
                MAPPED:         <span className="inline-flex items-center gap-1 text-caption-sm font-semibold text-green-600"><CheckCircle2 className="size-3.5" /> Mapped</span>,
                NEEDS_CONFIRM: (
                  <div className="inline-flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-caption-sm font-semibold text-amber-600"><AlertCircle className="size-3.5" /> Needs confirm</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => confirmKey(sc.key)}
                    >
                      Confirm
                    </Button>
                  </div>
                ),
                INVALID_FORMAT: (
                  <div className="flex flex-col gap-0.5">
                    <span className="inline-flex items-center gap-1 text-caption-sm font-semibold text-red-600"><AlertCircle className="size-3.5" /> Invalid format</span>
                    <span className="text-[10px] text-red-500 leading-tight whitespace-pre-line">{invalidHint}</span>
                  </div>
                ),
                UNMAPPED_REQ:   <span className="inline-flex items-center gap-1 text-caption-sm font-semibold text-red-600"><AlertCircle className="size-3.5" /> Unmapped</span>,
                UNMAPPED_OPT:   <span className="text-caption-sm text-muted-foreground">—</span>,
              }[status] ?? null;

              const rowBg = status === 'NEEDS_CONFIRM' ? 'bg-amber-50/40' : status === 'UNMAPPED_REQ' || status === 'INVALID_FORMAT' ? 'bg-red-50/30' : '';

              return (
                <tr key={sc.key} className={cn('hover:bg-muted/10 transition-colors', rowBg)}>
                  {/* Pazcare field name */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium text-foreground">{sc.label}</span>
                      {sc.required && <span className="text-[10px] font-bold text-red-500 uppercase tracking-wide">Required</span>}
                    </div>
                  </td>

                  {/* Preview (2 sample values) */}
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-0.5 text-caption-sm text-muted-foreground tabular-nums">
                      {previewVals.length > 0
                        ? previewVals.map((val, i) => <span key={i}>{val}</span>)
                        : <span className="italic">—</span>}
                    </div>
                  </td>

                  {/* Excel column dropdown */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Select
                      value={v || '__none__'}
                      onValueChange={nv => {
                        setMapping(prev => ({ ...prev, [sc.key]: nv }));
                        if (nv && nv !== '__none__') confirmKey(sc.key);
                        else {
                          setConfirmedKeys(prev => {
                            const next = new Set(prev[selectedFile] ?? makeInitialConfirmed());
                            next.delete(sc.key);
                            return { ...prev, [selectedFile]: next };
                          });
                        }
                      }}
                    >
                      <SelectTrigger className={cn('w-40 h-8 text-body-sm',
                        status === 'NEEDS_CONFIRM' ? 'border-amber-300' : status === 'UNMAPPED_REQ' ? 'border-red-300' : '')}>
                        <SelectValue placeholder="Select a field" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Select a field</SelectItem>
                        {FILE_HEADERS.map(h => <SelectItem key={h} value={h}>{titleCase(h)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </td>

                  {/* Format (N/A or date format picker) */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    {isDate && mapped ? (
                      <Select value={fmt || ''} onValueChange={f => { setDateFormats(prev => ({ ...prev, [sc.key]: f })); }}>
                        <SelectTrigger className={cn('w-36 h-8 text-body-sm', !fmt ? 'border-red-300' : '')}>
                          <SelectValue placeholder="MM-DD-YYYY" />
                        </SelectTrigger>
                        <SelectContent>
                          {DATE_FORMATS.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className="text-caption-sm text-muted-foreground">N/A</span>
                    )}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3">{statusEl}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
