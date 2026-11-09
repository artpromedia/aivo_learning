"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CalendarHeart } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";

const dismissKey = (learnerId: string) => `aivo.learnerDetailsCard.dismissed.${learnerId}`;

/**
 * One-time ask for an existing child: add a date of birth and/or confirm the
 * grade (contract flags `needsDateOfBirth` / `needsGradeConfirmation`). Never
 * blocks lessons; "Not now" hides it on this device, and a successful edit
 * clears the flags server-side.
 */
export function LearnerDetailsCard({ learnerId, name }: { learnerId: string; name: string }) {
  const t = useTranslations("parent.home.learnerDetails");
  const ctx = useResult(() => api.getParentOnboardingContext(), [learnerId]);
  const [dismissed, setDismissed] = React.useState(true);
  React.useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(dismissKey(learnerId)) === "1");
    } catch {
      setDismissed(false);
    }
  }, [learnerId]);

  const row = ctx.status === "success" ? ctx.data?.learners.find((l) => l.id === learnerId) : undefined;
  if (dismissed || !row || (!row.needsDateOfBirth && !row.needsGradeConfirmation)) return null;

  return (
    <section
      data-testid="learner-details-card"
      aria-labelledby={`learner-details-${learnerId}`}
      className="flex items-start gap-3 rounded-2xl border border-default bg-card px-5 py-4"
    >
      <CalendarHeart className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 id={`learner-details-${learnerId}`} className="text-sm font-extrabold text-ink">
          {row.needsDateOfBirth ? t("dobTitle", { name }) : t("gradeTitle", { name })}
        </h2>
        <p className="mt-0.5 text-sm text-muted">{row.needsDateOfBirth ? t("dobBody") : t("gradeBody", { name })}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-3">
          <Link
            href={`/parent/learners/${learnerId}/edit`}
            className="inline-flex min-h-11 items-center rounded-action bg-primary px-4 text-sm font-extrabold text-white"
          >
            {row.needsDateOfBirth ? t("dobCta") : t("gradeCta")}
          </Link>
          <button
            type="button"
            onClick={() => {
              setDismissed(true);
              try {
                window.localStorage.setItem(dismissKey(learnerId), "1");
              } catch {
                /* private mode: hidden for this visit only */
              }
            }}
            className="min-h-11 text-sm font-bold text-muted hover:text-ink"
          >
            {t("later")}
          </button>
        </div>
      </div>
    </section>
  );
}
