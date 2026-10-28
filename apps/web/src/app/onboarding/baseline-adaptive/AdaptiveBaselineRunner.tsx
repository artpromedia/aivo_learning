"use client";

/**
 * Server-authoritative adaptive baseline runner (adaptiveBaselineV2).
 *
 * Unlike the legacy `/onboarding/baseline` page — which holds a fixed question
 * list and computes `correct` client-side — this runner asks the server for one
 * render-safe item at a time and submits ONLY the chosen option. The server
 * (assessment-svc `/api/baseline/*`) owns the bank, the answer key, the item
 * parameters, item selection, scoring, and the stopping rule. Reached via the
 * BFF proxy with the learner/parent JWT.
 *
 * The onboarding flow routes here instead of `/onboarding/baseline` when
 * GET /api/onboarding/baseline-config reports `adaptive: true` — i.e. when the
 * server resolves the `adaptiveBaselineV2` enterprise flag
 * (AIVO_FEATURE_ADAPTIVE_BASELINE_V2, via @aivo/feature-flags) as ON **and**
 * ASSESSMENT_SVC_URL is configured. Either signal missing → legacy baseline.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BaselineResultCards } from "@/components/onboarding/BaselineResultCards";
import { useTranslations } from "next-intl";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  startAdaptiveBaseline,
  respondAdaptiveBaseline,
  skipAdaptiveBaselineItem,
  finalizeAdaptiveBaseline,
  pauseAdaptiveBaseline,
  isBaselineItemUnavailable,
  provenanceChip,
  type BaselineExitTicket,
  type RenderItem,
  type RespondBaselineResult,
  type StartBaselineResult,
} from "@/lib/api/baseline-new";
import type { DiscoveryBundleCoverage } from "@aivo/aivo-intelligence-contracts";
import { DiscoveryProgress } from "./DiscoveryProgress";
import { classifyBaselineStartError } from "@/lib/onboarding/baseline-routing";
import { getConsentStatus, grantConsent } from "@/lib/api";

/** Break-offer cadence — mirrors @aivo/adaptive-baseline BASELINE_BREAK_EVERY. */
const BREAK_EVERY = 5;

/**
 * Who is holding the device. The runner was written for the PARENT onboarding
 * session, so its copy hands work over ("Parent part complete", "hand off the
 * device") and its finish sends the reader to the plan — all wrong in a
 * learner's own session at /learner/baseline (design `Baseline
 * Warm-up.dc.html`, which is the learner-context flow).
 */
export type BaselineRunnerContext = "parent" | "learner";

/**
 * Keys with a learner-voice variant under `assessmentEcosystem.baseline.learner.*`.
 * Anything not listed falls through to the shared string, so the parent
 * onboarding copy is unchanged by construction rather than by review.
 */
const LEARNER_COPY_KEYS = new Set([
  "introKicker",
  "introTitle",
  "introBody",
  "introCta",
  "saveLater",
  "finishLater",
  "backHome",
  "declinedBody",
  "doneBody",
  "doneCta",
  "finalizeErrorBody",
  "finalizeErrorHome",
  "startErrorHome",
  "pauseExit",
  "unsupportedBody",
  "unsupportedHome",
]);

/**
 * Area keys the catalog has copy for (mirrors `areaKeyForItem` in
 * assessment-svc). An unknown key is humanized rather than dropped: the chip
 * still tells the learner what the item is about, and a bank that grows a new
 * area does not silently lose its label.
 */
const AREA_KEYS = new Set([
  "counting", "operations", "place_value", "fractions", "measurement", "shapes",
  "ratios", "numbers", "expressions", "functions", "data", "letter_sounds",
  "story_reading", "fact_reading", "words", "writing", "speaking_listening",
  "math", "reading", "science", "social_studies", "speech", "feelings",
  "life_skills", "focus", "general",
]);

function humanizeArea(area: string): string {
  const words = area.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}

const SHELL = "font-rounded flex min-h-screen flex-col bg-[linear-gradient(150deg,#ECE7FB_0%,#E9F3F1_55%,#FBEFF4_100%)] text-[#1C1733]";
// The learner-facing item beats keep the calm-stage MECHANICS (no correctness
// reveal, no timers, no XP) but run on the same light gradient as the rest of
// onboarding — the original near-black stage (#1e1b4b) read as gloomy on real
// parent devices ("the background is too dark"), not calm.
const STAGE = SHELL;

/** Response-mode choices for the access check beat (design spec §5 subset). */
const RESPONSE_MODES = [
  { id: "touch", labelKey: "modeTouch", emoji: "👆" },
  { id: "keyboard", labelKey: "modeKeyboard", emoji: "⌨️" },
  { id: "speech", labelKey: "modeSpeech", emoji: "🗣️" },
  { id: "partner", labelKey: "modePartner", emoji: "🤝" },
];

export default function AdaptiveBaselineRunner({
  context = "parent",
}: { context?: BaselineRunnerContext } = {}) {
  const t = useTranslations("assessmentEcosystem.baseline");
  const tw = useTranslations("learner.waiting");
  const isLearner = context === "learner";
  /** Context-aware copy: learner variant when one exists, shared string otherwise. */
  const c = React.useCallback(
    (key: string, values?: Record<string, string | number>) =>
      isLearner && LEARNER_COPY_KEYS.has(key) ? t(`learner.${key}`, values) : t(key, values),
    [isLearner, t],
  );
  const areaLabel = React.useCallback(
    (area: string | undefined): string | null => {
      if (!area) return null;
      return AREA_KEYS.has(area) ? t(`areas.${area}`) : humanizeArea(area);
    },
    [t],
  );
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const name = params.get("name") ?? "your child";

  const [item, setItem] = React.useState<RenderItem | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [answered, setAnswered] = React.useState(0);
  const [phase, setPhase] = React.useState<
    | "intro" | "guardianConsent" | "assent" | "access" | "loading" | "item" | "exitTicket"
    | "finalizing" | "finalizeError" | "result" | "done" | "declined" | "error" | "waiting"
    // ADR 0014 Decision 5, llm_required: the question maker could not produce
    // a presentation. A TYPED, RESUMABLE pause — never a silent reviewed-bank
    // substitution, and never the generic error card, because nothing failed
    // for the learner and nothing was lost.
    | "paused"
    // The bank cannot measure this learner's grade band (503 bank_insufficient
    // — e.g. the approved production bank refusing "Grade 7"/"Grade 10"
    // learners until the K-12 v2 bank passes human curriculum review), or no
    // qualified adult instrument exists. NON-RETRYABLE by nature: showing the
    // generic "try again in a moment" card here promised something retrying
    // can never deliver and dead-ended the parent at the final onboarding
    // step. Honest copy, no retry button, no legacy hand-off (the legacy quiz
    // cannot measure ability and is barred in production anyway).
    | "unsupported"
  >("intro");
  const [busy, setBusy] = React.useState(false);
  // COPPA ordering (M06): the child's activities collect the CHILD's own
  // responses, so the guardian's consent must exist BEFORE they begin — the
  // server refuses the run otherwise. "unknown" until the ledger answers;
  // learner context reaches this surface only for an already-consented
  // learner (and the server gate still holds if not).
  const [consentState, setConsentState] = React.useState<"unknown" | "needed" | "active">(
    isLearner ? "active" : "unknown",
  );
  const [attested, setAttested] = React.useState(false);
  const [consentBusy, setConsentBusy] = React.useState(false);
  const [consentErr, setConsentErr] = React.useState(false);
  React.useEffect(() => {
    if (isLearner || !learnerId) return;
    let alive = true;
    void getConsentStatus(learnerId).then((res) => {
      if (!alive) return;
      if (res.status === "success" && res.data) setConsentState(res.data.active ? "active" : "needed");
      else setConsentState("needed");
    });
    return () => { alive = false; };
  }, [isLearner, learnerId]);
  // Consent already on file (or the ledger answered while the card was open):
  // continue straight to the child's assent — never re-ask.
  React.useEffect(() => {
    if (phase === "guardianConsent" && consentState === "active") setPhase("assent");
  }, [phase, consentState]);

  const grantGuardianConsent = async () => {
    if (consentBusy || !attested) return;
    setConsentBusy(true);
    setConsentErr(false);
    // The honest method for an authenticated guardian's on-screen affirmation
    // — never recorded as a signed form. The evidenceRef names the exact
    // surface so the ledger row carries real provenance.
    const res = await grantConsent(learnerId, undefined, "in_app_attestation", {
      evidenceRef: "web/onboarding/baseline-adaptive#guardian-consent",
    });
    setConsentBusy(false);
    if (res.status === "success") {
      setConsentState("active");
      setPhase("assent");
    } else {
      setConsentErr(true);
    }
  };
  // The action that hit the pause, replayed verbatim by "Try again" (the
  // server committed nothing, so the identical request is the correct retry).
  const resumePaused = React.useRef<(() => Promise<void>) | null>(null);
  // The run ended on the server's early-done signal (two skips in a row) —
  // the completion screen owes that its own copy.
  const [earlyDone, setEarlyDone] = React.useState(false);
  const [assentInfo, setAssentInfo] = React.useState(false);
  const [responseMode, setResponseMode] = React.useState<string | null>(null);
  const [readAloud, setReadAloud] = React.useState<"always" | "onRequest" | "off">("onRequest");
  // Confirm-before-commit: a choice is SELECTED first, then committed with
  // "That's my answer ✓" — no accidental submits, no correctness reveal.
  const [pendingChoice, setPendingChoice] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [resumed, setResumed] = React.useState(false);
  // Break offer state — a calm pause every BREAK_EVERY answers; breaks are
  // counted only as neutral REG telemetry (never a negative signal).
  const [showBreak, setShowBreak] = React.useState(false);
  const breaksTaken = React.useRef(0);
  const lastBreakAt = React.useRef(0);
  // Four-area Discovery: the bundle's four-area coverage, refreshed on start and
  // every answer, drives the learner-facing per-area progress strip. Null on a
  // legacy session (the strip is simply not shown).
  const [discovery, setDiscovery] = React.useState<DiscoveryBundleCoverage | null>(null);
  // Exit ticket (learner voice) — collected before finalize.
  const [exitFeeling, setExitFeeling] = React.useState<BaselineExitTicket["feeling"]>(undefined);
  const [exitWorked, setExitWorked] = React.useState<string[]>([]);
  const shownAt = React.useRef<number>(0);
  // True once the server flips the run into the supported-retest phase — the
  // item on screen was served WITH support and its answer must carry
  // supported:true (the server 409s a mismatched marker).
  const inRetest = React.useRef(false);

  const speak = React.useCallback(
    (text: string) => {
      if (readAloud === "off" || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
      } catch {
        /* read-aloud is best-effort */
      }
    },
    [readAloud],
  );

  async function start() {
    if (!learnerId) {
      setPhase("error");
      return;
    }
    setPhase("loading");
    // Send the access check the learner just completed. These choices used to
    // be collected and then dropped on the floor — start took no arguments, so
    // the server never learned that a learner wanted read-aloud or answers via
    // a partner, could not honour it when choosing items, and the finalized
    // profile recorded a hardcoded "touch" default over the real answer.
    const r = await startAdaptiveBaseline(learnerId, {
      accessPreferences: {
        ...(responseMode ? { responseMode: responseMode as "touch" | "keyboard" | "speech" | "partner" } : {}),
        readAloud,
      },
    });
    if (r.status === "success" && r.data) {
      setSessionId(r.data.sessionId);
      if ((r.data as StartBaselineResult).discovery) setDiscovery((r.data as StartBaselineResult).discovery ?? null);
      if (r.data.done || !r.data.item) {
        await finish(r.data.sessionId);
      } else {
        // Resume support (ADR 0009 §4): an in-progress session picks up at
        // its pending item with all prior answers intact.
        if (r.data.resumed) {
          setResumed(true);
          setAnswered(r.data.itemsAnswered ?? 0);
          inRetest.current = r.data.phase === "supported_retest";
        }
        setItem(r.data.item);
        shownAt.current = Date.now();
        setPhase("item");
      }
    } else {
      const code = r.status === "error" ? r.error?.code : undefined;
      // llm_required could not generate the FIRST item: no session row was
      // created, so retrying start is exactly the right resume. Checked before
      // the topology classifier so this never reads as "assessment-svc is
      // down" and hands the child to the legacy local quiz — that would be the
      // silent bank substitution ADR 0014 forbids, wearing a different hat.
      if (isBaselineItemUnavailable(r.status === "error" ? r.error : undefined)) {
        resumePaused.current = start;
        setPhase("paused");
        return;
      }
      const failure = classifyBaselineStartError(code);
      // ADR 0014 readiness gate (board 1e): the server refused to open a
      // session because a grown-up still owes required input. This is NOT an
      // error the child caused and NOT a service outage — show the neutral,
      // child-safe waiting screen (no blame, no admin vocabulary, no adult
      // names) with a refresh affordance. Never fall through to the legacy
      // quiz, which would bypass the server-enforced gate.
      if (failure === "waiting_for_grown_ups") {
        setPhase("waiting");
        return;
      }
      // Content-capability refusal (bank_insufficient / adult unsupported):
      // deterministic, not transient — retrying can never succeed, so the
      // honest state says so and sends the parent home instead of looping
      // them through "try again in a moment" forever.
      if (failure === "grade_unsupported") {
        setPhase("unsupported");
        return;
      }
      // Truthful topology fallback: assessment-svc being unconfigured or
      // unreachable is a DISTINGUISHABLE error (the BFF's SERVICE_UNCONFIGURED /
      // SERVICE_UNREACHABLE envelope surfaced by the transport). No session or
      // answers exist yet, so hand the flow to the legacy local baseline —
      // which persists via the web BFF — instead of dead-ending the parent on
      // a generic retry card that can never succeed.
      if (failure === "service_unavailable") {
        // The legacy quiz is only a valid hand-off where the server allows it
        // (dev / explicitly self-contained topologies). In production a
        // missing assessment-svc is an operator error — show the honest
        // error card rather than silently downgrading the baseline.
        let allowLegacy = true;
        try {
          const res = await fetch("/api/onboarding/baseline-config", { headers: { accept: "application/json" } });
          const json = (await res.json()) as { data?: { allowLegacy?: boolean } };
          allowLegacy = json?.data?.allowLegacy !== false;
        } catch {
          /* probe unreachable → keep the legacy hand-off (matches the assessment page) */
        }
        if (allowLegacy) {
          router.replace(
            `/onboarding/baseline?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`,
          );
          return;
        }
      }
      setPhase("error");
    }
  }

  async function finish(sid: string, exitTicket?: BaselineExitTicket) {
    setPhase("finalizing");
    // Finalize builds the learning profile server-side. A failed finalize must
    // NOT advance to brain-review with a fake "All done!" — the answers are
    // persisted server-side, so surface an honest, retryable error instead.
    const r = await finalizeAdaptiveBaseline(learnerId, sid, exitTicket);
    if (r.status !== "success") {
      setPhase("finalizeError");
      return;
    }
    setPhase("result");
  }

  function submitExitTicket() {
    if (!sessionId) return;
    void finish(sessionId, {
      feeling: exitFeeling,
      workedBest: exitWorked,
      breaksTaken: breaksTaken.current,
    });
  }

  /** Shared post-response bookkeeping for commit() and skip(). */
  function applyOutcome(data: RespondBaselineResult, message: string) {
    // Neutral acknowledgement only — never correct/incorrect during the core.
    setToast(message);
    setTimeout(() => setToast(null), 1400);
    setPendingChoice(null);
    // The phase AFTER this answer governs how the NEXT item must be answered.
    inRetest.current = data.phase === "supported_retest";
    setAnswered(data.itemsAnswered);
    if (data.done || !data.item) {
      // "We have what we need at this level" — the server's early-done signal
      // (two skips in a row) gets its own completion copy; claiming "all done,
      // we adapted N activities" here would read as if the skips were scored.
      setEarlyDone(data.earlyDone === true);
      // Exit ticket first (learner voice) — finalize happens when it's done.
      setPhase("exitTicket");
      return;
    }
    if (data.discovery) setDiscovery(data.discovery);
    setItem(data.item);
    shownAt.current = Date.now();
    if (readAloud === "always" && data.item.prompt) speak(data.item.prompt);
    // Offer a calm break at a SECTION boundary (four-area Discovery) OR every
    // BREAK_EVERY scored answers (the existing cadence) — whichever comes first.
    const atSectionBoundary = data.offerBreak === true;
    const atEveryFive =
      data.itemsAnswered > 0 &&
      data.itemsAnswered % BREAK_EVERY === 0 &&
      data.itemsAnswered !== lastBreakAt.current;
    if (atSectionBoundary || atEveryFive) {
      lastBreakAt.current = data.itemsAnswered;
      setShowBreak(true);
    }
  }

  async function commit(choiceOverride?: string) {
    const choiceId = choiceOverride ?? pendingChoice;
    if (busy || !item || !sessionId || !choiceId) return;
    setBusy(true);
    const r = await respondAdaptiveBaseline(
      learnerId,
      sessionId,
      item.servedActivityId,
      choiceId,
      Math.max(0, Date.now() - shownAt.current),
      inRetest.current,
      item.servedItemId,
    );
    setBusy(false);
    if (r.status !== "success" || !r.data) {
      // The server prepares the NEXT item BEFORE persisting this answer, so an
      // llm_required generation failure commits nothing at all rather than
      // substitute a bank item. The pending choice is still selected on the
      // card, and replaying the identical request is the honest resume.
      if (isBaselineItemUnavailable(r.status === "error" ? r.error : undefined)) {
        resumePaused.current = () => commit(choiceId);
        setPhase("paused");
        return;
      }
      setPhase("error");
      return;
    }
    applyOutcome(r.data, t("toastAnswer"));
  }

  // "Skip this one" — always available, zero measurement effect (ADR 0009 §4).
  async function skip() {
    if (busy || !item || !sessionId) return;
    setBusy(true);
    const r = await skipAdaptiveBaselineItem(
      learnerId,
      sessionId,
      item.servedActivityId,
      Math.max(0, Date.now() - shownAt.current),
      inRetest.current,
      item.servedItemId,
    );
    setBusy(false);
    if (r.status !== "success" || !r.data) {
      if (isBaselineItemUnavailable(r.status === "error" ? r.error : undefined)) {
        resumePaused.current = skip;
        setPhase("paused");
        return;
      }
      setPhase("error");
      return;
    }
    applyOutcome(r.data, t("toastSkip"));
  }

  /** "Try again" on the pause card — replays the exact request that paused. */
  async function retryPaused() {
    const again = resumePaused.current;
    if (!again) {
      setPhase(sessionId ? "item" : "intro");
      return;
    }
    setPhase(sessionId ? "item" : "loading");
    await again();
  }


  if (phase === "intro") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[560px] rounded-[28px] bg-white px-9 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-[#F4F1FB] text-primary">
            <Sparkles className="size-7" aria-hidden />
          </div>
          <p className="mt-5 text-sm font-extrabold uppercase tracking-[0.16em] text-teal-600">{c("introKicker")}</p>
          <h1 className="mt-2 font-heading text-[32px] font-bold text-[#1C1733]">{c("introTitle", { name })}</h1>
          <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-[#5B5470]">
            {c("introBody")}
          </p>
          <button
            type="button"
            onClick={() => setPhase(consentState === "active" ? "assent" : "guardianConsent")}
            className="mt-7 inline-flex items-center gap-2.5 rounded-full bg-gradient-primary px-8 py-4 text-lg font-bold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {c("introCta", { name })} <ArrowRight className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => router.push("/parent/home")}
            className="ml-0 mt-3 block w-full text-sm font-bold text-[#7A728D] hover:underline sm:ml-4 sm:inline sm:w-auto"
          >
            {c("saveLater")}
          </button>
        </div>
      </div>
    );
  }

  // ── Guardian consent BEFORE the child's activities (M06). The activities
  // collect the child's own responses; the server refuses the run without an
  // active consent, and this beat collects it honestly — an authenticated
  // guardian's explicit attestation, recorded as exactly that (never as a
  // signed form), with the surface named in the ledger's evidence.
  if (phase === "guardianConsent") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[560px] rounded-[28px] bg-white px-9 py-10 text-left shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <p className="text-sm font-extrabold uppercase tracking-[0.16em] text-teal-600">{t("consentGate.kicker")}</p>
          <h1 className="mt-2 font-heading text-[28px] font-bold text-[#1C1733]">{t("consentGate.title", { name })}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#5B5470]">{t("consentGate.body", { name })}</p>
          <ul className="mt-4 space-y-2 text-[14px] leading-relaxed text-[#5B5470]">
            <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />{t("consentGate.point1", { name })}</li>
            <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />{t("consentGate.point2")}</li>
            <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />{t("consentGate.point3")}</li>
          </ul>
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-[#E5E0F2] p-4 text-[14px] font-semibold leading-relaxed text-[#1C1733]">
            <input
              type="checkbox"
              checked={attested}
              onChange={(event) => setAttested(event.target.checked)}
              className="mt-1 size-4 accent-[--color-primary]"
            />
            {t("consentGate.attest", { name })}
          </label>
          {consentErr ? (
            <p role="alert" className="mt-3 text-[13px] font-bold text-rose-700">{t("consentGate.error")}</p>
          ) : null}
          <button
            type="button"
            disabled={!attested || consentBusy}
            onClick={() => void grantGuardianConsent()}
            className="mt-5 inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-gradient-primary px-8 py-4 text-lg font-bold text-white shadow-purple disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {consentBusy ? t("consentGate.saving") : t("consentGate.cta")}
          </button>
          <button
            type="button"
            onClick={() => router.push("/parent/home")}
            className="mt-3 block w-full text-center text-sm font-bold text-[#7A728D] hover:underline"
          >
            {t("consentGate.notNow")}
          </button>
        </div>
      </div>
    );
  }

  // ── Learner waiting state (board 1e): the server's readiness gate said a
  // grown-up still owes required input. NEUTRAL and child-safe by design:
  // no blame, no admin vocabulary, no adult names, no error styling — just a
  // calm "getting it ready" with a refresh affordance (start() re-checks the
  // server; the gate opens the moment the inputs are confirmed).
  if (phase === "waiting") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[560px] rounded-[28px] bg-white px-9 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-4 w-[92px]" aria-hidden />
          <h1 className="font-heading text-[clamp(26px,4vw,34px)] font-semibold text-[#1C1733]">{tw("title")}</h1>
          <p className="mx-auto mt-3 max-w-md text-lg leading-relaxed text-[#5B5470]">{tw("body")}</p>
          <button
            type="button"
            onClick={() => void start()}
            className="mt-7 min-h-[56px] rounded-full bg-gradient-primary px-8 font-heading text-lg font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {tw("refresh")}
          </button>
        </div>
      </div>
    );
  }

  // ── Assent beat: the learner's own yes. "Not now" is a SAFE EXIT —
  // celebrated, never penalized, nothing recorded. Every beat now shares the
  // light shell — intro, discovery, and the item run alike.
  if (phase === "assent" || phase === "declined") {
    if (phase === "declined") {
      return (
        <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
          <div className="max-w-[560px] rounded-[28px] bg-white p-9 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
            <h1 className="font-heading text-[30px] font-bold text-[#1C1733]">{t("declinedTitle")}</h1>
            <p className="mx-auto mt-3 max-w-md text-lg leading-relaxed text-[#5B5470]">
              {c("declinedBody", { name })}
            </p>
            <button
              type="button"
              onClick={() => router.push("/parent/home")}
              className="mt-7 rounded-full bg-gradient-primary px-8 py-4 font-heading text-lg font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {c("backHome")}
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[640px] rounded-[28px] bg-white p-9 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-4 w-[92px]" aria-hidden />
          <h1 className="font-heading text-[clamp(26px,4vw,38px)] font-semibold text-[#1C1733]">
            {t("assentTitle", { name })}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-lg leading-relaxed text-[#5B5470]">
            {t("assentSub")}
          </p>
          {assentInfo && (
            <p className="mx-auto mt-3 max-w-md rounded-[18px] bg-[#F4F1FB] p-4 text-[15px] leading-relaxed text-[#5B5470]">
              {t("assentMore")}
            </p>
          )}
          <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => setPhase("access")}
              className="min-h-[56px] rounded-full bg-gradient-primary px-8 font-heading text-xl font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("assentYes")}
            </button>
            <button
              type="button"
              onClick={() => setAssentInfo((v) => !v)}
              className="min-h-[56px] rounded-full border-2 border-[#E7E2F5] px-6 font-bold text-[#5B5470] hover:border-[#C9BFEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("assentTellMe")}
            </button>
            <button
              type="button"
              onClick={() => setPhase("declined")}
              className="min-h-[56px] rounded-full border-2 border-[#E7E2F5] px-6 font-bold text-[#5B5470] hover:border-[#C9BFEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("assentNotNow")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Access check beat: how the learner wants to answer + read-aloud.
  // Drives PRESENTATION only — never an ability signal (ADR 0009 §4).
  if (phase === "access") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="w-full max-w-[720px] rounded-[28px] bg-white p-9 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <h1 className="font-heading text-[clamp(24px,3.5vw,34px)] font-semibold text-[#1C1733]">{t("accessTitle")}</h1>
          <p className="mt-2 text-lg text-[#5B5470]">{t("accessSub")}</p>
          <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {RESPONSE_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={responseMode === m.id}
                onClick={() => setResponseMode(m.id)}
                className={cn(
                  "flex min-h-[76px] items-center gap-4 rounded-[20px] border-[3px] p-4 text-left text-xl font-semibold text-[#1C1733] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  responseMode === m.id
                    ? "border-[#7C3AED] bg-[#F4F1FB]"
                    : "border-[#E7E2F5] bg-white hover:border-[#C9BFEA]",
                )}
              >
                <span className="text-3xl" aria-hidden>{m.emoji}</span> {t(m.labelKey)}
              </button>
            ))}
          </div>
          <p className="mt-7 font-heading text-xl font-semibold text-[#1C1733]">{t("readAloudTitle")}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-3">
            {([
              ["always", t("readAloudAlways")],
              ["onRequest", t("readAloudOnRequest")],
              ["off", t("readAloudOff")],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={readAloud === id}
                onClick={() => setReadAloud(id)}
                className={cn(
                  "min-h-[56px] rounded-full border-[3px] px-6 text-lg font-semibold text-[#1C1733] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  readAloud === id ? "border-[#7C3AED] bg-[#F4F1FB]" : "border-[#E7E2F5] bg-white hover:border-[#C9BFEA]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!responseMode}
            onClick={start}
            className={cn(
              "mt-8 min-h-[56px] rounded-full px-9 font-heading text-xl font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
              responseMode
                ? "bg-gradient-primary text-white shadow-purple"
                : "cursor-not-allowed bg-[#EFEBFA] text-[#A79FC0]",
            )}
          >
            {t("letsStart")} <ArrowRight className="ml-1 inline size-5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  if (phase === "loading" || phase === "finalizing") {
    return (
      <div className={cn(SHELL, "items-center justify-center")}>
        <p className="text-lg font-semibold text-[#5B5470]">
          {phase === "loading" ? t("settingUp") : t("buildingProfile")}
        </p>
      </div>
    );
  }

  if (phase === "finalizeError") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[480px] rounded-[24px] bg-white px-8 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <h1 className="font-heading text-2xl font-bold">{t("finalizeErrorTitle")}</h1>
          <p className="mt-2 text-[#5B5470]">
            {c("finalizeErrorBody", { name })}
          </p>
          <button
            type="button"
            onClick={() => { if (sessionId) void finish(sessionId); }}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-7 py-3.5 font-bold text-white shadow-purple"
          >
            {t("finalizeErrorRetry")} <ArrowRight className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => router.push("/parent/home")}
            className="mt-3 block w-full text-sm font-bold text-[#7A728D] hover:underline"
          >
            {c("finalizeErrorHome")}
          </button>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[480px] rounded-[24px] bg-white px-8 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <h1 className="font-heading text-2xl font-bold">{t("startErrorTitle")}</h1>
          <p className="mt-2 text-[#5B5470]">{t("startErrorBody")}</p>
          <button
            type="button"
            onClick={() => router.push("/parent/home")}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-7 py-3.5 font-bold text-white shadow-purple"
          >
            {c("startErrorHome")}
          </button>
        </div>
      </div>
    );
  }

  // ── Content-capability refusal (bank_insufficient / adult unsupported):
  // the server refused because no reviewed bank can measure this grade band
  // yet. DETERMINISTIC — a retry can never clear it — so the card tells the
  // truth: nothing went wrong on the parent's end, nothing needs retrying,
  // and the step unlocks by itself once reviewed content for the grade
  // ships. No retry button (retry theater), no legacy quiz hand-off (it
  // cannot measure ability and is barred in production).
  if (phase === "unsupported") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[520px] rounded-[28px] bg-white px-9 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-4 w-[92px]" aria-hidden />
          <h1 className="font-heading text-[clamp(22px,3.4vw,26px)] font-semibold text-[#1C1733]">
            {t("unsupportedTitle", { name })}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-[#5B5470]">
            {c("unsupportedBody", { name })}
          </p>
          <button
            type="button"
            onClick={() => router.push("/parent/home")}
            className="mt-7 min-h-[52px] rounded-full bg-gradient-primary px-8 font-heading text-lg font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {c("unsupportedHome")}
          </button>
        </div>
      </div>
    );
  }

  // ── llm_required PAUSE (ADR 0014 Decision 5): the question maker could not
  // produce a presentation, so the server answered a typed 503 and committed
  // NOTHING — no bank item was quietly served in its place. Resumable by
  // design: the spot is saved and "Try again" replays the identical request.
  if (phase === "paused") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[520px] rounded-[28px] bg-white px-9 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <div className="text-5xl" aria-hidden>🔧</div>
          <h1 className="mt-3 font-heading text-[clamp(22px,3.4vw,26px)] font-semibold text-[#1C1733]">
            {t("pauseTitle")}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-[#5B5470]">
            {t("pauseBody")}
          </p>
          <button
            type="button"
            onClick={() => void retryPaused()}
            className="mt-7 min-h-[52px] rounded-full bg-gradient-primary px-8 font-heading text-lg font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("pauseRetry")}
          </button>
          <button
            type="button"
            onClick={() => router.push("/parent/home")}
            className="mt-3 block w-full text-sm font-bold text-[#7A728D] hover:underline"
          >
            {c("pauseExit")}
          </button>
        </div>
      </div>
    );
  }

  // ── Exit ticket beat (design `AivoBaselineStage`): the learner's own read
  // on the session — self-report evidence, never scored, feeds learner voice.
  if (phase === "exitTicket") {
    const FACES = [
      { id: "great" as const, emoji: "😄", label: t("exitGreat") },
      { id: "okay" as const, emoji: "🙂", label: t("exitOkay") },
      { id: "tough" as const, emoji: "😮‍💨", label: t("exitTough") },
    ];
    const WORKED = [t("exitWorkedOwn"), t("exitWorkedTogether"), t("exitWorkedBreaks"), t("exitWorkedRead")];
    return (
      <div className={cn(STAGE, "items-center justify-center px-6 text-center")}>
        <div className="w-full max-w-[640px] rounded-[28px] bg-white p-9 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-4 w-[84px]" aria-hidden />
          <h1 className="font-heading text-[clamp(24px,3.5vw,34px)] font-semibold text-[#1C1733]">
            {t("exitTitle", { name })}
          </h1>
          <div className="mt-6 flex justify-center gap-4">
            {FACES.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={exitFeeling === f.id}
                onClick={() => setExitFeeling(exitFeeling === f.id ? undefined : f.id)}
                className={cn(
                  "flex min-h-[96px] min-w-[110px] flex-col items-center justify-center gap-1.5 rounded-[20px] border-[3px] text-lg font-semibold text-[#1C1733] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  exitFeeling === f.id
                    ? "border-[#7C3AED] bg-[#F4F1FB]"
                    : "border-[#E7E2F5] bg-white hover:border-[#C9BFEA]",
                )}
              >
                <span className="text-4xl" aria-hidden>{f.emoji}</span> {f.label}
              </button>
            ))}
          </div>
          <p className="mt-7 font-heading text-xl font-semibold text-[#1C1733]">{t("exitWorkedTitle")}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-3">
            {WORKED.map((w) => {
              const selected = exitWorked.includes(w);
              return (
                <button
                  key={w}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setExitWorked((cur) => (selected ? cur.filter((x) => x !== w) : [...cur, w]))
                  }
                  className={cn(
                    "min-h-[52px] rounded-full border-[3px] px-6 text-lg font-semibold text-[#1C1733] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                    selected ? "border-[#7C3AED] bg-[#F4F1FB]" : "border-[#E7E2F5] bg-white hover:border-[#C9BFEA]",
                  )}
                >
                  {w}
                </button>
              );
            })}
          </div>
          <p className="mx-auto mt-5 max-w-md text-[15px] text-[#5B5470]">
            {t("exitNote")}
          </p>
          <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={submitExitTicket}
              className="min-h-[56px] rounded-full bg-gradient-to-r from-[#7C3AED] to-[#9333EA] px-9 font-heading text-xl font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("exitDone")}
            </button>
            <button
              type="button"
              onClick={submitExitTicket}
              className="min-h-[56px] rounded-full border-2 border-[#E7E2F5] px-6 font-bold text-[#5B5470] hover:border-[#C9BFEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("exitSkip")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // FX01: "Here is where you start" sits between finalize and done.
  if (phase === "result") {
    return (
      <div className={cn(SHELL, "place-items-center grid px-6")}>
        <BaselineResultCards
          learnerId={learnerId}
          audience={isLearner ? "learner" : "parent"}
          name={name}
          earlyDone={earlyDone}
          onContinue={() => setPhase("done")}
        />
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className={cn(SHELL, "place-items-center grid px-6")}>
        <div className="max-w-[520px] rounded-[28px] bg-white px-9 py-11 text-center shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          {/* Early-done = the learner said "not sure yet" twice in a row and the
              server stopped ("we have what we need at this level"). Its own
              copy on purpose: "we adapted N activities" would present a run the
              learner opted out of as a completed measurement. */}
          <h1 className="font-heading text-[32px] font-bold">
            {earlyDone ? t("earlyDoneTitle") : t("doneTitle")}
          </h1>
          <p className="mx-auto mb-5 mt-2 max-w-md text-base leading-relaxed text-[#5B5470]">
            {earlyDone ? t("earlyDoneBody") : c("doneBody", { count: answered, name })}
          </p>
          <button
            type="button"
            onClick={() => router.push(`/onboarding/brain-review?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`)}
            className="inline-flex items-center gap-2.5 rounded-full bg-gradient-primary px-8 py-4 text-lg font-bold text-white shadow-purple"
          >
            {c("doneCta")} <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  // phase === "item" — the calm stage: no correctness reveal, no timers,
  // confirm-before-commit, neutral toast, the amber TOGETHER hint during the
  // supported retest. Light theme by product decision — the original dark
  // stage read as gloomy, not calm.
  return (
    <div className={STAGE}>
      <header className="flex items-center justify-between px-6 py-5 sm:px-8">
        <span className="flex items-center gap-2.5 rounded-full bg-white px-4 py-2 text-sm font-bold text-[#5B5470] shadow-[0_2px_12px_rgba(60,40,110,0.10)]">
          <img src="/assets/cloud-coach.png" alt="" className="w-[30px]" aria-hidden /> Discovery
        </span>
        <div className="flex items-center gap-2.5">
          {readAloud !== "off" && item?.prompt && (
            <button
              type="button"
              onClick={() => speak(item.prompt)}
              className="rounded-full bg-white px-4 py-2 text-sm font-bold text-[#5B5470] shadow-[0_2px_12px_rgba(60,40,110,0.10)] hover:text-[#1C1733] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("readToMe")}
            </button>
          )}
          <span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-[#5B5470] shadow-[0_2px_12px_rgba(60,40,110,0.10)]">
            {t("done", { count: answered })}
          </span>
          <button
            type="button"
            onClick={() => router.push("/parent/home")}
            className="rounded-full bg-white px-4 py-2 text-sm font-bold text-[#5B5470] shadow-[0_2px_12px_rgba(60,40,110,0.10)] hover:text-[#1C1733] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {c("finishLater")}
          </button>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-6 pb-16 sm:px-10">
        <div className="w-full max-w-[840px]">
          {/* Four-area Discovery: the learner's per-area progress. Coverage
              STATES only (no grades, no gap language, no psychometrics) — the
              current section is highlighted. Omitted on a legacy session. */}
          {discovery && <DiscoveryProgress coverage={discovery} currentArea={item?.section ?? null} />}
          {inRetest.current && (
            <p className="mb-3 text-center text-sm font-extrabold uppercase tracking-[0.18em] text-amber-600">
              {t("togetherHint")}
            </p>
          )}
          {/* Ungraded framing, learner context only: the parent session already
              carries it in the intro they read; the learner sees the stage. */}
          {isLearner && (
            <p className="mb-2 text-right text-xs font-extrabold text-[#8A83A0]">
              {t("learner.ungradedNote")}
            </p>
          )}
          <div className="rounded-[28px] bg-white p-[clamp(18px,3vw,34px)] shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
            {/* What this item is about + where it came from. Both are SERVER
                facts (area key from the item's curriculum metadata, provenance
                from the frozen serving row per ADR 0014 Decision 5) — the chip
                is omitted rather than guessed when the server sent neither. */}
            {(areaLabel(item?.area) || provenanceChip(item)) && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {areaLabel(item?.area) && (
                  <span className="rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-extrabold text-[#5B21B6]">
                    {areaLabel(item?.area)}
                  </span>
                )}
                {provenanceChip(item) && (
                  <span
                    className="rounded-full border border-[#E2E8F0] px-3 py-1 font-mono text-[11px] font-bold text-[#64748B]"
                    title={t("provenanceHint")}
                  >
                    {provenanceChip(item)}
                  </span>
                )}
              </div>
            )}
            <div className="font-heading text-[clamp(23px,3.4vw,38px)] font-semibold leading-snug text-[#1C1733]">
              {item?.prompt}
            </div>
            <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {item?.choices.map((c) => {
                const selected = pendingChoice === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={busy}
                    aria-pressed={selected}
                    onClick={() => setPendingChoice(selected ? null : c.id)}
                    className={cn(
                      "flex min-h-[110px] w-full items-center rounded-[20px] border-[3px] p-5 text-left text-2xl font-semibold text-[#1C1733] transition-all disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                      selected
                        ? "border-[#7C3AED] bg-[#F4F1FB]"
                        : "border-[#E7E2F5] bg-white hover:border-[#C9BFEA]",
                    )}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                disabled={!pendingChoice || busy}
                onClick={() => void commit()}
                className={cn(
                  "min-h-[56px] rounded-full px-9 font-heading text-xl font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  pendingChoice && !busy
                    ? "bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white shadow-purple"
                    : "cursor-not-allowed bg-[#EFEBFA] text-[#A79FC0]",
                )}
              >
                {t("confirmAnswer")} <Check className="ml-1 inline size-5" aria-hidden />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={skip}
                className="min-h-[56px] rounded-full border-2 border-[#E7E2F5] px-6 text-lg font-bold text-[#5B5470] hover:border-[#C9BFEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t("skipThisOne")}
              </button>
            </div>
          </div>
          <div aria-live="polite" className="mt-4 h-7 text-center">
            {toast && (
              <span className="rounded-full bg-white px-5 py-1.5 text-[15px] font-bold text-[#5B5470] shadow-[0_2px_12px_rgba(60,40,110,0.10)]">
                {toast}
              </span>
            )}
            {!toast && resumed && (
              <span className="rounded-full bg-white px-5 py-1.5 text-[15px] font-bold text-[#5B5470] shadow-[0_2px_12px_rgba(60,40,110,0.10)]">
                {t("welcomeBack", { name })}
              </span>
            )}
          </div>
        </div>
      </main>

      {/* ── Break overlay: a calm pause, learner-controlled, never a penalty ── */}
      {showBreak && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-[#1C1733]/45 px-6" role="dialog" aria-label="Break time">
          <div className="w-full max-w-[520px] rounded-[28px] bg-white p-8 text-center shadow-[0_20px_50px_rgba(60,40,110,0.24)]">
            <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-3 w-[84px]" aria-hidden />
            <h2 className="font-heading text-[28px] font-semibold text-[#1C1733]">{t("breakTitle")}</h2>
            <p className="mx-auto mt-2 max-w-sm text-lg leading-relaxed text-[#5B5470]">
              {t("breakBody")}
            </p>
            <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => {
                  breaksTaken.current += 1;
                  setShowBreak(false);
                }}
                className="min-h-[56px] rounded-full bg-[#06B6D4] px-8 font-heading text-lg font-semibold text-[#04303a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t("breakBreather")}
              </button>
              <button
                type="button"
                onClick={() => setShowBreak(false)}
                className="min-h-[56px] rounded-full border-2 border-[#E7E2F5] px-7 text-lg font-bold text-[#5B5470] hover:border-[#C9BFEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t("breakKeepGoing")}
              </button>
              <button
                type="button"
                onClick={async () => {
                  // Four-area Discovery: "Finish later" durably pauses the
                  // bundle server-side (paused_at / breaks_taken, never scored)
                  // so the learner picks up exactly where they left off. On a
                  // legacy session (no discovery) it simply navigates away, as
                  // before. Navigation happens regardless — a pause that fails to
                  // reach the server must never trap the family on this screen.
                  if (sessionId && discovery) {
                    try {
                      await pauseAdaptiveBaseline(learnerId, sessionId, "finish_later");
                    } catch {
                      /* best-effort; the in-progress bundle resumes on return */
                    }
                  }
                  router.push("/parent/home");
                }}
                className="min-h-[56px] rounded-full border-2 border-[#E7E2F5] px-6 text-base font-bold text-[#5B5470] hover:border-[#C9BFEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t("breakFinishLater")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
