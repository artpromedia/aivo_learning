"use client";

/**
 * FX03 "Level vs grade" strip: one row per tutor the learner has opened —
 * enrolled grade, current level (shared vocabulary), skills to grade, last
 * movement, and the pending "raise delivery level" recommendation when one
 * exists. Read-only; an unreadable projection renders an honest unavailable
 * line, never a guessed level.
 */
import * as React from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { LevelLabel, normalizeLevelBand } from "@aivo/learner-ui";
import { useResult, type UseResultState } from "@/lib/api/useResult";
import { getProgressToGradeLevel, type ProgressToGradeLevel } from "@/lib/api/adaptive-learning";
import { listPendingProfileRecommendations } from "@/lib/api/recommendation-approvals";
import { useLevelCopy } from "@/lib/levels/useLevelCopy";
import { subjectDisplayName } from "@/lib/subjects/canonical";

type StripProps = {
  learnerId: string;
  name: string;
  /** Where the raise-delivery-level CTA points (the approvals card). */
  recommendationsHref?: string;
};

export function LevelVsGradeStrip(props: StripProps) {
  const { learnerId } = props;
  const levels = useResult(() => getProgressToGradeLevel(learnerId), [learnerId]);
  return <LevelVsGradeDetails {...props} levels={levels} />;
}

/** The subject cards and grade details must describe the same read. */
export function LevelVsGradeDetails({
  learnerId, name, recommendationsHref, levels, subjectLabel,
}: StripProps & {
  levels: UseResultState<ProgressToGradeLevel | null>;
  subjectLabel?: string;
}) {
  const t = useTranslations("levels.strip");
  const tsn = useTranslations("subjectNames");
  const format = useFormatter();
  const levelCopy = useLevelCopy("parent");
  const recs = useResult(() => listPendingProfileRecommendations(learnerId), [learnerId]);

  const pendingRaise =
    recs.status === "success" &&
    (recs.data ?? []).some((r) => r.type === "delivery_level_change");

  const subjectName = (key: string) => subjectDisplayName(key, tsn);

  let body: React.ReactNode;
  if (levels.status === "loading") {
    body = <div className="h-12 animate-pulse rounded-xl bg-slate-100" aria-hidden />;
  } else if (levels.status !== "success" || !levels.data) {
    body = (
      <p className="text-xs font-bold text-muted" data-testid="level-strip-unavailable">
        {t("unavailable", { name })}
      </p>
    );
  } else {
    const rows = Object.values(levels.data.subjects).filter(
      (s) => s.distinctSkills > 0 || s.lastEvidenceAt,
    );
    body =
      rows.length === 0 ? (
        <p className="text-xs font-bold text-muted" data-testid="level-strip-empty">
          {t("empty", { name })}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[320px] text-left text-xs">
            <thead>
              <tr className="text-xs font-bold uppercase tracking-wide text-muted-faint">
                <th scope="col" className="py-1.5 pr-3">{subjectLabel ?? t("tutor")}</th>
                <th scope="col" className="py-1.5 pr-3">{t("enrolled")}</th>
                <th scope="col" className="py-1.5 pr-3">{t("current")}</th>
                <th scope="col" className="hidden py-1.5 pr-3 sm:table-cell">{t("lastMovement")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const copy = levelCopy({
                  deliveryBand: s.deliveryLevel,
                  gradeBand: s.gradeBand,
                });
                const caughtUp = s.caughtUp ?? copy.caughtUp;
                const grade = normalizeLevelBand(s.gradeBand);
                const when = s.lastEvidenceAt ? new Date(s.lastEvidenceAt) : null;
                return (
                  <tr
                    key={s.subjectKey}
                    className="border-t border-surface align-top"
                    data-testid={`level-strip-row-${s.subjectKey}`}
                  >
                    <th scope="row" className="py-2 pr-3 font-extrabold text-ink">
                      {subjectName(s.subjectKey)}
                    </th>
                    <td className="py-2 pr-3 font-bold text-ink-2">{grade ?? "—"}</td>
                    <td className="py-2 pr-3">
                      <LevelLabel label={copy.label} caughtUp={caughtUp} compact />
                      <div className="mt-1 text-xs font-bold text-muted-faint">
                        {caughtUp
                          ? t("caughtUp")
                          : typeof s.skillsToGrade === "number"
                            ? t("skillsToGrade", { count: s.skillsToGrade })
                            : null}
                      </div>
                    </td>
                    <td className="hidden py-2 pr-3 text-muted sm:table-cell">
                      {when && !Number.isNaN(when.getTime())
                        ? format.dateTime(when, { month: "short", day: "numeric" })
                        : t("never")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
  }

  return (
    <section
      aria-labelledby={`level-strip-${learnerId}`}
      className="rounded-lg border border-default bg-surface p-4"
      data-testid="level-vs-grade-strip"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={`level-strip-${learnerId}`} className="font-heading text-base font-bold text-ink">
            {t("title")}
          </h2>
          {!subjectLabel && <p className="mt-0.5 text-xs text-muted">{t("sub", { name })}</p>}
        </div>
        {pendingRaise && recommendationsHref && (
          <Link
            href={recommendationsHref}
            data-testid="level-strip-raise-cta"
            className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-4 text-xs font-bold text-white"
          >
            {t("raiseCta")}
          </Link>
        )}
      </div>
      <div className="mt-3">{body}</div>
    </section>
  );
}
