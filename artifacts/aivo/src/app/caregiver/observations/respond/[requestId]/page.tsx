import { RequestRespondClient } from "@/components/care-team/RequestRespondClient";

/**
 * D05 — the EXACT destination the observation-request feed card advertises
 * (B12: emitted destinations must be registered routes). The client
 * component owns the states: available → respond → receipt; not-available
 * is the safe denial for a revoked/withdrawn/foreign request — no child
 * data, no error dump.
 */
export default async function CaregiverObservationRespondPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  return <RequestRespondClient requestId={requestId} />;
}
