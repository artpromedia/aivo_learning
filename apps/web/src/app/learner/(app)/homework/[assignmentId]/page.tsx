import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { HomeworkSessionClient } from "@/components/learner/HomeworkSessionClient";

/** Guided homework working surface: works through ONE uploaded assignment. */
export default async function HomeworkSessionPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { assignmentId } = await params;
  return <HomeworkSessionClient learnerId={user.id} assignmentId={assignmentId} />;
}
