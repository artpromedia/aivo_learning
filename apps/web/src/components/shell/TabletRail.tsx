"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { MoreHorizontal } from "lucide-react";
import { drawerDestinations, railDestinations, type NavRole } from "@aivo/nav-registry";
import { NavEntry, visibleDestinations, type NavContext } from "./navPrimitives";
import { AivoLogo } from "@/components/brand/AivoLogo";

/**
 * The 834–1023px chrome: an 88px rail of icon + label entries for the priority
 * destinations, with everything else one tap away behind More.
 *
 * Labels are always visible and never below 11px — the old native rail rendered
 * them at 9px, which is unreadable and below the type-scale floor.
 */
export function TabletRail({
  role,
  ctx,
  onOpenMore,
}: {
  role: NavRole;
  ctx: NavContext;
  onOpenMore: () => void;
}) {
  const t = useTranslations();
  const rail = visibleDestinations(railDestinations(role), ctx);
  const overflow = visibleDestinations(drawerDestinations(role), ctx);

  return (
    <nav
      aria-label={t("nav.primary")}
      className="sticky top-0 hidden h-screen w-[88px] shrink-0 flex-col items-center gap-1 overflow-y-auto border-e border-default bg-card py-3 min-[834px]:flex min-[1024px]:hidden"
    >
      <AivoLogo className="mb-2 h-6 w-auto" />
      {rail.map((destination) => (
        <NavEntry key={destination.id} destination={destination} ctx={ctx} variant="rail" />
      ))}
      {overflow.length > 0 ? (
        <button
          type="button"
          onClick={onOpenMore}
          aria-haspopup="dialog"
          className="mt-auto flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 font-bold text-muted-strong hover:bg-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <MoreHorizontal className="size-5" aria-hidden />
          <span className="text-xs leading-tight">{t("nav.more")}</span>
        </button>
      ) : null}
    </nav>
  );
}
