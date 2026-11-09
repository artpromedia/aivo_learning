"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { StepGuide } from "./StepGuide";

/**
 * Move (design handoff D5, board 3b: "Shake it out").
 *
 * Big, easy movements a learner can do standing or sitting. There are no
 * repetitions to count and no way to do it wrong, so nothing here can be
 * measured or compared. Any step can be skipped: the list is a menu, not a
 * routine to complete.
 *
 * Fully local. No network, no assets, no timing.
 */
export interface MoveProps {
  onDone: () => void;
}

export function Move({ onDone }: MoveProps) {
  const t = useTranslations("learner.calm");
  const steps = React.useMemo(
    () => [t("move.s1"), t("move.s2"), t("move.s3"), t("move.s4"), t("move.s5")],
    [t],
  );
  return <StepGuide title={t("move.title")} emoji={<LearnerUiIcon name="activity" />} steps={steps} onDone={onDone} />;
}
