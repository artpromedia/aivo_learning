"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Search, CornerDownLeft } from "lucide-react";

interface Suggestion { slug: string; title: string; categorySlug: string }

/**
 * Global help search box. Accessible combobox: as-you-type suggestions, full
 * keyboard support (Arrow/Enter/Escape), screen-reader announcements via ARIA.
 * Submitting routes to /search?q=… (a real results page, also works without JS).
 */
export function SearchBox({ size = "lg", autoFocus = false, defaultValue = "" }: { size?: "lg" | "sm"; autoFocus?: boolean; defaultValue?: string }) {
  const t = useTranslations("help.search");
  const router = useRouter();
  const [value, setValue] = React.useState(defaultValue);
  const [suggestions, setSuggestions] = React.useState<Suggestion[]>([]);
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const rootRef = React.useRef<HTMLFormElement>(null);
  const listId = React.useId();

  React.useEffect(() => {
    const onClick = (e: MouseEvent) => { if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  React.useEffect(() => {
    const q = value.trim();
    if (q.length < 2) { setSuggestions([]); return; }
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?suggest=1&q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions: Suggestion[] };
        setSuggestions(data.suggestions ?? []);
        setOpen(true);
        setActive(-1);
      } catch { /* ignore aborted/failed suggestion fetches */ }
    }, 140);
    return () => { clearTimeout(id); ctrl.abort(); };
  }, [value]);

  function go(q: string) {
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  function openArticle(s: Suggestion) {
    setOpen(false);
    router.push(`/articles/${s.slug}`);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open || suggestions.length === 0) {
      if (e.key === "ArrowDown" && value.trim().length >= 2) setOpen(true);
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, suggestions.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); openArticle(suggestions[active]); }
    else if (e.key === "Escape") { setOpen(false); }
  }

  const big = size === "lg";

  return (
    <form
      ref={rootRef}
      role="search"
      onSubmit={(e) => { e.preventDefault(); if (value.trim()) go(value.trim()); }}
      className="relative w-full"
    >
      <div className="relative">
        <Search className={`pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-[#9A93B4] ${big ? "size-5" : "size-4"}`} aria-hidden />
        <input
          type="search"
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => { if (suggestions.length) setOpen(true); }}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-opt-${active}` : undefined}
          aria-label={t("label")}
          placeholder={t("placeholder")}
          enterKeyHint="search"
          className={`w-full rounded-pill border border-[#E6E0F4] bg-white ps-12 pe-4 text-ink shadow-card outline-none transition placeholder:text-[#9A93B4] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 ${
            big ? "h-[58px] text-[17px]" : "h-11 text-[15px]"
          }`}
        />
      </div>

      {open && suggestions.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("suggestions")}
          className="absolute z-50 mt-2 max-h-[60vh] w-full overflow-auto rounded-[16px] border border-[#ECE7F6] bg-white py-1.5 shadow-[0_20px_50px_-18px_rgba(124,58,237,0.4)]"
        >
          {suggestions.map((s, i) => (
            <li key={s.slug} id={`${listId}-opt-${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => openArticle(s)}
                className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[15px] ${i === active ? "bg-[#F6F2FE] text-primary" : "text-[#2A2540]"}`}
              >
                <Search className="size-4 shrink-0 text-[#B7AFD0]" aria-hidden />
                <span className="flex-1 truncate">{s.title}</span>
                {i === active ? <CornerDownLeft className="size-4 text-primary" aria-hidden /> : null}
              </button>
            </li>
          ))}
          <li role="option" aria-selected={false} id={`${listId}-opt-all`}>
            <button type="button" onClick={() => go(value.trim())} className="w-full px-4 py-2.5 text-left text-[14px] font-bold text-primary hover:underline">
              {t("seeAll", { q: value.trim() })}
            </button>
          </li>
        </ul>
      ) : null}
    </form>
  );
}
