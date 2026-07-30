import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LearnerHomeV2 } from "@/components/learner/LearnerHomeV2";

export default async function LearnerHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  // Role Home Framework (design_handoff_home_experience board 1c): the
  // real-lesson-state learner home is the only composition — the legacy
  // static quest page is gone.
  return <LearnerHomeV2 userId={user.id} name={user.name} />;
}
