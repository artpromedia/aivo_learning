import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { TherapistHome } from "@/components/therapist/TherapistHome";

export default async function TherapistHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <TherapistHome name={user.name.split(" ")[0]} />;
}
