/**
 * ActivationFlow — the container that wires machine + cursor + api + existing
 * rails together. Mounts as ONE screen ("activation") behind the
 * activation_v2 flag; the legacy Onboarding screen stays registered and
 * untouched (MIGRATION.md — rollback is the flag alone).
 *
 * Responsibilities:
 *  - drive activationReducer; persist the cursor after every step commit
 *  - resume: parse stored cursor → revalidateCursor(REAL server truth) → jump
 *  - consent-before-learner-data: the machine invariant, with the server
 *    grant materialized atomically at learner creation (see bindRealApi)
 *  - plan AFTER preview: Free resolves inline (server-confirmed); a paid
 *    choice hands off to the EXISTING Billing screen (store rails + server
 *    verification live there) and the resume revalidation picks the flow
 *    back up once the entitlement confirms — no billing code is duplicated
 *  - first activity: the EXISTING server-authoritative adaptive warm-up
 *    runner (screens/Baseline.tsx), which the legacy flow already runs in
 *    parent context — never a synthetic session
 *
 * DELIBERATE DIFFERENCE FROM THE HANDOFF: the auth step is not rendered here.
 * This component mounts SIGNED-IN (the welcome + auth surfaces are the
 * existing Login/ClerkAuth stack, reached from App.tsx), so the machine is
 * fast-forwarded past welcome/auth in the initializer. Rendering a dispatch
 * during render — the handoff's `case "auth"` — is a React error besides.
 */
import * as React from "react";
import { AccessibilityInfo } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useTranslations } from "@mobile/i18n";
import { Baseline } from "@mobile/screens/Baseline";
import { opensProfileReview } from "@mobile/lib/baselineOutcome";
import type { ActivationApiClient, ConsentAffirmation, StarterPreview } from "./api/activationApi";
import {
  activationReducer,
  initialActivationState,
  type ActivationEvent,
  type ActivationState,
} from "./state/activationMachine";
import {
  clearCursor,
  parseStoredCursor,
  revalidateCursor,
  saveCursor,
  cursorKeyFor,
  cursorPointerKeyFor,
  type ActivationCursor,
  type ActivationServerTruth,
  type ProgressStore,
} from "./state/activationProgress";
import { emitActivationEvent } from "./analytics/events";
import {
  AiDeclinedScreen,
  AiDisclosureScreen,
  AuthorityScreen,
  ConsentReceiptScreen,
  CoppaConsentScreen,
} from "./screens/ConsentScreens";
import {
  DuplicateLearnerScreen,
  LearnerBasicsScreen,
  PrioritiesScreen,
  SensoryScreen,
  SnapshotScreen,
  type SnapshotQuestion,
} from "./screens/QuickStartScreens";
import { PreviewScreen } from "./screens/PreviewScreen";
import { PlanScreen } from "./screens/PlanScreen";
import {
  AdultGateScreen,
  HandoffStartScreen,
  LearnerIntroScreen,
  RecapScreen,
  type HandoffActivity,
} from "./screens/HandoffScreens";

/** SecureStore-backed cursor store (same primitive onboardingProgress uses). */
export const secureProgressStore: ProgressStore = {
  getItem: (k) => SecureStore.getItemAsync(k),
  setItem: (k, v) => SecureStore.setItemAsync(k, v),
  removeItem: (k) => SecureStore.deleteItemAsync(k),
};

/**
 * The six snapshot questions — CANONICAL `${section}.${field}` ids from the
 * shared assessment instrument, so answers land in the real multi-rater
 * record. Copy comes from the activation catalog; option ids are the
 * instrument's canonical enum values.
 */
export function snapshotQuestions(
  t: (key: string, vals?: Record<string, string | number>) => string,
): SnapshotQuestion[] {
  const q = (
    section: string,
    field: string,
    multi: boolean,
    key: string,
    optionIds: string[],
  ): SnapshotQuestion => ({
    section,
    field,
    multi,
    category: t(`${key}Category`),
    prompt: t(`${key}Prompt`),
    whyKey: t(`${key}Why`),
    options: optionIds.map((id) => ({ id, label: t(`${key}_${id}`) })),
  });
  return [
    q("comfort", "reading_comfort", false, "reading", ["new", "buildingLevel", "ongrade", "loves"]),
    q("comfort", "math_comfort", false, "math", ["new", "buildingLevel", "ongrade", "loves"]),
    q("energy", "focus", true, "focus", ["movementBreaks", "quietSpace", "shortTasks", "visualTimer"]),
    q("sensory", "change", false, "change", ["calm", "headsUp", "tricky", "depends"]),
    q("frustration", "triggers", true, "frustration", ["transitions", "hard_tasks", "time_pressure", "sensory_overload"]),
    q("pace", "preferred", false, "pace", ["slow", "steady", "fast"]),
  ];
}

/** The snapshot answer keys, for counting server truth on resume. */
export const SNAPSHOT_ANSWER_KEYS = [
  "comfort.reading_comfort",
  "comfort.math_comfort",
  "energy.focus",
  "sensory.change",
  "frustration.triggers",
  "pace.preferred",
] as const;

export interface ActivationFlowDeps {
  api: ActivationApiClient;
  store: ProgressStore;
  userId: string;
  osReducedMotion: boolean;
  /** Catalog meta for the paid cards (billing-entitlements PLAN_CATALOG). */
  planMeta: Record<"pro" | "premium", { name: string; priceLabel: string; trialDays: number }> | null;
  storeRail: "storekit" | "play" | "none";
  storePriceFor: (plan: "pro" | "premium") => string | null;
  /** Existing rails, injected. */
  onPrivacyPolicy: () => void;
  /** Route to the EXISTING Billing screen with the learner + plan preselected. */
  onChoosePaid: (learnerId: string, plan: "pro" | "premium") => void;
  onRestorePurchases: () => void;
  onExitToParentHome: () => void;
  /** Server truth reads for resume revalidation (injected for testability). */
  readServerTruth: (api: ActivationApiClient, userId: string) => Promise<{
    truth: ActivationServerTruth;
    learnerId: string | null;
    learnerName: string;
  }>;
  /** Optional: skip the resume read (fresh accounts — nothing to resume). */
  skipResume?: boolean;
}

type BootPhase =
  | { kind: "loading" }
  | { kind: "ready"; initial: ActivationState; learnerId: string | null; learnerName: string };

/** Build the machine state a revalidated cursor resumes into. */
export function stateForCursor(
  cursor: ActivationCursor,
  learnerId: string | null,
  affirmed: boolean,
): ActivationState {
  return {
    ...initialActivationState,
    step: cursor.step,
    substep: cursor.substep ?? "basics",
    questionIndex: cursor.questionIndex ?? 0,
    learnerId,
    // A resumed flow past the consent steps implies the server consent row
    // exists (revalidateCursor sends consentVersion==null back to authority),
    // so the machine's write gate reflects the server truth it was told.
    consent: affirmed
      ? { ...initialActivationState.consent, coppaVersion: "server", receiptId: "server" }
      : initialActivationState.consent,
  };
}

export function ActivationFlow(deps: ActivationFlowDeps) {
  const t = useTranslations("activation.flow");
  const tq = useTranslations("activation.snapshotQuestions");
  const [boot, setBoot] = React.useState<BootPhase>({ kind: "loading" });
  const [state, rawDispatch] = React.useReducer(
    activationReducer,
    null,
    // Signed-in mount: the machine starts past welcome/auth at authority.
    () => ({ ...initialActivationState, step: "authority" as const }),
  );
  const [affirmation, setAffirmation] = React.useState<ConsentAffirmation | null>(null);
  const [aiDeclinedSeen, setAiDeclinedSeen] = React.useState<"no" | "pending" | "done">("no");
  const [learnerName, setLearnerName] = React.useState<string>("");
  const [preview, setPreview] = React.useState<StarterPreview | null>(null);
  const [activityDone, setActivityDone] = React.useState(false);
  const [resolvedPlan, setResolvedPlan] = React.useState<
    "free" | "pro" | "premium" | "enterprise" | null
  >(null);
  const questions = React.useMemo(() => snapshotQuestions(tq), [tq]);

  const dispatch = React.useCallback((e: ActivationEvent) => rawDispatch(e), []);
  // The reducer cannot "jump"; resume replays the revalidated state through a
  // reset action the reducer doesn't know — so the component keys the reducer
  // by remounting on boot. Simplest correct mechanism: hold resumed state in a
  // ref applied via RESUME below.
  const [resumed, setResumed] = React.useState<ActivationState | null>(null);
  const s = resumed ?? state;

  // ---- boot: stored cursor is a hint; server truth decides (fail-closed) ----
  React.useEffect(() => {
    let live = true;
    (async () => {
      if (deps.skipResume) {
        if (live) setBoot({ kind: "ready", initial: state, learnerId: null, learnerName: "" });
        return;
      }
      try {
        const { truth, learnerId, learnerName: name } = await deps.readServerTruth(deps.api, deps.userId);
        const raw = await deps.store
          .getItem(cursorKeyFor(deps.userId, learnerId))
          .catch(() => null);
        const stored = parseStoredCursor(raw);
        const cursor = revalidateCursor(stored, truth);
        if (!live) return;
        if (stored) emitActivationEvent("activation_resumed", { step: cursor.step, source: "projection" });
        setLearnerName(name);
        setResolvedPlan(truth.planResolved ? "free" : null);
        // Nothing to resume → fresh flow from authority.
        const affirmed = truth.consentVersion != null;
        if (cursor.step === "authority" && !stored) {
          setBoot({ kind: "ready", initial: state, learnerId: null, learnerName: name });
          return;
        }
        const next = stateForCursor(cursor, learnerId, affirmed);
        setResumed(next);
        setBoot({ kind: "ready", initial: next, learnerId, learnerName: name });
      } catch {
        // Server truth unavailable: fail closed to the earliest step — the
        // flow re-opens at authority and every write re-validates on its own.
        if (live) setBoot({ kind: "ready", initial: state, learnerId: null, learnerName: "" });
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Once resumed state is seeded, subsequent events flow through the reducer
  // applied on top of it.
  const liveDispatch = React.useCallback(
    (e: ActivationEvent) => {
      if (resumed) {
        setResumed((cur) => (cur ? activationReducer(cur, e) : cur));
      } else {
        dispatch(e);
      }
    },
    [resumed, dispatch],
  );

  // ---- persist the cursor on every step/substep/question change ----
  const persisted = React.useRef<string>("");
  React.useEffect(() => {
    if (boot.kind !== "ready") return;
    const cursor: ActivationCursor = {
      step: s.step,
      substep: s.substep,
      questionIndex: s.questionIndex,
      planResolved: s.step === "handoff" || s.step === "home",
      updatedAt: new Date().toISOString(),
    };
    const sig = `${cursor.step}/${cursor.substep}/${cursor.questionIndex}/${cursor.planResolved}`;
    if (sig !== persisted.current) {
      persisted.current = sig;
      void saveCursor(deps.store, deps.userId, s.learnerId, cursor);
    }
    if (s.step === "home") {
      void clearCursor(deps.store, deps.userId, s.learnerId);
      void deps.store.removeItem(cursorPointerKeyFor(deps.userId)).catch(() => undefined);
    }
  }, [boot.kind, s.step, s.substep, s.questionIndex, s.learnerId, deps.store, deps.userId]);

  if (boot.kind === "loading") return null;

  const q = questions[Math.min(s.questionIndex, questions.length - 1)];

  // ---- render by machine state (screens never decide sequence) ----
  switch (s.step) {
    case "welcome":
    case "auth":
      // Unreachable signed-in (initializer starts at authority); render
      // nothing rather than a surface this mount cannot serve.
      return null;
    case "authority":
      return (
        <AuthorityScreen
          onBack={deps.onExitToParentHome}
          onConfirmed={(authority) => liveDispatch({ type: "AUTHORITY_CONFIRMED", authority })}
        />
      );
    case "coppa":
      return (
        <CoppaConsentScreen
          api={deps.api}
          authority={s.consent.authority ?? "parent"}
          onGranted={(r) => {
            setAffirmation(r);
            liveDispatch({ type: "COPPA_GRANTED", version: r.policyVersion, receiptId: r.affirmationId });
          }}
          onDeclined={() => {
            // Decline exits to the parent home with nothing stored — the
            // machine's welcome step has no surface in this signed-in mount.
            liveDispatch({ type: "COPPA_DECLINED" });
            deps.onExitToParentHome();
          }}
          onPolicy={deps.onPrivacyPolicy}
          onBack={deps.onExitToParentHome}
        />
      );
    case "aiDisclosure":
      if (aiDeclinedSeen === "pending")
        return (
          <AiDeclinedScreen
            learnerName={learnerName || null}
            onContinue={() => {
              setAiDeclinedSeen("done");
              liveDispatch({ type: "AI_DECIDED", allowed: false });
            }}
          />
        );
      return (
        <AiDisclosureScreen
          // No onBack: the consent-order invariant forbids backing out of the
          // AI decision — the scaffold renders no dead chevron (clicks:audit).
          onDecided={(allowed) => {
            if (allowed) liveDispatch({ type: "AI_DECIDED", allowed: true });
            else setAiDeclinedSeen("pending"); // show B4 once, then commit
          }}
        />
      );
    case "receipt":
      return affirmation ? (
        <ConsentReceiptScreen
          receipt={{ ...affirmation, aiProcessingAllowed: s.consent.aiProcessingAllowed }}
          onContinue={() => liveDispatch({ type: "RECEIPT_ACKNOWLEDGED" })}
        />
      ) : null;
    case "learnerBasics": {
      if (!affirmation) return null; // machine invariant; unreachable
      if (s.duplicateOf)
        return (
          <DuplicateLearnerScreen
            nickname={learnerName}
            bandLabel=""
            inviterName=""
            onResolve={(useExisting) => liveDispatch({ type: "DUPLICATE_RESOLVED", useExisting })}
          />
        );
      if (s.substep === "basics")
        return (
          <LearnerBasicsScreen
            api={deps.api}
            affirmation={{ ...affirmation, aiProcessingAllowed: s.consent.aiProcessingAllowed }}
            onCreated={(learnerId, nickname) => {
              setLearnerName(nickname);
              liveDispatch({ type: "BASICS_SUBMITTED", learnerId });
            }}
            onDuplicate={(existingId, nickname) => {
              setLearnerName(nickname);
              liveDispatch({ type: "DUPLICATE_FOUND", existingLearnerId: existingId });
            }}
            onBack={deps.onExitToParentHome}
          />
        );
      if (s.substep === "priorities")
        return (
          <PrioritiesScreen
            api={deps.api}
            learnerId={s.learnerId!}
            learnerName={learnerName}
            onDone={() => liveDispatch({ type: "SUBSTEP_DONE" })}
          />
        );
      return (
        <SensoryScreen
          api={deps.api}
          learnerId={s.learnerId!}
          learnerName={learnerName}
          osReducedMotion={deps.osReducedMotion}
          onDone={() => liveDispatch({ type: "SUBSTEP_DONE" })}
        />
      );
    }
    case "snapshot":
      return (
        <SnapshotScreen
          api={deps.api}
          learnerId={s.learnerId ?? ""}
          question={q}
          index={s.questionIndex}
          total={questions.length}
          offline={s.offline}
          queuedCount={0}
          onAnswered={() =>
            s.questionIndex >= questions.length - 1
              ? liveDispatch({ type: "SNAPSHOT_DONE" })
              : liveDispatch({ type: "ANSWER_SAVED" })
          }
          onSaveForLater={deps.onExitToParentHome}
        />
      );
    case "preview":
      return (
        <PreviewScreen
          api={deps.api}
          learnerId={s.learnerId!}
          learnerName={learnerName}
          answersCount={questions.length}
          calmMotion={false}
          onContinue={(pv) => {
            setPreview(pv);
            liveDispatch({ type: "PREVIEW_CONTINUE" });
          }}
          onStartWarmupNow={() => {
            setPreview(null);
            liveDispatch({ type: "PREVIEW_CONTINUE" });
          }}
        />
      );
    case "plan":
      return (
        <PlanScreen
          learnerName={learnerName}
          planMeta={deps.planMeta}
          storePriceFor={deps.storePriceFor}
          storeRail={deps.storeRail}
          alreadyResolvedPlan={resolvedPlan}
          onContinueFree={async () => {
            await deps.api.activateFree(s.learnerId ?? undefined);
          }}
          onChoosePaid={(plan) => {
            emitActivationEvent("activation_plan_resolved", {
              plan,
              rail: deps.storeRail,
              outcome: "pending",
            });
            // The cursor persists this step; when the purchase confirms on the
            // Billing surface, the resume revalidation sees planResolved and
            // re-opens at handoff — no duplicated billing machinery here.
            deps.onChoosePaid(s.learnerId!, plan);
          }}
          onRestore={deps.onRestorePurchases}
          onResolved={() => liveDispatch({ type: "PLAN_RESOLVED" })}
        />
      );
    case "handoff": {
      const activity: HandoffActivity = {
        id: preview?.firstActivity.id ?? "adaptive-warmup",
        title: t("warmupActivityTitle"),
        tutorName: preview?.firstActivity.tutorKey ?? t("defaultTutorName"),
        estMinutes: preview?.firstActivity.estMinutes ?? 5,
        supports: preview?.supports ?? [],
      };
      if (s.handoffPhase === "parentStart")
        return (
          <HandoffStartScreen
            learnerName={learnerName}
            activity={activity}
            busy={false}
            onStart={() => {
              emitActivationEvent("activation_handoff_started");
              liveDispatch({ type: "HANDOFF_ADVANCE" });
            }}
            onLater={() => liveDispatch({ type: "HANDOFF_SKIPPED" })}
          />
        );
      if (s.handoffPhase === "learnerIntro")
        return (
          <LearnerIntroScreen
            learnerName={learnerName}
            tutorName={activity.tutorName}
            activityInvite={activity.title.toLowerCase()}
            functioningLevel={3}
            calmMotion={false}
            onGo={() => liveDispatch({ type: "HANDOFF_ADVANCE" })}
            onNotNow={() => {
              setActivityDone(false);
              liveDispatch({ type: "HANDOFF_ADVANCE" }); // → activity (skipped)
              liveDispatch({ type: "HANDOFF_ADVANCE" }); // → gate
            }}
            onReadAloud={() => AccessibilityInfo.announceForAccessibility(t("warmupActivityTitle"))}
          />
        );
      if (s.handoffPhase === "activity")
        // The REAL first activity: the server-authoritative adaptive warm-up
        // runner (fail-closed finalize, per-item persistence). Same surface
        // the legacy onboarding hosts in parent context.
        return (
          <Baseline
            learnerId={s.learnerId!}
            name={learnerName}
            onOutcome={(outcome) => {
              // Save later / decline keep the cursor on this step and return to
              // the parent home; unsupported / unavailable advance with the
              // recap showing the activity as NOT done; only this learner's
              // finalization receipt counts as done.
              if (outcome.kind === "savedForLater" || outcome.kind === "consentDeclined") {
                deps.onExitToParentHome();
                return;
              }
              setActivityDone(opensProfileReview(outcome, s.learnerId!));
              liveDispatch({ type: "HANDOFF_ADVANCE" });
            }}
          />
        );
      if (s.handoffPhase === "gate")
        return (
          <AdultGateScreen
            expectedBirthYear={null}
            onPassed={() => liveDispatch({ type: "GATE_PASSED" })}
            onFailedClosed={() => liveDispatch({ type: "GATE_FAILED" })}
          />
        );
      return (
        <RecapScreen
          learnerName={learnerName}
          completed={activityDone}
          // The warm-up runner is server-authoritative and keeps per-item
          // stats server-side — the recap renders the honest completion (or
          // skipped) state, never invented numbers.
          result={null}
          onDone={() => liveDispatch({ type: "RECAP_DONE" })}
        />
      );
    }
    case "home":
      deps.onExitToParentHome();
      return null;
    default:
      return null;
  }
}
