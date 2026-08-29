"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, AlertCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/primitives";

/**
 * Stable error codes the login BFF answers with (src/app/api/auth/login) —
 * identifiers, never prose: the client maps a code to a sentence from its own
 * `errors` catalog, so the message follows the operator's language.
 */
const LOGIN_ERROR_KEYS: Record<string, "fieldsRequired" | "notAuthorized" | "invalidCredentials" | "unavailable"> = {
  FIELDS_REQUIRED: "fieldsRequired",
  ROLE_NOT_AUTHORIZED: "notAuthorized",
  INVALID_CREDENTIALS: "invalidCredentials",
  UNAVAILABLE: "unavailable",
};

/**
 * Sign-in form. Posts to /api/auth/login. Primary path is AIVO SSO; email/
 * password is the fallback. On success the API returns { next } — usually
 * /login/mfa.
 */
export function SignInForm({ next, initialError }: { next?: string; initialError?: string }) {
  const router = useRouter();
  const t = useTranslations("auth.signIn");
  const tErrors = useTranslations("errors");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError === "unauthorized" ? t("notAuthorized") : null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, next }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; next?: string };
    if (data.next) { router.push(data.next); return; }
    setBusy(false);
    const key = data.error ? LOGIN_ERROR_KEYS[data.error] : undefined;
    setError(key ? tErrors(key) : tErrors("signInFailed"));
  }

  function sso() {
    setBusy(true);
    window.location.href = `/api/auth/sso/start${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  }

  const inputCls =
    "w-full h-[46px] rounded-xl border border-plane-200 bg-white px-3.5 text-[14.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

  return (
    <div>
      <h2 className="font-heading text-[26px] font-semibold text-ink">{t("title")}</h2>
      <p className="mt-1.5 text-sm text-slate-500">{t("subtitle")}</p>

      <button onClick={sso} disabled={busy} className="mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-plane-200 bg-white text-[14.5px] font-bold text-ink transition hover:border-plane-300 hover:bg-plane-50">
        <ShieldCheck className="h-[19px] w-[19px] text-aivo-primary" />
        {t("sso")}
      </button>

      <div className="my-[18px] flex items-center gap-3">
        <span className="h-px flex-1 bg-plane-200" />
        <span className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-slate-400">{t("orEmail")}</span>
        <span className="h-px flex-1 bg-plane-200" />
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-bold text-slate-700">{t("emailLabel")}</span>
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("emailPlaceholder")} className={inputCls} />
        </label>
        <label className="block">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[13px] font-bold text-slate-700">{t("passwordLabel")}</span>
          </div>
          <div className="relative">
            <input type={showPw ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
            <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={t("togglePassword")} className="absolute end-1.5 top-1/2 flex h-[34px] w-[34px] -translate-y-1/2 items-center justify-center text-slate-400">
              {showPw ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </label>

        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-[13px] font-semibold text-red-700">
            <AlertCircle className="mt-px h-4 w-4 shrink-0" />
            {error}
          </div>
        ) : null}

        <Button type="submit" disabled={busy} className="h-12 w-full">{busy ? t("submitting") : t("submit")}</Button>
      </form>

      <p className="mt-[18px] text-[11.5px] leading-relaxed text-slate-400">
        {t("legal")}
      </p>
    </div>
  );
}
