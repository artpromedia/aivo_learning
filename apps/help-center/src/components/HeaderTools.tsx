"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { usePathname } from "next/navigation";
import { SearchBox } from "./SearchBox";
import { LanguageSwitcher } from "./i18n/LanguageSwitcher";

export function HeaderTools({ label, children }: { label: string; children: ReactNode }) {
  const pathname = usePathname();
  const locale = useLocale();
  const isHome = pathname === "/" || pathname === `/${locale}` || pathname === `/${locale}/`;

  return (
    <div className={`${isHome ? "hidden min-[834px]:block " : ""}border-t border-subtle bg-card`}>
      <div className="help-container flex flex-wrap items-center gap-x-5 gap-y-3 py-3">
        <Link href="/" className="hidden font-heading text-sm font-semibold text-ink min-[834px]:block">{label}</Link>
        {children}
        {!isHome && <div className="ms-auto w-full min-w-0 min-[834px]:w-64"><SearchBox size="sm" /></div>}
        <div className="ms-auto hidden min-[834px]:block"><LanguageSwitcher variant="ghost" /></div>
      </div>
    </div>
  );
}
