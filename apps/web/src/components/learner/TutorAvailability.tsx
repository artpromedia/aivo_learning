"use client";
import { useTranslations } from "next-intl";
import {
  tutorAvailabilityState,
  type AvailabilityResult,
} from "@/lib/api/effective-availability";
export function TutorAvailability({
  result,
  tutorKey,
}: {
  result: AvailabilityResult;
  tutorKey: string;
}) {
  const t = useTranslations("tutorAvailability");
  const state = tutorAvailabilityState(result, tutorKey);
  const coverage =
    result.status === "ready"
      ? result.perTutor[tutorKey]?.reviewedCoverage
      : null;
  return (
    <span
      className="block break-words"
      data-availability={state}
      data-testid={`tutors-card-${tutorKey}-availability-${state}`}
    >
      {state !== "available" && (
        <span className="block text-sm">{t(state)}</span>
      )}
      {coverage && (
        <span className="block text-xs">
          {t("reviewed", {
            n: coverage.reviewedObjectives,
            m: coverage.totalObjectives,
          })}
        </span>
      )}
    </span>
  );
}
