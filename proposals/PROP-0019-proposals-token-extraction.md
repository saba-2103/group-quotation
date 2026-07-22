---
id: PROP-0019
title: Faithfully extract inline styling values in policy/proposals into shadcn-style tokens (zero visual regression)
status: draft
proposer: agent:propose
created: 2026-07-22
category: component
impact: medium
effort: l
evidence:
  - src/app/globals.css:19-140   # existing shadcn tokens (Tailwind v4, hex, @theme inline)
  - src/app/(shell)/policy/proposals/**/*.tsx
  - src/app/(shell)/layout.tsx
  - "text-[10px] ×404, text-[11px] ×191, text-[9px] ×47 (grep)"
  - "bg-amber-50/text-amber-700/border-amber-200 triads ×~350; red/green/emerald/blue/violet/teal ×~700 (grep)"
  - "35 inline style={{}} objects incl #f1f1f3, #f4f4f5, #f0fdf4, header gradient, dot-grid, box-shadows"
related: []
pr: null
---

## Problem
The `policy/proposals` pages (~30 tsx files) plus the shell layout carry a large amount of hardcoded styling that bypasses the design system:
- **Micro type scale not in Tailwind:** `text-[10px]` ×404, `text-[11px]` ×191, `text-[9px]` ×47 (~642 bracketed sizes).
- **Status color triads inline:** `bg-{c}-50 text-{c}-700 border-{c}-200` pasted ~1000+ times — amber (pending/warning), red (rejected/expired), green **and** emerald (success — drifting), blue (info), violet/teal/orange (category accents). e.g. `census-tab.tsx:592`, `members-tab.tsx:42/54`, `invoice-tab.tsx:477`, `history-tab.tsx:70-80`, `page.tsx:68`.
- **35 inline `style={{}}`** with raw hex/gradients/shadows/layout magic numbers (`#f1f1f3`, `#f4f4f5`, `#f0fdf4`, header `linear-gradient`, dot-grid radial, `boxShadow`, `ROW_H`, `HEADER_H`, `height: 61`, kanban col widths).

Note: shadcn tokens already exist (`--warning`, `--success`, `--destructive` etc. in `globals.css`), but they are the *solid* ~500 values — the badge triads use soft `-50/-200/-700` shades that map to none of them.

## Proposed change
**Faithful extraction, shadcn-first.** No existing shadcn token is renamed, revalued, or removed. Rule of precedence when swapping a hardcoded value:
1. **If it is semantically an existing shadcn token, always swap to that token** — even when the swap is not pixel-identical (user directive). e.g. `text-zinc-500`→`text-muted-foreground` (exact: both `#71717a`, zero regression); `text-gray-500`/`text-gray-600`→`text-muted-foreground`, `border-gray-200`→`border-border` (near, tiny intentional shift — call these out in the PR). Prefer `--warning`/`--success`/`--destructive`/`--muted`/`--border` wherever a value is really one of those.
2. **Otherwise, add a new token that aliases the exact current value** (the gaps shadcn doesn't cover — soft status triads, micro type scale, layout numbers).
- Add tokens in `globals.css` following the repo's Tailwind-v4 convention (base var in `:root`, registered in `@theme inline`):
  - Type scale: `--text-3xs` (10px), `--text-2xs` (11px), plus 9px → utilities `text-3xs`/`text-2xs`.
  - Soft status surfaces per color: `--{color}-subtle` (=`-50`), `--{color}-strong-foreground` (=`-700`), `--{color}-border` (=`-200`), holding today's exact palette hex. Keep green and emerald as **separate** tokens (no merge).
  - Surface/decoration: `--surface-subtle` (`#f4f4f5`), header `--gradient-panel`, `--shadow-card`, dot-grid — exact literals.
  - Layout: `--row-height`, `--table-header-height`, `--kanban-col-width` = current numbers.
- Swap inline classes/`style={{}}` for the new tokens mechanically.
- **Same value in light and dark** — new tokens are NOT added to `.dark` (the hardcoded classes don't change in dark today), so dark mode is unaffected.

**Out of scope (separate passes, need visual sign-off):** merging green↔emerald success colors into one token; adding dark-mode values; normalizing padding/radius drift.

**Verification:** newly-added tokens compile to identical computed values → diff compiled CSS before/after + before/after screenshots of key proposal tabs; any nonzero diff there is an extraction bug. The shadcn-token swaps in precedence rule (1) may carry a small, *intended* delta (gray→muted); those are listed explicitly in the PR for sign-off and are the only expected pixel changes.

## Alternatives considered
- **Keep gray/zinc literal to stay pixel-perfect:** rejected per user directive — always swap to the existing shadcn token so these pages actually follow the design system; the tiny gray→muted delta is accepted and disclosed.
- **Merge green+emerald into one `--success` while extracting:** still deferred — that collapses two visibly different colors and needs sign-off.
- **Do nothing:** inline values keep multiplying and future theming can't reach these pages; drift (green vs emerald) silently worsens.
- **Component-only fix** (Badge/Label primitives without tokens): still needs the underlying token values; primitives can layer on top afterward.
