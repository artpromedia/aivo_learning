import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { TeacherHome } from "@/components/teacher/TeacherHome";
import { TeacherHomeV2 } from "@/components/teacher/TeacherHomeV2";

export default async function TeacherHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  // Role Home Framework W4 (design_handoff_home_experience): the recomposed
  // teacher home ships behind the wave flag; rollback = flag off.
  if (resolveEnterpriseFlags().homeFrameworkW4) {
    return <TeacherHomeV2 name={user.name} />;
  }
  return <TeacherHome name={user.name} />;
}
