import { requireConsole, mayManage } from "@/lib/auth/console";
import { LearnersConsole } from "@/components/consoles/learners";

export default async function Page() {
  // Route gate (layer 2): only operators holding learner:read reach this console.
  const { actor } = await requireConsole("learners");
  // "Log in to learner" is super-admin only (ImpersonationStart); the service re-checks.
  return <LearnersConsole canImpersonate={mayManage(actor, "learners")} />;
}
