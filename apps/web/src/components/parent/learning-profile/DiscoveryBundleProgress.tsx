"use client";

/**
 * DiscoveryBundleProgress — the one Discovery bundle across its four areas
 * (D01 16 / 1a footer). It renders only server facts from the parsed coverage
 * envelope: the bundle status, the four area section tiles with their own
 * coverage chips, and — for a PERSISTED bundle — the breaks taken. A
 * legacy-inferred bundle (no run persisted) shows no break count and no
 * per-item detail, because those were never tracked (contract M-0297).
 *
 * "Resume Discovery" appears only when the server says the bundle is resumable;
 * it never fabricates progress or a "days" figure the wire does not carry.
 *
 * Accessibility (24): the status is visible text; each tile names its area and
 * state; Resume is a real 44px button with a focus ring.
 */
import { useTranslations } from "next-intl";
import { PlayCircle, Pause } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ParsedDiscoveryCoverage } from "@/lib/api/family-learning-profile";
import { discoveryCoverageCount, type DiscoveryAreaRow } from "@/lib/family/learning-profile-model";
import { CoverageChip } from "./CoverageChip";
import { AREA_ORDER } from "./area-meta";

export function DiscoveryBundleProgress({
  coverage,
  areas,
  onResume,
}: {
  coverage: ParsedDiscoveryCoverage;
  areas: DiscoveryAreaRow[];
  onResume?: () => void;
}) {
  const t = useTranslations("parent.learningProfile");
  const td = useTranslations("parent.learningProfile.discovery");
  const persisted = coverage.basis === "persisted";
  const count = discoveryCoverageCount(areas);

  let status: string;
  if (coverage.status === "complete") {
    status = td("status.complete", { count: count ?? 0 });
  } else if (coverage.status === "paused" && coverage.pausedAfterSection !== undefined) {
    status = td("status.paused", { n: coverage.pausedAfterSection });
  } else if (coverage.status === "in_progress") {
    status = td("status.inProgress");
  } else {
    status = td("status.notStarted");
  }

  let footer: string | null = null;
  if (persisted && coverage.status === "complete") {
    footer = td("footer.complete", { breaks: coverage.breaksTaken });
  } else if (coverage.status === "paused" && coverage.pausedAfterSection !== undefined) {
    footer = td("footer.paused", { n: coverage.pausedAfterSection });
  }

  return (
    <section
      data-discovery-bundle={coverage.basis}
      aria-label={td("title")}
      className="rounded-[18px] border border-default bg-card p-5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-[15px] font-bold text-ink">{td("title")}</h2>
        <span
          data-bundle-status={coverage.status}
          className="rounded-pill bg-surface px-2.5 py-1 text-[11.5px] font-extrabold text-muted-strong"
        >
          {status}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {AREA_ORDER.map((meta) => {
          const row = areas.find((a) => a.key === meta.key);
          const state = row?.state ?? null;
          const detail = row?.counts
            ? td("itemsDetail", { independent: row.counts.independent, needed: row.counts.needed })
            : null;
          return (
            <div
              key={meta.key}
              data-section={meta.key}
              className={cn("rounded-[12px] border-t-[3px] bg-surface px-3 py-2.5", meta.borderClass)}
            >
              {/* Every DiscoveryAreaKey is a subjects.* leaf. */}
              <div className="text-[12.5px] font-extrabold text-ink">{t(`subjects.${meta.key}`)}</div>
              <div className="mt-1.5">
                <CoverageChip
                  state={state}
                  subdomains={row?.subdomains?.map((s) => ({ key: s.key, state: s.state })) ?? null}
                />
              </div>
              {detail && <div className="mt-1 text-[10.5px] text-muted-faint">{detail}</div>}
            </div>
          );
        })}
      </div>

      {footer && (
        <p className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-muted">
          <Pause className="mt-0.5 size-[13px] shrink-0 text-muted-faint" aria-hidden />
          <span>{footer}</span>
        </p>
      )}

      {coverage.resumable && onResume && (
        <button
          type="button"
          onClick={onResume}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-subtle bg-card px-4 py-2 text-[12.5px] font-extrabold text-primary-dark hover:bg-[color-mix(in_srgb,var(--aivo-primary)_6%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <PlayCircle className="size-[15px]" aria-hidden />
          {td("resume")}
        </button>
      )}
    </section>
  );
}
