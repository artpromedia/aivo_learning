"use client";

import * as React from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Lock, Shield } from "lucide-react";
import { acceptInviteWithPassword } from "@/lib/auth/actions";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { InviteUnavailable } from "./InviteUnavailable";
import { AivoLogo } from "@/components/brand/AivoLogo";

const ROLE_LABEL: Record<string, string> = {
  PARENT: "roleParent",
  DISTRICT_ADMIN: "roleDistrictAdmin",
  SCHOOL_ADMIN: "roleSchoolAdmin",
  SPED_LEAD: "roleSpedLead",
  TEACHER: "roleTeacher",
  THERAPIST: "roleTherapist",
  CAREGIVER: "roleCaregiver",
  NONPROFIT_ADMIN: "roleNonprofitAdmin",
  FOUNDATION_ADMIN: "roleFoundationAdmin",
};

/**
 * Set-password form that creates/activates the invited account. For a guardian
 * invite the server action routes to the parent assessment on success; for staff
 * it routes to the role home. Errors come back through useActionState.
 */
export function WelcomeAcceptForm({
  token,
  email,
  name,
  role,
  isGuardian,
  orgName,
  schoolName,
}: {
  token: string;
  email: string;
  name: string | null;
  role: string;
  isGuardian: boolean;
  orgName: string | null;
  schoolName: string | null;
}) {
  const t = useTranslations("team.accept");
  const welcome = useTranslations("mobile.pages.welcomeAccept");
  const auth = useTranslations("auth.access");
  const [state, formAction, pending] = useActionState(acceptInviteWithPassword, {});
  const roleKey = ROLE_LABEL[role.toUpperCase()];
  const roleLabel = roleKey ? welcome(roleKey) : role.toLowerCase();
  const [password, setPassword] = React.useState("");
  const [confirmation, setConfirmation] = React.useState("");
  const where = schoolName || orgName;

  // Password activation forwards identity's machine-readable error unchanged.
  if (state?.error === "verified_invitation_required") {
    return <InviteUnavailable reason="sign_in_required" token={token} />;
  }

  return (
    <div className="aivo-access aivo-access-stage">
      <header className="aivo-access-header">
        <AivoLogo className="h-auto" />
        <span className="flex items-center gap-1.5 text-sm font-extrabold text-muted">
          <Lock className="size-4" aria-hidden /> {t("secure")}
        </span>
      </header>

      <main className="aivo-access-content">
        <div data-testid="invite-preview" className="aivo-access-card w-full [overflow-wrap:anywhere]">
          <h1 className="aivo-access-heading text-center">
            {isGuardian ? t("guardianWelcomeTitle") : welcome("titleStaff")}
          </h1>
          <p className="aivo-access-lede mt-2 text-center">
            {isGuardian
              ? where ? welcome("guardianSubWhere", { where }) : welcome("guardianSub")
              : where ? welcome("staffSubWhere", { where, role: roleLabel }) : welcome("staffSub", { role: roleLabel })}
          </p>
          <div className="mt-4 rounded-input bg-primary/5 px-4 py-3 text-center">
            {welcome("signingInAs")} <bdi dir="ltr" className="font-bold">{email}</bdi>
            {name ? <> · <bdi>{name}</bdi></> : null}
          </div>

          <form action={formAction} className="mt-5 space-y-4" aria-busy={pending}>
            <input type="hidden" name="token" value={token} />
            {state?.error ? (
              <p id="invite-password-error" role="alert" className="aivo-access-alert">
                {state.error}
              </p>
            ) : null}
            <div>
              <label htmlFor="password" className="mb-1.5 block font-extrabold text-ink">
                {welcome("createPassword")}
              </label>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="new-password"
                required
                minLength={8}
                showLabel={auth("showPassword")}
                hideLabel={auth("hidePassword")}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-describedby={state?.error ? "invite-password-hint invite-password-error" : "invite-password-hint"}
                containerClassName="aivo-access-field"
                className="min-w-0"
              />
              <p className="mt-1.5 text-sm text-muted" id="invite-password-hint">
                {welcome("minChars", { min: 8 })}
              </p>
            </div>
            <div>
              <label htmlFor="confirm" className="mb-1.5 block font-extrabold text-ink">
                {welcome("confirmPassword")}
              </label>
              <PasswordInput
                id="confirm"
                name="confirm"
                autoComplete="new-password"
                required
                minLength={8}
                showLabel={auth("showPassword")}
                hideLabel={auth("hidePassword")}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                aria-describedby={state?.error ? "invite-password-error" : undefined}
                containerClassName="aivo-access-field"
                className="min-w-0"
              />
            </div>

            <button
              data-testid="invite-accept-cta"
              type="submit"
              disabled={pending}
              className="aivo-access-primary w-full px-4 py-3 disabled:opacity-60"
            >
              {welcome(pending ? "settingUp" : isGuardian ? "createAndStart" : "createAccount")}
            </button>
            <Link
              href="/"
              data-testid="invite-decline"
              className="aivo-access-back flex min-h-11 items-center justify-center font-extrabold text-muted"
            >
              {t("goBack")}
            </Link>
          </form>

          <p className="mt-3 flex items-start justify-center gap-1.5 text-xs leading-relaxed text-muted">
            <Shield className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {t("singleUseNote")}
          </p>
        </div>
      </main>
    </div>
  );
}
