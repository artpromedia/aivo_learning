"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, AlertCircle, ChevronLeft } from "lucide-react";
import { Button } from "@/components/primitives";
import { OtpInput } from "@/components/auth/OtpInput";

/**
 * /login/mfa form. Posts to /api/auth/mfa { code }. On success sets the verified
 * session and returns { next } → /platform. Segmented OTP auto-advances + pastes.
 */
export function MfaForm({ email }: { email?: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resend, setResend] = useState(0);

  async function verify(c?: string) {
    const value = c ?? code;
    if (value.length < 6) { setError("Enter all six digits."); return; }
    setBusy(true); setError(null);
    const res = await fetch("/api/auth/mfa", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: value }) });
    const data = (await res.json().catch(() => ({}))) as { error?: string; next?: string };
    if (data.next) { router.push(data.next); return; }
    setBusy(false);
    setError(data.error ?? "Verification failed.");
  }

  function masked(e: string) {
    const [u, d] = e.split("@");
    if (!d) return e;
    return `${u.slice(0, 2)}${"•".repeat(Math.max(1, u.length - 3))}${u.slice(-1)}@${d}`;
  }

  return (
    <div>
      <button onClick={() => router.push("/login")} className="mb-[18px] inline-flex items-center gap-1.5 text-[13px] font-bold text-slate-500 hover:text-slate-700">
        <ChevronLeft className="h-4 w-4" /> Back
      </button>
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-aivo-primary/20 bg-aivo-primary/5 text-aivo-primary">
        <Lock className="h-6 w-6" />
      </span>
      <h2 className="font-heading text-2xl font-semibold text-ink">Two-factor verification</h2>
      <p className="mt-1.5 text-sm leading-snug text-slate-500">
        Enter the 6-digit code from your authenticator app{email ? <> for <strong className="text-slate-700">{masked(email)}</strong></> : null}.
      </p>

      <div className="mt-6">
        <OtpInput disabled={busy} onComplete={(c) => { setCode(c); verify(c); }} />
      </div>

      {error ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-[13px] font-semibold text-red-700">
          <AlertCircle className="mt-px h-4 w-4 shrink-0" /> {error}
        </div>
      ) : null}

      <Button onClick={() => verify()} disabled={busy} className="mt-5 h-12 w-full">{busy ? "Verifying…" : "Verify"}</Button>

      <div className="mt-[18px] flex items-center justify-between">
        <button
          disabled={resend > 0}
          onClick={async () => { await fetch("/api/auth/mfa/resend", { method: "POST" }); setResend(30); const iv = setInterval(() => setResend((s) => { if (s <= 1) { clearInterval(iv); return 0; } return s - 1; }), 1000); }}
          className="text-[12.5px] font-semibold text-slate-400 disabled:opacity-60"
        >
          {resend > 0 ? `Resend code in ${resend}s` : "Didn't get a code? Resend"}
        </button>
      </div>
    </div>
  );
}
