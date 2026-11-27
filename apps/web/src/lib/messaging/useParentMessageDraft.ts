import * as React from "react";
import { listParentMessageRecipients, startParentMessage } from "../api/parent-messages";
import { mintOperationKey } from "../api/operation-key";
import { useResult } from "../api/useResult";

/** Mounted per learner on both clients. A lost receipt can be retried with the original key. */
export function useParentMessageDraft(learnerId: string, onSent: () => void) {
  const recipients = useResult(() => listParentMessageRecipients(learnerId), [learnerId], { identity: [learnerId] });
  const [recipient, setRecipient] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [status, setStatus] = React.useState<"idle" | "sending" | "failed">("idle");
  const attempt = React.useRef({ draft: "", key: "" });
  const inFlight = React.useRef(false);
  const mounted = React.useRef(true);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const ready = recipients.status === "success" && recipients.data?.some((r) => r.userId === recipient)
    && Boolean(subject.trim() && body.trim()) && status !== "sending";

  async function send() {
    if (!ready || inFlight.current) return;
    const draft = JSON.stringify([learnerId, recipient, subject.trim(), body.trim()]);
    if (attempt.current.draft !== draft) attempt.current = { draft, key: mintOperationKey("thread") };
    inFlight.current = true;
    setStatus("sending");
    try {
      const result = await startParentMessage(learnerId, recipient, subject.trim(), body.trim(), attempt.current.key);
      if (!mounted.current) return;
      if (result.status === "success" && result.data) { onSent(); return; }
      // A seat may have been revoked since it was listed. Refresh membership,
      // retaining the draft and retry key for a transport failure.
      if (result.status === "error" && result.error?.code === "SVC_403") recipients.reload();
      setStatus("failed");
    } catch {
      if (mounted.current) setStatus("failed");
    } finally { inFlight.current = false; }
  }

  return { recipients, recipient, setRecipient, subject, setSubject, body, setBody, status, ready, send };
}
