import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ParentHomeView } from "@/components/parent/ParentHomeView";

export default async function ParentHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const firstName = user.name.split(" ")[0];
  return <ParentHomeView parentName={firstName} />;
}
