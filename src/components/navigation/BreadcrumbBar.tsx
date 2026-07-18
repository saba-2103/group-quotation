"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { useAppContext } from "@/components/providers/AppContextProvider";
import { useBreadcrumbStore } from "@/stores/breadcrumbStore";
import type { NavigationItem } from "@shared/types";

interface Crumb {
    label: string;
    href: string;
    current: boolean;
}

/** Look up an exact path in the nav config (parent or child level). */
function findNavLabel(path: string, items: NavigationItem[]): string | undefined {
    for (const item of items) {
        if (item.url === path) return item.label;
        for (const sub of item.subMenuItems ?? []) {
            if (sub.url === path) return sub.label;
        }
    }
    return undefined;
}

/**
 * Resolve the best href for a breadcrumb segment path.
 * If a top-level nav item has its URL nested under this path (e.g. item.url =
 * "/policy/dashboard" for path "/policy"), use that URL so clicking the crumb
 * lands on the module's dashboard rather than a bare root with no page.
 */
function resolveNavHref(path: string, items: NavigationItem[]): string {
    for (const item of items) {
        if (item.url === path) return item.url;
        if (item.url && item.url.startsWith(path + "/")) return item.url;
    }
    return path;
}

/** Format a URL segment into a human-readable label. */
function formatSegment(segment: string): string {
    // ID-like segment (e.g. rfq-001, plan-abc-1): uppercase it
    if (/^[a-z]+-\d/.test(segment)) return segment.toUpperCase();
    // Slug: title-case each word
    return segment.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/** Build a breadcrumb trail, optionally injecting virtual crumbs after specific segments. */
function buildCrumbs(
    pathname: string,
    items: NavigationItem[],
    storeLabels: Record<string, string> = {},
    insertAfterMap: Record<string, { label: string; href: string }> = {},
    storeHrefs: Record<string, string> = {},
): Crumb[] {
    const segments = pathname.split("/").filter(Boolean);
    const crumbs: Crumb[] = [];
    const lastIdx = segments.length - 1;
    segments.forEach((seg, i) => {
        // Skip the 'members' segment when it sits between a proposal ID and a member ref
        // e.g. /policy/proposals/PRO-xxx/members/ATL-M-yyy → hide 'members'
        // Keep it when it IS the last segment (the Members list page)
        if (seg === 'members' && i < lastIdx && segments[i - 1]?.startsWith('PRO-')) {
            return;
        }
        const path = "/" + segments.slice(0, i + 1).join("/");
        const label = storeLabels[seg] ?? findNavLabel(path, items) ?? formatSegment(seg);
        const href = storeHrefs[seg] ?? resolveNavHref(path, items);
        crumbs.push({ label, href, current: i === lastIdx });
        // Inject a virtual crumb after this segment if one is registered
        // (only when there's a following segment, so it's never the last item)
        const extra = insertAfterMap[seg];
        if (extra && i < lastIdx) {
            crumbs.push({ label: extra.label, href: extra.href, current: false });
        }
    });
    return crumbs;
}

export function BreadcrumbBar() {
    const pathname = usePathname();
    const router = useRouter();
    const { config } = useAppContext();
    const items = config?.navigation.menuItems ?? [];
    const storeLabels = useBreadcrumbStore((s) => s.labels);
    const insertAfterMap = useBreadcrumbStore((s) => s.insertAfter);
    const storeHrefs = useBreadcrumbStore((s) => s.hrefs);

    const crumbs = buildCrumbs(pathname, items, storeLabels, insertAfterMap, storeHrefs);

    // Hide breadcrumb bar entirely on dashboard pages
    const isDashboard = pathname.endsWith('/dashboard') || pathname === '/dashboard';

    const [forwardStack, setForwardStack] = useState<string[]>([]);
    // Ref flag: true while we're doing a programmatic back/forward push so we
    // don't clear forwardStack on the resulting pathname change.
    const programmaticRef = useRef(false);

    useEffect(() => {
        if (programmaticRef.current) {
            programmaticRef.current = false;
            return;
        }
        // User navigated manually — kill the stale forward stack.
        setForwardStack([]);
    }, [pathname]);

    const prevCrumb = crumbs.length >= 2 ? crumbs[crumbs.length - 2] : null;

    const handleBack = () => {
        if (!prevCrumb) return;
        programmaticRef.current = true;
        setForwardStack((s) => [...s, pathname]);
        router.push(prevCrumb.href);
    };

    const handleForward = () => {
        if (forwardStack.length === 0) return;
        programmaticRef.current = true;
        const target = forwardStack[forwardStack.length - 1];
        setForwardStack((s) => s.slice(0, -1));
        router.push(target);
    };

    if (isDashboard) return null;

    return (
        <div className="flex h-12 shrink-0 items-center justify-between px-4 border-b border-border/40">
            {/* LHS — back/fwd + breadcrumb */}
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-0.5">
                    <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={handleBack}
                        disabled={!prevCrumb}
                        aria-label="Go back"
                    >
                        <ArrowLeft className="size-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={handleForward}
                        disabled={forwardStack.length === 0}
                        className={forwardStack.length === 0 ? "opacity-50" : undefined}
                        aria-label="Go forward"
                    >
                        <ArrowRight className="size-4" />
                    </Button>
                </div>

                {crumbs.length > 0 && (
                    <Breadcrumb>
                        <BreadcrumbList>
                            {crumbs.map((crumb, i) => (
                                <React.Fragment key={crumb.href}>
                                    {i > 0 && <BreadcrumbSeparator />}
                                    <BreadcrumbItem>
                                        {crumb.current ? (
                                            <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                                        ) : (
                                            <BreadcrumbLink asChild>
                                                <Link href={crumb.href}>{crumb.label}</Link>
                                            </BreadcrumbLink>
                                        )}
                                    </BreadcrumbItem>
                                </React.Fragment>
                            ))}
                        </BreadcrumbList>
                    </Breadcrumb>
                )}
            </div>
        </div>
    );
}
