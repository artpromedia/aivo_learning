"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, KeyRound, Fingerprint, AlertCircle, ChevronLeft } from "lucide-react";
import { Button } from "@/components/primitives";
import { OtpInput } from "@/components/auth/OtpInput";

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
 */
export function MfaForm({
  email,
  method = "email",
  initialRecovery = false,
}: {
  email?: string;
  method?: MfaMethod;
  /** Open directly in recovery-code mode (also exercised by render tests). */
  initialRecovery?: boolean;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(initialRecovery);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resend, setResend] = useState(0);

  async function submitCode(value: string) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth/mfa", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: value }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; next?: string };
    if (data.next) {
      router.push(data.next);
      return;
    }
    setBusy(false);
    setError(data.error ?? "Verification failed.");
  }

  async function verifyOtp(c?: string) {
    const value = c ?? code;
    if (value.length < 6) {
      setError("Enter all six digits.");
      return;
    }
    await submitCode(value);
  }

  async function verifyRecovery() {
    const value = recoveryCode.trim();
    if (value.length < 8) {
      setError("Enter your full recovery code.");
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
        error?: string;
        options?: Record<string, unknown>;
        ceremonyToken?: string;
      };
      if (!optRes.ok || !opt.options || !opt.ceremonyToken) {
        setBusy(false);
        setError(opt.error ?? "Could not start passkey verification.");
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
      const data = (await res.json().catch(() => ({}))) as { error?: string; next?: string };
      if (data.next) {
        router.push(data.next);
        return;
      }
      setBusy(false);
      setError(data.error ?? "Passkey verification failed.");
    } catch {
      // Cancelled prompt, no matching authenticator, or a transport error —
      // keep the operator on this screen with the recovery fallback offered.
      setBusy(false);
      setError("Passkey verification was not completed. Try again, or use a recovery code.");
    }
  }

  function masked(e: string) {
    const [u, d] = e.split("@");
    if (!d) return e;
    return `${u.slice(0, 2)}${"•".repeat(Math.max(1, u.length - 3))}${u.slice(-1)}@${d}`;
  }

  const heading =
    method === "webauthn" ? "Verify with your passkey" : "Two-factor verification";
  const intro =
    method === "webauthn"
      ? "Confirm it's you with the passkey registered to this account."
      : method === "totp"
        ? "Enter the 6-digit code from your authenticator app"
        : "Enter the 6-digit code we emailed you";

  return (
    <div>
      <button
        onClick={() => router.push("/login")}
        className="mb-[18px] inline-flex items-center gap-1.5 text-[13px] font-bold text-slate-500 hover:text-slate-700"
      >
        <ChevronLeft className="h-4 w-4" /> Back
      </button>
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-aivo-primary/20 bg-aivo-primary/5 text-aivo-primary">
        {method === "webauthn" ? <Fingerprint className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
      </span>
      <h2 className="font-heading text-2xl font-semibold text-ink">{heading}</h2>
      <p className="mt-1.5 text-sm leading-snug text-slate-500">
        {intro}
        {method !== "webauthn" && email ? (
          <>
            {" "}
            for <strong className="text-slate-700">{masked(email)}</strong>
          </>
        ) : null}
        {method !== "webauthn" ? "." : null}
      </p>

      {useRecovery ? (
        <>
          <div className="mt-6">
            <input
              data-testid="mfa-recovery-input"
              type="text"
              autoComplete="one-time-code"
              spellCheck={false}
              disabled={busy}
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              placeholder="XXXX-XXXX-XXXX"
              className="h-12 w-full rounded-xl border border-slate-200 px-4 font-mono text-[15px] tracking-wider text-ink outline-none focus:border-aivo-primary"
            />
            <p className="mt-2 text-[12.5px] text-slate-400">
              Recovery codes are single-use. You received them when you set up two-factor
              authentication.
            </p>
          </div>
          <Button onClick={verifyRecovery} disabled={busy} className="mt-5 h-12 w-full">
            {busy ? "Verifying…" : "Use recovery code"}
          </Button>
        </>
      ) : method === "webauthn" ? (
        <div data-testid="mfa-passkey-button">
          <Button onClick={verifyPasskey} disabled={busy} className="mt-6 h-12 w-full">
            <Fingerprint className="mr-2 h-5 w-5" />
            {busy ? "Waiting for your passkey…" : "Continue with passkey"}
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-6">
            <OtpInput
              disabled={busy}
              onComplete={(c) => {
                setCode(c);
                verifyOtp(c);
              }}
            />
          </div>
          <Button onClick={() => verifyOtp()} disabled={busy} className="mt-5 h-12 w-full">
            {busy ? "Verifying…" : "Verify"}
          </Button>
        </>
      )}

      {error ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-[13px] font-semibold text-red-700">
          <AlertCircle className="mt-px h-4 w-4 shrink-0" /> {error}
        </div>
      ) : null}

      <div className="mt-[18px] flex items-center justify-between">
        {method === "email" && !useRecovery ? (
          <button
            disabled={resend > 0}
            onClick={async () => {
              await fetch("/api/auth/mfa/resend", { method: "POST" });
              setResend(30);
              const iv = setInterval(
                () =>
                  setResend((s) => {
                    if (s <= 1) {
                      clearInterval(iv);
                      return 0;
                    }
                    return s - 1;
                  }),
                1000,
              );
            }}
            className="text-[12.5px] font-semibold text-slate-400 disabled:opacity-60"
          >
            {resend > 0 ? `Resend code in ${resend}s` : "Didn't get a code? Resend"}
          </button>
        ) : (
          <span />
        )}
        <button
          data-testid="mfa-recovery-toggle"
          onClick={() => {
            setUseRecovery((v) => !v);
            setError(null);
          }}
          className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-slate-400 hover:text-slate-600"
        >
          <KeyRound className="h-3.5 w-3.5" />
          {useRecovery
            ? method === "webauthn"
              ? "Back to passkey"
              : "Back to code entry"
            : "Use a recovery code"}
        </button>
      </div>
    </div>
  );
}
