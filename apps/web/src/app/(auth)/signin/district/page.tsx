import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { AuthAside } from "@/components/auth/AuthShell";
import { InnerAuthShell as AuthShell } from "@/components/auth/InnerAuthShell";
import { DistrictSigninForm } from "@/components/auth/DistrictSigninForm";

/**
 * District / school staff sign-in surface.
 *
 * Posts to identity-svc `/api/auth/district-login` (selected via
 * `loginSurfaceForRole("district_admin") -> "district"` in actions.ts), which
 * admits DISTRICT_ADMIN, SCHOOL_ADMIN, SPED_LEAD, and the sponsor-org admins.
 *
 * Internal AIVO staff (PLATFORM_ADMIN, SALES, SUPPORT, etc.) have their own
 * isolated control plane at admin.aivolearning.com (apps/platform-admin) and
 * are REFUSED here: identity-svc answers platform_surface_required after the
 * credential check and the action lands them on /platform-handoff with no
 * customer session (red-team close-out).
 */
export default async function DistrictSigninPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string; returnTo?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect(roleHome(user.role));

  const params = searchParams ? await searchParams : {};
  const safeReturnTo =
    params.returnTo && params.returnTo.startsWith("/") && !params.returnTo.startsWith("//")
      ? params.returnTo
      : undefined;

  const t = await getTranslations("auth.district");
  return (
    <AuthShell aside={<AuthAside heading={t("panelHeading")} body={t("panelBody")} />}>
      <DistrictSigninForm returnTo={safeReturnTo} errorCode={params.error} />
    </AuthShell>
  );
}
