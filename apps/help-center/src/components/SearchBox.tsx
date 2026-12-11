"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Search, CornerDownLeft } from "lucide-react";

import { HELP_ROLES, publicRole, searchParamsFor, type HelpRole } from "@/lib/public-filters";
import { localePath } from "@/i18n/config";

interface Suggestion { slug: string; title: string; categorySlug: string }

/**
 * Global help search box. Accessible combobox: as-you-type suggestions, full
 * keyboard support (Arrow/Enter/Escape), screen-reader announcements via ARIA.
 * Submitting routes to /search?q=… (a real results page, also works without JS).
 */
export function SearchBox({
  size = "lg", autoFocus = false, defaultValue = "", defaultRole, category,
}: {
  size?: "lg" | "sm"; autoFocus?: boolean; defaultValue?: string;
  defaultRole?: HelpRole; category?: string;
}) {
  const ui = useTranslations("help");
  const locale = useLocale();
  const [audience, setAudience] = React.useState(defaultRole);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const action = localePath(locale, "/search");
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
    setSuggestions([]);
    setActive(-1);
    setOpen(false);
    if (q.length < 2 || inputRef.current !== document.activeElement) return;
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      try {
        const params = searchParamsFor(q, audience, category);
        params.set("suggest", "1");
        params.set("locale", locale);
        const res = await fetch(`/api/search?${params}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions: Suggestion[] };
        if (ctrl.signal.aborted || inputRef.current !== document.activeElement) return;
        setSuggestions(data.suggestions ?? []);
        setOpen(true);
        setActive(-1);
      } catch { /* ignore aborted/failed suggestion fetches */ }
    }, 140);
    return () => { clearTimeout(id); ctrl.abort(); };
  }, [value, audience, category, locale]);

  function go(q: string) {
    setOpen(false);
    router.push(`${action}?${searchParamsFor(q, audience, category)}`);
  }

  function openArticle(s: Suggestion) {
    setOpen(false);
    router.push(localePath(locale, `/articles/${s.slug}`));
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (!open || suggestions.length === 0) {
      if (e.key === "ArrowDown" && value.trim().length >= 2) setOpen(true);
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, suggestions.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
    else if (e.key === "Enter" && active >= 0 && active < suggestions.length) { e.preventDefault(); openArticle(suggestions[active]); }
    else if (e.key === "Escape") { e.preventDefault(); setActive(-1); setOpen(false); }
  }

  const big = size === "lg";

  return (
    <form
      ref={rootRef}
      action={action}
      method="get"
      role="search"
      onSubmit={(e) => { e.preventDefault(); go(value.trim()); }}
      className={big ? "guide-search" : "relative w-full"}
    >
      {category && <input type="hidden" name="category" value={category} />}
      <div className="relative min-w-0">
        {big && <label htmlFor={listId + "-q"}>{t("label")}</label>}
        <div className="relative">
          <Search className={`pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted ${big ? "size-5" : "size-4"}`} aria-hidden />
          <input
            type="search"
            ref={inputRef}
            id={listId + "-q"}
            name="q"
            maxLength={200}
            autoComplete="off"
            onBlur={() => setOpen(false)}
            aria-describedby={big ? listId + "-hint" : undefined}
            value={value}
            autoFocus={autoFocus}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            onFocus={() => { if (suggestions.length) setOpen(true); }}
            role="combobox"
            aria-expanded={open && suggestions.length > 0}
            aria-controls={open && suggestions.length > 0 ? listId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={open && active >= 0 ? `${listId}-opt-${active}` : undefined}
            aria-label={t("label")}
            placeholder={big ? ui("discover.example") : t("placeholder")}
            enterKeyHint="search"
            className={`w-full rounded-pill border border-default bg-canvas ps-12 pe-4 text-ink  outline-none transition placeholder:text-muted focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 ${
              big ? "h-[58px] text-lg" : "h-11 text-base"
            }`}
          />
        </div>

        {open && suggestions.length > 0 ? (
          <ul
            id={listId}
            role="listbox"
            aria-label={t("suggestions")}
            className="absolute start-0 z-50 mt-2 max-h-[60vh] w-full overflow-auto rounded-lg border border-default bg-canvas py-1.5 shadow-lg"
          >
            {/* Options are not separately focusable (combobox keeps focus on the
                input via aria-activedescendant); the <li> itself is clickable. This
                avoids nested-interactive controls. */}
            {suggestions.map((s, i) => (
              <li
                key={s.slug}
                id={`${listId}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => { e.preventDefault(); openArticle(s); }}
                className={`flex cursor-pointer items-center gap-2.5 px-4 py-2.5 text-base ${i === active ? "bg-surface text-primary" : "text-ink"}`}
              >
                <Search className="size-4 shrink-0 text-muted" aria-hidden />
                <span className="flex-1 truncate">{s.title}</span>
                {i === active ? <CornerDownLeft className="size-4 text-primary" aria-hidden /> : null}
              </li>
            ))}
            <li
              role="option"
              aria-selected={false}
              id={`${listId}-opt-all`}
              onMouseDown={(e) => { e.preventDefault(); go(value.trim()); }}
              className="cursor-pointer px-4 py-2.5 text-sm font-bold text-primary hover:underline"
            >
              {t("seeAll", { q: value.trim() })}
            </li>
          </ul>
        ) : null}
      </div>
      {big && (
        <>
          <label>{ui("contact.role")}
            <select name="audience" value={audience ?? ""} onChange={(event) => setAudience(publicRole(event.target.value))}>
              <option value="">{ui("category.allAudiences")}</option>
              {HELP_ROLES.map((role) => <option key={role} value={role}>{ui("discover." + role)}</option>)}
            </select>
          </label>
          <button type="submit">{ui("searchPage.title")}</button>
          <p id={listId + "-hint"}>{ui("discover.hint")}</p>
        </>
      )}
    </form>
  );
}
