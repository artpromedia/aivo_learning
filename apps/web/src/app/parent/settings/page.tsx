import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import { redirect } from "next/navigation";
import { getCurrentUser, getSession } from "@/lib/auth/session";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { SettingsView } from "@/components/parent/views/SettingsView";

export default async function ParentSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [user, session] = await Promise.all([getCurrentUser(), getSession()]);
  if (!user) redirect("/signin");
  const { tab } = await searchParams;
  const clerkAccount = Boolean(clerkWebEnabled() && session?.provider === "clerk");
  return (
    <ParentPageSurface>
      <SettingsView
        user={user}
        tenantId={user.tenantId ?? "family"}
        initialTab={tab}
        clerkAccount={clerkAccount}
        accessV2={accessEntryEnabled()}
      />
    </ParentPageSurface>
  );
}
