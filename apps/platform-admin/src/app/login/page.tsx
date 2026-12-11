import { controlPlaneEnabled } from "@/lib/control-plane";
import { redirect } from "next/navigation";
import { getCurrentPlatformUser } from "@/lib/auth/session";
import { platformSsoConfigured, staffSsoRequired } from "@/lib/auth/sso-config";
import { languageAnnouncements } from "@/i18n/announcements";
import { AdminLanguagePicker } from "@/components/language/AdminLanguagePicker";
import { AuthScreenFrame } from "./AuthScreenFrame";
import { SignInForm } from "./SignInForm";

/**
 * /login — server-selected sign-in presentation. The internal-use banner is
 * mandatory. The language picker is available BEFORE authentication — its
 * option rows come from the contract registry, never from an account request.
 * On success the API sets the session cookie and returns { next }. SSO is
 * offered only when every server-side PLATFORM_SSO_* setting is present.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const user = await getCurrentPlatformUser();
  if (user) redirect("/platform");
  const [{ next, error }, announcements] = await Promise.all([searchParams, languageAnnouncements()]);

  const controlPlane = controlPlaneEnabled();
  return (
    <AuthScreenFrame
      controlPlane={controlPlane}
      languageSlot={<AdminLanguagePicker announcements={announcements} variant="light" align="end" testIdPrefix="pa-lang-login" />}
    >
      <SignInForm controlPlane={controlPlane} next={next} initialError={error} ssoEnabled={platformSsoConfigured()} ssoOnly={staffSsoRequired()} />
    </AuthScreenFrame>
  );
}
