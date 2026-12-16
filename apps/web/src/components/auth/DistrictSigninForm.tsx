"use client";

import * as React from "react";
import { AccessStep } from "./AccessStep";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Mail, Building2, ShieldCheck } from "lucide-react";
import { signInWithRole } from "@/lib/auth/actions";
// SSO initiation: posts email to identity-svc /api/auth/discover and follows
// the returned /api/sso/saml/<tenant>/login URL via window.location.
import { startSsoForEmail as startSso } from "./sso";
import { Input, Label } from "@/components/primitives/Input";
import { PasswordInput } from "./PasswordInput";
import { AuthSubmitButton } from "./AuthSubmitButton";
import { MfaChallenge } from "./MfaChallenge";
import { AivoLogo } from "@/components/brand/AivoLogo";

/**
 * District / school staff sign-in form.
 *
 * The hidden `role=district_admin` field is what drives the surface routing in
 * `signInWithRole` -> `loginSurfaceForRole`; it does NOT claim the user's real
 * role. identity-svc returns the actual role on its `/api/auth/district-login`
 * response, and `redirect(roleHome(result.role))` lands the session in the
 * correct district / school dashboard. The district-login endpoint admits
 * DISTRICT_ADMIN, SCHOOL_ADMIN, SPED_LEAD, and PLATFORM_ADMIN.
 */
export function DistrictSigninForm({
  returnTo,
  errorCode: initialErrorCode,
  oneProduct = false,
}: { returnTo?: string; errorCode?: string; oneProduct?: boolean } = {}) {
  const t = useTranslations("auth");
  const params = useSearchParams();
  const errorCode = initialErrorCode ?? params.get("error");
  const [email, setEmail] = React.useState("");
  const [ssoError, setSsoError] = React.useState<string | null>(null);

  // District/school staff are MFA-forced roles on identity-svc, so this form
  // is the MOST likely to receive an `mfaPending` challenge back from the
  // action. Same challenge step as the family sign-in; no session until
  // verify-mfa succeeds.
  const [challenge, signInAction] = React.useActionState(signInWithRole, undefined);
  const [dismissedToken, setDismissedToken] = React.useState<string | null>(null);

  const onSso = async () => {
    setSsoError(null);
    const res = await startSso(email.trim(), returnTo);
    if (!res.ok) setSsoError(res.message);
  };

  if (challenge?.mfaPending && challenge.mfaToken !== dismissedToken) {
    return (
      <MfaChallenge
        mfaToken={challenge.mfaToken}
        mfaMethod={challenge.mfaMethod}
        returnTo={returnTo}
        onBack={() => setDismissedToken(challenge.mfaToken)}
      />
    );
  }

  const form = (
    <>
      {oneProduct ? (
        <p className="mb-2 font-bold text-muted">{t("district.badge")}</p>
      ) : (
        <div className="mb-5 flex flex-col items-center gap-1">
          <AivoLogo className="h-9 w-auto" />
          <span className="font-body text-xs font-extrabold uppercase tracking-wide text-primary">
            {t("district.badge")}
          </span>
        </div>
      )}
      <h1 className="aivo-access-heading text-center font-heading text-2xl font-bold text-ink">
        {oneProduct ? t("district.title").replace(/\bAivo\b(?! Learning)/, "Aivo Learning") : t("district.title")}
      </h1>
      <p className="aivo-access-lede mb-6 mt-1.5 text-center text-base text-muted">{t("district.subtitle")}</p>

      {errorCode && (
        <p id="district-signin-error" role="alert" className="aivo-access-alert mb-4 rounded-input border border-red-200 bg-red-50 px-4 py-2.5 text-center text-sm font-bold text-red-700">
          {errorCode === "missing_credentials"
            ? t("signin.errors.missing_credentials")
            : errorCode === "identity_unconfigured"
              ? t("signin.errors.identity_unconfigured")
              : t("signin.errors.login_failed")}
        </p>
      )}

      <form action={signInAction}>
        <input type="hidden" name="role" value="district_admin" />
        <input type="hidden" name="door" value="district" />
        {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
        <Label htmlFor="district-email">{t("signin.email")}</Label>
        <Input
          id="district-email"
          name="email"
          type="email"
          inputMode="email"
          dir="ltr"
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="email"
          containerClassName="aivo-access-field"
          placeholder={t("email.placeholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leftIcon={<Mail className="size-[18px]" aria-hidden />}
        />
        <div className="h-4" />
        <Label htmlFor="district-password">{t("signin.password")}</Label>
        <PasswordInput containerClassName="aivo-access-field" showLabel={t("access.showPassword")} hideLabel={t("access.hidePassword")} id="district-password" name="password" autoComplete="current-password" />
        <div className="mb-5 mt-2">
          <Link href="/forgot-password?credential=identity" className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-primary hover:underline">
            {t("signin.forgot")}
          </Link>
        </div>
        <AuthSubmitButton>{t("district.signin")}</AuthSubmitButton>
      </form>

      <div className="my-4 flex items-center gap-3.5" aria-hidden>
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-sm font-bold text-muted">{t("start.or")}</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <button
        type="button"
        onClick={onSso}
        disabled={!email.trim()}
        className="aivo-access-secondary mb-2 flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-input border-[1.5px] border-primary-light/60 bg-card px-4 font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Building2 className="size-[18px]" aria-hidden />
        {t("district.orgSso")}
      </button>
      {ssoError && (
        <p role="alert" className="mb-3 text-center text-sm font-bold text-red-600">{ssoError}</p>
      )}

      <div className={oneProduct ? "aivo-access-status" : "flex items-center gap-3 rounded-input border border-teal-100 bg-teal-50 px-4 py-3"}>
        <ShieldCheck className={oneProduct ? "size-5 shrink-0 text-ink" : "size-5 shrink-0 text-teal-600"} aria-hidden />
        <div className={oneProduct ? "text-base text-muted" : "text-sm leading-snug text-slate-600"}>
          <b className="text-ink">{t("district.useOrgTitle")}</b>
          <br />
          {t("district.useOrgBody")}
        </div>
      </div>

      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/signin" className="inline-flex min-h-[44px] items-center font-extrabold text-primary hover:underline">
          {t("district.backToFamilies")}
        </Link>
      </p>
    </>
  );
  return oneProduct ? <AccessStep step="security">{form}</AccessStep> : form;
}
