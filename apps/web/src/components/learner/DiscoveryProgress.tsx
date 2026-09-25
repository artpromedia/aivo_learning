"use client";

/**
 * DiscoveryProgress — the learner's own view of their Discovery Adventure
 * (D01 1l). Age-respectful by construction: the four parts show only
 * Done · Paused (pick up anytime) · Not started yet — never a grade, a band, a
 * percentage, a "behind"/"low"/"gap" word, or a score. It reads the same
 * server coverage the family view uses (`DiscoveryBundleCoverage`) and maps
 * each area to friendly language; a null bundle simply shows every part as not
 * started (never a fabricated result).
 *
 * Accessibility (24): each part names its state as visible text (never colour
 * alone); the "keep going" / "take a break" controls are real 44px buttons.
 */
import { useTranslations } from "next-intl";
import { CheckCircle2, Circle, PauseCircle } from "lucide-react";
import {
  DISCOVERY_AREA_KEYS,
  isCountedCoverageState,
  type DiscoveryAreaKey,
  type DiscoveryBundleCoverage,
} from "@aivo/aivo-intelligence-contracts";
import { cn } from "@/lib/cn";
import { AREA_META } from "@/components/parent/learning-profile/area-meta";

type LearnerState = "done" | "paused" | "notStarted";

/** area key → the learner-facing part label leaf (never the academic subject). */
const PART_LEAF: Record<DiscoveryAreaKey, "numbers" | "readingWriting" | "talkingListening" | "feelingsFriends"> = {
  math: "numbers",
  ela: "readingWriting",
  speech: "talkingListening",
  sel: "feelingsFriends",
};

function learnerStateOf(coverage: DiscoveryBundleCoverage | null, area: DiscoveryAreaKey): LearnerState {
  const row = coverage?.areas.find((a) => a.key === area);
  if (!row) return "notStarted";
  if (isCountedCoverageState(row.state)) return "done";
  if (row.state === "assessing") return "paused";
  return "notStarted";
}

export function DiscoveryProgress({
  coverage,
  onKeepGoing,
  onTakeBreak,
}: {
  coverage: DiscoveryBundleCoverage | null;
  onKeepGoing?: () => void;
  onTakeBreak?: () => void;
}) {
  const t = useTranslations("learner.discoveryProgress");
  const tt = useTranslations("tutors");
  const states = DISCOVERY_AREA_KEYS.map((key) => ({ key, state: learnerStateOf(coverage, key) }));
  const done = states.filter((s) => s.state === "done").length;
  const allDone = done === DISCOVERY_AREA_KEYS.length;

  const chipFor = (state: LearnerState) => {
    const label = state === "done" ? t("stateDone") : state === "paused" ? t("statePaused") : t("stateNotStarted");
    const Icon = state === "done" ? CheckCircle2 : state === "paused" ? PauseCircle : Circle;
    const tone =
      state === "done"
        ? "bg-emerald-50 text-emerald-700"
        : state === "paused"
          ? "bg-violet-50 text-violet-700"
          : "bg-slate-100 text-slate-600";
    return (
      <span className={cn("inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[11px] font-extrabold", tone)}>
        <Icon className="size-[13px]" aria-hidden />
        {label}
      </span>
    );
  };

  return (
    <section aria-label={t("title")} className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <h2 className="font-heading text-[16px] font-bold text-ink">{t("title")}</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">{t("progress", { done })}</p>

      <ul className="mt-3 flex flex-col gap-2">
        {states.map(({ key, state }) => {
          const meta = AREA_META[key];
          return (
            <li key={key} data-part={key} className="rounded-[12px] bg-surface px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={cn("size-2.5 shrink-0 rounded-full", meta.dotClass)} aria-hidden />
                  <div>
                    <div className="text-[13.5px] font-extrabold text-ink">{t(`areas.${PART_LEAF[key]}`)}</div>
                    <div className="text-[11px] text-muted-faint">{t("withTutor", { tutor: tt(meta.tutor) })}</div>
                  </div>
                </div>
                {chipFor(state)}
              </div>
              {key === "speech" && <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{t("aacHint")}</p>}
            </li>
          );
        })}
      </ul>

      {!allDone && (onKeepGoing || onTakeBreak) && (
        <div className="mt-4 flex flex-wrap gap-2.5">
          {onKeepGoing && (
            <button
              type="button"
              onClick={onKeepGoing}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[11px] bg-gradient-primary px-5 py-2.5 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("keepGoing")}
            </button>
          )}
          {onTakeBreak && (
            <button
              type="button"
              onClick={onTakeBreak}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[11px] border border-subtle bg-card px-4 py-2.5 text-[13px] font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("takeBreak")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
