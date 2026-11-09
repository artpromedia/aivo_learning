import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { TutorMemoriesClient } from "@/components/parent/TutorMemoriesClient";

/**
 * Parent-only tutor-memories tab (Wave E S12 surface).
 * Design: AIVO Parent Educator Review spec §1.
 *
 * Thin server component: session check here, parent↔learner access is
 * resolved by the [learnerId] layout, and the data itself is BFF-guarded
 * again in tutor-svc (loadAuthorizedLearner).
 */
export default async function TutorMemoriesPage({
  params,
}: {
  params: Promise<{ learnerId: string }>;
}) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <ParentPageSurface><TutorMemoriesClient learnerId={learnerId} /></ParentPageSurface>;
}
