"use client";

import { useEffect, useState, useCallback } from "react";
import { X, RefreshCw, Database, AlertCircle, ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";

// ─── Types ────────────────────────────────────────────────────────────────────

interface OpenApiPath {
  path: string;
  methods: {
    method: string;
    operationId?: string;
    summary?: string;
    tags?: string[];
  }[];
}

interface ParsedSpec {
  title: string;
  version: string;
  paths: OpenApiPath[];
  tags: string[];
}

// ─── Page → API mapping ───────────────────────────────────────────────────────

const PAGE_API_MAP: Record<string, { paths: string[]; mockOnly: string[] }> = {
  "/policy": {
    paths: ["/rfqs", "/handoffs"],
    mockOnly: ["RFQ status badges", "Profitability scores", "Milestone spine"],
  },
  "/policy/[rfqId]/[versionId]": {
    paths: [
      "/rfqs/{rfqId}/bundle",
      "/rfqs/{rfqId}",
      "/rfqs/{rfqId}/plans",
      "/rfqs/{rfqId}/plans/{planId}",
      "/handoffs",
      "/rfqs/{rfqId}/documents",
    ],
    mockOnly: [
      "Actuary pricing runs (byVersion / byPlan)",
      "Rate card results per round",
      "MPH appetite data",
      "Grade headcount allocations",
      "Negotiation log",
      "Claims experience",
    ],
  },
  "/policy/[rfqId]/plans/new": {
    paths: ["/rfqs/{rfqId}/plans", "/rfqs/{rfqId}/plans/{planId}"],
    mockOnly: ["Product catalog", "Rate card catalog", "Plan templates"],
  },
  "/rfqs": {
    paths: ["/rfqs", "/rfqs/{rfqId}"],
    mockOnly: ["Broker / channel metadata", "Sales owner list"],
  },
};

function matchPageKey(pathname: string): string {
  if (/\/policy\/[^/]+\/plans\/new/.test(pathname)) return "/policy/[rfqId]/plans/new";
  if (/\/policy\/[^/]+\/[^/]+/.test(pathname)) return "/policy/[rfqId]/[versionId]";
  if (/\/policy\/[^/]+/.test(pathname)) return "/policy/[rfqId]";
  if (/\/policy/.test(pathname)) return "/policy";
  if (/\/rfqs/.test(pathname)) return "/rfqs";
  return "/policy";
}

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  open: boolean;
  onClose: () => void;
}

const SWAGGER_JSON_URL = "https://group-pas-dev.anairacloud.com/v3/api-docs";

export function ApiInspectorModal({ open, onClose }: Props) {
  const pathname = usePathname();
  const [spec, setSpec] = useState<ParsedSpec | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedTags, setExpandedTags] = useState<Set<string>>(new Set());

  const pageKey = matchPageKey(pathname);
  const pageConfig = PAGE_API_MAP[pageKey] ?? { paths: [], mockOnly: [] };

  const fetchSpec = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(SWAGGER_JSON_URL, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();

      const paths: OpenApiPath[] = Object.entries(
        (json.paths ?? {}) as Record<string, Record<string, { operationId?: string; summary?: string; tags?: string[] }>>
      ).map(([path, methods]) => ({
        path,
        methods: Object.entries(methods)
          .filter(([m]) => ["get", "post", "put", "patch", "delete"].includes(m))
          .map(([method, op]) => ({
            method: method.toUpperCase(),
            operationId: op.operationId,
            summary: op.summary,
            tags: op.tags,
          })),
      }));

      const allTags = Array.from(
        new Set(paths.flatMap((p) => p.methods.flatMap((m) => m.tags ?? [])))
      ).sort();

      setSpec({
        title: json.info?.title ?? "API",
        version: json.info?.version ?? "",
        paths,
        tags: allTags,
      });
      setExpandedTags(new Set(allTags.slice(0, 2)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch spec");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) fetchSpec();
  }, [open, fetchSpec]);

  if (!open) return null;

  const METHOD_COLOR: Record<string, string> = {
    GET: "bg-sky-50 text-sky-700 border-sky-200",
    POST: "bg-green-50 text-green-700 border-green-200",
    PUT: "bg-amber-50 text-amber-700 border-amber-200",
    PATCH: "bg-orange-50 text-orange-700 border-orange-200",
    DELETE: "bg-red-50 text-red-700 border-red-200",
  };

  // Filter spec paths relevant to this page
  const relevantPaths = spec?.paths.filter((p) =>
    pageConfig.paths.some((pattern) => {
      const regex = new RegExp(
        "^" + pattern.replace(/\{[^}]+\}/g, "[^/]+") + "$"
      );
      return regex.test(p.path);
    })
  ) ?? [];

  // Group relevant paths by tag
  const byTag: Record<string, OpenApiPath[]> = {};
  for (const p of relevantPaths) {
    const tag = p.methods[0]?.tags?.[0] ?? "Other";
    byTag[tag] = [...(byTag[tag] ?? []), p];
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/30 backdrop-blur-[2px]">
      <div className="relative h-full w-[520px] bg-background border-l border-border flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5">
            <Database className="size-4 text-muted-foreground" />
            <div>
              <h2 className="text-sm font-semibold text-foreground leading-none">
                API Inspector
              </h2>
              {spec && (
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {spec.title} · v{spec.version}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={fetchSpec}
              disabled={loading}
              title="Refresh"
            >
              <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close">
              <X className="size-3.5" />
            </Button>
          </div>
        </div>

        {/* Page context pill */}
        <div className="px-5 py-2 border-b border-border/50 bg-muted/30 shrink-0">
          <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1">Current page</p>
          <code className="text-[11px] font-mono text-foreground">{pathname}</code>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loading && (
            <div className="flex flex-col items-center gap-3 py-16 text-center px-6">
              <RefreshCw className="size-6 text-muted-foreground/40 animate-spin" />
              <p className="text-sm text-muted-foreground">Fetching API spec…</p>
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center gap-3 py-16 text-center px-6">
              <AlertCircle className="size-6 text-red-400" />
              <p className="text-sm text-red-600 font-medium">Could not load spec</p>
              <p className="text-[11px] text-muted-foreground">{error}</p>
              <Button variant="outline" size="sm" onClick={fetchSpec} className="mt-2 gap-1.5">
                <RefreshCw className="size-3" /> Retry
              </Button>
            </div>
          )}

          {spec && !loading && (
            <div className="p-5 flex flex-col gap-6">

              {/* ── APIs used on this page ─────────────────────── */}
              <section>
                <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-3">
                  APIs used on this page
                </p>
                {Object.keys(byTag).length === 0 ? (
                  <p className="text-[11px] text-muted-foreground italic">No matching paths found in spec for this page.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {Object.entries(byTag).map(([tag, paths]) => {
                      const isExpanded = expandedTags.has(tag);
                      return (
                        <div key={tag} className="rounded-xl border border-border overflow-hidden">
                          <button
                            type="button"
                            className="w-full flex items-center justify-between px-4 py-2.5 bg-muted/30 hover:bg-muted/50 transition-colors text-left"
                            onClick={() => setExpandedTags((prev) => {
                              const s = new Set(prev);
                              s.has(tag) ? s.delete(tag) : s.add(tag);
                              return s;
                            })}
                          >
                            <span className="text-[11px] font-semibold text-foreground">{tag}</span>
                            <span className="flex items-center gap-2">
                              <span className="text-[10px] text-muted-foreground">{paths.length} endpoint{paths.length !== 1 ? "s" : ""}</span>
                              {isExpanded ? <ChevronDown className="size-3.5 text-muted-foreground" /> : <ChevronRight className="size-3.5 text-muted-foreground" />}
                            </span>
                          </button>
                          {isExpanded && (
                            <div className="divide-y divide-border/40">
                              {paths.map((p) =>
                                p.methods.map((m) => (
                                  <div key={p.path + m.method} className="px-4 py-2.5 flex items-start gap-3">
                                    <span className={cn("text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 tabular-nums", METHOD_COLOR[m.method] ?? "bg-muted text-muted-foreground border-border")}>
                                      {m.method}
                                    </span>
                                    <div className="min-w-0">
                                      <code className="text-[11px] font-mono text-foreground break-all">{p.path}</code>
                                      {m.summary && (
                                        <p className="text-[10px] text-muted-foreground mt-0.5">{m.summary}</p>
                                      )}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* ── Mock / local data not in API ──────────────── */}
              {pageConfig.mockOnly.length > 0 && (
                <section>
                  <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground mb-3">
                    Data not in API (mock / local)
                  </p>
                  <div className="rounded-xl border border-border/50 bg-muted/10 divide-y divide-border/40">
                    {pageConfig.mockOnly.map((item) => (
                      <div key={item} className="px-4 py-2.5 flex items-center gap-2">
                        <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
                        <p className="text-[11px] text-foreground">{item}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* ── All paths in spec (collapsible) ──────────── */}
              <section>
                <button
                  type="button"
                  className="w-full flex items-center justify-between text-left mb-3"
                  onClick={() => setExpandedTags((prev) => {
                    const allTags = spec.tags;
                    const s = new Set(prev);
                    const allIn = allTags.every((t) => s.has("__all__" + t));
                    if (allIn) allTags.forEach((t) => s.delete("__all__" + t));
                    else allTags.forEach((t) => s.add("__all__" + t));
                    return s;
                  })}
                >
                  <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">
                    Full API spec ({spec.paths.length} paths)
                  </p>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </button>
                <div className="flex flex-col gap-2">
                  {spec.tags.map((tag) => {
                    const tagPaths = spec.paths.filter((p) =>
                      p.methods.some((m) => m.tags?.includes(tag))
                    );
                    const key = "__all__" + tag;
                    const isExpanded = expandedTags.has(key);
                    return (
                      <div key={tag} className="rounded-xl border border-border/50 overflow-hidden">
                        <button
                          type="button"
                          className="w-full flex items-center justify-between px-4 py-2 bg-muted/20 hover:bg-muted/40 transition-colors text-left"
                          onClick={() => setExpandedTags((prev) => {
                            const s = new Set(prev);
                            s.has(key) ? s.delete(key) : s.add(key);
                            return s;
                          })}
                        >
                          <span className="text-[11px] font-medium text-muted-foreground">{tag}</span>
                          <span className="flex items-center gap-2">
                            <span className="text-[10px] text-muted-foreground/60">{tagPaths.length}</span>
                            {isExpanded ? <ChevronDown className="size-3 text-muted-foreground/60" /> : <ChevronRight className="size-3 text-muted-foreground/60" />}
                          </span>
                        </button>
                        {isExpanded && (
                          <div className="divide-y divide-border/30">
                            {tagPaths.map((p) =>
                              p.methods
                                .filter((m) => m.tags?.includes(tag))
                                .map((m) => (
                                  <div key={p.path + m.method} className="px-4 py-2 flex items-start gap-3">
                                    <span className={cn("text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0", METHOD_COLOR[m.method] ?? "bg-muted text-muted-foreground border-border")}>
                                      {m.method}
                                    </span>
                                    <div className="min-w-0">
                                      <code className="text-[10px] font-mono text-muted-foreground break-all">{p.path}</code>
                                      {m.summary && (
                                        <p className="text-[9px] text-muted-foreground/70 mt-0.5">{m.summary}</p>
                                      )}
                                    </div>
                                  </div>
                                ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
