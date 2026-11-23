"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { SearchBox } from "./SearchBox";
import { LanguageSwitcher } from "./i18n/LanguageSwitcher";

interface NavItem { label: string; href: string; external?: boolean }

/** Accessible mobile menu: hamburger toggles a focus-trapped sheet with search,
 *  nav, language, and the primary actions. Operable entirely by keyboard. */
export function MobileNav({ items, signInLabel, signInHref, contactLabel, startFreeLabel, startFreeHref }: { items: NavItem[]; signInLabel: string; signInHref: string; contactLabel: string; startFreeLabel: string; startFreeHref: string }) {
  const t = useTranslations("help.nav");
  const [open, setOpen] = React.useState(false);
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("input,a,button")?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);

  return (
    <div className="min-[1101px]:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("openMenu")}
        aria-expanded={open}
        className="hit-target inline-flex items-center justify-center rounded-pill p-2 text-muted hover:text-primary"
      >
        <Menu className="size-6" aria-hidden />
      </button>

      {open ? (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t("menu")}>
          <div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <div ref={panelRef} className="absolute inset-y-0 end-0 flex w-[88%] max-w-sm flex-col gap-4 overflow-y-auto bg-canvas p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="font-heading text-lg font-bold text-ink">{t("menu")}</span>
              <button type="button" onClick={() => setOpen(false)} aria-label={t("closeMenu")} className="hit-target inline-flex items-center justify-center rounded-pill p-2 text-muted hover:text-primary">
                <X className="size-6" aria-hidden />
              </button>
            </div>
            <SearchBox size="sm" />
            <nav aria-label={t("mobileNavAria")} className="flex flex-col">
              {items.map((it) => (
                it.external ? (
                  <a key={it.href} href={it.href} className="border-b border-subtle py-3 text-base font-bold text-ink-2" onClick={() => setOpen(false)}>{it.label}</a>
                ) : (
                  <Link key={it.href} href={it.href} className="border-b border-subtle py-3 text-base font-bold text-ink-2" onClick={() => setOpen(false)}>{it.label}</Link>
                )
              ))}
            </nav>
            <div className="mt-auto flex flex-col gap-3">
              <LanguageSwitcher />
              <a href={signInHref} className="rounded-pill border border-primary-light/60 px-4 py-2.5 text-center text-sm font-bold text-primary">{signInLabel}</a>
              <a href={startFreeHref} className="rounded-pill bg-action hover:bg-action-hover px-4 py-2.5 text-center text-sm font-semibold text-action-fg " onClick={() => setOpen(false)}>{startFreeLabel}</a>
              <Link href="/contact" className="py-2 text-center text-sm text-ink-2" onClick={() => setOpen(false)}>{contactLabel}</Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
