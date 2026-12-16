"use client";

import { SetupFrame, useSetupPresentation, AssessmentDetails } from "@/components/onboarding/SetupFrame";

import styles from "@/components/assessment/FlowSurface.module.css";

/**
 * Onboarding "Build Virtual Brain" — the EXPLAINABLE cloning step.
 *
 * The flow used to jump from brain-review approval straight to PIN setup, so
 * the parent never saw the build the stepper promised: the explainable
 * process (what evidence went in, which stage the durable build is at, what
 * the clone decided and why) existed only on the parent-shell watch page.
 * This page runs right after the approval+consent moment — the earliest the
 * COPPA gate allows a child's Brain to exist — and renders the same truthful
 * BrainCloneWatch experience: an explanatory replay once the profile is
 * built, an honest live view (no fake percentages) while it still is, and a
 * recovery state on failure. Continue hands off to PIN setup.
 */
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { getAdaptiveOnboardingProjection } from "@/lib/api/onboarding-projection";
import { useResult } from "@/lib/api/useResult";
import { brainStepStates } from "@/lib/journey/onboarding-stepper";
import { ArrowRight, Lock } from "lucide-react";
import { StepperLine, type Step } from "@/components/onboarding/Stepper";
import { BrainCloneWatch } from "@/components/brain-clone/BrainCloneWatch";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { learnerNameParam } from "@/lib/onboarding/learner-name";

export default function OnboardingBrainBuildPage() {
  const switched = useSetupPresentation();
  const t = useTranslations("onboarding.brainReview");
  const tBuild = useTranslations("onboarding.brainBuild");
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  // This page shows no name of its own; it only passes a real one on. A
  // link without a name used to hand an English stand-in to PIN setup as
  // the learner's name.
  const qs = `learnerId=${encodeURIComponent(learnerId)}${learnerNameParam(params.get("name"))}`;

  // Truthful order: review + consent happen BEFORE a Brain may exist (COPPA),
  // so the build stage sits after them — matching what actually occurred.
  // Canonical stage truth for the two steps the projection actually models.
  // review/consent read `visited` here: the family did just complete them on
  // the previous screen, but no server field records the pair, so the stepper
  // says "you passed here" rather than claiming a confirmation it lacks.
  const onboarding = useResult(
    () =>
      learnerId
        ? getAdaptiveOnboardingProjection(learnerId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [learnerId],
  );
  const stepStates = brainStepStates("build", onboarding.status === "success" ? (onboarding.data ?? null) : null);
  const steps: Step[] = [
    { label: t("stepper.assessment"), state: stepStates.assessment },
    { label: t("stepper.baseline"), state: stepStates.baseline },
    { label: t("stepper.review"), state: stepStates.review },
    { label: t("stepper.consent"), state: stepStates.consent },
    { label: t("stepper.build"), state: stepStates.build },
    { label: t("stepper.ready"), state: stepStates.ready },
  ];

  const content = (
    <div data-workspace-theme="warm" className={`${styles.surface} font-sans min-h-screen bg-canvas text-ink`}>
      {switched ? (
        <AssessmentDetails states={stepStates} />
      ) : (
        <>
          <header className="border-b border-subtle bg-white">
            <div className="mx-auto flex h-[68px] max-w-[1200px] items-center justify-between px-6 sm:px-9">
              <div className="flex items-center gap-2.5">
                <AivoLogo className="h-7 w-auto" />
                <span className="font-bold text-muted">| {t("setup")}</span>
              </div>
              <span className="flex items-center gap-1.5 text-sm font-bold text-muted">
                <Lock className="size-4" aria-hidden /> {t("securePrivate")}
              </span>
            </div>
          </header>
          <div className="mx-auto max-w-[1080px] px-6 pb-2 pt-8 sm:px-9">
            <StepperLine steps={steps} />
          </div>
        </>
      )}
      <main className="mx-auto max-w-[1080px] px-6 pb-16 pt-4 sm:px-9">
        <BrainCloneWatch learnerId={learnerId} />
        <div className="mt-8 flex justify-end">
          <Link
            href={`/onboarding/create-pin?${qs}`}
            className="flex items-center gap-2 rounded-sm bg-action hover:bg-action-hover px-[26px] py-3.5 text-base font-bold text-white "
          >
            {tBuild("continue")} <ArrowRight className="size-[19px]" aria-hidden />
          </Link>
        </div>
      </main>
    </div>
  );

  return (
    <SetupFrame progress={{ current: "ready" }} secure={t("securePrivate")}>
      {content}
    </SetupFrame>
  );
}
