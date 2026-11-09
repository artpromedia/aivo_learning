"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleSlash, RotateCw, TriangleAlert } from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import {
  composeAdminSection,
  type AdminSectionSource,
  type AdminSectionView,
} from "@/lib/admin-dashboard/section-state";
import { cn } from "@/lib/cn";

interface SectionCtx {
  report: (source: AdminSectionSource) => void;
  remove: (id: string) => void;
  setRetry: (id: string, retry: (() => void) | undefined) => void;
  retryAll: () => void;
  sources: readonly AdminSectionSource[];
  view: AdminSectionView;
}

const Ctx = React.createContext<SectionCtx | null>(null);

/**
 * Page-level state for one customer-admin page (F17). Mounted ONCE by the
 * admin console shell around every page: StatStrips and AdminDataGrids report
 * their read status here and the page renders ONE banner with Retry when any
 * read failed — never a banner per widget. Retry re-runs every registered
 * client read and refreshes the server-rendered sections (router.refresh).
 *
 * Pages that render their own page-level status (the command center's data
 * status island) simply don't report into it, so a page never shows two.
 */
export function AdminSectionStateProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [sources, setSources] = React.useState<Record<string, AdminSectionSource>>({});
  const retries = React.useRef(new Map<string, () => void>());

  const report = React.useCallback((s: AdminSectionSource) => {
    setSources((prev) => {
      const cur = prev[s.id];
      if (cur && cur.status === s.status && cur.freshness === s.freshness && cur.kind === s.kind && cur.sourceId === s.sourceId) {
        return prev;
      }
      return { ...prev, [s.id]: s };
    });
  }, []);
  const remove = React.useCallback((id: string) => {
    retries.current.delete(id);
    setSources((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);
  const setRetry = React.useCallback((id: string, retry: (() => void) | undefined) => {
    if (retry) retries.current.set(id, retry);
    else retries.current.delete(id);
  }, []);
  const retryAll = React.useCallback(() => {
    retries.current.forEach((fn) => fn());
    router.refresh();
  }, [router]);

  const list = React.useMemo(() => Object.values(sources), [sources]);
  const view = React.useMemo(() => composeAdminSection(list), [list]);
  const value = React.useMemo(
    () => ({ report, remove, setRetry, retryAll, sources: list, view }),
    [report, remove, setRetry, retryAll, list, view],
  );

  return (
    <Ctx.Provider value={value}>
      {view.failed ? (
        <AdminPageStateBanner
          state={view.allFailed ? "unavailable" : "partial"}
          onRetry={retryAll}
          className="mb-4"
        />
      ) : null}
      {children}
    </Ctx.Provider>
  );
}

/** The page's composed view and its Retry; null outside a provider. */
export function useAdminSectionState(): Pick<SectionCtx, "view" | "retryAll"> | null {
  const ctx = React.useContext(Ctx);
  return ctx ? { view: ctx.view, retryAll: ctx.retryAll } : null;
}

/**
 * Report one read into the page state and receive the composed view for
 * `sourceId`. `source` may be null to only observe. Outside a provider it
 * reports nothing and returns null, so callers fall back to their own state.
 */
export function useAdminSectionSource(
  sourceId: string | undefined,
  source: Omit<AdminSectionSource, "id" | "sourceId"> | null,
  retry?: () => void,
): AdminSectionView | null {
  const ctx = React.useContext(Ctx);
  const id = React.useId();
  const report = ctx?.report;
  const remove = ctx?.remove;
  const setRetry = ctx?.setRetry;
  const kind = source?.kind;
  const status = source?.status;
  const freshness = source?.freshness;

  React.useEffect(() => {
    if (!report || !kind || !status || !freshness) return;
    report({ id, sourceId, kind, status, freshness });
  }, [report, id, sourceId, kind, status, freshness]);
  React.useEffect(() => {
    if (!remove) return;
    return () => remove(id);
  }, [remove, id]);
  React.useEffect(() => {
    setRetry?.(id, retry);
  }, [setRetry, id, retry]);

  const sources = ctx?.sources;
  return React.useMemo(() => (sources ? composeAdminSection(sources, sourceId) : null), [sources, sourceId]);
}

export type AdminPageState = "partial" | "unavailable" | "stale";

const BANNER_STATE_ID: Record<AdminPageState, AdminStateId> = {
  partial: "data.partial",
  unavailable: "data.unavailable",
  stale: "data.stale",
};

/**
 * The page-level state banner (F17). One per page, above the content:
 *   partial     — some reads failed; figures that depend on them show Unavailable
 *   unavailable — nothing on the page could be read
 *   stale       — data shown is older than its freshness window (`asOf`)
 * Retry is always offered when the caller can re-read; it is never a
 * dead button (no handler = no button).
 */
export function AdminPageStateBanner({
  state,
  asOf,
  reference,
  onRetry,
  className,
}: {
  state: AdminPageState;
  /** Localized "as of" label for `stale`. */
  asOf?: string;
  /** Support reference the user can quote (server-produced). */
  reference?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useTranslations("admin.pageState");
  const Icon = state === "unavailable" ? CircleSlash : TriangleAlert;
  return (
    <div
      role="status"
      data-e2e="admin-page-state-banner"
      data-state-id={BANNER_STATE_ID[state]}
      className={cn(
        "flex flex-wrap items-start gap-x-3 gap-y-2 rounded-md border px-4 py-3 text-sm",
        state === "unavailable" ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-bold">
          {state === "stale" ? t("stale.title") : state === "unavailable" ? t("unavailable.title") : t("partial.title")}
        </p>
        <p>
          {state === "stale"
            ? t("stale.body", { asOf: asOf ?? "" })
            : state === "unavailable"
              ? t("unavailable.body")
              : t("partial.body")}
        </p>
        {reference ? <p className="mt-1 text-xs">{t("reference", { reference })}</p> : null}
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className={cn(
            "inline-flex min-h-[36px] items-center gap-1.5 rounded-sm border bg-card px-3 text-sm font-bold hover:bg-surface-hover",
            state === "unavailable" ? "border-red-300" : "border-amber-300",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          )}
        >
          <RotateCw className="size-3.5" aria-hidden />
          {t("retry")}
        </button>
      ) : null}
    </div>
  );
}
