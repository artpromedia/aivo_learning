"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { StepGuide } from "./StepGuide";

/**
 * Look around (design handoff D5, board 3b: "Find 5 things you see").
 *
 * Five things to see, four to touch, three to hear, two to smell, one slow
 * breath. Plain everyday sentences, no claim about what noticing them does,
 * and nothing to get right: naming three things when the step says five is
 * finishing the step.
 *
 * Fully local. No network, no assets, no timing.
 */
export interface GroundingProps {
  onDone: () => void;
}

export function Grounding({ onDone }: GroundingProps) {
  const t = useTranslations("learner.calm");
  const steps = React.useMemo(
    () => [
      t("grounding.s1"),
      t("grounding.s2"),
      t("grounding.s3"),
      t("grounding.s4"),
      t("grounding.s5"),
    ],
    [t],
  );
  return <StepGuide title={t("grounding.title")} emoji={<LearnerUiIcon name="eye" />} steps={steps} onDone={onDone} />;
}
