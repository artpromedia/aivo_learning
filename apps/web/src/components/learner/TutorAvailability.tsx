"use client";
import { useTranslations } from "next-intl";
import {
  tutorAvailabilityState,
  type AvailabilityResult,
} from "@/lib/api/effective-availability";
/**
 * One tutor's availability line. The state id is always on the element
 * (`data-availability`, the testid) so journeys wait on the state, never the
 * copy.
 *
 * `pageStatusCopy` — whether this line also SAYS a page-wide status (the
 * whole read is loading / unauthorized / unavailable, not this tutor's own
 * answer). The tutor page has one line and says it here; the hub already
 * says it once in its page notice, so its tiles pass false and do not
 * repeat the same sentence on every tile. While the read is still loading
 * the line says "Checking lessons…", never "We couldn't check".
 */
export function TutorAvailability({
  result,
  tutorKey,
  pageStatusCopy = true,
}: {
  result: AvailabilityResult;
  tutorKey: string;
  pageStatusCopy?: boolean;
}) {
  const t = useTranslations("tutorAvailability");
  const state = tutorAvailabilityState(result, tutorKey);
  const pageWide = result.status !== "ready";
  const copy =
    state === "available" || (pageWide && !pageStatusCopy)
      ? null
      : result.status === "loading"
        ? t("loading")
        : t(state);
  return (
    <span
      className="block break-words"
      data-availability={state}
      data-testid={`tutors-card-${tutorKey}-availability-${state}`}
    >
      {copy && <span className="block text-sm">{copy}</span>}
    </span>
  );
}
