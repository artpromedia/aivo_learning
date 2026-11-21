"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { NAV, groupForRoute, isItemCurrent, isLinkActive, type NavGroupId } from "./nav-model";

export const NAV_LINK_CLASS =
  "inline-flex min-h-11 items-center whitespace-nowrap font-body text-[clamp(.91rem,1.05vw,1.075rem)] font-[650] leading-[1.3] text-ink underline-offset-[.36em] transition-colors hover:text-action hover:underline aria-[current]:text-action aria-[current]:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-action";

/**
 * Desktop primary navigation: direct links plus one disclosure per group,
 * each dropdown anchored under its own trigger (the reference's light menus).
 *
 * Keyboard contract: Enter/Space toggles a disclosure, Escape closes it and
 * returns focus to its trigger, Tab moves through the open panel (it follows
 * its trigger in DOM order) and out, which closes it; clicking outside closes.
 * Only one disclosure is open at a time and the open panel is
 * `#marketing-megamenu`.
 */
export function MegaMenu({ visibleGroups }: { visibleGroups?: readonly NavGroupId[] }) {
  const t = useTranslations("marketing.nav");
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = React.useState<NavGroupId | null>(null);
  const triggers = React.useRef(new Map<NavGroupId, HTMLButtonElement | null>());
  const wrappers = React.useRef(new Map<NavGroupId, HTMLDivElement | null>());
  const activeGroup = groupForRoute(pathname);

  const close = React.useCallback(
    (restoreFocus = true) => {
      const id = open;
      setOpen(null);
      if (restoreFocus && id) triggers.current.get(id)?.focus();
    },
    [open],
  );

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (wrappers.current.get(open)?.contains(e.target as Node)) return;
      close(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, close]);

  // Route change closes the menu; without this a client-side nav leaves it open
  // over the new page.
  React.useEffect(() => {
    setOpen(null);
  }, [pathname]);

  return (
    <nav
      aria-label={t("primaryLabel")}
      data-header-nav=""
      className="col-start-2 row-start-1 hidden items-center justify-self-center gap-[clamp(12px,1.5vw,28px)] min-[1100px]:flex min-[1100px]:group-data-[crowded=true]/bar:hidden"
    >
      {NAV.map((entry) => {
        if (entry.kind === "link") {
          return (
            <Link
              key={entry.key}
              href={entry.href}
              aria-current={isLinkActive(entry.href, pathname) ? "page" : undefined}
              className={NAV_LINK_CLASS}
            >
              {t(`items.${entry.key}`)}
            </Link>
          );
        }
        if (visibleGroups && !visibleGroups.includes(entry.id)) return null;
        const group = entry;
        const isOpen = open === group.id;
        const isCurrent = activeGroup === group.id;
        return (
          <div
            key={group.id}
            ref={(el) => {
              wrappers.current.set(group.id, el);
            }}
            className="relative"
            onBlur={(e) => {
              if (isOpen && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(null);
            }}
          >
            <button
              ref={(el) => {
                triggers.current.set(group.id, el);
              }}
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? "marketing-megamenu" : undefined}
              aria-current={isCurrent ? "true" : undefined}
              onClick={() => setOpen(isOpen ? null : group.id)}
              className={`${NAV_LINK_CLASS} gap-[.42em] ${isOpen ? "text-action" : ""}`}
            >
              {t(`groups.${group.key}`)}
              <ChevronDown className={`size-[.95em] transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {isOpen ? (
              <div
                id="marketing-megamenu"
                role="group"
                aria-label={t(`groups.${group.key}`)}
                className="absolute -start-3 top-full z-50 min-w-max rounded-xl border border-default bg-card px-3 py-1.5 shadow-lg"
              >
                <ul className="grid">
                  {group.items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={isItemCurrent(item.href, group.items, pathname) ? "page" : undefined}
                        className={`${NAV_LINK_CLASS} w-full gap-2`}
                      >
                        {t(`items.${item.key}`)}
                        {item.note ? (
                          <span className="whitespace-nowrap rounded-pill border border-default px-1.5 py-px text-xs font-bold text-muted-strong">
                            {t(`notes.${item.note}`)}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
