import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { AssessmentInvitee } from "./AssessmentInvitee";

export const dynamic = "force-dynamic";

/**
 * Invited-assessor surface — when a teacher, caregiver, or therapist is invited
 * to provide an assessment for a child, they land here and fill out the SAME
 * shared instrument the parent completed in onboarding (AssessmentRunner). Their
 * answers are stored against their role so AIVO has consistent multi-rater input.
 */
export default async function InviteeAssessmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ learnerId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session) redirect("/signin");
  const { learnerId } = await params;
  const sp = await searchParams;
  const name = typeof sp.name === "string" && sp.name ? sp.name : "your learner";

  return <AssessmentInvitee learnerId={learnerId} name={name} home={roleHome(session.role)} />;
}
