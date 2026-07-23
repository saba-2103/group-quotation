import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"
import type { RfqBundle, ValidationReceipt, ProductPin } from '@/lib/types';

// Register the semantic type-ramp tokens (see globals.css) as font-size
// utilities so tailwind-merge classifies them as sizes, not text colors.
// Without this, cn('text-caption text-muted-foreground') would drop the size
// class (both read as text-color) — the custom names don't match twMerge's
// built-in t-shirt-size pattern the way text-2xs/3xs/4xs did.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{
        text: [
          'display',
          'heading-lg', 'heading', 'heading-sm',
          'body-lg', 'body', 'body-sm',
          'caption', 'caption-sm',
          'micro',
        ],
      }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// ─── Freeze helpers ───────────────────────────────────────────────────────────

/** Deterministic hash — not cryptographic; sufficient for config-change detection. */
function djb2(str: string): string {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = (h * 33) ^ str.charCodeAt(i);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Build a ValidationReceipt for the given version.
 * Hashes the version id + plan ids + plan product codes so it changes
 * if any plan is added, removed, or its product code changes.
 */
export function generateValidationReceipt(
  bundle: RfqBundle,
  versionId: string
): ValidationReceipt {
  const version = bundle.quoteVersions.find((v) => v.id === versionId);
  const plans = bundle.plans.filter((p) => p.quoteVersionId === versionId);

  const configSeed = JSON.stringify({
    versionId,
    versionNo: version?.versionNo ?? 0,
    plans: plans.map((p) => ({ planId: p.planId, productCode: p.productCode ?? '' })),
  });

  const configHash = djb2(configSeed);

  const productPins: ProductPin[] = plans.map((p) => ({
    productCode: p.productCode ?? 'UNSET',
    filedVersion: 'v1',
    contentHash: djb2(`${p.planId}:${p.productCode ?? ''}`),
  }));

  return {
    configHash,
    productPins,
    validatedAt: new Date().toISOString(),
  };
}
