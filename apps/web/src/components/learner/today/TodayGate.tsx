"use client";
/**
 * Today gate — decides which learner home composition renders, honestly:
 *
 *   · plan envelope live/partial/degraded WITH items, for a learner whose
 *     support presentation is known and text-capable → the Day-One Today
 *     plan (LEARNER-TODAY-01);
 *   · anything else (unavailable, empty plan, error, a pre-symbolic learner,
 *     an unresolved presentation) → the existing LearnerHomeV2 real-lesson-
 *     state home, UNCHANGED — the deterministic safe fallback the Day-One
 *     design requires. Never a blank screen, never a fabricated plan.
 *
 * The v3 handoff assumed the learner home was a legacy static mount; in this
 * tree it is the W1 real-state home (support-level presentation, AAC strip,
 * pre-symbolic composition). Replacing it wholesale would regress those
 * learners, so Today LAYERS on top and W1 remains the fallback composition.
 * Deviation recorded in design_handoff_aivo_day_one_intelligence/
 * IMPLEMENTATION-STATUS.md.
 *
 * GL-F11 (design pack D02): "TodayGate consults the support presentation
 * before choosing a composition; pre-symbolic learners never receive
 * text-heavy cards." It previously consulted nothing: every learner with a
 * servable plan got the same text-forward card list, and the cards inside it
 * hardcoded a 44px target and a hover animation. Now the canonical engine
 * (useLearnerPresentation → learnerHomePresentation / learnerDensityForMode,
 * the same read LearnerHomeV2 uses, shared through
 * LearnerPresentationContext so this costs no second getLearner) decides:
 *
 *   · `bespokePreSymbolic` → LearnerHomeV2, which renders PreSymbolicHome:
 *     one picture-first cause-and-effect action at a 96px target with zero
 *     motion. A plan card list is the wrong composition for that learner,
 *     not merely a differently-styled one.
 *   · presentation not yet resolved (pending, failed, forbidden → the hook's
 *     safe_unknown / cached_safe states) → LearnerHomeV2 as well. A read
 *     that has not landed is not evidence that a learner needs less support,
 *     and the home is built to handle exactly that state.
 *   · otherwise → Today, with the learner's real density threaded into every
 *     card so targets and motion follow the profile.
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
import { displayNameFor } from "@aivo/identity-display";
import type { SourceEnvelope } from "@aivo/adaptive-states";
import type { TodayPlanApiVM } from "@/lib/api/adaptive-plan";
import { fetchTodayPlan } from "@/lib/api/adaptive-plan";
import { HomeSkeleton } from "@/components/home";
import { LearnerHomeV2 } from "@/components/learner/LearnerHomeV2";
import { DiscoveryReadyCard } from "@/components/learner/DiscoveryReadyCard";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { TodayScreen } from "./TodayScreen";
import { DEFAULT_LEARNING_EXPERIENCE_FLAGS, type LearningExperienceFlags } from "@/lib/learning-experience/feature-disabled";
import type { TodayScope } from "@aivo/stage-runtime/learner/today";
import { useLearnerStageFlag } from "@/hooks/useLearnerStageFlag";
import { TodayTasksEntry } from "./TodayTasksEntry";

export function TodayGate(props: Parameters<typeof LegacyTodayGate>[0] & { scope?: TodayScope }) {
  const enabled = useLearnerStageFlag(false, JSON.stringify(props.scope ?? null));
  return enabled && props.scope ? <TodayTasksEntry {...props} scope={props.scope} /> : <LegacyTodayGate {...props} />;
}

function LegacyTodayGate({
  userId,
  name,
  holidayPlans = false,
  classroomLiveSessions = false,
  learningExperienceFlags = DEFAULT_LEARNING_EXPERIENCE_FLAGS,
}: {
  userId: string;
  name: string;
  /** syllabus-sync S5 flag, forwarded untouched to the fallback home. */
  holidayPlans?: boolean;
  classroomLiveSessions?: boolean;
  learningExperienceFlags?: LearningExperienceFlags;
}) {
  const th = useTranslations("home.common");
  // Inherited from LearnerAppShell's context when present, so consulting the
  // presentation here does not add a read.
  const presentation = useLearnerPresentation(userId);
  const profileName =
    presentation.learner.status === "success"
      ? presentation.learner.data?.firstName
      : undefined;
  const displayName =
    displayNameFor({ name, userId }) ??
    displayNameFor({ name: profileName, userId }) ??
    "";
  // Same breakpoint the home uses, so the two compositions agree about
  // what "narrow" means.
  const narrow = useMediaFlag("(max-width: 699px)", false);
  const home = presentation.homePresentation({ narrow });
  const [envelope, setEnvelope] = useState<SourceEnvelope<TodayPlanApiVM> | null>(null);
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

  /**
   * A learner whose composition is not the plan list never needs the plan
   * read to finish before their home renders: send them straight there
   * rather than showing a skeleton for something they will not be shown.
   */
  const presentationKnown = presentation.resolution.state === "known";
  if (home.bespokePreSymbolic || !presentationKnown) {
    return (
      <>
        <DiscoveryReadyCard learnerId={userId} />
        <LearnerHomeV2 userId={userId} name={displayName} holidayPlans={holidayPlans} />
      </>
    );
  }

  if (!envelope) {
    return (
      <div className="mx-auto max-w-4xl p-6" data-testid="today-skeleton">
        <HomeSkeleton label={th("loadingHome")} />
      </div>
    );
  }

  const plan = envelope.data;
  // The plan read is cast from the wire, not validated, so `items` is checked
  // rather than trusted: a payload without a list is not a servable plan, and
  // it takes the same fallback as an empty one instead of throwing in render.
  const planIsServable =
    plan != null &&
    Array.isArray(plan.items) &&
    plan.items.length > 0 &&
    (envelope.state === "live" || envelope.state === "partial" || envelope.state === "degraded");

  if (!planIsServable) {
    // Honest fallback: the existing real-state home (its own loading/error/
    // empty handling included). No banner needed — nothing was promised.
    return (
      <>
        <DiscoveryReadyCard learnerId={userId} />
        <LearnerHomeV2 userId={userId} name={displayName} holidayPlans={holidayPlans} />
      </>
    );
  }

  return (
    <main id="main" className="min-h-[60vh] px-4 py-6 sm:px-6" style={{ background: "var(--learner-warm-page)" }}>
      <DiscoveryReadyCard learnerId={userId} />
      <TodayScreen
        envelope={{ ...envelope, data: plan }}
        fallbackName={displayName}
        learnerId={userId}
        reload={load}
        density={presentation.density}
        // The profile read is the canonical age axis; the plan's own
        // `ageBand` remains the fallback inside TodayScreen.
        youngerRegister={home.ageBand === "prek2" || home.ageBand === "g35"}
        classroomLiveSessions={classroomLiveSessions}
        learningExperienceFlags={learningExperienceFlags}
      />
    </main>
  );
}
