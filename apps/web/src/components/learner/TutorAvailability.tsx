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
  return (
    <span
      className="block break-words"
      data-availability={state}
      data-testid={`tutors-card-${tutorKey}-availability-${state}`}
    >
      {state !== "available" && (
        <span className="block text-sm">{t(state)}</span>
      )}
    </span>
  );
}
