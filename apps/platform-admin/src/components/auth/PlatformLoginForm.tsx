"use client";

import { useState } from "react";
import { Button } from "@/components/primitives";

/**
 * Internal login form (\u00a79). Aligned with the AIVO Design System: rounded
 * inputs with the AIVO purple focus ring, primary purple submit. No marketing
 * nav, no plan or signup CTAs, no role picker that reveals customer roles,
 * no self-service registration \u2014 just an authorized-identity sign-in.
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

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-plane-200 bg-white px-3.5 py-2.5 text-sm text-ink shadow-sm transition placeholder:text-slate-400 focus:border-aivo-primary focus:outline-none focus:ring-2 focus:ring-aivo-primary/30";

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <label htmlFor="email" className="block text-sm font-semibold text-slate-700">
          Work email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          placeholder="you@aivolearning.com"
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-semibold text-slate-700">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </div>
      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? "Signing in\u2026" : "Sign in"}
      </Button>
      <p className="text-xs leading-relaxed text-slate-500">
        Access is restricted to authorized AIVO platform staff and is monitored. This system is for
        internal use only.
      </p>
    </form>
  );
}
