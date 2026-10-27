"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { NAV, isActive, SHOP_URL } from "./nav-model";
import { appHostUrl } from "@/lib/marketing-links";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import type { StoreLink } from "@/lib/app-store-links";
import { MobileNavAppLink } from "@/components/marketing/app-download/MobileNavAppLink";
import { appDownloadLabels } from "@/components/marketing/app-download/labels";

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
export function MobileNavDrawer({ storeLinks = [] }: { storeLinks?: readonly StoreLink[] }) {
  const t = useTranslations("marketing.nav");
  const tc = useTranslations("marketing.cta");
  const ta = useTranslations("marketing.appDownload");
  const pathname = usePathname();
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
        className="hit-target grid size-11 place-items-center rounded-xl border border-default bg-card text-ink lg:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </button>

      {/* Portaled to <body>: the sticky header's backdrop-filter makes it the containing
          block for fixed descendants, which clipped the drawer to the header's height. */}
      {open
        ? createPortal(
            <div className="fixed inset-0 z-[60] lg:hidden">
              {/* Scrim: click-to-close is a convenience, Escape is the contract. */}
              <div className="absolute inset-0 bg-glass-scrim" onClick={close} aria-hidden />
              <div
                id="marketing-drawer"
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label={t("primaryLabel")}
                className="absolute end-0 top-0 flex h-full w-drawer flex-col overflow-y-auto bg-card p-5 shadow-2xl"
              >
                <div className="mb-4 flex items-center justify-between">
                  <Image src="/assets/aivo-logo-purple.png" alt="Aivo Learning" width={96} height={24} className="h-6 w-auto" />
                  <button
                    type="button"
                    onClick={close}
                    aria-label={t("closeMenu")}
                    className="hit-target grid size-11 place-items-center rounded-xl border border-default bg-card text-muted-strong"
                  >
                    <X className="size-5" aria-hidden />
                  </button>
                </div>

                <nav aria-label={t("primaryLabel")} className="flex-1">
                  {NAV.map((group) => (
                    <div key={group.id} className="mb-3.5">
                      <h2 className="mb-1.5 font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted-faint">
                        {t(`groups.${group.key}`)}
                      </h2>
                      <ul className="flex flex-col">
                        {group.items.map((item) => {
                          const current = isActive(item.href, pathname);
                          return (
                            <li key={item.href}>
                              <Link
                                href={item.href}
                                aria-current={current ? "page" : undefined}
                                className={`hit-target flex items-start gap-2 rounded-lg px-2.5 py-2.5 font-body text-[15px] font-bold ${
                                  current ? "bg-violet-50 text-primary-dark" : "text-ink"
                                }`}
                              >
                                <span className="min-w-0 flex-1">
                                  <span className="block">{t(`items.${item.key}`)}</span>
                                  {item.description ? <span className="mt-0.5 block text-xs font-medium text-muted-strong">{t(`descriptions.${item.description}`)}</span> : null}
                                </span>
                                {item.note ? (
                                  <span className="whitespace-nowrap rounded-pill border border-amber-200 bg-amber-50 px-1.5 py-px text-[10px] font-extrabold text-amber-700">
                                    {t(`notes.${item.note}`)}
                                  </span>
                                ) : null}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                  <a
                    href={SHOP_URL}
                    className="hit-target flex min-h-11 items-center rounded-lg px-2.5 py-2.5 font-body text-[15px] font-bold text-ink"
                  >
                    {t("items.shop")}
                  </a>
                </nav>

                <div className="flex flex-col gap-2.5 border-t border-subtle pt-3.5">
                  <a
                    href={appHostUrl("/signup")}
                    className="hit-target inline-flex min-h-12 items-center justify-center rounded-pill bg-gradient-primary-br px-5 font-body text-[15px] font-bold text-ink-inverse"
                  >
                    {tc("startFree")}
                  </a>
                  <Link
                    href="/institutions/discovery"
                    className="hit-target inline-flex min-h-12 items-center justify-center rounded-pill border-[1.5px] border-default px-5 font-body text-[15px] font-bold text-ink"
                  >
                    {tc("bookDiscoveryCall")}
                  </Link>
                  <Link href="/partners/foundations" className="hit-target py-2 text-center font-body text-sm font-bold text-primary">
                    {tc("explorePartnership")}
                  </Link>
                  <a href={appHostUrl("/signin")} className="hit-target py-2 text-center font-body text-sm font-bold text-muted-strong">
                    {tc("logIn")}
                  </a>
                </div>

                <MobileNavAppLink links={storeLinks} heading={ta("drawerHeading")} labels={appDownloadLabels(ta)} />

                <div className="mt-3 border-t border-subtle pt-3.5">
                  <h2 className="mb-2 font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted-faint">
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
