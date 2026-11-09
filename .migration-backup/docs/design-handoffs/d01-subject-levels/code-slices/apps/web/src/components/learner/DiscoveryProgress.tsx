"use client";
import { Check, Pause } from "lucide-react";
import { useTranslations } from "next-intl";
import type { DiscoveryAreaKey, DiscoveryBundle } from "@/lib/api/family-learning-profile.v2";
import { areaTiles } from "@/lib/family/learning-profile-model.v2";
import { AREA_META } from "@/components/parent/learning-profile/area-meta";

/**
 * Learner-facing Discovery progress (board 1l). Friendly area names, tutor names, three states —
 * Done / Paused — pick up anytime / Not started yet. No grades, no coverage chips, no gap language.
 */
export function DiscoveryProgress({ discovery, onContinue, onBreak }: { discovery: DiscoveryBundle | null; onContinue: () => void; onBreak: () => void }) {
  const t = useTranslations("learner.discovery");
  const tiles = areaTiles(discovery);
  const learnerState = (key: DiscoveryAreaKey, state: string): "done" | "paused" | "notStarted" => {
    if (state === "sufficient" || state === "provisional") return "done";
    if (state === "not_started") return "notStarted";
    if (discovery?.status === "paused" || state === "deferred" || state === "inaccessible" || state === "unsupported" || state === "assessing" || state === "insufficient") return "paused";
    return key ? "notStarted" : "notStarted";
  };
  const done = tiles.filter((a) => learnerState(a.key, a.state) === "done").length;

  return (
    <section aria-label={t("title")} className="flex flex-col gap-3.5">
      <h1 className="m-0 font-display text-[26px] font-bold leading-tight text-ink">{t("title")}</h1>
      <p className="m-0 text-[15px] font-semibold text-muted">{t("progress", { done })}</p>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {tiles.map((a) => {
          const s = learnerState(a.key, a.state);
          return (
            <li key={a.key} className="flex min-h-[56px] items-center gap-3 rounded-[20px] border border-subtle bg-card px-4 py-3.5">
              <span className={`grid h-9 w-9 place-items-center rounded-full ${s === "done" ? "bg-emerald-50 text-emerald-700" : s === "paused" ? "bg-cyan-50 text-cyan-700" : "bg-slate-100 text-slate-500"}`} aria-hidden="true">
                {s === "done" ? <Check className="h-4 w-4" strokeWidth={3} /> : s === "paused" ? <Pause className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-current" />}
              </span>
              <div className="flex-1">
                <div className="text-base font-bold text-ink">{t(`area.${a.key}`)}</div>
                <div className="text-[13px] text-muted">{t(s, { tutor: AREA_META[a.key].tutor })}</div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-1 flex flex-col gap-2.5">
        <button type="button" onClick={onContinue} className="flex min-h-[56px] items-center justify-center rounded-pill bg-gradient-primary font-display text-lg font-semibold text-white shadow-purple active:scale-[0.98] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2">{t("keepGoing")}</button>
        <button type="button" onClick={onBreak} className="flex min-h-[56px] items-center justify-center rounded-pill border-[1.5px] border-default bg-card text-[17px] font-bold text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2">{t("takeBreak")}</button>
      </div>
      <p className="m-0 text-center text-[13px] text-muted">{t("aacHint")}</p>
    </section>
  );
}
