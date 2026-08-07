"use client";

/**
 * The dashboard's ONE always-present client island: re-run the server read.
 * No auto-refresh exists; the administrator decides when to re-read.
 */
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useTranslations } from "next-intl";

export function AdminRefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const t = useTranslations();
  return (
    <button
      type="button"
      onClick={() => startTransition(() => router.refresh())}
      disabled={pending}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-input border border-default bg-card px-4 text-sm font-semibold text-ink transition hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
    >
      <span aria-hidden="true" className={pending ? "animate-spin" : undefined}>
        ⟳
      </span>
      {t("admin.dashboard.toolbar.refresh")}
      <span aria-live="polite" className="sr-only">
        {pending ? t("admin.dashboard.toolbar.refreshing") : ""}
      </span>
    </button>
  );
}
