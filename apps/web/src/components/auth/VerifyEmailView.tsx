"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Mail, MailCheck, AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import { AivoLogo } from "@/components/brand/AivoLogo";

type Stage = "idle" | "verifying" | "success" | "error";

export function VerifyEmailView({ token, email, returnTo }: { token: string | null; email: string | null; returnTo?: string | null }) {
  const t = useTranslations("auth.verify");
  const [stage, setStage] = React.useState<Stage>(token ? "verifying" : "idle");
  const [errMsg, setErrMsg] = React.useState<string | null>(null);
  const [resending, setResending] = React.useState(false);
  const [resent, setResent] = React.useState(false);
  const [resendFailed, setResendFailed] = React.useState(false);

  React.useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/verify-email", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token }),
        });
        if (cancelled) return;
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          setErrMsg(body?.error ?? t("invalid"));
          setStage("error");
          return;
        }
        setStage("success");
      } catch {
        if (!cancelled) {
          setErrMsg(t("network"));
          setStage("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, t]);

  const resend = async () => {
    if (!email) return;
    setResending(true);
    setResendFailed(false);
    try {
      const res = await fetch("/api/bff/identity/api/auth/send-verification-email", {
        // proxied through identity-svc /api/auth/send-verification-email
        // (the BFF forwards the session token)
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      // This button used to report "Resent" unconditionally — a 401/503 from
      // the proxy or an email-provider outage looked like success while no
      // email existed anywhere. Only claim success when the request landed.
      if (!res.ok) {
        setResendFailed(true);
        return;
      }
      setResent(true);
    } catch {
      setResendFailed(true);
    } finally {
      setResending(false);
    }
  };

  const resendError = resendFailed ? (
    <p role="alert" className="mx-auto mt-3 max-w-sm rounded-input border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-700">
      {t("resendFailed")}
    </p>
  ) : null;

  return (
    <>
      <div className="mb-5 flex justify-center">
        <AivoLogo className="h-[46px] w-auto" />
      </div>

      {stage === "idle" && (
        <div className="text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-primary/10">
            <Mail className="size-7 text-primary" aria-hidden />
          </div>
          <h1 className="aivo-access-heading font-heading text-2xl font-bold text-ink">{t("checkInboxTitle")}</h1>
          <p className="aivo-access-lede mx-auto mt-2 max-w-sm break-words text-base leading-relaxed text-muted">
            {email ? t("checkInboxBodyWith", { email }) : t("checkInboxBody")}
          </p>
          {email && (
            <>
              <Button type="button" size="lg" shape="rounded" fullWidth className="aivo-access-primary mt-5" onClick={resend} disabled={resending || resent} loading={resending}>
                {resent ? t("resent") : t("resend")}
              </Button>
              {resendError}
            </>
          )}
        </div>
      )}

      {stage === "verifying" && (
        <div className="text-center" role="status">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-primary/10">
            <Mail className="size-7 motion-safe:animate-pulse text-primary" aria-hidden />
          </div>
          <h1 className="aivo-access-heading font-heading text-2xl font-bold text-ink">{t("verifyingTitle")}</h1>
          <p className="aivo-access-lede mx-auto mt-2 max-w-sm break-words text-base leading-relaxed text-muted">{t("verifyingBody")}</p>
        </div>
      )}

      {stage === "success" && (
        <div className="text-center" aria-live="polite">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-teal-50">
            <MailCheck className="size-7 text-teal-600" aria-hidden />
          </div>
          <h1 className="aivo-access-heading font-heading text-2xl font-bold text-ink">{t("successTitle")}</h1>
          <p className="aivo-access-lede mx-auto mt-2 max-w-sm break-words text-base leading-relaxed text-muted">{t("successBody")}</p>
          <Link
            href={returnTo ? `/signin?returnTo=${encodeURIComponent(returnTo)}` : "/signin"}
            className="aivo-access-primary mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-input bg-gradient-primary font-heading text-base font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("signinCta")}
          </Link>
        </div>
      )}

      {stage === "error" && (
        <div className="text-center" aria-live="assertive">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-red-50">
            <AlertCircle className="size-7 text-error" aria-hidden />
          </div>
          <h1 className="aivo-access-heading font-heading text-2xl font-bold text-ink">{t("errorTitle")}</h1>
          <p className="aivo-access-lede mx-auto mt-2 max-w-sm break-words text-base leading-relaxed text-muted">{errMsg ?? t("invalid")}</p>
          {email && (
            <>
              <Button type="button" size="lg" shape="rounded" fullWidth className="aivo-access-primary mt-5" onClick={resend} disabled={resending || resent} loading={resending}>
                {resent ? t("resent") : t("resend")}
              </Button>
              {resendError}
            </>
          )}
        </div>
      )}

      <div className="mt-5 flex justify-center">
        <Link
          href={returnTo ? `/signin?returnTo=${encodeURIComponent(returnTo)}` : "/signin"}
          className="aivo-access-back inline-flex min-h-[44px] items-center gap-2 text-sm font-extrabold text-primary hover:underline"
        >
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
          {t("back")}
        </Link>
      </div>
    </>
  );
}
