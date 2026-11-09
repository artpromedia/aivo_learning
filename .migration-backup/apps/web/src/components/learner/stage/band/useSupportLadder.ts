"use client";

import { useTranslations } from "next-intl";
import {
  useSupportLadderCore,
  type BandTranslate,
  type SupportLadder,
  type UseSupportLadderInput,
} from "./useSupportLadderCore";

export * from "./useSupportLadderCore";

export function useSupportLadder(input: UseSupportLadderInput): SupportLadder {
  const t = useTranslations("learner.lesson.stage.band");
  const tStage = useTranslations("learner.lesson.stage");

  return useSupportLadderCore({
    ...input,
    t: t as unknown as BandTranslate,
    tStage: tStage as unknown as BandTranslate,
  });
}
