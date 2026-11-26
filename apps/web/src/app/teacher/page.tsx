import { getTranslations } from "next-intl/server";
import { LaunchEntry } from "@/components/district-launch/LaunchEntry";
import { AdultWorkspaceEntry } from "@/components/adult-workspace/Entry";
import { PreparationInvites } from "@/components/prelearner/PreparationInvites";
import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { TeacherHomeV2 } from "@/components/teacher/TeacherHomeV2";

export default async function TeacherHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const tWorkspace = await getTranslations("adultWorkspace.entry");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  // Role Home Framework (design_handoff_home_experience): the recomposed
  // teacher home is the only composition — the legacy KPI-first home is gone.
  return (
    <>
      <LaunchEntry area="teacher" />
      <PreparationInvites />
      <AdultWorkspaceEntry route={{ screen: "AC1", subview: "roster" }}>
        {tWorkspace("reviewTeaching")}
      </AdultWorkspaceEntry>
      <AdultWorkspaceEntry route={{ screen: "AC1", subview: "school-staff" }}>
        {tWorkspace("schoolSupportAssignments")}
      </AdultWorkspaceEntry>
      <TeacherHomeV2 name={user.name} classroomLiveSessions={flags.classroomLiveSessions} />
    </>
  );
}
