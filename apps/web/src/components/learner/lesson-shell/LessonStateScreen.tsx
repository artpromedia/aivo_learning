"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { PrepareLessonResponse, TutorShellIdentity } from "@aivo/lesson-shell";
import { Button } from "@/components/primitives/Button";
import { tutorOrFallback } from "./identity";

type SystemState = Exclude<PrepareLessonResponse["status"], "ready" | "resume">;

export interface LessonStateScreenProps {
  state: SystemState;
  tutor: TutorShellIdentity | null;
  tutorSlug: string;
  learnerId: string;
  context: Record<string, string | number | null> | null;
  onRetry: () => void;
}

interface Cta {
  label: string;
  href?: string;
  onClick?: () => void;
  variant: "primary" | "ghost";
}

/**
 * The specs/04 system states — never blame the learner, always a way
 * forward, celebrate limits, keep errors calm. Every CTA is real: the
 * baseline CTA routes to the actual baseline runner, retry re-runs prepare.
 */
export function LessonStateScreen({ state, tutor: tutorIn, tutorSlug, learnerId, context, onRetry }: LessonStateScreenProps) {
  const t = useTranslations("learner.lesson");
  const format = useFormatter();
  const tutor = tutorOrFallback(tutorIn, tutorSlug);
  const name = tutor.name;

  const backCta = (label: string, variant: Cta["variant"] = "primary"): Cta => ({ label, href: "/learner/stages", variant });

  let title: string;
  let sub: string;
  let extra: string | null = null;
  let ctas: Cta[];

  switch (state) {
    case "missing_brain":
      // The guardian is notified server-side; the honest learner-side action
      // is going back to the tutor hub.
      title = t("states.missingBrainTitle");
      sub = t("states.missingBrainSub");
      ctas = [backCta(t("states.missingBrainCta2"))];
      break;
    case "baseline_required":
      title = t("states.baselineTitle");
      sub = t("states.baselineSub", { tutor: name });
      ctas = [
        {
          label: t("states.baselineCta"),
          // Learner-context warm-up entry (design handoff README §2) — the
          // onboarding runner route is parent-gated and would RoleDenied a
          // learner session.
          href: `/learner/baseline?learnerId=${encodeURIComponent(learnerId)}`,
          variant: "primary",
        },
        backCta(t("states.baselineCta2"), "ghost"),
      ];
      break;
    case "subscription_needed":
      // No prices to learners; the hub never lists un-entitled tutors, so
      // the way forward is back to the team.
      // {tutor} stays passed even where the English copy no longer uses it —
      // not-yet-resynced locale catalogs may still interpolate it.
      title = t("states.entitlementTitle", { tutor: name });
      sub = t("states.entitlementSub", { tutor: name });
      ctas = [backCta(t("states.entitlementCta2"))];
      break;
    case "weekly_limit_reached": {
      title = t("states.weeklyLimitTitle", { tutor: name });
      sub = t("states.weeklyLimitSub", { tutor: name });
      const resetsAt = typeof context?.resetsAt === "string" ? new Date(context.resetsAt) : null;
      if (resetsAt && !Number.isNaN(resetsAt.getTime())) {
        extra = t("states.weeklyLimitResets", {
          day: format.dateTime(resetsAt, { weekday: "long", month: "long", day: "numeric" }),
        });
      }
      ctas = [
        backCta(t("states.weeklyLimitCta")),
        { label: t("states.weeklyLimitCta2"), href: "/learner/rewards", variant: "ghost" },
      ];
      break;
    }
    case "empty_curriculum":
      title = t("states.emptyCurriculumTitle", { tutor: name });
      sub = t("states.emptyCurriculumSub");
      ctas = [backCta(t("states.emptyCurriculumCta"))];
      break;
    case "tutor_unavailable":
      title = t("states.unavailableTitle", { tutor: name });
      sub = t("states.unavailableSub");
      ctas = [
        { label: t("states.unavailableCta"), onClick: onRetry, variant: "primary" },
        backCta(t("states.unavailableCta2"), "ghost"),
      ];
      break;
    case "learner_inactive":
      title = t("states.inactiveTitle");
      sub = t("states.inactiveSub");
      ctas = [backCta(t("states.inactiveCta"))];
      break;
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-card border border-subtle bg-card px-8 py-10 text-center shadow-card">
        <div
          className="mx-auto mb-4 grid size-16 place-items-center rounded-full text-[30px]"
          style={{ background: tutor.tint, border: `1px solid ${tutor.border}` }}
          aria-hidden
        >
          {tutor.emoji}
        </div>
        <h2 className="font-heading text-xl font-bold text-ink">{title}</h2>
        <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{sub}</p>
        {extra && <p className="mt-2 text-sm font-extrabold text-primary">{extra}</p>}
        <div className="mt-6 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
          {ctas.map((cta) =>
            cta.href ? (
              <Button key={cta.label} variant={cta.variant} size="sm" href={cta.href}>
                {cta.label}
              </Button>
            ) : (
              <Button key={cta.label} variant={cta.variant} size="sm" onClick={cta.onClick}>
                {cta.label}
              </Button>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
