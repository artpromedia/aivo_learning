import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ClassworkFeedClient } from "@/components/learner/ClassworkFeedClient";

/**
 * My Classwork (Classroom Sync L1, ADR 0044): the learner's unified feed of
 * classwork imported from their school's classroom provider, with the AIVO
 * practice status kept strictly separate from the source submission truth.
 */
export default async function LearnerClassworkPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <ClassworkFeedClient learnerId={user.id} />;
}
