/**
 * W2 lesson-shell chrome, the mobile renderers of the Aivo redesign's
 * adaptive lesson shell grammar (docs/design-implementation/specs/w2-spec.md),
 * mirroring apps/web/src/components/learner/lesson-shell/* semantically:
 * the SAME shared machine (useLessonSession), the SAME presentation contract
 * (lessonShellPresentation from @/components/home/contract) and the SAME
 * learner.lesson.* catalog, rendered platform-appropriately.
 *
 *   • SessionChip / deriveSessionChipState, W2 §8 session states. "saved" is
 *     the resting truth; every other state comes from REAL machine state
 *     (status "saving"/"complete", the app's real offline signal, a real
 *     resume). Nothing here can fabricate a state.
 *   • LessonShellHeader, W2 §4.1: tutor identity from the canonical registry
 *     art (TutorTile) + subject pill + promise (both hidden on phone),
 *     session chip, labeled Save & exit ("Exit" on phone).
 *   • StageRoadmap, W2 §4.3: "My lesson" side rail (tablet) or the top
 *     segment bar (phone), driven by shellPresentation.stageUi.
 *   • PromptCard, W2 §4.4: tutor-accent strip, "{Stage} · with {Tutor}"
 *     kicker, the prompt as the step heading, 44px read-aloud control.
 *   • SupportLauncher + SupportSheet, W2 §4.7 + redesign D1 (board 2b): ONE
 *     consolidated Support control (🛟 FAB on phone, rail pill on tablet)
 *     opening a bottom sheet with the supports in the fixed board order plus
 *     a pinned emergency-help row. RULE 6: nothing is ever filtered out. The
 *     shared contract's supportRepresentation record decides only how each
 *     item is DRAWN (full · compact · iconic), the label is always the whole
 *     localized string (no first-word splitting: it broke CJK), and the hint
 *     entry drives the REAL server ladder, the final rung reviewing the
 *     attempt with the tutor, never an answer.
 *   • ResponseMethodSheet, redesign D1 (board 2c): the in-lesson sheet
 *     listing all eight response methods. Switching applies to this session
 *     immediately; persistence and its honest failure state belong to the
 *     shared session hook (setResponseMethod / responseMethodSaved).
 *   • PreSymbolicLesson, W2 §3: the bespoke cause-and-effect screen that
 *     REPLACES the shell at the pre-symbolic profile (one tile that speaks
 *     through the real speech seam and logs a real session event; Help/Break;
 *     zero animation). Tile words come from learner.lesson.presym.tiles.*.
 */
import * as React from "react";
import { AccessibilityInfo, findNodeHandle, Image, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "./ApprovedType";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

const AIVO_LOGO = require("@assets/aivo-logo-purple.png");
import { LinearGradient } from "expo-linear-gradient";
import type { ResponseMethod, TutorShellIdentity } from "@aivo/lesson-shell/client";
import type {
  LessonShellPresentation,
  SupportRepresentation,
  SupportRepresentationId,
} from "@/components/home/contract";
import type { LessonSessionView } from "@/lib/lesson-shell/useLessonSession";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import {
  formatDeliveredToNames,
  notifyMyAdult,
  type AdultNotifyDelivery,
  type AdultNotifyOutcome,
  type AdultNotifyRecipient,
} from "@/lib/api/learner-notify";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { ScanControlBar, ScanModalScope, ScanTarget } from "@mobile/components/SwitchScan";
import { SubjectIconBox } from "@mobile/components/learner-stage/SubjectIconNative";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import { useTranslations } from "@mobile/i18n";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useAnnounce } from "@mobile/lib/useAnnounce";
import { minTarget } from "@mobile/lib/minTarget";

// ---------------------------------------------------------------------------
// Session chip (W2 §8)
// ---------------------------------------------------------------------------

/** Same closed vocabulary as @aivo/learner-ui's SessionChipState (web). */
export type LessonSessionChipState =
  | "saved"
  | "saving"
  | "offline"
  | "reconnecting"
  | "resumed"
  | "complete";

/**
 * W2 §8 session-state derivation, the exact rule the web shell uses
 * (LessonShellClient): offline wins, then the machine's own saving/complete,
 * then a REAL resume flash, and "saved" as the resting truth (the event log
 * persists durably). `offline` must be the app's real connectivity signal
 * (the hook's online mirror OR a non-empty durable outbox), never invented.
 */
export function deriveSessionChipState(args: {
  offline: boolean;
  status: string;
  resumedFlash: boolean;
  /**
   * D01 §1 (fix 6): an answer attempt the server has not confirmed yet
   * (`isAttemptUnsynced(session.attemptSync)`) — the chip then reads the
   * honest "saving" treatment with the "Saved · syncing" label, never a
   * plain "Saved" beside an unsynced attempt (web-shell parity).
   */
  attemptUnsynced?: boolean;
}): LessonSessionChipState {
  if (args.offline) return "offline";
  if (args.status === "saving") return "saving";
  if (args.status === "complete") return "complete";
  if (args.resumedFlash) return "resumed";
  if (args.attemptUnsynced) return "saving";
  return "saved";
}

const SESSION_CHIP_COLORS: Record<LessonSessionChipState, { fg: string; bg: string; border: string }> = {
  saved: { fg: C.sessionSavedFg, bg: C.sessionSavedBg, border: C.sessionSavedBorder },
  saving: { fg: C.sessionSavingFg, bg: C.sessionSavingBg, border: C.sessionSavingBorder },
  offline: { fg: C.sessionOfflineFg, bg: C.sessionOfflineBg, border: C.sessionOfflineBorder },
  reconnecting: { fg: C.sessionReconnectingFg, bg: C.sessionReconnectingBg, border: C.sessionReconnectingBorder },
  resumed: { fg: C.sessionResumedFg, bg: C.sessionResumedBg, border: C.sessionResumedBorder },
  complete: { fg: C.sessionCompleteFg, bg: C.sessionCompleteBg, border: C.sessionCompleteBorder },
};

export function SessionChip({ state, label }: { state: LessonSessionChipState; label?: string }) {
  const t = useTranslations("learner.lesson");
  const colors = SESSION_CHIP_COLORS[state];
  const displayText = label ?? t(`session.${state}`);
  useAnnounce(displayText, state);
  return (
    <View
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      testID="lesson-session-chip"
      style={[w.sessionChip, { backgroundColor: colors.bg, borderColor: colors.border }]}
    >
      {/* `label` (web-shell parity): the state's own copy unless the screen
          hands a more honest one for the same treatment ("Saved · syncing"). */}
      <Text style={[w.sessionChipText, { color: colors.fg }]}>{label ?? t(`session.${state}`)}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Shell header (W2 §4.1)
// ---------------------------------------------------------------------------

export interface LessonShellHeaderProps {
  tutor: TutorShellIdentity;
  /** Phone layout: hides subject pill + promise, shortens the exit label. */
  narrow: boolean;
  /**
   * W2 §8 chip state, or null while no session is real yet (loading, gates,
   * resume offer, completeError), the chip never claims a resting "Saved"
   * before the machine has one.
   */
  sessionState: LessonSessionChipState | null;
  /** An honest label for the chip's treatment when the state's own copy is not the whole truth (web `sessionLabel`). */
  sessionLabel?: string;
  onExit: () => void;
  exiting?: boolean;
  /** Production chrome slot (Focus status chip), kept beside the session chip. */
  children?: React.ReactNode;
}

/**
 * W2 §4.1 shell header: registry avatar art (TutorTile, the canonical
 * @aivo/lesson-shell identity, same source as web's tutor art) · name ·
 * subject pill + promise (wide only) · session chip · labeled Save & exit.
 */
export function LessonShellHeader({ tutor, narrow, sessionState, sessionLabel, onExit, exiting, children }: LessonShellHeaderProps) {
  const t = useTranslations("learner.lesson");
  const tBrand = useTranslations("brand");
  const tSubject = useTranslations("subjectNames");
  const rawSubject = subjectKeyForTutor(tutor.slug) ?? tutor.subject ?? "";
  const subjectLabel = rawSubject ? subjectDisplayName(rawSubject, tSubject) : "";
  const brandLogo = (
    <Image
      source={AIVO_LOGO}
      resizeMode="contain"
      accessibilityRole="image"
      accessibilityLabel={tBrand("logoAlt")}
      testID="lesson-chrome-logo"
      style={narrow ? w.headerLogoNarrow : w.headerLogo}
    />
  );
  const exitControl = (
    <ScanTarget onActivate={onExit} label={t("a11y.exitLesson")} radius={RADIUS.pill}>
      <Pressable
        onPress={onExit}
        disabled={exiting}
        accessibilityRole="button"
        accessibilityLabel={t("a11y.exitLesson")}
        testID="lesson-exit"
        style={[w.exitBtn, exiting && w.disabled]}
      >
        <Text style={w.exitBtnText}>{narrow ? t("exitShort") : t("saveAndExit")}</Text>
      </Pressable>
    </ScanTarget>
  );
  if (narrow) {
    return (
      <View style={[w.header, { flexDirection: "column", alignItems: "stretch", gap: 6 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <View style={w.headerBrandGroup}>
            {brandLogo}
            <SubjectIconBox subjectKey={rawSubject} tutorId={tutor.slug} size={42} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {children}
            {sessionState ? <SessionChip state={sessionState} label={sessionLabel} /> : null}
            {exitControl}
          </View>
        </View>
        <View testID="lesson-header-phone-heading-row" style={{ alignItems: "center", justifyContent: "center" }}>
          <Text style={[w.headerName, { textAlign: "center" }]} numberOfLines={1}>{subjectLabel}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={w.header}>
      {brandLogo}
      <SubjectIconBox subjectKey={rawSubject} tutorId={tutor.slug} size={46} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={w.headerNameRow}>
          <Text style={w.headerName} numberOfLines={1}>{subjectLabel}</Text>
        </View>
        {tutor.promise ? (
          <Text style={w.headerPromise} numberOfLines={1}>{tutor.promise}</Text>
        ) : null}
      </View>
      {children}
      {sessionState ? <SessionChip state={sessionState} label={sessionLabel} /> : null}
      {exitControl}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Stage roadmap (W2 §4.3)
// ---------------------------------------------------------------------------

const STAGE_KEYS = ["ready", "learn", "guided", "practice", "show", "reflect"] as const;

export interface StageRoadmapProps {
  /** "side" = the tablet "My lesson" rail; "top" = the phone segment bar. */
  variant: "side" | "top";
  stageIndex: number;
  tutor: TutorShellIdentity;
  /**
   * Invariant W1 (shared state contract, doc 02): true only after
   * START_LESSON. Before it, the roadmap renders with zero fill and NO
   * numerals — the `lesson-step-counter` anchor and the "Stage n of N"
   * numeral line must not exist on the welcome screen.
   */
  started: boolean;
}

/**
 * W2 §4.3 stage navigation. Never color-only: done stages carry a ✓ glyph
 * and every item exposes a state-bearing accessibility label. Which variant
 * (or none) renders is the caller's read of shellPresentation.stageUi.
 */
export function StageRoadmap({ variant, stageIndex, tutor, started }: StageRoadmapProps) {
  const t = useTranslations("learner.lesson");
  const [expanded, setExpanded] = React.useState(false);
  const clamped = Math.min(Math.max(stageIndex, 0), STAGE_KEYS.length - 1);
  const items = STAGE_KEYS.map((key, i) => {
    const state: "done" | "current" | "upcoming" = i < clamped ? "done" : i === clamped ? "current" : "upcoming";
    const label = t(`stages.${key}`);
    const aria = t(
      state === "done" ? "a11y.stageDone" : state === "current" ? "a11y.stageCurrent" : "a11y.stageUpcoming",
      { stage: label },
    );
    return { key, label, state, aria };
  });

  if (variant === "top") {
    const toggle = () => setExpanded((prev) => !prev);
    return (
      <View style={w.topBarWrap} accessibilityLabel={t("a11y.roadmap")} testID="lesson-roadmap-top">
        <ScanTarget asChild onActivate={toggle} label={t("a11y.roadmap")} radius={RADIUS.md}>
          <Pressable
            onPress={toggle}
            accessibilityRole="button"
            accessibilityLabel={t("a11y.roadmap")}
            accessibilityState={{ expanded }}
            testID="lesson-roadmap-toggle"
            style={w.topBar}
          >
            <View style={w.topBarSegments}>
              {items.map(({ key, state, aria }) => (
                <View
                  key={key}
                  accessibilityLabel={aria}
                  style={[
                    w.topSegment,
                    state === "done" && { backgroundColor: C.green },
                    state === "current" && { backgroundColor: C.primary, flex: 2 },
                    state === "upcoming" && { backgroundColor: C.warmStageIdle },
                  ]}
                />
              ))}
            </View>
            {/* lesson-step-counter: the stable STEP-PROGRESS anchor the lifecycle
                flows assert by id (state-contract response WS1) — an invisible
                testID on the EXISTING stage label, never test-only content. The
                visible copy stays free to change. Invariant W1: the anchor exists
                only after START_LESSON; the welcome screen keeps the plain label. */}
            <Text style={w.topBarLabel} testID={started ? "lesson-step-counter" : undefined}>
              {items[clamped].label}
            </Text>
          </Pressable>
        </ScanTarget>
        {expanded && (
          <View style={w.topBarExpanded} testID="lesson-roadmap-expanded">
            {items.map(({ key, label, state, aria }, i) => (
              <View
                key={key}
                testID={`lesson-roadmap-step-${i}`}
                accessibilityLabel={aria}
                style={[w.topBarExpandedRow, state === "current" && { backgroundColor: tutor.tint }]}
              >
                <View
                  style={[
                    w.railDot,
                    state === "done" && { backgroundColor: C.sessionSavedBg },
                    state === "current" && { backgroundColor: C.primary },
                    state === "upcoming" && { backgroundColor: C.warmCardBorder },
                  ]}
                >
                  <Text
                    style={[
                      w.railDotText,
                      state === "done" && { color: C.sessionSavedFg },
                      state === "current" && { color: C.white },
                      state === "upcoming" && { color: C.warmInkSoft },
                    ]}
                  >
                    {state === "done" ? "✓" : i + 1}
                  </Text>
                </View>
                <Text
                  testID={`lesson-roadmap-step-label-${i}`}
                  style={[
                    w.topBarExpandedLabel,
                    state === "done" && { color: C.sessionSavedFg },
                    state === "current" && { color: tutor.color, fontWeight: "800" },
                    state === "upcoming" && { color: C.warmInkSoft },
                  ]}
                >
                  {label}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  }

  // Side rail: "My lesson" header · six named rows · "Stage n of 6" footer.
  return (
    <View style={w.rail} accessibilityLabel={t("a11y.roadmap")} testID="lesson-roadmap-side">
      <Text style={w.railHeader}>{t("myLesson")}</Text>
      {items.map(({ key, label, state, aria }, i) => (
        <View key={key} testID={`lesson-roadmap-side-step-${i}`} accessibilityLabel={aria} style={[w.railRow, state === "current" && { backgroundColor: tutor.tint }]}>
          <View
            style={[
              w.railDot,
              state === "done" && { backgroundColor: C.sessionSavedBg },
              state === "current" && { backgroundColor: C.primary },
              state === "upcoming" && { backgroundColor: C.warmCardBorder },
            ]}
          >
            <Text
              style={[
                w.railDotText,
                state === "done" && { color: C.sessionSavedFg },
                state === "current" && { color: C.white },
                state === "upcoming" && { color: C.warmInkSoft },
              ]}
            >
              {state === "done" ? "✓" : i + 1}
            </Text>
          </View>
          <Text
            numberOfLines={1}
            style={[
              w.railLabel,
              state === "done" && { color: C.sessionSavedFg },
              state === "current" && { color: tutor.color, fontWeight: "800" },
              state === "upcoming" && { color: C.warmInkSoft },
            ]}
          >
            {label}
          </Text>
        </View>
      ))}
      {/* Same lesson-step-counter contract as the phone top bar: the tablet
          rail's existing "Stage n of N" footer carries the id. Invariant W1:
          numerals (and the anchor) are absent until START_LESSON — the
          welcome rail shows the six named rows with zero fill only. */}
      {started && (
        <Text style={w.railFooter} testID="lesson-step-counter">
          {t("stageOf", { current: clamped + 1, total: STAGE_KEYS.length })}
        </Text>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Prompt card (W2 §4.4)
// ---------------------------------------------------------------------------

export interface PromptCardProps {
  tutor: TutorShellIdentity;
  /** Canonical stage key for the kicker ("practice" → "Practice · with Nova"). */
  stageKey: string;
  /** Already-resolved prompt (the existing simplified-copy path applied). */
  text: string;
  largeText?: boolean;
  /** readAloudAuto render flag → "Auto read-aloud on" badge (web parity). */
  autoRead?: boolean;
  /** Absent when the task forbids read-aloud: no control is shown. */
  onReadAloud?: () => void;
}

/**
 * W2 §4.4 prompt card: white card with a 5px tutor-accent top strip, the
 * "{Stage} · with {Tutor}" kicker, the prompt as the step heading, and the
 * 44px read-aloud control. Identity art lives in the shell header, the card
 * carries the accent, not the avatar.
 */
export function PromptCard({ tutor, stageKey, text, largeText, autoRead, onReadAloud }: PromptCardProps) {
  const t = useTranslations("learner.lesson");
  const headingRef = React.useRef<React.ComponentRef<typeof Text> | null>(null);
  const prevTextRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (prevTextRef.current !== null && prevTextRef.current !== text) {
      const tag = findNodeHandle(headingRef.current);
      if (tag != null) {
        AccessibilityInfo.setAccessibilityFocus?.(tag);
      }
    }
    prevTextRef.current = text;
  }, [text]);
  return (
    <View style={w.promptCard} testID="lesson-prompt-card">
      <View style={[w.promptAccent, { backgroundColor: tutor.color }]} />
      <View style={w.promptRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[w.promptKicker, { color: tutor.color }]}>
            {t("promptKicker", { stage: t(`stages.${stageKey}`), tutor: tutor.name })}
          </Text>
          <Text
            ref={headingRef}
            accessibilityRole="header"
            testID="lesson-prompt-heading"
            style={[w.promptHeading, largeText && w.promptHeadingLarge]}
          >
            {text}
          </Text>
        </View>
        {onReadAloud ? (
        <ScanTarget onActivate={onReadAloud} label={t("a11y.readQuestionAloud")} radius={22}>
          <Pressable
            onPress={onReadAloud}
            accessibilityRole="button"
            accessibilityLabel={t("a11y.readQuestionAloud")}
            testID="lesson-prompt-read-aloud"
            style={w.readAloudBtn}
          >
            <Text style={{ fontSize: 16 }} accessibilityElementsHidden>🔊</Text>
          </Pressable>
        </ScanTarget>
        ) : null}
      </View>
      {autoRead ? (
        <View style={[w.autoReadBadge, { backgroundColor: tutor.tint }]}>
          <Text style={[w.autoReadBadgeText, { color: tutor.color }]}>🔊 {t("autoReadOn")}</Text>
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Consolidated Support control (W2 §4.7)
// ---------------------------------------------------------------------------

export interface SupportLauncherProps {
  /** "fab" = the phone's floating pill; "pill" = the tablet rail launcher. */
  variant: "fab" | "pill";
  onOpen: () => void;
}

/** The ONE Support entry point: 🛟 Support, dark navy, aria-labelled. */
export function SupportLauncher({ variant, onOpen }: SupportLauncherProps) {
  const t = useTranslations("learner.lesson.support");
  return (
    <ScanTarget onActivate={onOpen} label={t("openAria")} radius={RADIUS.pill}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={t("openAria")}
        testID="lesson-support-open"
        style={[w.supportLauncher, variant === "pill" && w.supportLauncherPill]}
      >
        <Text style={{ fontSize: 16 }} accessibilityElementsHidden>🛟</Text>
        <Text style={w.supportLauncherText}>{t("label")}</Text>
      </Pressable>
    </ScanTarget>
  );
}

export interface SupportSheetProps {
  /** Learner id for low-urgency "too hard" / "too loud" adult alerts (AG4). */
  learnerId?: string | null;
  tutor: TutorShellIdentity;
  /** The SHARED presentation contract, representation never hand-coded. */
  presentation: LessonShellPresentation;
  /** SERVER-revealed hints for the current step (view.revealedHints). */
  revealedHints: string[];
  hintsTotal: number;
  supportPending: LessonSessionView["supportPending"];
  supportNotice: LessonSessionView["supportNotice"];
  onClose: () => void;
  /** Absent when the task forbids read-aloud: the sheet offers no read-aloud. */
  onReadAloud?: () => void;
  onAnotherWay: () => void;
  /** The REAL server hint ladder (the shared hook's stuck()). */
  onHint: () => void;
  /** The in-lesson scratch surface, a floor support, never a dead control. */
  onScratchpad: () => void;
  /** Opens the real in-lesson tutor chat (review, never an answer). */
  onAskTutor: () => void;
  onBreak: () => void;
  /** Replays THIS step's prompt (and read-aloud script) via the speak seam. */
  /** Absent when the task forbids read-aloud: "say it again" replays the prompt aloud. */
  onRepeat?: () => void;
  /** Opens the in-lesson response-method sheet (board 2c). Never leaves the lesson. */
  onAacInput: () => void;
  onSaveExit: () => void;
  /** Pinned emergency-help row. Never gated, never asks why. */
  onEmergencyAssist: () => void;
  /** Optional override for "too hard" / "too loud" adult alert dispatch. */
  onAdultAlert?: (reason: "too_hard" | "too_loud") => Promise<AdultNotifyOutcome> | void;
}

interface SupportItem {
  id: SupportRepresentationId;
  emoji: string;
  label: string;
  sub: string;
  onPress: () => void;
}

type SheetAlertState = "idle" | "sending" | AdultNotifyDelivery;

/**
 * D1 support bottom sheet (board 2b): the supports in the fixed order
 * read aloud · show me differently · hint · scratchpad · ask tutor · take a
 * break · say it again · AAC & input · save & exit, plus the pinned
 * emergency-help row. RULE 6: nothing is ever filtered out. The shared
 * contract's supportRepresentation record decides only how each item is
 * DRAWN, per id:
 *   full    emoji + label + sub-line
 *   compact emoji + label (no sub-line)
 *   iconic  bigger icon on a bigger target, label STILL rendered
 * The label is always the whole localized string (the old first-word
 * compaction produced nonsense in CJK and one-word locales) and is never
 * emoji-only. The hint box is fed by the SERVER's revealed hints; its final
 * rung opens the tutor chat to review the attempt together.
 */
export function SupportSheet({
  learnerId,
  tutor,
  presentation,
  revealedHints,
  hintsTotal,
  supportPending,
  supportNotice,
  onClose,
  onReadAloud,
  onAnotherWay,
  onHint,
  onScratchpad,
  onAskTutor,
  onBreak,
  onRepeat,
  onAacInput,
  onSaveExit,
  onEmergencyAssist,
  onAdultAlert,
}: SupportSheetProps) {
  const t = useTranslations("learner.lesson.support");
  const tFocus = useTranslations("learner.focus");
  const tCalm = useTranslations("learner.calm");
  const { a11y } = useLearnerProfile();
  const closeSize = minTarget(a11y);
  const insets = React.useContext(SafeAreaInsetsContext);
  const { height: windowHeight } = useWindowDimensions();
  const [alertState, setAlertState] = React.useState<SheetAlertState>("idle");
  const [alertDeliveredTo, setAlertDeliveredTo] = React.useState<AdultNotifyRecipient[]>([]);
  const alertSeqRef = React.useRef(0);

  const sendQuickAlert = React.useCallback(
    (reason: "too_hard" | "too_loud") => {
      alertSeqRef.current += 1;
      const seq = alertSeqRef.current;
      setAlertState("sending");
      setAlertDeliveredTo([]);

      const promise = onAdultAlert
        ? Promise.resolve(onAdultAlert(reason))
        : learnerId
          ? notifyMyAdult({ learnerId, reason })
          : Promise.resolve(null);

      void promise
        .then((outcome) => {
          if (alertSeqRef.current !== seq) return;
          if (!outcome) {
            setAlertState("failed");
            return;
          }
          setAlertDeliveredTo(outcome.deliveredTo ?? []);
          setAlertState(outcome.delivery);
        })
        .catch(() => {
          if (alertSeqRef.current !== seq) return;
          setAlertDeliveredTo([]);
          setAlertState("failed");
        });
    },
    [learnerId, onAdultAlert],
  );

  const alertRecipientNames =
    alertDeliveredTo.length > 0
      ? formatDeliveredToNames(alertDeliveredTo, (role) => tCalm(`adult.roles.${role}`))
      : "";

  // support_opened fires once per open (the sheet unmounts when closed, so a
  // mount IS the open transition, a re-render never re-reports it).
  const openedRef = React.useRef(false);
  React.useEffect(() => {
    if (openedRef.current) return;
    openedRef.current = true;
    trackLearnerEvent("support_opened", { mode: presentation.mode });
  }, [presentation.mode]);

  const items: SupportItem[] = [
    ...(onReadAloud ? [{ id: "read_aloud" as const, emoji: "🔊", label: t("readAloud"), sub: t("readAloudSub"), onPress: onReadAloud }] : []),
    { id: "show_differently", emoji: "🔁", label: t("showDifferently"), sub: t("showDifferentlySub"), onPress: onAnotherWay },
    { id: "hint", emoji: "💡", label: t("hint"), sub: t("hintSub"), onPress: onHint },
    { id: "scratchpad", emoji: "✏️", label: t("scratchpad"), sub: t("scratchpadSub"), onPress: onScratchpad },
    { id: "ask_tutor", emoji: "💬", label: t("askTutor", { tutor: tutor.name }), sub: t("askTutorSub"), onPress: onAskTutor },
    { id: "break", emoji: "🫧", label: t("takeBreak"), sub: t("takeBreakSub"), onPress: onBreak },
    ...(onRepeat ? [{ id: "repeat" as const, emoji: "🔂", label: t("repeat"), sub: t("repeatSub"), onPress: onRepeat }] : []),
    { id: "aac_input", emoji: "🅰️", label: t("aacInput"), sub: t("aacInputSub"), onPress: onAacInput },
    { id: "save_exit", emoji: "💾", label: t("saveExit"), sub: t("saveExitSub"), onPress: onSaveExit },
  ];
  // Rule 6: a support is re-presented, never removed. The complete record
  // covers every id in every mode; an id it somehow misses draws "full",
  // never disappears.
  const representationFor = (id: SupportRepresentationId): SupportRepresentation =>
    presentation.supportRepresentation[id] ?? "full";
  // Every tile clears 72px (84px iconic), and the mode's own floor
  // (safe_unknown asks for 72px+) raises all of them together.
  const tileMinHeight = (rep: SupportRepresentation) =>
    Math.max(rep === "iconic" ? 84 : 72, presentation.vars.hitTarget);
  const press = (item: SupportItem, rep: SupportRepresentation) => {
    if (supportPending && (item.id === "hint" || item.id === "show_differently")) return;
    trackLearnerEvent("support_used", { id: item.id, representation: rep });
    item.onPress();
  };

  const hintCount = revealedHints.length;
  const totalRungs = hintsTotal || hintCount;
  const rung = Math.min(hintCount, totalRungs);
  const finalRung = hintCount > 0 && rung >= totalRungs;

  return (
    <Modal visible transparent animationType={a11y?.reduceMotion ? "none" : "slide"} onRequestClose={onClose}><ScanModalScope>
      <View style={w.sheetWrap}>
        {/* The scrim is the leave-without-choosing path, scannable too. */}
        <ScanTarget onActivate={onClose} label={t("closeAria")} radius={0} style={{ flex: 1 }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("closeAria")} testID="lesson-support-scrim" />
        </ScanTarget>
        <View
          style={[
            w.sheet,
            {
              maxHeight: windowHeight - (insets?.top ?? 0) - 24,
              paddingBottom: Math.max(insets?.bottom ?? 0, 22),
            },
          ]}
          accessibilityViewIsModal onAccessibilityEscape={onClose}
          accessibilityLabel={t("label")}
          testID="lesson-support-sheet"
        >
          <View style={w.sheetHandle} />
          <View style={w.sheetHeader}>
            <Text style={w.sheetTitle}>{t("label")}</Text>
            <ScanTarget onActivate={onClose} label={t("closeAria")} radius={Math.round(closeSize / 2)}>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t("closeAria")}
                testID="lesson-support-close"
                style={[w.sheetCloseBtn, { minWidth: closeSize, minHeight: closeSize, borderRadius: Math.round(closeSize / 2) }]}
              >
                <Text style={{ fontSize: 15, color: C.warmInkSoft }} accessibilityElementsHidden>✕</Text>
              </Pressable>
            </ScanTarget>
          </View>
          <ScrollView
            style={{ flexShrink: 1 }}
            showsVerticalScrollIndicator={false}
            testID="lesson-support-sheet-body"
          >
            <View style={w.sheetGrid}>
              {items.map((item) => {
                const rep = representationFor(item.id);
                const isSupportPending =
                  supportPending !== null && (item.id === "hint" || item.id === "show_differently");
                return (
                  <ScanTarget key={item.id} onActivate={() => press(item, rep)} label={item.label} radius={RADIUS.md} style={w.sheetCell}>
                    <Pressable
                      onPress={() => press(item, rep)}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                      accessibilityState={{ disabled: isSupportPending, busy: isSupportPending }}
                      testID={`support-item-${item.id}`}
                      style={[w.sheetItem, { minHeight: tileMinHeight(rep) }]}
                    >
                      <Text style={{ fontSize: rep === "iconic" ? 30 : 22 }} accessibilityElementsHidden>{item.emoji}</Text>
                      {/* The label is ALWAYS rendered, whole, in every
                          representation, it WRAPS rather than truncating. */}
                      <Text style={[w.sheetItemLabel, rep === "iconic" && w.sheetItemLabelIconic]}>
                        {item.label}
                      </Text>
                      {rep === "full" ? (
                        <Text style={w.sheetItemSub}>{item.sub}</Text>
                      ) : null}
                    </Pressable>
                  </ScanTarget>
                );
              })}
            </View>
            {/* AG4 low-urgency adult alerts: "too hard" and "too loud". */}
            <View style={w.quickAlertRow}>
              <ScanTarget onActivate={() => sendQuickAlert("too_hard")} label={t("tooHard")} radius={RADIUS.md} style={w.sheetCell}>
                <Pressable
                  onPress={() => sendQuickAlert("too_hard")}
                  accessibilityRole="button"
                  accessibilityLabel={t("tooHard")}
                  testID="support-alert-too_hard"
                  style={[w.sheetItem, { minHeight: Math.max(56, presentation.vars.hitTarget) }]}
                >
                  <Text style={{ fontSize: 20 }} accessibilityElementsHidden>✋</Text>
                  <Text style={w.sheetItemLabel}>{t("tooHard")}</Text>
                </Pressable>
              </ScanTarget>
              <ScanTarget onActivate={() => sendQuickAlert("too_loud")} label={t("tooLoud")} radius={RADIUS.md} style={w.sheetCell}>
                <Pressable
                  onPress={() => sendQuickAlert("too_loud")}
                  accessibilityRole="button"
                  accessibilityLabel={t("tooLoud")}
                  testID="support-alert-too_loud"
                  style={[w.sheetItem, { minHeight: Math.max(56, presentation.vars.hitTarget) }]}
                >
                  <Text style={{ fontSize: 20 }} accessibilityElementsHidden>🔇</Text>
                  <Text style={w.sheetItemLabel}>{t("tooLoud")}</Text>
                </Pressable>
              </ScanTarget>
            </View>
            {alertState !== "idle" ? (
              <View accessibilityLiveRegion="polite" testID="support-alert-status" style={w.quickAlertStatus}>
                <Text style={w.quickAlertStatusText}>
                  {alertState === "sending" ? t("alertSending") : null}
                  {alertState === "sent"
                    ? alertRecipientNames
                      ? t("alertSentTo", { recipients: alertRecipientNames })
                      : t("alertSent")
                    : null}
                  {alertState === "queued" ? t("alertQueued") : null}
                  {alertState === "no_adult" ? tCalm("adult.noAdult") : null}
                  {alertState === "failed" ? t("alertFailed") : null}
                </Text>
              </View>
            ) : null}
            {/* Pinned emergency help. Outside the representation ladder on
                purpose: the same size and the same words at every mode, never
                gated behind a reason, and it never asks why. */}
            <ScanTarget onActivate={() => { trackLearnerEvent("support_used", { id: "emergency_help" }); onEmergencyAssist(); }} label={tFocus("emergency")} radius={RADIUS.md}>
              <Pressable
                onPress={() => { trackLearnerEvent("support_used", { id: "emergency_help" }); onEmergencyAssist(); }}
                accessibilityRole="button"
                accessibilityLabel={tFocus("emergency")}
                testID="support-item-emergency_help"
                style={[w.emergencyRow, { minHeight: Math.max(56, presentation.vars.hitTarget) }]}
              >
                <Text style={{ fontSize: 22 }} accessibilityElementsHidden>🆘</Text>
                <Text style={w.emergencyRowText}>{tFocus("emergency")}</Text>
              </Pressable>
            </ScanTarget>
          </ScrollView>
          {/* Hint ladder, the SERVER's revealed rungs for THIS step. */}
          {hintCount > 0 ? (
            <View style={w.hintBox} accessibilityLiveRegion="polite" testID="support-hint-box">
              <Text style={w.hintHeader}>{t("hintHeader", { n: rung, total: totalRungs })}</Text>
              <Text style={w.hintText}>{revealedHints[hintCount - 1] ?? ""}</Text>
              <ScanTarget
                onActivate={finalRung ? onAskTutor : onHint}
                label={finalRung ? t("reviewWithTutor", { tutor: tutor.name }) : t("nextHint")}
                radius={RADIUS.pill}
              >
                <Pressable
                  onPress={finalRung ? onAskTutor : onHint}
                  accessibilityRole="button"
                  testID={finalRung ? "support-hint-review" : "support-hint-next"}
                  style={w.hintBtn}
                >
                  <Text style={w.hintBtnText}>
                    {finalRung ? t("reviewWithTutor", { tutor: tutor.name }) : t("nextHint")}
                  </Text>
                </Pressable>
              </ScanTarget>
            </View>
          ) : null}
          {supportNotice ? (
            <View
              accessibilityLiveRegion="polite"
              testID="lesson-support-notice"
              style={{ backgroundColor: C.assistantWash, borderRadius: 12, marginTop: 10, padding: 12 }}
            >
              <Text style={{ color: C.indigoDeep, fontSize: 13, fontWeight: "600", lineHeight: 19 }}>
                {supportNotice.kind === "none_available"
                  ? supportNotice.control === "hint"
                    ? t("hintUnavailable", { tutor: tutor.name })
                    : t("anotherWayUnavailable", { tutor: tutor.name })
                  : t(supportNotice.kind)}
              </Text>
            </View>
          ) : null}
          {/* The Modal window occludes the app-root scan bar, host the
              Move/Select controls in here (SwitchScan hoist pattern). */}
          <ScanControlBar inline />
        </View>
      </View>
    </ScanModalScope></Modal>
  );
}

// ---------------------------------------------------------------------------
// Response methods (redesign D1, board 2c)
// ---------------------------------------------------------------------------

/** Board 2c order; the wire enum happens to differ. */
export const RESPONSE_METHOD_ORDER: readonly ResponseMethod[] = [
  "tap",
  "voice",
  "type",
  "move",
  "aac",
  "switch",
  "partner",
  "look",
];

/** The glyph is decoration; the label is the name (never emoji-only). */
const METHOD_EMOJI: Readonly<Record<ResponseMethod, string>> = {
  tap: "👆",
  voice: "🎤",
  type: "⌨️",
  move: "🧮",
  aac: "🅰️",
  switch: "🔘",
  partner: "🤝",
  look: "👀",
};

export interface ResponseMethodSheetProps {
  /** The method in force for this session, or null when none was chosen. */
  current: ResponseMethod | null;
  compatibleMethods?: readonly ResponseMethod[];
  /**
   * Methods an adult configured in the learner's accessibility profile.
   * The adult profile itself does not hide or disable methods. The list exists so MAKING that
   * change permanent routes to the adult workflow instead of quietly
   * rewriting a support someone else put in place.
   */
  adultRequired?: readonly ResponseMethod[];
  /**
   * True when the last choice was not acknowledged by the server.
   */
  notSaved?: boolean;
  /** Requests an available method for this session. */
  onChoose: (method: ResponseMethod) => void;
  /** Where a permanent change is requested from an adult. */
  onAdultChange: () => void;
  onClose: () => void;
}

/**
 * The in-lesson response-method sheet (board 2c): the learner picks among the
 * available ways to answer. Opened in place from the tray's
 * "AAC & input" row, so changing how you answer never costs the lesson you
 * are in (the old row deep-linked to the Settings screen).
 */
export function ResponseMethodSheet({
  current,
  compatibleMethods,
  adultRequired = [],
  notSaved = false,
  onChoose,
  onAdultChange,
  onClose,
}: ResponseMethodSheetProps) {
  const t = useTranslations("learner.lesson.responseMethod");
  const { a11y } = useLearnerProfile();
  const closeSize = minTarget(a11y);
  const insets = React.useContext(SafeAreaInsetsContext);
  const { height: windowHeight } = useWindowDimensions();
  // Which adult-configured method the learner has just moved away from. Set
  // only by a real choice, so the note never appears unprompted.
  const [movedAwayFrom, setMovedAwayFrom] = React.useState<ResponseMethod | null>(null);

  const choose = (method: ResponseMethod) => {
    setMovedAwayFrom(current && current !== method && adultRequired.includes(current) ? current : null);
    onChoose(method);
  };

  return (
    <Modal visible transparent animationType={a11y?.reduceMotion ? "none" : "slide"} onRequestClose={onClose}><ScanModalScope>
      <View style={w.sheetWrap}>
        <ScanTarget onActivate={onClose} label={t("close")} radius={0} style={{ flex: 1 }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} testID="lesson-method-scrim" />
        </ScanTarget>
        <View
          style={[
            w.sheet,
            {
              maxHeight: windowHeight - (insets?.top ?? 0) - 24,
              paddingBottom: Math.max(insets?.bottom ?? 0, 22),
            },
          ]}
          accessibilityViewIsModal onAccessibilityEscape={onClose}
          accessibilityLabel={t("title")}
          testID="lesson-method-sheet"
        >
          <View style={w.sheetHandle} />
          <View style={w.sheetHeader}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={w.methodTitle}>{t("title")}</Text>
              <Text style={w.methodIntro}>{t("intro")}</Text>
            </View>
            <ScanTarget onActivate={onClose} label={t("close")} radius={Math.round(closeSize / 2)}>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t("close")}
                testID="lesson-method-close"
                style={[w.sheetCloseBtn, { minWidth: closeSize, minHeight: closeSize, borderRadius: Math.round(closeSize / 2) }]}
              >
                <Text style={{ fontSize: 15, color: C.warmInkSoft }} accessibilityElementsHidden>✕</Text>
              </Pressable>
            </ScanTarget>
          </View>
          <ScrollView style={{ maxHeight: 420, flexShrink: 1 }} showsVerticalScrollIndicator={false}>
            {RESPONSE_METHOD_ORDER.filter((method) => !compatibleMethods || compatibleMethods.includes(method)).map((method) => {
              const selected = current === method;
              const label = t(`methods.${method}.label`);
              return (
                <ScanTarget key={method} onActivate={() => choose(method)} label={label} radius={RADIUS.lg}>
                  <Pressable
                    onPress={() => choose(method)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={label}
                    testID={`method-item-${method}`}
                    style={[w.methodRow, selected && w.methodRowSelected]}
                  >
                    <Text style={{ fontSize: 24 }} accessibilityElementsHidden>{METHOD_EMOJI[method]}</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={w.methodLabel}>{label}</Text>
                      <Text style={w.methodSub}>{t(`methods.${method}.sub`)}</Text>
                      {selected ? (
                        <Text style={w.methodCurrent} testID={`method-current-${method}`}>{t("current")}</Text>
                      ) : null}
                    </View>
                  </Pressable>
                </ScanTarget>
              );
            })}
          </ScrollView>
          {/* Silence means no failed acknowledgement. */}
          {notSaved ? (
            <Text accessibilityLiveRegion="polite" style={w.methodNotSaved} testID="lesson-method-not-saved">
              {t("notSaved")}
            </Text>
          ) : null}
          {movedAwayFrom ? (
            <View accessibilityLiveRegion="polite" style={w.methodAdultNote} testID="lesson-method-adult-note">
              <Text style={w.methodAdultNoteTitle}>
                {t("adultSetUp", { method: t(`methods.${movedAwayFrom}.label`) })}
              </Text>
              <Text style={w.methodAdultNoteBody}>{t("adultNote")}</Text>
              <ScanTarget onActivate={onAdultChange} label={t("adultChange")} radius={RADIUS.pill}>
                <Pressable
                  onPress={onAdultChange}
                  accessibilityRole="button"
                  testID="lesson-method-adult-change"
                  style={w.methodAdultBtn}
                >
                  <Text style={w.methodAdultBtnText}>{t("adultChange")}</Text>
                </Pressable>
              </ScanTarget>
            </View>
          ) : null}
          {/* The Modal window occludes the app-root scan bar, host the
              Move/Select controls in here (SwitchScan hoist pattern). */}
          <ScanControlBar inline />
        </View>
      </View>
    </ScanModalScope></Modal>
  );
}

// ---------------------------------------------------------------------------
// Pre-Symbolic cause-and-effect screen (W2 §3)
// ---------------------------------------------------------------------------

/**
 * Per-tutor cause-effect tile art, the W2 §3 PRE map. The tile WORD is no
 * longer hardcoded here: it renders and SPEAKS through the shared catalog
 * (learner.lesson.presym.tiles.<slug>), so all ten locales say the word in
 * the learner's language.
 * Canonical mirror: apps/web/src/components/learner/lesson-shell/
 * PreSymbolicLesson.tsx PRESYM_TILES, keep the two in lockstep; the web
 * sweep should consume the SAME learner.lesson.presym.tiles.* keys.
 */
export const PRESYM_TILES: Record<string, { emoji: string }> = {
  nova: { emoji: "🔵" },
  sage: { emoji: "📖" },
  spark: { emoji: "💧" },
  chrono: { emoji: "🕰️" },
  pixel: { emoji: "🤖" },
  echo: { emoji: "🎵" },
  harmony: { emoji: "💜" },
  atlas: { emoji: "🌍" },
  cadence: { emoji: "🥁" },
  vigor: { emoji: "🏃" },
  lingua: { emoji: "👋" },
  forge: { emoji: "⚙️" },
  compass: { emoji: "⭐" },
  muse: { emoji: "🎨" },
};

export interface PreSymbolicLessonProps {
  tutor: TutorShellIdentity;
  /** Speaks through the shell's real speech seam (session.readAloud). */
  speak: (text: string) => void;
  /** Durable session event sink, every tap is a real logged interaction. */
  onTileEvent: (payload: Record<string, string | number | boolean>) => void;
  /** Help: logs a real stage_help_request + speaks, never a dead control. */
  onHelp: () => void;
  onBreak: () => void;
}

/**
 * W2 §3: at the pre_symbolic profile the ENTIRE lesson shell is replaced by
 * this screen, no roadmap, no session chip, no CTA, no support tray.
 * Motion budget is ZERO at this profile: the prototype's pulse animation is
 * intentionally not rendered, and nothing here animates.
 */
export function PreSymbolicLesson({ tutor, speak, onTileEvent, onHelp, onBreak }: PreSymbolicLessonProps) {
  const t = useTranslations("learner.lesson.presym");
  const tSubject = useTranslations("subjectNames");
  const rawSubject = subjectKeyForTutor(tutor.slug) ?? tutor.subject ?? "";
  const subjectLabel = rawSubject ? subjectDisplayName(rawSubject, tSubject) : "";
  const mapped = PRESYM_TILES[tutor.slug];
  const tile = mapped
    ? { emoji: mapped.emoji, word: t(`tiles.${tutor.slug}`) }
    : { emoji: tutor.emoji, word: subjectLabel };
  const tapsRef = React.useRef(0);

  const onTile = () => {
    speak(tile.word);
    tapsRef.current += 1;
    onTileEvent({ presym: true, word: tile.word, taps: tapsRef.current });
  };

  return (
    <View style={w.presymRoot} testID="lesson-presym-root">
      <View style={w.presymHeader}>
        <SubjectIconBox subjectKey={rawSubject} tutorId={tutor.slug} size={72} />
        <Text style={w.presymName} numberOfLines={1}>{subjectLabel}</Text>
        <ScanTarget onActivate={() => speak(tile.word)} label={t("hearIt")} radius={32}>
          <Pressable
            onPress={() => speak(tile.word)}
            accessibilityRole="button"
            accessibilityLabel={t("hearIt")}
            testID="presym-hear"
            style={w.presymHearBtn}
          >
            <Text style={{ fontSize: 26 }} accessibilityElementsHidden>🔊</Text>
          </Pressable>
        </ScanTarget>
      </View>

      <ScanTarget onActivate={onTile} label={t("tapFor", { word: tile.word })} radius={32} style={{ flex: 1 }}>
        <Pressable
          onPress={onTile}
          accessibilityRole="button"
          accessibilityLabel={t("tapFor", { word: tile.word })}
          testID="presym-tile"
          style={[w.presymTileWrap, { borderColor: tutor.color }, shadowPurple(12)]}
        >
          <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={w.presymTileFill}>
            <Text style={{ fontSize: 96 }} accessibilityElementsHidden>{tile.emoji}</Text>
            <Text style={w.presymTileWord}>{tile.word}</Text>
          </LinearGradient>
        </Pressable>
      </ScanTarget>

      <View style={w.presymBtnRow}>
        <ScanTarget onActivate={onHelp} label={t("help")} radius={24} style={{ flex: 1 }}>
          <Pressable
            onPress={onHelp}
            accessibilityRole="button"
            testID="presym-help"
            style={[w.presymSupportBtn, { borderColor: C.sessionOfflineBorder, backgroundColor: C.sessionOfflineBg }]}
          >
            <Text style={{ fontSize: 30 }} accessibilityElementsHidden>🖐️</Text>
            <Text style={[w.presymSupportText, { color: C.sessionOfflineFg }]}>{t("help")}</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={onBreak} label={t("break")} radius={24} style={{ flex: 1 }}>
          <Pressable
            onPress={onBreak}
            accessibilityRole="button"
            testID="presym-break"
            style={[w.presymSupportBtn, { borderColor: C.calmBorder, backgroundColor: C.calmBg }]}
          >
            <Text style={{ fontSize: 30 }} accessibilityElementsHidden>🫧</Text>
            <Text style={[w.presymSupportText, { color: C.calmFg }]}>{t("break")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------

const w = StyleSheet.create({
  // W2 §8 session chip.
  sessionChip: { borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 4 },
  sessionChipText: { fontSize: 11.5, fontWeight: "800" },

  // W2 §4.1 header.
  header: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.warmDivider, borderRadius: RADIUS.lg, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12, ...shadow(3) },
  headerBrandGroup: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  headerLogo: { width: 88, height: 26, resizeMode: "contain" },
  headerLogoNarrow: { width: 72, height: 22, resizeMode: "contain" },
  headerNameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.warmInk, flexShrink: 1 },
  subjectPill: { borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3 },
  subjectPillText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  headerPromise: { fontSize: 12, fontWeight: "600", color: C.warmInkSoft, marginTop: 2, fontFamily: FONT.body },
  exitBtn: { minHeight: 48, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: C.card, paddingHorizontal: 13, alignItems: "center", justifyContent: "center" },
  exitBtnText: { fontSize: 12.5, fontWeight: "800", color: C.warmInkSoft },
  disabled: { opacity: 0.6 },

  // W2 §4.3 top segment bar (collapsible 6-step path on phone, D6/D11-R5).
  topBarWrap: { marginBottom: 12 },
  topBar: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64, paddingHorizontal: 10, paddingVertical: 8, borderRadius: RADIUS.lg, backgroundColor: C.card, borderWidth: 1, borderColor: C.warmDivider },
  topBarSegments: { flex: 1, flexDirection: "row", gap: 4 },
  topSegment: { flex: 1, height: 8, borderRadius: RADIUS.pill },
  topBarLabel: { fontSize: 14, fontWeight: "800", color: C.warmInkSoft },
  topBarExpanded: { marginTop: 8, backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.warmDivider, borderRadius: RADIUS.lg, padding: 10, gap: 6 },
  topBarExpandedRow: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: RADIUS.md, paddingHorizontal: 8, paddingVertical: 8 },
  topBarExpandedLabel: { flex: 1, fontSize: 18, lineHeight: 24, fontWeight: "700" },

  // W2 §4.3 side rail.
  rail: { backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.warmDivider, borderRadius: RADIUS.xl, paddingHorizontal: 10, paddingVertical: 12, marginBottom: 12 },
  railHeader: { fontSize: 10.5, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", color: C.warmInkSoft, marginBottom: 8, paddingHorizontal: 4 },
  railRow: { flexDirection: "row", alignItems: "center", gap: 9, borderRadius: RADIUS.md, paddingHorizontal: 6, paddingVertical: 6, marginBottom: 2 },
  railDot: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  railDotText: { fontSize: 12, fontWeight: "800" },
  railLabel: { flex: 1, fontSize: 12.5, fontWeight: "700" },
  railFooter: { fontSize: 11, fontWeight: "700", color: C.warmInkSoft, marginTop: 6, paddingHorizontal: 4 },

  // W2 §4.4 prompt card.
  promptCard: { backgroundColor: C.card, borderWidth: 1, borderColor: C.warmCardBorder, borderRadius: RADIUS.xl, overflow: "hidden", marginBottom: 12, ...shadow(2) },
  promptAccent: { height: 5, opacity: 0.85 },
  promptRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 16, paddingVertical: 13 },
  promptKicker: { fontSize: 11, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 4 },
  promptHeading: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 19, lineHeight: 25, color: C.warmInk },
  promptHeadingLarge: { fontSize: 22, lineHeight: 29 },
  readAloudBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  autoReadBadge: { alignSelf: "flex-start", borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 4, marginLeft: 16, marginBottom: 12 },
  autoReadBadgeText: { fontSize: 11, fontWeight: "800" },

  // W2 §4.7 support launcher + sheet.
  supportLauncher: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 56, borderRadius: RADIUS.pill, backgroundColor: C.toastNavy, paddingHorizontal: 20, ...shadow(10) },
  supportLauncherPill: { alignSelf: "stretch", marginBottom: 12 },
  supportLauncherText: { color: C.white, fontSize: 14, fontWeight: "800" },
  sheetWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,.35)" },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 12, ...shadow(14) },
  sheetHandle: { width: 44, height: 5, borderRadius: RADIUS.pill, backgroundColor: C.warmControlBorder, alignSelf: "center", marginBottom: 10 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  sheetTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", color: C.warmInkSoft },
  sheetCloseBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  sheetGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sheetCell: { flexBasis: "47%", flexGrow: 1 },
  sheetItem: { minHeight: 72, borderWidth: 1.5, borderColor: C.warmCardBorder, borderRadius: RADIUS.lg, backgroundColor: C.card, alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 8 },
  sheetItemLabel: { fontSize: 12.5, fontWeight: "800", color: C.warmInk, textAlign: "center" },
  sheetItemLabelIconic: { fontSize: 14 },
  sheetItemSub: { fontSize: 11, fontWeight: "600", color: C.warmInkSoft, textAlign: "center" },
  quickAlertRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  quickAlertStatus: { marginTop: 8, backgroundColor: C.warmSoftBg, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 8 },
  quickAlertStatusText: { fontSize: 12.5, fontWeight: "700", color: C.warmInk, textAlign: "center" },
  // Pinned emergency-help row (never gated): the recovery pair, full width.
  emergencyRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 56, borderWidth: 1.5, borderColor: C.stateRecoveryFg, borderRadius: RADIUS.lg, backgroundColor: C.stateRecoveryBg, paddingHorizontal: 12, paddingVertical: 8, marginTop: 8 },
  emergencyRowText: { fontSize: 14, fontWeight: "800", color: C.stateRecoveryFg },

  // Response-method sheet (board 2c).
  methodTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.warmInk },
  methodIntro: { fontSize: 12.5, fontWeight: "600", color: C.warmInkSoft, marginTop: 2, fontFamily: FONT.body },
  methodRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64, borderWidth: 1.5, borderColor: C.warmCardBorder, borderRadius: RADIUS.lg, backgroundColor: C.card, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 8 },
  methodRowSelected: { borderWidth: 2, borderColor: C.learnerFloorFg, backgroundColor: C.learnerFloorBg },
  methodLabel: { fontSize: 14, fontWeight: "800", color: C.warmInk },
  methodSub: { fontSize: 12, fontWeight: "600", color: C.warmInkSoft, marginTop: 1, fontFamily: FONT.body },
  methodCurrent: { fontSize: 12, fontWeight: "800", color: C.learnerFloorFg, marginTop: 3 },
  methodNotSaved: { fontSize: 12.5, fontWeight: "800", color: C.stateDegradedFg, marginTop: 10 },
  methodAdultNote: { backgroundColor: C.stateDegradedBg, borderWidth: 1.5, borderColor: C.stateDegradedFg, borderRadius: RADIUS.lg, padding: 12, marginTop: 10 },
  methodAdultNoteTitle: { fontSize: 13, fontWeight: "800", color: C.stateDegradedFg },
  methodAdultNoteBody: { fontSize: 12.5, fontWeight: "600", color: C.stateDegradedFg, marginTop: 3, fontFamily: FONT.body },
  methodAdultBtn: { minHeight: 48, alignSelf: "flex-start", borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: C.stateDegradedFg, backgroundColor: C.card, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, marginTop: 8 },
  methodAdultBtnText: { fontSize: 13, fontWeight: "800", color: C.stateDegradedFg },
  hintBox: { backgroundColor: C.sessionSavingBg, borderWidth: 1.5, borderColor: C.sessionSavingBorder, borderRadius: RADIUS.lg, padding: 12, marginTop: 12 },
  hintHeader: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: C.sessionSavingFg, marginBottom: 4 },
  hintText: { fontSize: 13, fontWeight: "600", color: C.warnInkBrown, lineHeight: 19, fontFamily: FONT.body, marginBottom: 10 },
  hintBtn: { minHeight: 48, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: C.sessionSavingBorder, backgroundColor: C.card, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  hintBtnText: { fontSize: 13, fontWeight: "800", color: C.sessionSavingFg },

  // W2 §3 Pre-Symbolic screen (zero animation by construction).
  presymRoot: { flex: 1, gap: 18, paddingVertical: 6 },
  presymHeader: { flexDirection: "row", alignItems: "center", gap: 14 },
  presymName: { flex: 1, fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 26, color: C.warmInk },
  presymHearBtn: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: C.warmControlBorder, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  presymTileWrap: { flex: 1, minHeight: 220, borderWidth: 4, borderRadius: 32, overflow: "hidden" },
  presymTileFill: { flex: 1, minHeight: 212, alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 24 },
  presymTileWord: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 34, color: C.white },
  presymBtnRow: { flexDirection: "row", gap: 16 },
  presymSupportBtn: { minHeight: 92, borderWidth: 2.5, borderRadius: 24, alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 10 },
  presymSupportText: { fontSize: 18, fontWeight: "800" },
});
