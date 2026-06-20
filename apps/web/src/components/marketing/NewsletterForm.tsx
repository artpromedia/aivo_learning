"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { FieldError } from "@/components/states/FieldError";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function NewsletterForm() {
  const t = useTranslations("marketing.newsletter");
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState(false);
  const [done, setDone] = React.useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) { setError(true); return; }
    setError(false);
    setDone(true);
  };

  if (done) {
    return (
      <div className="flex items-center gap-2 rounded-input border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-[14px] font-extrabold text-emerald-700">
        <Check className="size-5 shrink-0" strokeWidth={2.4} aria-hidden /> {t("success")}
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="nl-email" className="sr-only">{t("placeholder")}</label>
          <input
            id="nl-email"
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); if (error) setError(false); }}
            placeholder={t("placeholder")}
            aria-invalid={error}
            className="h-12 w-full rounded-input border border-[#E2D9C9] bg-white px-4 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>
        <button type="submit" className="h-12 shrink-0 rounded-input bg-gradient-primary px-6 font-heading text-[15px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          {t("subscribe")}
        </button>
      </div>
      {error && <FieldError>{t("invalid")}</FieldError>}
      <p className="mt-2 text-[12px] text-[#8A82A0]">{t("privacy")}</p>
    </form>
  );
}
