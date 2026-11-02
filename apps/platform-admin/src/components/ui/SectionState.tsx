"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleSlash, RotateCw } from "lucide-react";
import { composeSection, type SectionSource, type SectionView } from "@/lib/section-state";

interface SectionCtx {
  report: (source: SectionSource) => void;
  remove: (id: string) => void;
  setRetry: (id: string, retry: (() => void) | undefined) => void;
  sources: readonly SectionSource[];
  view: SectionView;
}

const Ctx = createContext<SectionCtx | null>(null);

/**
 * Section state (F12). The KPI strip and every grid on the page report their
 * read status here, keyed by source id. The freshness chip and ONE banner
 * (with a retry that re-runs list reads + refreshes the server-read summary)
 * are page-wide; whether figures render is decided per source.
 */
export function SectionStateProvider({ children }: { children: ReactNode }) {
  const [sources, setSources] = useState<Record<string, SectionSource>>({});
  const retries = useRef(new Map<string, () => void>());

  const report = useCallback((s: SectionSource) => {
    setSources((prev) => {
      const cur = prev[s.id];
      if (cur && cur.status === s.status && cur.freshness === s.freshness && cur.kind === s.kind && cur.sourceId === s.sourceId) {
        return prev;
      }
      return { ...prev, [s.id]: s };
    });
  }, []);
  const remove = useCallback((id: string) => {
    retries.current.delete(id);
    setSources((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);
  const setRetry = useCallback((id: string, retry: (() => void) | undefined) => {
    if (retry) retries.current.set(id, retry);
    else retries.current.delete(id);
  }, []);

  const list = useMemo(() => Object.values(sources), [sources]);
  const view = useMemo(() => composeSection(list), [list]);
  const value = useMemo(() => ({ report, remove, setRetry, sources: list, view }), [report, remove, setRetry, list, view]);

  return (
    <Ctx.Provider value={value}>
      {view.failed ? <SectionBanner onRetry={() => retries.current.forEach((fn) => fn())} /> : null}
      {children}
    </Ctx.Provider>
  );
}

function SectionBanner({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("sectionState");
  const router = useRouter();
  return (
    <div
      role="status"
      data-e2e="section-state-banner"
      data-state-id="data.unavailable"
      className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900"
    >
      <CircleSlash className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{t("bannerTitle")}</p>
        <p className="text-sm">{t("bannerBody")}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          onRetry();
          router.refresh();
        }}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-amber-400 bg-white px-3 text-sm font-bold text-amber-900 hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        <RotateCw className="h-3.5 w-3.5" aria-hidden />
        {t("retry")}
      </button>
    </div>
  );
}

/**
 * Report one read into the page's section and receive the composed view for
 * `sourceId` (the read's provenance label; undefined = page-level fallback).
 * `source` may be null to only observe. Outside a provider (unit renders,
 * isolated islands) it reports nothing and returns null, so callers fall back
 * to their own state.
 */
export function useSectionSource(
  sourceId: string | undefined,
  source: Omit<SectionSource, "id" | "sourceId"> | null,
  retry?: () => void,
): SectionView | null {
  const ctx = useContext(Ctx);
  const id = useId();
  const report = ctx?.report;
  const remove = ctx?.remove;
  const setRetry = ctx?.setRetry;
  const kind = source?.kind;
  const status = source?.status;
  const freshness = source?.freshness;

  useEffect(() => {
    if (!report || !kind || !status || !freshness) return;
    report({ id, sourceId, kind, status, freshness });
  }, [report, id, sourceId, kind, status, freshness]);
  useEffect(() => {
    if (!remove) return;
    return () => remove(id);
  }, [remove, id]);
  useEffect(() => {
    setRetry?.(id, retry);
  }, [setRetry, id, retry]);

  const sources = ctx?.sources;
  return useMemo(() => (sources ? composeSection(sources, sourceId) : null), [sources, sourceId]);
}
