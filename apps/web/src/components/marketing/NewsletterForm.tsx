"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { FieldError } from "@/components/states/FieldError";
import * as api from "@/lib/api";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function NewsletterForm({ source = "footer" }: { source?: string } = {}) {
  const t = useTranslations("marketing.newsletter");
  const [email, setEmail] = React.useState("");
  // Bot honeypot — humans never fill `hp`. The BFF accepts the request when set but never
  // forwards it to comms-svc, so spam never lands in contact_submissions.
  const [hp, setHp] = React.useState("");
  const [error, setError] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) { setError(true); return; }
    setError(false);
    setBusy(true);
    setSubmitError(null);
    const res = await api.submitNewsletterSignup({
      email: email.trim(),
      source,
      hp,
    });
    setBusy(false);
    if (res.status === "success") {
      setDone(true);
      return;
    }
    setSubmitError(t("errSubscribe"));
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
            disabled={busy}
            className="h-12 w-full rounded-input border border-[#E2D9C9] bg-white px-4 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="h-12 shrink-0 rounded-input bg-gradient-primary px-6 font-heading text-[15px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-70"
        >
          {busy ? t("subscribing") : t("subscribe")}
        </button>
      </div>
      {/* Honeypot — hidden from sighted users + screen readers; bots fill every input. */}
      <div aria-hidden className="hidden" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label htmlFor="nl-hp">Leave blank</label>
        <input id="nl-hp" name="company_url" type="text" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} />
      </div>
      {error && <FieldError>{t("invalid")}</FieldError>}
      {submitError && <FieldError>{submitError}</FieldError>}
      <p className="mt-2 text-[12px] text-[#6B6383]">{t("privacy")}</p>
    </form>
  );
}
