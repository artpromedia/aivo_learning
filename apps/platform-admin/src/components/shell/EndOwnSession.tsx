"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { bffMutate } from "@/lib/platform-api/client";

// Self-stop is distinct from the remote termination workflow, which keeps
// its own confirmation, reason, step-up and receipt on the session console.
export function EndOwnSession({ sessionId, label, failure }: { sessionId: string; label: string; failure: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function stop() {
    if (pending) return;
    setPending(true);
    const result = await bffMutate<{ stopped?: boolean; sessionId?: string }>(
      "POST", "identity/api/impersonation/stop", { session_id: sessionId },
    );
    setFailed(result.status !== "success" || result.data?.stopped !== true || result.data.sessionId !== sessionId);
    setPending(false);
    router.refresh();
  }
  return <>
    <button type="button" disabled={pending} aria-busy={pending} onClick={stop}>{label}</button>
    {failed && <span role="alert">{failure}</span>}
  </>;
}
