"use client";

/**
 * Staff Discovery entry card for teachers and campus administrators / SPED
 * leads (BD-2 §2.4):
 *
 *   • GET /api/baseline/:learnerId/state
 *
 * Covers all 5 required Staff Entry states:
 *   1. permitted & not started (`startable`) → primary CTA "Start Discovery with {name}"
 *   2. permitted & in progress (`in_progress` | `paused` | `ready_to_finalize`) → "Resume Discovery"
 *   3. not permitted (`403 assessment_capability_denied`) → single plain line, zero CTA
 *   4. consent missing / waiting (`waiting` | `finalize_blocked`) → privacy-safe "Waiting on the family",
 *      never surfacing guardian consent details or other adults' names
 *   5. learner not in this staff member's scope (`403` access denied / `404`) → renders `null`
 *      (no entry node mounted at all)
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, Check, Clock, RotateCw } from "lucide-react";
import { cn } from "@/lib/cn";
import * as api from "@/lib/api";
import {
  classifyStaffEntryState,
  getBaselineDiscoveryState,
  type StaffDiscoveryEntryPosture,
} from "@/lib/api/school-proctoring";
import { TEACHER_FOCUS, TEACHER_PRIMARY_BUTTON, TEACHER_SECONDARY_BUTTON } from "@/components/teacher/ui/TeacherPage";

export interface StaffDiscoveryEntryCardProps {
  learnerId: string;
  learnerName?: string | null;
  /** Validated same-origin staff learner page path to return to on exit/completion. */
  returnTo: string;
  className?: string;
}

export function StaffDiscoveryEntryCard({
  learnerId,
  learnerName,
  returnTo,
  className,
}: StaffDiscoveryEntryCardProps) {
  const t = useTranslations("staff.discoveryProctoring.entry");
  const tPanels = useTranslations("admin.statePanels");
  const tc = useTranslations("common");

  const headingId = React.useId();
  const [posture, setPosture] = React.useState<StaffDiscoveryEntryPosture | { kind: "loading" }>({
    kind: "loading",
  });
  const [resolvedName, setResolvedName] = React.useState<string | null>(learnerName ?? null);

  React.useEffect(() => {
    if (learnerName) setResolvedName(learnerName);
  }, [learnerName]);

  const load = React.useCallback(async () => {
    if (!learnerId) return;
    setPosture({ kind: "loading" });
    const res = await getBaselineDiscoveryState(learnerId);
    setPosture(classifyStaffEntryState(res));
  }, [learnerId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  // If mounted on a route that only passes `learnerId` (e.g. TeacherAdaptiveView),
  // resolve the learner's display name from the teacher's scoped roster ONLY when
  // proctoring is actually permitted so `{name}` reads naturally.
  React.useEffect(() => {
    if (resolvedName || (posture.kind !== "startable" && posture.kind !== "in_progress")) return;
    let alive = true;
    void api.listStudentsForTeacher().then((res) => {
      if (!alive || res.status !== "success" || !res.data) return;
      const match = res.data.find((s) => s.id === learnerId);
      if (match?.name) setResolvedName(match.name);
    });
    return () => {
      alive = false;
    };
  }, [learnerId, posture.kind, resolvedName]);

  // State 5: Learner not in this staff member's scope → no entry at all.
  // While loading, also avoid flashing an unauthorized Discovery card before scope resolves.
  if (posture.kind === "out_of_scope" || posture.kind === "loading") {
    return null;
  }

  const displayName = resolvedName?.trim() || tc("aLearner");
  const buildRunnerHref = (resume: boolean) => {
    const qs = new URLSearchParams();
    if (resolvedName?.trim()) qs.set("name", resolvedName.trim());
    if (returnTo) qs.set("returnTo", returnTo);
    if (resume) qs.set("resume", "1");
    const suffix = qs.toString();
    return `/discovery/${encodeURIComponent(learnerId)}${suffix ? `?${suffix}` : ""}`;
  };

  if (posture.kind === "error") {
    return (
      <section
        aria-labelledby={headingId}
        data-staff-discovery-state="error"
        className={cn("rounded-lg border border-default bg-card p-4", className)}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id={headingId} className="font-heading text-base font-bold text-ink">
              {t("heading")}
            </h2>
            <p className="mt-1 text-sm text-ink-2">{t("loadFailedLine")}</p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className={cn(TEACHER_SECONDARY_BUTTON, "shrink-0")}
          >
            <RotateCw className="size-4" aria-hidden />
            {tPanels("retry")}
          </button>
        </div>
      </section>
    );
  }

  if (posture.kind === "not_permitted") {
    return (
      <section
        aria-labelledby={headingId}
        data-staff-discovery-state="not-permitted"
        className={cn("rounded-lg border border-default bg-card p-4", className)}
      >
        <h2 id={headingId} className="font-heading text-base font-bold text-ink">
          {t("heading")}
        </h2>
        <p className="mt-1 text-sm text-ink-2">{t("notPermittedLine")}</p>
      </section>
    );
  }

  if (posture.kind === "waiting") {
    return (
      <section
        aria-labelledby={headingId}
        data-staff-discovery-state="waiting"
        className={cn("rounded-lg border border-default bg-card p-4", className)}
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={headingId} className="font-heading text-base font-bold text-ink">
            {t("heading")}
          </h2>
          <span className="inline-flex min-h-[24px] items-center gap-1 rounded-sm border border-default bg-surface px-2.5 text-xs font-bold text-ink-2">
            <Clock className="size-3.5" aria-hidden />
            {t("badgeWaiting")}
          </span>
        </div>
        <p className="mt-1.5 text-sm text-ink-2">{t("waitingOnFamilyLine")}</p>
      </section>
    );
  }

  if (posture.kind === "completed") {
    return (
      <section
        aria-labelledby={headingId}
        data-staff-discovery-state="completed"
        className={cn("rounded-lg border border-default bg-card p-4", className)}
      >
        <h2 id={headingId} className="font-heading text-base font-bold text-ink">
          {t("heading")}
        </h2>
        <p className="mt-1 text-sm text-ink-2">{t("completedLine")}</p>
      </section>
    );
  }

  const isResume = posture.kind === "in_progress";

  return (
    <section
      aria-labelledby={headingId}
      data-staff-discovery-state={isResume ? "in-progress" : "startable"}
      className={cn("rounded-lg border border-default bg-card p-4", className)}
    >
      <div className="flex flex-col gap-3 min-[760px]:flex-row min-[760px]:items-center min-[760px]:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} className="font-heading text-base font-bold text-ink">
              {t("heading")}
            </h2>
            {isResume ? (
              <span className="inline-flex min-h-[24px] items-center rounded-sm border border-violet-200 bg-violet-50 px-2.5 text-xs font-extrabold text-violet-800">
                {t("badgeInProgress")}
              </span>
            ) : (
              <span className="inline-flex min-h-[24px] items-center gap-1 rounded-sm border border-emerald-200 bg-[#ECFDF5] px-2.5 text-xs font-extrabold text-[#047857]">
                <Check className="size-3.5" aria-hidden />
                {t("badgePermitted")}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm text-ink-2">
            {t("adultMediatedNote", { name: displayName })}
          </p>
        </div>

        <Link
          href={buildRunnerHref(isResume)}
          className={cn(TEACHER_PRIMARY_BUTTON, TEACHER_FOCUS, "shrink-0")}
        >
          <span>{isResume ? t("resumeCta") : t("startCta", { name: displayName })}</span>
          <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
