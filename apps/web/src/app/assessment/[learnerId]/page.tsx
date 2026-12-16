import { redirect } from "next/navigation";
import { oneProductIepEnabled } from "@/lib/one-product/area-flags";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { AssessmentInvitee } from "./AssessmentInvitee";
import type { AssessorRole } from "@/lib/assessment/constructs";

export const dynamic = "force-dynamic";

const ASSESSOR_ROLES = new Set(["parent", "caregiver", "teacher", "therapist"]);

/**
 * Invited-assessor surface — when a teacher, caregiver, or therapist is invited
 * to provide an assessment for a child, they land here and fill out the ROLE
 * instrument (shared construct IDs, role-specific wording + modules — design
 * handoff `AivoAssessmentAdult`, ADR 0009 §3). Their answers are stored against
 * their role with per-answer evidence context, reviewed, attested, and
 * explicitly SUBMITTED into the durable role-routed canonical sync.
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
  if (!ASSESSOR_ROLES.has(session.role)) redirect(roleHome(session.role));
  const { learnerId } = await params;
  const sp = await searchParams;
  const role = session.role as AssessorRole;

  const adultFlow = await oneProductIepEnabled();
  const name = typeof sp.name === "string" && sp.name ? sp.name : adultFlow ? "" : "your learner";
  return (
    <AssessmentInvitee
      learnerId={learnerId}
      name={name}
      role={role}
      home={roleHome(session.role)}
      adultFlow={adultFlow}
    />
  );
}
