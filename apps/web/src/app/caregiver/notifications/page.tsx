import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { CaregiverNotificationsView } from "@/components/caregiver/CaregiverViews";

export default async function CaregiverNotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <CaregiverNotificationsView userId={user.id} />;
}
