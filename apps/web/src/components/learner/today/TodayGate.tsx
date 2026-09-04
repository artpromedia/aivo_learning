"use client";
/**
 * Today gate — decides which learner home composition renders, honestly:
 *
 *   · plan envelope live/partial/degraded WITH items → the Day-One Today
 *     plan (LEARNER-TODAY-01);
 *   · anything else (unavailable, empty plan, error) → the existing
 *     LearnerHomeV2 real-lesson-state home, UNCHANGED — the deterministic
 *     safe fallback the Day-One design requires. Never a blank screen,
 *     never a fabricated plan.
 *
 * The v3 handoff assumed the learner home was a legacy static mount; in this
 * tree it is the W1 real-state home (support-level presentation, AAC strip,
 * pre-symbolic composition). Replacing it wholesale would regress those
 * learners, so Today LAYERS on top and W1 remains the fallback composition.
 * Deviation recorded in design_handoff_aivo_day_one_intelligence/
 * IMPLEMENTATION-STATUS.md.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { SourceEnvelope, TodayPlanVM } from "@aivo/adaptive-states";
import { fetchTodayPlan } from "@/lib/api/adaptive-plan";
import { HomeSkeleton } from "@/components/home";
import { LearnerHomeV2 } from "@/components/learner/LearnerHomeV2";
import { TodayScreen } from "./TodayScreen";

export function TodayGate({
  userId,
  name,
  holidayPlans = false,
}: {
  userId: string;
  name: string;
  /** syllabus-sync S5 flag, forwarded untouched to the fallback home. */
  holidayPlans?: boolean;
}) {
  const th = useTranslations("home.common");
  const [envelope, setEnvelope] = useState<SourceEnvelope<TodayPlanVM> | null>(null);

  const load = useCallback(() => {
    setEnvelope(null);
    void fetchTodayPlan().then(setEnvelope);
  }, []);
  useEffect(load, [load]);

  if (!envelope) {
    return (
      <div className="mx-auto max-w-4xl p-6" data-testid="today-skeleton">
        <HomeSkeleton label={th("loadingHome")} />
      </div>
    );
  }

  const plan = envelope.data;
  const planIsServable =
    plan != null &&
    plan.items.length > 0 &&
    (envelope.state === "live" || envelope.state === "partial" || envelope.state === "degraded");

  if (!planIsServable) {
    // Honest fallback: the existing real-state home (its own loading/error/
    // empty handling included). No banner needed — nothing was promised.
    return <LearnerHomeV2 userId={userId} name={name} holidayPlans={holidayPlans} />;
  }

  return (
    <main id="main" className="min-h-[60vh] px-4 py-6 sm:px-6" style={{ background: "var(--learner-warm-page, #FAF7F4)" }}>
      <TodayScreen envelope={{ ...envelope, data: plan }} fallbackName={name} reload={load} />
    </main>
  );
}
