"use client";

/**
 * Toolbar refresh: re-run the server read. No auto-refresh exists; the
 * administrator decides when to re-read. Shares the page-wide pending
 * state with the incident retry controls (AdminRefreshScope), so one
 * in-flight refresh disables every refresh/retry surface at once.
 */
import { useTranslations } from "next-intl";
import { useAdminRefresh, useOnline } from "./AdminRefreshScope";

export function AdminRefreshButton() {
  const { pending, startRefresh } = useAdminRefresh();
  const online = useOnline();
  const t = useTranslations();
  return (
    <button
      type="button"
      onClick={() => startRefresh()}
      disabled={pending || !online}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-input border border-default bg-card px-4 text-sm font-semibold text-ink transition hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
    >
      <span aria-hidden="true" className={pending ? "animate-spin motion-reduce:animate-none" : undefined}>
        ⟳
      </span>
      {pending ? t("admin.dashboard.toolbar.refreshing") : t("admin.dashboard.toolbar.refresh")}
    </button>
  );
}
