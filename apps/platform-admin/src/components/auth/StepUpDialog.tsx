"use client";

import { useState } from "react";
import { ShieldCheck, Fingerprint, AlertTriangle, KeyRound, Mail, LifeBuoy } from "lucide-react";
import { startAuthentication } from "@simplewebauthn/browser";
import type { HighRiskOperationKey } from "@aivo/security/platform";
import { Button } from "@/components/primitives";
import { OtpInput } from "@/components/auth/OtpInput";

/**
 * Step-up re-auth dialog (round 10 contract). Triggered when a sensitive
 * mutation returns step_up_required. Obtains a fresh assertion via passkey
 * (WebAuthn), an authenticator/email code, or a recovery code, exchanges it at
 * POST /api/auth/step-up { action: <operation> }, and hands the EXACT
 * identity-issued grant to `onElevated(token)` — the caller retries the
 * original mutation with that token explicitly. The 5-minute grant is
 * single-use (jti-consumed downstream) and audited.
 *
 * Honest-factor UX: code flows are two-stage. Initiation reports the factor
 * identity-svc ACTUALLY issued (it may downgrade a TOTP request to the
 * strongest enrolled factor), the email flow shows the masked destination and
 * offers resend (a fresh challenge + code), and recovery codes have a real
 * text input — the dialog never pretends a code went somewhere it didn't.
 */

type CodePhase = {
  kind: "totp" | "email" | "recovery";
  /** identity-svc's challenge for THIS attempt; replaced on resend. */
  challengeToken: string;
  /** Factor identity-svc actually issued (recovery rides a totp/email challenge). */
  issuedFactor: "totp" | "email";
  /** Masked destination for email challenges ("o***@e***.com"). */
  sentTo?: string;
};

export function StepUpDialog({
  operation,
  actionLabel,
  operator,
  onClose,
  onElevated,
}: {
  /** Registered high-risk operation key — what the exchange resolves to a scope. */
  operation: HighRiskOperationKey;
  /** Human-readable description shown to the operator. Never sent to the API. */
  actionLabel: string;
  operator: { name: string; email: string; initials: string };
  onClose: () => void;
  /** Receives the EXACT single-use step-up grant identity-svc returned. */
  onElevated: (stepUpToken: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<CodePhase | null>(null);
  const [recoveryCode, setRecoveryCode] = useState("");

  async function post(body: Record<string, unknown>): Promise<Response> {
    return fetch("/api/auth/step-up", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: operation, ...body }),
    });
  }

  /** Parse the exchange's grant response; hands the exact token to the caller. */
  async function elevateFrom(res: Response): Promise<boolean> {
    const json = (await res.json().catch(() => null)) as { token?: unknown } | null;
    if (typeof json?.token === "string" && json.token) {
      onElevated(json.token);
      return true;
    }
    // Fail closed: without the identity-issued grant the retried mutation
    // cannot carry a token — a 200 with no token is a defect, not success.
    return false;
  }

  /**
   * Start a code challenge. Requests `factor`, but proceeds with whatever
   * factor identity-svc ACTUALLY issued: a TOTP request from an account with
   * no authenticator comes back as the strongest enrolled factor, and
   * pretending otherwise sends the operator's code to the wrong verifier.
   * For recovery, any totp/email challenge works (verify accepts
   * recoveryCode on either); we try TOTP first (no email side effect), then
   * fall back to email.
   */
  async function startCode(kind: "totp" | "email" | "recovery") {
    setBusy(true);
    setError(null);
    try {
      const requested = kind === "email" ? "email" : "totp";
      let res = await post({ method: "code", stage: "initiate", factor: requested });
      let init = (await res.json().catch(() => ({}))) as {
        factor?: string;
        challengeToken?: string;
        sentTo?: string;
      };
      // Recovery needs a totp/email challenge; if the account's strongest
      // factor is a passkey the TOTP request comes back webauthn — fall back
      // to an email challenge, which every account can receive.
      if (res.ok && kind === "recovery" && init.factor === "webauthn") {
        res = await post({ method: "code", stage: "initiate", factor: "email" });
        init = (await res.json().catch(() => ({}))) as typeof init;
      }
      if (!res.ok || !init.challengeToken || (init.factor !== "totp" && init.factor !== "email")) {
        setBusy(false);
        setError(
          init.factor === "webauthn"
            ? "This account verifies with a passkey — use the passkey button above."
            : "Couldn't start the verification challenge. Try again.",
        );
        return;
      }
      if (kind !== "recovery" && init.factor !== requested) {
        // Honest factor: identity-svc issued something other than what the
        // operator picked (e.g. no authenticator enrolled → email). Show the
        // ACTUAL factor's input rather than mislabeling it.
        setError(
          init.factor === "email"
            ? "No authenticator app is enrolled — a code was emailed instead."
            : null,
        );
      }
      setPhase({
        kind,
        challengeToken: init.challengeToken,
        issuedFactor: init.factor,
        ...(init.sentTo ? { sentTo: init.sentTo } : {}),
      });
      setBusy(false);
    } catch {
      setBusy(false);
      setError("Couldn't start the verification challenge. Try again.");
    }
  }

  /** Submit a code against the ACTUAL issued factor (or as a recovery code). */
  async function verifyCode(code: string) {
    if (!phase) return;
    setBusy(true);
    setError(null);
    try {
      const res = await post({
        method: "code",
        stage: "verify",
        challengeToken: phase.challengeToken,
        kind: phase.kind === "recovery" ? "recovery" : phase.issuedFactor,
        code,
      });
      if (res.ok && (await elevateFrom(res))) return;
      setBusy(false);
      setError("Verification failed. Try again.");
    } catch {
      setBusy(false);
      setError("Verification failed. Try again.");
    }
  }

  // Passkey is a two-stage ceremony: ask the BFF for WebAuthn options, run
  // navigator.credentials.get in the browser, then send the assertion back.
  async function passkey() {
    setBusy(true);
    setError(null);
    try {
      const initRes = await post({ method: "passkey", stage: "initiate" });
      if (!initRes.ok) {
        setBusy(false);
        const json = (await initRes.json().catch(() => null)) as { error?: string } | null;
        setError(
          json?.error === "passkey_not_available"
            ? "No passkey enrolled for this account — use a code below."
            : "Couldn't start the passkey challenge.",
        );
        return;
      }
      const init = (await initRes.json()) as {
        options: Parameters<typeof startAuthentication>[0]["optionsJSON"];
        webauthnChallengeToken: string;
        idChallengeToken: string;
      };
      const response = await startAuthentication({ optionsJSON: init.options });
      const verifyRes = await post({
        method: "passkey",
        stage: "verify",
        webauthnResponse: response,
        webauthnChallengeToken: init.webauthnChallengeToken,
        idChallengeToken: init.idChallengeToken,
      });
      if (verifyRes.ok && (await elevateFrom(verifyRes))) return;
      setBusy(false);
      setError("Passkey verification failed. Try again.");
    } catch (err) {
      setBusy(false);
      const name = (err as { name?: string } | null)?.name;
      if (name === "NotAllowedError") {
        setError("Passkey prompt was cancelled.");
      } else if (name === "InvalidStateError") {
        setError("This passkey is not registered with your account.");
      } else {
        setError("Passkey verification failed. Try again.");
      }
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="w-[min(440px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
          <ShieldCheck className="h-6 w-6" />
        </span>
        <h2 className="font-heading text-2xl font-semibold text-ink">Confirm it&apos;s you</h2>
        <p className="mt-1.5 text-sm leading-snug text-slate-500">This is a sensitive action and needs a fresh step-up assertion.</p>

        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-plane-100 bg-plane-50 px-[15px] py-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-aivo-primary-light to-aivo-primary text-[14px] font-extrabold text-white">{operator.initials}</span>
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-bold text-ink">{operator.name}</div>
            <div className="text-[12px] text-slate-400">{operator.email}</div>
          </div>
          <span className="rounded-full border border-aivo-primary/30 bg-aivo-primary/5 px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.04em] text-aivo-primary-dark">SIGNED IN</span>
        </div>

        <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3">
          <AlertTriangle className="mt-px h-4 w-4 shrink-0 text-amber-700" />
          <div className="text-[12.5px] leading-snug text-amber-800">
            Elevating access for: <strong>{actionLabel}</strong>. This grant expires in 5 minutes and is recorded in the audit log.
          </div>
        </div>

        {phase === null ? (
          <>
            <button onClick={passkey} disabled={busy} className="mt-[18px] flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-aivo-primary/30 bg-aivo-primary/5 text-[14.5px] font-bold text-aivo-primary-dark hover:bg-aivo-primary/10">
              <Fingerprint className="h-[19px] w-[19px]" /> Verify with passkey
            </button>

            <div className="my-4 flex items-center gap-3">
              <span className="h-px flex-1 bg-plane-200" />
              <span className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-slate-400">or code</span>
              <span className="h-px flex-1 bg-plane-200" />
            </div>

            <div className="flex flex-col gap-2">
              <button onClick={() => void startCode("totp")} disabled={busy} className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-plane-200 text-[13.5px] font-bold text-slate-700 hover:bg-plane-50">
                <KeyRound className="h-4 w-4" /> Authenticator app code
              </button>
              <button onClick={() => void startCode("email")} disabled={busy} className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-plane-200 text-[13.5px] font-bold text-slate-700 hover:bg-plane-50">
                <Mail className="h-4 w-4" /> Email me a code
              </button>
              <button onClick={() => void startCode("recovery")} disabled={busy} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-[12.5px] font-bold text-slate-500 hover:text-slate-700">
                <LifeBuoy className="h-3.5 w-3.5" /> Use a recovery code
              </button>
            </div>
          </>
        ) : phase.kind === "recovery" ? (
          <div className="mt-[18px] flex flex-col gap-2.5">
            <p className="text-[13px] leading-snug text-slate-600">
              Enter one of your single-use recovery codes. The code is consumed on use.
            </p>
            <input
              type="text"
              autoComplete="one-time-code"
              spellCheck={false}
              value={recoveryCode}
              disabled={busy}
              onChange={(e) => setRecoveryCode(e.target.value)}
              placeholder="e.g. F3K9-Q7ZP-XW24"
              aria-label="Recovery code"
              className="h-12 w-full rounded-xl border border-plane-200 px-3.5 font-mono text-[14px] tracking-[0.06em] text-ink outline-none focus:border-aivo-primary"
            />
            <Button
              disabled={busy || recoveryCode.trim().length < 6}
              onClick={() => void verifyCode(recoveryCode.trim())}
              className="h-11 w-full"
            >
              Verify recovery code
            </Button>
            <button onClick={() => { setPhase(null); setRecoveryCode(""); setError(null); }} disabled={busy} className="text-[12.5px] font-bold text-slate-500 hover:text-slate-700">
              Back to other methods
            </button>
          </div>
        ) : (
          <div className="mt-[18px] flex flex-col gap-2.5">
            <p className="text-[13px] leading-snug text-slate-600">
              {phase.issuedFactor === "email" ? (
                <>A 6-digit code was sent to <strong>{phase.sentTo ?? "your email"}</strong>.</>
              ) : (
                <>Enter the 6-digit code from your authenticator app.</>
              )}
            </p>
            <OtpInput disabled={busy} onComplete={(code) => void verifyCode(code)} />
            {phase.issuedFactor === "email" ? (
              <button
                onClick={() => void startCode(phase.kind)}
                disabled={busy}
                className="self-start text-[12.5px] font-bold text-aivo-primary-dark hover:underline"
              >
                Resend code
              </button>
            ) : null}
            <button onClick={() => { setPhase(null); setError(null); }} disabled={busy} className="self-start text-[12.5px] font-bold text-slate-500 hover:text-slate-700">
              Back to other methods
            </button>
          </div>
        )}

        {error ? <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-[13px] font-semibold text-red-700">{error}</div> : null}

        <Button variant="ghost" onClick={onClose} className="mt-2.5 h-11 w-full">Cancel</Button>
      </div>
    </div>
  );
}
