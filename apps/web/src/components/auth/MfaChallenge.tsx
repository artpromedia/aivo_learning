"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck, KeyRound, ArrowLeft, Fingerprint } from "lucide-react";
import {
  verifyMfaAction,
  resendMfaAction,
  startWebauthnMfaAction,
  verifyWebauthnMfaAction,
  type VerifyMfaFailure,
  type ResendMfaActionResult,
} from "@/lib/auth/actions";
import type { IdentityMfaMethod } from "@/lib/auth/identity";
import {
  prepareRequestOptions,
  serializeAssertion,
  type WebauthnRequestOptionsJSON,
} from "@/lib/auth/webauthn-browser";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { AuthSubmitButton } from "./AuthSubmitButton";

/**
 * Login step 2 — the MFA challenge view the sign-in forms swap to when
 * identity-svc answers a correct password with `mfaPending`. Email/TOTP codes
 * verify via the `verifyMfaAction` server action (which writes the session
 * ONLY on success and redirects onward); a resend is offered only for
 * email-OTP challenges — TOTP codes come from the authenticator app and
 * identity-svc refuses non-email resends (downgrade protection).
 *
 * WebAuthn challenges run the real passkey ceremony when the browser supports
 * it (`window.PublicKeyCredential`): `startWebauthnMfaAction` fetches the
 * authentication options, `navigator.credentials.get` collects the assertion,
 * and `verifyWebauthnMfaAction` exchanges it for the session. The ceremony
 * auto-starts once on mount (standard passkey UX) with the button as retry; a
 * user cancel/timeout (NotAllowedError) gets calm copy, and recovery-code
 * entry stays available as the fallback toggle. Browsers without WebAuthn
 * keep the previous recovery-only behaviour. All copy lives under the
 * `auth.mfa.*` i18n namespace.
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
  // WebAuthn challenges start in recovery mode (also the SSR markup); the
  // mount effect flips to the passkey ceremony when the browser supports it.
  const [useRecovery, setUseRecovery] = React.useState(mfaMethod === "webauthn");
  const [code, setCode] = React.useState("");
  const [failure, setFailure] = React.useState<VerifyMfaFailure | null>(null);
  const [resendState, setResendState] = React.useState<
    { kind: "sent" } | { kind: "failed"; code: Extract<ResendMfaActionResult, { ok: false }>["code"] } | null
  >(null);
  const [resending, setResending] = React.useState(false);

  // ── Passkey ceremony state ─────────────────────────────────────────────────
  const [passkeySupported, setPasskeySupported] = React.useState(false);
  const [passkeyBusy, setPasskeyBusy] = React.useState(false);
  const [passkeyIssue, setPasskeyIssue] = React.useState<
    | { kind: "cancelled" }
    | { kind: "failed" }
    | { kind: "no_passkey" }
    | { kind: "locked"; retryAfterSeconds?: number }
    | { kind: "expired" }
    | { kind: "unavailable" }
    | null
  >(null);
  const passkeyBusyRef = React.useRef(false);
  const autoStartedRef = React.useRef(false);

  /**
   * The full ceremony: options (server action) → navigator.credentials.get
   * (browser) → verify (server action, which writes the session ONLY on
   * verified success and redirects onward). Every failure surfaces an honest,
   * machine-mapped message and leaves the recovery-code fallback available.
   */
  const runPasskey = React.useCallback(async () => {
    if (passkeyBusyRef.current) return;
    passkeyBusyRef.current = true;
    setPasskeyBusy(true);
    setPasskeyIssue(null);
    setFailure(null);
    try {
      const start = await startWebauthnMfaAction(mfaToken);
      if (!start.ok) {
        setPasskeyIssue(
          start.code === "no_passkey"
            ? { kind: "no_passkey" }
            : start.code === "locked"
              ? { kind: "locked" }
              : start.code === "expired"
                ? { kind: "expired" }
                : { kind: "unavailable" },
        );
        return;
      }
      let cred: Credential | null;
      try {
        cred = await navigator.credentials.get({
          publicKey: prepareRequestOptions(start.options as unknown as WebauthnRequestOptionsJSON),
        });
      } catch (err) {
        // NotAllowedError covers both an explicit user cancel and a ceremony
        // timeout — calm copy, not a scary failure.
        const name = err instanceof Error ? err.name : "";
        setPasskeyIssue(
          name === "NotAllowedError" || name === "AbortError" ? { kind: "cancelled" } : { kind: "failed" },
        );
        return;
      }
      if (!cred || !(cred instanceof PublicKeyCredential)) {
        setPasskeyIssue({ kind: "cancelled" });
        return;
      }
      const res = await verifyWebauthnMfaAction(
        start.challengeToken,
        JSON.stringify(serializeAssertion(cred)),
        returnTo ?? null,
      );
      // Success redirects (never lands here); only failures return.
      if (res && !res.ok) {
        setPasskeyIssue(
          res.code === "locked"
            ? {
                kind: "locked",
                ...(typeof res.retryAfterSeconds === "number"
                  ? { retryAfterSeconds: res.retryAfterSeconds }
                  : {}),
              }
            : res.code === "expired"
              ? { kind: "expired" }
              : res.code === "invalid_passkey"
                ? { kind: "failed" }
                : { kind: "unavailable" },
        );
      }
    } finally {
      passkeyBusyRef.current = false;
      setPasskeyBusy(false);
    }
  }, [mfaToken, returnTo]);

  // Feature-detect after hydration (SSR has no window) and auto-start the
  // ceremony exactly once — the button remains as the retry path.
  React.useEffect(() => {
    if (mfaMethod !== "webauthn") return;
    const supported = typeof window !== "undefined" && !!window.PublicKeyCredential;
    setPasskeySupported(supported);
    if (supported) {
      setUseRecovery(false);
      if (!autoStartedRef.current) {
        autoStartedRef.current = true;
        void runPasskey();
      }
    }
  }, [mfaMethod, runPasskey]);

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

  const passkeyIssueText = (issue: NonNullable<typeof passkeyIssue>): string => {
    switch (issue.kind) {
      case "cancelled":
        return t("mfa.errors.passkeyCancelled");
      case "no_passkey":
        return t("mfa.errors.passkeyNoCredential");
      case "locked":
        return typeof issue.retryAfterSeconds === "number"
          ? t("mfa.errors.lockedFor", { seconds: issue.retryAfterSeconds })
          : t("mfa.errors.locked");
      case "expired":
        return t("mfa.errors.expired");
      case "unavailable":
        return t("mfa.errors.unavailable");
      case "failed":
      default:
        return t("mfa.errors.passkeyFailed");
    }
  };

  const passkeyMode = mfaMethod === "webauthn" && passkeySupported && !useRecovery;

  const subtitle = passkeyMode
    ? t("mfa.subtitle.webauthn")
    : useRecovery
      ? t("mfa.subtitle.recovery")
      : mfaMethod === "totp"
        ? t("mfa.subtitle.totp")
        : t("mfa.subtitle.email");

  return (
    <>
      <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
        <ShieldCheck className="size-6" aria-hidden />
      </div>
      <h1 className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">{t("mfa.title")}</h1>
      <p className="aivo-access-lede mt-1.5 text-center text-base text-muted">{subtitle}</p>

      {failure && (
        <p
          role="alert"
          id="mfa-failure"
          className="aivo-access-alert mt-3"
        >
          {failureText(failure)}
        </p>
      )}

      {passkeyMode && passkeyIssue && (
        // A cancel/timeout is an expected outcome, not an error — calm styling
        // and role="status"; real failures keep the alert treatment.
        <p
          role={passkeyIssue.kind === "cancelled" ? "status" : "alert"}
          className={
            passkeyIssue.kind === "cancelled"
              ? "aivo-access-status mt-3"
              : "aivo-access-alert mt-3"
          }
        >
          {passkeyIssueText(passkeyIssue)}
        </p>
      )}

      {passkeyMode ? (
        <div className="mt-5">
          <Button
            type="button"
            size="lg"
            shape="rounded"
            fullWidth
            className="aivo-access-primary"
            loading={passkeyBusy}
            leftIcon={<Fingerprint className="size-[18px]" aria-hidden />}
            onClick={() => void runPasskey()}
          >
            {passkeyBusy ? t("mfa.passkeyBusy") : t("mfa.passkeyButton")}
          </Button>
        </div>
      ) : (
        <form action={verify} className="mt-5">
          <Label htmlFor="mfa-code">{useRecovery ? t("mfa.recoveryLabel") : t("mfa.codeLabel")}</Label>
          <Input
            id="mfa-code"
            dir="ltr"
            spellCheck={false}
            autoCapitalize="none"
            containerClassName="aivo-access-field"
            aria-describedby={failure ? "mfa-failure" : undefined}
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
      )}

      {mfaMethod === "email" && !useRecovery && (
        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={resend}
            disabled={resending}
            className="min-h-[44px] text-sm font-extrabold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            {resending ? t("mfa.resending") : t("mfa.resend")}
          </button>
          {resendState?.kind === "sent" && (
            <p className="mt-1.5 text-sm font-bold text-teal-700" role="status">
              {t("mfa.resent")}
            </p>
          )}
          {resendState?.kind === "failed" && (
            <p className="mt-1.5 text-sm font-bold text-red-600" role="alert">
              {resendState.code === "resend_limit"
                ? t("mfa.errors.resendLimit")
                : resendState.code === "expired"
                  ? t("mfa.errors.expired")
                  : t("mfa.errors.resendFailed")}
            </p>
          )}
        </div>
      )}

      {/* Recovery-code fallback toggle. For email/TOTP it swaps with the code
          form; for a supported-WebAuthn browser it swaps passkey ⇄ recovery.
          Without WebAuthn support the recovery form is the ONLY option, so no
          toggle renders (unchanged pre-passkey behaviour). */}
      {(mfaMethod !== "webauthn" || passkeySupported) && (
        <p className="mt-3 text-center">
          <button
            type="button"
            onClick={() => {
              setUseRecovery((v) => !v);
              setCode("");
              setFailure(null);
              setPasskeyIssue(null);
            }}
            className="min-h-[44px] text-sm font-extrabold text-primary hover:underline"
          >
            {useRecovery
              ? mfaMethod === "webauthn"
                ? t("mfa.usePasskey")
                : t("mfa.useCode")
              : t("mfa.useRecovery")}
          </button>
        </p>
      )}

      <p className="mt-5 text-center">
        <button
          type="button"
          onClick={onBack}
          className="aivo-access-back inline-flex min-h-[44px] items-center gap-1.5 text-sm font-extrabold text-muted hover:text-ink hover:underline"
        >
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
          {t("mfa.back")}
        </button>
      </p>
    </>
  );
}
