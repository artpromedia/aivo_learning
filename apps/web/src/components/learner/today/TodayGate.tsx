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
 *
 * GL-F10 — three ways stale async state used to win here:
 *
 *   1. `useCallback(..., [])` meant the plan was fetched ONCE for the
 *      component's life. `userId` was not a dependency, so after a learner
 *      switch (a parent moving between children, a shared classroom device)
 *      the FIRST learner's plan kept rendering under the second learner's
 *      name — their lesson titles, their choices, their progress.
 *   2. `void fetchTodayPlan().then(setEnvelope)` never cancelled. A reload
 *      during an in-flight fetch raced, and the slower response won.
 *   3. no rejection path. `fetchTodayPlan` maps transport failures to typed
 *      envelopes today, so this was latent rather than live — but any throw
 *      it did not catch left `envelope` null forever, which renders the
 *      loading skeleton with no error and no retry, permanently.
 *
 * The generation counter below is what makes the newest request win
 * regardless of completion order, and `userId` is part of what invalidates
 * it, so a plan can never outlive the learner it was fetched for.
 */
import { useCallback, useEffect, useRef, useState } from "react";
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
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    const mine = ++generation.current;
    controller.current?.abort();
    const ac = typeof AbortController === "function" ? new AbortController() : null;
    controller.current = ac;
    setEnvelope(null);
    void fetchTodayPlan(ac?.signal).then(
      (next) => {
        // A response for a superseded generation belongs to a learner or a
        // request nobody is looking at any more.
        if (generation.current === mine) setEnvelope(next);
      },
      () => {
        if (generation.current !== mine) return;
        // A rejection must not leave the learner on a skeleton forever. This
        // is the plan source's own vocabulary: degraded with a reason, which
        // fails the servable check below and falls back to the real-state
        // home rather than promising a plan we could not read.
        setEnvelope({ state: "degraded", data: null, reason: "client-exception" });
      },
    );
    // userId is a real dependency: the plan is fetched FOR a learner, and the
    // session it resolves server-side follows the active learner.
  }, [userId]);

  useEffect(() => {
    load();
    return () => {
      generation.current += 1;
      controller.current?.abort();
      controller.current = null;
    };
  }, [load]);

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
