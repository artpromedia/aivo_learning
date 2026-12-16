"use client";

import * as React from "react";
import { AccessStep } from "./AccessStep";
import { recoveryConfirmed } from "./recoveryReceipt";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Mail, MailCheck, ArrowLeft } from "lucide-react";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { AivoLogo } from "@/components/brand/AivoLogo";

export function ForgotForm({ oneProduct = false }: { oneProduct?: boolean } = {}) {
  const t = useTranslations("auth.forgot");
  const tEmail = useTranslations("auth.email");
  const [email, setEmail] = React.useState("");
  const [sent, setSent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const pending = React.useRef(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || pending.current) return;
    pending.current = true;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      if (!res.ok || !recoveryConfirmed(await res.json().catch(() => null))) {
        setErr(t("error"));
        return;
      }
      setSent(true);
    } catch {
      setErr(t("error"));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const form = (
    <>
      {!oneProduct && (
        <div className="mb-5 flex justify-center">
          <AivoLogo className="h-[46px] w-auto" />
        </div>
      )}

      {sent ? (
        <div className="text-center" role="status">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-teal-50">
            <MailCheck className="size-7 text-teal-600" aria-hidden />
          </div>
          <h1 className="aivo-access-heading font-heading text-2xl font-bold text-ink">{t("sentTitle")}</h1>
          <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted">{t("sentBody")}</p>
        </div>
      ) : (
        <>
          <h1 className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">{t("title")}</h1>
          <p className="aivo-access-lede mb-6 mt-1.5 text-center text-base leading-relaxed text-muted">
            {t("subtitle")}
          </p>
          <form onSubmit={submit} aria-busy={busy}>
            <Label htmlFor="fp-email">{t("email")}</Label>
            <Input
              id="fp-email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              dir="ltr"
              containerClassName="aivo-access-field"
              aria-describedby={err ? "fp-help fp-error" : "fp-help"}
              disabled={busy}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tEmail("placeholder")}
              leftIcon={<Mail className="size-[18px]" aria-hidden />}
            />
            <p id="fp-help" className="mb-5 mt-1.5 text-sm text-muted">{t("emailHelp")}</p>
            {err && (
              <p id="fp-error" role="alert" className="aivo-access-alert mb-3">{err}</p>
            )}
            <Button className="aivo-access-primary" type="submit" size="lg" shape="rounded" fullWidth disabled={busy || !email.trim()} loading={busy}>
              {t("send")}
            </Button>
          </form>
        </>
      )}

      <div className="mt-5 flex justify-center">
        <Link
          href="/signin"
          className="aivo-access-back inline-flex min-h-[44px] items-center gap-2 text-sm font-extrabold text-primary hover:underline"
        >
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
          {t("back")}
        </Link>
      </div>
    </>
  );
  return oneProduct && !sent ? <AccessStep step="recovery">{form}</AccessStep> : form;
}
