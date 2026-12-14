import { redirect } from "next/navigation";
import { adminDashboardsV3Enabled } from "@/lib/admin/admin-dashboards-v3";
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
  // The rebuilt shell already supplies the page's main landmark.
  const Container = (await adminDashboardsV3Enabled()) ? "div" : "main";
  return (
    <Container className="mx-auto max-w-6xl px-4 py-8">
      <SponsorDashboard tenantId={session.tenantId} />
    </Container>
  );
}
