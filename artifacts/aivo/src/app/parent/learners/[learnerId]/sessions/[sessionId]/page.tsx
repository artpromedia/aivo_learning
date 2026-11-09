import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { SessionReviewClient } from "@/components/parent/SessionReviewClient";

/**
 * Per-session review page — one completed adaptive-lesson session.
 * Design: AIVO Parent Educator Review spec §1.
 *
 * Thin server component: session check here, parent↔learner access resolved
 * by the [learnerId] layout, and the summary read is scope-guarded again
 * server-side (progress:read + learner-access on both transport paths).
 */
export default async function ParentSessionReviewPage({
  params,
}: {
  params: Promise<{ learnerId: string; sessionId: string }>;
}) {
  const { learnerId, sessionId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <ParentPageSurface><SessionReviewClient learnerId={learnerId} sessionId={sessionId} /></ParentPageSurface>;
}
