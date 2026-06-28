"use client";

import { useState } from "react";
import { Button } from "@/components/primitives";

export function MfaForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);

  async function onResend() {
    setError(null);
    setResent(false);
    const res = await fetch("/api/auth/mfa/resend", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean };
    if (data.ok) setResent(true);
    else setError(data.error ?? "Could not resend code.");
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const code = new FormData(e.currentTarget).get("code");
    const res = await fetch("/api/auth/mfa", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; next?: string };
    if (data.next) {
      window.location.href = data.next;
      return;
    }
    setBusy(false);
    setError(data.error ?? "Verification failed.");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <label htmlFor="code" className="block text-sm font-semibold text-slate-700">
          Verification code
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          placeholder="123456"
          className="mt-1.5 w-full rounded-xl border border-plane-200 bg-white px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.5em] text-ink shadow-sm transition placeholder:text-slate-300 focus:border-aivo-primary focus:outline-none focus:ring-2 focus:ring-aivo-primary/30"
        />
      </div>
      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {resent ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-sm text-emerald-700">
          A new code has been sent.
        </div>
      ) : null}
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? "Verifying\u2026" : "Verify"}
      </Button>
      <button
        type="button"
        onClick={onResend}
        disabled={busy}
        className="w-full text-center text-xs font-semibold text-slate-500 transition hover:text-aivo-primary-dark disabled:opacity-50"
      >
        Didn&apos;t get a code? Resend
      </button>
    </form>
  );
}
