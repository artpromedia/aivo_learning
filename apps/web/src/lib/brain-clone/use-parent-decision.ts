import { useState } from "react";
import type { BrainReviewRevision } from "./parent-decision";

export function useParentDecision(learnerId: string, revision: BrainReviewRevision | null | undefined) {
  const key = JSON.stringify([learnerId, revision]);
  const [checks, setChecks] = useState({ key, consentGiven: false, raiAcknowledged: false });
  const consentGiven = checks.key === key && checks.consentGiven;
  const raiAcknowledged = checks.key === key && checks.raiAcknowledged;

  return {
    consentGiven,
    raiAcknowledged,
    setConsentGiven: (value: boolean) => setChecks((prev) => ({ key, consentGiven: value, raiAcknowledged: prev.key === key && prev.raiAcknowledged })),
    setRaiAcknowledged: (value: boolean) => setChecks((prev) => ({ key, consentGiven: prev.key === key && prev.consentGiven, raiAcknowledged: value })),
    clear: () => setChecks({ key, consentGiven: false, raiAcknowledged: false }),
  };
}
