'use client';

// ─── Sum-assured rule builder ────────────────────────────────────────────────
//
// Sum assured is not a single number: a plan may pin one cover for everyone, read
// it from a census column, compute it from an expression, or band it in a grid.
// This authors all four against the census attribute catalog.
//
// Each rule type keeps its own draft, so switching Type to compare approaches
// doesn't discard what was already entered.

import React, { useState } from 'react';
import { Delete, Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  CENSUS_ATTRIBUTES,
  attrLabel,
  censusAttr,
  groupAttrs,
  numericCensusAttrs,
} from '@/lib/data/census-attributes';

// ─── Value model ──────────────────────────────────────────────────────────────

export type SiRuleType = 'FIXED' | 'LOOKUP_COLUMN' | 'FORMULA' | 'GRID';

export type FormulaOp = '+' | '-' | '*' | '/' | '(' | ')' | ',';
export type FormulaFn = 'min' | 'max' | 'round' | 'floor' | 'ceil' | 'abs';

export type FormulaToken =
  | { kind: 'var'; value: string }
  | { kind: 'num'; value: string }
  | { kind: 'op'; value: FormulaOp }
  | { kind: 'fn'; value: FormulaFn };

export interface GridRuleRow {
  id: string;
  /** input attribute key → matched value; empty string or `any` means "any value". */
  match: Record<string, string>;
  outputKind: 'value' | 'expr';
  output: string;
}

export interface SiRule {
  type: SiRuleType;
  fixed: { amount: string };
  lookup: { column: string };
  formula: { tokens: FormulaToken[] };
  grid: { inputs: string[]; rows: GridRuleRow[] };
}

/** The output the use-site expects — fixed, not author-chosen. */
export const SI_OUTPUT_COLUMN = 'si_amount';

const FORMULA_FNS: FormulaFn[] = ['min', 'max', 'round', 'floor', 'ceil', 'abs'];

/** Operator buttons — `label` is what the author sees, `value` what the expression carries. */
const FORMULA_OPS: { label: string; value: FormulaOp }[] = [
  { label: '+', value: '+' },
  { label: '−', value: '-' },
  { label: '×', value: '*' },
  { label: '÷', value: '/' },
  { label: '(', value: '(' },
  { label: ')', value: ')' },
  { label: ',', value: ',' },
];

const RULE_TYPES: { value: SiRuleType; label: string; hint: string }[] = [
  { value: 'FIXED',         label: 'Fixed',         hint: 'One SI for every member.' },
  { value: 'LOOKUP_COLUMN', label: 'Lookup column', hint: 'SI read straight from a census column.' },
  { value: 'FORMULA',       label: 'Formula',       hint: 'SI computed from an expression.' },
  { value: 'GRID',          label: 'Grid',          hint: 'SI by band; a cell may hold a literal or an expression.' },
];

export function emptySiRule(): SiRule {
  return {
    type: 'FIXED',
    fixed: { amount: '' },
    lookup: { column: numericCensusAttrs()[0]?.key ?? '' },
    formula: { tokens: [] },
    grid: { inputs: [], rows: [] },
  };
}

/** Render the token list as the expression it stands for. */
export function formulaExpression(tokens: FormulaToken[]): string {
  return tokens.reduce((out, token, i) => {
    const text = token.kind === 'fn' ? `${token.value}(` : token.value;
    if (i === 0) return text;
    const prev = tokens[i - 1];
    const prevText = prev.kind === 'fn' ? `${prev.value}(` : prev.value;
    // No space before a closer or comma, and none straight after an opener.
    const tight = text === ')' || text === ',' || prevText.endsWith('(');
    return tight ? out + text : `${out} ${text}`;
  }, '');
}

/** One-line description of the authored rule, for summaries and read-only views. */
export function describeSiRule(rule: SiRule): string {
  switch (rule.type) {
    case 'FIXED':
      return rule.fixed.amount
        ? `Fixed · ₹${Number(rule.fixed.amount).toLocaleString('en-IN')}`
        : 'Fixed';
    case 'LOOKUP_COLUMN':
      return rule.lookup.column ? `Lookup · ${rule.lookup.column}` : 'Lookup column';
    case 'FORMULA': {
      const expr = formulaExpression(rule.formula.tokens);
      return expr ? `Formula · ${expr}` : 'Formula';
    }
    case 'GRID': {
      const { inputs, rows } = rule.grid;
      if (inputs.length === 0) return 'Grid';
      return `Grid · by ${inputs.join(', ')} · ${rows.length} rule${rows.length === 1 ? '' : 's'}`;
    }
  }
}

// ─── Small presentational helpers ─────────────────────────────────────────────

function FieldBlock({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      {hint && <p className="text-[11px] text-muted-foreground -mt-0.5">{hint}</p>}
      {children}
    </div>
  );
}

/** Grouped attribute picker — the shared vocabulary for every column choice. */
function AttrSelect({
  value,
  onChange,
  attrs,
  placeholder,
  className,
}: {
  value: string;
  onChange: (key: string) => void;
  attrs: typeof CENSUS_ATTRIBUTES;
  placeholder?: string;
  className?: string;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger className={cn('h-9 text-sm', className)}>
        <SelectValue placeholder={placeholder ?? 'Select a column'} />
      </SelectTrigger>
      <SelectContent>
        {groupAttrs(attrs).map(({ group, attrs: groupItems }) => (
          <SelectGroup key={group}>
            <SelectLabel>{group}</SelectLabel>
            {groupItems.map((a) => (
              <SelectItem key={a.key} value={a.key}>{attrLabel(a)}</SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

// ─── Builder ──────────────────────────────────────────────────────────────────

export function SiRuleBuilder({
  value,
  onChange,
}: {
  value: SiRule;
  onChange: (next: SiRule) => void;
}) {
  const activeType = RULE_TYPES.find((t) => t.value === value.type) ?? RULE_TYPES[0];
  const numericAttrs = numericCensusAttrs();

  // ── Formula token editing ──
  const tokens = value.formula.tokens;
  const setTokens = (next: FormulaToken[]) =>
    onChange({ ...value, formula: { tokens: next } });
  const pushToken = (token: FormulaToken) => setTokens([...tokens, token]);

  // ── Grid editing ──
  const { inputs, rows } = value.grid;
  const setGrid = (next: { inputs: string[]; rows: GridRuleRow[] }) =>
    onChange({ ...value, grid: next });

  /** Default match for an input: enums land on their first value, others on "any". */
  const defaultMatch = (key: string) => censusAttr(key)?.values?.[0] ?? '';

  function addInput(key: string) {
    if (!key || inputs.includes(key)) return;
    setGrid({
      inputs: [...inputs, key],
      // Existing rules gain the new column rather than being reset.
      rows: rows.map((r) => ({ ...r, match: { ...r.match, [key]: defaultMatch(key) } })),
    });
  }

  function removeInput(key: string) {
    setGrid({
      inputs: inputs.filter((k) => k !== key),
      rows: rows.map((r) => {
        const match = { ...r.match };
        delete match[key];
        return { ...r, match };
      }),
    });
  }

  function addRow() {
    setGrid({
      inputs,
      rows: [
        ...rows,
        {
          id: `si-rule-${Date.now()}-${rows.length}`,
          match: Object.fromEntries(inputs.map((k) => [k, defaultMatch(k)])),
          outputKind: 'value',
          output: '',
        },
      ],
    });
  }

  function patchRow(id: string, patch: Partial<GridRuleRow>) {
    setGrid({ inputs, rows: rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  }

  const unusedInputs = CENSUS_ATTRIBUTES.filter((a) => !inputs.includes(a.key));
  const nextInputKey = unusedInputs[0]?.key ?? '';

  return (
    <div className="flex flex-col gap-4">
      {/* ── Type ── */}
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs font-medium">Type</Label>
        <div className="flex items-center bg-muted rounded-xl p-1 w-fit">
          {RULE_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => onChange({ ...value, type: t.value })}
              className={cn(
                'px-2.5 py-1 rounded-[10px] text-[11px] font-medium transition-all whitespace-nowrap',
                value.type === t.value
                  ? 'bg-background shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground">{activeType.hint}</p>
      </div>

      {/* ── Fixed ── */}
      {value.type === 'FIXED' && (
        <FieldBlock label={`${SI_OUTPUT_COLUMN} (INR)`} hint="The fixed cover amount.">
          <Input
            type="number"
            min={0}
            step={100000}
            value={value.fixed.amount}
            onChange={(e) => onChange({ ...value, fixed: { amount: e.target.value } })}
            placeholder="e.g. 2000000"
            className="h-9 text-right tabular-nums w-56"
          />
          {value.fixed.amount && (
            <p className="text-[11px] text-muted-foreground">
              = ₹{Number(value.fixed.amount).toLocaleString('en-IN')}
            </p>
          )}
        </FieldBlock>
      )}

      {/* ── Lookup column ── */}
      {value.type === 'LOOKUP_COLUMN' && (
        <FieldBlock label="column" hint="Read the SI straight from this census column.">
          <AttrSelect
            value={value.lookup.column}
            onChange={(column) => onChange({ ...value, lookup: { column } })}
            attrs={numericAttrs}
            className="w-full max-w-md"
          />
        </FieldBlock>
      )}

      {/* ── Formula ── */}
      {value.type === 'FORMULA' && (
        <FieldBlock
          label="expr"
          hint="Add variables from the dropdown; operators and functions are the whitelist (lowercase)."
        >
          {/* Expression preview */}
          <div
            className={cn(
              'min-h-[68px] rounded-md border border-input bg-muted/20 px-3 py-2.5 text-sm break-words',
              tokens.length === 0 ? 'text-muted-foreground italic' : 'font-mono text-foreground',
            )}
          >
            {tokens.length === 0
              ? 'Empty — add a function, variable or number below.'
              : formulaExpression(tokens)}
          </div>

          {/* Variables */}
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground w-8">Var</span>
            <VarPicker attrs={numericAttrs} onAdd={(key) => pushToken({ kind: 'var', value: key })} />
          </div>

          {/* Operators */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground w-8">Op</span>
            {FORMULA_OPS.map((op) => (
              <Button
                key={op.value}
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-9 p-0 font-mono text-xs"
                onClick={() => pushToken({ kind: 'op', value: op.value })}
              >
                {op.label}
              </Button>
            ))}
          </div>

          {/* Functions + number */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground w-8">Fn</span>
            {FORMULA_FNS.map((fn) => (
              <Button
                key={fn}
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2.5 font-mono text-xs text-primary"
                onClick={() => pushToken({ kind: 'fn', value: fn })}
              >
                {fn}
              </Button>
            ))}
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground ml-2">Num</span>
            <NumPicker onAdd={(n) => pushToken({ kind: 'num', value: n })} />
          </div>

          {/* Token actions */}
          <div className="flex items-center gap-2 mt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={tokens.length === 0}
              onClick={() => setTokens(tokens.slice(0, -1))}
            >
              <Delete className="size-3.5" /> Remove last
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-muted-foreground"
              disabled={tokens.length === 0}
              onClick={() => setTokens([])}
            >
              Clear
            </Button>
          </div>
        </FieldBlock>
      )}

      {/* ── Grid ── */}
      {value.type === 'GRID' && (
        <div className="flex flex-col gap-4">
          <FieldBlock label="Input columns" hint="Choose an attribute and add it as a tag. The grid keys on these.">
            {inputs.length === 0 ? (
              <p className="text-[11px] text-muted-foreground italic">No inputs yet.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {inputs.map((key) => (
                  <span
                    key={key}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/5 pl-2.5 pr-1.5 py-1 text-[11px] font-medium text-primary"
                  >
                    {key}
                    <button
                      type="button"
                      onClick={() => removeInput(key)}
                      className="rounded-full p-0.5 hover:bg-primary/10 transition-colors"
                      aria-label={`Remove ${key} input`}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <AttrSelect
                key={nextInputKey}
                value={nextInputKey}
                onChange={addInput}
                attrs={unusedInputs}
                placeholder="Select an attribute"
                className="flex-1 max-w-md"
              />
              <Button
                type="button"
                size="sm"
                className="h-9 gap-1.5 text-xs shrink-0"
                disabled={!nextInputKey}
                onClick={() => addInput(nextInputKey)}
              >
                <Plus className="size-3.5" /> Add input
              </Button>
            </div>
          </FieldBlock>

          <FieldBlock label="Output column" hint={`Fixed by the use-site: ${SI_OUTPUT_COLUMN}.`}>
            <Input
              value={SI_OUTPUT_COLUMN}
              readOnly
              className="h-9 w-full max-w-md bg-muted/30 text-muted-foreground"
            />
          </FieldBlock>

          <FieldBlock
            label="Rules"
            hint={inputs.length === 0
              ? 'Add at least one input column.'
              : 'One row = one combination → an output value.'}
          >
            {inputs.length > 0 && (
              <>
                <div className="rounded-xl border border-border overflow-hidden">
                  <table className="w-full text-[11.5px]">
                    <thead>
                      <tr className="bg-muted/30 border-b border-border/60">
                        {inputs.map((key) => (
                          <th key={key} className="text-left px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap">
                            {key}
                          </th>
                        ))}
                        <th className="text-left px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap">
                          {SI_OUTPUT_COLUMN}
                        </th>
                        <th className="w-9" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {rows.length === 0 ? (
                        <tr>
                          <td colSpan={inputs.length + 2} className="px-3 py-4 text-center text-[11px] text-muted-foreground italic">
                            No rules yet — add one below.
                          </td>
                        </tr>
                      ) : rows.map((row) => (
                        <tr key={row.id}>
                          {inputs.map((key) => {
                            const attr = censusAttr(key);
                            return (
                              <td key={key} className="px-3 py-2">
                                {attr?.values ? (
                                  <Select
                                    value={row.match[key] || 'any'}
                                    onValueChange={(v) =>
                                      patchRow(row.id, { match: { ...row.match, [key]: v === 'any' ? '' : v } })
                                    }
                                  >
                                    <SelectTrigger className="h-8 text-xs w-full min-w-[92px]">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="any">any</SelectItem>
                                      {attr.values.map((v) => (
                                        <SelectItem key={v} value={v}>{v}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <Input
                                    value={row.match[key] ?? ''}
                                    onChange={(e) =>
                                      patchRow(row.id, { match: { ...row.match, [key]: e.target.value } })
                                    }
                                    placeholder="value / any"
                                    className="h-8 text-xs w-full min-w-[92px]"
                                  />
                                )}
                              </td>
                            );
                          })}
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1.5">
                              <Select
                                value={row.outputKind}
                                onValueChange={(v) => patchRow(row.id, { outputKind: v as 'value' | 'expr' })}
                              >
                                <SelectTrigger className="h-8 text-xs w-[84px] shrink-0">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="value">value</SelectItem>
                                  <SelectItem value="expr">expr</SelectItem>
                                </SelectContent>
                              </Select>
                              <Input
                                value={row.output}
                                onChange={(e) => patchRow(row.id, { output: e.target.value })}
                                placeholder={row.outputKind === 'value' ? '1000000' : 'annual_salary * 3'}
                                className={cn('h-8 text-xs flex-1 min-w-[120px]', row.outputKind === 'value' && 'text-right tabular-nums')}
                                {...(row.outputKind === 'value' ? { inputMode: 'numeric' as const } : {})}
                              />
                            </div>
                          </td>
                          <td className="px-1 py-2">
                            <button
                              type="button"
                              onClick={() => setGrid({ inputs, rows: rows.filter((r) => r.id !== row.id) })}
                              className="rounded p-1 text-muted-foreground hover:text-destructive transition-colors"
                              aria-label="Remove rule"
                            >
                              <X className="size-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Button type="button" size="sm" className="h-9 gap-1.5 text-xs self-start" onClick={addRow}>
                  <Plus className="size-3.5" /> Add rule
                </Button>
              </>
            )}
          </FieldBlock>
        </div>
      )}
    </div>
  );
}

// ─── Formula sub-pickers ──────────────────────────────────────────────────────

/** Variable dropdown + add. Local state so the pick isn't committed until added. */
function VarPicker({
  attrs,
  onAdd,
}: {
  attrs: typeof CENSUS_ATTRIBUTES;
  onAdd: (key: string) => void;
}) {
  const [key, setKey] = useState(attrs[0]?.key ?? '');
  return (
    <>
      <AttrSelect value={key} onChange={setKey} attrs={attrs} className="w-56" />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 w-9 p-0"
        disabled={!key}
        onClick={() => onAdd(key)}
        aria-label="Add variable to expression"
      >
        <Plus className="size-3.5" />
      </Button>
    </>
  );
}

/** Number input + add. */
function NumPicker({ onAdd }: { onAdd: (n: string) => void }) {
  const [num, setNum] = useState('');
  const commit = () => {
    const trimmed = num.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setNum('');
  };
  return (
    <>
      <Input
        value={num}
        onChange={(e) => setNum(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
        }}
        inputMode="decimal"
        placeholder="value"
        className="h-8 w-28 text-xs tabular-nums"
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 w-9 p-0"
        disabled={!num.trim()}
        onClick={commit}
        aria-label="Add number to expression"
      >
        <Plus className="size-3.5" />
      </Button>
    </>
  );
}