"use client";
import { useEffect, useState } from "react";
import * as learnerStageApi from "@/lib/api/learner-stage";

function fetchStageDecision(): Promise<boolean | null> {
  if (
    Object.prototype.hasOwnProperty.call(learnerStageApi, "readLearnerStageEnabled") &&
    typeof learnerStageApi.readLearnerStageEnabled === "function"
  ) {
    return learnerStageApi.readLearnerStageEnabled();
  }
  return learnerStageApi.getLearnerStageEnabled();
}

export function useLearnerStageFlag(initial = false, identityKey = "") {
  const [value, setValue] = useState({ enabled: initial, identityKey });
  useEffect(() => {
    let active = true;
    setValue({ enabled: initial, identityKey });
    const refresh = () => {
      void fetchStageDecision().then(
        (next) => {
          if (active && typeof next === "boolean") {
            setValue({ enabled: next, identityKey });
          }
        },
        () => {
          // Keep the last known decision on transient fetch errors.
        },
      );
    };
    refresh();
    const timer = setInterval(refresh, 30_000);
    return () => { active = false; clearInterval(timer); };
  }, [initial, identityKey]);
  return value.identityKey === identityKey && value.enabled;
}
