"use client";

import * as React from "react";
import { useLocale } from "next-intl";
import { useRouter, usePathname } from "next/navigation";
import { Globe, Check, ChevronDown } from "lucide-react";
import { locales, localeNames, localePath, stripLocalePrefix, LOCALE_COOKIE, type Locale } from "@/i18n/config";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** Language selector — mirrors the marketing site. Navigates to the chosen
 *  locale's URL (default unprefixed) and pins the choice to the aivo_locale cookie. */
export function LanguageSwitcher({ variant = "light" }: { variant?: "light" | "ghost" }) {
  const active = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, []);

  function choose(l: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
    setOpen(false);
    if (l === active) return;
    const { path: logical } = stripLocalePrefix(pathname || "/");
    router.push(localePath(l, logical));
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Change language"
        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-pill px-3 py-2 text-sm font-bold transition ${
          variant === "ghost" ? "text-[#5B5470] hover:text-primary" : "border border-[#ECE7F6] bg-white text-[#5B5470] hover:text-primary"
        }`}
      >
        <Globe className="size-[16px]" aria-hidden />
        <span className="uppercase">{active}</span>
        <ChevronDown className={`size-3.5 transition ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open ? (
        <ul
          role="listbox"
          aria-label="Languages"
          className="absolute end-0 top-full z-50 mt-1.5 max-h-[60vh] w-44 overflow-auto rounded-[14px] border border-[#ECE7F6] bg-white py-1.5 shadow-[0_18px_40px_-18px_rgba(124,58,237,0.4)]"
        >
          {locales.map((l) => (
            <li key={l}>
              <button
                type="button"
                role="option"
                aria-selected={l === active}
                onClick={() => choose(l)}
                className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm transition hover:bg-[#FBFAFE] ${
                  l === active ? "font-bold text-primary" : "text-[#3A3553]"
                }`}
              >
                <span className="w-6 text-[11px] font-extrabold uppercase text-[#6B6485]">{l}</span>
                <span className="flex-1">{localeNames[l]}</span>
                {l === active ? <Check className="size-4 text-primary" aria-hidden /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
