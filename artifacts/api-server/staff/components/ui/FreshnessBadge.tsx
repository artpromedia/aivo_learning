// No "use client": this chrome is stateless, so server components (the
// dashboard) render it with zero hydration; client islands may still import it.
import { CircleDot, Clock3, CircleSlash, Sigma, TriangleAlert, RotateCw, Info } from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

/**
 * Data-honesty chrome (admin design docs 05 §B and 12; gap B).
 *
 * Every metric an operator sees carries three facts alongside the number:
 * where it came from (source), when it was read (updated), and how much to
 * trust it (freshness). The five freshness levels are the contract's — and
 * `unavailable` is a state with a retry, never a rendered zero.
 *
 * Non-colour rule: each badge pairs a distinct glyph with its word, so the
 * levels survive greyscale and colour-vision deficiency.
 */

export type Freshness = "live" | "stale" | "partial" | "estimated" | "unavailable";

const GLYPHS: Record<Freshness, { icon: typeof CircleDot; fg: string; bg: string }> = {
  live: { icon: CircleDot, fg: "text-freshness-live", bg: "bg-freshness-live/10" },
  stale: { icon: Clock3, fg: "text-freshness-stale", bg: "bg-freshness-stale/10" },
  partial: { icon: TriangleAlert, fg: "text-freshness-partial", bg: "bg-freshness-partial/10" },
  estimated: { icon: Sigma, fg: "text-freshness-estimated", bg: "bg-freshness-estimated/10" },
  unavailable: { icon: CircleSlash, fg: "text-freshness-unavailable", bg: "bg-freshness-unavailable/10" },
};

const STATE_ID: Record<Freshness, AdminStateId> = {
  live: "data.live",
  stale: "data.stale",
  partial: "data.partial",
  estimated: "data.estimated",
  unavailable: "data.unavailable",
};

export function FreshnessBadge({
  freshness,
  asOf,
  missing,
  className,
}: {
  freshness: Freshness;
  /** Timestamp label for `stale` ("As of 09:12"). */
  asOf?: string;
  /** What is missing for `partial` ("billing-svc"). */
  missing?: string;
  className?: string;
}) {
  const t = useTranslations("platformOverview");
  const { icon: Icon, fg, bg } = GLYPHS[freshness];
  const label =
    freshness === "live" ? t("freshnessLive")
    : freshness === "stale" ? t("freshnessStale", { time: asOf ?? t("earlier") })
    : freshness === "partial" ? t("freshnessPartial", { source: missing ?? t("aSource") })
    : freshness === "estimated" ? t("freshnessEstimated")
    : t("freshnessUnavailable");
  return (
    <span
      data-state-id={STATE_ID[freshness]}
      title={freshness === "unavailable" ? t("kpiUnavailableHint") : undefined}
      className={cn("inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-xs font-extrabold text-slate-700", bg, className)}
    >
      {/* Glyph carries the level's colour; the word stays dark so it passes
          4.5:1 on every tinted background (F11). */}
      <Icon className={cn("h-3 w-3 shrink-0", fg)} aria-hidden />
      {label}
    </span>
  );
}

/**
 * Source + updated-at + methodology line under a KPI or chart. The methodology
 * popover appears only for derived figures (e.g. MRR normalisation) — a raw
 * count explains itself.
 */
export function SourceLine({
  source,
  updated,
  methodology,
  className,
}: {
  source: string;
  updated: string;
  methodology?: string;
  className?: string;
}) {
  const t = useTranslations("platformOverview");
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-500", className)}>
      <span>{t("source", { source })}</span>
      <span aria-hidden>·</span>
      <span>{t("updated", { time: updated })}</span>
      {methodology ? (
        <span className="inline-flex items-center gap-0.5" title={methodology}>
          <Info className="h-3 w-3" aria-hidden />
          <span className="underline decoration-dotted underline-offset-2">{t("methodology")}</span>
        </span>
      ) : null}
    </span>
  );
}

/**
 * The unavailable metric block — what renders IN PLACE of a number when the
 * read failed. Explicit about not being zero, and always retryable.
 */
export function UnavailableValue({ onRetry, className }: { onRetry?: () => void; className?: string }) {
  const t = useTranslations("platformOverview");
  return (
    <span data-state-id={"data.unavailable" satisfies AdminStateId} className={cn("inline-flex items-center gap-2", className)}>
      <span className="font-heading text-base font-semibold leading-none text-freshness-unavailable" title={t("kpiUnavailableHint")}>
        {t("kpiUnavailable")}
      </span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded-pill border border-plane-200 px-2 py-0.5 text-xs font-extrabold text-slate-500 hover:bg-plane-50"
        >
          <RotateCw className="h-3 w-3" aria-hidden />
          {t("retry")}
        </button>
      ) : null}
    </span>
  );
}
