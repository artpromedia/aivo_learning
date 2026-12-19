"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, usePathname } from "next/navigation";
import { Globe, Check, ChevronDown, Search } from "lucide-react";
import { localePath, stripLocalePrefix, LOCALE_COOKIE, type Locale } from "@/i18n/config";
import {
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_NATIVE_NAMES,
  isSupportedLocale,
  type LocaleOption,
} from "@aivo/i18n-contract";
import { LocaleStatusChip, chipVariantForDisabledReason } from "./LocaleStatusChip";
import {
  useLocalePreferences,
  useLocaleErrorMessage,
  applyDocumentLocale,
} from "@/hooks/useLocalePreferences";
import { FamilyCascadeDialog } from "./FamilyCascadeDialog";

/** Search appears once the list is long enough that scanning it stops being quicker. */
const SEARCH_THRESHOLD = 8;

/** Diacritic- and case-insensitive fold, so "espanol" finds "Español" and "العربية" matches
 *  with or without tashkeel. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ًͯ-ْ]/g, "")
    .toLowerCase();

/**
 * The global language switcher.
 *
 * What changed, and why it matters: this used to write a cookie and navigate. That made a
 * language a property of one browser — signing out lost it, and a second device never learned
 * it. An authenticated change now calls the account preference API FIRST and only updates the
 * cookie and the route once the write has actually succeeded. A failed write reverts and says
 * so, in the language still in effect.
 *
 * Accessibility contract (APG combobox/listbox hybrid):
 *   • the trigger's accessible name NAMES THE CURRENT LANGUAGE and is localized — the old
 *     hardcoded `aria-label="Change language"` was the one English string a Spanish parent
 *     would hear on every screen;
 *   • DOM focus stays in the search input; the active option travels via `aria-activedescendant`;
 *   • Escape closes without changing anything and restores focus to the trigger BY IDENTITY,
 *     never by DOM index — the header's DOM order differs between languages;
 *   • exactly one polite announcement per change, authored in the new language (the hook owns
 *     the live region, so there is never a toast AND an announcement for the same event).
 */
export function LanguageSwitcher({
  variant = "light",
  /**
   * Icon-only trigger for narrow headers; the current language moves into the accessible name.
   * `"belowSm"` collapses only under the `sm` breakpoint — what the app-shell headers need, where
   * the full trigger (up to 126px for a long native name) does not fit the 320px ladder width
   * alongside the role's own controls.
   */
  compact = false,
  panel = "floating",
}: {
  variant?: "light" | "ghost" | "glass";
  /** `"belowLg"`: label only from lg up — for headers that also carry a mega menu + CTAs. */
  compact?: boolean | "belowSm" | "belowLg";
  /**
   * `"fitHost"`: the listbox spans its host's width instead of the floating 380px sheet —
   * for narrow containers (the marketing drawer is 340px) where the floating panel would
   * clip against the host's scroll box.
   */
  panel?: "floating" | "fitHost";
}) {
  const t = useTranslations("language");
  const active = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();

  const prefs = useLocalePreferences();
  const errorMessage = useLocaleErrorMessage();

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [failedTag, setFailedTag] = React.useState<string | null>(null);
  const [cascadeFor, setCascadeFor] = React.useState<LocaleOption | null>(null);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listId = React.useId();

  // NEVER empty: the hook overlays account options over the public source over the bundled
  // registry. A 401 from the account endpoint means "anonymous options", not a broken picker.
  const options = prefs.options;
  const current = options.find((o) => o.tag === active) ?? options.find((o) => o.tag === "en");
  // The trigger's label comes from the STATIC locale registry, never from the
  // async preferences fetch. Reading `current?.nativeName` first meant the
  // trigger rendered the raw tag ("en") until that fetch resolved and then
  // swapped to the endonym ("English") — a ~32px reflow of the whole header on
  // hydration, which tipped the admin topbar past the viewport at 320px and
  // made the unmasked dashboard goldens a coin flip between the two labels.
  // The preferences API serves these names from this same registry, so the
  // label is identical before and after the fetch; the fetch still owns the
  // dropdown's options, readiness and org availability.
  const currentName = LOCALE_NATIVE_NAMES[active] ?? current?.nativeName ?? active;
  const showSearch = options.length >= SEARCH_THRESHOLD;

  const filtered = React.useMemo(() => {
    if (!query) return options;
    const q = fold(query);
    return options.filter(
      (o) =>
        fold(o.nativeName).includes(q) ||
        fold(o.displayName).includes(q) ||
        o.tag.toLowerCase().includes(q),
    );
  }, [options, query]);

  React.useEffect(() => setActiveIndex(0), [query]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    if (showSearch) inputRef.current?.focus();
    // Each open starts on the CURRENT language, never on a previous visit's arrowed row.
    const currentIndex = options.findIndex((o) => o.tag === active);
    setActiveIndex(currentIndex >= 0 ? currentIndex : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, showSearch]);

  function close(restoreFocus = true) {
    setOpen(false);
    setQuery("");
    // By identity. Re-finding the trigger by position would land on a different control once
    // the header re-flows for a longer language name.
    if (restoreFocus) triggerRef.current?.focus();
  }

  /**
   * Commit a language.
   *
   * Signed in: the account write is authoritative and happens first. Signed out: there is no
   * account to write to, so the cookie is the only store available — and the preferences panel
   * says as much rather than pretending the choice is durable.
   */
  async function commit(option: LocaleOption) {
    // A disabled row explains itself and is never committed: an org-disabled locale would be
    // refused by the server, and an unpublished one has no catalog/route to navigate to.
    if (!option.enabledForOrg || option.disabledReason) return;
    setFailedTag(null);

    if (option.tag === active && prefs.data?.stored) {
      close();
      return;
    }

    if (prefs.data) {
      const saved = await prefs.save("uiLocale", option.tag);
      if (!saved) {
        // Stay open, on the row they tried, with the reason. Closing here would leave them
        // looking at an unchanged page with no explanation.
        setFailedTag(option.tag);
        return;
      }
    } else {
      // Signed out. Cookie only — and applied to the document immediately so the switch is
      // not silently deferred to the next navigation.
      applyDocumentLocale(option.tag);
    }

    document.cookie = `${LOCALE_COOKIE}=${option.tag}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
    close();

    // Re-issue the CURRENT logical location under the new locale prefix — path, query and
    // hash all preserved. `usePathname()` alone would drop `?returnTo=`, invitation and
    // verification tokens, and anchors: exactly the context an auth screen cannot lose.
    const { path: logical } = stripLocalePrefix(pathname || "/");
    const search = typeof window !== "undefined" ? window.location.search : "";
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    router.push(`${localePath(option.tag, logical)}${search}${hash}`);
    router.refresh();

    // A guardian who just switched their own chrome is OFFERED the family cascade. It is
    // never automatic — and it is gated on the SERVER-COMPUTED guardianship capability, not
    // on being signed in: teachers, therapists, learners and administrators do not get a
    // prompt about children they do not guard. The cascade endpoints re-verify regardless.
    if (
      prefs.data &&
      prefs.capabilities.canManageFamilyLanguage &&
      option.tag !== "en"
    ) {
      setCascadeFor(option);
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length === 0) return;
      const dir = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((i) => (i + dir + filtered.length) % filtered.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(Math.max(0, filtered.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const option = filtered[activeIndex];
      if (option) void commit(option);
    } else if (e.key === "Escape") {
      e.preventDefault();
      // Contained: Escape closes THIS listbox only. Without stopPropagation a host dialog
      // (the marketing drawer, a settings sheet) would close in the same keystroke and
      // focus would leave the surface entirely.
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      // A desktop popover is not a focus trap — Tab continues into the page.
      close(false);
    }
  }

  // The trigger keeps its accessible name (it always names the current language), so collapsing
  // the visible label costs nothing to a screen-reader user — and it holds the trigger at a
  // constant width, so the header no longer reflows when `currentName` resolves from the tag
  // ("en") to the native name ("English") once the preferences load.
  const collapsedClass =
    compact === "belowSm" ? "hidden sm:inline" : compact === "belowLg" ? "hidden lg:inline" : "";

  const triggerClass =
    variant === "glass"
      ? "border-white/20 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20"
      : variant === "ghost"
        ? "border-transparent text-muted hover:text-primary"
        : "border-[var(--access-line)] bg-white text-muted hover:border-slate-300";
  // D1: the light trigger (public-site and app headers) keeps the global blue focus outline
  // (--focus-ring-color), so it sets no focus utility of its own. The other variants are unchanged.
  const focusClass =
    variant === "light"
      ? ""
      : "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45 focus-visible:ring-offset-2";

  return (
    <>
      <div ref={rootRef} className="relative">
        <button
          ref={triggerRef}
          type="button"
          data-testid="lp-trigger"
          aria-haspopup="listbox"
          aria-expanded={open}
          // Localized AND naming the current language, so a screen-reader user knows what it
          // is before opening it.
          aria-label={t("switcher.triggerLabel", { locale: currentName })}
          aria-busy={prefs.savingField === "uiLocale"}
          onClick={() => setOpen((o) => !o)}
          className={`inline-flex min-h-11 items-center gap-2 rounded-pill border px-3.5 py-2 text-sm font-bold transition-colors ${focusClass} ${triggerClass}`}
        >
          <Globe className="size-[18px]" aria-hidden />
          {compact !== true && (
            <span className={collapsedClass}>
              {prefs.savingField === "uiLocale" ? t("switcher.applying") : currentName}
            </span>
          )}
          {compact !== true && (
            <ChevronDown
              className={`size-3.5 transition-transform ${collapsedClass} ${open ? "rotate-180" : ""}`}
              aria-hidden
            />
          )}
        </button>

        {open ? (
          <div
            role="dialog"
            data-testid="lp-panel"
            aria-label={t("switcher.title")}
            onKeyDown={onKeyDown}
            className={`absolute top-full z-50 mt-2 overflow-hidden rounded-lg border border-[#ECE7F6] bg-white shadow-xl ${
              panel === "fitHost" ? "start-0 end-0 w-auto" : "end-0 w-[380px] max-w-[92vw]"
            }`}
          >
            <div className="border-b border-slate-100 p-4">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="font-heading text-lg font-bold text-slate-900">
                  {t("switcher.title")}
                </h2>
                <span className="text-xs text-slate-500">
                  {t("switcher.count", { count: options.length })}
                </span>
              </div>
              {showSearch ? (
                <div className="flex h-11 items-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 px-3 focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/25">
                  <Search className="size-[17px] text-slate-500" aria-hidden />
                  <input
                    ref={inputRef}
                    type="text"
                    role="combobox"
                    aria-expanded="true"
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-activedescendant={
                      filtered[activeIndex] ? `${listId}-${filtered[activeIndex].tag}` : undefined
                    }
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t("switcher.searchPlaceholder")}
                    className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  />
                </div>
              ) : null}
            </div>

            <ul
              id={listId}
              role="listbox"
              aria-label={t("switcher.title")}
              className="max-h-[330px] overflow-y-auto p-2"
            >
              {filtered.map((option, i) => {
                const selected = option.tag === active;
                const isActive = i === activeIndex;
                const statusId = `${listId}-status-${option.tag}`;
                const committable = option.enabledForOrg && !option.disabledReason;
                return (
                  // presentation: a listbox's accessible children are its role="option"
                  // rows; an implicit listitem in between violates required-children.
                  <li key={option.tag} role="presentation">
                    <button
                      type="button"
                      id={`${listId}-${option.tag}`}
                      data-testid={`lp-option-${option.tag}`}
                      role="option"
                      aria-selected={selected}
                      aria-describedby={statusId}
                      disabled={!committable}
                      lang={option.tag}
                      onClick={() => void commit(option)}
                      onMouseEnter={() => setActiveIndex(i)}
                      className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-start transition-colors ${
                        selected ? "border border-violet-200 bg-violet-50" : ""
                      } ${!selected && isActive ? "ring-[3px] ring-primary/45" : ""} ${
                        !selected && !isActive ? "hover:bg-slate-50" : ""
                      } ${!committable ? "cursor-not-allowed border border-dashed border-slate-300 opacity-90" : ""}`}
                    >
                      <span className="w-[18px] shrink-0 text-primary">
                        {selected ? <Check className="size-[18px]" aria-hidden /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        {/* Native name is the primary label and is never localized. No flags:
                            languages are not countries. */}
                        <span className="block text-base font-bold text-slate-900">
                          {option.nativeName}
                        </span>
                        {/* The English/reader-language name and BCP-47 tag stay LTR even in an
                            RTL panel — a Latin tag mirrored is unreadable. */}
                        <span className="block text-xs text-slate-500" dir="ltr">
                          {option.displayName} · {option.tag}
                        </span>
                      </span>
                      {selected ? (
                        <LocaleStatusChip
                          variant="current"
                          label={t("switcher.current")}
                          id={statusId}
                        />
                      ) : !option.enabledForOrg ? (
                        <LocaleStatusChip variant="unavailable" id={statusId} />
                      ) : option.disabledReason ? (
                        <LocaleStatusChip
                          variant={chipVariantForDisabledReason(option.disabledReason)}
                          id={statusId}
                        />
                      ) : (
                        <LocaleStatusChip variant={option.readiness} id={statusId} />
                      )}
                    </button>

                    {failedTag === option.tag ? (
                      <p
                        role="alert"
                        className="mx-1 mt-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900"
                      >
                        {/* Names the language STILL in effect, so the user knows where they
                            actually are — not just that something failed. */}
                        {errorMessage(prefs.errorCode ?? "UNKNOWN", currentName)}{" "}
                        <button
                          type="button"
                          onClick={() => void commit(option)}
                          className="font-bold underline"
                        >
                          {t("switcher.retry")}
                        </button>
                      </p>
                    ) : null}
                  </li>
                );
              })}

              {filtered.length === 0 ? (
                <li role="presentation" className="rounded-xl bg-slate-50 p-4 text-center">
                  <p className="text-sm font-bold text-slate-800">
                    {t("switcher.emptyTitle", { query })}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">{t("switcher.emptyHelp")}</p>
                </li>
              ) : null}
            </ul>

            {/* Sets expectations BEFORE the choice. Signed in: this changes chrome, not
                lessons. Signed out: there are no other scopes to reassure about, and the
                honest sentence is that the choice lives on this device until sign-in. */}
            <p className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
              {prefs.data ? t("switcher.footer") : t("switcher.footerPublic")}
              {!prefs.data ? <> {t("prefs.signedOutNote")}</> : null}
            </p>
          </div>
        ) : null}
      </div>

      {cascadeFor ? (
        <FamilyCascadeDialog
          locale={cascadeFor.tag}
          localeName={cascadeFor.nativeName}
          onClose={() => setCascadeFor(null)}
        />
      ) : null}
    </>
  );
}

export default LanguageSwitcher;

/** Re-exported so callers can narrow an option without importing the contract directly. */
export const isLocale = isSupportedLocale;
