"use client";

/**
 * GEN-ED Curriculum Alignment (ADR 0013) + Classroom Sync (ADR 0044) — the
 * 16-state per-subject status badge for the parent Curriculum hub. The state itself is computed
 * server-side (family-svc curriculum-hub); this component only maps a
 * persisted state string to a tone + label. Status is NEVER color-only:
 * every badge renders the leading dot AND the text label.
 *
 * Design invariant (CI-checked): STANDARDS_ALIGNED must always be
 * accompanied by the "School pacing is not connected." disclaimer — a
 * standards match must never read as a school connection.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Badge, type BadgeTone } from "@/components/primitives";
import { cn } from "@/lib/cn";

export const CURRICULUM_STATES = [
  "DISTRICT_CONNECTED",
  "CLASSROOM_CONNECTED",
  "STANDARDS_ALIGNED",
  "TEACHER_REQUESTED",
  "TEACHER_WORKING",
  "NEEDS_REVIEW",
  "SCHEDULED",
  "STALE_OR_EXPIRED",
  "NO_MATCH",
  "FALLBACK",
  // Classroom Sync (ADR 0044) — teacher-authored plans and LMS-fed pacing.
  // Parent-facing labels stay jargon-free (no "sync/OAuth/scope" words).
  "TEACHER_CURRICULUM",
  "LMS_CONNECTED",
  "LMS_SYNC_STALE",
  "LMS_PERMISSION_REQUIRED",
  "LMS_NO_MAPPED_COURSES",
  "LMS_PARTIAL_SYNC",
] as const;
export type CurriculumState = (typeof CURRICULUM_STATES)[number];

const TONES: Record<CurriculumState, BadgeTone> = {
  DISTRICT_CONNECTED: "success",
  CLASSROOM_CONNECTED: "teal",
  STANDARDS_ALIGNED: "info",
  TEACHER_REQUESTED: "warning",
  TEACHER_WORKING: "warning",
  NEEDS_REVIEW: "warning",
  SCHEDULED: "primary",
  STALE_OR_EXPIRED: "error",
  NO_MATCH: "neutral",
  FALLBACK: "neutral",
  TEACHER_CURRICULUM: "info",
  LMS_CONNECTED: "teal",
  LMS_SYNC_STALE: "warning",
  LMS_PERMISSION_REQUIRED: "warning",
  LMS_NO_MAPPED_COURSES: "neutral",
  LMS_PARTIAL_SYNC: "warning",
};

export interface CurriculumStatusValues {
  district?: string | null;
  teacherOrClass?: string | null;
  framework?: string | null;
  teacher?: string | null;
  /** Pre-formatted display date (SCHEDULED). */
  date?: string | null;
}

export function CurriculumStatusBadge({
  state,
  values,
  className,
}: {
  state: string;
  values?: CurriculumStatusValues;
  className?: string;
}) {
  const t = useTranslations("parent.curriculum.states");
  const known = (CURRICULUM_STATES as readonly string[]).includes(state);
  const tone: BadgeTone = known ? TONES[state as CurriculumState] : "neutral";
  // An unrecognised server state is reported as unrecognised, in the reader's
  // language. It used to render VERBATIM — so a state this build does not know
  // about put a raw enum ("LMS_PARTIAL_SYNC") in a parent's badge. Showing the
  // code itself is not "honest", it is untranslated system vocabulary; the
  // truthful unknown label below says exactly as much as we actually know, and
  // `data-curriculum-state` keeps the raw value for support and tests.
  const label = known
    ? t(state, {
        district: values?.district ?? "—",
        teacherOrClass: values?.teacherOrClass ?? "—",
        framework: values?.framework ?? "—",
        teacher: values?.teacher ?? "—",
        date: values?.date ?? "—",
      })
    : t("unknown");

  return (
    <span className={cn("inline-flex flex-col items-start gap-1", className)} data-curriculum-state={state}>
      <Badge tone={tone} dot>
        {label}
      </Badge>
      {state === "STANDARDS_ALIGNED" && (
        <span className="text-[12px] font-semibold text-muted" data-standards-disclaimer>
          {t("STANDARDS_ALIGNED_disclaimer")}
        </span>
      )}
    </span>
  );
}
