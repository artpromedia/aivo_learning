"use client";

import { useState } from "react";
import { Button } from "@/components/primitives";

export function MfaForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="code" className="block text-sm font-medium text-slate-700">
          Verification code
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          className="mt-1 w-full rounded-lg border border-plane-100 px-3 py-2 text-sm tracking-widest"
        />
      </div>
      {error ? <p className="text-sm text-internal">{error}</p> : null}
      <Button type="submit" disabled={busy}>
        {busy ? "Verifying…" : "Verify"}
      </Button>
    </form>
  );
}
