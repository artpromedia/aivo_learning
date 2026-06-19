import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { CaregiverHome } from "@/components/caregiver/CaregiverHome";

export default async function CaregiverHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <CaregiverHome name={user.name} />;
}
