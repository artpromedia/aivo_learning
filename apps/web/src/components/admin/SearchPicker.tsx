"use client";

import * as React from "react";
import { Check, Search, X } from "lucide-react";
import type { Result } from "@/lib/contracts/types";

/**
 * Type-ahead picker over a real BFF search endpoint
 * (ADMIN-SCOPE-001 / Inc 29). Reusable surface: callers supply the
 * `fetcher` (query → Promise<Result<T[]>>) and `renderRow` so the same
 * component drives the user-picker and school-picker on
 * `/admin/district/admins`.
 *
 * Strict anti-mock contract:
 *   - Suggestions come from the supplied `fetcher` only. No fixture
 *     fallback inside this component.
 *   - An empty query short-circuits to "no results" rather than
 *     leaking a default list.
 *   - Errors surface as a text line in the dropdown so the user knows
 *     the search failed (not "silently no results").
 *
 * Selection model: controlled. `value` is the currently-selected item
 * (or null), `onChange(item)` fires on pick and on clear.
 */
export interface SearchPickerProps<T> {
  /** Currently-selected item, or null when nothing's picked. */
  value: T | null;
  /** Fires on pick (with the row) and on clear (with null). */
  onChange: (next: T | null) => void;
  /** Returns search results for a non-empty query string. */
  fetcher: (query: string) => Promise<Result<T[]>>;
  /** Stable key per row — used for React keys and equality checks. */
  rowKey: (item: T) => string;
  /** How to render a row in the dropdown list. */
  renderRow: (item: T, highlighted: boolean) => React.ReactNode;
  /** How to render the currently-selected item in the input chip. */
  renderSelected: (item: T) => React.ReactNode;
  /** Placeholder text for the search input. */
  placeholder: string;
  /** Localised "no results" string. */
  noResultsLabel: string;
  /** Localised "searching…" string. */
  searchingLabel: string;
  /** Localised "clear" button label (also used as aria-label). */
  clearLabel: string;
  /** ARIA label for the input itself; defaults to placeholder if absent. */
  ariaLabel?: string;
  /** Required field flag for the form. */
  required?: boolean;
  /** Debounce window in ms; defaults to 250. */
  debounceMs?: number;
}

interface FetchState<T> {
  status: "idle" | "loading" | "success" | "error";
  items: T[];
  error: string | null;
}

export function SearchPicker<T>({
  value,
  onChange,
  fetcher,
  rowKey,
  renderRow,
  renderSelected,
  placeholder,
  noResultsLabel,
  searchingLabel,
  clearLabel,
  ariaLabel,
  required,
  debounceMs = 250,
}: SearchPickerProps<T>) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [highlight, setHighlight] = React.useState(0);
  const [state, setState] = React.useState<FetchState<T>>({
    status: "idle",
    items: [],
    error: null,
  });
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  // Debounced fetch. Empty query short-circuits to idle/no-results;
  // we never call the fetcher with a blank string (which would return
  // the entire dataset and cost an unnecessary round trip).
  React.useEffect(() => {
    const q = query.trim();
    if (!q) {
      setState({ status: "idle", items: [], error: null });
      return;
    }
    let cancelled = false;
    setState((s) => ({ ...s, status: "loading" }));
    const handle = setTimeout(async () => {
      const r = await fetcher(q);
      if (cancelled) return;
      if (r.status === "success") {
        setState({ status: "success", items: r.data ?? [], error: null });
        setHighlight(0);
      } else {
        setState({
          status: "error",
          items: [],
          error: r.error?.message ?? "Search failed",
        });
      }
    }, debounceMs);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, fetcher, debounceMs]);

  // Close on outside click.
  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const selectItem = (item: T) => {
    onChange(item);
    setOpen(false);
    setQuery("");
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (state.status !== "success" || state.items.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, state.items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const pick = state.items[highlight];
      if (pick) selectItem(pick);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  // Selected state: render a chip with a clear button so the picker
  // can't be edited inline (avoids the "stale selection vs. new
  // query" ambiguity).
  if (value !== null) {
    return (
      <div ref={containerRef}>
        <div className="flex items-center justify-between rounded-[11px] border border-default bg-card px-3.5 py-2.5">
          <div className="flex items-center gap-2 truncate">
            <Check className="size-4 text-emerald-600" aria-hidden />
            <div className="truncate text-sm text-ink">{renderSelected(value)}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setQuery("");
              setOpen(true);
            }}
            aria-label={clearLabel}
            className="rounded-md p-1 text-muted hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        {required && (
          // Hidden input keeps the surrounding form's required-state
          // accurate even after the chip replaces the search input.
          <input type="hidden" value="selected" />
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-2 rounded-[11px] border border-default bg-card px-3 py-2.5">
        <Search className="size-4 text-muted" aria-hidden />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={ariaLabel ?? placeholder}
          required={required}
          className="w-full bg-transparent text-sm focus:outline-none"
        />
      </div>
      {open && query.trim().length > 0 && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-[11px] border border-default bg-card shadow-card"
        >
          {state.status === "loading" && (
            <div className="px-3 py-2 text-xs text-muted">{searchingLabel}</div>
          )}
          {state.status === "error" && (
            <div role="alert" className="px-3 py-2 text-xs text-error">
              {state.error}
            </div>
          )}
          {state.status === "success" && state.items.length === 0 && (
            <div className="px-3 py-2 text-xs text-muted">{noResultsLabel}</div>
          )}
          {state.status === "success" &&
            state.items.map((item, i) => {
              const highlighted = i === highlight;
              return (
                <button
                  type="button"
                  key={rowKey(item)}
                  role="option"
                  aria-selected={highlighted}
                  onMouseEnter={() => setHighlight(i)}
                  onClick={() => selectItem(item)}
                  className={`block w-full cursor-pointer px-3 py-2 text-left text-sm transition-colors ${
                    highlighted ? "bg-surface" : "bg-card"
                  } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
                >
                  {renderRow(item, highlighted)}
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}
