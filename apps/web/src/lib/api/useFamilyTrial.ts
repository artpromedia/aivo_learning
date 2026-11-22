import * as React from "react";
import { startFamilyTrial, type TrialPlan, type FamilyTrialReceipt } from "./familyTrial";

export type FamilyTrialErrorCode = "trial_used" | "ineligible" | "owner_required" | "unavailable";

export function useFamilyTrial(learnerId: string, planId: TrialPlan) {
  const [busy, setBusy] = React.useState(false);
  const [receipt, setReceipt] = React.useState<FamilyTrialReceipt | null>(null);
  const [error, setError] = React.useState("");
  const [errorCode, setErrorCode] = React.useState<FamilyTrialErrorCode | null>(null);
  const sending = React.useRef(false);

  React.useEffect(() => {
    setReceipt(null);
    setError("");
    setErrorCode(null);
  }, [learnerId, planId]);

  async function start() {
    if (!learnerId || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    setErrorCode(null);
    try {
      const result = await startFamilyTrial(learnerId, planId);
      if (result.status === "success" && result.data) {
        setReceipt(result.data);
      } else {
        const code = result.status === "error" ? result.error?.code : "";
        if (code === "trial_used" || code === "ineligible") {
          setErrorCode(code);
          setError("This household isn’t eligible for another 30-day trial. You can keep Free or subscribe separately.");
        } else if (code === "owner_required") {
          setErrorCode("owner_required");
          setError("The primary parent can start the 30-day trial for this learner.");
        } else {
          setErrorCode("unavailable");
          setError("We couldn’t confirm a trial right now. You can try again or continue on Free.");
        }
      }
    } catch {
      setErrorCode("unavailable");
      setError("We couldn’t confirm a trial right now. You can try again or continue on Free.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return { start, busy, receipt, error, errorCode };
}
