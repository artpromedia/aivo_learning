"use client";

import * as React from "react";
import { ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { COUNTRIES, countryByCode } from "./countries";

/**
 * Searchable country picker (design contract §4 + §6): names + calling codes,
 * fully keyboard navigable (arrows/Home/End/Enter), Escape closes the popover
 * and returns focus to the trigger.
 */
export function CountrySelect({
  value,
  onChange,
  searchLabel,
  listLabel,
  locale,
}: {
  /** ISO country code, e.g. "US". */
  value: string;
  onChange: (code: string) => void;
  /** Localized label for the search box. */
  searchLabel: string;
  /** Localized label for the option list. */
  listLabel: string;
  locale?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [highlight, setHighlight] = React.useState(0);
  const listId = React.useId();
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);

  const regions = React.useMemo(() => {
    if (!locale) return null;
    try {return new Intl.DisplayNames(locale,{type:"region"});} catch {return null;}
  },[locale]);
  const selected = countryByCode(value);
  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) =>
        (regions?.of(c.code) ?? c.name).toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase() === q ||
        `+${c.dial}`.startsWith(q) ||
        c.dial.startsWith(q.replace(/^\+/, "")),
    );
  }, [query, regions]);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setHighlight(0);
      // Focus the search box once the popover paints.
      const t = setTimeout(() => searchRef.current?.focus(), 0);
      return () => clearTimeout(t);
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, [open]);

  React.useEffect(() => {
    if (!open || !filtered[highlight]) return;
    document.getElementById(`${listId}-${highlight}`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, filtered, highlight, listId]);

  const choose = (code: string) => {
    onChange(code);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Home") {
      e.preventDefault();
      setHighlight(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setHighlight(Math.max(filtered.length - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const c = filtered[highlight];
      if (c) choose(c.code);
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex min-h-[48px] items-center gap-1.5 rounded-input border-[1.5px] border-default bg-card px-3",
          "text-base font-extrabold text-ink hover:border-primary-light",
        )}
      >
        <span aria-hidden>{selected.code}</span>
        <bdi dir="ltr" className="text-muted">+{selected.dial}</bdi>
        <ChevronDown className="size-4 text-muted" aria-hidden />
        <span className="sr-only">{regions?.of(selected.code) ?? selected.name}</span>
      </button>

      {open && (
        <div
          onKeyDown={onKeyDown}
          className="absolute start-0 top-[calc(100%+6px)] z-30 w-72 max-w-[calc(100vw-5rem)] rounded-input border border-default bg-card p-2 shadow-modal"
        >
          <div className="mb-2 flex min-h-[48px] items-center gap-2 rounded-input border-[1.5px] border-default px-3 py-2 focus-within:ring-2 focus-within:ring-primary">
            <Search className="size-4 shrink-0 text-muted" aria-hidden />
            <input
              ref={searchRef}
              type="text"
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={filtered[highlight] ? `${listId}-${highlight}` : undefined}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlight(0);
              }}
              aria-label={searchLabel}
              className="w-full border-none bg-transparent text-sm text-ink outline-none placeholder:text-muted"
            />
          </div>
          <ul id={listId} role="listbox" aria-label={listLabel} className="max-h-64 overflow-y-auto">
            {filtered.map((c, i) => (
              <li key={c.code} id={`${listId}-${i}`} role="option" aria-selected={c.code === value}>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => choose(c.code)}
                  onMouseEnter={() => setHighlight(i)}
                  className={cn(
                    "flex min-h-[44px] w-full items-center justify-between rounded-input px-3 text-start text-sm",
                    i === highlight ? "bg-primary/10 text-primary" : "text-ink hover:bg-surface",
                    c.code === value && "font-extrabold",
                  )}
                >
                  <span className="min-w-0 break-words">{regions?.of(c.code) ?? c.name}</span>
                  <bdi dir="ltr" className="ms-3 shrink-0 text-muted">+{c.dial}</bdi>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
