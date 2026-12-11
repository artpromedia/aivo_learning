import { controlPlaneEnabled } from "@/lib/control-plane";
import { redirect } from "next/navigation";
import { staffSsoRequired } from "@/lib/auth/sso-config";
import { AdminLanguagePicker } from "@/components/language/AdminLanguagePicker";
import { languageAnnouncements } from "@/i18n/announcements";
import { cookies } from "next/headers";
import { getCurrentPlatformUser } from "@/lib/auth/session";
import { AuthScreenFrame } from "../AuthScreenFrame";
import { MfaForm, type MfaMethod } from "./MfaForm";

/**
 * /login/mfa — second factor. The password/SSO step sets a short-lived MFA
 * challenge cookie (plus the server-issued factor in a sibling cookie) and
 * redirects here. If the operator already has a fully verified session,
 * bounce to /platform.
 */
export default async function MfaPage() {
  const user = await getCurrentPlatformUser();
  if (user) redirect("/platform");
  if (staffSsoRequired()) redirect("/login");

  // The factor identity-svc issued the challenge for — set server-side by
  // /api/auth/login, never client input. Unknown/absent falls back to the
  // email-OTP flow (the baseline factor).
  const raw = (await cookies()).get("aivo_platform_mfa_method")?.value;
  const method: MfaMethod = raw === "webauthn" || raw === "totp" ? raw : "email";

  const controlPlane = controlPlaneEnabled();
  const announcements = controlPlane ? await languageAnnouncements() : undefined;
  return (
    <AuthScreenFrame
      controlPlane={controlPlane}
      languageSlot={announcements ? (
        <AdminLanguagePicker announcements={announcements} variant="light" align="end" testIdPrefix="pa-lang-mfa" />
      ) : undefined}
    >
      <MfaForm controlPlane={controlPlane} method={method} />
    </AuthScreenFrame>
  );
}
