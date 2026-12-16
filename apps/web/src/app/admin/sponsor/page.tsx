import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { DashboardState } from "@aivo/admin-ui";
import { SponsorHome } from "@/components/admin/v3/SponsorHome";
import { sponsorWords } from "@/components/admin/v3/sponsor-words";
import { presentationScope, readSponsorHome } from "./sponsor-read";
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
  const rebuilt = await adminDashboardsV3Enabled();
  const scope = rebuilt ? presentationScope(session) : null;
  if (scope) {
    const locale = await getLocale();
    const words = sponsorWords(locale);
    return (
      <Suspense fallback={<DashboardState state="loading" message={words.loading} />}>
        {readSponsorHome(scope, session).then((data) => (
          <SponsorHome key={scope.tenantId} data={data} locale={locale} words={words} />
        ))}
      </Suspense>
    );
  }
  // Until the admission change lands, preserve the current dashboard for
  // every other admitted session, including those without an identity token.
  const Container = rebuilt ? "div" : "main";
  return (
    <Container className="mx-auto max-w-6xl px-4 py-8">
      <SponsorDashboard tenantId={session.tenantId} />
    </Container>
  );
}
