"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import {
  describeLevel,
  type LevelAudience,
  type LevelFacts,
} from "@aivo/learner-ui";

export interface LevelCopyResult {
  label: string;
  qualifier: string | null;
  caughtUp: boolean;
}

/** Translates the shared `describeLevel` vocabulary (FX03) for one audience. */
export function useLevelCopy(audience: LevelAudience) {
  const t = useTranslations();
  return useCallback(
    (facts: LevelFacts): LevelCopyResult => {
      const d = describeLevel(facts, audience);
      return {
        label: t(d.primary.key, d.primary.values),
        qualifier: d.qualifier ? t(d.qualifier.key, d.qualifier.values) : null,
        caughtUp: d.caughtUp,
      };
    },
    [t, audience],
  );
}
