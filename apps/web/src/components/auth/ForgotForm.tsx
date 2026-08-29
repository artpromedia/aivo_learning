"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Mail, MailCheck, ArrowLeft } from "lucide-react";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";

export function ForgotForm() {
  const t = useTranslations("auth.forgot");
  const tEmail = useTranslations("auth.email");
  const [email, setEmail] = React.useState("");
  const [sent, setSent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      if (!res.ok) {
        setErr(t("error"));
        return;
      }
      setSent(true);
    } catch {
      setErr(t("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="mb-5 flex justify-center">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[46px] w-auto" />
      </div>

      {sent ? (
        <div className="text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-teal-50">
            <MailCheck className="size-7 text-teal-600" aria-hidden />
          </div>
          <h1 className="font-heading text-2xl font-bold text-ink">{t("sentTitle")}</h1>
          <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{t("sentBody")}</p>
        </div>
      ) : (
        <>
          <h1 className="text-center font-heading text-3xl font-bold text-ink">{t("title")}</h1>
          <p className="mb-6 mt-1.5 text-center text-[15px] leading-relaxed text-muted">
            {t("subtitle")}
          </p>
          <form onSubmit={submit}>
            <Label htmlFor="fp-email">{t("email")}</Label>
            <Input
              id="fp-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tEmail("placeholder")}
              leftIcon={<Mail className="size-[18px]" aria-hidden />}
            />
            <p className="mb-5 mt-1.5 text-[13px] text-muted-faint">{t("emailHelp")}</p>
            {err && (
              <p role="alert" className="mb-3 rounded-input border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13.5px] font-bold text-red-700">{err}</p>
            )}
            <Button type="submit" size="lg" shape="rounded" fullWidth disabled={busy || !email.trim()} loading={busy}>
              {t("send")}
            </Button>
          </form>
        </>
      )}

      <div className="mt-5 flex justify-center">
        <Link
          href="/signin"
          className="inline-flex items-center gap-2 text-sm font-extrabold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t("back")}
        </Link>
      </div>
    </>
  );
}
