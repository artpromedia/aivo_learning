"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertCircle, Check, ArrowLeft } from "lucide-react";
import { PASSWORD_MIN_LENGTH, precheckPassword } from "@aivo/security/password-policy-shared";
import { Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { passwordPolicyMessage } from "@/lib/auth/passwordPolicyMessages";
import { PasswordInput } from "./PasswordInput";

export function ResetPasswordView({ token }: { token: string | null }) {
  const t = useTranslations("auth.reset");
  const tPolicy = useTranslations("auth.passwordPolicy");
  const router = useRouter();
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  if (!token) {
    return (
      <div className="text-center">
        <div className="mb-5 flex justify-center">
          <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[46px] w-auto" />
        </div>
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-amber-50">
          <AlertCircle className="size-7 text-amber-600" aria-hidden />
        </div>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{t("noToken")}</p>
        <Link href="/forgot-password" className="mt-5 inline-flex items-center gap-2 text-sm font-extrabold text-primary hover:underline">
          {t("back")}
        </Link>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Same policy the server enforces (minus the server-only breach/history
    // checks), so rejections here are specific and immediate. The token flow
    // doesn't know the user's role client-side; internal roles' longer
    // minimum comes back in the response's `minLength` and is rendered below.
    const pre = precheckPassword(pw, {});
    if (!pre.ok) { setErr(passwordPolicyMessage(tPolicy, pre.reasons, PASSWORD_MIN_LENGTH) ?? t("invalid")); return; }
    if (pw !== confirm) { setErr(t("mismatch")); return; }
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, newPassword: pw }),
      });
      const body = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; reasons?: string[]; minLength?: number }
        | null;
      if (!res.ok || !body || body.error) {
        const reasonText = passwordPolicyMessage(tPolicy, body?.reasons, body?.minLength ?? PASSWORD_MIN_LENGTH);
        setErr(reasonText ?? body?.error ?? t("invalid"));
        return;
      }
      setDone(true);
      setTimeout(() => router.push("/signin"), 1500);
    } catch {
      setErr(t("error"));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="text-center">
        <div className="mb-5 flex justify-center">
          <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[46px] w-auto" />
        </div>
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-teal-50">
          <Check className="size-7 text-teal-600" strokeWidth={2.4} aria-hidden />
        </div>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("successTitle")}</h1>
        <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{t("successBody")}</p>
        <Link
          href="/signin"
          className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-input bg-gradient-primary font-heading text-base font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("signinCta")}
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="mb-5 flex justify-center">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[46px] w-auto" />
      </div>
      <h1 className="text-center font-heading text-3xl font-bold text-ink">{t("title")}</h1>
      <p className="mb-6 mt-1.5 text-center text-[15px] leading-relaxed text-muted">{t("subtitle")}</p>
      <form onSubmit={submit}>
        <Label htmlFor="rp-pw">{t("password")}</Label>
        <PasswordInput id="rp-pw" name="newPassword" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        <p className="mt-1.5 text-[13px] text-muted-faint">{tPolicy("hint", { min: PASSWORD_MIN_LENGTH })}</p>
        <div className="h-3" />
        <Label htmlFor="rp-confirm">{t("confirm")}</Label>
        <PasswordInput id="rp-confirm" name="confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
        {err && (
          <p role="alert" className="mb-3 mt-3 rounded-input border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13.5px] font-bold text-red-700">{err}</p>
        )}
        <div className="h-4" />
        <Button type="submit" size="lg" shape="rounded" fullWidth loading={busy} disabled={busy || !pw || !confirm}>
          {t("submit")}
        </Button>
      </form>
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
