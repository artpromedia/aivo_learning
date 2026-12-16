import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ShieldCheck } from "lucide-react";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { accessStatusLabels, AccessStatus, statusAction, statusLink } from "@/components/auth/AccessStatus";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { readPlatformSurfaceNotice } from "@/lib/auth/platform-notice";

/**
 * Control-plane handoff interstitial (red-team WS-R1).
 *
 * roleHome("platform_admin") lands here: the customer app never serves the
 * platform surface (§4), so before this page existed a platform operator's
 * session bounced /admin → /signin → /admin forever. This page is the
 * terminal state instead — it names the one supported door
 * (admin.aivolearning.com) and offers sign-out. It is also the safety net for
 * any platform-role aivo_session that predates the exchange gate; those
 * cookies age out within minutes (the silent re-exchange now refuses).
 *
 * Disclosure note (§17 carve-out): the control-plane URL renders only to an
 * authenticated platform-plane identity — anyone else is redirected away
 * before the card mounts. Never index it either way.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const PLATFORM_LOGIN_URL =
  process.env.NEXT_PUBLIC_PLATFORM_ADMIN_LOGIN_URL || "https://admin.aivolearning.com/login";

export default async function PlatformHandoffPage() {
  const session = await getSession();
  if (!session) {
    // Legacy refusals (district password form, MFA completion) arrive here
    // WITHOUT a session — deliberately: no session was ever written. The
    // sealed short-lived notice, set only by the server action that just saw
    // identity-svc verify the credential and answer platform_surface_required,
    // is the §17 proof that the door may be shown. Absent/expired notice →
    // nothing is disclosed (§4).
    const notice = await readPlatformSurfaceNotice();
    if (!notice) redirect("/signin");
  } else if (session.role !== "platform_admin") {
    redirect(roleHome(session.role));
  }
  const t = await getTranslations("auth.platformHandoff");
  if (oneProductAccessEnabled()) {
    const text = await accessStatusLabels();
    return (
      <AccessStatus kind="handoff" testId="platform-handoff" title={text.handoff} body={text.staff}>
        <a href={PLATFORM_LOGIN_URL} className={statusAction}>{text.continuePlatform}</a>
        <SignOutForm>
          <button type="submit" className={statusLink}>{t("signOut")}</button>
        </SignOutForm>
      </AccessStatus>
    );
  }

  return (
    <div className="auth-stage flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md text-center" data-testid="platform-handoff">
        <ShieldCheck className="mx-auto mb-5 size-10 text-primary" aria-hidden />
        <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mx-auto mt-3 max-w-sm text-base leading-relaxed text-muted">{t("body")}</p>
        <a
          href={PLATFORM_LOGIN_URL}
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-input bg-primary px-6 py-2.5 font-bold text-white hover:opacity-90 focus-visible:outline focus-visible:outline-2"
        >
          {t("cta")}
        </a>
        <SignOutForm className="mt-4">
          <button
            type="submit"
            className="text-sm font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("signOut")}
          </button>
        </SignOutForm>
      </div>
    </div>
  );
}
