"use client";

/**
 * "Jump to…" command palette (SPEC §14). Built EXCLUSIVELY from the
 * role-filtered navigation registry — navigation only. It deliberately
 * implies no learner/staff/global search: no scoped search endpoint exists,
 * so none is suggested. Keyboard: Ctrl/⌘+K opens, arrows move, Enter goes,
 * Escape closes with focus restored to the trigger.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import type { Role } from "@/lib/contracts/types";
import { navItemsForRole, type NavItem } from "./nav-config";

export function AdminJumpPalette({ role }: { role: Role }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [cursor, setCursor] = React.useState(0);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const items = React.useMemo(() => navItemsForRole("admin", role), [role]);
  const labelled = items.map((item) => ({ item, label: t(item.key) }));
  const matches = query.trim()
    ? labelled.filter(({ label }) => label.toLowerCase().includes(query.trim().toLowerCase()))
    : labelled;

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setCursor(0);
      // Focus lands in the input as soon as the dialog paints.
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const go = (item: NavItem) => {
    close();
    router.push(item.href);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="hidden items-center gap-2 rounded-pill border border-default bg-card px-3 py-2 text-xs font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:inline-flex"
      >
        <Search className="size-4" aria-hidden />
        {t("admin.jump.trigger")}
        <kbd className="rounded border border-default bg-surface px-1 text-[10px] font-semibold text-muted">⌘K</kbd>
      </button>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("admin.jump.dialogLabel")}
          className="fixed inset-0 z-[110]"
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setCursor((c) => Math.min(c + 1, matches.length - 1));
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setCursor((c) => Math.max(c - 1, 0));
            }
            if (event.key === "Enter" && matches[cursor]) {
              event.preventDefault();
              go(matches[cursor].item);
            }
          }}
        >
          <div className="absolute inset-0 bg-ink/40" onClick={close} />
          <div className="absolute inset-x-4 top-[15vh] mx-auto max-w-lg rounded-card border border-default bg-card p-3 shadow-card">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setCursor(0);
              }}
              placeholder={t("admin.jump.placeholder")}
              aria-label={t("admin.jump.placeholder")}
              role="combobox"
              aria-expanded="true"
              aria-controls="admin-jump-listbox"
              aria-activedescendant={matches[cursor] ? `admin-jump-${cursor}` : undefined}
              className="w-full rounded-input border border-default bg-surface px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <ul id="admin-jump-listbox" role="listbox" className="mt-2 max-h-[40vh] overflow-y-auto">
              {matches.length === 0 ? (
                <li className="px-3 py-4 text-center text-sm text-muted">{t("admin.jump.noMatches")}</li>
              ) : (
                matches.map(({ item, label }, index) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.href} role="option" id={`admin-jump-${index}`} aria-selected={index === cursor}>
                      <button
                        type="button"
                        onClick={() => go(item)}
                        onMouseEnter={() => setCursor(index)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm ${
                          index === cursor ? "bg-primary/10 font-extrabold text-primary" : "font-bold text-ink"
                        }`}
                      >
                        <Icon className="size-[18px] shrink-0" aria-hidden />
                        {label}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
