"use client";
import { useEffect, useState } from "react";
import { getLearnerStageEnabled } from "@/lib/api/learner-stage";

export function useLearnerStageFlag(initial = false, identityKey = "") {
  const [value, setValue] = useState({ enabled: initial, identityKey });
  useEffect(() => {
    let active = true;
    setValue({ enabled: initial, identityKey });
    const refresh = () => { void getLearnerStageEnabled().then((next) => { if (active) setValue({ enabled: next, identityKey }); }); };
    refresh();
    const timer = setInterval(refresh, 30_000);
    return () => { active = false; clearInterval(timer); };
  }, [initial, identityKey]);
  return value.identityKey === identityKey && value.enabled;
}
