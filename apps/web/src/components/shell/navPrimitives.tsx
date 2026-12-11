"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { NavDestination } from "@aivo/nav-registry";
import { cn } from "@/lib/cn";
import { hrefFor, iconFor } from "./nav-config";

export interface NavContext {
  /** Current pathname, for aria-current. */
  pathname: string;
  /** Learner the shell is scoped to; resolves `[learnerId]` routes. */
  activeLearnerId?: string | null;
  /** Live unread count for a destination's badge source, or null. */
  badge: (destination: NavDestination) => string | null;
  /**
   * The single most-specific destination matching `pathname` among the role's
   * destinations, preventing dual active highlights when both `/parent/learners`
   * and `/parent/learners/[learnerId]/iep` prefix-match the current path.
   */
  activeDestinationId?: string | null;
  /** Shell-level filter over the registry (tenant rollout); absent = every destination. */
  visible?: (destination: NavDestination) => boolean;
}

/** The registry destinations this shell actually shows. */
export function visibleDestinations(destinations: readonly NavDestination[], ctx: NavContext): NavDestination[] {
  return ctx.visible ? destinations.filter(ctx.visible) : [...destinations];
}

export function isActive(destination: NavDestination, pathname: string, activeDestinationId?: string | null): boolean {
  if (activeDestinationId !== undefined) {
    return activeDestinationId === destination.id;
  }
  const patternParts = destination.route.split("/").filter(Boolean);
  const pathParts = pathname.split("/").filter(Boolean);
  if (!patternParts.length || pathParts.length < patternParts.length) return false;
  return patternParts.every((part, i) =>
    part.startsWith("[") && part.endsWith("]") ? true : part === pathParts[i],
  );
}

/**
 * Pick the single most-specific matching destination (longest matching segment
 * count, breaking ties by static-segment count) so parent prefix routes such as
 * `/parent/learners` do not stay highlighted alongside `/parent/learners/[learnerId]/iep`.
 */
export function mostSpecificActiveId(destinations: readonly NavDestination[], pathname: string): string | null {
  let bestId: string | null = null;
  let bestDepth = -1;
  let bestStatic = -1;
  for (const dest of destinations) {
    if (!isActive(dest, pathname)) continue;
    const parts = dest.route.split("/").filter(Boolean);
    const depth = parts.length;
    const staticCount = parts.filter((p) => !(p.startsWith("[") && p.endsWith("]"))).length;
    if (depth > bestDepth || (depth === bestDepth && staticCount > bestStatic)) {
      bestId = dest.id;
      bestDepth = depth;
      bestStatic = staticCount;
    }
  }
  return bestId;
}

/**
 * A navigation entry. When a learner-scoped destination has no learner
 * selected yet, it renders as a disabled control WITH a reason rather than
 * vanishing or linking somewhere that would 404.
 */
export function NavEntry({
  destination,
  ctx,
  variant,
  onNavigate,
}: {
  destination: NavDestination;
  ctx: NavContext;
  /** sidebar = icon + label row · rail = stacked icon over label · tab = bottom tab */
  variant: "sidebar" | "rail" | "tab" | "menu";
  onNavigate?: () => void;
}) {
  const t = useTranslations();
  const Icon = iconFor(destination);
  const href = hrefFor(destination, ctx.activeLearnerId);
  const label = t(destination.labelKey);
  const badge = ctx.badge(destination);
  const active = isActive(destination, ctx.pathname, ctx.activeDestinationId);
  const unavailableReason = href ? null : t("nav.needsLearner");

  const shared =
    "relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors";

  const layout =
    variant === "sidebar" || variant === "menu"
      ? "flex items-center gap-3 rounded-full px-3.5 py-2.5 text-sm min-h-[--nav-tap-min]"
      : variant === "rail"
        ? "flex w-full flex-col items-center gap-1 rounded-ws-row px-1 py-2 text-center min-h-[--nav-tap-min]"
        : "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 min-h-[--nav-tap-min]";

  const stacked = variant === "rail" || variant === "tab";
  // Rows take the charcoal pill; stacked rail/tab entries carry it on the icon
  // so the label stays legible on the light chrome.
  const tone = active
    ? stacked
      ? "font-extrabold text-ink"
      : "bg-ws-pill font-extrabold text-ws-pill-fg"
    : "font-bold text-muted-strong hover:bg-ws-pill-hover hover:text-ink";

  const iconSize = variant === "sidebar" || variant === "menu" ? "size-[18px]" : "size-5";
  // 11px is the floor from the type scale — bottom tabs and rail labels are
  // always visible and never smaller than this.
  const labelClass =
    variant === "rail" || variant === "tab"
      ? "min-w-0 max-w-full truncate text-xs leading-tight"
      : "flex-1 text-start";

  const content = (
    <>
      <span
        className={cn(
          "relative",
          stacked && "grid h-7 w-12 place-items-center rounded-full",
          stacked && active && "bg-ws-pill text-ws-pill-fg",
        )}
      >
        <Icon className={cn(iconSize, "shrink-0")} aria-hidden />
        {badge && (variant === "rail" || variant === "tab") ? (
          <span className="absolute -end-0.5 -top-1.5 grid h-[15px] min-w-[15px] place-items-center rounded-full bg-pink-500 px-1 text-xs font-extrabold text-white">
            {badge}
          </span>
        ) : null}
      </span>
      <span className={cn(labelClass, variant === "tab" && "line-clamp-1")}>{label}</span>
      {badge && (variant === "sidebar" || variant === "menu") ? (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-pink-500 px-1.5 text-xs font-extrabold text-white">
          {badge}
        </span>
      ) : null}
    </>
  );

  if (unavailableReason) {
    return (
      <span
        aria-disabled="true"
        title={unavailableReason}
        className={cn(shared, layout, "cursor-not-allowed font-bold text-muted-faint")}
      >
        {content}
        <span className="sr-only">{unavailableReason}</span>
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={cn(shared, layout, tone)}
    >
      {content}
      {badge ? <span className="sr-only">{t("nav.unreadCount", { count: badge })}</span> : null}
    </Link>
  );
}

/** Sidebar / More-menu group heading. */
export function NavSectionHeading({ section }: { section: string }) {
  const t = useTranslations();
  return (
    <div className="px-3 pb-1.5 pt-3 text-xs font-extrabold uppercase tracking-[0.12em] text-muted-strong">
      {t(`nav.section.${section}`)}
    </div>
  );
}
