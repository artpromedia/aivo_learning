"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "../_primitives";

type Status = "idle" | "sending" | "received" | "error";

export function PartnerEnquiry() {
  const t = useTranslations("enquiry");
  const [status, setStatus] = useState<Status>("idle");
  const [ref, setRef] = useState("");
  const [form, setForm] = useState({ name: "", email: "", org: "", msg: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((s) => ({ ...s, [k]: e.target.value }));

  async function submit() {
    if (!form.name.trim() || !form.email.includes("@") || !form.org.trim()) { setStatus("error"); return; }
    setStatus("sending");
    // POST to the marketing lead intake, never child records. Idempotent by client ref.
    const res = await fetch("/api/partner-intake", { method: "POST", body: JSON.stringify(form) }).catch(() => null);
    if (res?.ok) { const { reference } = await res.json(); setRef(reference); setStatus("received"); }
    else setStatus("error");
  }

  if (status === "received") {
    return (
      <section className="min-h-[520px] bg-slate-50 px-6 py-10 sm:px-8">
        <div className="mx-auto max-w-[560px] animate-[fadeUp_.3s_ease-out] rounded-card border border-emerald-200 bg-white p-7.5 shadow-card">
          <div className="mb-4 flex h-13 w-13 items-center justify-center rounded-input bg-emerald-50 text-2xl text-success">✓</div>
          <h3 className="mb-2 font-heading text-[22px] font-bold text-ink">{t("recvTitle")}</h3>
          <p className="mb-3.5 text-[14.5px] leading-relaxed text-ink-2">{t("recvBody")}</p>
          <div className="inline-flex items-center gap-2 rounded-[10px] border border-slate-300 bg-slate-100 px-3 py-2 font-mono text-[13px] text-ink-2">{t("refPrefix", { ref })}</div>
          <div className="mt-5"><Button variant="outline" onClick={() => setStatus("idle")} className="px-5 py-2.75 text-sm">{t("another")}</Button></div>
        </div>
      </section>
    );
  }

  return (
    <section className="min-h-[520px] bg-slate-50 px-6 py-10 sm:px-8">
      <div className="mx-auto max-w-[560px]">
        <p className="mb-1.5 text-xs font-extrabold uppercase tracking-[.12em] text-primary">{t("eyebrow")}</p>
        <h2 className="mb-2 font-heading text-[28px] font-bold text-ink">{t("title")}</h2>
        <p className="mb-6 text-[14.5px] leading-relaxed text-muted">{t("body")}</p>
        <div className="rounded-card border border-slate-200/70 bg-white p-6.5 shadow-card">
          {status === "error" && (
            <div role="alert" className="mb-4.5 flex items-start gap-2.5 rounded-input border border-red-200 bg-red-50 px-3.5 py-3">
              <span className="font-black text-error">!</span><div className="text-[13px] leading-snug text-red-800">{t("errorMsg")}</div>
            </div>
          )}
          <div className="flex flex-col gap-3.5">
            <Field label={t("fName")} value={form.name} onChange={set("name")} placeholder="Jordan Ellis" />
            <Field label={t("fEmail")} value={form.email} onChange={set("email")} placeholder="jordan@district.org" />
            <Field label={t("fOrg")} value={form.org} onChange={set("org")} placeholder="Lincoln Unified School District" />
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-bold text-ink-2">{t("fMsg")} <span className="font-semibold text-muted">{t("fMsgOpt")}</span></span>
              <textarea onChange={set("msg")} value={form.msg}
                className="min-h-20 resize-y rounded-input border-[1.5px] border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-ink
                focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/40" />
            </label>
            <Button onClick={submit} disabled={status === "sending"} className="w-full py-3.5 text-[15px]">
              {status === "sending" ? t("sending") : t("submit")}
            </Button>
            <p className="mt-0.5 text-center text-[12.5px] text-muted">{t("emailFallback")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Field(props: { label: string; value: string; placeholder: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12.5px] font-bold text-ink-2">{props.label}</span>
      <input value={props.value} onChange={props.onChange} placeholder={props.placeholder}
        className="h-11.5 rounded-input border-[1.5px] border-slate-300 bg-slate-50 px-3.5 text-sm text-ink
        focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/40" />
    </label>
  );
}
