import { getTranslations } from "next-intl/server";
import { AdultWorkspaceEntry } from "@/components/adult-workspace/Entry";
import { PreparationInvites } from "@/components/prelearner/PreparationInvites";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { CaregiverHomeV2 } from "@/components/caregiver/CaregiverHomeV2";

export default async function CaregiverHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const tWorkspace = await getTranslations("adultWorkspace.entry");
  // Role Home Framework (design_handoff_home_experience): the permission-first
  // caregiver home is the only composition — the legacy banner+KPI home is gone.
  return (
    <>
      <PreparationInvites />
      <AdultWorkspaceEntry route={{ screen: "AC1" }}>{tWorkspace("chooseCare")}</AdultWorkspaceEntry>
      <AdultWorkspaceEntry route={{ screen: "AC1", subview: "school-staff" }}>
        {tWorkspace("schoolSupportAssignments")}
      </AdultWorkspaceEntry>
      <CaregiverHomeV2 name={user.name} />
    </>
  );
}
