"use client";

import * as React from "react";
import { AccessStep } from "./AccessStep";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Heart, Users, GraduationCap, Brain, Mail, Building2, Check } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { signInWithRole } from "@/lib/auth/actions";
// SSO initiation: posts email to identity-svc /api/auth/discover and follows
// the returned /api/sso/saml/<tenant>/login URL via window.location.
import { startSsoForEmail as startSso } from "./sso";
import { Input, Label } from "@/components/primitives/Input";
import { cn } from "@/lib/cn";
import { PasswordInput } from "./PasswordInput";
import { AuthSubmitButton } from "./AuthSubmitButton";
import { MfaChallenge } from "./MfaChallenge";

type AdultRole = "parent" | "caregiver" | "teacher" | "therapist";
const ROLES: { id: AdultRole; icon: LucideIcon }[] = [
  { id: "parent", icon: Heart },
  { id: "caregiver", icon: Users },
  { id: "teacher", icon: GraduationCap },
  { id: "therapist", icon: Brain },
];

export function SigninForm({
  returnTo,
  door,
  oneProduct = false,
}: {
  oneProduct?: boolean;
  returnTo?: string;
  /**
   * Which door hosts this form (WS-5): "legacy" when rendered at
   * /signin/legacy, so a failed sign-in returns to the legacy door instead
   * of the Clerk start screen. Display-routing only — nothing
   * security-relevant reads it.
   */
  door?: "legacy";
}) {
  const t = useTranslations("auth");
  const params = useSearchParams();
  const errorCode = params.get("error");
  const [role, setRole] = React.useState<AdultRole>("parent");
  const [email, setEmail] = React.useState("");
  const [ssoError, setSsoError] = React.useState<string | null>(null);

  // MFA challenge step: `signInWithRole` RETURNS the challenge (instead of
  // redirecting) when the account needs a second factor — no session exists
  // yet. "Back to sign in" marks the current challenge token dismissed (the
  // action state itself can't be reset), which restores the credentials form.
  const [challenge, signInAction] = React.useActionState(signInWithRole, undefined);
  const [dismissedToken, setDismissedToken] = React.useState<string | null>(null);

  const onSso = async () => {
    // startSso → POST "/api/auth/discover" → window.location to /api/sso/saml/:tenant/login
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
      <h1 className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">{t("signin.title")}</h1>
      <p className="aivo-access-lede mt-1.5 text-center text-base text-muted">{t("signin.subtitle")}</p>

      {errorCode && (
        <p id="signin-error" role="alert" className="aivo-access-alert mt-3 rounded-input border border-red-200 bg-red-50 px-4 py-2.5 text-center text-sm font-bold text-red-700">
          {errorCode === "missing_credentials"
            ? t("signin.errors.missing_credentials")
            : errorCode === "identity_unconfigured"
              ? t("signin.errors.identity_unconfigured")
              : t("signin.errors.login_failed")}
        </p>
      )}

      <form action={signInAction} className="mt-5">
        <input type="hidden" name="role" value={role} />
        {door ? <input type="hidden" name="door" value={door} /> : null}
        {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}

        <p id="signin-role-label" className="mb-2 text-sm font-bold text-ink">{t("signin.roleLabel")}</p>
        <div role="group" aria-labelledby="signin-role-label" className="mb-5 grid gap-2 sm:grid-cols-2">
          {ROLES.map(({ id, icon: Icon }) => {
            const on = role === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => setRole(id)}
                className={cn(
                  "flex min-h-[52px] min-w-0 items-center gap-2 rounded-input border-[1.5px] px-3 py-2.5 text-start text-sm font-extrabold motion-safe:transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  on
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-default bg-card text-slate-700 hover:border-primary-light",
                )}
              >
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-lg",
                    on ? "bg-primary text-white" : "bg-primary/10 text-primary",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 break-words">{t(`roles.${id}`)}</span>
                {on && <Check className="ms-auto size-4 shrink-0" aria-hidden />}
              </button>
            );
          })}
        </div>

        <Label htmlFor="signin-email">{t("signin.email")}</Label>
        <Input
          id="signin-email"
          aria-describedby={errorCode ? "signin-help signin-error" : "signin-help"}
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
        <p id="signin-help" className="mb-4 mt-1.5 text-sm text-muted">{t("signin.emailHelp")}</p>

        <Label htmlFor="signin-password">{t("signin.password")}</Label>
        <PasswordInput containerClassName="aivo-access-field" showLabel={t("access.showPassword")} hideLabel={t("access.hidePassword")} id="signin-password" aria-describedby={errorCode ? "signin-error" : undefined} name="password" autoComplete="current-password" />
        <div className="mb-5 mt-2">
          <Link
            href="/forgot-password?credential=identity"
            className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-primary hover:underline"
          >
            {t("signin.forgot")}
          </Link>
        </div>

        <AuthSubmitButton>{t("signin.cta", { role: t(`roles.${role}`) })}</AuthSubmitButton>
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
        className="aivo-access-secondary flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-input border-[1.5px] border-primary-light/60 bg-card px-4 font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Building2 className="size-[19px]" aria-hidden />
        {t("signin.sso")}
      </button>
      {ssoError && (
        <p role="alert" className="mt-2 text-center text-sm font-bold text-red-600">{ssoError}</p>
      )}

      <p className="mt-6 text-center text-sm text-muted">
        {oneProduct ? t("signin.noAccount").replace(/\bAivo\b(?! Learning)/, "Aivo Learning") : t("signin.noAccount")}{" "}
        <Link href={returnTo ? `/signup?returnTo=${encodeURIComponent(returnTo)}` : "/signup"} className="inline-flex min-h-[44px] items-center font-extrabold text-primary hover:underline">
          {t("signin.signup")}
        </Link>
      </p>
      <p className="mt-2 text-center text-sm text-muted">
        <Link href="/signin/district" className="inline-flex min-h-[44px] items-center font-extrabold text-primary hover:underline">
          {t("signin.districtLink")}
        </Link>
      </p>
    </>
  );
  return oneProduct ? <AccessStep step="security">{form}</AccessStep> : form;
}
