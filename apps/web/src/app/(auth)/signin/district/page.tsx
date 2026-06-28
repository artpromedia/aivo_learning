import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { AuthShell, AuthAside } from "@/components/auth/AuthShell";
import { DistrictSigninForm } from "@/components/auth/DistrictSigninForm";

/**
 * District / school staff sign-in surface.
 *
 * Posts to identity-svc `/api/auth/district-login` (selected via
 * `loginSurfaceForRole("district_admin") -> "district"` in actions.ts), which
 * admits DISTRICT_ADMIN, SCHOOL_ADMIN, SPED_LEAD, and PLATFORM_ADMIN.
 *
 * Internal AIVO staff (PLATFORM_ADMIN, SALES, SUPPORT, etc.) have their own
 * isolated control plane at admin.aivolearning.com (apps/platform-admin) and
 * MUST NOT sign in on this consumer-host surface.
 */
export default async function DistrictSigninPage() {
  const user = await getCurrentUser();
  if (user) redirect(roleHome(user.role));

  const t = await getTranslations("auth.district");
  return (
    <AuthShell aside={<AuthAside heading={t("panelHeading")} body={t("panelBody")} />}>
      <DistrictSigninForm />
    </AuthShell>
  );
}
