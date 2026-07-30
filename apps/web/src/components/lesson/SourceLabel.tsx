"use client";

/**
 * SourceLabel (design doc 05; ADR 0014 Decisions 5/6) — the honest content-
 * source line for ADULT surfaces ("Why this lesson?" / session summaries).
 * Renders ONLY from persisted provenance enums (lib/lesson/source-label);
 * absent/unknown provenance renders nothing at all. Compact by default;
 * `expanded` adds the plain-language detail line and, for fallbacks, the
 * typed reason code (a fallback is never silent — doc 04).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { BadgeCheck, BookOpenCheck, Library, LifeBuoy, Eye, PauseCircle, Sparkles } from "lucide-react";
import {
  resolveSourceLabelId,
  type ContentProvenance,
  type SourceLabelId,
} from "@/lib/lesson/source-label";
import { cn } from "@/lib/cn";

const META: Record<SourceLabelId, { icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>; tint: string }> = {
  aiGenerated: { icon: Sparkles, tint: "border-violet-200 bg-violet-50 text-violet-800" },
  aiGeneratedReviewed: { icon: BadgeCheck, tint: "border-violet-200 bg-violet-50 text-violet-800" },
  reviewedBank: { icon: Library, tint: "border-teal-200 bg-teal-50 text-teal-800" },
  authored: { icon: BookOpenCheck, tint: "border-slate-200 bg-slate-50 text-slate-700" },
  authoredFallback: { icon: LifeBuoy, tint: "border-amber-200 bg-amber-50 text-amber-800" },
  observational: { icon: Eye, tint: "border-sky-200 bg-sky-50 text-sky-800" },
  paused: { icon: PauseCircle, tint: "border-slate-200 bg-slate-50 text-slate-700" },
};

export function SourceLabel({
  provenance,
  expanded = false,
  className,
}: {
  provenance: ContentProvenance | null | undefined;
  expanded?: boolean;
  className?: string;
}) {
  const t = useTranslations("lesson.source");
  const id = resolveSourceLabelId(provenance);
  if (!id) return null;
  const { icon: Icon, tint } = META[id];

  return (
    <div className={cn("inline-flex flex-col items-start gap-1", className)}>
      <span className={cn("inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-[11.5px] font-extrabold", tint)}>
        <Icon className="size-3.5 shrink-0" aria-hidden />
        {t(id)}
      </span>
      {expanded && (
        <span className="max-w-prose text-[12px] leading-relaxed text-slate-500">
          {t(`detail.${id}`)}
          {id === "authoredFallback" && provenance?.fallbackReason ? (
            <> {t("fallbackReason", { reason: provenance.fallbackReason })}</>
          ) : null}
        </span>
      )}
    </div>
  );
}
