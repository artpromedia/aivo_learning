import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { TeacherHome } from "@/components/teacher/TeacherHome";

export default async function TeacherHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <TeacherHome name={user.name} />;
}
