"use client";
import { Pause } from "lucide-react";
import { useTranslations } from "next-intl";
import type { DiscoveryArea, DiscoveryBundle } from "@/lib/api/family-learning-profile.v2";
import { areaTiles } from "@/lib/family/learning-profile-model.v2";
import { AREA_META, GHOST_PILL } from "./area-meta";
import { CoverageChip } from "./CoverageChip";

export interface DiscoveryBundleProgressProps {
  discovery: DiscoveryBundle | null | undefined;
  learnerName: string;
  /** Pre-P01 fallback tiles (see legacyAreaTiles). Used only when `discovery` is not served. */
  fallbackTiles?: DiscoveryArea[];
  onResume?: () => void;
}

/** One bundle, exactly four sections. Section state is the server's coverage state; nothing is inferred from item counts here. */
export function DiscoveryBundleProgress({ discovery, learnerName, fallbackTiles, onResume }: DiscoveryBundleProgressProps) {
  const t = useTranslations("parent.learningProfile.discovery");
  const tSubjects = useTranslations("parent.learningProfile.subjects");
  const tiles = discovery ? areaTiles(discovery) : fallbackTiles ?? areaTiles(null);
  const status = discovery?.status ?? "not_started";
  const statusTone = status === "complete" ? "bg-emerald-50 text-emerald-700" : status === "paused" ? "bg-orange-50 text-orange-700" : status === "in_progress" ? "bg-violet-50 text-violet-700" : "bg-slate-100 text-slate-600";

  return (
    <section aria-label={t("aria")} className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 font-display text-[15px] font-bold text-ink">{t("title")}</h2>
        <span className={`rounded-pill px-2.5 py-1 text-[11px] font-extrabold ${statusTone}`}>{t(`status.${status}`, { n: discovery?.pausedAfterSection ?? 0 })}</span>
      </div>
      <p className="mb-0 mt-1 text-[12.5px] leading-relaxed text-muted">{t("body", { name: learnerName })}</p>
      <ul className="mt-3 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
        {tiles.map((a) => (
          <li key={a.key} className={`flex flex-col gap-1.5 rounded-[12px] border-t-[3px] bg-surface px-3 py-2.5 ${AREA_META[a.key].borderClass}`}>
            <div className="text-[13px] font-extrabold text-ink">{tSubjects(a.key)}</div>
            <CoverageChip state={a.state} />
            {a.detail ? <div className="text-[11.5px] leading-snug text-muted">{a.detail}</div> : null}
          </li>
        ))}
      </ul>
      {discovery ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-muted">
          {status === "paused" ? <Pause className="h-3.5 w-3.5 text-orange-700" aria-hidden="true" /> : null}
          <span>{t(status === "paused" ? "footer.paused" : status === "complete" ? "footer.complete" : "footer.inProgress", { breaks: discovery.breaksTaken })}</span>
          {discovery.resumable && onResume ? (
            <button type="button" onClick={onResume} className={`ml-auto ${GHOST_PILL}`}>{t("resume")}</button>
          ) : null}
        </div>
      ) : (
        <p className="mb-0 mt-2.5 text-xs text-muted">{t("notServedYet")}</p>
      )}
    </section>
  );
}
