import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { TherapistHomeV2 } from "@/components/therapist/TherapistHomeV2";

export default async function TherapistHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  // Role Home Framework (design_handoff_home_experience): the recomposed
  // therapist home is the only composition — the legacy KPI-first home is gone.
  return <TherapistHomeV2 name={user.name.split(" ")[0]} />;
}
