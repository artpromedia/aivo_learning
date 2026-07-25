"use client";

/**
 * AIVO Pad reserve flow (AivoPadReserve.dc.html): two-column layout — the
 * waitlist form (plan choice, deposit amount, fields, validation, banners)
 * on the left, the summary rail (variant card, "what happens next", privacy
 * note) on the right. The deposit plan adds a payment step with a
 * country-aware gateway card. Success hands off to /aivo-pad/thank-you via
 * sessionStorage — never an email in a URL.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import {
  AIVO_PAD_CONFIG,
  AIVO_PAD_VARIANTS,
  DEFAULT_PAD_VARIANT_ID,
  PAD_COUNTRIES,
  PAD_DEPOSIT_PRESETS,
  PAD_ORG_RELATIONSHIPS,
  PAD_RELATIONSHIPS,
  isPadVariantId,
  padGatewayForCountry,
  padVariantById,
  type PadRelationship,
} from "@/lib/aivo-pad";
import { trackPadEvent } from "@/lib/pad-analytics";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type FieldKey = "first" | "last" | "email" | "country" | "rel" | "consent" | "amount";
type Status = "idle" | "submitting" | "duplicate" | "server" | "offline" | "paying";

interface FormState {
  first: string;
  last: string;
  email: string;
  country: string;
  rel: "" | PadRelationship;
  color: string;
  org: string;
  qty: string;
  use: string;
  src: string;
  comments: string;
  consent: boolean;
  honey: string;
}

const INITIAL_FORM: FormState = {
  first: "", last: "", email: "", country: "", rel: "", color: DEFAULT_PAD_VARIANT_ID,
  org: "", qty: "", use: "", src: "", comments: "", consent: false, honey: "",
};

const inputCls =
  "h-12 w-full rounded-[14px] border-[1.5px] border-[#E4DDF4] bg-white px-3.5 text-[15px] text-[#1C1733] outline-none transition focus:border-primary focus:shadow-[0_0_0_3px_#EDE4FC]";
const smallInputCls =
  "h-11 w-full rounded-xl border-[1.5px] border-[#E4DDF4] bg-white px-3 text-[14.5px] text-[#1C1733] outline-none transition focus:border-primary focus:shadow-[0_0_0_3px_#EDE4FC]";
const labelCls = "mb-[7px] block text-sm font-extrabold text-[#1C1733]";
const smallLabelCls = "mb-1.5 block text-[13.5px] font-bold text-[#4B4663]";
const errCls = "min-h-1 pt-1 text-[13px] font-bold text-[#DC2626]";

function Req() {
  return <span aria-hidden className="text-[#DC2626]"> *</span>;
}

export function PadReserveFlow() {
  const t = useTranslations("marketing.aivoPad.reserve");
  const router = useRouter();
  const params = useSearchParams();
  const cfg = AIVO_PAD_CONFIG;

  const [form, setForm] = React.useState<FormState>(INITIAL_FORM);
  const [plan, setPlan] = React.useState<"free" | "deposit">("free");
  const [amount, setAmount] = React.useState(String(cfg.minDeposit));
  const [step, setStep] = React.useState<"form" | "payment">("form");
  const [errors, setErrors] = React.useState<Partial<Record<FieldKey, string>>>({});
  const [status, setStatus] = React.useState<Status>("idle");
  const [waitlistId, setWaitlistId] = React.useState("");
  const startedRef = React.useRef(false);
  const summaryRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const color = params.get("color");
    if (color && isPadVariantId(color)) setForm((f) => ({ ...f, color }));
    if (params.get("plan") === "deposit" && cfg.depositEnabled) setPlan("deposit");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial deep-link only
  }, []);

  const set = <K extends keyof FormState>(key: K, err?: FieldKey) =>
    (value: FormState[K]) => {
      setForm((f) => ({ ...f, [key]: value }));
      if (err) setErrors((e) => ({ ...e, [err]: undefined }));
    };

  const started = () => {
    if (!startedRef.current) {
      startedRef.current = true;
      trackPadEvent({ event: "waitlist_form_started" });
    }
  };

  const amt = () => {
    const n = parseInt(amount, 10);
    return Number.isNaN(n) ? 0 : n;
  };

  const validate = (): Partial<Record<FieldKey, string>> => {
    const errs: Partial<Record<FieldKey, string>> = {};
    if (!form.first.trim()) errs.first = t("errors.first");
    if (!form.last.trim()) errs.last = t("errors.last");
    if (!form.email.trim()) errs.email = t("errors.email");
    else if (!EMAIL_RE.test(form.email.trim())) errs.email = t("errors.emailFormat");
    if (!form.country) errs.country = t("errors.country");
    if (!form.rel) errs.rel = t("errors.relationship");
    if (!form.consent) errs.consent = t("errors.consent");
    if (plan === "deposit" && amt() < cfg.minDeposit) errs.amount = t("errors.amount", { amount: `$${cfg.minDeposit}` });
    return errs;
  };

  const buildPayload = () => {
    const q = new URLSearchParams(window.location.search);
    return {
      productId: "aivo-pad" as const,
      firstName: form.first.trim(),
      lastName: form.last.trim(),
      email: form.email.trim(),
      country: form.country,
      relationship: form.rel as PadRelationship,
      organization: form.org.trim(),
      preferredColor: form.color,
      estimatedQuantity: form.qty,
      intendedUse: form.use,
      comments: form.comments.trim(),
      marketingConsent: form.consent,
      marketingSource: form.src,
      plan,
      website: form.honey,
      source: {
        pageUrl: window.location.href.split("#")[0],
        referrer: document.referrer || "",
        utmSource: q.get("utm_source") || "",
        utmMedium: q.get("utm_medium") || "",
        utmCampaign: q.get("utm_campaign") || "",
        utmContent: q.get("utm_content") || "",
        utmTerm: q.get("utm_term") || "",
      },
      timestamp: new Date().toISOString(),
      locale: navigator.language || "en-US",
    };
  };

  const finish = (entry: Record<string, unknown>) => {
    try {
      sessionStorage.setItem("aivoPadWaitlist", JSON.stringify(entry));
    } catch {
      /* the thank-you page falls back to its empty state */
    }
    router.push("/aivo-pad/thank-you");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === "submitting") return;
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      setStatus("idle");
      setTimeout(() => summaryRef.current?.focus(), 60);
      return;
    }
    if (!navigator.onLine) {
      setStatus("offline");
      return;
    }
    const payload = buildPayload();
    trackPadEvent({ event: "waitlist_form_submitted", color: payload.preferredColor, relationship: payload.relationship, plan });
    setStatus("submitting");
    const res = await api.submitPadWaitlist(payload);
    if (res.status !== "success" || !res.data) {
      const code = res.error?.code ?? "server";
      if (code === "duplicate") {
        trackPadEvent({ event: "waitlist_form_error", code: "duplicate" });
        setStatus("duplicate");
      } else {
        trackPadEvent({ event: "waitlist_form_error", code: "server" });
        setStatus("server");
      }
      return;
    }
    if (plan === "deposit") {
      setWaitlistId(res.data.waitlistId);
      trackPadEvent({ event: "deposit_checkout_started", amount: amt() });
      setStatus("idle");
      setStep("payment");
      window.scrollTo({ top: 0 });
      return;
    }
    trackPadEvent({ event: "waitlist_form_success", color: payload.preferredColor, plan: "free" });
    finish({ type: "waitlist", email: payload.email, color: payload.preferredColor, first: payload.firstName });
  };

  const pay = async () => {
    if (status === "paying") return;
    setStatus("paying");
    const res = await api.createPadDeposit({ waitlistId, amount: amt(), preferredColor: form.color });
    if (res.status !== "success" || !res.data) {
      // Stay on the payment step so retry re-invokes pay() — bouncing back to
      // the form would resubmit the sign-up instead of the charge.
      trackPadEvent({ event: "waitlist_form_error", code: "server" });
      setStatus("server");
      return;
    }
    const receipt = res.data;
    // Only a held deposit is a succeeded payment; redirect/STK charges stay
    // `pending` until their webhook confirms and the thank-you page renders a
    // distinct processing state for them.
    if (receipt.status === "held") {
      trackPadEvent({ event: "deposit_payment_succeeded", amount: amt(), gateway: receipt.gateway });
      trackPadEvent({ event: "waitlist_form_success", color: form.color, plan: "deposit" });
    }
    finish({
      type: "deposit",
      status: receipt.status,
      email: form.email.trim(),
      color: form.color,
      first: form.first.trim(),
      amount: amt(),
      resId: receipt.code,
      gateway: gateway.name,
    });
  };

  const selected = padVariantById(form.color) ?? AIVO_PAD_VARIANTS[0];
  const gateway = padGatewayForCountry(form.country);
  const orgVisible = form.rel !== "" && (PAD_ORG_RELATIONSHIPS as string[]).includes(form.rel);
  const errorList = (["first", "last", "email", "country", "rel", "consent", "amount"] as FieldKey[])
    .filter((k) => errors[k])
    .map((k) => errors[k] as string);
  const isPayment = step === "payment" && plan === "deposit";
  const effAmount = Math.max(amt(), cfg.minDeposit);
  const presets = [...new Set(PAD_DEPOSIT_PRESETS)];

  return (
    <div className="mx-auto grid max-w-[1100px] items-start gap-11 px-6 pb-20 pt-11 lg:grid-cols-[1.15fr_0.85fr]">
      {/* FORM COLUMN */}
      <div className="min-w-0">
        <a href={`/aivo-pad?color=${form.color}`} className="mb-6 inline-flex items-center gap-2 text-[14.5px] font-extrabold text-[#4B4663] transition hover:text-primary">
          ← {t("back")}
        </a>
        <div className="mb-2.5 text-[12.5px] font-extrabold uppercase tracking-[2.2px] text-primary">{t("eyebrow")}</div>
        <h1 className="mb-2.5 font-heading text-[38px] font-bold leading-[1.06] text-[#1C1733]">
          {isPayment ? t("heading.payment") : plan === "deposit" ? t("heading.deposit") : t("heading.waitlist")}
        </h1>
        <p className="mb-[26px] max-w-[540px] text-base leading-relaxed text-[#5B5470]">
          {isPayment ? t("sub.payment") : t("sub.form")}
        </p>

        {errorList.length > 0 && (
          <div role="alert" tabIndex={-1} ref={summaryRef} className="mb-[22px] rounded-2xl border-[1.5px] border-[#FECACA] bg-[#FEF2F2] px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]">
            <div className="mb-1.5 text-[15px] font-extrabold text-[#B91C1C]">{t("banners.fixTitle")}</div>
            {errorList.map((msg) => (
              <div key={msg} className="py-0.5 text-sm text-[#B91C1C]">• {msg}</div>
            ))}
          </div>
        )}
        {status === "duplicate" && (
          <div role="alert" className="mb-[22px] rounded-2xl border-[1.5px] border-[#FDE68A] bg-[#FFFBEB] px-5 py-4">
            <div className="mb-1 text-[15px] font-extrabold text-[#92400E]">{t("banners.dupTitle")}</div>
            <div className="text-sm leading-relaxed text-[#92400E]">
              {t("banners.dupBody")}{" "}
              <a href="/contact" className="font-extrabold underline">{t("banners.dupContact")}</a>.
            </div>
          </div>
        )}
        {(status === "server" || status === "offline") && (
          <div role="alert" className="mb-[22px] rounded-2xl border-[1.5px] border-[#FECACA] bg-[#FEF2F2] px-5 py-4">
            <div className="mb-1 text-[15px] font-extrabold text-[#B91C1C]">
              {status === "offline" ? t("banners.offlineTitle") : t("banners.serverTitle")}
            </div>
            <div className="text-sm leading-relaxed text-[#B91C1C]">
              {status === "offline" ? t("banners.offlineBody") : t("banners.serverBody")}
            </div>
          </div>
        )}

        {!isPayment && (
          <>
            {/* Plan choice */}
            <div role="radiogroup" aria-label={t("plans.label")} className="mb-3.5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                role="radio"
                aria-checked={plan === "free"}
                onClick={() => {
                  setPlan("free");
                  setErrors((e) => ({ ...e, amount: undefined }));
                }}
                className={`block w-full rounded-[18px] border-2 px-[18px] py-4 text-left ${plan === "free" ? "border-primary bg-[#F8F5FE]" : "border-[#E4DDF4] bg-white"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}
              >
                <span className="flex items-center justify-between gap-2.5">
                  <span className="font-heading text-[16.5px] font-semibold text-[#1C1733]">{t("plans.free.title")}</span>
                  <span className="font-heading text-base font-bold text-[#059669]">$0</span>
                </span>
                <span className="mt-[5px] block text-[13.5px] leading-normal text-[#5B5470]">{t("plans.free.body")}</span>
              </button>
              {cfg.depositEnabled && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={plan === "deposit"}
                  onClick={() => {
                    setPlan("deposit");
                    trackPadEvent({ event: "deposit_option_selected", amount: amt() });
                  }}
                  className={`block w-full rounded-[18px] border-2 px-[18px] py-4 text-left ${plan === "deposit" ? "border-primary bg-[#F8F5FE]" : "border-[#E4DDF4] bg-white"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}
                >
                  <span className="flex items-center justify-between gap-2.5">
                    <span className="font-heading text-[16.5px] font-semibold text-[#1C1733]">{t("plans.deposit.title")}</span>
                    <span className="font-heading text-base font-bold text-primary">{t("plans.deposit.fromPrice", { amount: `$${cfg.minDeposit}` })}</span>
                  </span>
                  <span className="mt-[5px] block text-[13.5px] leading-normal text-[#5B5470]">{t("plans.deposit.body")}</span>
                </button>
              )}
            </div>

            {/* Deposit amount */}
            {plan === "deposit" && cfg.depositEnabled && (
              <div className="mb-5 rounded-[18px] border-[1.5px] border-[#E0D6F7] bg-[#F3EEFE] px-5 py-[18px]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <label htmlFor="wl-amount" className="text-[14.5px] font-extrabold text-[#1C1733]">
                    {t("amount.label")} <span className="font-bold text-primary">{t("amount.min", { amount: `$${cfg.minDeposit}` })}</span>
                  </label>
                  <span className="text-[12.5px] font-bold text-[#5B21B6]">{t("amount.refundNote")}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {presets.map((v) => {
                    const on = amt() === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          setAmount(String(v));
                          setErrors((e) => ({ ...e, amount: undefined }));
                          trackPadEvent({ event: "deposit_option_selected", amount: v });
                        }}
                        className={`h-11 rounded-pill border-[1.5px] px-5 font-heading text-[15px] font-semibold ${on ? "border-primary bg-primary text-white" : "border-[#E4DDF4] bg-white text-[#1C1733]"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}
                      >
                        ${v}
                      </button>
                    );
                  })}
                  <span className="inline-flex h-11 items-center gap-1.5 rounded-pill border-[1.5px] border-[#E4DDF4] bg-white pl-3.5 pr-4">
                    <span aria-hidden className="font-extrabold text-[#8A82A0]">$</span>
                    <input
                      id="wl-amount"
                      type="number"
                      min={cfg.minDeposit}
                      step={5}
                      value={amount}
                      onChange={(e) => {
                        setAmount(e.target.value);
                        setErrors((er) => ({ ...er, amount: undefined }));
                      }}
                      aria-label={t("amount.customAria")}
                      aria-invalid={!!errors.amount}
                      className="w-[74px] border-none bg-transparent text-[15px] font-extrabold text-[#1C1733] outline-none"
                    />
                  </span>
                </div>
                <div className={errCls}>{errors.amount ?? ""}</div>
              </div>
            )}

            {/* Form card */}
            <form onSubmit={submit} noValidate className="rounded-3xl border border-[#EFEAF8] bg-white px-8 py-[30px] shadow-[0_12px_34px_rgba(60,40,110,0.06)]">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="wl-first" className={labelCls}>{t("fields.firstName")}<Req /></label>
                  <input id="wl-first" value={form.first} onChange={(e) => set("first", "first")(e.target.value)} onFocus={started} aria-invalid={!!errors.first} autoComplete="given-name" className={inputCls} />
                  <div className={errCls}>{errors.first ?? ""}</div>
                </div>
                <div>
                  <label htmlFor="wl-last" className={labelCls}>{t("fields.lastName")}<Req /></label>
                  <input id="wl-last" value={form.last} onChange={(e) => set("last", "last")(e.target.value)} onFocus={started} aria-invalid={!!errors.last} autoComplete="family-name" className={inputCls} />
                  <div className={errCls}>{errors.last ?? ""}</div>
                </div>
              </div>
              <div className="mt-1">
                <label htmlFor="wl-email" className={labelCls}>{t("fields.email")}<Req /></label>
                <input id="wl-email" type="email" value={form.email} onChange={(e) => set("email", "email")(e.target.value)} onFocus={started} aria-invalid={!!errors.email} autoComplete="email" placeholder="you@email.com" className={inputCls} />
                <div className={errCls}>{errors.email ?? ""}</div>
              </div>
              <div className="mt-1 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="wl-country" className={labelCls}>{t("fields.country")}<Req /></label>
                  <select id="wl-country" value={form.country} onChange={(e) => set("country", "country")(e.target.value)} onFocus={started} aria-invalid={!!errors.country} className={inputCls}>
                    <option value="">{t("fields.select")}</option>
                    {PAD_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.code === "OTHER" ? t("fields.otherCountry") : c.name}</option>
                    ))}
                  </select>
                  <div className={errCls}>{errors.country ?? ""}</div>
                </div>
                <div>
                  <label htmlFor="wl-rel" className={labelCls}>{t("fields.relationship")}<Req /></label>
                  <select id="wl-rel" value={form.rel} onChange={(e) => set("rel", "rel")(e.target.value as FormState["rel"])} onFocus={started} aria-invalid={!!errors.rel} className={inputCls}>
                    <option value="">{t("fields.select")}</option>
                    {PAD_RELATIONSHIPS.map((r) => (
                      <option key={r} value={r}>{t(`fields.relationships.${r}`)}</option>
                    ))}
                  </select>
                  <div className={errCls}>{errors.rel ?? ""}</div>
                </div>
              </div>
              <div className="mt-1">
                <label htmlFor="wl-color" className={labelCls}>{t("fields.color")}<Req /></label>
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="inline-block size-[30px] flex-none rounded-full border-[3px] border-white"
                    style={{ background: selected.swatch, boxShadow: "0 0 0 2px #E4DDF4" }}
                  />
                  <select
                    id="wl-color"
                    value={form.color}
                    onChange={(e) => {
                      set("color")(e.target.value);
                      trackPadEvent({ event: "product_color_selected", color: e.target.value, placement: "form" });
                    }}
                    onFocus={started}
                    className={`${inputCls} flex-1`}
                  >
                    {AIVO_PAD_VARIANTS.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </div>
                <div className="pt-[5px] text-[12.5px] text-[#A8A2BC]">{t("fields.colorNote")}</div>
              </div>

              {orgVisible && (
                <div className="mt-[18px] rounded-2xl border border-[#EFEAF8] bg-[#FBFAFE] px-5 py-[18px]">
                  <div className="mb-3 text-[14.5px] font-extrabold text-[#1C1733]">
                    {t("fields.orgTitle")} <span className="font-semibold text-[#A8A2BC]">{t("fields.optional")}</span>
                  </div>
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="wl-org" className={smallLabelCls}>{t("fields.org")}</label>
                      <input id="wl-org" value={form.org} onChange={(e) => set("org")(e.target.value)} className={smallInputCls} />
                    </div>
                    <div>
                      <label htmlFor="wl-qty" className={smallLabelCls}>{t("fields.qty")}</label>
                      <select id="wl-qty" value={form.qty} onChange={(e) => set("qty")(e.target.value)} className={smallInputCls}>
                        <option value="">{t("fields.select")}</option>
                        {["1", "2-5", "6-25", "26-100", "100+"].map((q) => (
                          <option key={q} value={q}>{q.replace("-", "–")}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-[18px] grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="wl-use" className={smallLabelCls}>{t("fields.use")} <span className="text-[#A8A2BC]">{t("fields.optional")}</span></label>
                  <select id="wl-use" value={form.use} onChange={(e) => set("use")(e.target.value)} className={smallInputCls}>
                    <option value="">{t("fields.select")}</option>
                    {["home", "school", "therapy", "mixed"].map((u) => (
                      <option key={u} value={u}>{t(`fields.uses.${u}`)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="wl-src" className={smallLabelCls}>{t("fields.src")} <span className="text-[#A8A2BC]">{t("fields.optional")}</span></label>
                  <select id="wl-src" value={form.src} onChange={(e) => set("src")(e.target.value)} className={smallInputCls}>
                    <option value="">{t("fields.select")}</option>
                    {["search", "social", "educator", "friend", "school", "newsletter", "other"].map((sVal) => (
                      <option key={sVal} value={sVal}>{t(`fields.sources.${sVal}`)}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mt-3.5">
                <label htmlFor="wl-comments" className={smallLabelCls}>{t("fields.comments")} <span className="text-[#A8A2BC]">{t("fields.optional")}</span></label>
                <textarea
                  id="wl-comments"
                  value={form.comments}
                  onChange={(e) => set("comments")(e.target.value)}
                  rows={3}
                  placeholder={t("fields.commentsPlaceholder")}
                  className="min-h-[84px] w-full resize-y rounded-[14px] border-[1.5px] border-[#E4DDF4] bg-white px-3.5 py-3 text-[14.5px] text-[#1C1733] outline-none transition focus:border-primary focus:shadow-[0_0_0_3px_#EDE4FC]"
                />
              </div>

              {/* Honeypot — hidden from sighted users + screen readers; bots fill every input. */}
              <div aria-hidden className="hidden" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
                <label htmlFor="wl-hp">Leave blank</label>
                <input id="wl-hp" name="website" type="text" tabIndex={-1} autoComplete="off" value={form.honey} onChange={(e) => set("honey")(e.target.value)} />
              </div>

              <div className="mt-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={form.consent}
                    onChange={(e) => set("consent", "consent")(e.target.checked)}
                    aria-invalid={!!errors.consent}
                    className="mt-0.5 size-5 flex-none accent-[#7C3AED]"
                  />
                  <span className="text-sm leading-relaxed text-[#4B4663]">{t("fields.consent")}<Req /></span>
                </label>
                <div className={`${errCls} pl-8`}>{errors.consent ?? ""}</div>
              </div>

              <button
                type="submit"
                disabled={status === "submitting"}
                aria-busy={status === "submitting"}
                className="mt-5 h-[54px] w-full rounded-pill bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
              >
                {status === "submitting"
                  ? t("submit.submitting")
                  : plan === "deposit"
                    ? t("submit.deposit", { amount: `$${effAmount}` })
                    : t("submit.free")}
              </button>
              <div className="mt-3.5 flex items-center gap-[9px] text-[13px] font-semibold text-[#8A82A0]">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 2 4 5v6c0 5 3.5 8 8 11 4.5-3 8-6 8-11V5l-8-3Z" />
                </svg>
                <span>
                  {t("privacy.text")}{" "}
                  <a href="/privacy" className="font-extrabold text-primary hover:underline">{t("privacy.link")}</a>
                </span>
              </div>
            </form>
          </>
        )}

        {/* PAYMENT STEP */}
        {isPayment && (
          <div className="rounded-3xl border border-[#EFEAF8] bg-white px-8 py-[30px] shadow-[0_12px_34px_rgba(60,40,110,0.06)]">
            <button
              type="button"
              onClick={() => {
                setStep("form");
                setStatus("idle");
              }}
              className="mb-[18px] inline-flex items-center gap-[7px] text-[13.5px] font-extrabold text-[#8A82A0] transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              ← {t("payment.edit")}
            </button>
            <div className="mb-4 font-heading text-[22px] font-bold text-[#1C1733]">{t("payment.orderSummary")}</div>
            <div className="mb-4 flex flex-col gap-[11px] border-b border-[#F0EEF6] pb-4 text-[14.5px]">
              <div className="flex justify-between gap-3.5"><span className="font-bold text-[#8A82A0]">{t("payment.item")}</span><span className="text-right font-extrabold text-[#1C1733]">{t("payment.itemName")}</span></div>
              <div className="flex justify-between gap-3.5"><span className="font-bold text-[#8A82A0]">{t("payment.color")}</span><span className="font-extrabold text-[#1C1733]">{selected.name}</span></div>
              <div className="flex justify-between gap-3.5"><span className="font-bold text-[#8A82A0]">{t("payment.email")}</span><span className="font-extrabold text-[#1C1733]">{form.email.trim()}</span></div>
              <div className="flex items-baseline justify-between gap-3.5"><span className="font-bold text-[#8A82A0]">{t("payment.total")}</span><span className="font-heading text-[26px] font-bold text-primary">${amt()}</span></div>
            </div>
            <div className="mb-[9px] text-[11.5px] font-extrabold uppercase tracking-[0.06em] text-[#8A82A0]">{t("payment.method")}</div>
            <div className="mb-[18px] flex items-center gap-[11px] rounded-[14px] border-[1.5px] border-[#E4DDF4] bg-[#FBFAFE] px-3.5 py-3">
              <span aria-hidden className="flex size-[38px] flex-none items-center justify-center rounded-[9px] text-[11px] font-extrabold text-white" style={{ background: gateway.markBg }}>
                {gateway.mark}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold text-[#1C1733]">{gateway.name}</div>
                <div className="text-[12.5px] text-[#8A82A0]">{gateway.detail}</div>
              </div>
              <span className="rounded-pill bg-[#ECFDF5] px-2.5 py-[3px] text-[10.5px] font-extrabold text-[#047857]">{t("payment.secure")}</span>
            </div>
            <button
              type="button"
              onClick={pay}
              disabled={status === "paying"}
              aria-busy={status === "paying"}
              className="h-[54px] w-full rounded-pill bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
            >
              {status === "paying" ? t("payment.paying") : t("payment.pay", { amount: `$${amt()}` })}
            </button>
            <div className="mt-3.5 flex items-center gap-[9px] text-[13px] font-semibold text-[#8A82A0]">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="3" y="11" width="18" height="10" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              {t("payment.refundNote")}
            </div>
          </div>
        )}
      </div>

      {/* SUMMARY RAIL */}
      <div className="flex min-w-0 flex-col gap-[18px] lg:sticky lg:top-24">
        <div className="rounded-3xl border border-[#EFEAF8] bg-white p-[22px] text-center">
          <div
            role="img"
            aria-label={`AIVO Pad — ${selected.name}`}
            className="h-[230px] w-full bg-contain bg-center bg-no-repeat"
            style={{ backgroundImage: `url("${selected.images.hero}")` }}
          />
          <div className="mt-1.5 flex items-center justify-center gap-2.5">
            <span aria-hidden className="inline-block size-[18px] rounded-full border-2 border-white" style={{ background: selected.swatch, boxShadow: "0 0 0 1.5px #E4DDF4" }} />
            <span className="text-[15px] font-extrabold text-[#1C1733]">AIVO Pad · {selected.name}</span>
          </div>
          <div className="mt-2.5 inline-flex items-center gap-[7px] rounded-pill bg-[#F3EEFE] px-3.5 py-1.5 text-[13px] font-extrabold text-[#5B21B6]">
            {plan === "deposit" ? t("summary.planDeposit", { amount: `$${effAmount}` }) : t("summary.planFree")}
          </div>
        </div>
        <div className="rounded-3xl border border-[#EFEAF8] bg-white px-[26px] py-6">
          <div className="mb-3.5 font-heading text-[17px] font-semibold text-[#1C1733]">{t("summary.nextTitle")}</div>
          <div className="flex flex-col gap-3.5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="flex gap-[13px]">
                <span aria-hidden className="flex size-[26px] flex-none items-center justify-center rounded-full bg-[#F3EEFE] text-[13px] font-extrabold text-primary">{n}</span>
                <div className="text-sm leading-normal text-[#4B4663]">
                  {n === 3 ? (
                    <>
                      <b>{plan === "deposit" ? t("summary.step3DepositTitle") : t("summary.step3FreeTitle")}</b>{" "}
                      {plan === "deposit" ? t("summary.step3DepositBody") : t("summary.step3FreeBody")}
                    </>
                  ) : (
                    <>
                      <b>{t(`summary.step${n}Title`)}</b> {t(`summary.step${n}Body`)}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-3xl border border-[#E4DDF4] bg-[#F3EEFE] px-6 py-5 text-sm leading-relaxed text-[#4B4663]">
          <b className="text-[#5B21B6]">{plan === "deposit" ? t("summary.trustDeposit") : t("summary.trustFree")}</b>{" "}
          {t("summary.notBinding")}
        </div>
      </div>
    </div>
  );
}
