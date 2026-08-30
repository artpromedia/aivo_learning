import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { LearnerHomeV2 } from "@/components/learner/LearnerHomeV2";

export default async function LearnerHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  // The real-lesson-state learner home is the only composition: the legacy
  // static quest page is gone. holidayPlans (syllabus-sync S5) gates the
  // Today holiday card; off, the home is exactly as before.
  //
  // The home resolves its own presentation through useLearnerPresentation,
  // which inherits the shell's single profile read. Nothing about support
  // level, profile or age band is decided here on the server.
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <LearnerHomeV2 userId={user.id} name={user.name} holidayPlans={flags.holidayPlans} />;
}
