"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { MoreHorizontal } from "lucide-react";
import { phoneTabs, type NavRole } from "@aivo/nav-registry";
import { NavEntry, visibleDestinations, type NavContext } from "./navPrimitives";

/**
 * The <834px chrome: four labeled tabs plus More.
 *
 * Before this component the web app had NO navigation at all below 1024px —
 * the sidebar was `hidden … lg:flex` and nothing replaced it, so a parent on a
 * phone could reach a page only by typing its URL. Tabs carry visible labels
 * (never icon-only), 44px targets and the device safe area.
 */
export function MobileBottomNav({
  role,
  ctx,
  onOpenMore,
  moreOpen,
}: {
  role: NavRole;
  ctx: NavContext;
  onOpenMore: () => void;
  moreOpen: boolean;
}) {
  const t = useTranslations();
  const tabs = visibleDestinations(phoneTabs(role), ctx);

  return (
    <nav
      aria-label={t("nav.primary")}
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 flex min-w-0 items-stretch gap-1 border-t border-default bg-card px-1.5 pt-1 min-[834px]:hidden"
    >
      {tabs.map((destination) => (
        <NavEntry key={destination.id} destination={destination} ctx={ctx} variant="tab" />
      ))}
      <button
        type="button"
        onClick={onOpenMore}
        aria-haspopup="dialog"
        aria-expanded={moreOpen}
        className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 font-bold text-muted-strong hover:bg-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <MoreHorizontal className="size-5" aria-hidden />
        <span className="text-xs leading-tight">{t("nav.more")}</span>
      </button>
    </nav>
  );
}
