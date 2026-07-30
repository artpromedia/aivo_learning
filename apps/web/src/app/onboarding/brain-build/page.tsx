"use client";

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
import { ArrowRight, Lock } from "lucide-react";
import { StepperLine, type Step } from "@/components/onboarding/Stepper";
import { BrainCloneWatch } from "@/components/brain-clone/BrainCloneWatch";

export default function OnboardingBrainBuildPage() {
  const t = useTranslations("onboarding.brainReview");
  const tBuild = useTranslations("onboarding.brainBuild");
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const name = params.get("name") ?? "your child";
  const qs = `learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`;

  // Truthful order: review + consent happen BEFORE a Brain may exist (COPPA),
  // so the build stage sits after them — matching what actually occurred.
  const steps: Step[] = [
    { label: t("stepper.assessment"), state: "done" },
    { label: t("stepper.baseline"), state: "done" },
    { label: t("stepper.review"), state: "done" },
    { label: t("stepper.consent"), state: "done" },
    { label: t("stepper.build"), state: "active" },
    { label: t("stepper.ready"), state: "todo" },
  ];

  return (
    <div className="theme-cool font-rounded min-h-screen bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#ECE7FB_0%,transparent_60%)] text-ink">
      <header className="border-b border-subtle bg-white">
        <div className="mx-auto flex h-[68px] max-w-[1200px] items-center justify-between px-6 sm:px-9">
          <div className="flex items-center gap-2.5">
            <img src="/assets/aivo-logo-purple.png" alt="AIVO" className="h-7 w-auto" />
            <span className="font-bold text-muted-faint">| {t("setup")}</span>
          </div>
          <span className="flex items-center gap-1.5 text-sm font-bold text-muted">
            <Lock className="size-4" aria-hidden /> {t("securePrivate")}
          </span>
        </div>
      </header>
      <div className="mx-auto max-w-[1080px] px-6 pb-2 pt-8 sm:px-9">
        <StepperLine steps={steps} />
      </div>
      <main className="mx-auto max-w-[1080px] px-6 pb-16 pt-4 sm:px-9">
        <BrainCloneWatch learnerId={learnerId} />
        <div className="mt-8 flex justify-end">
          <Link
            href={`/onboarding/create-pin?${qs}`}
            className="flex items-center gap-2 rounded-full bg-gradient-primary px-[26px] py-3.5 text-base font-bold text-white shadow-purple"
          >
            {tBuild("continue")} <ArrowRight className="size-[19px]" aria-hidden />
          </Link>
        </div>
      </main>
    </div>
  );
}
