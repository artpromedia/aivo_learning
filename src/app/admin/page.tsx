import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PlatformOverview } from "@/components/admin/PlatformOverview";
import { DistrictOverview } from "@/components/admin/DistrictOverview";
import { SchoolOverview } from "@/components/admin/SchoolOverview";

export default async function AdminOverviewPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role === "district_admin") return <DistrictOverview />;
  if (user.role === "school_admin") return <SchoolOverview />;
  return <PlatformOverview />;
}
