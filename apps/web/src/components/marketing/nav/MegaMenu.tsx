"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, X } from "lucide-react";
import { NAV, groupForRoute, isActive, type NavGroupId } from "./nav-model";

/**
 * Desktop mega menu.
 *
 * Client because it owns open/close state and keyboard behaviour. The panel is
 * a single centred sheet (620px max) rather than per-group dropdowns — matches
 * MW1 and keeps one focus context to manage instead of five.
 *
 * Keyboard contract: Enter/Space toggles, Escape closes and returns focus to
 * the trigger, Tab moves through the panel then out, clicking outside closes.
 */
export function MegaMenu({ visibleGroups }: { visibleGroups?: readonly NavGroupId[] }) {
  const t = useTranslations("marketing.nav");
  const pathname = usePathname();
  const [open, setOpen] = React.useState<NavGroupId | null>(null);
  const triggers = React.useRef(new Map<NavGroupId, HTMLButtonElement | null>());
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const activeGroup = groupForRoute(pathname);
  const groups = NAV.filter(
    (entry): entry is Extract<(typeof NAV)[number], { kind: "group" }> =>
      entry.kind === "group" && (!visibleGroups || visibleGroups.includes(entry.id)),
  );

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
      const target = e.target as Node;
      if (panelRef.current?.contains(target)) return;
      for (const el of triggers.current.values()) if (el?.contains(target)) return;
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

  const openGroup = groups.find((g) => g.id === open) ?? null;

  return (
    <>
      <nav aria-label={t("primaryLabel")} className="hidden items-center gap-[clamp(12px,1.5vw,28px)] min-[1101px]:flex">
        {NAV.map((entry) => {
          if (entry.kind === "link") {
            const active = isActive(entry.href, pathname);
            return (
              <Link
                key={entry.key}
                href={entry.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center whitespace-nowrap font-body text-[clamp(0.91rem,1.05vw,1.05rem)] font-semibold transition duration-fast hover:text-action hover:underline underline-offset-[0.36em] ${
                  active ? "text-action underline" : "text-ink"
                }`}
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
            <button
              key={group.id}
              ref={(el) => {
                triggers.current.set(group.id, el);
              }}
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? "marketing-megamenu" : undefined}
              aria-current={isCurrent ? "true" : undefined}
              onClick={() => setOpen(isOpen ? null : group.id)}
              className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap font-body text-[clamp(0.91rem,1.05vw,1.05rem)] font-semibold transition duration-fast hover:text-action hover:underline underline-offset-[0.36em] ${
                isOpen || isCurrent ? "text-action underline" : "text-ink"
              }`}
            >
              {t(`groups.${group.key}`)}
              <ChevronDown className={`size-3.5 transition ${isOpen ? "rotate-180" : ""}`} aria-hidden />
            </button>
          );
        })}
      </nav>

      {openGroup ? (
        <div
          id="marketing-megamenu"
          ref={panelRef}
          role="group"
          aria-label={t(`groups.${openGroup.key}`)}
          className="absolute start-1/2 top-full z-50 w-megamenu -translate-x-1/2 rounded-card border border-default bg-card p-5 shadow-md animate-fade-in rtl:translate-x-1/2"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="font-body text-xs font-extrabold uppercase tracking-[0.1em] text-muted-strong">
              {t(`groups.${openGroup.key}`)}
            </span>
            <button
              type="button"
              onClick={() => close()}
              aria-label={t("closeMenu")}
              className="grid size-7 place-items-center rounded-full bg-slate-100 text-muted transition hover:bg-slate-200"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-1.5">
            {openGroup.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href, pathname) ? "page" : undefined}
                  className="flex items-start justify-between gap-2 rounded-xl px-3 py-2.5 font-body text-sm font-bold text-ink transition duration-fast hover:bg-surface-hover hover:text-ink
                ">
                  <span className="min-w-0">
                    <span className="block">{t(`items.${item.key}`)}</span>
                    {item.description ? <span className="mt-0.5 block text-xs font-medium text-muted-strong">{t(`descriptions.${item.description}`)}</span> : null}
                  </span>
                  {item.note ? (
                    <span className="whitespace-nowrap rounded-pill border border-amber-200 bg-amber-50 px-1.5 py-px text-xs font-extrabold text-amber-700">
                      {t(`notes.${item.note}`)}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
