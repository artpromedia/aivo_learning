import { redirect } from "next/navigation";
import { getCurrentPlatformUser } from "@/lib/auth/session";
import { platformSsoConfigured, staffSsoRequired } from "@/lib/auth/sso-config";
import { languageAnnouncements } from "@/i18n/announcements";
import { AdminLanguagePicker } from "@/components/language/AdminLanguagePicker";
import { AuthScreenFrame } from "./AuthScreenFrame";
import { SignInForm } from "./SignInForm";

/**
 * The language picker is available before authentication. Its options come
 * from the contract registry without requesting an account.
 * On success the API sets the session cookie and returns { next }. SSO is
 * offered only when every server-side PLATFORM_SSO_* setting is present.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const user = await getCurrentPlatformUser();
  if (user) redirect("/platform");
  const [{ next, error }, announcements] = await Promise.all([searchParams, languageAnnouncements()]);

  return (
    <AuthScreenFrame
      languageSlot={<AdminLanguagePicker announcements={announcements} variant="light" align="end" testIdPrefix="pa-lang-login" />}
    >
      <SignInForm next={next} initialError={error} ssoEnabled={platformSsoConfigured()} ssoOnly={staffSsoRequired()} />
    </AuthScreenFrame>
  );
}
