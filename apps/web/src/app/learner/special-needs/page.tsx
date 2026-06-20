import { getCurrentUser } from "@/lib/auth/session";
import { SpecialNeedsExperience } from "@/components/learner/SpecialNeedsExperience";

// Learner-facing: the signed-in learner participates in their OWN session (self-scoped on the server).
export default async function LearnerSpecialNeedsPage() {
  const user = await getCurrentUser();
  const learnerId = user?.id ?? "liam";
  return <SpecialNeedsExperience learnerId={learnerId} />;
}
