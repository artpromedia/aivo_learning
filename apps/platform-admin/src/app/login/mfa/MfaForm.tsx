"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock, KeyRound, Fingerprint, AlertCircle, ChevronLeft } from "lucide-react";
import { Button } from "@/components/primitives";
import { OtpInput } from "@/components/auth/OtpInput";
import styles from "../ControlLogin.module.css";

export type MfaMethod = "email" | "totp" | "webauthn";

/**
 * /login/mfa form — renders the flow for the SERVER-issued factor (red-team
 * round 4, gap B; the method rides an httpOnly cookie set by /api/auth/login,
 * never client input):
 *   - webauthn → passkey ceremony via @simplewebauthn/browser
 *     startAuthentication() against /api/auth/mfa/webauthn/{options,verify};
 *     the six-digit form is NEVER the primary passkey UI.
 *   - email / totp → segmented OTP posting to /api/auth/mfa; resend is
 *     email-only (a TOTP/passkey challenge has nothing to resend).
 *   - every method offers the recovery-code fallback (a text input posting
 *     to the same /api/auth/mfa door, which accepts recovery codes).
 * All copy comes from the `auth.mfa` catalog namespace.
 */
export function MfaForm({
  email,
  method = "email",
  controlPlane = false,
  initialRecovery = false,
}: {
  email?: string;
  method?: MfaMethod;
  controlPlane?: boolean;
  /** Open directly in recovery-code mode (also exercised by render tests). */
  initialRecovery?: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("auth.mfa");
  const tErrors = useTranslations("errors");
  const recoveryInput = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(initialRecovery);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resend, setResend] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (controlPlane && useRecovery) recoveryInput.current?.focus();
  }, [controlPlane, useRecovery]);

  useEffect(() => {
    if (resend <= 0) return;
    const timer = window.setTimeout(() => setResend(resend - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resend]);

  /** Map a BFF stable code to this catalog's sentence — never render server prose. */
  const codeMessage = (code: string | undefined, fallbackKey: string): string => {
    switch (code) {
      case "CHALLENGE_EXPIRED":
        return t("errorChallengeExpired");
      case "ROLE_NOT_AUTHORIZED":
        return t("errorRoleNotAuthorized");
      case "CODE_REQUIRED":
        return t("errorSixDigits");
      default:
        return t(fallbackKey);
    }
  };

  async function submitCode(value: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: value }),
      });
      const data = (await res.json().catch(() => ({}))) as { code?: string; next?: string };
      if (data.next) {
        router.push(data.next);
        return;
      }
      setBlocked(data.code === "ROLE_NOT_AUTHORIZED" || data.code === "CHALLENGE_EXPIRED");
      setError(codeMessage(data.code, "errorVerification"));
    } catch {
      setError(tErrors("network"));
    }
    setBusy(false);
  }

  async function resendMfaCode() {
    if (resending || busy || blocked || resend > 0 || method !== "email" || useRecovery) return;
    setResending(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/mfa/resend", { method: "POST" });
      const data = (await response.json()) as { code?: string; resent?: boolean };
      if (data.code === "CHALLENGE_EXPIRED") {
        setBlocked(true);
        setError(t("errorChallengeExpired"));
      } else if (!response.ok || !data.resent) {
        setError(tErrors("mfaDeliveryFailed"));
      }
      setResend(30);
    } catch {
      setError(tErrors("network"));
    } finally {
      setResending(false);
    }
  }

  async function verifyOtp(c?: string) {
    const value = c ?? code;
    if (value.length < 6) {
      setError(t("errorSixDigits"));
      return;
    }
    await submitCode(value);
  }

  async function verifyRecovery() {
    const value = recoveryCode.trim();
    if (value.length < 8) {
      setError(t("errorRecoveryLength"));
      return;
    }
    await submitCode(value);
  }

  async function verifyPasskey() {
    setBusy(true);
    setError(null);
    try {
      const optRes = await fetch("/api/auth/mfa/webauthn/options", { method: "POST" });
      const opt = (await optRes.json().catch(() => ({}))) as {
        code?: string;
        options?: Record<string, unknown>;
        ceremonyToken?: string;
      };
      if (!optRes.ok || !opt.options || !opt.ceremonyToken) {
        setBusy(false);
        setError(codeMessage(opt.code, "errorPasskeyStart"));
        return;
      }
      const { startAuthentication } = await import("@simplewebauthn/browser");
      const assertion = await startAuthentication({
        // The options are identity-svc's generateAuthenticationOptions output,
        // relayed verbatim by the BFF — opaque JSON to this client.
        optionsJSON: opt.options as unknown as Parameters<
          typeof startAuthentication
        >[0]["optionsJSON"],
      });
      const res = await fetch("/api/auth/mfa/webauthn/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ceremonyToken: opt.ceremonyToken, response: assertion }),
      });
      const data = (await res.json().catch(() => ({}))) as { code?: string; next?: string };
      if (data.next) {
        router.push(data.next);
        return;
      }
      setBusy(false);
      setError(codeMessage(data.code, "errorPasskeyFailed"));
    } catch {
      // Cancelled prompt, no matching authenticator, or a transport error —
      // keep the operator on this screen with the recovery fallback offered.
      setBusy(false);
      setError(t("errorPasskeyIncomplete"));
    }
  }

  function masked(e: string) {
    const [u, d] = e.split("@");
    if (!d) return e;
    return `${u.slice(0, 2)}${"•".repeat(Math.max(1, u.length - 3))}${u.slice(-1)}@${d}`;
  }

  const Title = controlPlane ? "h1" : "h2";
  const heading = method === "webauthn" ? t("headingPasskey") : t("headingCode");
  const strongEmail = {
    email: email ? masked(email) : "",
    strong: (chunks: React.ReactNode) => (
      // A masked Latin-script address must not mirror under RTL.
      <strong className="text-slate-700" dir="ltr">
        {chunks}
      </strong>
    ),
  };
  const intro =
    method === "webauthn"
      ? t("introPasskey")
      : method === "totp"
        ? email
          ? t.rich("introTotpFor", strongEmail)
          : t("introTotp")
        : email
          ? t.rich("introEmailFor", strongEmail)
          : t("introEmail");

  return (
    <div>
      <div className={controlPlane ? styles.mfaTop : "contents"}>
        <button
          onClick={() => router.push("/login")}
          className="mb-3 inline-flex min-h-12 items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-700"
        >
          <ChevronLeft className="h-4 w-4 rtl:rotate-180" /> {t("back")}
        </button>
        <span aria-hidden="true" className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-aivo-primary/20 bg-aivo-primary/5 text-aivo-primary">
          {controlPlane && useRecovery ? <KeyRound size={24} /> : method === "webauthn" ? <Fingerprint className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
        </span>
      </div>
      <Title className="font-heading text-xl font-semibold text-ink">
        {controlPlane && useRecovery ? t("useRecovery") : heading}
      </Title>
      <p className="mt-1.5 text-sm leading-snug text-slate-500">
        {controlPlane && useRecovery ? t("recoveryNote") : intro}
      </p>

      {useRecovery ? (
        <>
          <div className="mt-6">
            <input
              ref={recoveryInput}
              data-testid="mfa-recovery-input"
              onKeyDown={(e) => {
                if (controlPlane && e.key === "Enter" && !e.nativeEvent.isComposing) void verifyRecovery();
              }}
              aria-label={t("useRecoveryButton")}
              type="text"
              autoComplete="one-time-code"
              spellCheck={false}
              disabled={busy || blocked}
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              placeholder="XXXX-XXXX-XXXX"
              dir="ltr"
              className="h-12 w-full rounded-xl border border-slate-200 px-4 font-mono text-base tracking-wider text-ink outline-none focus:border-aivo-primary"
            />
            {!controlPlane && <p className="mt-2 text-xs text-slate-500">{t("recoveryNote")}</p>}
          </div>
          <Button onClick={verifyRecovery} disabled={busy || blocked} className={controlPlane ? styles.primary : "mt-5 h-12 w-full"}>
            {busy ? t("verifying") : t("useRecoveryButton")}
          </Button>
        </>
      ) : method === "webauthn" ? (
        <div data-testid="mfa-passkey-button">
          <Button onClick={verifyPasskey} disabled={busy || blocked} className={controlPlane ? styles.primary : "mt-6 h-12 w-full"}>
            <Fingerprint className="me-2 h-5 w-5" />
            {busy ? t("passkeyWaiting") : t("passkeyContinue")}
          </Button>
        </div>
      ) : (
        <>
          <div
            className={controlPlane ? styles.otp : "mt-6"}
            onInputCapture={controlPlane ? () => setCode("") : undefined}
            onPasteCapture={controlPlane ? () => setCode("") : undefined}
          >
            <OtpInput
              disabled={busy || blocked}
              onComplete={(c) => {
                setCode(c);
                verifyOtp(c);
              }}
            />
          </div>
          <Button onClick={() => verifyOtp()} disabled={busy || blocked} className={controlPlane ? styles.primary : "mt-5 h-12 w-full"}>
            {busy ? t("verifying") : t("verify")}
          </Button>
        </>
      )}

      {error ? (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-sm font-semibold text-red-700">
          <AlertCircle className="mt-px h-4 w-4 shrink-0" /> {error}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3">
        {method === "email" && !useRecovery ? (
          <button
            disabled={busy || blocked || resending || resend > 0}
            onClick={resendMfaCode}
            className="min-h-12 text-start text-sm font-semibold text-slate-600 disabled:opacity-60"
          >
            {resend > 0 ? t("resendIn", { seconds: resend }) : t("resendPrompt")}
          </button>
        ) : (
          <span />
        )}
        <button
          data-testid="mfa-recovery-toggle"
          disabled={busy || blocked}
          onClick={() => {
            if (controlPlane) {
              setCode("");
              setRecoveryCode("");
            }
            setUseRecovery((v) => !v);
            setError(null);
          }}
          className="inline-flex min-h-12 items-center gap-1 text-start text-sm font-semibold text-slate-600 hover:text-slate-700"
        >
          <KeyRound className="h-3.5 w-3.5" />
          {useRecovery ? (method === "webauthn" ? t("backToPasskey") : t("backToCode")) : t("useRecovery")}
        </button>
      </div>
    </div>
  );
}
