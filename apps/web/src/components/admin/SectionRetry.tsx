"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { RotateCw } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Retry for a server-rendered section whose upstream did not answer.
 * router.refresh() re-runs the server read without a full navigation, so the
 * rest of the page (and the operator's scroll position) survives the retry.
 */
export function SectionRetry({ className }: { className?: string }) {
  const t = useTranslations("admin.schoolLearner");
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className={cn(
        "inline-flex min-h-[40px] items-center gap-1.5 rounded-pill border border-default px-3.5 text-[12px] font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        className,
      )}
    >
      <RotateCw className="size-3.5" aria-hidden />
      {t("retry")}
    </button>
  );
}
