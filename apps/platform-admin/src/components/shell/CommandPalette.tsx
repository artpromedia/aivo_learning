"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRecordSearch, type RecordKind } from "./useRecordSearch";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { useFocusTrap } from "@aivo/overlay-kit";
import type { SerializableNavGroup } from "@/components/nav/platform-admin-nav";

/**
 * Command palette (⌘K). Receives ONLY the role-filtered nav groups + actions the
 * layout already computed server-side — forbidden console labels/hrefs and
 * manage-gated actions never reach the browser (the HANDOFF's leakage fix).
 *
 * Overlay behaviour rides the shared primitive (@aivo/overlay-kit): focus is
 * captured into the search field, trapped while open, and RESTORED to the
 * topbar trigger on close; Escape closes; the page behind is scroll-locked
 * and inert. A polite live region announces the result count so
 * screen-reader users hear the list narrow as they type.
 */
/** `kind` is an ID (compared for styling and keys) — the rendered badge word
 *  is `kindWord`, translated. Never compare the word. */
interface PaletteItem {
  kind: "goto" | "action" | "record";
  kindWord: string;
  label: string;
  href: string;
}

export function CommandPalette({
  groups,
  actions,
  recordNotice,
  recordKinds,
  onClose,
}: {
  groups: SerializableNavGroup[];
  actions: { label: string; href: string }[];
  recordNotice?: string;
  recordKinds?: readonly RecordKind[];
  onClose: () => void;
}) {
  const t = useTranslations("shell.palette");
  const router = useRouter();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useFocusTrap<HTMLDivElement>({ active: true, onClose, initialFocus: inputRef });

  const gotoWord = t("kind.goto");
  const actionWord = t("kind.action");
  const records = useRecordSearch(q, recordKinds, groups);
  const localItems = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [];
    for (const g of groups) for (const it of g.items) out.push({ kind: "goto", kindWord: gotoWord, label: it.label, href: it.href });
    for (const a of actions) out.push({ kind: "action", kindWord: actionWord, label: a.label, href: a.href });
    const needle = q.trim().toLowerCase();
    // Search matches what the operator SEES: the translated label and badge word.
    return needle ? out.filter((i) => i.label.toLowerCase().includes(needle) || i.kindWord.toLowerCase().includes(needle)) : out;
  }, [q, groups, actions, gotoWord, actionWord]);

  const items = [...localItems, ...(records.page?.hits ?? [])];
  useEffect(() => setIdx(0), [q, records.page]);

  // One keyboard model on the combobox input (PD-06): the active option is
  // exposed via aria-activedescendant so screen readers announce it, and
  // Home/End jump the selection; Tab stays with the shared focus trap.
  function go(it: PaletteItem | undefined) {
    if (!it) return;
    onClose();
    router.push(it.href);
  }
  function onInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const n = items.length;
    if (e.key === "ArrowDown") { e.preventDefault(); if (n) setIdx((i) => (i + 1) % n); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (n) setIdx((i) => (i - 1 + n) % n); }
    else if (e.key === "Home" && n) { e.preventDefault(); setIdx(0); }
    else if (e.key === "End" && n) { e.preventDefault(); setIdx(n - 1); }
    else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (n) go(items[idx]);
      else if (records.canSubmit) void records.submit();
    }
  }
  const optionId = (i: number) => `${listId}-opt-${i}`;
  useEffect(() => {
    document.getElementById(optionId(idx))?.scrollIntoView?.({ block: "nearest" });
  });

  return (
    <div
      className="fixed inset-0 z-[130] flex items-start justify-center bg-slate-900/40 px-6 pb-6 pt-[88px] backdrop-blur-sm"
      onClick={onClose}
    >
      <div ref={panelRef} className="w-full max-w-[560px] overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t("dialogLabel")}>
        <div className="flex items-center gap-3 border-b border-plane-100 px-4 py-3.5">
          <Search className="h-[18px] w-[18px] text-slate-500" />
          <input
            ref={inputRef}
            value={q}
            aria-describedby={recordNotice || records.enabled ? listId + "-records" : undefined}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onInputKeyDown}
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={items.length ? optionId(idx) : undefined}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchLabel")}
            className="flex-1 bg-transparent text-base text-ink outline-none"
          />
          <span className="rounded-md border border-plane-100 bg-plane-100 px-1.5 py-0.5 text-xs font-extrabold text-slate-500">ESC</span>
        </div>
        {records.enabled ? (
          <div id={listId + "-records"} className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
            <button type="button" className="min-h-11 rounded-md border border-plane-100 px-3 disabled:opacity-60"
              disabled={!records.canSubmit} onClick={() => { inputRef.current?.focus(); void records.submit(); }}>
              {records.page?.cursor ? t("records.more") : t("records.find")}
            </button>
            <span role="status" aria-live="polite">
              {records.page && records.page.status !== "ready" ? t(`records.${records.page.status}`) : null}
            </span>
          </div>
        ) : recordNotice ? <p id={listId + "-records"} data-state="not_configured" className="px-4 py-2 text-sm">{recordNotice}</p> : null}
        {/* Screen-reader state: the visual list narrowing is announced. */}
        <div role="status" aria-live="polite" className="sr-only">
          {t("results", { count: items.length })}
        </div>
        <div id={listId} role="listbox" aria-label={t("searchLabel")} className="max-h-[360px] overflow-y-auto p-2">
          {items.length === 0 ? records.page ? null : (
            <div className="p-7 text-center text-sm text-slate-500">{t("noMatches")}</div>
          ) : (
            items.map((it, i) => (
              <div
                key={`${it.kind}:${it.href}`}
                id={optionId(i)}
                role="option"
                aria-selected={i === idx}
                tabIndex={-1}
                onMouseEnter={() => setIdx(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(it)}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm ${
                  i === idx ? "bg-aivo-primary/5" : ""
                }`}
              >
                <span className="break-all text-ink">{it.label}</span>
                <span
                  className={`ms-auto rounded-full px-[7px] py-0.5 text-xs font-extrabold ${
                    it.kind === "action" ? "bg-aivo-primary/5 text-aivo-primary-dark" : "bg-plane-100 text-slate-500"
                  }`}
                >
                  {it.kindWord}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
