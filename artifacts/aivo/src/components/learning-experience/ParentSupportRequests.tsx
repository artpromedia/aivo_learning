"use client";

import { listLearnersForParent } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { supportAccessDenied } from "@/hooks/useSupportRequests";
import { AdultSupportRequests } from "./AdultSupportRequests";

export function ParentSupportRequests({ actorId, enabled }: { actorId: string; enabled: boolean }) {
  if (!enabled) return <AdultSupportRequests actorId={actorId} learners={[]} enabled={false} />;
  return <ParentRoster key={actorId} actorId={actorId} />;
}

function ParentRoster({ actorId }: { actorId: string }) {
  // The cookie-authenticated browser BFF is the transport boundary, not a relative SSR fetch.
  const roster = useResult(() => listLearnersForParent(actorId, { authoritative: true }), [actorId], { identity: actorId });
  const ready = roster.status === "success" && Array.isArray(roster.data) && !roster.isFetching;
  const learners = ready ? roster.data!.map((learner) => ({
    id: learner.id, name: `${learner.firstName} ${learner.lastName}`.trim(),
  })) : [];
  const rosterState = roster.isFetching || roster.status === "loading" ? "loading" : ready ? "ready"
    : supportAccessDenied(roster) ? "denied" : "unavailable";
  return <AdultSupportRequests actorId={actorId} learners={learners} rosterState={rosterState} onRosterRetry={roster.reload} />;
}
