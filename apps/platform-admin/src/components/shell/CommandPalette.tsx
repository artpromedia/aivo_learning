"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  kind: "goto" | "action";
  kindWord: string;
  label: string;
  href: string;
}

export function CommandPalette({
  groups,
  actions,
  onClose,
}: {
  groups: SerializableNavGroup[];
  actions: { label: string; href: string }[];
  onClose: () => void;
}) {
  const t = useTranslations("shell.palette");
  const router = useRouter();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useFocusTrap<HTMLDivElement>({ active: true, onClose, initialFocus: inputRef });

  const gotoWord = t("kind.goto");
  const actionWord = t("kind.action");
  const items = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [];
    for (const g of groups) for (const it of g.items) out.push({ kind: "goto", kindWord: gotoWord, label: it.label, href: it.href });
    for (const a of actions) out.push({ kind: "action", kindWord: actionWord, label: a.label, href: a.href });
    const needle = q.trim().toLowerCase();
    // Search matches what the operator SEES: the translated label and badge word.
    return needle ? out.filter((i) => i.label.toLowerCase().includes(needle) || i.kindWord.toLowerCase().includes(needle)) : out;
  }, [q, groups, actions, gotoWord, actionWord]);

  useEffect(() => setIdx(0), [q]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => (i + 1) % Math.max(1, items.length)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => (i - 1 + items.length) % Math.max(1, items.length)); }
      else if (e.key === "Enter") { const it = items[idx]; if (it) { onClose(); router.push(it.href); } }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, idx, onClose, router]);

  return (
    <div
      className="fixed inset-0 z-[130] flex items-start justify-center bg-slate-900/40 px-6 pb-6 pt-[88px] backdrop-blur-sm"
      onClick={onClose}
    >
      <div ref={panelRef} className="w-full max-w-[560px] overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t("dialogLabel")}>
        <div className="flex items-center gap-3 border-b border-plane-100 px-4 py-3.5">
          <Search className="h-[18px] w-[18px] text-slate-400" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchLabel")}
            className="flex-1 bg-transparent text-[15px] text-ink outline-none"
          />
          <span className="rounded-md border border-plane-100 bg-plane-100 px-1.5 py-0.5 text-[10.5px] font-extrabold text-slate-400">ESC</span>
        </div>
        {/* Screen-reader state: the visual list narrowing is announced. */}
        <div role="status" aria-live="polite" className="sr-only">
          {t("results", { count: items.length })}
        </div>
        <div className="max-h-[360px] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="p-7 text-center text-[13px] text-slate-400">{t("noMatches")}</div>
          ) : (
            items.map((it, i) => (
              <button
                key={`${it.kind}:${it.href}`}
                onMouseEnter={() => setIdx(i)}
                onClick={() => { onClose(); router.push(it.href); }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-[14px] ${
                  i === idx ? "bg-aivo-primary/5" : ""
                }`}
              >
                <span className="text-ink">{it.label}</span>
                <span
                  className={`ms-auto rounded-full px-[7px] py-0.5 text-[10.5px] font-extrabold uppercase tracking-[0.05em] ${
                    it.kind === "action" ? "bg-aivo-primary/5 text-aivo-primary-dark" : "bg-plane-100 text-slate-400"
                  }`}
                >
                  {it.kindWord}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
