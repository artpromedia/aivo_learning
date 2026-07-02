"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck, KeyRound, ArrowLeft } from "lucide-react";
import {
  verifyMfaAction,
  resendMfaAction,
  type VerifyMfaFailure,
  type ResendMfaActionResult,
} from "@/lib/auth/actions";
import type { IdentityMfaMethod } from "@/lib/auth/identity";
import { Input, Label } from "@/components/primitives/Input";
import { AuthSubmitButton } from "./AuthSubmitButton";

/**
 * Login step 2 — the MFA code-entry view the sign-in forms swap to when
 * identity-svc answers a correct password with `mfaPending`. Verifies via the
 * `verifyMfaAction` server action (which writes the session ONLY on success
 * and redirects onward) and offers a resend only for email-OTP challenges —
 * TOTP codes come from the authenticator app and identity-svc refuses
 * non-email resends (downgrade protection). WebAuthn challenges can't be
 * completed with a 6-digit code at all, so that method starts (and stays) in
 * recovery-code mode; email/TOTP users can opt into it if they lost their
 * factor. All copy lives under the `auth.mfa.*` i18n namespace.
 */
export function MfaChallenge({
  mfaToken,
  mfaMethod,
  returnTo,
  onBack,
}: {
  mfaToken: string;
  mfaMethod: IdentityMfaMethod;
  returnTo?: string;
  onBack: () => void;
}) {
  const t = useTranslations("auth");
  // WebAuthn challenges are only satisfiable with a recovery code in this
  // client (no passkey ceremony on the credentials form), so lock that mode on.
  const [useRecovery, setUseRecovery] = React.useState(mfaMethod === "webauthn");
  const [code, setCode] = React.useState("");
  const [failure, setFailure] = React.useState<VerifyMfaFailure | null>(null);
  const [resendState, setResendState] = React.useState<
    { kind: "sent" } | { kind: "failed"; code: Extract<ResendMfaActionResult, { ok: false }>["code"] } | null
  >(null);
  const [resending, setResending] = React.useState(false);

  const verify = async () => {
    setFailure(null);
    // Server action: verifies with identity-svc, writes the session and
    // redirects on success (redirect() throws client-side and navigates),
    // returns a machine-readable failure code otherwise.
    const res = await verifyMfaAction(mfaToken, code.trim(), returnTo ?? null);
    if (res && !res.ok) setFailure(res);
  };

  const resend = async () => {
    if (resending) return;
    setResending(true);
    setResendState(null);
    try {
      const res = await resendMfaAction(mfaToken);
      setResendState(res.ok ? { kind: "sent" } : { kind: "failed", code: res.code });
    } finally {
      setResending(false);
    }
  };

  const failureText = (f: VerifyMfaFailure): string => {
    switch (f.code) {
      case "locked":
        return typeof f.retryAfterSeconds === "number"
          ? t("mfa.errors.lockedFor", { seconds: f.retryAfterSeconds })
          : t("mfa.errors.locked");
      case "expired":
        return t("mfa.errors.expired");
      case "unavailable":
        return t("mfa.errors.unavailable");
      case "invalid_code":
      default:
        return typeof f.attemptsRemaining === "number"
          ? `${t("mfa.errors.invalidCode")} ${t("mfa.errors.attemptsRemaining", { count: f.attemptsRemaining })}`
          : t("mfa.errors.invalidCode");
    }
  };

  const subtitle = useRecovery
    ? t("mfa.subtitle.recovery")
    : mfaMethod === "totp"
      ? t("mfa.subtitle.totp")
      : t("mfa.subtitle.email");

  return (
    <>
      <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
        <ShieldCheck className="size-6" aria-hidden />
      </div>
      <h1 className="text-center font-heading text-3xl font-bold text-ink">{t("mfa.title")}</h1>
      <p className="mt-1.5 text-center text-[15px] text-muted">{subtitle}</p>

      {failure && (
        <p
          role="alert"
          className="mt-3 rounded-input border border-red-200 bg-red-50 px-4 py-2.5 text-center text-[13.5px] font-bold text-red-700"
        >
          {failureText(failure)}
        </p>
      )}

      <form action={verify} className="mt-5">
        <Label htmlFor="mfa-code">{useRecovery ? t("mfa.recoveryLabel") : t("mfa.codeLabel")}</Label>
        <Input
          id="mfa-code"
          name="code"
          type="text"
          inputMode={useRecovery ? "text" : "numeric"}
          autoComplete="one-time-code"
          pattern={useRecovery ? undefined : "[0-9]{6}"}
          maxLength={useRecovery ? 32 : 6}
          autoFocus
          required
          placeholder={useRecovery ? "XXXX-XXXX-XXXX" : "123456"}
          value={code}
          onChange={(e) =>
            setCode(useRecovery ? e.target.value : e.target.value.replace(/\D/g, "").slice(0, 6))
          }
          state={failure ? "error" : "default"}
          leftIcon={<KeyRound className="size-[18px]" aria-hidden />}
          className={useRecovery ? undefined : "tracking-[0.35em] font-extrabold"}
        />
        <div className="h-5" />
        <AuthSubmitButton>{t("mfa.verify")}</AuthSubmitButton>
      </form>

      {mfaMethod === "email" && !useRecovery && (
        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={resend}
            disabled={resending}
            className="text-sm font-extrabold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            {resending ? t("mfa.resending") : t("mfa.resend")}
          </button>
          {resendState?.kind === "sent" && (
            <p className="mt-1.5 text-[13px] font-bold text-teal-700" role="status">
              {t("mfa.resent")}
            </p>
          )}
          {resendState?.kind === "failed" && (
            <p className="mt-1.5 text-[13px] font-bold text-red-600" role="alert">
              {resendState.code === "resend_limit"
                ? t("mfa.errors.resendLimit")
                : resendState.code === "expired"
                  ? t("mfa.errors.expired")
                  : t("mfa.errors.resendFailed")}
            </p>
          )}
        </div>
      )}

      {/* WebAuthn has no 6-digit alternative in this client, so no toggle back. */}
      {mfaMethod !== "webauthn" && (
        <p className="mt-3 text-center">
          <button
            type="button"
            onClick={() => {
              setUseRecovery((v) => !v);
              setCode("");
              setFailure(null);
            }}
            className="text-sm font-extrabold text-primary hover:underline"
          >
            {useRecovery ? t("mfa.useCode") : t("mfa.useRecovery")}
          </button>
        </p>
      )}

      <p className="mt-5 text-center">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-extrabold text-muted hover:text-ink hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t("mfa.back")}
        </button>
      </p>
    </>
  );
}
