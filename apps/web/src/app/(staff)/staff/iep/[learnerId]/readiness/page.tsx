import { IepReadiness } from "@/components/iep/IepReadiness";

/**
 * W4 §6.3 — Readiness (`/staff/iep/:learnerId/readiness`), composing the
 * REAL readiness surface: the server-computed evidence checklist
 * (requirement statuses, blocking list, readiness %), the audited
 * waive/revoke path, and the real generation pipeline. Staff-gated by
 * `(staff)/staff/layout.tsx`, so this always renders the acting (non-read-
 * only) variant.
 */
export default async function StaffIepReadinessPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  return <IepReadiness learnerId={learnerId} backHref={`/learners/${learnerId}/iep`} readOnly={false} />;
}
