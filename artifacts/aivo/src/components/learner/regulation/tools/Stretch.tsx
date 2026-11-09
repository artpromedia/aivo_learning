"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { StepGuide } from "./StepGuide";

/**
 * Stretch (design handoff D5, board 3b: "Slow and easy").
 *
 * Slow, small movements that work from a chair as well as standing. Every
 * line says "as far as is comfy", because a stretch nobody is measuring can
 * stop wherever the learner wants it to.
 *
 * Fully local. No network, no assets, no timing.
 */
export interface StretchProps {
  onDone: () => void;
}

export function Stretch({ onDone }: StretchProps) {
  const t = useTranslations("learner.calm");
  const steps = React.useMemo(
    () => [t("stretch.s1"), t("stretch.s2"), t("stretch.s3"), t("stretch.s4")],
    [t],
  );
  return <StepGuide title={t("stretch.title")} emoji={<LearnerUiIcon name="activity" />} steps={steps} onDone={onDone} />;
}
