"use client";

/**
 * D04 — the practice-preparation states around the companion launch:
 * preparing (the session is created and persisted server-side — leaving
 * the page never loses it) and failed_prep (calm retry, no blame). The
 * ready state is the redirect into the real session, so it never renders
 * here.
 */
import * as React from "react";
import { useTranslations } from "next-intl";

export function PracticePreparationState({
  state,
  onRetry,
}: {
  state: "preparing" | "failed";
  onRetry: () => void;
}) {
  const t = useTranslations("learner.classwork");
  if (state === "preparing") {
    return (
      <div role="status" aria-live="polite" className="mt-4 rounded-card border border-default bg-card p-4">
        <p className="text-[14px] font-extrabold text-ink">◐ {t("prepTitle")}</p>
        <p className="mt-1 text-[12.5px] text-muted">{t("prepBody")}</p>
      </div>
    );
  }
  return (
    <div role="alert" className="mt-4 rounded-card border border-default bg-card p-4">
      <p className="text-[14px] font-extrabold text-ink">{t("prepFailedTitle")}</p>
      <p className="mt-1 text-[12.5px] text-muted">{t("prepFailedBody")}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 inline-flex min-h-12 items-center rounded-2xl border-2 border-default bg-card px-5 py-2.5 text-[14px] font-extrabold text-ink-2 hover:bg-surface"
      >
        {t("tryAgain")}
      </button>
    </div>
  );
}
