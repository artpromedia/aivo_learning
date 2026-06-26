"use client";

import { useState } from "react";
import { Button } from "@/components/primitives";

/**
 * Internal login form (§9). Deliberately austere: no marketing nav, no plan or
 * signup CTAs, no role picker that reveals customer roles, no self-service
 * registration. Just an authorized-identity sign-in.
 */
export function PlatformLoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    if (res.redirected) {
      window.location.href = res.url;
      return;
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string; next?: string };
    if (data.next) {
      window.location.href = data.next;
      return;
    }
    setBusy(false);
    setError(data.error ?? "Sign-in failed.");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-slate-700">
          Work email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          className="mt-1 w-full rounded-lg border border-plane-100 px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-medium text-slate-700">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1 w-full rounded-lg border border-plane-100 px-3 py-2 text-sm"
        />
      </div>
      {error ? <p className="text-sm text-internal">{error}</p> : null}
      <Button type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
      <p className="text-xs text-slate-400">
        Access is restricted to authorized AIVO platform staff and is monitored. This system is for
        internal use only.
      </p>
    </form>
  );
}
