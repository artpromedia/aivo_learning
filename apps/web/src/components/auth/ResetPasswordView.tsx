"use client";

import * as React from "react";
import { AccessStep } from "./AccessStep";
import { recoveryConfirmed } from "./recoveryReceipt";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertCircle, Check, ArrowLeft } from "lucide-react";
import { PASSWORD_MIN_LENGTH, precheckPassword } from "@aivo/security/password-policy-shared";
import { Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { passwordPolicyMessage } from "@/lib/auth/passwordPolicyMessages";
import { PasswordInput } from "./PasswordInput";
import { AivoLogo } from "@/components/brand/AivoLogo";

type ResetProps = { token: string | null; oneProduct?: boolean };

export function ResetPasswordView({ token, oneProduct }: ResetProps) {
  return <ResetForm key={token} token={token} oneProduct={oneProduct} />;
}

function ResetForm({ token, oneProduct = false }: ResetProps) {
  const t = useTranslations("auth.reset");
  const access = useTranslations("auth.access");
  const tPolicy = useTranslations("auth.passwordPolicy");
  const router = useRouter();
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const pending = React.useRef(false);
  React.useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => router.push("/signin"), 1500);
    return () => clearTimeout(timer);
  }, [done, router]);

  const logo = !oneProduct && (
    <div className="mb-5 flex justify-center">
      <AivoLogo className="h-[46px] w-auto" />
    </div>
  );

  if (!token) {
    return (
      <div className="text-center">
        {logo}
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-amber-50">
          <AlertCircle className="size-7 text-amber-600" aria-hidden />
        </div>
        <h1 className="aivo-access-heading font-heading text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted">{t("noToken")}</p>
        <Link href="/forgot-password" className="aivo-access-back mt-5 inline-flex min-h-[44px] items-center gap-2 text-sm font-extrabold text-primary hover:underline">
          {t("back")}
        </Link>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending.current) return;
    // Same policy the server enforces (minus the server-only breach/history
    // checks), so rejections here are specific and immediate. The token flow
    // doesn't know the user's role client-side; internal roles' longer
    // minimum comes back in the response's `minLength` and is rendered below.
    const pre = precheckPassword(pw, {});
    if (!pre.ok) { setErr(passwordPolicyMessage(tPolicy, pre.reasons, PASSWORD_MIN_LENGTH) ?? t("invalid")); return; }
    if (pw !== confirm) { setErr(t("mismatch")); return; }
    pending.current = true;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, newPassword: pw }),
      });
      const body = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: unknown; reasons?: string[]; minLength?: number }
        | null;
      if (!res.ok || !recoveryConfirmed(body)) {
        const reasonText = passwordPolicyMessage(tPolicy, body?.reasons, body?.minLength ?? PASSWORD_MIN_LENGTH);
        const message = typeof body?.error === "string" ? body.error : null;
        setErr(reasonText ?? (res.status >= 500 ? t("error") : message || t("invalid")));
        return;
      }
      setPw("");
      setConfirm("");
      setDone(true);
    } catch {
      setErr(t("error"));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="text-center">
        {logo}
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-teal-50">
          <Check className="size-7 text-teal-600" strokeWidth={2.4} aria-hidden />
        </div>
        <h1 className="aivo-access-heading font-heading text-2xl font-bold text-ink">{t("successTitle")}</h1>
        <p role="status" className="aivo-access-lede mx-auto mt-2 max-w-sm">{t("successBody")}</p>
        <Link
          href="/signin"
          className="aivo-access-primary mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-input bg-primary px-4 py-3 font-heading text-base font-semibold text-white"
        >
          {t("signinCta")}
        </Link>
      </div>
    );
  }

  const form = (
    <>
      {logo}
      <h1 className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">{t("title")}</h1>
      <p className="aivo-access-lede mb-6 mt-1.5 text-center text-base leading-relaxed text-muted">{t("subtitle")}</p>
      <form onSubmit={submit} aria-busy={busy}>
        <Label htmlFor="rp-pw">{t("password")}</Label>
        <PasswordInput
          id="rp-pw"
          name="newPassword"
          autoComplete="new-password"
          containerClassName="aivo-access-field"
          showLabel={access("showPassword")}
          hideLabel={access("hidePassword")}
          aria-describedby={err ? "rp-hint rp-error" : "rp-hint"}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />
        <p id="rp-hint" className="mt-1.5 text-sm text-muted">{tPolicy("hint", { min: PASSWORD_MIN_LENGTH })}</p>
        <div className="h-3" />
        <Label htmlFor="rp-confirm">{t("confirm")}</Label>
        <PasswordInput
          id="rp-confirm"
          name="confirm"
          autoComplete="new-password"
          containerClassName="aivo-access-field"
          showLabel={access("showPassword")}
          hideLabel={access("hidePassword")}
          aria-describedby={err ? "rp-error" : undefined}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {err && (
          <p role="alert" id="rp-error" className="aivo-access-alert my-3">{err}</p>
        )}
        <div className="h-4" />
        <Button className="aivo-access-primary" type="submit" size="lg" shape="rounded" fullWidth loading={busy} disabled={busy || !pw || !confirm}>
          {t("submit")}
        </Button>
      </form>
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
  return oneProduct ? <AccessStep step="recovery">{form}</AccessStep> : form;
}
