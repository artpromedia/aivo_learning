"use client";

import { useRouter } from "next/navigation";
import { CircleAlert, RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";

export function ReadFailure({
  title,
  reason,
  onRetry,
  retryHref,
}: {
  title?: string;
  reason: string;
  onRetry?: () => void;
  retryHref?: string;
}) {
  const t = useTranslations("platformB.common");
  const router = useRouter();

  return (
    <section
      role="status"
      aria-live="polite"
      data-state-id="data.unavailable"
      className="flex flex-wrap items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950"
    >
      <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold">{title ?? t("unavailable")}</h2>
        <p className="mt-1 text-sm">{reason}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          if (onRetry) onRetry();
          else if (retryHref) router.push(retryHref);
          else router.refresh();
        }}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-amber-500 bg-white px-3 text-sm font-semibold text-amber-950 hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        <RotateCw className="h-4 w-4" aria-hidden />
        {t("retry")}
      </button>
    </section>
  );
}
