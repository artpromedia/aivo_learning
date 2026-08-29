"use client";

import * as React from "react";
import {
  LOCALE_NATIVE_NAMES,
  isSupportedLocale,
  type LocaleOption,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import { filterOptions } from "./fold.js";
import type { CommitHandler, LanguagePickerLabels } from "./labels.js";

/** Search appears once the list is long enough that scanning it stops being quicker. */
const SEARCH_THRESHOLD = 8;

/**
 * The shared accessible language picker (APG combobox/listbox hybrid).
 *
 * ONE implementation of the interaction contract every AIVO surface owes its users:
 *   • the trigger's accessible name NAMES THE CURRENT LANGUAGE, localized by the host;
 *   • the visible trigger label is the STATIC native name from the registry — identical
 *     before and after any fetch, so the chrome never reflows on hydration;
 *   • DOM focus stays in the search input; the active option travels via
 *     `aria-activedescendant`; ArrowUp/Down wrap, Home/End jump, Enter commits, Escape
 *     closes (contained — a host dialog does not close in the same keystroke), Tab leaves;
 *   • focus returns to the trigger BY IDENTITY, never by DOM position;
 *   • every option row carries `lang="{tag}"`, its native name never localized, and the
 *     `{displayName} · {tag}` line pinned `dir="ltr"` — a mirrored Latin tag is unreadable;
 *   • disabled rows stay visible with a WORDED chip (never colour alone), and cannot commit;
 *   • every target is ≥44 CSS px and the styling is logical-properties only (`end-0`,
 *     `text-start`), so RTL mirrors without a physical override.
 *
 * Data-agnostic: `options` come from the host (contract public rows, optionally overlaid by
 * an account payload), `labels` arrive already translated, and `onCommit` owns persistence,
 * navigation and the ONE live-region announcement. The picker never fetches, never writes a
 * cookie, and never holds a locale list of its own.
 */
export function LanguagePicker({
  currentLocale,
  options,
  labels,
  onCommit,
  variant = "light",
  compact = false,
  align = "end",
  testIdPrefix = "lp",
}: {
  currentLocale: SupportedLocale;
  /** Non-empty by contract — hosts derive from the registry, so anonymous is never empty. */
  options: readonly LocaleOption[];
  labels: LanguagePickerLabels;
  /** Owns persistence + navigation + announcement. Only called for committable rows. */
  onCommit: CommitHandler;
  variant?: "light" | "ghost" | "glass";
  /** `true`: icon-only. `"belowSm"`: icon-only under the sm breakpoint. */
  compact?: boolean | "belowSm";
  /** Which inline edge the panel aligns to (logical — mirrors under RTL). */
  align?: "start" | "end";
  testIdPrefix?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listId = React.useId();

  // The trigger label comes from the static registry, never from async data — the whole
  // point is that it cannot reflow when a fetch resolves.
  const currentName = isSupportedLocale(currentLocale)
    ? LOCALE_NATIVE_NAMES[currentLocale]
    : currentLocale;

  const filtered = React.useMemo(() => filterOptions(options, query), [options, query]);
  const showSearch = options.length >= SEARCH_THRESHOLD;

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
    // Each open starts on the CURRENT language, not on whatever row a previous visit had
    // arrowed to — a stale activedescendant reads as a phantom selection.
    const currentIndex = options.findIndex((o) => o.tag === currentLocale);
    setActiveIndex(currentIndex >= 0 ? currentIndex : 0);
  }, [open, showSearch, options, currentLocale]);

  function close(restoreFocus = true) {
    setOpen(false);
    setQuery("");
    if (restoreFocus) triggerRef.current?.focus();
  }

  async function commit(option: LocaleOption) {
    if (!option.enabledForOrg || option.disabledReason) return;
    close();
    await onCommit(option);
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
      // Contained: closes THIS listbox only, never a host drawer/dialog in the same stroke.
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      // A popover is not a focus trap — Tab continues into the page.
      close(false);
    }
  }

  const collapsedClass = compact === "belowSm" ? "hidden sm:inline" : "";

  const triggerClass =
    variant === "glass"
      ? "border-white/20 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20"
      : variant === "ghost"
        ? "border-transparent text-slate-600 hover:text-violet-700"
        : "border-slate-200 bg-white text-slate-600 hover:border-slate-400";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        data-testid={`${testIdPrefix}-trigger`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={labels.triggerLabel}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border px-3 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-violet-500/45 focus-visible:ring-offset-2 ${triggerClass}`}
      >
        <GlobeIcon />
        {compact !== true ? <span className={collapsedClass}>{currentName}</span> : null}
        {compact !== true ? <Chevron open={open} className={collapsedClass} /> : null}
      </button>

      {open ? (
        <div
          role="dialog"
          data-testid={`${testIdPrefix}-panel`}
          aria-label={labels.title}
          onKeyDown={onKeyDown}
          className={`absolute top-full z-50 mt-2 w-[360px] max-w-[92vw] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl ${
            align === "end" ? "end-0" : "start-0"
          }`}
        >
          <div className="border-b border-slate-100 p-4">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="text-[16px] font-bold text-slate-900">{labels.title}</h2>
              <span className="text-xs text-slate-500">{labels.count}</span>
            </div>
            {showSearch ? (
              <div className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 focus-within:border-violet-500 focus-within:ring-[3px] focus-within:ring-violet-500/25">
                <SearchIcon />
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
                  placeholder={labels.searchPlaceholder}
                  className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
              </div>
            ) : null}
          </div>

          <ul
            id={listId}
            role="listbox"
            aria-label={labels.title}
            className="max-h-[320px] overflow-y-auto p-2"
          >
            {filtered.map((option, i) => {
              const selected = option.tag === currentLocale;
              const isActive = i === activeIndex;
              const committable = option.enabledForOrg && !option.disabledReason;
              const chip = selected
                ? labels.current
                : !option.enabledForOrg
                  ? labels.unavailableForOrg
                  : option.disabledReason
                    ? labels.disabledReason(option.disabledReason)
                    : labels.readiness(option.readiness);
              const statusId = `${listId}-status-${option.tag}`;
              return (
                // presentation: the accessible children of a listbox are the role="option"
                // buttons; an implicit listitem between them violates required-children.
                <li key={option.tag} role="presentation">
                  <button
                    type="button"
                    id={`${listId}-${option.tag}`}
                    data-testid={`${testIdPrefix}-option-${option.tag}`}
                    role="option"
                    aria-selected={selected}
                    aria-describedby={chip ? statusId : undefined}
                    disabled={!committable}
                    lang={option.tag}
                    onClick={() => void commit(option)}
                    onMouseEnter={() => setActiveIndex(i)}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-start transition-colors ${
                      selected ? "border border-violet-200 bg-violet-50" : ""
                    } ${!selected && isActive ? "ring-[3px] ring-violet-500/45" : ""} ${
                      !selected && !isActive && committable ? "hover:bg-slate-50" : ""
                    } ${!committable ? "cursor-not-allowed border border-dashed border-slate-300 opacity-90" : ""}`}
                  >
                    <span className="w-[18px] shrink-0 text-violet-600">
                      {selected ? <CheckIcon /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      {/* Native name: primary, never localized. No flags — languages are
                          not countries. */}
                      <span className="block text-[15px] font-bold text-slate-900">
                        {option.nativeName}
                      </span>
                      <span className="block text-[12.5px] text-slate-500" dir="ltr">
                        {option.displayName} · {option.tag}
                      </span>
                    </span>
                    {chip ? (
                      <span
                        id={statusId}
                        className={`inline-flex shrink-0 items-center rounded-full border px-2 py-[3px] text-[11.5px] font-bold ${
                          selected
                            ? "border-violet-200 bg-violet-100 text-violet-900"
                            : committable
                              ? "border-slate-200 bg-slate-50 text-slate-700"
                              : "border-slate-300 bg-white text-slate-700"
                        }`}
                      >
                        {chip}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}

            {filtered.length === 0 ? (
              <li role="presentation" className="rounded-xl bg-slate-50 p-4 text-center">
                <p className="text-sm font-bold text-slate-800">{labels.emptyTitle(query)}</p>
                <p className="mt-1 text-[12.5px] text-slate-600">{labels.emptyHelp}</p>
              </li>
            ) : null}
          </ul>

          <p className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-[12.5px] leading-relaxed text-slate-600">
            {labels.footer}
          </p>
        </div>
      ) : null}
    </div>
  );
}

/* Inline icons: no icon-library dependency — hosts pin their own versions of lucide. */

function GlobeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

function Chevron({ open, className = "" }: { open: boolean; className?: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={`transition-transform ${open ? "rotate-180" : ""} ${className}`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" className="text-slate-500">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
