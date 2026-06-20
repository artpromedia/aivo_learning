"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Lock, Sparkles, ShieldCheck, Pencil, Star, Zap, Settings2, Gauge, X, MessageSquare, HelpCircle,
  Check, AlertTriangle, ArrowRight,
} from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { StepperLine, type Step } from "@/components/onboarding/Stepper";

const LEARNER_ID = "liam";

export default function BrainReviewPage() {
  const t = useTranslations("onboarding.brainReview");
  const tRoot = useTranslations("onboarding");
  const params = useSearchParams();
  const router = useRouter();
  const name = params.get("name") ?? "Liam";

  const brain = useResult(() => api.getBrainProfile(LEARNER_ID), [LEARNER_ID]);
  const [denied, setDenied] = React.useState<Set<string>>(new Set());
  const [ctxOpen, setCtxOpen] = React.useState(false);
  const [ctxSent, setCtxSent] = React.useState(false);
  const [denyOpen, setDenyOpen] = React.useState(false);
  const [denySent, setDenySent] = React.useState(false);
  const [consent, setConsent] = React.useState(false);
  const [approving, setApproving] = React.useState(false);
  const [approveErr, setApproveErr] = React.useState(false);

  // Consent → APPROVE the Brain Clone (teach-ready) on the app server, THEN go to PIN. The clone
  // cannot teach until this real approval flips the gate (no silent activation).
  async function approve() {
    setApproveErr(false);
    setApproving(true);
    const res = await api.approveBrainClone(LEARNER_ID);
    setApproving(false);
    if (res.status === "success") router.push(`/onboarding/create-pin?name=${encodeURIComponent(name)}`);
    else setApproveErr(true);
  }

  const steps: Step[] = [
    { label: t("stepper.assessment"), state: "done" },
    { label: t("stepper.baseline"), state: "done" },
    { label: t("stepper.build"), state: "done" },
    { label: t("stepper.review"), state: "active" },
    { label: t("stepper.consent"), state: "todo" },
    { label: t("stepper.ready"), state: "todo" },
  ];

  const Shell = ({ children }: { children: React.ReactNode }) => (
    <div className="theme-cool font-rounded min-h-screen bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#ECE7FB_0%,transparent_60%)] text-ink">
      <header className="border-b border-subtle bg-white">
        <div className="mx-auto flex h-[68px] max-w-[1200px] items-center justify-between px-6 sm:px-9">
          <div className="flex items-center gap-2.5">
            <img src="/assets/aivo-logo-purple.png" alt="AIVO" className="h-7 w-auto" />
            <span className="font-bold text-muted-faint">| {t("setup")}</span>
          </div>
          <span className="flex items-center gap-1.5 text-sm font-bold text-muted">
            <Lock className="size-4" aria-hidden /> {t("securePrivate")}
          </span>
        </div>
      </header>
      <div className="mx-auto max-w-[1080px] px-6 pb-2 pt-8 sm:px-9">
        <StepperLine steps={steps} />
      </div>
      {children}
    </div>
  );

  if (brain.status === "loading") {
    return (
      <Shell>
        <div className="grid place-items-center py-24">
          <Loading />
        </div>
      </Shell>
    );
  }
  if (brain.status === "error" || !brain.data) {
    return (
      <Shell>
        <div className="mx-auto max-w-md px-6 py-16">
          <ErrorState onRetry={brain.reload} onGetHelp={() => undefined} />
        </div>
      </Shell>
    );
  }

  const b = brain.data;
  const superpowers = b.superpowers.filter((s) => !denied.has(s));
  const supports = b.supportAreas.filter((s) => !denied.has(s));
  const deny = (tag: string) => setDenied((d) => new Set(d).add(tag));
  const dcount = denied.size;

  const Chip = ({ label, tone }: { label: string; tone: "good" | "support" }) => (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full py-1.5 pl-3.5 pr-2 text-[13px] font-bold",
        tone === "good" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700",
      )}
    >
      {label}
      <button
        type="button"
        aria-label={`Remove ${label}`}
        onClick={() => deny(label)}
        className="grid size-[18px] place-items-center rounded-full bg-black/10 text-current hover:bg-black/20"
      >
        <X className="size-3" strokeWidth={3} aria-hidden />
      </button>
    </span>
  );

  return (
    <Shell>
      <main className="mx-auto max-w-[1080px] px-6 pb-16 pt-8 sm:px-9">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,380px)_1fr]">
          {/* left */}
          <div className="pt-2.5 text-center">
            <div className="relative inline-block">
              <div className="absolute -right-3.5 top-1.5 z-[2] rounded-[14px_14px_14px_2px] bg-white px-3.5 py-2 text-sm font-bold text-ink shadow-[0_8px_22px_rgba(60,40,110,0.12)]">
                {t("ready")}
              </div>
              <div className="animate-floaty text-[140px] leading-none [filter:drop-shadow(0_18px_24px_rgba(124,58,237,0.25))]">🧠</div>
            </div>
            <h1 className="mt-3.5 font-heading text-[32px] font-bold text-ink">{t("title", { name })}</h1>
            <p className="mx-auto mb-6 mt-3.5 max-w-sm text-base leading-relaxed text-muted">
              {t("intro", { name })}
            </p>
            <div className="rounded-[18px] bg-white p-5 text-left shadow-[0_8px_24px_rgba(60,40,110,0.06)]">
              <div className="mb-1.5 flex items-center gap-2 text-[15px] font-bold text-teal-600">
                <ShieldCheck className="size-[18px]" aria-hidden /> {t("inControlTitle")}
              </div>
              <p className="text-[13.5px] leading-relaxed text-teal-700">{t("inControlBody", { name })}</p>
            </div>
          </div>

          {/* right */}
          <div className="flex flex-col gap-5">
            {/* pre-clone review */}
            <div className="rounded-[22px] bg-white p-6 shadow-[0_12px_34px_rgba(60,40,110,0.08)]">
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-2.5 font-heading text-[21px] font-bold text-ink">
                  <Sparkles className="size-[22px] text-primary" aria-hidden /> {t("preClone")}
                </div>
                <Link href="/onboarding/assessment" className="flex items-center gap-1.5 rounded-xl bg-[#F4F1FB] px-3.5 py-2 text-[13.5px] font-bold text-primary hover:bg-primary/10">
                  <Pencil className="size-[15px]" aria-hidden /> {t("editProfile")}
                </Link>
              </div>

              <div className="mb-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                    <Star className="size-[15px] fill-amber-400 text-amber-400" aria-hidden /> {t("superpowers")}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {superpowers.map((s) => <Chip key={s} label={s} tone="good" />)}
                  </div>
                </div>
                <div>
                  <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                    <Zap className="size-[15px] fill-amber-400 text-amber-400" aria-hidden /> {t("supportAreas")}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {supports.map((s) => <Chip key={s} label={s} tone="support" />)}
                  </div>
                </div>
              </div>

              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                <Settings2 className="size-[15px]" aria-hidden /> {t("sensoryProfile")}
              </div>
              <div className="mb-5 rounded-[14px] bg-blue-50 p-4">
                <p className="mb-2.5 text-sm font-semibold leading-relaxed text-blue-700">{t("sensoryBlurb")}</p>
                <div className="flex flex-wrap gap-2">
                  {b.sensory.sensitivities.map((s) => (
                    <span key={s} className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">{s}</span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("pacingLevel")}</div>
                  <div className="flex items-center gap-2.5 rounded-[14px] border-[1.5px] border-subtle p-3.5">
                    <Gauge className="size-[26px] text-amber-500" aria-hidden />
                    <div>
                      <div className="text-[14.5px] font-bold text-ink">{t("pacingValue")}</div>
                      <div className="text-[12.5px] text-muted-faint">{t("pacingSub")}</div>
                    </div>
                  </div>
                </div>
                <div>
                  <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("suggestedGuide")}</div>
                  <div className="flex items-center gap-2.5 rounded-[14px] border-[1.5px] border-subtle px-3.5 py-2.5">
                    <img src="/assets/mascot-coach.png" alt="" className="size-9 object-contain" aria-hidden />
                    <div>
                      <div className="text-[14.5px] font-bold text-ink">{t("guideName")}</div>
                      <div className="text-[12.5px] text-muted-faint">{t("guideSub")}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* review actions */}
            <div className="rounded-[22px] bg-white p-6 shadow-[0_12px_34px_rgba(60,40,110,0.08)]">
              <div className="font-heading text-lg font-bold text-ink">{t("feelRight")}</div>
              <p className="mb-3.5 mt-1 text-sm leading-relaxed text-muted">{t("feelRightBody")}</p>
              {dcount > 0 && (
                <div className="mb-3.5 inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3.5 py-1.5 text-[12.5px] font-bold text-red-700">
                  <X className="size-3" strokeWidth={3} aria-hidden /> {t("removedNote", { count: dcount })}
                </div>
              )}
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => { setCtxOpen((o) => !o); setDenyOpen(false); }}
                  className="flex items-center gap-1.5 rounded-xl border-[1.5px] border-primary-light/60 px-[18px] py-2.5 text-sm font-bold text-primary hover:bg-primary/5"
                >
                  <MessageSquare className="size-[15px]" aria-hidden /> {t("addContext")}
                </button>
                <button
                  type="button"
                  onClick={() => { setDenyOpen((o) => !o); setCtxOpen(false); }}
                  className="flex items-center gap-1.5 rounded-xl border-[1.5px] border-orange-200 px-[18px] py-2.5 text-sm font-bold text-orange-700 hover:bg-orange-50"
                >
                  <HelpCircle className="size-[15px]" aria-hidden /> {t("requestChanges")}
                </button>
              </div>

              {ctxOpen && (
                <div className="mt-3.5">
                  <textarea rows={3} placeholder={t("contextPlaceholder")} className="w-full resize-y rounded-[13px] border-[1.5px] border-[#E2D9C9] p-3.5 text-sm text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/15" />
                  <div className="mt-2.5 flex gap-2">
                    <button type="button" onClick={() => { setCtxOpen(false); setCtxSent(true); }} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white">{t("sendToAivo")}</button>
                    <button type="button" onClick={() => setCtxOpen(false)} className="px-2 text-sm font-bold text-muted-faint">{t("cancel")}</button>
                  </div>
                </div>
              )}
              {ctxSent && (
                <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13.5px] font-bold text-emerald-700">
                  <Check className="size-4" strokeWidth={2.4} aria-hidden /> {t("contextSent")}
                </div>
              )}
              {denyOpen && (
                <div className="mt-3.5">
                  <textarea rows={3} placeholder={t("denyPlaceholder", { name })} className="w-full resize-y rounded-[13px] border-[1.5px] border-[#E2D9C9] p-3.5 text-sm text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/15" />
                  <div className="mt-2.5 flex gap-2">
                    <button type="button" onClick={() => { setDenyOpen(false); setDenySent(true); }} className="rounded-xl bg-orange-700 px-5 py-2.5 text-sm font-bold text-white">{t("submitRequest")}</button>
                    <button type="button" onClick={() => setDenyOpen(false)} className="px-2 text-sm font-bold text-muted-faint">{t("cancel")}</button>
                  </div>
                </div>
              )}
              {denySent && (
                <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13.5px] font-bold text-amber-800">
                  <AlertTriangle className="size-4" aria-hidden /> {t("changesRequested")}
                </div>
              )}
            </div>

            {/* consent */}
            <div className="rounded-[22px] bg-white p-6 shadow-[0_12px_34px_rgba(60,40,110,0.08)]">
              <div className="mb-3.5 flex items-center gap-2.5 font-heading text-xl font-bold text-ink">
                <Lock className="size-[21px] text-primary" aria-hidden /> {t("consentTitle")}
              </div>
              <p className="mb-4.5 text-[14.5px] leading-relaxed text-muted">{t("consentBody", { name })}</p>
              <button
                type="button"
                onClick={() => setConsent((c) => !c)}
                aria-pressed={consent}
                className="mb-5 flex w-full items-start gap-3.5 text-left"
              >
                <span className={cn("mt-0.5 grid size-[26px] shrink-0 place-items-center rounded-lg", consent ? "bg-primary" : "border-2 border-[#D8D0EA] bg-white")}>
                  {consent && <Check className="size-3.5 text-white" strokeWidth={3.2} aria-hidden />}
                </span>
                <span className="flex-1 text-sm leading-relaxed text-[#4B4364]">{t("consentLabel", { name })}</span>
              </button>
              {approveErr && (
                <div className="mb-3 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13.5px] font-bold text-red-700">
                  <AlertTriangle className="size-4" aria-hidden /> {t("approveError")}
                </div>
              )}
              <div className="flex items-center justify-between gap-3.5">
                <Link href={`/onboarding/baseline?name=${encodeURIComponent(name)}`} className="px-2 py-3 text-base font-bold text-muted">
                  {tRoot("back")}
                </Link>
                {consent ? (
                  <button
                    type="button"
                    onClick={approve}
                    disabled={approving}
                    className="flex items-center gap-2 rounded-full bg-gradient-primary px-[26px] py-3.5 text-base font-bold text-white shadow-purple disabled:opacity-70"
                  >
                    {approving ? t("approving") : t("approve")} <ArrowRight className="size-[19px]" aria-hidden />
                  </button>
                ) : (
                  <span aria-disabled className="flex cursor-not-allowed items-center gap-2 rounded-full bg-[#C9C2DC] px-[26px] py-3.5 text-base font-bold text-white">
                    {t("approve")} <ArrowRight className="size-[19px]" aria-hidden />
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </Shell>
  );
}
