import { getCurrentUser } from "@/lib/auth/session";
import { TeacherStudentsClient } from "@/components/teacher/TeacherStudentsClient";
import { ParaprofessionalStudentsList } from "@/components/teacher/ParaprofessionalStudentsList";

export default async function TeacherStudentsPage() {
  const user = await getCurrentUser();
  if (user?.role === "paraprofessional") {
    return <ParaprofessionalStudentsList />;
  }
  return <TeacherStudentsClient />;
}
