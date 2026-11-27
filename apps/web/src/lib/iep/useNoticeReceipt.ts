import * as React from "react";
import { acknowledgeFamilyNotice, type FamilyOverviewNoticeWire } from "../api/iepCanonical";

/** Each component is keyed by the learner and notice; offline views cannot submit. */
export function useNoticeReceipt(learnerId: string, notice: FamilyOverviewNoticeWire, refresh: () => void, offline = false) {
  const [state, setState] = React.useState<"idle" | "sending" | "failed" | "recorded">("idle");
  const pending = React.useRef(false);
  const mounted = React.useRef(true);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const kind = notice.noticeType;
  const available = notice.canAcknowledgeReceipt === true && (kind === "procedural_safeguards" || kind === "prior_written_notice");
  const recorded = Boolean(notice.acknowledgedByMeAt) || state === "recorded";
  async function acknowledge() {
    if (!available || pending.current || recorded || offline) return;
    pending.current = true;
    setState("sending");
    try {
      const result = await acknowledgeFamilyNotice(learnerId, notice.id, kind);
      if (!mounted.current) return;
      if (result.status === "success" && result.data?.noticeId === notice.id && result.data.noticeType === kind && result.data.acknowledgedAt) {
        setState("recorded");
        refresh();
      } else setState("failed");
    } catch {
      if (mounted.current) setState("failed");
    } finally { pending.current = false; }
  }
  return { available, recorded, disabled: offline || state === "sending", failed: state === "failed", acknowledge,
    label: kind === "procedural_safeguards" ? "rights" : "pwn" };
}
