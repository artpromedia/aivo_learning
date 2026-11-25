"use client";

import { useLocale, useTranslations } from "next-intl";
import type { HomeworkAssignment } from "@/lib/contracts/types";

export function ParentHomeworkSolutionHistory({
  reveals,
}: {
  reveals?: HomeworkAssignment["solutionReveals"];
}) {
  const t = useTranslations("parent.learnerProfile.homework");
  const locale = useLocale();
  if (!reveals?.length) return null;

  return (
    <ul className="mt-1 flex flex-col gap-1" data-testid="parent-solution-view-history">
      {reveals.map((reveal) => {
        const date = reveal.revealedAt ? new Date(reveal.revealedAt) : null;
        const dateLabel = date && Number.isFinite(date.getTime())
          ? date.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" })
          : null;
        return (
          <li
            key={`${reveal.sessionId}:${reveal.itemNumber}:${reveal.questionRevision}`}
            className="text-xs font-semibold text-muted"
            data-testid={`parent-solution-viewed-${reveal.sessionId}-${reveal.itemNumber}`}
          >
            {t("solutionViewed", { n: reveal.itemNumber })}
            {dateLabel ? ` · ${dateLabel}` : ""}
          </li>
        );
      })}
    </ul>
  );
}
