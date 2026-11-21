"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { NAV, isItemCurrent, isLinkActive } from "./nav-model";
import { appHostUrl } from "@/lib/marketing-links";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import type { StoreLink } from "@/lib/app-store-links";
import { MobileNavAppLink } from "@/components/marketing/app-download/MobileNavAppLink";
import { appDownloadLabels } from "@/components/marketing/app-download/labels";
import { AivoLogo } from "@/components/brand/AivoLogo";

/**
 * Mobile navigation drawer.
 *
 * Accessibility contract (asserted by e2e/tests/ui/a11y-marketing.ui.spec.ts):
 *  - focus is trapped inside the panel while open
 *  - Escape closes and focus returns to the trigger
 *  - body scroll is locked, without a layout shift from the scrollbar
 *  - every row is at least the token tap target (`hit-target`, 44px)
 *  - the slide is suppressed under prefers-reduced-motion (globals.css does this
 *    globally, and we also skip the transition class so nothing depends on it)
 *  - RTL: the panel is anchored with logical `end-0`, so it mirrors
 *
 * The full hierarchy is present — GTM requires login, start free, discovery
 * call, contextual partner action, and language selection all reachable here.
 *
 * `storeLinks` are the server-verified App Store / Google Play listings
 * (SiteHeader resolves them); the "Get the app" group renders between the
 * CTA stack and the language section and is absent when the list is empty.
 */
const DRAWER_ROW_CLASS =
  "flex min-h-11 items-center px-1 py-2.5 font-body text-base font-[650] text-ink underline-offset-[.36em] hover:text-action hover:underline aria-[current]:text-action aria-[current]:underline";

export function MobileNavDrawer({ storeLinks = [] }: { storeLinks?: readonly StoreLink[] }) {
  const t = useTranslations("marketing.nav");
  const tc = useTranslations("marketing.cta");
  const ta = useTranslations("marketing.appDownload");
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const panelRef = React.useRef<HTMLDivElement | null>(null);

  const close = React.useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  // Route change closes the drawer.
  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!open) return;

    const panel = panelRef.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    // Scroll lock without reflow: compensate for the removed scrollbar.
    const { overflow, paddingRight } = document.body.style;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;

    const focusables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null);

    focusables()[0]?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // A nested control (the language listbox) that already handled this Escape marks it
        // defaultPrevented; stopPropagation alone cannot shield a same-node document
        // listener from React's delegated handler, so this guard is the containment.
        if (e.defaultPrevented) return;
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="marketing-drawer"
        aria-label={t("openMenu")}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-default bg-canvas px-3 font-body text-base font-[650] text-ink min-[1100px]:hidden min-[1100px]:group-data-[crowded=true]/bar:inline-flex"
      >
        <Menu className="size-4" aria-hidden />
        {t("menu")}
      </button>

      {/* Portaled to <body> so the drawer always spans the viewport, independent of the
          sticky header's stacking context. */}
      {open
        ? createPortal(
            <div className="fixed inset-0 z-[60]">
              {/* Scrim: click-to-close is a convenience, Escape is the contract. */}
              <div className="absolute inset-0 bg-glass-scrim" onClick={close} aria-hidden />
              <div
                id="marketing-drawer"
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label={t("primaryLabel")}
                className="absolute end-0 top-0 flex h-full w-drawer flex-col overflow-y-auto border-s border-default bg-canvas p-5 text-ink shadow-lg"
              >
                <div className="mb-3 flex items-center justify-between border-b border-default pb-3">
                  <AivoLogo className="h-auto w-[87px]" />
                  <button
                    type="button"
                    onClick={close}
                    aria-label={t("closeMenu")}
                    className="grid size-11 place-items-center rounded-lg border border-default bg-canvas text-ink"
                  >
                    <X className="size-5" aria-hidden />
                  </button>
                </div>

                <nav aria-label={t("primaryLabel")} className="flex-1">
                  <ul className="flex flex-col">
                    {NAV.map((entry, index) =>
                      entry.kind === "link" ? (
                        <li
                          key={entry.key}
                          className={NAV[index - 1]?.kind === "group" ? "mt-2 border-t border-subtle pt-2" : undefined}
                        >
                          <Link
                            href={entry.href}
                            aria-current={isLinkActive(entry.href, pathname) ? "page" : undefined}
                            className={DRAWER_ROW_CLASS}
                          >
                            {t(`items.${entry.key}`)}
                          </Link>
                        </li>
                      ) : (
                        <li key={entry.id} className="mt-2 border-t border-subtle pt-2">
                          <h2 className="px-1 pb-1 pt-1.5 font-body text-xs font-bold uppercase tracking-[0.1em] text-muted">
                            {t(`groups.${entry.key}`)}
                          </h2>
                          <ul className="mb-2 flex flex-col">
                            {entry.items.map((item) => (
                              <li key={item.href}>
                                <Link
                                  href={item.href}
                                  aria-current={isItemCurrent(item.href, entry.items, pathname) ? "page" : undefined}
                                  className={`${DRAWER_ROW_CLASS} gap-2`}
                                >
                                  <span className="min-w-0 flex-1">{t(`items.${item.key}`)}</span>
                                  {item.note ? (
                                    <span className="whitespace-nowrap rounded-pill border border-default px-1.5 py-px text-xs font-bold text-muted-strong">
                                      {t(`notes.${item.note}`)}
                                    </span>
                                  ) : null}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </li>
                      ),
                    )}
                  </ul>
                </nav>

                <div className="flex flex-col gap-2.5 border-t border-default pt-3.5">
                  <a
                    href={appHostUrl("/signin")}
                    className="inline-flex min-h-11 items-center justify-center rounded-action border border-default font-body font-[650] text-ink hover:text-action hover:underline"
                  >
                    {tc("logIn")}
                  </a>
                  <a
                    href={appHostUrl("/signup")}
                    className="inline-flex min-h-12 items-center justify-center rounded-action bg-action px-5 font-body font-bold text-action-fg hover:bg-action-hover"
                  >
                    {tc("startFree")}
                  </a>
                </div>

                <MobileNavAppLink links={storeLinks} heading={ta("drawerHeading")} labels={appDownloadLabels(ta)} />

                <div className="mt-3 border-t border-default pt-3.5">
                  <h2 className="mb-2 font-body text-xs font-bold uppercase tracking-[0.1em] text-muted">
                    {t("language")}
                  </h2>
                  {/* The shared, contract-driven switcher replaces the hand-coded English/العربية
                      pair: all published locales, native names, and the same keyboard and
                      screen-reader contract as every other surface. It renders inside the
                      drawer's focus trap; its own Escape handling closes only the listbox. */}
                  <LanguageSwitcher variant="light" panel="fitHost" />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
