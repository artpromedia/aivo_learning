"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AssessmentRunner } from "@/components/assessment/AssessmentRunner";
import { ASSESSMENT_TOTAL as TOTAL } from "@/lib/assessment/instrument";

/**
 * Parent onboarding assessment — the parent fills out the shared learner
 * instrument for the child they just added. The same instrument is served to
 * invited teachers / caregivers / therapists at /assessment/[learnerId].
 */
export default function AssessmentPage() {
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const name = params.get("name") ?? "your child";
  const initialStep = Math.min(Math.max(parseInt(params.get("step") ?? "1", 10) || 1, 1), TOTAL);

  const syncStep = (n: number) => {
    const sp = new URLSearchParams(Array.from(params.entries()));
    sp.set("step", String(n));
    router.replace(`/onboarding/assessment?${sp.toString()}`, { scroll: false });
  };

  return (
    <AssessmentRunner
      learnerId={learnerId}
      name={name}
      initialStep={initialStep}
      onStepChange={syncStep}
      saveExitHref="/parent/home"
      finalCtaKey="startDiscovery"
      onComplete={() =>
        router.push(`/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`)
      }
    />
  );
}
