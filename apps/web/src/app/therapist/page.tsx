import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { TherapistHome } from "@/components/therapist/TherapistHome";
import { TherapistHomeV2 } from "@/components/therapist/TherapistHomeV2";

export default async function TherapistHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  // Role Home Framework W4 (design_handoff_home_experience): the recomposed
  // therapist home ships behind the wave flag; rollback = flag off.
  if (resolveEnterpriseFlags().homeFrameworkW4) {
    return <TherapistHomeV2 name={user.name.split(" ")[0]} />;
  }
  return <TherapistHome name={user.name.split(" ")[0]} />;
}
