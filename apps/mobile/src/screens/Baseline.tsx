import * as React from "react";
import { View, Pressable, ScrollView, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { MobileButton, MobileCard, MobileState, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import {
  startAdaptiveBaseline,
  respondAdaptiveBaseline,
  finalizeAdaptiveBaseline,
  pauseAdaptiveBaseline,
  finalizeFailureFrom,
  classifyRunWriteFailure,
  ADULT_BASELINE_UNSUPPORTED,
  BASELINE_ACCESS_CONTEXT_UNAVAILABLE,
  BASELINE_BANK_INSUFFICIENT,
  BASELINE_BANK_UNAVAILABLE,
  BASELINE_MODE_NOT_AVAILABLE,
  type BaselineAccessContextWire,
  type FinalizeFailure,
  type RenderItem,
} from "@/lib/api/baseline-new";
import { BaselineAccessCheck, type BaselineAccessSelection } from "@mobile/components/BaselineAccessCheck";
import {
  DISCOVERY_AREA_KEYS,
  isCountedCoverageState,
  type DiscoveryAreaKey,
  type DiscoveryBundleCoverage,
} from "@aivo/aivo-intelligence-contracts";
import { listProfileRevisions } from "@/lib/api/profile-revisions";
import { getConsentStatus, grantConsent } from "@/lib/api";
import { aiDisclosureEvidenceRef, ENROLLMENT_CONSENT_SCOPE } from "@/lib/consent/enrollment-ai-consent";
import { AiUseDisclosureNative } from "@mobile/components/consent/AiUseDisclosureNative";
import { isBaselinePrereqIncomplete } from "@mobile/lib/assessmentSubmission";
import { useProtectedSession } from "@mobile/focus/useProtectedSession";
import { BaselineResult } from "@mobile/components/BaselineResult";
import { committedProfileVersion, type BaselineOutcome } from "@mobile/lib/baselineOutcome";
import { Icon } from "@mobile/icons";
import { GeneratedPlayer } from "@mobile/discovery/Player";
import { useApp } from "@mobile/AppContext";
import { speak } from "@mobile/speak";

type Phase =
  | "intro" | "loading" | "item" | "finalizing" | "result" | "done" | "error" | "finalizeError" | "waiting"
  // 503 access_context_unavailable: required access sources could not be read
  // and no unexpired authorized snapshot is available. Retryable; nothing scored.
  | "accessContextUnavailable"
  // COPPA ordering (M06): the guardian consents before the child's own
  // responses are collected — the server refuses the run otherwise.
  | "guardianConsent"
  // The bank cannot measure this learner's grade band (503 bank_insufficient)
  // or no qualified adult instrument exists (409). Deterministic content gap,
  // NOT transient — no retry button (it can never succeed); the parent
  // continues onboarding and the discovery unlocks when reviewed content for
  // the grade ships. Mirrors the web runner's "unsupported" state.
  | "unsupported";

function isAccessContextUnavailable(error: { code?: string; details?: Record<string, unknown> } | undefined): boolean {
  if (!error) return false;
  const target = BASELINE_ACCESS_CONTEXT_UNAVAILABLE || "access_context_unavailable";
  return (
    error.code === target ||
    error.code === "access_context_unavailable" ||
    error.details?.code === "access_context_unavailable" ||
    error.details?.error === "access_context_unavailable"
  );
}

/**
 * Server-authoritative adaptive baseline ("discovery") — mobile parity with web's
 * /onboarding/baseline-adaptive. Uses the SAME shared client
 * (@/lib/api/baseline-new → assessment-svc via the BFF): the client only ever
 * sends a raw choice; the server owns the item bank, adapts each next item, and
 * finalizes θ placement (which feeds the learner's brain). One friendly item at a
 * time, no pass/fail. If the service is unavailable it never blocks onboarding —
 * the parent can continue and the learner runs baseline later.
 */
export interface BaselineProps {
  learnerId: string;
  name: string;
  /** Every exit is typed (lib/baselineOutcome); only `finalized` may open profile review. */
  onOutcome: (outcome: BaselineOutcome) => void;
  /** FX01: whose copy the "here is where you start" screen uses. */
  audience?: "learner" | "parent";
  initialPhase?: "guardianConsent";
  preparation?: { source: "family" | "district"; cycleId: string };
}

/**
 * Keyed by learner: switching learner drops the old run's local phase, item
 * and session instead of answering for the wrong child. Nothing server-side
 * is deleted — the other learner's run resumes from the server on its next start.
 */
export function Baseline(props: BaselineProps) {
  const { currentUser, role } = useApp();
  const scope = JSON.stringify([currentUser?.tenantId,currentUser?.userId,role,props.learnerId,props.preparation?.source,props.preparation?.cycleId]);
  return <GeneratedPlayer key={scope} {...props}
    legacy={<BaselineRunner {...props}/>}
    consent={done => <BaselineRunner {...props} audience="parent" initialPhase="guardianConsent" onConsentReady={done}/>}/>;

}

function BaselineRunner({
  learnerId,
  name,
  onOutcome,
  audience = "parent",
  initialPhase,
  preparation,
  onConsentReady,
}: BaselineProps & { onConsentReady?: () => void }) {
  const t = useTranslations("mobile.pages.baseline");
  const tm = useTranslations("mobileAccessAndIep");
  const tob = useTranslations("onboarding.baseline");
  const tae = useTranslations("assessmentEcosystem.baseline");
  const tas = useTranslations("assessmentEcosystem.baseline.accessStates");
  const tone = audience === "learner" ? "learner" : "adult";
  const [phase, setPhase] = React.useState<Phase>(initialPhase ?? "intro");
  // Access check (B14): how the learner wants to answer and whether to read
  // aloud, chosen from the SERVER's typed state per mode (BaselineAccessCheck).
  // PRESENTATION only — never an ability signal (ADR 0009 §4).
  const [access, setAccess] = React.useState<BaselineAccessSelection>({ responseMode: null, readAloud: "onRequest", readAloudRestricted: false });
  // A typed start refusal for the chosen mode (409 mode_not_available): shown
  // on the access check, never a generic "try again".
  const [modeNotice, setModeNotice] = React.useState<string | null>(null);
  const [item, setItem] = React.useState<RenderItem | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [answered, setAnswered] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  // The TYPED finalize failure (red-team AIVO P0 §E) — the Result's error is
  // classified, not discarded, so each failure class renders its own honest
  // recovery instead of one generic "Try again" card.
  const [finalizeFailure, setFinalizeFailure] = React.useState<FinalizeFailure | null>(null);
  // The finalization receipt (session + committed revision) the result screen hands back.
  const receipt = React.useRef<{ sessionId: string; profileVersion: number } | null>(null);
  const [unsupportedCode, setUnsupportedCode] = React.useState<string>("");
  const shownAt = React.useRef(0);
  const pauseStartedAt = React.useRef<number | null>(null);
  const explicitPauseMs = React.useRef(0);
  // Server flips the run into supported_retest — answers to items served in
  // that phase must carry supported:true or the server 409s them.
  const inRetest = React.useRef(false);
  // Four-area Discovery: the bundle's four-area coverage (per-area progress) and
  // the section-boundary break overlay. Null on a legacy session (no strip, no
  // extra break).
  const [accessContext, setAccessContext] = React.useState<BaselineAccessContextWire | null>(null);
  const [discovery, setDiscovery] = React.useState<DiscoveryBundleCoverage | null>(null);
  const [showBreak, setShowBreak] = React.useState(false);
  React.useEffect(() => {
    if (showBreak) {
      if (pauseStartedAt.current === null) pauseStartedAt.current = Date.now();
    } else if (pauseStartedAt.current !== null) {
      explicitPauseMs.current += Math.max(0, Date.now() - pauseStartedAt.current);
      pauseStartedAt.current = null;
    }
  }, [showBreak]);
  // "unknown" until the consent ledger answers; a learner-run baseline only
  // reaches this screen already consented (the server gate still holds).
  const [consentState, setConsentState] = React.useState<"unknown" | "needed" | "active">(
    audience === "learner" ? "active" : "unknown",
  );
  const [attested, setAttested] = React.useState(false);
  const [consentBusy, setConsentBusy] = React.useState(false);
  const [consentErr, setConsentErr] = React.useState(false);
  React.useEffect(() => {
    if (audience === "learner" || !learnerId) return;
    let alive = true;
    void getConsentStatus(learnerId).then((res) => {
      if (!alive) return;
      setConsentState(res.status === "success" && res.data?.active ? "active" : "needed");
    });
    return () => {
      alive = false;
    };
  }, [audience, learnerId]);

  // AIVO Focus (Phase 14): the adaptive baseline is a protectable session
  // type. Engages while items are being served (policy + entitlement
  // gated); the confirmed durable finalize is the verified completion, and
  // an error/abandon path releases before the flow moves on.
  const focus = useProtectedSession({
    sessionType: "baseline_assessment",
    learnerId,
    sessionRef: sessionId,
    active: phase === "item" || phase === "finalizing" || phase === "finalizeError",
  });
  React.useEffect(() => {
    if (phase === "result") void focus.complete();
    else if (phase === "error" || phase === "unsupported" || phase === "accessContextUnavailable") void focus.exit();
  }, [phase, focus]);

  /**
   * A guardian's consent is the missing step. An adult gets the consent step;
   * a learner session gets the neutral waiting screen, with no reason: the
   * consent form is not the learner's to see or to answer.
   */
  const openConsentStep = React.useCallback(() => {
    if (audience === "learner") {
      setPhase("waiting");
      return;
    }
    setConsentState("needed");
    setPhase("guardianConsent");
  }, [audience]);

  /**
   * One operation id per serving, reused on every retry of that serving, so
   * an answer whose response was lost is replayed by the server instead of
   * being refused as stale.
   */
  const operation = React.useRef<{ servedItemId: string; id: string } | null>(null);
  const operationIdFor = (servedItemId: string | undefined): string | undefined => {
    if (!servedItemId) return undefined;
    if (operation.current?.servedItemId !== servedItemId) {
      operation.current = {
        servedItemId,
        id: `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`,
      };
    }
    return operation.current.id;
  };

  /**
   * Finalize the run and advance ONLY on a confirmed durable write.
   *
   * This used to discard the Result: it awaited finalizeAdaptiveBaseline, then
   * unconditionally setPhase("done") and signalled completion. A finalize that
   * 4xx'd, 5xx'd or never reached assessment-svc still moved the parent on to
   * brain review, so onboarding proceeded — and a Brain Clone was reviewed and
   * approved — on top of a baseline that was never finalized and no learning
   * profile. Mirrors the web runner's `finalizeError` phase.
   *
   * The answers themselves are already persisted server-side item-by-item, so
   * the recovery is a plain retry of finalize (which is idempotent), not a
   * re-run of the whole discovery.
   */
  const finish = React.useCallback(
    async (sid: string) => {
      setPhase("finalizing");
      setFinalizeFailure(null);
      const r = await finalizeAdaptiveBaseline(learnerId, sid);
      if (r.status !== "success") {
        // Consent withdrawn before the finalize: the run is parked with every
        // answer kept. That is the consent step, not a finalize failure.
        if (classifyRunWriteFailure(r.status === "error" ? r.error : undefined) === "consent_required") {
          openConsentStep();
          return;
        }
        setFinalizeFailure(finalizeFailureFrom(r.status === "error" ? r.error : null));
        setPhase("finalizeError");
        return;
      }
      // HARD SUCCESS INVARIANT (red-team AIVO P0 §G): a finalize only counts
      // when a canonical adaptive-profile revision exists. The current server
      // guarantees a positive adaptiveProfileVersion on every 200; when the
      // deployed backend predates that field, verify by READ-BACK before
      // advancing to brain review — never on trust.
      let version: number | null = r.data?.adaptiveProfileVersion ?? null;
      if (!(typeof version === "number" && version > 0)) {
        const revs = await listProfileRevisions(learnerId);
        version = revs.status === "success" ? committedProfileVersion(revs.data ?? []) : null;
        if (version === null) {
          // An already-finalized session can never mint the missing revision
          // by retrying — that is a support case, not retry theater. A fresh
          // finalize that answered 200 without a committed revision stays
          // safely retryable.
          setFinalizeFailure(
            r.data?.alreadyFinalized === true
              ? { kind: "bankIntegrity", ref: null }
              : { kind: "transaction", retryable: true, ref: null },
          );
          setPhase("finalizeError");
          return;
        }
      }
      receipt.current = { sessionId: sid, profileVersion: version };
      // FX01: "Here is where you start" before onboarding moves on.
      setPhase("result");
    },
    [learnerId, openConsentStep],
  );

  const start = React.useCallback(async () => {
    if (!learnerId) {
      setPhase("error");
      return;
    }
    setPhase("loading");
    setModeNotice(null);
    const r = await startAdaptiveBaseline(learnerId, {
      ...(preparation ? { preparation } : {}),
      accessPreferences: {
        ...(access.responseMode ? { responseMode: access.responseMode } : {}),
        readAloud: access.readAloud,
        // Speech is admitted only with the device's grant attested; the
        // server records the attestation as provenance and refuses otherwise.
        ...(access.responseMode === "speech" && access.microphonePermission ? { microphonePermission: access.microphonePermission } : {}),
      },
    });
    if (r.status === "success" && r.data) {
      setSessionId(r.data.sessionId);
      setAccessContext(r.data.accessContext ?? null);
      if (r.data.discovery) setDiscovery(r.data.discovery);
      if (r.data.resumed) {
        setAnswered(r.data.itemsAnswered ?? 0);
        inRetest.current = r.data.phase === "supported_retest";
      } else {
        setAnswered(0);
        inRetest.current = false;
      }
      if (r.data.done || !r.data.item) {
        await finish(r.data.sessionId);
      } else {
        setItem(r.data.item);
        shownAt.current = Date.now();
        explicitPauseMs.current = 0;
        pauseStartedAt.current = null;
        setPhase("item");
      }
    } else if (r.status === "error" && isAccessContextUnavailable(r.error)) {
      // 503 access_context_unavailable: required access sources could not be read
      // and no unexpired authorized snapshot is available. Retryable; nothing started or scored.
      setPhase("accessContextUnavailable");
    } else if (r.status === "error" && r.error?.code === BASELINE_MODE_NOT_AVAILABLE) {
      // The chosen way to answer is not available by server truth (pending an
      // adult's confirmation, the speech service down, the microphone not
      // granted). No session opened; back to the access check with the typed
      // reason so another way can be picked — never a run labelled with a
      // mode it did not have.
      setModeNotice(tas("modeNotAvailable"));
      setPhase("intro");
    } else if (r.status === "error" && classifyRunWriteFailure(r.error) === "consent_required") {
      // Retrying can never clear a missing consent — ask for it instead.
      openConsentStep();
    } else if (r.status === "error" && isBaselinePrereqIncomplete(r.error)) {
      // 409 baseline_prerequisites_incomplete (ADR 0014): the required adult
      // inputs aren't confirmed yet, and the server created NO session. This
      // is a normal waiting state for the child — a neutral, child-safe
      // screen with a refresh, never an error and never anyone's fault.
      setPhase("waiting");
    } else if (
      r.status === "error" &&
      (r.error?.code === BASELINE_BANK_INSUFFICIENT ||
        r.error?.code === BASELINE_BANK_UNAVAILABLE ||
        r.error?.code === ADULT_BASELINE_UNSUPPORTED)
    ) {
      // Content-capability refusal: no reviewed bank can measure this grade
      // band yet. Retrying can never clear it, so the honest card says so
      // instead of offering "Try again" theater.
      setUnsupportedCode(r.error?.code ?? BASELINE_BANK_INSUFFICIENT);
      setPhase("unsupported");
    } else {
      setPhase("error");
    }
  }, [learnerId, finish, access, tas, openConsentStep, preparation]);

  // Construct guard: a letter-sounds (decoding) item measures reading the
  // print itself, so read-aloud would silently turn it into a listening test.
  // The prompt is never spoken for it; the learner is told why instead.
  // F06 (web parity) + B14: read-aloud follows the learner's access choice and
  // is never applied to a decoding item — the server's `readAloudSuppressed`
  // flag on the served item, or the local construct guard.
  const { responseMode, readAloud } = access;
  const reducedMotion = accessContext?.sensory?.reducedMotion === true;
  const reducedAudio = accessContext?.sensory?.reducedAudio === true;
  const readAloudBlocked = item?.readAloudSuppressed === "construct_restricted" || isDecodingConstruct(item);
  const canReadAloud = readAloud !== "off" && !readAloudBlocked && Boolean(item?.prompt);
  // Held while a break is offered or reducedAudio is enabled (independent of reducedMotion);
  // the prompt is spoken automatically only when readAloud === "always" and reducedAudio is off.
  React.useEffect(() => {
    if (item?.readAloudSuppressed === "construct_restricted") return;
    if (reducedAudio) return;
    if (readAloud === "always" && !showBreak && !isDecodingConstruct(item) && item?.prompt) speak(item.prompt);
  }, [item, readAloud, showBreak, reducedAudio]);
  const pick = async (choiceId: string) => {
    if (busy || !item || !sessionId) return;
    setBusy(true);
    const committedAtMs = Date.now();
    const foregroundExposureMs = Math.max(
      0,
      committedAtMs - shownAt.current - explicitPauseMs.current,
    );
    const supportRendered = Boolean(inRetest.current && item?.support);
    const actualResponseMode = responseMode === "speech" ? "touch" : (responseMode ?? "touch");
    const r = await respondAdaptiveBaseline(
      learnerId,
      sessionId,
      item.servedActivityId,
      choiceId,
      foregroundExposureMs,
      inRetest.current,
      item.servedItemId,
      {
        operationId: operationIdFor(item.servedItemId),
        supportRendered,
        supportUsed: Boolean(supportRendered && item?.support?.hint),
        actualResponseMode,
        telemetry: {
          shownAtMs: shownAt.current,
          committedAtMs,
          foregroundExposureMs,
          explicitPauseMs: explicitPauseMs.current,
          readAloudBlockedForConstruct: readAloudBlocked,
          supportRendered,
          supportUsed: Boolean(supportRendered && item?.support?.hint),
          selectedResponseMode: responseMode ?? "touch",
          actualResponseMode,
          partnerAssisted: responseMode === "partner",
        },
      },
    );
    setBusy(false);
    if (r.status !== "success" || !r.data) {
      if (isAccessContextUnavailable(r.status === "error" ? r.error : undefined)) {
        setPhase("accessContextUnavailable");
        return;
      }
      // A refusal that is a state, not an error. These used to show the
      // generic error card: a consent withdrawn mid-run looked like a broken
      // service.
      switch (classifyRunWriteFailure(r.status === "error" ? r.error : undefined)) {
        case "consent_required":
          // Parked with every answer kept; resumes at this item once consent is on file.
          openConsentStep();
          return;
        case "awaiting_finalization":
          // Nothing is left to answer: finalize THIS session, never start another.
          await finish(sessionId);
          return;
        case "state_conflict":
          // Another write changed the run: re-read it and continue from there.
          await start();
          return;
        default:
          setPhase("error");
          return;
      }
    }
    // Phase AFTER this answer governs how the NEXT item must be answered.
    inRetest.current = r.data.phase === "supported_retest";
    setAnswered(r.data.itemsAnswered);
    if (r.data.discovery) setDiscovery(r.data.discovery);
    if (r.data.done || !r.data.item) {
      await finish(sessionId);
    } else {
      setItem(r.data.item);
      shownAt.current = Date.now();
      explicitPauseMs.current = 0;
      pauseStartedAt.current = null;
      // Four-area Discovery: offer a calm break at a section boundary.
      if (r.data.offerBreak) setShowBreak(true);
    }
  };

  /**
   * "Finish later" (four-area Discovery): durably pause the bundle server-side
   * (never scored) so the learner resumes exactly where they left off, then hand
   * control back to onboarding. Navigation happens regardless — a failed pause
   * must never trap the family on this screen; the in-progress bundle resumes on
   * return either way.
   */
  const finishLater = React.useCallback(async () => {
    let pause: "server_paused" | "pause_failed" | "not_started" = "not_started";
    if (sessionId && discovery) {
      try {
        const res = await pauseAdaptiveBaseline(learnerId, sessionId, "finish_later");
        pause = res.status === "success" ? "server_paused" : "pause_failed";
      } catch {
        pause = "pause_failed";
      }
    }
    onOutcome({ kind: "savedForLater", learnerId, sessionId, pause });
  }, [learnerId, sessionId, discovery, onOutcome]);

  const grantGuardianConsent = async () => {
    if (consentBusy || !attested) return;
    setConsentBusy(true);
    setConsentErr(false);
    // The honest method for an authenticated guardian's on-screen
    // affirmation — never recorded as a signed form (M06). The ONE
    // enrollment consent covers the AI use the card discloses, third-party AI
    // included (product owner decision 2026-12-03).
    const res = await grantConsent(learnerId, undefined, "in_app_attestation", {
      scope: ENROLLMENT_CONSENT_SCOPE,
      evidenceRef: aiDisclosureEvidenceRef("mobile/onboarding/baseline#guardian-consent"),
    });
    setConsentBusy(false);
    if (res.status === "success") {
      setConsentState("active");
      if (!onConsentReady) void start();
    } else {
      setConsentErr(true);
    }
  };

  // Consent already on file (or the ledger answered while the card was
  // open): continue straight into the run — never re-ask.
  React.useEffect(() => {
    if (phase === "guardianConsent" && consentState === "active") {
      if (onConsentReady) onConsentReady();
      else void start();
    }
  }, [phase, consentState, start, onConsentReady]);

  const begin = () => {
    if (consentState === "active") void start();
    else setPhase("guardianConsent");
  };

  if (phase === "guardianConsent") {
    // Scrolls: with the AI-use disclosure the card can be taller than a
    // phone screen, and the agreement and its buttons must stay reachable.
    return (
      <MobileThemeProvider tone={tone}>
        <ScrollView contentContainerStyle={s.centerScroll} testID="baseline-consent-scroll">
          <MobileCard style={s.card}>
            <Text style={s.eyebrow}>{tae("consentGate.kicker")}</Text>
            <Text style={s.title} accessibilityRole="header">{tae("consentGate.title", { name })}</Text>
            <Text style={s.sub}>{tae("consentGate.body", { name })}</Text>
            {(["point1", "point2", "point3"] as const).map((k) => (
              <Text key={k} style={s.sub}>{tae(`consentGate.${k}`, { name })}</Text>
            ))}
            <AiUseDisclosureNative
              testID="baseline-consent-ai-disclosure"
              style={{ marginTop: SPACE.xs, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: SPACE.md }}
              textStyle={{ fontSize: 14, lineHeight: 21 }}
            />
            <Pressable
              testID="baseline-consent-attest"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: attested }}
              aria-checked={attested}
              onPress={() => setAttested((v) => !v)}
              style={{ flexDirection: "row", gap: SPACE.sm, alignItems: "flex-start", minHeight: TARGET.min, paddingVertical: SPACE.sm }}
            >
              <View
                style={{
                  width: 22, height: 22, borderRadius: RADIUS.sm, borderWidth: 2, marginTop: 2,
                  borderColor: C.primary, backgroundColor: attested ? C.primary : "transparent",
                  alignItems: "center", justifyContent: "center",
                }}
              >
                {attested ? <Icon name="check" size={14} color={C.white} /> : null}
              </View>
              <Text style={[s.sub, { flex: 1, marginTop: 0 }]}>{tae("consentGate.attest", { name })}</Text>
            </Pressable>
            {consentErr ? (
              <Text accessibilityLiveRegion="polite" style={[s.sub, { color: C.dangerInk }]}>{tae("consentGate.error")}</Text>
            ) : null}
            <MobileButton
              label={consentBusy ? tae("consentGate.saving") : tae("consentGate.cta")}
              onPress={grantGuardianConsent}
              disabled={!attested || consentBusy}
              testID="baseline-consent-grant"
            />
            <MobileButton label={tae("consentGate.notNow")} onPress={() => onOutcome({ kind: "consentDeclined", learnerId })} variant="outline" testID="baseline-consent-not-now" />
          </MobileCard>
        </ScrollView>
      </MobileThemeProvider>
    );
  }

  if (phase === "intro") {
    return (
      <MobileThemeProvider tone={tone}>
        <View style={s.center}>
          <MobileCard style={s.card}>
            <Text style={s.eyebrow}>{t("eyebrow")}</Text>
            <Text style={s.title}>{t("introTitle", { name })}</Text>
            <Text style={s.sub}>{t("introSub")}</Text>
            <BaselineAccessCheck learnerId={learnerId} onSelection={setAccess} startNotice={modeNotice} />
            <MobileButton label={t("startCta", { name })} onPress={begin} testID="baseline-start" />
            <MobileButton label={t("saveLater")} onPress={() => onOutcome({ kind: "savedForLater", learnerId, sessionId, pause: "not_started" })} variant="outline" testID="baseline-save-later" />
          </MobileCard>
        </View>
      </MobileThemeProvider>
    );
  }

  if (phase === "result" || phase === "done") {
    return (
      <MobileThemeProvider tone={tone}>
        <BaselineResult
          learnerId={learnerId}
          name={name}
          audience={audience}
          onContinue={() => {
            if (phase === "done" || !receipt.current) return;
            setPhase("done");
            onOutcome({ kind: "finalized", learnerId, ...receipt.current });
          }}
        />
      </MobileThemeProvider>
    );
  }

  if (phase === "loading" || phase === "finalizing") {
    return (
      <MobileThemeProvider tone={tone}>
        <View style={s.center}>
          <MobileState kind="loading" title={phase === "finalizing" ? t("building") : t("gettingReady")} testID="baseline-loading" />
        </View>
      </MobileThemeProvider>
    );
  }

  // Finalization failed AFTER the learner finished. Each TYPED failure class
  // renders its own honest recovery (red-team AIVO P0 §E) — never one generic
  // shrug. There is deliberately no "continue for now" on any of them:
  // continuing would advance onboarding into brain review on a baseline that
  // was never finalized. The answers are saved in every one of these states;
  // retrying re-POSTs the SAME idempotent finalize, never a restart. The
  // onboarding Header's Cancel remains the way out, and it leaves the flow
  // un-advanced.
  if (phase === "finalizeError") {
    const kind = finalizeFailure?.kind ?? "transaction";
    // Retry is offered only where re-POSTing can actually succeed or
    // re-check a server-side gate; auth/identity failures and the
    // support-escalation state get instructions instead of retry theater.
    const retryable = kind === "transaction" || kind === "unavailable" || kind === "prerequisites" || kind === "gradeUnresolvable";
    const copy: Record<string, { title: string; sub: string; cta?: string }> = {
      prerequisites: { title: t("finalizePrereqTitle"), sub: t("finalizePrereqSub", { name }), cta: t("finalizeCheckAgain") },
      sessionExpired: { title: t("finalizeExpiredTitle"), sub: t("finalizeExpiredSub", { name }) },
      notAuthorized: { title: t("finalizeNotAuthorizedTitle"), sub: t("finalizeNotAuthorizedSub", { name }) },
      sessionMissing: { title: t("finalizeMissingTitle"), sub: t("finalizeMissingSub", { name }) },
      bankIntegrity: { title: t("finalizeIntegrityTitle"), sub: t("finalizeIntegritySub", { name }) },
      gradeUnresolvable: { title: t("finalizeGradeTitle", { name }), sub: t("finalizeGradeSub", { name }) },
      unavailable: { title: t("finalizeUnavailableTitle"), sub: t("finalizeUnavailableSub", { name }), cta: t("tryAgain") },
      transaction: { title: t("finalizeErrorTitle"), sub: t("finalizeErrorSub", { name }) },
    };
    const c = copy[kind] ?? copy.transaction;
    return (
      <MobileThemeProvider tone={tone}>
        <View style={s.center}>
          <MobileCard style={s.card} testID={`baseline-finalize-${kind}`}>
            <Text style={s.title}>{c.title}</Text>
            <Text style={s.sub}>{c.sub}</Text>
            {retryable ? (
              <MobileButton
                label={c.cta ?? t("tryAgain")}
                testID="baseline-finalize-retry"
                onPress={() => {
                  if (sessionId) void finish(sessionId);
                }}
              />
            ) : null}
            {finalizeFailure?.ref ? (
              <Text style={s.refText} testID="baseline-finalize-ref">
                {t("finalizeRef", { ref: finalizeFailure.ref })}
              </Text>
            ) : null}
          </MobileCard>
        </View>
      </MobileThemeProvider>
    );
  }

  // Neutral child-safe waiting screen (design board 1e): the grown-ups'
  // required inputs aren't confirmed yet. No blame, no adult names, no scored
  // items — just a gentle explanation and a refresh that re-checks the gate.
  if (phase === "waiting") {
    return (
      <MobileThemeProvider tone={tone}>
        <View style={s.center}>
          <MobileCard style={s.card} testID="baseline-prerequisite-waiting">
            <Text style={s.title}>{t("waitingTitle")}</Text>
            <Text style={s.sub}>{t("waitingBody")}</Text>
            <MobileButton label={t("waitingRefresh")} onPress={start} testID="baseline-waiting-refresh" />
          </MobileCard>
        </View>
      </MobileThemeProvider>
    );
  }

  // 503 access_context_unavailable: recoverable retryable pause when access
  // sources cannot be read and no unexpired snapshot is available. Never a
  // wrong answer, dead-end error, or finished run.
  if (phase === "accessContextUnavailable") {
    return (
      <MobileThemeProvider tone={tone}>
        <View style={s.center}>
          <MobileCard style={s.card} testID="baseline-access-context-unavailable">
            <Text style={s.title}>{tm("accessUnavailableTitle")}</Text>
            <Text style={s.sub}>
              {tm("accessUnavailableBody")}
            </Text>
            <MobileButton label={t("tryAgain")} onPress={start} testID="baseline-access-context-retry" />
            <MobileButton
              label={t("saveLater")}
              onPress={() => onOutcome({ kind: "savedForLater", learnerId, sessionId, pause: "not_started" })}
              variant="outline"
              testID="baseline-access-context-later"
            />
          </MobileCard>
        </View>
      </MobileThemeProvider>
    );
  }

  if (phase === "error") {
    return (
      <MobileThemeProvider tone={tone}>
        <View style={s.center}>
          <MobileState kind="unavailable" title={t("errorTitle")} reason={t("errorSub", { name })} testID="baseline-unavailable" />
          <MobileButton label={t("tryAgain")} onPress={start} />
          <MobileButton label={t("continueForNow")} onPress={() => onOutcome({ kind: "unavailable", learnerId })} variant="outline" testID="baseline-continue-unavailable" />
        </View>
      </MobileThemeProvider>
    );
  }

  // Honest content-capability refusal: the reviewed bank cannot measure this
  // grade band yet, and retrying can never change that — so unlike the error
  // card there is NO "Try again", only the truth and the way forward.
  if (phase === "unsupported") {
    return (
      <MobileThemeProvider tone={tone}>
        <View style={s.center}>
          <MobileCard style={s.card} testID="baseline-unsupported">
            <Text style={s.title}>{t("unsupportedTitle", { name })}</Text>
            <Text style={s.sub}>{t("unsupportedSub", { name })}</Text>
            <MobileButton label={t("continueForNow")} onPress={() => onOutcome({ kind: "unsupported", learnerId, code: unsupportedCode })} testID="baseline-continue-unsupported" />
          </MobileCard>
        </View>
      </MobileThemeProvider>
    );
  }

  // Four-area Discovery: a section-boundary break (never a penalty), with a
  // durable "Finish later" that pauses the bundle server-side. The web runner's
  // every-5 cadence is server-driven here via offerBreak at section boundaries.
  if (showBreak) {
    return (
      <MobileThemeProvider tone={tone}>
        <View style={s.center}>
          <MobileCard style={s.card} testID="baseline-break">
            <Text style={s.title}>{t("breakTitle")}</Text>
            <Text style={s.sub}>{t("breakBody")}</Text>
            <MobileButton label={t("breakKeepGoing")} testID="baseline-break-keep" onPress={() => setShowBreak(false)} />
            <MobileButton label={t("breakFinishLater")} variant="outline" onPress={finishLater} testID="baseline-break-finish-later" />
          </MobileCard>
        </View>
      </MobileThemeProvider>
    );
  }

  const snapshotAvailability =
    accessContext?.availability?.state === "last_authorized_snapshot" ? accessContext.availability : null;

  // phase === "item"
  return (
    <MobileThemeProvider tone={tone}>
      <View style={s.itemWrap}>
        {discovery ? <DiscoveryProgress coverage={discovery} currentArea={item?.section ?? null} t={t} /> : null}
        {snapshotAvailability ? (
          <View style={s.itemTop} testID="baseline-access-snapshot-banner" accessibilityRole="text">
            <View style={s.warmup}>
              <Text style={s.warmupText}>
                {snapshotAvailability.expiresAt
                  ? tm("accessSnapshotExpires", { expires: snapshotAvailability.expiresAt })
                  : tm("accessSnapshot")}
              </Text>
            </View>
          </View>
        ) : null}
        {reducedMotion || reducedAudio ? (
          <View style={s.itemTop}>
            {reducedMotion ? (
              <Text style={s.progress} testID="baseline-reduced-motion">{tm("reducedMotion")}</Text>
            ) : null}
            {reducedAudio ? (
              <Text style={s.progress} testID="baseline-reduced-audio">{tm("reducedAudio")}</Text>
            ) : null}
          </View>
        ) : null}
        <View style={s.itemTop}>
          <View style={s.warmup}>
            <Icon name="calm" size={16} color={C.primaryDeep} strokeWidth={1.75} />
            <Text style={s.warmupText}>{tae("assentSub")}</Text>
          </View>
          {answered > 0 ? <Text style={s.progress}>{t("answeredDone", { answered })}</Text> : null}
        </View>
        <MobileCard style={s.card}>
          <Text style={s.prompt}>{item?.prompt}</Text>
          {inRetest.current && item?.support?.hint ? (
            <View testID="baseline-support-scaffold" style={s.warmup}>
              <Text style={s.warmupText}>{item.support.hint}</Text>
            </View>
          ) : null}
          {canReadAloud ? (
            <MobileButton label={tae("readToMe")} variant="outline" onPress={() => item?.prompt && speak(item.prompt)} testID="baseline-read-aloud" />
          ) : null}
          {readAloud !== "off" && readAloudBlocked ? (
            // B14 / F06: this item's construct refuses read-aloud (the server
            // marked the serving, or it decodes print) — say so instead of
            // silently reading or silently not.
            <Text style={s.sub} testID="baseline-read-aloud-suppressed" accessibilityLiveRegion="polite">{tas("readAloudSuppressed")}</Text>
          ) : null}
          {responseMode === "speech" ? (
            // Speech capture is not available on this device yet: the chosen
            // mode is honoured as a preference, and the learner is told to tap.
            <Text style={s.sub} testID="baseline-speech-unavailable" accessibilityLiveRegion="polite">{t("speechCaptureUnavailable")}</Text>
          ) : null}
          {/* A tap answers at once (pick() submits), so each choice is a
              button: there is no selected-but-unconfirmed state for a radio
              to report. The letter badge is decoration; the label names it. */}
          <View style={s.choices}>
            {(item?.choices ?? []).map((c, idx) => {
              const letter = String.fromCharCode(65 + idx);
              return (
                <View key={c.id} style={s.choiceRow}>
                  <Pressable
                    testID={`baseline-choice-${c.id}`}
                    onPress={() => pick(c.id)}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={c.label}
                    style={({ pressed }) => [s.choice, pressed && !reducedMotion && s.choicePressed, busy && { opacity: 0.6 }]}
                  >
                    <View style={s.choiceBadge} accessible={false} importantForAccessibility="no-hide-descendants">
                      <Text style={s.choiceBadgeText}>{letter}</Text>
                    </View>
                    <Text style={s.choiceText}>{c.label}</Text>
                  </Pressable>
                  {canReadAloud && c.label ? (
                    <Pressable
                      testID={`baseline-choice-speak-${c.id}`}
                      onPress={() => speak(c.label)}
                      accessibilityRole="button"
                      accessibilityLabel={`${tae("readToMe")}: ${c.label}`}
                      style={({ pressed }) => [s.choiceSpeak, pressed && !reducedMotion && s.choicePressed]}
                    >
                      <Icon name="mic" size={18} color={C.primaryDeep} strokeWidth={2} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>
        </MobileCard>
        {discovery ? (
          <View style={s.breakRow}>
            <MobileButton label={tob("takeBreak")} variant="outline" icon="calm" onPress={() => setShowBreak(true)} testID="baseline-take-break" />
          </View>
        ) : null}
      </View>
    </MobileThemeProvider>
  );
}

/** Learner-facing four-area progress strip: coverage STATES only, current area
 *  highlighted (D01 1l). No grades, no gaps, no psychometrics. */
function DiscoveryProgress({
  coverage,
  currentArea,
  t,
}: {
  coverage: DiscoveryBundleCoverage;
  currentArea: DiscoveryAreaKey | null;
  t: ReturnType<typeof useTranslations>;
}): React.JSX.Element {
  return (
    <View style={s.progressStrip} accessibilityLabel={t("discoveryProgress.label")}>
      {DISCOVERY_AREA_KEYS.map((area) => {
        const entry = coverage.areas.find((a) => a.key === area);
        const status = area === currentArea ? "active" : entry && isCountedCoverageState(entry.state) ? "done" : "upcoming";
        return (
          <View
            key={area}
            accessibilityLabel={`${t(`discoveryProgress.areas.${area}`)}: ${t(`discoveryProgress.status.${status}`)}`}
            style={[
              s.progressPill,
              status === "active" && s.progressPillActive,
              status === "done" && s.progressPillDone,
            ]}
          >
            {status === "done" ? <Icon name="check" size={14} color={C.successInk} strokeWidth={2} /> : null}
            <Text
              style={[
                s.progressPillText,
                status === "active" && s.progressPillTextActive,
                status === "done" && s.progressPillTextDone,
              ]}
            >
              {t(`discoveryProgress.areas.${area}`)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: SPACE.lg, gap: SPACE.md },
  centerScroll: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: SPACE.lg, gap: SPACE.md },
  itemWrap: { flex: 1, justifyContent: "center", padding: SPACE.lg, gap: SPACE.md },
  card: { width: "100%", maxWidth: 560, alignSelf: "center", borderRadius: RADIUS.panel, padding: SPACE.xl, gap: SPACE.sm },
  eyebrow: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.primaryDeep, letterSpacing: 1.2 },
  title: { fontFamily: FONT.heading, fontSize: 28, lineHeight: 34, color: C.ink, marginTop: SPACE.xs },
  sub: { fontFamily: FONT.bodyMd, fontSize: 16, color: C.ink2, lineHeight: 24 },
  prompt: { fontFamily: FONT.heading, fontSize: 28, color: C.ink, lineHeight: 34 },
  choices: { gap: SPACE.sm, marginTop: SPACE.md },
  choiceRow: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  choice: { flex: 1, minWidth: 0, minHeight: Math.max(TARGET.tabLearner, 64), flexDirection: "row", alignItems: "center", gap: SPACE.sm, borderWidth: 2, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.row, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm },
  choicePressed: { borderColor: C.primary, backgroundColor: C.primaryWash },
  choiceBadge: { width: 36, height: 36, borderRadius: RADIUS.md, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  choiceBadgeText: { fontFamily: FONT.heading, fontSize: 16, color: C.primaryDeep },
  choiceText: { flex: 1, flexShrink: 1, minWidth: 0, fontFamily: FONT.bodyBold, fontSize: 18, lineHeight: 24, color: C.ink },
  choiceSpeak: { width: 44, height: 44, minWidth: 44, minHeight: 44, borderRadius: RADIUS.chip, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  itemTop: { width: "100%", maxWidth: 560, alignSelf: "center", flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm },
  warmup: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", gap: SPACE.xs, backgroundColor: C.primaryWash, borderRadius: RADIUS.chip, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs },
  warmupText: { flex: 1, flexShrink: 1, fontFamily: FONT.bodyBold, fontSize: 14, lineHeight: 20, color: C.primaryDeep },
  breakRow: { width: "100%", maxWidth: 560, alignSelf: "center", alignItems: "flex-start" },
  progress: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.ink2 },
  progressStrip: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: SPACE.xs },
  progressPill: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: RADIUS.chip, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  progressPillActive: { backgroundColor: C.primaryWash, borderColor: C.primary },
  progressPillDone: { backgroundColor: C.successWash, borderColor: C.successBorder },
  progressPillText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.ink2 },
  progressPillTextActive: { color: C.primaryDeep },
  progressPillTextDone: { color: C.successInk },
  refText: { marginTop: SPACE.md, fontFamily: FONT.bodyMd, fontSize: 12, color: C.ink2 },
});

const DECODING_AREAS: ReadonlySet<string> = new Set(["letter_sounds"]);
/** Items whose construct is decoding print: read-aloud must not be applied. */
export function isDecodingConstruct(item: Pick<RenderItem, "area"> | null | undefined): boolean {
  return Boolean(item?.area && DECODING_AREAS.has(item.area));
}
