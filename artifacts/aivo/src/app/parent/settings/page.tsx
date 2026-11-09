import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { SettingsView } from "@/components/parent/views/SettingsView";

export default async function ParentSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { tab } = await searchParams;
  return <ParentPageSurface><SettingsView user={user} tenantId={user.tenantId ?? "family"} initialTab={tab} /></ParentPageSurface>;
}
