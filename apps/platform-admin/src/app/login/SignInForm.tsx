"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, Eye, EyeOff, AlertCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/primitives";
import { queryErrorKey, submitLogin } from "./login-response";
import styles from "./ControlLogin.module.css";

/**
 * Sign-in form. Posts to /api/auth/login via submitLogin, which resolves every
 * response shape (BFF envelope, edge HTML, malformed, network failure) to one
 * localized message key — never a server string. On success the API returns
 * { next } — usually /login/mfa. SSO is offered only when the server reports
 * its settings are complete (`ssoEnabled`).
 */
export function SignInForm({
  next,
  controlPlane = false,
  initialError,
  ssoEnabled = false,
  ssoOnly = false,
}: {
  next?: string;
  controlPlane?: boolean;
  initialError?: string;
  ssoEnabled?: boolean;
  ssoOnly?: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("auth.signIn");
  const tErrors = useTranslations("errors");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const initialKey = queryErrorKey(initialError);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(
    initialKey ? { message: initialKey === "notAuthorized" ? t("notAuthorized") : tErrors(initialKey) } : null,
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const outcome = await submitLogin({ email, password, next });
      if (outcome.kind === "navigate") {
        router.push(outcome.to);
        return;
      }
      setError({ message: tErrors(outcome.key), requestId: outcome.requestId });
    } catch {
      setError({ message: tErrors("unexpected") });
    } finally {
      setBusy(false);
    }
  }

  function sso() {
    if (!ssoEnabled) return;
    setBusy(true);
    window.location.href = `/api/auth/sso/start${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  }

  const Title = controlPlane ? "h1" : "h2";
  const advance = controlPlane && <ArrowRight size={19} className="rtl:rotate-180" aria-hidden="true" />;
  if (ssoOnly) {
    let problem = initialKey ? tErrors(initialKey) : null;
    if (!ssoEnabled || initialKey === "ssoUnavailable") problem = t("staffSsoUnavailable");
    else if (initialKey === "notAuthorized" || initialKey === "ssoNotAuthorized") problem = t("staffDenied");
    return (
      <div>
        <h1 className="font-heading text-xl font-semibold text-ink">{t("staffTitle")}</h1>
        <p className="mt-2 text-base text-slate-600">{t("staffSsoIntro")}</p>
        {problem && <p role="alert" className="mt-4 text-sm text-red-700">{problem}</p>}
        {ssoEnabled ? (
          <Button onClick={sso} disabled={busy} className={controlPlane ? styles.primary : "mt-5 min-h-12 w-full"}>
            {t("staffContinue")}{advance}
          </Button>
        ) : (
          <Button onClick={() => router.refresh()} className={controlPlane ? styles.primary : "mt-5 min-h-12 w-full"}>{t("staffRetry")}{advance}</Button>
        )}
      </div>
    );
  }

  const inputCls =
    "w-full min-h-12 rounded-xl border border-plane-200 bg-white px-3.5 text-base text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

  return (
    <div>
      <Title className="font-heading text-xl font-semibold text-ink">{t("title")}</Title>
      <p className="mt-1.5 text-sm text-slate-500">{t("subtitle")}</p>

      {ssoEnabled ? <button
        type="button"
        onClick={sso}
        disabled={busy || !ssoEnabled}
        aria-describedby={ssoEnabled ? undefined : "pa-sso-unconfigured"}
        data-testid="pa-sso-button"
        data-sso-enabled={ssoEnabled ? "true" : "false"}
        className={controlPlane ? styles.primary : "mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-action text-sm font-bold text-action-fg transition hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-60"}
      >
        <ShieldCheck className="h-[19px] w-[19px]" aria-hidden="true" />
        {t("sso")}
      </button> : null}
      {ssoEnabled ? null : (
        <p id="pa-sso-unconfigured" data-testid="pa-sso-unconfigured" className="mt-2 text-xs text-slate-500">
          {t("ssoNotConfigured")}
        </p>
      )}

      {ssoEnabled ? <div className="my-[18px] flex items-center gap-3">
        <span className="h-px flex-1 bg-plane-200" />
        <span className="text-xs font-bold text-slate-500">{t("orEmail")}</span>
        <span className="h-px flex-1 bg-plane-200" />
      </div> : null}

      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <fieldset disabled={busy} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold text-slate-700">{t("emailLabel")}</span>
            <input type="email" dir={controlPlane ? "ltr" : undefined} autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("emailPlaceholder")} className={inputCls} />
          </label>
          <div>
            <label htmlFor="pa-password" className="mb-1.5 block text-sm font-bold text-slate-700">{t("passwordLabel")}</label>
            <div className="relative">
              <input id="pa-password" type={showPw ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls + " pe-14"} />
              <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={t("togglePassword")} aria-pressed={showPw} className="absolute end-0 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center text-slate-500">
                {showPw ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
              </button>
            </div>
          </div>

          {error ? (
            <div role="alert" data-testid="pa-login-error" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-sm font-semibold text-red-700">
              <AlertCircle className="mt-px h-4 w-4 shrink-0" />
              <div>
                <p>{error.message}</p>
                {error.requestId ? (
                  <p data-testid="pa-login-error-ref" className="mt-1 font-mono text-xs font-normal text-red-700 select-all">
                    {tErrors("reference", { requestId: error.requestId })}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={busy}
            variant={ssoEnabled ? "secondary" : "primary"}
            className={controlPlane ? (ssoEnabled ? styles.secondary : styles.primary) : "h-12 w-full"}
          >
            {busy ? t("submitting") : t("submit")}{advance}
          </Button>
        </fieldset>
      </form>

      <p className={controlPlane ? styles.legal : "mt-[18px] text-xs leading-relaxed text-slate-500"}>
        {t("legal")}
      </p>
    </div>
  );
}
