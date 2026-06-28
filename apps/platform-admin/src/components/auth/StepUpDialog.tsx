"use client";

import { useState } from "react";
import { ShieldCheck, Fingerprint, AlertTriangle } from "lucide-react";
import { startAuthentication } from "@simplewebauthn/browser";
import { Button } from "@/components/primitives";
import { OtpInput } from "@/components/auth/OtpInput";

/**
 * Step-up re-auth dialog. Triggered when a sensitive mutation returns
 * step_up_required (401). Obtains a fresh assertion via passkey (WebAuthn) or a
 * TOTP code, exchanges it at POST /api/auth/step-up { action }, and on success
 * retries the original action. The 5-minute grant is short-lived + audited.
 */
export function StepUpDialog({
  action,
  operator,
  onClose,
  onElevated,
}: {
  action: string;
  operator: { name: string; email: string; initials: string };
  onClose: () => void;
  onElevated: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function exchange(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth/step-up", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, ...body }),
    });
    if (res.ok) {
      onElevated();
      return;
    }
    setBusy(false);
    setError("Verification failed. Try again.");
  }

  // Passkey is a two-stage ceremony: ask the BFF for WebAuthn options, run
  // navigator.credentials.get in the browser, then send the assertion back.
  async function passkey() {
    setBusy(true);
    setError(null);
    try {
      const initRes = await fetch("/api/auth/step-up", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, method: "passkey", stage: "initiate" }),
      });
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
      const verifyRes = await fetch("/api/auth/step-up", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action,
          method: "passkey",
          stage: "verify",
          webauthnResponse: response,
          webauthnChallengeToken: init.webauthnChallengeToken,
          idChallengeToken: init.idChallengeToken,
        }),
      });
      if (verifyRes.ok) {
        onElevated();
        return;
      }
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
            Elevating access for: <strong>{action}</strong>. This grant expires in 5 minutes and is recorded in the audit log.
          </div>
        </div>

        <button onClick={passkey} disabled={busy} className="mt-[18px] flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-aivo-primary/30 bg-aivo-primary/5 text-[14.5px] font-bold text-aivo-primary-dark hover:bg-aivo-primary/10">
          <Fingerprint className="h-[19px] w-[19px]" /> Verify with passkey
        </button>

        <div className="my-4 flex items-center gap-3">
          <span className="h-px flex-1 bg-plane-200" />
          <span className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-slate-400">or code</span>
          <span className="h-px flex-1 bg-plane-200" />
        </div>

        <OtpInput disabled={busy} onComplete={(code) => exchange({ method: "totp", code })} />

        {error ? <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-[13px] font-semibold text-red-700">{error}</div> : null}

        <Button variant="ghost" onClick={onClose} className="mt-2.5 h-11 w-full">Cancel</Button>
      </div>
    </div>
  );
}
