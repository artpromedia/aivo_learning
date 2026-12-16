"use client";

import { SetupFrame, useSetupPresentation, AssessmentDetails } from "@/components/onboarding/SetupFrame";

import { DiscoveryReview } from "@/components/discovery/player/DiscoveryReview";
import styles from "@/components/assessment/FlowSurface.module.css";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { getAdaptiveOnboardingProjection } from "@/lib/api/onboarding-projection";
import { brainStepStates } from "@/lib/journey/onboarding-stepper";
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
import { BaselineResultCards } from "@/components/onboarding/BaselineResultCards";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { learnerNameParam } from "@/lib/onboarding/learner-name";
import { AiUseDisclosure } from "@/components/consent/AiUseDisclosure";
import { aiDisclosureEvidenceRef, ENROLLMENT_CONSENT_SCOPE } from "@/lib/consent/enrollment-ai-consent";

function LegacyBrainReviewPage() {
  const switched = useSetupPresentation();
  const ReviewBody = switched ? "div" : "main";
  const t = useTranslations("onboarding.brainReview");
  const tRoot = useTranslations("onboarding");
  const care = useTranslations("mobile.pages.careTeam");
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  // A link without a name gets a translated stand-in on this page. It is
  // copy, not a name, so the links onwards carry only a real one.
  const givenName = params.get("name") || "";
  const name = givenName || tRoot("yourChild");
  const qs = `learnerId=${encodeURIComponent(learnerId)}${learnerNameParam(givenName)}`;

  const brain = useResult(() => api.getBrainProfile(learnerId), [learnerId]);
  // Canonical stage truth for the stepper. A failure only costs the two ✓s
  // this page is entitled to claim; nothing else on the screen depends on it.
  const onboarding = useResult(
    () =>
      learnerId
        ? getAdaptiveOnboardingProjection(learnerId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [learnerId],
  );
  const [approving, setApproving] = React.useState(false);
  const [denied, setDenied] = React.useState<Set<string>>(new Set());
  const [ctxOpen, setCtxOpen] = React.useState(false);
  const [ctxSent, setCtxSent] = React.useState(false);
  const [ctxBusy, setCtxBusy] = React.useState(false);
  const [ctxErr, setCtxErr] = React.useState(false);
  const [denyOpen, setDenyOpen] = React.useState(false);
  const [denySent, setDenySent] = React.useState(false);
  const [denyBusy, setDenyBusy] = React.useState(false);
  const [denyErr, setDenyErr] = React.useState(false);
  const [consent, setConsent] = React.useState(false);
  const [approveErr, setApproveErr] = React.useState(false);
  const [removalsSent, setRemovalsSent] = React.useState(false);
  const ctxRef = React.useRef<HTMLTextAreaElement>(null);
  const denyRef = React.useRef<HTMLTextAreaElement>(null);

  const sendContext = async () => {
    setCtxBusy(true);
    setCtxErr(false);
    const r = await api.sendContextToAivo(learnerId, ctxRef.current?.value ?? "");
    setCtxBusy(false);
    if (r.status === "success") {
      setCtxOpen(false);
      setCtxSent(true);
    } else {
      // Keep the textarea open (nothing typed is lost) and say it didn't send.
      setCtxErr(true);
    }
  };

  const submitChanges = async () => {
    setDenyBusy(true);
    setDenyErr(false);
    const r = await api.submitChangeRequest(learnerId, denyRef.current?.value ?? "");
    setDenyBusy(false);
    if (r.status === "success") {
      setDenyOpen(false);
      setDenySent(true);
    } else {
      setDenyErr(true);
    }
  };

  /**
   * Consent → record the parent's VERIFIABLE COPPA consent (real, audited) AND flip the
   * Brain-Clone teach gate, then continue. Recording consent is what lets the tutor run for a
   * brand-new learner — without it the orchestrator's hasActiveConsent() gate throws
   * coppa_consent_required (409) on the first turn. Both writes must succeed before we advance;
   * on any failure we surface an error instead of a fake success.
   */
  const approve = async () => {
    if (approving) return;
    setApproving(true);
    setApproveErr(false);
    // Carry any chips the parent removed as a change request so the clone is revised before it
    // teaches. If it can't be recorded, stop — advancing would silently drop the removals.
    // J4: removals are applied BEFORE approval — the brain is not approved
    // with chips the parent removed; it returns revised for a fresh approval.
    if (denied.size > 0) {
      const dropRes = await api.submitChangeRequest(learnerId, `Remove from profile: ${Array.from(denied).join(", ")}`);
      setApproving(false);
      if (dropRes.status !== "success") {
        setApproveErr(true);
        return;
      }
      setRemovalsSent(true);
      return;
    }
    // M06: consent is collected BEFORE the child's baseline activities (the
    // adaptive runner's guardian-consent beat; the server gates the run on
    // it), so normally it already exists here. If it is missing — legacy
    // session, revocation mid-flow — record it now with the HONEST method:
    // an authenticated guardian's on-screen attestation, never "signed_form",
    // with the surface named as evidence.
    // The checkbox above sits under the AI-use disclosure (owner decision
    // 2026-12-03), so the agreement covers third-party AI: record the
    // enrollment scope when consent is missing OR lacks `third_party_ai`
    // (recordConsent extends the guardian's decision; it never narrows one).
    const status = await api.getConsentStatus(learnerId);
    if (!(status.status === "success" && status.data?.active && status.data.thirdPartyAi)) {
      const consentRes = await api.grantConsent(learnerId, undefined, "in_app_attestation", {
        scope: ENROLLMENT_CONSENT_SCOPE,
        evidenceRef: aiDisclosureEvidenceRef("web/onboarding/brain-review#approve"),
      });
      if (consentRes.status !== "success") {
        setApproving(false);
        setApproveErr(true);
        return;
      }
    }
    const approveRes = await api.approveBrainClone(learnerId);
    if (approveRes.status !== "success") {
      setApproving(false);
      setApproveErr(true);
      return;
    }
    // The explainable build step: the clone now exists (consent + approval
    // just happened — the earliest COPPA allows it), so the watch experience
    // renders the real build truthfully instead of being skipped.
    router.push(`/onboarding/brain-build?${qs}`);
  };

  // Truthful order: the Brain cannot be BUILT before review+consent (COPPA
  // gate) — the old stepper showed "Build" as already done before the parent
  // had reviewed or consented to anything.
  // Only the SERVER may mark a stage complete. Everything the projection does
  // not model stays `visited`/`todo` — never a ✓ this page invented.
  const stepStates = brainStepStates("review", onboarding.status === "success" ? (onboarding.data ?? null) : null);
  const steps: Step[] = [
    { label: t("stepper.assessment"), state: stepStates.assessment },
    { label: t("stepper.baseline"), state: stepStates.baseline },
    { label: t("stepper.review"), state: stepStates.review },
    { label: t("stepper.consent"), state: stepStates.consent },
    { label: t("stepper.build"), state: stepStates.build },
    { label: t("stepper.ready"), state: stepStates.ready },
  ];

  const Shell = ({ children }: { children: React.ReactNode }) => (
    <div data-workspace-theme="warm" className={`${styles.surface} font-sans min-h-screen bg-canvas text-ink`}>
      {switched ? (
        <AssessmentDetails states={stepStates} />
      ) : (
        <>
          <header className="border-b border-subtle bg-white">
            <div className="mx-auto flex h-[68px] max-w-[1200px] items-center justify-between px-6 sm:px-9">
              <div className="flex items-center gap-2.5">
                <AivoLogo className="h-7 w-auto" />
                <span className="font-bold text-muted">| {t("setup")}</span>
              </div>
              <span className="flex items-center gap-1.5 text-sm font-bold text-muted">
                <Lock className="size-4" aria-hidden /> {t("securePrivate")}
              </span>
            </div>
          </header>
          <div className="mx-auto max-w-[1080px] px-6 pb-2 pt-8 sm:px-9">
            <StepperLine steps={steps} />
          </div>
        </>
      )}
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
          <ErrorState onRetry={brain.reload} />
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
        "inline-flex items-center gap-1.5 rounded-full py-1.5 pl-3.5 pr-2  font-bold",
        tone === "good" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700",
      )}
    >
      {label}
      <button
        type="button"
        aria-label={switched ? care("removeA11y", { name: label }) : `Remove ${label}`}
        onClick={() => deny(label)}
        className="grid size-[18px] place-items-center  bg-black/10 text-current hover:bg-black/20"
      >
        <X className="size-3" strokeWidth={3} aria-hidden />
      </button>
    </span>
  );

  return (
    <Shell>
      <ReviewBody className="mx-auto max-w-[1080px] px-6 pb-16 pt-8 sm:px-9">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,380px)_1fr]">
          {/* left */}
          <div className="pt-2.5 text-center">
            <div className="relative inline-block">
              <div className="absolute -right-3.5 top-1.5 z-[2] rounded-[14px_14px_14px_2px] bg-white px-3.5 py-2  font-bold text-ink ">
                {t("ready")}
              </div>
              <div className="animate-floaty text-[140px] leading-none [filter:drop-shadow(0_18px_24px_rgb(var(--brand-600-rgb)/0.25))]">🧠</div>
            </div>
            <h1 className="mt-3.5 font-heading text-3xl font-bold text-ink">{t("title", { name })}</h1>
            <p className="mx-auto mb-6 mt-3.5 max-w-sm text-base leading-relaxed text-muted">
              {t("intro", { name })}
            </p>
            <div className="rounded-lg bg-white p-5 text-left ">
              <div className="mb-1.5 flex items-center gap-2  font-bold text-action">
                <ShieldCheck className="size-[18px]" aria-hidden /> {t("inControlTitle")}
              </div>
              <p className="text-sm leading-relaxed text-teal-700">{t("inControlBody", { name })}</p>
            </div>
          </div>

          {/* right */}
          <div className="flex flex-col gap-5">
            {/* pre-clone review */}
            <div className="rounded-lg bg-white p-6 ">
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-2.5 font-heading text-xl font-bold text-ink">
                  <Sparkles className="size-[22px] text-action" aria-hidden /> {t("preClone")}
                </div>
                <Link href={`/onboarding/assessment?${qs}`} className="flex items-center gap-1.5 rounded-md bg-surface px-3.5 py-2  font-bold text-action hover:bg-action/10">
                  <Pencil className="size-[15px]" aria-hidden /> {t("editProfile")}
                </Link>
              </div>

              <div className="mb-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-muted">
                    <Star className="size-[15px] fill-amber-400 text-amber-400" aria-hidden /> {t("superpowers")}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {superpowers.map((s) => <Chip key={s} label={s} tone="good" />)}
                  </div>
                </div>
                <div>
                  <div className="mb-2.5 flex items-center gap-1.5  font-extrabold uppercase tracking-wide text-muted">
                    <Zap className="size-[15px] fill-amber-400 text-amber-400" aria-hidden /> {t("supportAreas")}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {supports.map((s) => <Chip key={s} label={s} tone="support" />)}
                  </div>
                </div>
              </div>

              <div className="mb-2.5 flex items-center gap-1.5  font-extrabold uppercase tracking-wide text-muted">
                <Settings2 className="size-[15px]" aria-hidden /> {t("sensoryProfile")}
              </div>
              {/* M04: only what THIS learner's evidence supports. Reported
                  sensitivities render as findings with their basis; nothing
                  reported renders the honest not-assessed state — never a
                  fixed blurb that looks individualized. */}
              <div className="mb-5 rounded-lg bg-blue-50 p-4">
                {b.evidence?.sensoryReported && b.sensory.sensitivities.length > 0 ? (
                  <>
                    <p className="mb-2.5 text-sm font-semibold leading-relaxed text-blue-700">
                      {t("sensoryReported", { pattern: b.sensory.pattern })}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {b.sensory.sensitivities.map((s) => (
                        <span key={s} className="rounded-sm bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">{s}</span>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-sm font-semibold leading-relaxed text-blue-700">{t("sensoryNone")}</p>
                )}
              </div>

              {/* M04: pacing comes from the learner's OWN energy answers, or
                  says honestly that it wasn't assessed. The guide is always a
                  labeled SUGGESTION — matched to reported focus areas when
                  they exist, otherwise the default starting guide. */}
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-muted">{t("pacingLevel")}</div>
                  <div className="flex items-center gap-2.5 rounded-lg border border-subtle p-3.5">
                    <Gauge className="size-[26px] text-amber-500" aria-hidden />
                    <div>
                      {b.evidence?.energyReported ? (
                        <>
                          <div className="text-sm font-bold text-ink">
                            {t("pacingFocusWindow", { min: b.attention.focusWindowMin })}
                          </div>
                          <div className="text-xs text-muted">
                            {b.attention.breakStyle === "Movement break" ? t("pacingBreakMovement")
                              : b.attention.breakStyle === "Quiet break" ? t("pacingBreakQuiet")
                              : t("pacingBreakShort")}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-bold text-ink">{t("pacingNotAssessed")}</div>
                          <div className="text-xs text-muted">{t("pacingNotAssessedSub")}</div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-muted">{t("suggestedGuide")}</div>
                  <div className="flex items-center gap-2.5 rounded-lg border border-subtle px-3.5 py-2.5">
                    <img src="/assets/cloud-coach/icon.svg" alt="" className="size-9 object-contain" aria-hidden />
                    <div>
                      <div className="text-sm font-bold text-ink">{b.tutorPersona}</div>
                      <div className="text-xs text-muted">
                        {b.evidence?.guideChosen ? t("guideMatched") : t("guideDefault")}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* FX01: the parent approves a profile that includes the starting levels. */}
            {learnerId && (
              <div className="mb-5 rounded-lg border border-[#EEE7DA] bg-white p-5">
                <BaselineResultCards learnerId={learnerId} audience="parent" name={name} embedded />
              </div>
            )}
            {/* review actions */}
            <div className="rounded-lg bg-white p-6 ">
              <div className="font-heading text-lg font-bold text-ink">{t("feelRight")}</div>
              <p className="mb-3.5 mt-1 text-sm leading-relaxed text-muted">{t("feelRightBody")}</p>
              {dcount > 0 && (
                <div className="mb-3.5 inline-flex items-center gap-1.5 rounded-sm bg-red-50 px-3.5 py-1.5 text-xs font-bold text-red-700">
                  <X className="size-3" strokeWidth={3} aria-hidden /> {t("removedNote", { count: dcount })}
                </div>
              )}
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => { setCtxOpen((o) => !o); setDenyOpen(false); }}
                  className="flex items-center gap-1.5 rounded-md border border-action/60 px-[18px] py-2.5 text-sm font-bold text-action hover:bg-action/5"
                >
                  <MessageSquare className="size-[15px]" aria-hidden /> {t("addContext")}
                </button>
                <button
                  type="button"
                  onClick={() => { setDenyOpen((o) => !o); setCtxOpen(false); }}
                  className="flex items-center gap-1.5 rounded-md border border-orange-200 px-[18px] py-2.5 text-sm font-bold text-orange-700 hover:bg-orange-50"
                >
                  <HelpCircle className="size-[15px]" aria-hidden /> {t("requestChanges")}
                </button>
              </div>

              {ctxOpen && (
                <div className="mt-3.5">
                  <textarea ref={ctxRef} rows={3} placeholder={t("contextPlaceholder")} className="w-full resize-y rounded-lg border border-[#E2D9C9] p-3.5 text-sm text-ink outline-none focus:border-action focus:ring-4 focus:ring-action/15" />
                  {ctxErr && (
                    <p role="alert" className="mt-2 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700">
                      <AlertTriangle className="size-4" aria-hidden /> {t("contextError")}
                    </p>
                  )}
                  <div className="mt-2.5 flex gap-2">
                    <button type="button" onClick={sendContext} disabled={ctxBusy} className="rounded-md bg-action px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">{t("sendToAivo")}</button>
                    <button type="button" onClick={() => setCtxOpen(false)} className="px-2 text-sm font-bold text-muted">{t("cancel")}</button>
                  </div>
                </div>
              )}
              {ctxSent && (
                <div className="mt-3.5 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">
                  <Check className="size-4" strokeWidth={2.4} aria-hidden /> {t("contextSent")}
                </div>
              )}
              {denyOpen && (
                <div className="mt-3.5">
                  <textarea ref={denyRef} rows={3} placeholder={t("denyPlaceholder", { name })} className="w-full resize-y rounded-lg border border-[#E2D9C9] p-3.5 text-sm text-ink outline-none focus:border-action focus:ring-4 focus:ring-action/15" />
                  {denyErr && (
                    <p role="alert" className="mt-2 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700">
                      <AlertTriangle className="size-4" aria-hidden /> {t("changesError")}
                    </p>
                  )}
                  <div className="mt-2.5 flex gap-2">
                    <button type="button" onClick={submitChanges} disabled={denyBusy} className="rounded-md bg-orange-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">{t("submitRequest")}</button>
                    <button type="button" onClick={() => setDenyOpen(false)} className="px-2 text-sm font-bold text-muted">{t("cancel")}</button>
                  </div>
                </div>
              )}
              {denySent && (
                <div className="mt-3.5 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">
                  <AlertTriangle className="size-4" aria-hidden /> {t("changesRequested")}
                </div>
              )}
            </div>

            {/* consent */}
            <div className="rounded-lg bg-white p-6 ">
              <div className="mb-3.5 flex items-center gap-2.5 font-heading text-xl font-bold text-ink">
                <Lock className="size-[21px] text-action" aria-hidden /> {t("consentTitle")}
              </div>
              <p className="mb-4.5 text-sm leading-relaxed text-muted">{t("consentBody", { name })}</p>
              <AiUseDisclosure
                className="mb-4.5 rounded-md bg-surface p-4"
                headingClassName="text-sm font-extrabold text-ink"
                listClassName="mt-2 list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-muted"
              />
              <button
                type="button"
                onClick={() => setConsent((c) => !c)}
                aria-pressed={consent}
                className="mb-5 flex w-full items-start gap-3.5 text-left"
              >
                <span className={cn("mt-0.5 grid size-[26px] shrink-0 place-items-center rounded-lg", consent ? "bg-action" : "border-2 border-default bg-white")}>
                  {consent && <Check className="size-3.5 text-white" strokeWidth={3.2} aria-hidden />}
                </span>
                <span className="flex-1 text-sm leading-relaxed text-muted-strong">{t("consentLabel", { name })}</span>
              </button>
              {removalsSent && (
                <p role="status" className="mb-3.5 rounded-md border border-subtle bg-white px-4 py-3 text-sm font-bold text-ink">
                  {t("removalsSent")}
                </p>
              )}
              {approveErr && (
                <p role="alert" className="mb-3.5 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
                  <AlertTriangle className="size-4" aria-hidden /> {t("approveError")}
                </p>
              )}
              <div className={cn("flex items-center justify-between gap-3.5", switched && "flex-wrap")}>
                {/* Back to the ADAPTIVE baseline — the forward flow (assessment page)
                    routes through /onboarding/baseline-adaptive, not the deprecated
                    fixed-question /onboarding/baseline. */}
                <Link href={`/onboarding/baseline-adaptive?${qs}`} className="px-2 py-3 text-base font-bold text-muted">
                  {tRoot("back")}
                </Link>
                {consent ? (
                  <button
                    type="button"
                    onClick={approve}
                    disabled={approving}
                    className="flex items-center gap-2 rounded-sm bg-action hover:bg-action-hover px-[26px] py-3.5 text-base font-bold text-white  disabled:opacity-70"
                  >
                    {approving ? t("approving") : t("approve")} <ArrowRight className="size-[19px]" aria-hidden />
                  </button>
                ) : (
                  <span aria-disabled className="flex cursor-not-allowed items-center gap-2 rounded-sm bg-[#C9C2DC] px-[26px] py-3.5 text-base font-bold text-white">
                    {t("approve")} <ArrowRight className="size-[19px]" aria-hidden />
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </ReviewBody>
    </Shell>
  );
}

export default function BrainReviewPage() {
  const t = useTranslations("onboarding.brainReview");
  return (
    <SetupFrame main progress={{ current: "ready" }} secure={t("securePrivate")}>
      <BrainReviewPageContent />
    </SetupFrame>
  );
}

function BrainReviewPageContent() {
  const switched = useSetupPresentation();
  const nav = useTranslations("nav");
  const params = useSearchParams();
  const learnerId = params.get("learnerId");
  const sessionId = params.get("sessionId") || undefined;
  if(!learnerId) return <p role="status">{switched ? nav("needsLearner") : "Choose a learner to open their assessment results."}</p>;
  const reportId = params.get("reportId") || undefined;
  return <DiscoveryReview key={JSON.stringify([learnerId,sessionId,reportId])} reportId={reportId} learnerId={learnerId} sessionId={sessionId} assessmentHref={"/onboarding/baseline-adaptive?learnerId="+encodeURIComponent(learnerId)} approvedHref={"/onboarding/brain-build?learnerId="+encodeURIComponent(learnerId)+learnerNameParam(params.get("name"))} legacy={<LegacyBrainReviewPage/>}/>;
}
