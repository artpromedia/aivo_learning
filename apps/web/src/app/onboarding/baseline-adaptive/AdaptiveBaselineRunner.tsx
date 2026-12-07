"use client";

import { DiscoveryLearner } from "@/components/discovery/player/DiscoveryLearner";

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
import styles from "@/components/assessment/FlowSurface.module.css";
import { ChoiceShell, ChoiceShellCard, ChoiceShellPrompt } from "@/components/assessment/choice-shell";
import { useRouter, useSearchParams } from "next/navigation";
import { BaselineResultCards } from "@/components/onboarding/BaselineResultCards";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  Hand,
  Keyboard,
  Mic,
  MessageSquare,
  ToggleLeft,
  UsersRound,
  Wrench,
  Smile,
  Meh,
  Heart,
  Check,
  Sparkles,
  Pause,
  WifiOff,
  Coffee,
  Palette,
  ShieldAlert,
} from "lucide-react";
import { DialogTrap } from "@aivo/overlay-kit";
import { cn } from "@/lib/cn";
import {
  ASSESSMENT_CAPABILITY_DENIED,
  BASELINE_ACCESS_CONTEXT_UNAVAILABLE,
  BASELINE_PREREQUISITES_INCOMPLETE,
  COPPA_CONSENT_REQUIRED,
  GUARDIAN_CONSENT_REQUIRED,
  startAdaptiveBaseline,
  respondAdaptiveBaseline,
  skipAdaptiveBaselineItem,
  finalizeAdaptiveBaseline,
  pauseAdaptiveBaseline,
  isBaselineItemUnavailable,
  provenanceChip,
  BASELINE_MODE_NOT_AVAILABLE,
  type BaselineAccessContextWire,
  type BaselineExitTicket,
  type RenderItem,
  type RespondBaselineResult,
  type StartBaselineResult,
  classifyRunWriteFailure,
  finalizeFailureFrom,
  type FinalizeFailure,
} from "@/lib/api/baseline-new";
import { makeBaselineOperationId } from "@/lib/api/school-proctoring";
import type { DiscoveryBundleCoverage } from "@aivo/aivo-intelligence-contracts";
import { DiscoveryProgress } from "./DiscoveryProgress";
import { classifyBaselineStartError } from "@/lib/onboarding/baseline-routing";
import { learnerNameParam } from "@/lib/onboarding/learner-name";
import { getConsentStatus, grantConsent } from "@/lib/api";
import { AiUseDisclosure } from "@/components/consent/AiUseDisclosure";
import { aiDisclosureEvidenceRef, ENROLLMENT_CONSENT_SCOPE } from "@/lib/consent/enrollment-ai-consent";
import {
  CommunicationBoard,
  StudioCommunicationContext,
  type CommunicationBoardSymbol,
} from "@aivo/studio-slices/web/access";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import {
  LearnerAccessInputProvider,
  useLearnerAccessTarget,
} from "@/components/learner/access/LearnerAccessInputProvider";
import type { ChoiceShellOptionDecoratorProps } from "@/components/assessment/choice-shell";

/** Break-offer cadence — mirrors @aivo/adaptive-baseline BASELINE_BREAK_EVERY. */
const BREAK_EVERY = 5;

/**
 * Who is holding the device. The runner was written for the PARENT onboarding
 * session, so its copy hands work over ("Parent part complete", "hand off the
 * device") and its finish sends the reader to the plan — all wrong in a
 * learner's own session at /learner/baseline (design `Baseline
 * Warm-up.dc.html`, which is the learner-context flow) or in a school-proctored
 * session at /discovery/[learnerId] (`context="school_proctor"`).
 */
export type BaselineRunnerContext = "parent" | "learner" | "school_proctor";

export interface AdaptiveBaselineRunnerProps {
  context?: BaselineRunnerContext;
  canOpenTeamPreparation?: boolean;
  /** Authenticated school facilitator display name (`context === "school_proctor"`). */
  facilitatorName?: string;
  /** Optional prop overrides for `/discovery/[learnerId]`. */
  learnerIdOverride?: string;
  learnerNameOverride?: string;
  exitHref?: string;
  /** When true, skip pre-run assent/access beats and resume the in-progress run immediately. */
  autoResume?: boolean;
  /** Runtime server-passed NEXT_PUBLIC_AIVO_DISCOVERY_PLAYER_ENABLED flag (STU-08 pattern). */
  discoveryPlayerEnabled?: boolean;
}

const PROCTOR_FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

function isPolicyWithdrawnCode(code: string | undefined): boolean {
  return code === ASSESSMENT_CAPABILITY_DENIED;
}

function isConsentOrFamilyWaitCode(code: string | undefined): boolean {
  return (
    code === COPPA_CONSENT_REQUIRED ||
    code === GUARDIAN_CONSENT_REQUIRED ||
    code === BASELINE_PREREQUISITES_INCOMPLETE
  );
}

const TRANSIENT_PROCTOR_CODES = new Set([
  "SERVICE_UNREACHABLE",
  "SERVICE_UNCONFIGURED",
  "ADAPTIVE_BASELINE_UNAVAILABLE",
  "TIMEOUT",
  "NETWORK",
  "SVC_500",
  "SVC_502",
  "SVC_503",
  "SVC_504",
  "finalize_failed",
]);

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

const SHELL = `${styles.surface} font-sans flex min-h-screen flex-col bg-canvas text-ink`;
// The learner-facing item beats keep the calm-stage MECHANICS (no correctness
// reveal, no timers, no XP) but run on the same light gradient as the rest of
// onboarding — the original near-black stage (#1e1b4b) read as gloomy on real
// parent devices ("the background is too dark"), not calm.
const STAGE = SHELL;

/** Response-mode choices for the access check beat (design spec §5 subset + AAC/switch). */
const RESPONSE_MODES = [
  { id: "touch", labelKey: "modeTouch", fallbackLabel: "Tap or click", icon: Hand },
  { id: "keyboard", labelKey: "modeKeyboard", fallbackLabel: "Keyboard", icon: Keyboard },
  { id: "speech", labelKey: "modeSpeech", fallbackLabel: "Voice", icon: Mic },
  { id: "partner", labelKey: "modePartner", fallbackLabel: "With a helper", icon: UsersRound },
  { id: "aac", labelKey: "modeAac", fallbackLabel: "AAC device", icon: MessageSquare },
  { id: "switch", labelKey: null, fallbackLabel: "Switch access", icon: ToggleLeft },
] as const;

type DiscoveryThemeId = "plain" | "space" | "nature" | "sports" | "art";

const DISCOVERY_THEMES: ReadonlyArray<{
  id: DiscoveryThemeId;
  label: string;
  surfaceClass: string;
  badgeClass: string;
}> = [
  { id: "plain", label: "Plain", surfaceClass: "bg-canvas", badgeClass: "border-default bg-white text-ink" },
  { id: "space", label: "Space", surfaceClass: "bg-indigo-50/70", badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-900" },
  { id: "nature", label: "Nature", surfaceClass: "bg-emerald-50/70", badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-900" },
  { id: "sports", label: "Sports", surfaceClass: "bg-sky-50/70", badgeClass: "border-sky-200 bg-sky-50 text-sky-900" },
  { id: "art", label: "Art", surfaceClass: "bg-amber-50/70", badgeClass: "border-amber-200 bg-amber-50 text-amber-900" },
];

function BaselineAACOptionDecorator({
  option,
  disabled,
  onActivate,
  children,
}: ChoiceShellOptionDecoratorProps) {
  const access = useLearnerAccessTarget(
    `baseline-choice-${option.id}`,
    option.label,
    onActivate,
    !disabled,
  );
  return <>{children({ ref: access.ref, highlighted: access.isHighlighted })}</>;
}

function BaselineAccessButton({
  targetId,
  label,
  disabled,
  onClick,
  className,
  testId,
  children,
}: {
  targetId: string;
  label: string;
  disabled?: boolean;
  onClick: () => void;
  className: string;
  testId?: string;
  children: React.ReactNode;
}) {
  const access = useLearnerAccessTarget(targetId, label, onClick, !disabled);
  return (
    <button
      ref={access.ref}
      type="button"
      data-testid={testId}
      data-aac-highlighted={access.isHighlighted ? "true" : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(className, access.isHighlighted && "ring-[3px] ring-action ring-offset-2")}
    >
      {children}
    </button>
  );
}

function LegacyAdaptiveBaselineRunner({
  context = "parent",
  facilitatorName,
  learnerIdOverride,
  learnerNameOverride,
  exitHref,
  autoResume = false,
}: AdaptiveBaselineRunnerProps = {}) {
  const t = useTranslations("assessmentEcosystem.baseline");
  const tp = useTranslations("assessmentEcosystem.baseline.proctor");
  const tw = useTranslations("learner.waiting");
  // The typed finalize failures share their wording with the native runner
  // (one reviewed string per class, in every locale).
  const tm = useTranslations("mobile.pages.baseline");
  const [finalizeFailure, setFinalizeFailure] = React.useState<FinalizeFailure | null>(null);
  const tc = useTranslations("common");
  const tOnboarding = useTranslations("onboarding");
  const tOffline = useTranslations("staffIep.case.header.saveChip");
  const isLearner = context === "learner";
  const isSchoolProctor = context === "school_proctor";
  // LJ WS3 / C-A4: the serving provenance chip ("reviewed_bank · frozen item
  // 4") is engineering text. Learner and parent surfaces never show it; the
  // school facilitator's proctored view keeps it for support.
  const showProvenance = isSchoolProctor;
  /** Context-aware copy: learner variant when one exists, shared string otherwise. */
  const c = React.useCallback(
    (key: string, values?: Record<string, string | number>) =>
      (isLearner || isSchoolProctor) && LEARNER_COPY_KEYS.has(key)
        ? t(`learner.${key}`, values)
        : t(key, values),
    [isLearner, isSchoolProctor, t],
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
  const learnerId = learnerIdOverride ?? params.get("learnerId") ?? "";
  // The translated stand-ins are copy for this screen; the links onwards
  // carry only a real name (an override or the one in the link).
  const givenName = learnerNameOverride || params.get("name") || "";
  const name = givenName || (isSchoolProctor ? tc("aLearner") : tOnboarding("yourChild"));
  const homeHref = exitHref ?? "/parent/home";
  const staffDisplayName = facilitatorName?.trim() || params.get("staffName")?.trim() || "Staff";

  const [item, setItem] = React.useState<RenderItem | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [answered, setAnswered] = React.useState(0);
  const [phase, setPhase] = React.useState<
    | "intro" | "guardianConsent" | "assent" | "access" | "loading" | "item" | "exitTicket"
    | "finalizing" | "finalizeError" | "result" | "done" | "declined" | "error" | "waiting"
    // 503 access_context_unavailable: required learning supports could not be
    // loaded and no unexpired snapshot exists — recoverable retry state, never
    // offline and never a non-retryable dead end.
    | "accessContextUnavailable"
    // ADR 0014 Decision 5, llm_required: the question maker could not produce
    // a presentation. A TYPED, RESUMABLE pause — never a silent reviewed-bank
    // substitution, and never the generic error card, because nothing failed
    // for the learner and nothing was lost.
    | "paused"
    // The bank cannot measure this learner's grade band (503 bank_insufficient
    // — e.g. the approved production bank refusing "Grade 7"/"Grade 10"
    // learners until the K-12 v2 bank passes human curriculum review), or no
    // qualified adult instrument exists. NON-RETRYABLE by nature.
    | "unsupported"
    // School proctor terminal states (Decisions 5 & 6):
    | "proctorFinished"
    | "policyWithdrawn"
    | "consentWithdrawn"
  >(isSchoolProctor ? (autoResume ? "loading" : "assent") : "intro");
  const [busy, setBusy] = React.useState(false);
  // COPPA ordering (M06): the child's activities collect the CHILD's own
  // responses, so the guardian's consent must exist BEFORE they begin — the
  // server refuses the run otherwise. "unknown" until the ledger answers;
  // learner and school_proctor contexts never attest guardian consent here
  // (and the server gate still holds on every write).
  const [consentState, setConsentState] = React.useState<"unknown" | "needed" | "active">(
    isLearner || isSchoolProctor ? "active" : "unknown",
  );
  const [attested, setAttested] = React.useState(false);
  const [consentBusy, setConsentBusy] = React.useState(false);
  const [consentErr, setConsentErr] = React.useState(false);
  React.useEffect(() => {
    if (isLearner || isSchoolProctor || !learnerId) return;
    let alive = true;
    void getConsentStatus(learnerId).then((res) => {
      if (!alive) return;
      if (res.status === "success" && res.data) setConsentState(res.data.active ? "active" : "needed");
      else setConsentState("needed");
    });
    return () => { alive = false; };
  }, [isLearner, isSchoolProctor, learnerId]);
  // Consent already on file (or the ledger answered while the card was open):
  // continue straight to the child's assent — never re-ask.
  React.useEffect(() => {
    if (phase === "guardianConsent" && consentState === "active") setPhase("assent");
  }, [phase, consentState]);
  // Deep link from the readiness blocker (`step=consent`): open straight on
  // the consent step once the ledger confirms consent is still missing.
  const openAtStep = params.get("step");
  React.useEffect(() => {
    if (!isSchoolProctor && openAtStep === "consent" && phase === "intro" && consentState === "needed") {
      setPhase("guardianConsent");
    }
  }, [isSchoolProctor, openAtStep, phase, consentState]);

  const grantGuardianConsent = async () => {
    if (consentBusy || !attested) return;
    setConsentBusy(true);
    setConsentErr(false);
    // The one enrollment consent (owner decision 2026-12-03): the AI-use
    // disclosure sits above the agreement, so the grant records
    // `third_party_ai` with the base scope and names the text version.
    const res = await grantConsent(learnerId, undefined, "in_app_attestation", {
      scope: ENROLLMENT_CONSENT_SCOPE,
      evidenceRef: aiDisclosureEvidenceRef("web/onboarding/baseline-adaptive#guardian-consent"),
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
  // Idempotent operationId preserved across offline retries for the active item.
  const activeOperationId = React.useRef<string | null>(null);
  const [connectionLost, setConnectionLost] = React.useState<{
    retry: () => Promise<void>;
    heldChoiceLabel: string | null;
  } | null>(null);
  // The run ended on the server's early-done signal (two skips in a row) —
  // the completion screen owes that its own copy.
  const [earlyDone, setEarlyDone] = React.useState(false);
  // LJ WS3 / C-A5: the server's warning that one more skip ends the run.
  const [skipWarning, setSkipWarning] = React.useState(false);
  const [assentInfo, setAssentInfo] = React.useState(false);
  const [responseMode, setResponseMode] = React.useState<string | null>(null);
  const [readAloud, setReadAloud] = React.useState<"always" | "onRequest" | "off">("onRequest");
  // Server-resolved adult/official access context (presentation only).
  const [accessContext, setAccessContext] = React.useState<BaselineAccessContextWire | null>(null);
  const [accessContextMessage, setAccessContextMessage] = React.useState<string | null>(null);
  const [aacBoard, setAacBoard] = React.useState<{
    locale: string;
    symbols: CommunicationBoardSymbol[];
  }>({ locale: "en", symbols: [] });
  const [aacSequence, setAacSequence] = React.useState<Array<{ id: string; label: string }>>([]);
  const aacModeActive = responseMode === "aac" || Boolean(accessContext?.requiresAAC);
  React.useEffect(() => {
    if (!aacModeActive || !learnerId || typeof fetch !== "function") return;
    let live = true;
    void (async () => {
      try {
        const res = await fetch(
          apiUrl(
            `/api/bff/assessment/api/assessments/accessibility-preferences/${encodeURIComponent(learnerId)}/aac-board`,
          ),
          { headers: { accept: "application/json", ...authHeaders() }, cache: "no-store" },
        );
        if (!res || !res.ok || typeof res.json !== "function") return;
        const doc = (await res.json()) as {
          locale?: unknown;
          symbols?: unknown;
        } | null;
        if (!live || !doc) return;
        const boardLocale = typeof doc.locale === "string" && doc.locale ? doc.locale : "en";
        const symbols = Array.isArray(doc.symbols)
          ? (doc.symbols as CommunicationBoardSymbol[]).filter(
              (s) => s && typeof s.id === "string" && typeof s.label === "string",
            )
          : [];
        setAacBoard({ locale: boardLocale, symbols });
      } catch {
        // Local core vocabulary remains available if the saved board is offline.
      }
    })();
    return () => {
      live = false;
    };
  }, [aacModeActive, learnerId]);
  // Child theme choice + plain/neutral option, respecting reducedMotion.
  const [discoveryTheme, setDiscoveryTheme] = React.useState<DiscoveryThemeId>("plain");
  const [themePickerOpen, setThemePickerOpen] = React.useState(false);
  // Independent sensory flags from server accessContext — never drop one when the other is set.
  const reducedMotion = Boolean(accessContext?.sensory?.reducedMotion);
  const reducedAudio = Boolean(accessContext?.sensory?.reducedAudio);
  const activeTheme = React.useMemo(
    () => DISCOVERY_THEMES.find((th) => th.id === discoveryTheme) ?? DISCOVERY_THEMES[0],
    [discoveryTheme],
  );
  // B14: the device microphone grant, attested on start when speech is the
  // chosen mode (the server admits speech only with it); a denial is shown
  // and speech stays unselected — never typing dressed as speech.
  const [micPermission, setMicPermission] = React.useState<"granted" | "denied" | "undetermined" | null>(null);
  const [accessNotice, setAccessNotice] = React.useState<string | null>(null);
  const [voiceFallbackPrompt, setVoiceFallbackPrompt] = React.useState(false);
  const switchToEquivalentInput = React.useCallback((mode: "touch" | "keyboard") => {
    setResponseMode(mode);
    setAccessNotice(null);
    setVoiceFallbackPrompt(false);
  }, []);
  const chooseResponseMode = React.useCallback(async (id: string) => {
    setAccessNotice(null);
    setVoiceFallbackPrompt(false);
    if (id !== "speech") {
      setResponseMode(id);
      return;
    }
    let granted: "granted" | "denied" | "undetermined" = "undetermined";
    try {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        granted = "granted";
      }
    } catch {
      granted = "denied";
    }
    setMicPermission(granted);
    if (granted === "granted") {
      setResponseMode("speech");
    } else {
      setResponseMode((current) => (current === "speech" ? null : current));
      setAccessNotice(t("accessStates.permissionDenied"));
      setVoiceFallbackPrompt(true);
    }
  }, [t]);
  // Confirm-before-commit: a choice is SELECTED first, then committed with
  // "That's my answer ✓" — no accidental submits, no correctness reveal.
  const [pendingChoice, setPendingChoice] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [resumed, setResumed] = React.useState(false);
  // Break offer state — a calm pause every BREAK_EVERY answers or on demand;
  // breaks are counted only as neutral REG telemetry (never a negative signal).
  const [showBreak, setShowBreak] = React.useState(false);
  const [inBreather, setInBreather] = React.useState(false);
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
  const firstActionAt = React.useRef<number | null>(null);
  const selectionRevisionCount = React.useRef<number>(0);
  const explicitPauseMs = React.useRef<number>(0);
  const pauseStartedAt = React.useRef<number | null>(null);
  const backgroundMs = React.useRef<number>(0);
  const hiddenStartedAt = React.useRef<number | null>(null);
  const readAloudUsedForItem = React.useRef<boolean>(false);
  const [supportOpened, setSupportOpened] = React.useState(false);
  // True once the server flips the run into the supported-retest phase — the
  // item on screen was served WITH support and its answer must carry
  // supported:true (the server 409s a mismatched marker).
  const inRetest = React.useRef(false);

  const isDecodingItem = React.useCallback((candidate: RenderItem | null | undefined): boolean => {
    // Local letter-sound rule (main) OR the server's B14 construct_restricted
    // marker on the frozen serving — either one keeps read-aloud off.
    return Boolean(candidate?.area === "letter_sounds" || candidate?.readAloudSuppressed);
  }, []);

  const resetItemTelemetry = React.useCallback(() => {
    shownAt.current = Date.now();
    firstActionAt.current = null;
    selectionRevisionCount.current = 0;
    explicitPauseMs.current = 0;
    pauseStartedAt.current = null;
    backgroundMs.current = 0;
    hiddenStartedAt.current = null;
    readAloudUsedForItem.current = false;
    activeOperationId.current = null;
    setSupportOpened(false);
    setAacSequence([]);
  }, []);

  React.useEffect(() => {
    setAacSequence([]);
  }, [item?.servedItemId]);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (hiddenStartedAt.current === null) hiddenStartedAt.current = Date.now();
      } else if (hiddenStartedAt.current !== null) {
        backgroundMs.current += Math.max(0, Date.now() - hiddenStartedAt.current);
        hiddenStartedAt.current = null;
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  React.useEffect(() => {
    if (showBreak) {
      if (pauseStartedAt.current === null) pauseStartedAt.current = Date.now();
    } else if (pauseStartedAt.current !== null) {
      explicitPauseMs.current += Math.max(0, Date.now() - pauseStartedAt.current);
      pauseStartedAt.current = null;
    }
  }, [showBreak]);

  const speak = React.useCallback(
    (text: string, candidate?: RenderItem | null) => {
      const targetItem = candidate !== undefined ? candidate : item;
      if (isDecodingItem(targetItem)) return;
      if (readAloud === "off" || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        readAloudUsedForItem.current = true;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
      } catch {
        /* read-aloud is best-effort */
      }
    },
    [readAloud, item, isDecodingItem],
  );

  // LJ WS3 / C-A1: a pre-reader must hear the answer choices, not only the
  // question. Queues the prompt and every choice label (one cancel, then each
  // utterance in order), under the same decoding-item and "off" rules as speak.
  const speakItem = React.useCallback(
    (candidate: RenderItem | null | undefined) => {
      if (!candidate || isDecodingItem(candidate)) return;
      if (readAloud === "off" || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const texts = [candidate.prompt, ...(candidate.choices ?? []).map((c) => c.label)].filter(
        (x): x is string => typeof x === "string" && x.trim().length > 0,
      );
      if (texts.length === 0) return;
      try {
        readAloudUsedForItem.current = true;
        window.speechSynthesis.cancel();
        for (const text of texts) window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
      } catch {
        /* read-aloud is best-effort */
      }
    },
    [readAloud, isDecodingItem],
  );

  /**
   * A guardian's consent is the missing step. A parent gets the consent form.
   * A learner session gets the neutral waiting screen, with no reason, and
   * school staff get their own calm stop: the form is neither the learner's
   * nor the school's to see or to answer.
   */
  function openConsentStep() {
    if (isLearner) {
      setPhase("waiting");
      return;
    }
    if (isSchoolProctor) {
      // School staff never see the family's consent form: a calm stop, and
      // the family carries on later.
      setShowBreak(false);
      setInBreather(false);
      setConnectionLost(null);
      setPhase("consentWithdrawn");
      return;
    }
    setConsentState("needed");
    setPhase("guardianConsent");
  }

  /**
   * A run write (answer, skip, pause, finalize) the server refused for a
   * reason that is a state, not an error. Returns true when it was handled.
   * These used to fall through to the generic error card: a consent withdrawn
   * mid-run looked like a broken service.
   */
  function handleRunWriteFailure(error: { code?: string } | undefined): boolean {
    switch (classifyRunWriteFailure(error)) {
      case "consent_required":
        // The run is parked with every answer kept; it resumes at the same
        // item once consent is on file.
        openConsentStep();
        return true;
      case "awaiting_finalization":
        // Nothing is left to answer: finalize THIS session, never start another.
        if (sessionId) void finish(sessionId);
        return true;
      case "state_conflict":
        // Another write changed the run: re-read it and continue from there.
        void start();
        return true;
      default:
        return false;
    }
  }

  /**
   * Handle school-proctor mid-run policy withdrawal, guardian consent withdrawal,
   * and transient offline reachability errors uniformly across start / respond /
   * skip / pause / finalize. Returns `true` when handled.
   */
  function handleSchoolProctorWriteFailure(
    code: string | undefined,
    retryFn: () => Promise<void>,
    heldChoiceLabel: string | null = null,
  ): boolean {
    if (!isSchoolProctor) return false;
    if (isPolicyWithdrawnCode(code)) {
      setShowBreak(false);
      setInBreather(false);
      setConnectionLost(null);
      setPhase("policyWithdrawn");
      return true;
    }
    if (isConsentOrFamilyWaitCode(code)) {
      setShowBreak(false);
      setInBreather(false);
      setConnectionLost(null);
      setPhase("consentWithdrawn");
      return true;
    }
    if (code && TRANSIENT_PROCTOR_CODES.has(code)) {
      setConnectionLost({ retry: retryFn, heldChoiceLabel });
      return true;
    }
    return false;
  }

  async function start() {
    if (!learnerId) {
      setPhase("error");
      return;
    }
    setConnectionLost(null);
    setAccessContextMessage(null);
    setPhase("loading");
    const wireResponseMode: "touch" | "keyboard" | "speech" | "partner" | "aac" | null =
      responseMode === "switch"
        ? "keyboard"
        : (responseMode as "touch" | "keyboard" | "speech" | "partner" | "aac" | null);
    const preparationSource = params.get("preparationSource");
    const preparationCycle = params.get("preparationCycle");
    const r = await startAdaptiveBaseline(learnerId, {
      ...((preparationSource === "family" || preparationSource === "district") && preparationCycle
        ? { preparation: { source: preparationSource, cycleId: preparationCycle } }
        : {}),
      accessPreferences: {
        ...(wireResponseMode ? { responseMode: wireResponseMode } : {}),
        readAloud,
        ...(responseMode === "speech" && micPermission ? { microphonePermission: micPermission } : {}),
      },
    });
    if (r.status === "success" && r.data) {
      setSessionId(r.data.sessionId);
      const startData = r.data as StartBaselineResult;
      if (startData.accessContext) {
        setAccessContext(startData.accessContext);
        if (startData.accessContext.sensory?.reducedAudio) {
          setReadAloud((prev) => (prev === "always" ? "onRequest" : prev));
        }
      }
      if (startData.discovery) setDiscovery(startData.discovery ?? null);
      if (r.data.done || !r.data.item) {
        await finish(r.data.sessionId);
      } else {
        if (r.data.resumed) {
          setResumed(true);
          setAnswered(r.data.itemsAnswered ?? 0);
          inRetest.current = r.data.phase === "supported_retest";
        }
        setItem(r.data.item);
        resetItemTelemetry();
        setPhase("item");
        // C-A1: with read-aloud on, the first item is spoken too, choices included.
        if (readAloud === "always" && !startData.accessContext?.sensory?.reducedAudio) speakItem(r.data.item);
      }
    } else {
      const code = r.status === "error" ? r.error?.code : undefined;
      if (isBaselineItemUnavailable(r.status === "error" ? r.error : undefined)) {
        resumePaused.current = start;
        setPhase("paused");
        return;
      }
      const failure = classifyBaselineStartError(code);
      // 503 access_context_unavailable: dedicated recoverable retry state in
      // BOTH learner/parent and school_proctor modes — never misclassified as
      // offline or a non-retryable dead end.
      if (failure === "access_context_unavailable" || code === BASELINE_ACCESS_CONTEXT_UNAVAILABLE) {
        const serverMsg =
          r.status === "error" && typeof r.error?.details?.message === "string"
            ? r.error.details.message
            : null;
        setAccessContextMessage(serverMsg);
        setPhase("accessContextUnavailable");
        return;
      }
      if (handleSchoolProctorWriteFailure(code, start, null)) {
        return;
      }
      // B14: the chosen way to answer is not available by server truth (an
      // adult must confirm it, the speech service is down, the microphone
      // was not granted). No session opened; back to the access check with
      // the typed reason — never a run labelled with a mode it did not have.
      if (code === BASELINE_MODE_NOT_AVAILABLE) {
        setAccessNotice(t("accessStates.modeNotAvailable"));
        if (responseMode === "speech") setVoiceFallbackPrompt(true);
        setPhase("access");
        return;
      }
      if (failure === "waiting_for_grown_ups") {
        setPhase("waiting");
        return;
      }
      if (failure === "consent_required") {
        openConsentStep();
        return;
      }
      if (failure === "grade_unsupported") {
        setPhase("unsupported");
        return;
      }
      if (!isSchoolProctor && failure === "service_unavailable") {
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
            `/onboarding/baseline?learnerId=${encodeURIComponent(learnerId)}${learnerNameParam(givenName)}`,
          );
          return;
        }
      }
      setPhase("error");
    }
  }

  const autoStartedRef = React.useRef(false);
  React.useEffect(() => {
    if (!isSchoolProctor || !autoResume || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSchoolProctor, autoResume]);

  async function finish(sid: string, exitTicket?: BaselineExitTicket) {
    setConnectionLost(null);
    setPhase("finalizing");
    const r = await finalizeAdaptiveBaseline(learnerId, sid, exitTicket);
    if (r.status !== "success") {
      const error = r.status === "error" ? r.error : undefined;
      // School staff: policy or consent withdrawn, or the connection dropped.
      if (handleSchoolProctorWriteFailure(error?.code, () => finish(sid, exitTicket), null)) {
        return;
      }
      if (classifyRunWriteFailure(error) === "consent_required") {
        openConsentStep();
        return;
      }
      // WHY the finalize did not go through, classified from the server's
      // typed refusal. It used to be one generic card whatever the cause: a
      // required input that went missing mid-run, a missing grade and a
      // dropped connection all read "try again".
      const failure = finalizeFailureFrom(error ?? null);
      if (isLearner && failure.kind === "prerequisites") {
        // A grown-up has something to do. The learner gets the neutral
        // waiting screen and no reason.
        setPhase("waiting");
        return;
      }
      setFinalizeFailure(failure);
      setPhase("finalizeError");
      return;
    }
    setFinalizeFailure(null);
    // Decision 6: school staff never see the finalized profile, levels, or
    // scores, and `/placements` is never called — render the plain "saved, the
    // family will review it" receipt immediately.
    if (isSchoolProctor) {
      setPhase("proctorFinished");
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
    activeOperationId.current = null;
    setConnectionLost(null);
    setToast(message);
    setTimeout(() => setToast(null), 1400);
    setPendingChoice(null);
    inRetest.current = data.phase === "supported_retest";
    setAnswered(data.itemsAnswered);
    setSkipWarning(Boolean(data.skipWarning));
    if (data.done || !data.item) {
      setEarlyDone(data.earlyDone === true);
      setPhase("exitTicket");
      return;
    }
    if (data.discovery) setDiscovery(data.discovery);
    setItem(data.item);
    resetItemTelemetry();
    // B14: an item the server marked construct_restricted is never read aloud
    // (isDecodingItem folds the server's readAloudSuppressed in).
    // When server accessContext sets sensory.reducedAudio, stay quiet unless the
    // learner explicitly clicks Read to me.
    if (readAloud === "always" && !reducedAudio && !isDecodingItem(data.item) && data.item.prompt) {
      speakItem(data.item);
    }
    // Offer a calm break at a SECTION boundary (four-area Discovery) OR every
    // BREAK_EVERY scored answers (the existing cadence) — whichever comes first.
    const atSectionBoundary = data.offerBreak === true;
    const atEveryFive =
      data.itemsAnswered > 0 &&
      data.itemsAnswered % BREAK_EVERY === 0 &&
      data.itemsAnswered !== lastBreakAt.current;
    if (atSectionBoundary || atEveryFive) {
      lastBreakAt.current = data.itemsAnswered;
      setInBreather(false);
      setShowBreak(true);
    }
  }

  function snapshotTelemetry(skipped: boolean) {
    const committedAtMs = Date.now();
    const rawElapsed = Math.max(0, committedAtMs - shownAt.current);
    const pausedTotal = explicitPauseMs.current + backgroundMs.current;
    const foregroundExposureMs = Math.max(0, rawElapsed - pausedTotal);
    const supportRendered = Boolean(inRetest.current && item?.support);
    const supportUsed = Boolean(supportRendered && (supportOpened || Boolean(item?.support?.hint)));
    const actualResponseMode =
      responseMode === "speech" ? "touch" : (responseMode ?? "touch");
    return {
      foregroundExposureMs,
      supportRendered,
      supportUsed,
      actualResponseMode,
      consumedModality: (readAloudUsedForItem.current ? "audio" : "text") as "audio" | "text",
      telemetry: {
        shownAtMs: shownAt.current,
        firstMeaningfulActionMs: firstActionAt.current,
        committedAtMs,
        foregroundExposureMs,
        explicitPauseMs: explicitPauseMs.current,
        backgroundMs: backgroundMs.current,
        readAloudUsed: readAloudUsedForItem.current,
        readAloudBlockedForConstruct: isDecodingItem(item),
        hintOpened: supportOpened,
        supportRendered,
        supportUsed,
        selectionRevisionCount: selectionRevisionCount.current,
        skipUsed: skipped,
        breakTaken: breaksTaken.current > 0,
        selectedResponseMode: responseMode ?? "touch",
        actualResponseMode,
        partnerAssisted: isSchoolProctor || responseMode === "partner",
      },
    };
  }

  async function commit(
    choiceOverride?: string,
    frozenTiming?: ReturnType<typeof snapshotTelemetry>,
    operationIdOverride?: string,
  ) {
    const choiceId = choiceOverride ?? pendingChoice;
    if (busy || !item || !sessionId || !choiceId) return;
    const snap = frozenTiming ?? snapshotTelemetry(false);
    const opId = operationIdOverride ?? activeOperationId.current ?? makeBaselineOperationId();
    activeOperationId.current = opId;
    setConnectionLost(null);
    setBusy(true);
    const r = await respondAdaptiveBaseline(
      learnerId,
      sessionId,
      item.servedActivityId,
      choiceId,
      snap.foregroundExposureMs,
      inRetest.current,
      item.servedItemId,
      { ...snap, operationId: opId },
    );
    setBusy(false);
    if (r.status !== "success" || !r.data) {
      if (handleRunWriteFailure(r.status === "error" ? r.error : undefined)) return;
      // The server prepares the NEXT item BEFORE persisting this answer, so an
      // llm_required generation failure commits nothing at all rather than
      // substitute a bank item. The pending choice is still selected on the
      // card, and replaying the identical request with its FROZEN timing is
      // the honest resume.
      if (isBaselineItemUnavailable(r.status === "error" ? r.error : undefined)) {
        resumePaused.current = () => commit(choiceId, snap, opId);
        setPhase("paused");
        return;
      }
      const heldLabel = item.choices.find((ch) => ch.id === choiceId)?.label ?? choiceId;
      if (handleSchoolProctorWriteFailure(r.error?.code, () => commit(choiceId, snap, opId), heldLabel)) {
        return;
      }
      setPhase("error");
      return;
    }
    applyOutcome(r.data, t("toastAnswer"));
  }

  // "Skip this one" & "Can't access this item" — always available, zero measurement effect (ADR 0009 §4).
  async function skip(
    frozenTiming?: ReturnType<typeof snapshotTelemetry>,
    operationIdOverride?: string,
    skipMessage?: string,
    /**
     * LJ WS3 / C-A5: "Can't access this item" is an access barrier, not the
     * learner's own skip. The server records it with zero measurement effect
     * and never counts it toward the two-skips stop rule.
     */
    accessBarrier?: { kind: "input-method-unavailable"; responseMode?: string },
  ) {
    if (busy || !item || !sessionId) return;
    const snap = frozenTiming ?? snapshotTelemetry(true);
    const opId = operationIdOverride ?? activeOperationId.current ?? makeBaselineOperationId();
    activeOperationId.current = opId;
    setConnectionLost(null);
    setBusy(true);
    const r = await skipAdaptiveBaselineItem(
      learnerId,
      sessionId,
      item.servedActivityId,
      snap.foregroundExposureMs,
      inRetest.current,
      item.servedItemId,
      { ...snap, operationId: opId, ...(accessBarrier ? { accessBarrier } : {}) },
    );
    setBusy(false);
    if (r.status !== "success" || !r.data) {
      if (handleRunWriteFailure(r.status === "error" ? r.error : undefined)) return;
      if (isBaselineItemUnavailable(r.status === "error" ? r.error : undefined)) {
        resumePaused.current = () => skip(snap, opId, skipMessage, accessBarrier);
        setPhase("paused");
        return;
      }
      if (handleSchoolProctorWriteFailure(r.error?.code, () => skip(snap, opId, skipMessage, accessBarrier), null)) {
        return;
      }
      setPhase("error");
      return;
    }
    applyOutcome(r.data, skipMessage ?? t("toastSkip"));
  }

  /** "Try again" on the pause card — replays the exact request that paused. */
  async function retryPaused() {
    const again = resumePaused.current;
    if (!again) {
      setPhase(sessionId ? "item" : isSchoolProctor ? "assent" : "intro");
      return;
    }
    setPhase(sessionId ? "item" : "loading");
    await again();
  }


  async function pauseProctorForBreak() {
    if (!isSchoolProctor || !sessionId) return;
    const r = await pauseAdaptiveBaseline(learnerId, sessionId, "break");
    if (r.status === "error") {
      handleSchoolProctorWriteFailure(r.error?.code, pauseProctorForBreak, null);
    }
  }

  async function finishLaterAndExit() {
    if (sessionId) {
      try {
        await pauseAdaptiveBaseline(learnerId, sessionId, "finish_later");
      } catch {
        /* best-effort; session resumes on return */
      }
    }
    router.push(homeHref);
  }

  function renderProctorHeader(itemControls?: React.ReactNode) {
    return (
      <header className="relative z-40 flex flex-wrap items-center justify-between gap-3 border-b border-default bg-surface px-4 py-3 sm:px-8">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex min-h-[36px] items-center gap-2 rounded-sm border border-subtle bg-card px-3 py-1.5 text-sm font-bold text-ink">
            <img src="/assets/cloud-coach.png" alt="" className="w-[26px]" aria-hidden /> Discovery
          </span>
          {connectionLost && (
            <span
              data-testid="proctor-offline-chip"
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900"
            >
              <WifiOff className="size-3.5" aria-hidden />
              {tOffline("offline")}
            </span>
          )}
        </div>

        <div
          role="status"
          aria-label={tp("attributionAriaLabel")}
          data-testid="proctor-attribution-banner"
          className="inline-flex flex-wrap items-center gap-2 rounded-full border border-default bg-card px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-ink"
        >
          <span>{tp("attributionBanner", { staffName: staffDisplayName, learnerName: name })}</span>
          <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-bold text-action">
            {tp("adultMediatedBadge")}
          </span>
        </div>

        {itemControls ? (
          <div className="flex flex-wrap items-center gap-2">{itemControls}</div>
        ) : (
          <span className="text-xs font-semibold text-muted">{tp("autoSavedNote")}</span>
        )}
      </header>
    );
  }

  const connectionLostModal =
    isSchoolProctor && connectionLost ? (
      <div className="fixed inset-0 z-30 grid place-items-center bg-ink/45 px-6 pt-16">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="proctor-connection-lost-title"
          data-testid="proctor-connection-lost"
          className="w-full max-w-[520px] rounded-lg border border-default bg-card p-8 text-center text-ink"
        >
          <DialogTrap onClose={() => setConnectionLost(null)} />
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-amber-50 text-amber-800">
            <WifiOff className="size-6" aria-hidden />
          </div>
          <h2 id="proctor-connection-lost-title" className="mt-4 font-heading text-2xl font-semibold text-ink">
            {tp("connectionLostTitle")}
          </h2>
          <p className="mx-auto mt-2.5 max-w-md text-base leading-relaxed text-ink-2">
            {tp("connectionLostBody")}
          </p>
          {connectionLost.heldChoiceLabel && (
            <p className="mx-auto mt-4 inline-flex items-center rounded-full border border-default bg-surface px-4 py-1.5 text-sm font-semibold text-ink">
              {tp("heldSelectionLabel", { choice: connectionLost.heldChoiceLabel })}
            </p>
          )}
          <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={busy}
              onClick={() => void connectionLost.retry()}
              className={cn(
                "min-h-[52px] rounded-sm bg-action px-7 font-heading text-base font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60",
                PROCTOR_FOCUS,
              )}
            >
              {tc("actions.tryAgain")}
            </button>
            <button
              type="button"
              onClick={() => router.push(homeHref)}
              className={cn(
                "min-h-[52px] rounded-sm border border-default bg-card px-6 text-base font-semibold text-ink hover:bg-surface",
                PROCTOR_FOCUS,
              )}
            >
              {tp("backToLearner")}
            </button>
          </div>
        </div>
      </div>
    ) : null;

  function wrapProctorCenter(content: React.ReactNode) {
    return (
      <div data-workspace-theme="warm" className={SHELL}>
        {renderProctorHeader()}
        <main className="flex flex-1 items-center justify-center px-6 py-10 text-center">
          {content}
        </main>
        {connectionLostModal}
      </div>
    );
  }

  // ── School-proctor terminal & calm mid-run stop states (Decisions 5 & 6) ──
  if (phase === "proctorFinished") {
    return wrapProctorCenter(
      <div
        role="status"
        aria-live="polite"
        data-testid="proctor-finished"
        className="w-full max-w-[540px] rounded-lg border border-default bg-card px-8 py-10 text-center"
      >
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-700">
          <Check className="size-7" aria-hidden />
        </div>
        <h1 className="mt-4 font-heading text-2xl sm:text-3xl font-bold text-ink">
          {tp("finishedTitle", { name })}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-ink-2">
          {tp("finishedBody", { name })}
        </p>
        <button
          type="button"
          onClick={() => router.push(homeHref)}
          className={cn(
            "mt-7 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-sm bg-action px-8 font-heading text-lg font-semibold text-action-fg hover:bg-action-hover",
            PROCTOR_FOCUS,
          )}
        >
          {tp("backToLearner")} <ArrowRight className="size-5" aria-hidden />
        </button>
      </div>,
    );
  }

  if (phase === "policyWithdrawn") {
    return wrapProctorCenter(
      <div
        role="status"
        aria-live="polite"
        data-testid="proctor-policy-withdrawn"
        className="w-full max-w-[560px] rounded-lg border border-default bg-card px-8 py-10 text-center"
      >
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-[#EBF7F8] text-[#0E7490]">
          <Pause className="size-6" aria-hidden />
        </div>
        <h1 className="mt-4 font-heading text-2xl sm:text-3xl font-semibold text-ink">
          {tp("policyWithdrawnTitle")}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-ink-2">
          {tp("policyWithdrawnBody", { name })}
        </p>
        <button
          type="button"
          onClick={() => router.push(homeHref)}
          className={cn(
            "mt-7 inline-flex min-h-[52px] items-center justify-center rounded-sm bg-action px-8 font-heading text-lg font-semibold text-action-fg hover:bg-action-hover",
            PROCTOR_FOCUS,
          )}
        >
          {tp("backToLearner")}
        </button>
      </div>,
    );
  }

  if (phase === "consentWithdrawn") {
    return wrapProctorCenter(
      <div
        role="status"
        aria-live="polite"
        data-testid="proctor-consent-withdrawn"
        className="w-full max-w-[560px] rounded-lg border border-default bg-card px-8 py-10 text-center"
      >
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-[#EBF7F8] text-[#0E7490]">
          <Pause className="size-6" aria-hidden />
        </div>
        <h1 className="mt-4 font-heading text-2xl sm:text-3xl font-semibold text-ink">
          {tp("consentWithdrawnTitle")}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-ink-2">
          {tp("consentWithdrawnBody", { name })}
        </p>
        <button
          type="button"
          onClick={() => router.push(homeHref)}
          className={cn(
            "mt-7 inline-flex min-h-[52px] items-center justify-center rounded-sm bg-action px-8 font-heading text-lg font-semibold text-action-fg hover:bg-action-hover",
            PROCTOR_FOCUS,
          )}
        >
          {tp("backToLearner")}
        </button>
      </div>,
    );
  }

  if (phase === "intro") {
    return (
      <div data-workspace-theme="warm" className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[560px] rounded-lg bg-white px-9 py-10 ">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-surface text-action">
            <Sparkles className="size-7" aria-hidden />
          </div>
          <p className="mt-5 text-sm font-extrabold uppercase tracking-[0.16em] text-action">{c("introKicker")}</p>
          <h1 className="mt-2 font-heading text-3xl font-bold text-ink">{c("introTitle", { name })}</h1>
          <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-muted">
            {c("introBody")}
          </p>
          <button
            type="button"
            onClick={() => setPhase(consentState === "active" ? "assent" : "guardianConsent")}
            className="mt-7 inline-flex items-center gap-2.5 rounded-sm bg-action hover:bg-action-hover px-8 py-4 text-lg font-bold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {c("introCta", { name })} <ArrowRight className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => router.push(homeHref)}
            className="ml-0 mt-3 block w-full text-sm font-bold text-muted hover:underline sm:ml-4 sm:inline sm:w-auto"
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
      <div data-workspace-theme="warm" className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div data-testid="baseline-consent-step" className="max-w-[560px] rounded-lg bg-white px-9 py-10 text-left ">
          <p className="text-sm font-extrabold uppercase tracking-[0.16em] text-action">{t("consentGate.kicker")}</p>
          <h1 className="mt-2 font-heading text-2xl font-bold text-ink">{t("consentGate.title", { name })}</h1>
          <p className="mt-3 text-base leading-relaxed text-muted">{t("consentGate.body", { name })}</p>
          <ul className="mt-4 space-y-2 text-sm leading-relaxed text-muted">
            <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-action" aria-hidden />{t("consentGate.point1", { name })}</li>
            <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-action" aria-hidden />{t("consentGate.point2")}</li>
            <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-action" aria-hidden />{t("consentGate.point3")}</li>
          </ul>
          <AiUseDisclosure
            className="mt-5 rounded-lg bg-surface p-4"
            headingClassName="text-sm font-extrabold text-ink"
            listClassName="mt-2 list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-muted"
          />
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-lg border-2 border-[#E5E0F2] p-4 text-sm font-semibold leading-relaxed text-ink">
            <input
              type="checkbox"
              checked={attested}
              onChange={(event) => setAttested(event.target.checked)}
              className="mt-1 size-4 accent-[--color-primary]"
            />
            {t("consentGate.attest", { name })}
          </label>
          {consentErr ? (
            <p role="alert" className="mt-3 text-sm font-bold text-rose-700">{t("consentGate.error")}</p>
          ) : null}
          <button
            type="button"
            disabled={!attested || consentBusy}
            onClick={() => void grantGuardianConsent()}
            className="mt-5 inline-flex w-full items-center justify-center gap-2.5 rounded-sm bg-action hover:bg-action-hover px-8 py-4 text-lg font-bold text-white  disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {consentBusy ? t("consentGate.saving") : t("consentGate.cta")}
          </button>
          <button
            type="button"
            onClick={() => router.push(homeHref)}
            className="mt-3 block w-full text-center text-sm font-bold text-muted hover:underline"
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
      <div data-workspace-theme="warm" className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div data-testid="baseline-waiting" className="max-w-[560px] rounded-lg bg-white px-9 py-10 ">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-4 w-[92px]" aria-hidden />
          <h1 className="font-heading text-[clamp(26px,4vw,34px)] font-semibold text-ink">{tw("title")}</h1>
          <p className="mx-auto mt-3 max-w-md text-lg leading-relaxed text-muted">{tw("body")}</p>
          <button
            type="button"
            onClick={() => void start()}
            className="mt-7 min-h-[56px] rounded-sm bg-action hover:bg-action-hover px-8 font-heading  font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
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
      const declinedCard = (
        <div className="max-w-[560px] rounded-lg bg-white p-9 ">
          <h1 className="font-heading text-2xl font-bold text-ink">{t("declinedTitle")}</h1>
          <p className="mx-auto mt-3 max-w-md text-lg leading-relaxed text-muted">
            {c("declinedBody", { name })}
          </p>
          <button
            type="button"
            onClick={() => router.push(homeHref)}
            className="mt-7 min-h-[52px] rounded-sm bg-action hover:bg-action-hover px-8 py-4 font-heading text-lg font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {isSchoolProctor ? tp("backToLearner") : c("backHome")}
          </button>
        </div>
      );
      if (isSchoolProctor) return wrapProctorCenter(declinedCard);
      return (
        <div data-workspace-theme="warm" className={cn(SHELL, "items-center justify-center px-6 text-center")}>
          {declinedCard}
        </div>
      );
    }
    const assentCard = (
      <div className="max-w-[640px] rounded-lg bg-white p-9 ">
        <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-4 w-[92px]" aria-hidden />
        <h1 className="font-heading text-[clamp(26px,4vw,38px)] font-semibold text-ink">
          {t("assentTitle", { name })}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-lg leading-relaxed text-muted">
          {t("assentSub")}
        </p>
        {assentInfo && (
          <p className="mx-auto mt-3 max-w-md rounded-lg bg-surface p-4 text-base leading-relaxed text-muted">
            {t("assentMore")}
          </p>
        )}
        <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => setPhase("access")}
            className="min-h-[56px] rounded-sm bg-action hover:bg-action-hover px-8 font-heading text-xl font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {t("assentYes")}
          </button>
          <button
            type="button"
            onClick={() => setAssentInfo((v) => !v)}
            className="min-h-[56px] rounded-sm border-2 border-default px-6 font-bold text-muted hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {t("assentTellMe")}
          </button>
          <button
            type="button"
            onClick={() => setPhase("declined")}
            className="min-h-[56px] rounded-sm border-2 border-default px-6 font-bold text-muted hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {t("assentNotNow")}
          </button>
        </div>
      </div>
    );
    if (isSchoolProctor) return wrapProctorCenter(assentCard);
    return (
      <div data-workspace-theme="warm" className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        {assentCard}
      </div>
    );
  }

  // ── 503 access_context_unavailable: dedicated recoverable retry state in
  // BOTH learner/parent and school_proctor modes — never misclassified as
  // offline and never a non-retryable dead end.
  if (phase === "accessContextUnavailable") {
    const unavailableCard = (
      <div
        role="status"
        aria-live="polite"
        data-testid="baseline-access-context-unavailable"
        className="w-full max-w-[540px] rounded-lg border border-default bg-white px-8 py-10 text-center"
      >
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-amber-50 text-amber-800">
          <ShieldAlert className="size-7" aria-hidden />
        </div>
        <h1 className="mt-4 font-heading text-2xl font-bold text-ink">
          Your learning supports couldn&apos;t be loaded right now
        </h1>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-muted">
          {accessContextMessage || "Your learning supports couldn't be loaded right now — nothing was marked wrong, try again."}
        </p>
        <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            data-testid="baseline-access-context-retry"
            onClick={() => void start()}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-sm bg-action px-8 font-heading text-lg font-semibold text-white hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {tc("actions.tryAgain")}
          </button>
          <button
            type="button"
            onClick={() => router.push(homeHref)}
            className="min-h-[52px] rounded-sm border border-default bg-white px-6 text-base font-bold text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {isSchoolProctor ? tp("backToLearner") : c("startErrorHome")}
          </button>
        </div>
      </div>
    );
    if (isSchoolProctor) return wrapProctorCenter(unavailableCard);
    return (
      <div
        data-workspace-theme="warm"
        data-reduced-motion={reducedMotion ? "true" : "false"}
        data-reduced-audio={reducedAudio ? "true" : "false"}
        data-discovery-theme={discoveryTheme}
        className={cn(SHELL, "items-center justify-center px-6 text-center")}
      >
        {unavailableCard}
      </div>
    );
  }

  // ── Access check beat: how the learner wants to answer + read-aloud + theme choice.
  // Drives PRESENTATION only — never an ability signal (ADR 0009 §4).
  if (phase === "access") {
    const accessCard = (
      <div className="w-full max-w-[720px] rounded-lg bg-white p-9 ">
        <h1 className="font-heading text-2xl sm:text-3xl font-semibold text-ink">{t("accessTitle")}</h1>
        <p className="mt-2 text-lg text-muted">{t("accessSub")}</p>
        <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {RESPONSE_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              data-testid={`baseline-mode-${m.id}`}
              aria-pressed={responseMode === m.id}
              onClick={() => void chooseResponseMode(m.id)}
              className={cn(
                "flex min-h-[76px] items-center gap-4 rounded-lg border p-4 text-left text-xl font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                responseMode === m.id
                  ? "border-action bg-surface"
                  : "border-default bg-white hover:border-action",
              )}
            >
              <m.icon className="size-5 shrink-0 text-action" strokeWidth={1.75} aria-hidden />{" "}
              {m.labelKey ? t(m.labelKey) : m.fallbackLabel}
            </button>
          ))}
        </div>
        {accessNotice ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-left"
            data-testid="baseline-access-notice"
          >
            <p className="text-base font-semibold text-amber-950">{accessNotice}</p>
            {voiceFallbackPrompt && (
              <div className="mt-3 flex flex-wrap items-center gap-2" data-testid="baseline-voice-fallback">
                <span className="text-sm font-semibold text-amber-900">
                  Use touch or keyboard instead — not counted as wrong:
                </span>
                <button
                  type="button"
                  data-testid="baseline-fallback-touch"
                  onClick={() => switchToEquivalentInput("touch")}
                  className="min-h-[44px] rounded-sm border border-default bg-white px-4 text-sm font-bold text-ink hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                >
                  {t("modeTouch")}
                </button>
                <button
                  type="button"
                  data-testid="baseline-fallback-keyboard"
                  onClick={() => switchToEquivalentInput("keyboard")}
                  className="min-h-[44px] rounded-sm border border-default bg-white px-4 text-sm font-bold text-ink hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                >
                  {t("modeKeyboard")}
                </button>
              </div>
            )}
          </div>
        ) : null}
        <p className="mt-7 font-heading text-xl font-semibold text-ink">{t("readAloudTitle")}</p>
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
                "min-h-[56px] rounded-sm border px-6 text-lg font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                readAloud === id ? "border-action bg-surface" : "border-default bg-white hover:border-action",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-7" data-testid="baseline-theme-picker">
          <p className="font-heading text-xl font-semibold text-ink">Choose a look (or keep it plain)</p>
          <div role="radiogroup" aria-label="Discovery theme" className="mt-3 flex flex-wrap justify-center gap-2.5">
            {DISCOVERY_THEMES.map((th) => (
              <button
                key={th.id}
                type="button"
                role="radio"
                aria-checked={discoveryTheme === th.id}
                data-testid={`baseline-theme-${th.id}`}
                onClick={() => setDiscoveryTheme(th.id)}
                className={cn(
                  "min-h-[48px] rounded-sm border px-5 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                  discoveryTheme === th.id ? "border-action bg-surface text-ink" : th.badgeClass,
                )}
              >
                {th.label}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          disabled={!responseMode}
          onClick={start}
          className={cn(
            "mt-8 min-h-[56px] rounded-sm px-9 font-heading text-xl font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
            responseMode
              ? "bg-action hover:bg-action-hover text-white "
              : "cursor-not-allowed bg-surface-hover text-muted",
          )}
        >
          {t("letsStart")} <ArrowRight className="ml-1 inline size-5" aria-hidden />
        </button>
      </div>
    );
    if (isSchoolProctor) return wrapProctorCenter(accessCard);
    return (
      <div
        data-workspace-theme="warm"
        data-reduced-motion={reducedMotion ? "true" : "false"}
        data-reduced-audio={reducedAudio ? "true" : "false"}
        data-discovery-theme={discoveryTheme}
        className={cn(SHELL, activeTheme.surfaceClass, reducedMotion && "shell-reduced-motion", "items-center justify-center px-6 text-center")}
      >
        {accessCard}
      </div>
    );
  }

  if (phase === "loading" || phase === "finalizing") {
    const statusText = (
      <p className="text-lg font-semibold text-muted">
        {phase === "loading" ? t("settingUp") : t("buildingProfile")}
      </p>
    );
    if (isSchoolProctor) return wrapProctorCenter(statusText);
    return (
      <div data-workspace-theme="warm" className={cn(SHELL, "items-center justify-center")}>
        {statusText}
      </div>
    );
  }

  if (phase === "finalizeError") {
    // A learner session and a school proctor keep the plain card: the reason
    // is the family's to see.
    const kind = isLearner || isSchoolProctor ? "transaction" : (finalizeFailure?.kind ?? "transaction");
    const typed: Record<FinalizeFailure["kind"], { title: string; body: string; retry: string | null }> = {
      prerequisites: { title: tm("finalizePrereqTitle"), body: tm("finalizePrereqSub", { name }), retry: tm("finalizeCheckAgain") },
      sessionExpired: { title: tm("finalizeExpiredTitle"), body: tm("finalizeExpiredSub", { name }), retry: null },
      notAuthorized: { title: tm("finalizeNotAuthorizedTitle"), body: tm("finalizeNotAuthorizedSub", { name }), retry: null },
      sessionMissing: { title: tm("finalizeMissingTitle"), body: tm("finalizeMissingSub", { name }), retry: null },
      bankIntegrity: { title: tm("finalizeIntegrityTitle"), body: tm("finalizeIntegritySub", { name }), retry: null },
      gradeUnresolvable: { title: tm("finalizeGradeTitle", { name }), body: tm("finalizeGradeSub", { name }), retry: tm("tryAgain") },
      unavailable: { title: tm("finalizeUnavailableTitle"), body: tm("finalizeUnavailableSub", { name }), retry: tm("tryAgain") },
      transaction: { title: t("finalizeErrorTitle"), body: c("finalizeErrorBody", { name }), retry: t("finalizeErrorRetry") },
    };
    const card = typed[kind];
    const finalizeErrCard = (
      <div data-testid="baseline-finalize-error" data-finalize-kind={kind} className="max-w-[480px] rounded-lg bg-white px-8 py-10 ">
        <h1 className="font-heading text-2xl font-bold">{card.title}</h1>
        <p className="mt-2 text-muted">{card.body}</p>
        {!isLearner && !isSchoolProctor && finalizeFailure?.ref ? (
          <p className="mt-2 text-xs text-muted" data-testid="baseline-finalize-ref">
            {tm("finalizeRef", { ref: finalizeFailure.ref })}
          </p>
        ) : null}
        {card.retry ? (
          <button
            type="button"
            data-testid="baseline-finalize-retry"
            onClick={() => { if (sessionId) void finish(sessionId); }}
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-sm bg-action hover:bg-action-hover px-7 py-3.5 font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {card.retry} <ArrowRight className="size-5" aria-hidden />
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => router.push(homeHref)}
          className="mt-3 block min-h-[44px] w-full text-sm font-bold text-muted hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          {isSchoolProctor ? tp("backToLearner") : c("finalizeErrorHome")}
        </button>
      </div>
    );
    if (isSchoolProctor) return wrapProctorCenter(finalizeErrCard);
    return (
      <div data-workspace-theme="warm" className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        {finalizeErrCard}
      </div>
    );
  }

  if (phase === "error") {
    const errCard = (
      <div data-testid="baseline-error" className="max-w-[480px] rounded-lg bg-white px-8 py-10 ">
        <h1 className="font-heading text-2xl font-bold">{t("startErrorTitle")}</h1>
        <p className="mt-2 text-muted">{t("startErrorBody")}</p>
        <button
          type="button"
          onClick={() => router.push(homeHref)}
          className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-sm bg-action hover:bg-action-hover px-7 py-3.5 font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          {isSchoolProctor ? tp("backToLearner") : c("startErrorHome")}
        </button>
      </div>
    );
    if (isSchoolProctor) return wrapProctorCenter(errCard);
    return (
      <div data-workspace-theme="warm" className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        {errCard}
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
    const unsupportedCard = (
      <div className="max-w-[520px] rounded-lg bg-white px-9 py-10 ">
        <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-4 w-[92px]" aria-hidden />
        <h1 className="font-heading text-[clamp(22px,3.4vw,26px)] font-semibold text-ink">
          {t("unsupportedTitle", { name })}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-muted">
          {c("unsupportedBody", { name })}
        </p>
        <button
          type="button"
          onClick={() => router.push(homeHref)}
          className="mt-7 min-h-[52px] rounded-sm bg-action hover:bg-action-hover px-8 font-heading text-lg font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          {isSchoolProctor ? tp("backToLearner") : c("unsupportedHome")}
        </button>
      </div>
    );
    if (isSchoolProctor) return wrapProctorCenter(unsupportedCard);
    return (
      <div data-workspace-theme="warm" className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        {unsupportedCard}
      </div>
    );
  }

  // ── llm_required PAUSE (ADR 0014 Decision 5): the question maker could not
  // produce a presentation, so the server answered a typed 503 and committed
  // NOTHING — no bank item was quietly served in its place. Resumable by
  // design: the spot is saved and "Try again" replays the identical request.
  if (phase === "paused") {
    const pausedCard = (
      <div className="max-w-[520px]  bg-white px-9 py-10 ">
        <Wrench className="mx-auto size-8 text-action" strokeWidth={1.75} aria-hidden />
        <h1 className="mt-3 font-heading text-[clamp(22px,3.4vw,26px)] font-semibold text-ink">
          {t("pauseTitle")}
        </h1>
        <p className="mx-auto mt-3 max-w-md  leading-relaxed text-muted">
          {t("pauseBody")}
        </p>
        <button
          type="button"
          onClick={() => void retryPaused()}
          className="mt-7 min-h-[52px]  bg-action hover:bg-action-hover px-8 font-heading  font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          {t("pauseRetry")}
        </button>
        <button
          type="button"
          onClick={() => router.push(homeHref)}
          className="mt-3 block min-h-[44px] w-full text-sm font-bold text-muted hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          {isSchoolProctor ? tp("backToLearner") : c("pauseExit")}
        </button>
      </div>
    );
    if (isSchoolProctor) return wrapProctorCenter(pausedCard);
    return (
      <div data-workspace-theme="warm" className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        {pausedCard}
      </div>
    );
  }

  // ── Exit ticket beat (design `AivoBaselineStage`): the learner's own read
  // on the session — self-report evidence, never scored, feeds learner voice.
  if (phase === "exitTicket") {
    const FACES = [
      { id: "great" as const, icon: Smile, label: t("exitGreat") },
      { id: "okay" as const, icon: Meh, label: t("exitOkay") },
      { id: "tough" as const, icon: Heart, label: t("exitTough") },
    ];
    const WORKED = [t("exitWorkedOwn"), t("exitWorkedTogether"), t("exitWorkedBreaks"), t("exitWorkedRead")];
    const exitTicketCard = (
      <div className="w-full max-w-[640px] rounded-lg bg-white p-9 ">
        <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-4 w-[84px]" aria-hidden />
        <h1 className="font-heading text-2xl sm:text-3xl font-semibold text-ink">
          {t("exitTitle", { name })}
        </h1>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {FACES.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={exitFeeling === f.id}
              onClick={() => setExitFeeling(exitFeeling === f.id ? undefined : f.id)}
              className={cn(
                "flex min-h-[96px] min-w-[110px] flex-col items-center justify-center gap-1.5 rounded-lg border text-lg font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                exitFeeling === f.id
                  ? "border-action bg-surface"
                  : "border-default bg-white hover:border-action",
              )}
            >
              <f.icon className="size-6 text-action" strokeWidth={1.75} aria-hidden /> {f.label}
            </button>
          ))}
        </div>
        <p className="mt-7 font-heading text-xl font-semibold text-ink">{t("exitWorkedTitle")}</p>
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
                  "min-h-[52px] rounded-sm border px-6 text-lg font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                  selected ? "border-action bg-surface" : "border-default bg-white hover:border-action",
                )}
              >
                {w}
              </button>
            );
          })}
        </div>
        <p className="mx-auto mt-5 max-w-md text-base text-muted">
          {t("exitNote")}
        </p>
        <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={submitExitTicket}
            className="min-h-[56px] rounded-sm bg-action px-9 font-heading text-xl font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {t("exitDone")}
          </button>
          <button
            type="button"
            data-testid="baseline-exit-skip"
            onClick={submitExitTicket}
            className="min-h-[56px] rounded-sm border-2 border-default px-6 font-bold text-muted hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {t("exitSkip")}
          </button>
        </div>
      </div>
    );
    if (isSchoolProctor) return wrapProctorCenter(exitTicketCard);
    return (
      <div data-workspace-theme="warm" className={cn(STAGE, "items-center justify-center px-6 text-center")}>
        {exitTicketCard}
      </div>
    );
  }

  // FX01: "Here is where you start" sits between finalize and done (parent/learner only).
  if (phase === "result") {
    return (
      <div data-workspace-theme="warm" className={cn(SHELL, "place-items-center grid px-6")}>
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
      <div data-workspace-theme="warm" className={cn(SHELL, "place-items-center grid px-6")}>
        <div className="max-w-[520px] rounded-lg bg-white px-9 py-11 text-center ">
          {/* Early-done = the learner said "not sure yet" twice in a row and the
              server stopped ("we have what we need at this level"). Its own
              copy on purpose: "we adapted N activities" would present a run the
              learner opted out of as a completed measurement. */}
          <h1 className="font-heading text-3xl font-bold">
            {earlyDone ? t("earlyDoneTitle") : t("doneTitle")}
          </h1>
          <p className="mx-auto mb-5 mt-2 max-w-md text-base leading-relaxed text-muted">
            {earlyDone ? t("earlyDoneBody") : c("doneBody", { count: answered, name })}
          </p>
          <button
            type="button"
            onClick={() => router.push(`/onboarding/brain-review?learnerId=${encodeURIComponent(learnerId)}${learnerNameParam(givenName)}`)}
            className="inline-flex items-center gap-2.5 rounded-sm bg-action hover:bg-action-hover px-8 py-4 text-lg font-bold text-white "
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
  const readAloudBlocked = isDecodingItem(item);
  const snapshotBanner =
    accessContext?.availability?.state === "last_authorized_snapshot" ? (
      <div
        role="status"
        aria-live="polite"
        data-testid="baseline-snapshot-banner"
        className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950"
      >
        Using your saved learning supports
        {accessContext.availability.expiresAt && !Number.isNaN(new Date(accessContext.availability.expiresAt).getTime())
          ? ` (valid until ${new Date(accessContext.availability.expiresAt).toLocaleDateString()})`
          : ""}
        . Nothing is affected — your supports are active.
      </div>
    ) : null;

  const openBreakOnDemand = () => {
    setInBreather(false);
    setShowBreak(true);
  };

  const themeSwitcherControl = (
    <div className="relative">
      <button
        type="button"
        data-testid="baseline-item-theme-toggle"
        aria-expanded={themePickerOpen}
        onClick={() => setThemePickerOpen((open) => !open)}
        className={cn(
          "inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-subtle bg-white px-3.5 py-2 text-sm font-bold text-muted hover:text-ink",
          PROCTOR_FOCUS,
        )}
      >
        <Palette className="size-4" aria-hidden /> Theme: {activeTheme.label}
      </button>
      {themePickerOpen && (
        <div
          role="radiogroup"
          aria-label="Discovery theme"
          data-testid="baseline-item-theme-menu"
          className="absolute right-0 top-full z-30 mt-2 flex min-w-[200px] flex-wrap gap-1.5 rounded-lg border border-default bg-white p-2.5 shadow-md"
        >
          {DISCOVERY_THEMES.map((th) => (
            <button
              key={th.id}
              type="button"
              role="radio"
              aria-checked={discoveryTheme === th.id}
              data-testid={`baseline-item-theme-${th.id}`}
              onClick={() => {
                setDiscoveryTheme(th.id);
                setThemePickerOpen(false);
              }}
              className={cn(
                "min-h-[40px] rounded-sm border px-3 text-xs font-bold",
                discoveryTheme === th.id ? "border-action bg-surface text-ink" : th.badgeClass,
              )}
            >
              {th.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const proctorItemControls = isSchoolProctor ? (
    <>
      {readAloud !== "off" && !readAloudBlocked && item?.prompt && (
        <button
          type="button"
          onClick={() => speakItem(item)}
          className={cn(
            "min-h-[44px] rounded-sm border border-subtle bg-card px-4 py-2 text-sm font-bold text-muted hover:text-ink",
            PROCTOR_FOCUS,
          )}
        >
          {t("readToMe")}
        </button>
      )}
      <button
        type="button"
        data-testid="baseline-take-break"
        onClick={openBreakOnDemand}
        className={cn(
          "inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-subtle bg-card px-4 py-2 text-sm font-bold text-muted hover:text-ink",
          PROCTOR_FOCUS,
        )}
      >
        <Coffee className="size-4" aria-hidden /> Take a break
      </button>
      {themeSwitcherControl}
      <span className="inline-flex min-h-[44px] items-center rounded-sm border border-subtle bg-card px-4 py-2 text-sm font-bold text-muted">
        {t("done", { count: answered })}
      </span>
      <button
        type="button"
        onClick={() => void finishLaterAndExit()}
        className={cn(
          "min-h-[44px] rounded-sm border border-subtle bg-card px-4 py-2 text-sm font-bold text-muted hover:text-ink",
          PROCTOR_FOCUS,
        )}
      >
        {c("finishLater")}
      </button>
    </>
  ) : null;

  return (
    <div
      data-workspace-theme={isSchoolProctor ? "warm" : undefined}
      data-reduced-motion={reducedMotion ? "true" : "false"}
      data-reduced-audio={reducedAudio ? "true" : "false"}
      data-discovery-theme={discoveryTheme}
      className={cn(STAGE, activeTheme.surfaceClass, reducedMotion && "shell-reduced-motion")}
    >
      {isSchoolProctor ? (
        renderProctorHeader(proctorItemControls)
      ) : (
        <header className="flex flex-wrap items-center justify-between gap-2.5 px-6 py-5 sm:px-8">
          <span className="flex items-center gap-2.5 rounded-sm bg-white px-4 py-2 text-sm font-bold text-muted ">
            <img src="/assets/cloud-coach.png" alt="" className="w-[30px]" aria-hidden /> Discovery
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            {readAloud !== "off" && !readAloudBlocked && item?.prompt && (
              <button
                type="button"
                onClick={() => speakItem(item)}
                className="min-h-[44px] rounded-sm bg-white px-4 py-2 text-sm font-bold text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
              >
                {t("readToMe")}
              </button>
            )}
            <button
              type="button"
              data-testid="baseline-take-break"
              onClick={openBreakOnDemand}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm bg-white px-4 py-2 text-sm font-bold text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              <Coffee className="size-4" aria-hidden /> Take a break
            </button>
            {themeSwitcherControl}
            <span className="inline-flex min-h-[44px] items-center rounded-sm bg-white px-4 py-2 text-sm font-bold text-muted ">
              {t("done", { count: answered })}
            </span>
            <button
              type="button"
              data-testid="baseline-finish-later"
              onClick={() => void finishLaterAndExit()}
              className="min-h-[44px] rounded-sm bg-white px-4 py-2 text-sm font-bold text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              {c("finishLater")}
            </button>
          </div>
        </header>
      )}
      <main className="flex flex-1 items-center justify-center px-6 pb-16 pt-6 sm:px-10">
        <div className="w-full max-w-[840px]">
          {snapshotBanner}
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
            <p className="mb-2 text-right text-xs font-extrabold text-muted">
              {t("learner.ungradedNote")}
            </p>
          )}
          <ChoiceShellCard reducedMotion={reducedMotion}>
            {/* What this item is about + where it came from. Both are SERVER
                facts (area key from the item's curriculum metadata, provenance
                from the frozen serving row per ADR 0014 Decision 5) — the chip
                is omitted rather than guessed when the server sent neither. */}
            {(areaLabel(item?.area) || (showProvenance && provenanceChip(item))) && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {areaLabel(item?.area) && (
                  <span className="rounded-chip border border-primary-light/40 bg-brand-wash px-3 py-1 text-xs font-extrabold text-primary-dark">
                    {areaLabel(item?.area)}
                  </span>
                )}
                {showProvenance && provenanceChip(item) && (
                  <span
                    className="rounded-chip border border-default px-3 py-1 font-mono text-xs font-bold text-muted"
                    title={t("provenanceHint")}
                  >
                    {provenanceChip(item)}
                  </span>
                )}
              </div>
            )}
            <ChoiceShellPrompt
              id={item?.servedItemId ? `baseline-item-prompt-${item.servedItemId}` : "baseline-item-prompt"}
              showCompanion={!isSchoolProctor}
            >
              {item?.prompt}
            </ChoiceShellPrompt>
            {responseMode === "speech" && (
              <div
                role="status"
                aria-live="polite"
                data-testid="baseline-item-voice-fallback"
                className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-default bg-surface px-4 py-2.5 text-sm text-ink"
              >
                <span className="font-semibold">
                  Voice not working or quiet? Use touch or keyboard instead — not counted as wrong:
                </span>
                <button
                  type="button"
                  data-testid="baseline-item-switch-touch"
                  onClick={() => switchToEquivalentInput("touch")}
                  className="min-h-[44px] rounded-sm border border-default bg-card px-3 text-xs font-bold text-ink hover:border-action"
                >
                  {t("modeTouch")}
                </button>
                <button
                  type="button"
                  data-testid="baseline-item-switch-keyboard"
                  onClick={() => switchToEquivalentInput("keyboard")}
                  className="min-h-[44px] rounded-sm border border-default bg-card px-3 text-xs font-bold text-ink hover:border-action"
                >
                  {t("modeKeyboard")}
                </button>
              </div>
            )}
            {item?.readAloudSuppressed === "construct_restricted" && readAloud !== "off" ? (
              // B14: the server marked this item's construct as refusing
              // read-aloud — say so instead of silently reading or silently not.
              <p className="mt-3 text-base text-muted" data-testid="baseline-read-aloud-suppressed">{t("accessStates.readAloudSuppressed")}</p>
            ) : readAloud !== "off" && readAloudBlocked ? (
              <p
                data-testid="baseline-read-aloud-construct"
                className="mt-2 rounded-sm border border-journey-status-decision-border bg-journey-status-decision-bg px-3 py-2 text-sm font-semibold text-journey-status-decision-fg"
              >
                Read-aloud is paused on letter-sound items so we can see how you read the letters on your own.
              </p>
            ) : null}
            {inRetest.current && item?.support && (
              <div
                data-testid="baseline-support-scaffold"
                role="button"
                tabIndex={0}
                onClick={() => setSupportOpened(true)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSupportOpened(true);
                  }
                }}
                className="mt-4 rounded-lg border border-journey-status-decision-border bg-journey-status-decision-bg p-4 text-start"
              >
                <p className="text-xs font-extrabold uppercase tracking-wider text-journey-status-decision-fg">
                  {item.support.promptType === "worked_example"
                    ? "Worked Example Support"
                    : item.support.promptType === "visual_model"
                      ? "Visual Model Support"
                      : "Helpful Hint"}
                </p>
                {item.support.hint && (
                  <p className="mt-1 text-base font-medium text-ink">{item.support.hint}</p>
                )}
              </div>
            )}
            <LearnerAccessInputProvider
              learnerId={learnerId ?? undefined}
              inputMethodOverride={responseMode === "switch" ? "switch_1" : undefined}
              enabledOverride={
                showBreak || themePickerOpen || Boolean(connectionLost) || busy
                  ? false
                  : responseMode === "switch"
                    ? true
                    : undefined
              }
            >
              <ChoiceShell
                className="mt-4"
                labelledBy={item?.servedItemId ? `baseline-item-prompt-${item.servedItemId}` : "baseline-item-prompt"}
                disabled={busy}
                reducedMotion={reducedMotion}
                selectedId={pendingChoice}
                heldId={connectionLost && pendingChoice ? pendingChoice : null}
                OptionDecorator={BaselineAACOptionDecorator}
                options={(item?.choices ?? []).map((c) => ({
                  id: c.id,
                  label: c.label,
                  testId: `baseline-choice-${c.id}`,
                  speakTestId: `baseline-choice-speak-${c.id}`,
                  speakAriaLabel: t("speakChoice", { label: c.label }),
                }))}
                onSelect={(choiceId) => {
                  if (firstActionAt.current === null) {
                    firstActionAt.current = Math.max(0, Date.now() - shownAt.current);
                  } else if (pendingChoice !== null && pendingChoice !== choiceId) {
                    selectionRevisionCount.current += 1;
                  }
                  setPendingChoice(choiceId);
                }}
                onSpeak={
                  readAloud !== "off" && !readAloudBlocked
                    ? (option) => speak(option.label, item)
                    : undefined
                }
              />
              {aacModeActive && (
                <div
                  className="mt-4 rounded-lg border border-default bg-surface p-3"
                  data-testid="baseline-aac-board"
                >
                  <StudioCommunicationContext.Provider
                    value={{ saved: aacBoard.symbols, locale: aacBoard.locale, aac: true }}
                  >
                    <CommunicationBoard
                      fringe={(item?.choices ?? []).map((c) => ({
                        id: `choice:${c.id}`,
                        label: c.label,
                      }))}
                      sequence={aacSequence}
                      onChange={(nextSeq) => {
                        setAacSequence(nextSeq);
                        const last = nextSeq[nextSeq.length - 1];
                        if (!last) return;
                        const byId = last.id.startsWith("choice:")
                          ? (item?.choices ?? []).find((c) => `choice:${c.id}` === last.id)
                          : (item?.choices ?? []).find(
                              (c) => c.label.trim().toLowerCase() === last.label.trim().toLowerCase(),
                            );
                        if (byId) {
                          if (firstActionAt.current === null) {
                            firstActionAt.current = Math.max(0, Date.now() - shownAt.current);
                          } else if (pendingChoice !== null && pendingChoice !== byId.id) {
                            selectionRevisionCount.current += 1;
                          }
                          setPendingChoice(byId.id);
                        }
                      }}
                    />
                  </StudioCommunicationContext.Provider>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <BaselineAccessButton
                  targetId="baseline-confirm-answer"
                  label={t("confirmAnswer")}
                  disabled={!pendingChoice || busy}
                  onClick={() => void commit()}
                  className={cn(
                    "min-h-[52px] rounded-xl px-7 font-heading text-lg font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                    pendingChoice && !busy
                      ? "bg-action text-action-fg"
                      : "cursor-not-allowed bg-surface-hover text-muted",
                  )}
                >
                  {t("confirmAnswer")} <Check className="ms-1 inline size-5" aria-hidden />
                </BaselineAccessButton>
                <BaselineAccessButton
                  targetId="baseline-skip"
                  testId="baseline-skip"
                  label={t("skipThisOne")}
                  disabled={busy}
                  onClick={() => void skip()}
                  className="min-h-[52px] rounded-xl border-2 border-default bg-card px-5 text-base font-bold text-muted hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                >
                  {t("skipThisOne")}
                </BaselineAccessButton>
                <BaselineAccessButton
                  targetId="baseline-cant-access-skip"
                  testId="baseline-cant-access-skip"
                  label={t("cantAccessItem")}
                  disabled={busy}
                  onClick={() =>
                    void skip(undefined, undefined, t("cantAccessToast"), {
                      kind: "input-method-unavailable",
                      ...(responseMode ? { responseMode } : {}),
                    })
                  }
                  className="min-h-[48px] rounded-xl border border-default bg-surface px-4 text-sm font-bold text-muted hover:border-action hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                >
                  {t("cantAccessItem")}
                </BaselineAccessButton>
              </div>
            </LearnerAccessInputProvider>
            {skipWarning && (
              <p
                data-testid="baseline-skip-warning"
                role="status"
                className="mt-3 text-center text-base font-semibold text-muted"
              >
                {t("skipWarning")}
              </p>
            )}
          </ChoiceShellCard>
          <div aria-live="polite" className="mt-4 h-7 text-center">
            {toast && (
              <span className="rounded-sm bg-white px-5 py-1.5 text-base font-bold text-muted ">
                {toast}
              </span>
            )}
            {!toast && resumed && (
              <span className="rounded-sm bg-white px-5 py-1.5 text-base font-bold text-muted ">
                {t("welcomeBack", { name })}
              </span>
            )}
          </div>
        </div>
      </main>

      {/* ── Break overlay: a calm pause, learner-controlled, never a penalty ── */}
      {showBreak && (
        <div
          className={cn("fixed inset-0 z-30 grid place-items-center bg-ink/45 px-6", isSchoolProctor && "pt-16")}
          role="dialog"
          aria-modal="true"
          aria-label="Break time"
        >
          <DialogTrap onClose={() => { if (!inBreather) setShowBreak(false); }} />
          {inBreather ? (
            <div
              data-testid="baseline-breather-view"
              className="w-full max-w-[520px] rounded-lg bg-white p-8 text-center"
            >
              <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-3 w-[84px]" aria-hidden />
              <h2 className="font-heading text-2xl font-semibold text-ink">Take your time</h2>
              <p className="mx-auto mt-2 max-w-sm text-lg leading-relaxed text-muted">
                Take a slow breath in, rest your eyes, or stretch. Nothing is timed and nothing is marked wrong while you rest.
              </p>
              <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  data-testid="baseline-breather-continue"
                  onClick={() => {
                    setInBreather(false);
                    setShowBreak(false);
                  }}
                  className="min-h-[56px] rounded-sm bg-action px-8 font-heading text-lg font-semibold text-white hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                >
                  I&apos;m ready to continue
                </button>
                <button
                  type="button"
                  onClick={() => void finishLaterAndExit()}
                  className="min-h-[56px] rounded-sm border-2 border-default px-6 text-base font-bold text-muted hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                >
                  {t("breakFinishLater")}
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-[520px] rounded-lg bg-white p-8 text-center ">
              <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-3 w-[84px]" aria-hidden />
              <h2 className="font-heading text-2xl font-semibold text-ink">{t("breakTitle")}</h2>
              <p className="mx-auto mt-2 max-w-sm text-lg leading-relaxed text-muted">
                {t("breakBody")}
              </p>
              <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={() => {
                    breaksTaken.current += 1;
                    setInBreather(true);
                    void pauseProctorForBreak();
                  }}
                  className="min-h-[56px] rounded-sm bg-action px-8 font-heading text-lg font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                >
                  {t("breakBreather")}
                </button>
                <button
                  type="button"
                  data-testid="baseline-break-keep-going"
                  onClick={() => {
                    setInBreather(false);
                    setShowBreak(false);
                  }}
                  className="min-h-[56px] rounded-sm border-2 border-default px-7 text-lg font-bold text-muted hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                >
                  {t("breakKeepGoing")}
                </button>
                <button
                  type="button"
                  onClick={() => void finishLaterAndExit()}
                  className="min-h-[56px] rounded-sm border-2 border-default px-6 text-base font-bold text-muted hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                >
                  {t("breakFinishLater")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {connectionLostModal}
    </div>
  );
}

/**
 * Canonical adaptive baseline entry point (D-04).
 *
 * Default K-12 learners run on the server-authoritative adaptive baseline
 * runner (`/api/baseline/{start,respond,finalize}` → `baseline-finalizer.ts` →
 * delivery-policy/2 shadow → D2 parent-only placement consent → `brain-svc`
 * hydrated clone worker). The experimental Discovery Studio player remains
 * opt-in via `?discoveryMode=studio` or
 * `NEXT_PUBLIC_AIVO_DISCOVERY_PLAYER_ENABLED=true`.
 */
export default function AdaptiveBaselineRunner(props: AdaptiveBaselineRunnerProps = {}) {
  const params = useSearchParams();
  const learnerId = props.learnerIdOverride ?? params.get("learnerId") ?? "";
  const context = props.context ?? "parent";
  const source = params.get("preparationSource");
  const cycle = params.get("preparationCycle");
  const home = props.exitHref ?? (context === "learner" ? "/learner" : context === "school_proctor" ? "/teacher" : "/parent/home");
  if (!learnerId) return <p role="status">Choose a learner before opening discovery. <a href={home}>Return home</a></p>;
  const useDiscoveryStudio =
    params.get("discoveryMode") === "studio" ||
    props.discoveryPlayerEnabled === true ||
    process.env.NEXT_PUBLIC_AIVO_DISCOVERY_PLAYER_ENABLED === "true";
  if (!useDiscoveryStudio) {
    return <LegacyAdaptiveBaselineRunner {...props} autoResume />;
  }
  return <DiscoveryLearner key={JSON.stringify([context,learnerId,source,cycle])} learnerId={learnerId}
    name={props.learnerNameOverride || params.get("name") || ""} context={context} home={home}
    preparation={{...((source==="family" || source==="district") && cycle ? {preparationSource:source,preparationCycle:cycle} : {}),
      ...(context==="school_proctor" ? {schoolProctor:true} : {})}}
    canOpenTeamPreparation={context === "parent" || (context === "school_proctor" && props.canOpenTeamPreparation === true)}
    alternate={<LegacyAdaptiveBaselineRunner {...props} autoResume={false}/>}
    legacy={<LegacyAdaptiveBaselineRunner {...props} autoResume/>}/>;
}
