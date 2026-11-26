import { getTranslations } from "next-intl/server";
import { AdultWorkspaceEntry } from "@/components/adult-workspace/Entry";
import { PreparationInvites } from "@/components/prelearner/PreparationInvites";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { TherapistHomeV2 } from "@/components/therapist/TherapistHomeV2";

export default async function TherapistHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const tWorkspace = await getTranslations("adultWorkspace.entry");
  // Role Home Framework (design_handoff_home_experience): the recomposed
  // therapist home is the only composition — the legacy KPI-first home is gone.
  return (
    <>
      <PreparationInvites />
      <AdultWorkspaceEntry route={{ screen: "AC1" }}>{tWorkspace("chooseTherapy")}</AdultWorkspaceEntry>
      <AdultWorkspaceEntry route={{ screen: "AC1", subview: "school-staff" }}>
        {tWorkspace("schoolSupportAssignments")}
      </AdultWorkspaceEntry>
      <TherapistHomeV2 name={user.name.split(" ")[0]} />
    </>
  );
}
