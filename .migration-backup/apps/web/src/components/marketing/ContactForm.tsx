"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { FieldError, FormErrorBanner } from "@/components/states/FieldError";
import * as api from "@/lib/api";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INPUT =
  "h-[46px] w-full rounded-input border border-default bg-white px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2";

export function ContactForm() {
  const t = useTranslations("marketing.pages.contact");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [message, setMessage] = React.useState("");
  // Bot honeypot — humans never fill `hp`. The BFF accepts the request when set but never
  // forwards it to comms-svc, so spam never lands in contact_submissions.
  const [hp, setHp] = React.useState("");
  const [errors, setErrors] = React.useState({ name: false, email: false, message: false });
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);

  const clear = (k: keyof typeof errors) =>
    setErrors((p) => (p[k] ? { ...p, [k]: false } : p));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = {
      name: name.trim().length === 0,
      email: !EMAIL_RE.test(email.trim()),
      message: message.trim().length === 0,
    };
    setErrors(next);
    if (next.name || next.email || next.message) return;
    setBusy(true);
    setSubmitError(null);
    const res = await api.submitContactForm({
      name: name.trim(),
      email: email.trim(),
      message: message.trim(),
      source: "contact_page",
      hp,
    });
    setBusy(false);
    if (res.status === "success") {
      setSent(true);
      return;
    }
    setSubmitError(t("errSend"));
  };

  return (
    <div className="rounded-lg border border-default bg-white p-6">
      <div className="font-heading text-lg font-bold text-ink">{t("formTitle")}</div>
      <p className="mb-4 mt-1 text-sm text-muted-strong">{t("formSub")}</p>
      {sent ? (
        <div className="flex items-center gap-2 rounded-input border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm font-extrabold text-emerald-700">
          <Check className="size-5 shrink-0" strokeWidth={2.4} aria-hidden /> {t("sent")}
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <div>
            <label htmlFor="ct-name" className="mb-2 block text-sm font-semibold text-ink">{t("name")}</label>
            <input
              id="ct-name"
              value={name}
              onChange={(e) => { setName(e.target.value); clear("name"); }}
              placeholder={t("name")}
              aria-invalid={errors.name}
              disabled={busy}
              className={INPUT}
            />
            {errors.name && <FieldError>{t("errName")}</FieldError>}
          </div>
          <div>
            <label htmlFor="ct-email" className="mb-2 block text-sm font-semibold text-ink">{t("email")}</label>
            <input
              id="ct-email"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); clear("email"); }}
              placeholder={t("email")}
              aria-invalid={errors.email}
              disabled={busy}
              className={INPUT}
            />
            {errors.email && <FieldError>{t("errEmail")}</FieldError>}
          </div>
          <div>
            <label htmlFor="ct-message" className="mb-2 block text-sm font-semibold text-ink">{t("message")}</label>
            <textarea
              id="ct-message"
              rows={4}
              value={message}
              onChange={(e) => { setMessage(e.target.value); clear("message"); }}
              placeholder={t("message")}
              aria-invalid={errors.message}
              disabled={busy}
              className="w-full resize-y rounded-input border border-default bg-white px-3.5 py-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            />
            {errors.message && <FieldError>{t("errMessage")}</FieldError>}
          </div>
          {/* Honeypot — hidden from sighted users + screen readers; bots fill every input. */}
          <div aria-hidden className="hidden" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
            <label htmlFor="ct-hp">Leave blank</label>
            <input id="ct-hp" name="company_url" type="text" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} />
          </div>
          {submitError && <FormErrorBanner>{submitError}</FormErrorBanner>}
          <button
            type="submit"
            disabled={busy}
            aria-busy={busy}
            className="h-12 rounded-input bg-action font-heading text-base font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 focus-visible:ring-offset-2 disabled:opacity-70
          ">
            {busy ? t("sending") : t("send")}
          </button>
        </form>
      )}
    </div>
  );
}
