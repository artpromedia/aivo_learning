"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { FieldError } from "@/components/states/FieldError";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INPUT =
  "h-[46px] w-full rounded-input border border-[#E2DBF0] bg-white px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary";

export function ContactForm() {
  const t = useTranslations("marketing.pages.contact");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [errors, setErrors] = React.useState({ name: false, email: false, message: false });
  const [sent, setSent] = React.useState(false);

  const clear = (k: keyof typeof errors) =>
    setErrors((p) => (p[k] ? { ...p, [k]: false } : p));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = {
      name: name.trim().length === 0,
      email: !EMAIL_RE.test(email.trim()),
      message: message.trim().length === 0,
    };
    setErrors(next);
    if (next.name || next.email || next.message) return;
    setSent(true);
  };

  return (
    <div className="rounded-[18px] border border-[#EFEAF8] bg-white p-6">
      <div className="font-heading text-[19px] font-bold text-[#1C1733]">{t("formTitle")}</div>
      <p className="mb-4 mt-1 text-sm text-[#8A82A0]">{t("formSub")}</p>
      {sent ? (
        <div className="flex items-center gap-2 rounded-input border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-[14px] font-extrabold text-emerald-700">
          <Check className="size-5 shrink-0" strokeWidth={2.4} aria-hidden /> {t("sent")}
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <div>
            <label htmlFor="ct-name" className="sr-only">{t("name")}</label>
            <input
              id="ct-name"
              value={name}
              onChange={(e) => { setName(e.target.value); clear("name"); }}
              placeholder={t("name")}
              aria-invalid={errors.name}
              className={INPUT}
            />
            {errors.name && <FieldError>{t("errName")}</FieldError>}
          </div>
          <div>
            <label htmlFor="ct-email" className="sr-only">{t("email")}</label>
            <input
              id="ct-email"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); clear("email"); }}
              placeholder={t("email")}
              aria-invalid={errors.email}
              className={INPUT}
            />
            {errors.email && <FieldError>{t("errEmail")}</FieldError>}
          </div>
          <div>
            <label htmlFor="ct-message" className="sr-only">{t("message")}</label>
            <textarea
              id="ct-message"
              rows={4}
              value={message}
              onChange={(e) => { setMessage(e.target.value); clear("message"); }}
              placeholder={t("message")}
              aria-invalid={errors.message}
              className="w-full resize-y rounded-input border border-[#E2DBF0] bg-white px-3.5 py-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            {errors.message && <FieldError>{t("errMessage")}</FieldError>}
          </div>
          <button
            type="submit"
            className="h-12 rounded-input bg-gradient-primary font-heading text-base font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("send")}
          </button>
        </form>
      )}
    </div>
  );
}
