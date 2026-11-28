import * as React from "react";
import { cancelLearnerDeletion, listLearnerDeletionRequests, requestLearnerDeletion } from "./index";
import { useResult } from "./useResult";

export function useLearnerDeletion() {
  const history = useResult(listLearnerDeletionRequests, []);
  const lock = React.useRef(false);
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  async function submit(learnerId: string, confirmation?: string) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const result = confirmation === undefined
        ? await cancelLearnerDeletion(learnerId)
        : await requestLearnerDeletion(learnerId, confirmation);
      if (result.status !== "success" || result.data?.learnerId !== learnerId ||
          result.data.scope !== "learner" || result.data.status !== (confirmation === undefined ? "cancelled" : "pending")) {
        setFailed(true);
        return false;
      }
      history.reload();
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { history, busy, failed, submit, reasonFor };
}

// Return a local message key only for codes understood by this client.
// The translated lifecycle status remains available for newer server codes.
function reasonFor(code?: string | null) {
  switch (code) {
    case "ownership_changed": case "school_dependent_review": return "reviewOwnership";
    case "identity_verification_pending": case "identity_confirmation_pending": return "reviewIdentity";
    case "operator_approval_pending": case "operator_step_up_pending": return "reviewApproval";
    case "owner_receipts_pending": case "offline_device_confirmation_pending": case "object_deletion_pending": return "reviewRecords";
    case "billing_confirmation_pending": return "reviewBilling";
    case "legal_hold": return "reviewLegal";
    case "school_records_retained": return "schoolRetention";
    default: return null;
  }
}
