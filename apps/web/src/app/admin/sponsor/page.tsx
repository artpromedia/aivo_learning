import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { SponsorDashboard } from "@/components/admin/SponsorDashboard";

export const dynamic = "force-dynamic";

export default async function AdminSponsorPage() {
  const session = await getSession();
  if (!session) redirect("/signin");
  const role = String(session.role ?? "").toUpperCase();
  const allowed =
    role === "FOUNDATION_ADMIN" ||
    role === "NONPROFIT_ADMIN" ||
    role === "DISTRICT_ADMIN" ||
    role === "PLATFORM_ADMIN";
  if (!allowed || !session.tenantId) {
    redirect("/admin");
  }
  // AdminLayout already supplies <main id="main"> in every shell (ConsoleFrame, OrgShell, AdminConsoleShell).
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <SponsorDashboard tenantId={session.tenantId} />
    </div>
  );
}
