import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { TeacherHomeV2 } from "@/components/teacher/TeacherHomeV2";

export default async function TeacherHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  // Role Home Framework (design_handoff_home_experience): the recomposed
  // teacher home is the only composition — the legacy KPI-first home is gone.
  return <TeacherHomeV2 name={user.name} />;
}
