"use client";

import * as React from "react";
import { UserRound } from "lucide-react";
import { cn } from "@/lib/cn";
import { DataFreshnessBadge } from "./DataFreshnessBadge";
import type { FreshnessInput } from "./contract";

/**
 * Context header (doc 03): greeting + date left, freshness + ONE context
 * switcher right. The shell owns the only logo; learner identity lives in
 * the switcher and content sentences — never repeated in a hero, snapshot
 * card, and chip row.
 */
export function HomeContextHeader({
  greeting,
  dateLine,
  contextLine,
  freshness,
  switcher,
  className,
}: {
  /** Localized greeting sentence — rendered as the page h1. */
  greeting: string;
  /** Localized date/eyebrow line ("Monday, July 27"). */
  dateLine?: string;
  /** Optional extra context (teacher school, therapist caseload label). */
  contextLine?: string;
  freshness?: FreshnessInput;
  /** The one ContextSwitcher, only when authorized for >1 context. */
  switcher?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        {dateLine && (
          <p className="text-sm font-bold uppercase tracking-[0.08em] text-muted-faint">
            {dateLine}
            {contextLine ? ` · ${contextLine}` : null}
          </p>
        )}
        <h1 className="font-heading text-2xl font-bold leading-tight tracking-[-0.015em] text-ink sm:text-3xl">{greeting}</h1>
      </div>
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3 pt-1.5 sm:shrink-0">
        {freshness && <DataFreshnessBadge input={freshness} />}
        {switcher}
      </div>
    </header>
  );
}

export interface ContextOption {
  id: string;
  label: string;
  /** Secondary line in the menu (age/grade, class meta). */
  meta?: string;
  avatarUrl?: string;
  initial?: string;
}

/**
 * The one context switcher (learner / class / caseload). A single authorized
 * context renders a static chip; multiple render a listbox-pattern menu.
 * Caregivers with multiple grants and no explicit pick get `mustChoose`
 * emphasis — nothing loads until a deliberate selection (PR3-P1-07).
 */
export function ContextSwitcher({
  options,
  activeId,
  onChange,
  label,
  manageAction,
  mustChoose,
  className,
}: {
  options: ContextOption[];
  activeId: string | null;
  onChange: (id: string) => void;
  /** Localized aria-label ("Switch learner"). */
  label: string;
  /** Optional trailing menu row ("Manage learners"). */
  manageAction?: React.ReactNode;
  mustChoose?: boolean;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const optionRefs = React.useRef(new Map<string, HTMLButtonElement>());
  const active = options.find((o) => o.id === activeId) ?? null;
  const closeAndRestore = React.useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  React.useEffect(() => {
    if (!open) return;
    optionRefs.current.get(activeId ?? options[0]?.id)?.focus();
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAndRestore();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, activeId, options, closeAndRestore]);

  if (options.length === 0) return null;

  const chipInner = (option: ContextOption | null, placeholder?: string) => (
    <>
      {option?.avatarUrl ? (
        <img src={option.avatarUrl} alt="" className="size-6 shrink-0 rounded-full object-cover" />
      ) : option?.initial?.trim() ? (
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-extrabold text-primary">
          {option.initial}
        </span>
      ) : (
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-ink">
          <UserRound className="size-4" aria-hidden />
        </span>
      )}
      <span className="max-w-[140px] truncate text-sm font-extrabold text-ink">
        {option?.label ?? placeholder}
      </span>
      {option?.meta && <span className="text-xs text-muted">{option.meta}</span>}
    </>
  );

  if (options.length === 1 && !mustChoose) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-2 rounded-pill border border-default bg-card px-3 py-1.5",
          className,
        )}
      >
        {chipInner(options[0])}
      </span>
    );
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex min-h-[40px] items-center gap-2 rounded-pill border bg-card px-3.5 py-1.5 hover:bg-ws-pill-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2",
          mustChoose && !active ? "border-primary shadow-purple" : "border-default",
        )}
      >
        {chipInner(active, label)}
        <span aria-hidden className="text-muted-faint">
          ▾
        </span>
      </button>
      {open && (
        <div
          role="listbox"
          aria-label={label}
          onKeyDown={(event) => {
            const currentIndex = options.findIndex((option) => option.id === document.activeElement?.getAttribute("data-context-option"));
            const index = currentIndex < 0 ? Math.max(0, options.findIndex((option) => option.id === activeId)) : currentIndex;
            if (event.key === "Escape") {
              event.preventDefault();
              closeAndRestore();
            } else if (event.key === "Tab") {
              setOpen(false);
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
              event.preventDefault();
              const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
              optionRefs.current.get(options[next]?.id)?.focus();
            } else if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              (document.activeElement as HTMLButtonElement | null)?.click();
            }
          }}
          className="absolute end-0 z-20 mt-2 w-64 rounded-ws-row border border-default bg-card p-1.5 shadow-modal"
        >
          {options.map((o) => {
            const selected = o.id === activeId;
            return (
              <button
                key={o.id}
                ref={(node) => {
                  if (node) optionRefs.current.set(o.id, node);
                  else optionRefs.current.delete(o.id);
                }}
                data-context-option={o.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  if (!selected) onChange(o.id);
                  closeAndRestore();
                }}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-start hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  selected && "bg-primary/5",
                )}
              >
                {chipInner(o)}
              </button>
            );
          })}
        </div>
      )}
      {open && manageAction && <div className="absolute end-0 z-20 mt-2 translate-y-full border-t border-subtle bg-card pt-1">{manageAction}</div>}
    </div>
  );
}
