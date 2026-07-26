import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { CaregiverHome } from "@/components/caregiver/CaregiverHome";
import { CaregiverHomeV2 } from "@/components/caregiver/CaregiverHomeV2";

export default async function CaregiverHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  // Role Home Framework W5 (design_handoff_home_experience): the recomposed
  // caregiver home ships behind the wave flag; rollback = flag off.
  if (resolveEnterpriseFlags().homeFrameworkW5) {
    return <CaregiverHomeV2 name={user.name} />;
  }
  return <CaregiverHome name={user.name} />;
}
