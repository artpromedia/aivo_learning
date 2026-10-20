import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { TeacherHomeV2 } from "@/components/teacher/TeacherHomeV2";

export default async function TeacherHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  // Role Home Framework (design_handoff_home_experience): the recomposed
  // teacher home is the only composition — the legacy KPI-first home is gone.
  return <TeacherHomeV2 name={user.name} classroomLiveSessions={flags.classroomLiveSessions} />;
}
