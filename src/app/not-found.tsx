'use client';

import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex h-screen w-full flex-col items-center justify-center gap-8 bg-background select-none">
      {/* Glyphs */}
      <div className="relative flex items-end gap-1 leading-none">
        <span className="text-[11rem] font-black tracking-tighter text-foreground/[0.06]">4</span>
        <span className="relative bottom-3 text-[5rem] font-black tracking-tighter text-foreground/20">0</span>
        <span className="text-[11rem] font-black tracking-tighter text-foreground/[0.06]">4</span>
        {/* Floating label */}
        <span className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold uppercase tracking-[0.3em] text-muted-foreground">
          Not found
        </span>
      </div>

      {/* Message */}
      <div className="text-center space-y-1.5">
        <p className="text-sm text-foreground font-medium">
          This page doesn&rsquo;t exist.
        </p>
        <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
          The link may be broken, or the page may have moved.
        </p>
      </div>

      {/* Action */}
      <Link
        href="/home/dashboard"
        className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground shadow-xs transition-colors hover:bg-muted"
      >
        Go home
      </Link>
    </div>
  );
}
