"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { MoreHorizontal, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { desktopMoreDestinations, desktopPrimaryDestinations, desktopSections, type NavRole } from "@aivo/nav-registry";
import { cn } from "@/lib/cn";
import { iconFor } from "./nav-config";
import { NavEntry, NavSectionHeading, isActive, visibleDestinations, type NavContext } from "./navPrimitives";
import { AivoLogo } from "@/components/brand/AivoLogo";

const COLLAPSE_KEY = "aivo_sidebar_collapsed";

/**
 * The 256px persistent sidebar (≥1024px), collapsible to a 72px icon rail.
 *
 * One component for every role: the sections, the order and the badges all come
 * from the navigation registry, and the role accent is a token — this replaced
 * a shared `Sidebar` and a separate hand-maintained `ParentSidebar` that had
 * drifted apart.
 */
export function DesktopSidebar({
  role,
  ctx,
  footer,
}: {
  role: NavRole;
  ctx: NavContext;
  /** Role-specific extra (the parent shell puts its encouragement card here). */
  footer?: React.ReactNode;
}) {
  const t = useTranslations();
  const [collapsed, setCollapsed] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);

  React.useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      /* storage unavailable (private mode) — stay expanded */
    }
  }, []);

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const primaryIds = new Set(desktopPrimaryDestinations(role).map((destination) => destination.id));
  const moreIds = new Set(desktopMoreDestinations(role).map((destination) => destination.id));
  const sections = desktopSections(role).map((group) => ({
    ...group,
    items: visibleDestinations(group.items, ctx).filter((destination) => primaryIds.has(destination.id)),
  })).filter((group) => group.items.length > 0);
  const overflowSections = desktopSections(role).map((group) => ({
    ...group,
    items: visibleDestinations(group.items, ctx).filter((destination) => moreIds.has(destination.id)),
  })).filter((group) => group.items.length > 0);

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-e border-default bg-card lg:flex",
        collapsed ? "w-[72px]" : "w-[256px]",
      )}
      data-collapsed={collapsed ? "true" : "false"}
    >
      <div className={cn("flex h-16 items-center gap-2", collapsed ? "justify-center px-2" : "px-5")}>
        {collapsed ? null : (
          <AivoLogo className="h-7 w-auto" />
        )}
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
          className="ms-auto grid size-9 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {collapsed ? <PanelLeftOpen className="size-[18px]" aria-hidden /> : <PanelLeftClose className="size-[18px]" aria-hidden />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label={t("nav.primary")}>
        {sections.map(({ section, items }) => (
          <div key={section}>
            {collapsed ? <div className="my-2 border-t border-subtle" /> : <NavSectionHeading section={section} />}
            <ul className="flex flex-col gap-0.5">
              {items.map((destination) => (
                <li key={destination.id}>
                  {collapsed ? (
                    <CollapsedEntry destination={destination} ctx={ctx} />
                  ) : (
                    <NavEntry destination={destination} ctx={ctx} variant="sidebar" />
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {overflowSections.length > 0 ? (
          <div>
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-controls={moreOpen ? "desktop-sidebar-more" : undefined}
              onClick={() => setMoreOpen((open) => !open)}
              className={cn(
                "flex min-h-[--nav-tap-min] w-full items-center gap-3 rounded-xl px-3 text-sm font-bold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                collapsed && "justify-center px-0",
              )}
            >
              <MoreHorizontal className="size-5 shrink-0" aria-hidden />
              {collapsed ? <span className="sr-only">{t("nav.more")}</span> : <span>{t("nav.more")}</span>}
            </button>
            {moreOpen ? (
              <div id="desktop-sidebar-more" className="mt-1">
                {overflowSections.map(({ section, items }) => (
                  <div key={section}>
                    {collapsed ? <div className="my-2 border-t border-subtle" /> : <NavSectionHeading section={section} />}
                    <ul className="flex flex-col gap-0.5">
                      {items.map((destination) => (
                        <li key={destination.id}>
                          {collapsed ? (
                            <CollapsedEntry destination={destination} ctx={ctx} />
                          ) : (
                            <NavEntry destination={destination} ctx={ctx} variant="sidebar" />
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </nav>

      {collapsed ? null : footer}
    </aside>
  );
}

/** Icon-only rail entry: the label survives as the accessible name + tooltip. */
function CollapsedEntry({
  destination,
  ctx,
}: {
  destination: Parameters<typeof NavEntry>[0]["destination"];
  ctx: NavContext;
}) {
  const t = useTranslations();
  const Icon = iconFor(destination);
  const label = t(destination.labelKey);
  const badge = ctx.badge(destination);
  const active = isActive(destination, ctx.pathname, ctx.activeDestinationId);
  const href = destination.route.includes("[")
    ? ctx.activeLearnerId
      ? destination.route.replace(/\[[^\]]+\]/g, ctx.activeLearnerId)
      : ""
    : destination.route;

  const className = cn(
    "relative grid h-11 w-full place-items-center rounded-full transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
    active ? "bg-ws-pill text-ws-pill-fg" : "text-muted-strong hover:bg-ws-pill-hover hover:text-ink",
  );

  const inner = (
    <>
      <Icon className="size-5" aria-hidden />
      {badge ? (
        <span className="absolute end-1.5 top-1 grid h-[15px] min-w-[15px] place-items-center rounded-full bg-pink-500 px-1 text-xs font-extrabold text-white">
          {badge}
        </span>
      ) : null}
      <span className="sr-only">{label}</span>
    </>
  );

  if (!href) {
    return (
      <span aria-disabled="true" title={t("nav.needsLearner")} className={cn(className, "cursor-not-allowed text-muted-faint")}>
        {inner}
      </span>
    );
  }

  return (
    <Link href={href} title={label} aria-current={active ? "page" : undefined} className={className}>
      {inner}
    </Link>
  );
}
