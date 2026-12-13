/**
 * W3 Homework Helper — shared mobile renderers (Aivo redesign
 * docs/design-implementation/specs/w3-spec.md), mirroring
 * apps/web/src/components/learner/homework/* + homework-capture/screens.tsx
 * semantically: the SAME shared journey contract (@aivo/lesson-shell
 * homework-journey), the SAME homeworkHelper.* / learner.lesson.homework.*
 * catalogs, rendered platform-appropriately.
 *
 *   • HomeworkPhaseBar — W3 §4.2 five-phase journey strip. Only Capture and
 *     Review live on the intake screen (Plan/Work/Reflect happen on the
 *     assignment workspace), so nothing past the current phase ever renders
 *     as done — exactly like web's HomeworkPhaseBar.
 *   • HOMEWORK_STATE_CHIP / HOMEWORK_SUMMARY_TAG — the per-item state inks
 *     (glyph AND text come from the homeworkHelper.workspace.state.* /
 *     summaryScreen.tag.* keys — never color-only).
 *   • HintLadderCardNative — W3 §5.11/§6: renders STRICTLY the shared
 *     `ladderForProblem` steps. reread re-presents the problem's OWN text;
 *     prompt renders the authored i18n prompt; scaffold renders the
 *     assignment's REAL scaffolding line (the shared contract drops the rung
 *     when none exists); review_chat opens the real contextual chat. THE
 *     LADDER NEVER CONTAINS AN ANSWER — this card renders kinds only.
 *   • HomeworkChatSheet — W3 §5.12 contextual chat as a bottom sheet over
 *     the REAL guided chat; a failed turn goes back into the composer.
 *   • HomeworkBreakOverlayNative — W3 §5.14 zero-pressure break (no timer;
 *     the breathing circle is static — RN needs an Animated loop for motion
 *     and the reduced-motion profiles must not get one, so nobody does).
 *   • HomeworkScratchpadSheet — W3 §5.13: finger/stylus strokes over SVG,
 *     persisted ON THIS DEVICE (expo-file-system, per assignment) and never
 *     graded — which is exactly what the homeworkHelper.scratch copy claims.
 */
import * as React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import Svg, { Path } from "react-native-svg";
import type { HomeworkHintStepSpec, HomeworkItemState } from "@aivo/lesson-shell/client";
import {
  MAX_POINTS_PER_STROKE,
  MAX_STROKES_PER_PAGE,
  canOfferScratchPadTurnIn,
  convertInkStrokesToScratchPadStrokes,
  createPenPalmArbiter,
  createScratchPadTurnInController,
  simplifyPoints,
  type ScratchPadAttemptReceipt,
  type ScratchPadPoint,
  type ScratchPadPointerType,
  type ScratchPadTurnInClient,
  type ScratchPadWorkMode,
} from "@aivo/scratch-pad";
import * as webApi from "@/lib/api";
import type { HomeworkChatMessage } from "@/lib/contracts/types";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { ScanControlBar, ScanModalScope, ScanTarget } from "@mobile/components/SwitchScan";
import { useLocale, useTranslations } from "@mobile/i18n";
import { formatMessage } from "@mobile/i18n-format";
import type { HomeworkChatFailure, HomeworkHelperNextStep } from "@mobile/lib/homeworkHelper";
import { StudioSymbolField } from "../../../../packages/studio-slices/src/native/StudioSymbolField";
import { applyWordPrediction, predictWords } from "@/lib/a11y/wordPrediction";
import { TypedStagePointer } from "../../modules/stage-pointer/src/StagePointer";
import type { StagePointerEvent } from "./learner-stage/pointerInputNative";

/* ------------------------------------------------------------------ */
/* Copy helper — web useHomeworkCopy parity                            */
/* ------------------------------------------------------------------ */

/**
 * Mirror of web's `useHomeworkCopy` msg(): translator-owned keys that are not
 * yet in the catalogs render the same honest English source web falls back to,
 * never a raw key path (the mobile t() renders the key path when missing).
 * The fallback is formatted through the SAME ICU-lite formatter t() uses, so
 * a fallback carrying placeholders still renders real values.
 */
export function useHomeworkMsg(ns: string) {
  const t = useTranslations(ns);
  const { locale } = useLocale();
  const msg = React.useCallback(
    (key: string, fallback: string, values?: Record<string, string | number>) =>
      typeof t.raw<unknown>(key) === "string" ? t(key, values) : formatMessage(fallback, locale, values),
    [t, locale],
  );
  return { t, msg };
}

/* ------------------------------------------------------------------ */
/* Per-item state inks (W3 §5.10 tags — same pairs as web's maps)      */
/* ------------------------------------------------------------------ */

export interface ChipInk {
  fg: string;
  bg: string;
  border: string;
}

/** Worksheet-panel chips: chip ink pairs mirroring web's STATE_CHIP. */
export const HOMEWORK_STATE_CHIP: Record<HomeworkItemState, ChipInk> = {
  not_seen: { fg: C.warmInkSoft, bg: "#FFFFFF", border: C.warmControlBorder },
  seen: { fg: C.sessionReconnectingFg, bg: C.sessionReconnectingBg, border: C.sessionReconnectingBorder },
  tried: { fg: C.sessionReconnectingFg, bg: C.sessionReconnectingBg, border: C.sessionReconnectingBorder },
  got_help: { fg: C.sessionReconnectingFg, bg: C.sessionReconnectingBg, border: C.sessionReconnectingBorder },
  done: { fg: C.sessionSavedFg, bg: C.sessionSavedBg, border: C.sessionSavedBorder },
  saved_for_later: { fg: C.sessionOfflineFg, bg: C.sessionOfflineBg, border: C.sessionOfflineBorder },
};

/** Completion-summary tags (W3 §5.17), mirroring web's SUMMARY_TAG. */
export const HOMEWORK_SUMMARY_TAG: Record<HomeworkItemState, ChipInk> = {
  done: { fg: C.sessionSavedFg, bg: C.sessionSavedBg, border: C.sessionSavedBorder },
  got_help: { fg: C.sessionResumedFg, bg: C.sessionResumedBg, border: C.sessionResumedBorder },
  tried: { fg: C.sessionReconnectingFg, bg: C.sessionReconnectingBg, border: C.sessionReconnectingBorder },
  seen: { fg: C.warmInkSoft, bg: C.warmSoftBg, border: C.warmControlBorder },
  not_seen: { fg: C.warmInkSoft, bg: C.warmSoftBg, border: C.warmControlBorder },
  saved_for_later: { fg: C.sessionOfflineFg, bg: C.sessionOfflineBg, border: C.sessionOfflineBorder },
};

/* ------------------------------------------------------------------ */
/* Phase bar (W3 §4.2) — intake phases only, like web                  */
/* ------------------------------------------------------------------ */

export type HomeworkPhase = "capture" | "review";

const PHASES = [
  { id: "capture", key: "phaseCapture" },
  { id: "review", key: "phaseReview" },
  { id: "plan", key: "phasePlan" },
  { id: "work", key: "phaseWork" },
  { id: "reflect", key: "phaseReflect" },
] as const;

export function HomeworkPhaseBar({ phase }: { phase: HomeworkPhase }) {
  const t = useTranslations("learner.lesson.homework");
  const currentIndex = PHASES.findIndex((p) => p.id === phase);
  return (
    <View accessibilityLabel={t("journeyAria")} style={s.phaseRow}>
      <View style={s.phaseSegments}>
        {PHASES.map((p, i) => (
          <View
            key={p.id}
            style={[
              s.phaseSegment,
              { flex: i === currentIndex ? 2 : 1 },
              i < currentIndex && { backgroundColor: C.green },
              i === currentIndex && { backgroundColor: C.primary },
              i > currentIndex && { backgroundColor: C.warmStageIdle },
            ]}
          />
        ))}
      </View>
      <Text style={s.phaseLabel}>{t(PHASES[currentIndex].key)}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Hint ladder card (W3 §5.11/§6) — shared contract, kinds only        */
/* ------------------------------------------------------------------ */

export interface HintLadderCardNativeProps {
  /** The steps really available for THIS problem (shared `ladderForProblem`). */
  steps: readonly HomeworkHintStepSpec[];
  /** 1-based display step (position within `steps`). */
  step: number;
  /** The problem's own text — the reread rung re-presents it, verbatim. */
  problemText: string;
  /** The problem's real scaffolding line (present iff the scaffold rung is). */
  scaffolding?: string;
  /** Real TTS for the reread rung; null hides the control (no dead buttons). */
  onReadAloud: (() => void) | null;
  onNext: () => void;
  /** Top of the ladder: open the contextual chat to review together. */
  onReview: () => void;
  onTryNow: () => void;
  hitTarget: number;
}

export function HintLadderCardNative({
  steps,
  step,
  problemText,
  scaffolding,
  onReadAloud,
  onNext,
  onReview,
  onTryNow,
  hitTarget,
}: HintLadderCardNativeProps) {
  const t = useTranslations("homeworkHelper.ladder");
  const total = steps.length;
  const clamped = Math.min(Math.max(step, 1), total);
  const spec = steps[clamped - 1];
  const atTop = clamped >= total;
  const minH = Math.max(44, hitTarget);

  return (
    <View
      accessibilityLabel={t("region")}
      testID="homework-hint-ladder"
      accessibilityValue={{ text: String(clamped) }}
      style={s.ladderCard}
    >
      <View style={s.ladderHead}>
        <Text style={s.ladderHeader}>{t("header", { n: clamped, total })}</Text>
        <Text style={s.ladderName}>{t(`steps.${spec.key}.name`)}</Text>
        <Text style={s.ladderName} testID="homework-hint-does">{t(`does.${spec.kind}`)}</Text>
      </View>

      {spec.kind === "reread" ? (
        <View style={s.ladderReread}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.ladderLead}>{t(`steps.${spec.key}.lead`)}</Text>
            {/* The rung's content IS the problem — re-presented larger. */}
            <Text style={s.ladderProblem}>{problemText}</Text>
          </View>
          {onReadAloud ? (
            <Pressable
              onPress={onReadAloud}
              accessibilityRole="button"
              accessibilityLabel={t("steps.readTogether.name")}
              style={s.ladderSpeak}
            >
              <Text style={{ fontSize: 16 }}>🔊</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {spec.kind === "prompt" || spec.kind === "review_chat" ? (
        <Text style={s.ladderPrompt}>{t(`steps.${spec.key}.prompt`)}</Text>
      ) : null}

      {spec.kind === "scaffold" ? (
        <View>
          {/* A parallel problem, never this one: named as such (FX09). */}
          <Text style={s.ladderLead} testID="homework-hint-parallel">{t("parallelLead")}</Text>
          {/* The assignment's REAL scaffolding line — never invented here. */}
          <Text style={s.ladderScaffold}>{scaffolding}</Text>
        </View>
      ) : null}

      <View style={s.ladderBtns}>
        <Pressable
          onPress={atTop ? onReview : onNext}
          accessibilityRole="button"
          testID="homework-hint-next"
          style={[s.ladderNextBtn, { minHeight: minH }]}
        >
          <Text style={s.ladderNextText}>{atTop ? t("last") : t("next")}</Text>
        </Pressable>
        <Pressable
          onPress={onTryNow}
          accessibilityRole="button"
          style={[s.ladderTryBtn, { minHeight: minH }]}
        >
          <Text style={s.ladderTryText}>{t("tryNow")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Contextual chat sheet (W3 §5.12) — the REAL guided chat             */
/* ------------------------------------------------------------------ */

export interface HomeworkChatSheetProps {
  tutorName: string | null;
  questionNumber: number;
  /** Max help-ladder step really shown for this item (0 = none). */
  helpStep: number;
  messages: HomeworkChatMessage[];
  thinking: boolean;
  chatError: boolean;
  /**
   * E2E-02: what the failed turn said the learner can do (the 503
   * `unavailable.nextStep` and its reviewed `cue`). Absent or null with
   * `chatError` reads as "try again": a failure with no typed block.
   */
  failure?: HomeworkChatFailure | null;
  /**
   * Said before any turn fails: capabilities reported chat as off for a
   * reason sending again will not fix (`ask_grown_up` or `keep_working`).
   */
  chatOffNotice?: Exclude<HomeworkHelperNextStep, "try_again"> | null;
  composer: string;
  onComposerChange: (v: string) => void;
  onSend: () => void;
  onClose: () => void;
  hitTarget: number;
}

export function HomeworkChatSheet({
  tutorName,
  questionNumber,
  helpStep,
  messages,
  thinking,
  chatError,
  failure = null,
  chatOffNotice = null,
  composer,
  onComposerChange,
  onSend,
  onClose,
  hitTarget,
}: HomeworkChatSheetProps) {
  const t = useTranslations("homeworkHelper.chatPanel");
  const ta = useTranslations("homeworkHelperAvailability.chat");
  const nextStep: HomeworkHelperNextStep = failure?.nextStep ?? "try_again";
  const tl = useTranslations("homeworkHelper.ladder");
  const ts = useTranslations("homeworkHelper.session");
  const tc = useTranslations("common");
  const scrollRef = React.useRef<ScrollView | null>(null);
  const minH = Math.max(44, hitTarget);

  return (
    <Modal transparent animationType="none" visible onRequestClose={onClose}>
      <View style={s.sheetScrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityElementsHidden />
        <View style={s.chatSheet} testID="homework-chat-sheet">
          <View style={s.chatHead}>
            <Text style={s.chatTutor} numberOfLines={1}>
              {tutorName ?? t("regionGeneric")}
            </Text>
            <View style={s.chatAboutPill}>
              <Text style={s.chatAboutText}>{t("about", { n: questionNumber })}</Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t("close")}
              testID="homework-chat-close"
              style={[s.chatClose, { minHeight: minH, minWidth: minH }]}
            >
              <Text style={s.chatCloseText}>✕</Text>
            </Pressable>
          </View>
          {helpStep > 0 ? (
            <View style={s.chatHelpChipRow}>
              <View style={s.chatHelpChip}>
                <Text style={s.chatHelpChipText}>{t("helpUsed", { n: helpStep })}</Text>
              </View>
            </View>
          ) : null}
          <ScrollView
            ref={scrollRef}
            style={s.chatScroll}
            contentContainerStyle={{ padding: 12, gap: 8 }}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
          >
            {chatOffNotice && !chatError ? (
              <HomeworkChatOffNotice nextStep={chatOffNotice} testID="homework-chat-notice" />
            ) : null}
            {messages.length === 0 && !thinking ? (
              <Text style={s.chatEmpty}>{t("empty")}</Text>
            ) : null}
            {messages.map((m, i) => (
              <View
                key={i}
                style={[s.bubble, m.role === "user" ? s.bubbleLearner : s.bubbleTutor]}
                testID={m.role === "assistant" ? "homework-chat-reply" : "homework-chat-question"}
              >
                {m.role === "assistant" && m.problemNumber != null && m.problemNumber !== questionNumber ? (
                  <Text style={s.messageContext} testID="homework-chat-message-context">
                    {t("about", { n: m.problemNumber })}
                  </Text>
                ) : null}
                {m.role === "assistant" && m.answerWithheld ? (
                  <View style={s.withheldCard} testID="homework-chat-answer-withheld" accessibilityRole="text">
                    <Text style={s.withheldTitle}>{t("withheldTitle")}</Text>
                    <Text style={s.withheldBody}>{t("withheldBody")}</Text>
                  </View>
                ) : null}
                {m.role === "assistant" && m.rung ? (
                  <Text style={s.messageContext} testID="homework-chat-rung">{tl(`does.${m.rung}`)}</Text>
                ) : null}
                <Text style={[s.bubbleText, m.role === "user" ? { color: "#FFFFFF" } : { color: C.warmInk }]}>
                  {m.content}
                </Text>
                {m.role === "assistant" && (m.integrityGated === true || m.policyOutcome === "deny") ? (
                  <Text style={s.integrityNote} testID="homework-chat-integrity-note">{t("integrityGated")}</Text>
                ) : null}
                {m.role === "assistant" &&
                m.integrityGated !== true &&
                m.policyOutcome !== "deny" &&
                m.policyOutcome === "unavailable" ? (
                  <Text style={s.integrityNote} testID="homework-chat-policy-unavailable-note">{t("policyUnavailable")}</Text>
                ) : null}
              </View>
            ))}
            {thinking ? (
              <View style={[s.bubble, s.bubbleTutor]} accessibilityLiveRegion="polite">
                <Text style={[s.bubbleText, { color: C.warmInkSoft }]}>…</Text>
              </View>
            ) : null}
            {chatError ? (
              <View style={s.chatRecovery} testID="homework-chat-recovery">
                {nextStep === "try_again" ? (
                  <Text style={s.chatRecoveryText} accessibilityLiveRegion="polite" testID="homework-chat-unavailable-try-again">
                    {ts("helpUnavailable")}
                  </Text>
                ) : (
                  <Text
                    style={s.chatRecoveryText}
                    accessibilityLiveRegion="polite"
                    testID={nextStep === "ask_grown_up" ? "homework-chat-unavailable-ask-grown-up" : "homework-chat-unavailable-keep-working"}
                  >
                    {ta(nextStep === "ask_grown_up" ? "askGrownUp" : "keepWorking")}
                  </Text>
                )}
                {failure?.cue ? (
                  <View style={s.chatCue} testID="homework-chat-unavailable-cue">
                    <Text style={s.chatCueLabel}>{ta("cueLabel")}</Text>
                    <Text style={s.chatCueText}>{failure.cue}</Text>
                  </View>
                ) : null}
                <View style={s.chatRecoveryActions}>
                  {/* Sending again can help only when the server said so (`try_again`). */}
                  {nextStep === "try_again" ? (
                    <Pressable
                      onPress={onSend}
                      disabled={thinking || !composer.trim()}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: thinking || !composer.trim() }}
                      testID="homework-chat-retry"
                      style={[s.chatRecoveryButton, { minHeight: minH }, (thinking || !composer.trim()) && s.disabled]}
                    >
                      <Text style={s.chatRecoveryButtonText}>{ts("retryHelp")}</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={onClose}
                    accessibilityRole="button"
                    testID="homework-chat-keep-working"
                    style={[s.chatRecoveryButton, { minHeight: minH }]}
                  >
                    <Text style={s.chatRecoveryButtonText}>{ts("keepWorking")}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </ScrollView>
          <View style={s.composerRow}>
            <TextInput
              value={composer}
              onChangeText={onComposerChange}
              placeholder={t("placeholder", { n: questionNumber })}
              placeholderTextColor={C.warmInkFaint}
              accessibilityLabel={t("placeholder", { n: questionNumber })}
              testID="homework-chat-input"
              style={s.composerInput}
              multiline
            />
            <Pressable
              onPress={onSend}
              disabled={thinking || !composer.trim()}
              accessibilityRole="button"
              accessibilityLabel={tc("actions.send")}
              testID="homework-chat-send"
              style={[s.composerSend, { minHeight: minH, minWidth: minH }, (thinking || !composer.trim()) && s.disabled]}
            >
              <Text style={s.composerSendText}>➤</Text>
            </Pressable>
          </View>
          <ScanControlBar inline />
        </View>
      </View>
    </Modal>
  );
}

/**
 * E2E-02: one plain line saying chat help is off and what to do, for the
 * two next steps where sending again will not help. No retry control.
 */
export function HomeworkChatOffNotice({
  nextStep,
  testID,
}: {
  nextStep: Exclude<HomeworkHelperNextStep, "try_again">;
  testID: string;
}) {
  const ta = useTranslations("homeworkHelperAvailability.chat");
  return (
    <View style={s.chatOffNotice} testID={testID} accessibilityLiveRegion="polite">
      <Text style={s.chatRecoveryText} testID={`${testID}-${nextStep === "ask_grown_up" ? "ask-grown-up" : "keep-working"}`}>
        {ta(nextStep === "ask_grown_up" ? "askGrownUp" : "keepWorking")}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Break overlay (W3 §5.14) — zero pressure, no timer                  */
/* ------------------------------------------------------------------ */

export function HomeworkBreakOverlayNative({
  onResume,
  onStop,
  hitTarget,
}: {
  onResume: () => void;
  /** "Stop for today" → the save & exit screen. */
  onStop: () => void;
  hitTarget: number;
}) {
  const t = useTranslations("homeworkHelper.breakScreen");
  const minH = Math.max(48, hitTarget);
  return (
    <Modal transparent={false} animationType="none" visible onRequestClose={onResume}>
      <View style={s.breakRoot} testID="homework-break" accessibilityLabel={t("title")}>
        {/* Static circle by design: motion would need an animation loop, and
            the reduced-motion profiles must not get one — so nobody does. */}
        <View style={s.breakCircle} accessibilityElementsHidden>
          <Text style={s.breakBreatheIn}>{t("breatheIn")}</Text>
          <Text style={s.breakBreatheOut}>{t("breatheOut")}</Text>
        </View>
        <Text style={s.breakTitle} accessibilityRole="header">
          {t("title")}
        </Text>
        <Text style={s.breakBody}>{t("body")}</Text>
        <Pressable
          onPress={onResume}
          accessibilityRole="button"
          testID="homework-break-resume"
          style={[s.breakResume, { minHeight: Math.max(52, hitTarget) }]}
        >
          <Text style={s.breakResumeText}>{t("back")}</Text>
        </Pressable>
        <Pressable onPress={onStop} accessibilityRole="button" style={[s.breakStop, { minHeight: minH }]}>
          <Text style={s.breakStopText}>{t("stop")}</Text>
        </Pressable>
        <ScanControlBar inline />
      </View>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Scratchpad sheet (W3 §5.13) — on-device, never graded               */
/* ------------------------------------------------------------------ */

export type Stroke = { d: string; points?: ScratchPadPoint[] };

function pathFromPoints(points: readonly ScratchPadPoint[]): string {
  if (points.length === 0) return "";
  return `M ${Math.round(points[0].x)} ${Math.round(points[0].y)}` +
    points.slice(1).map((p) => ` L ${Math.round(p.x)} ${Math.round(p.y)}`).join("");
}

function normalizeSheetPointerType(raw: string): ScratchPadPointerType {
  if (raw === "pen" || raw === "touch" || raw === "mouse") return raw;
  return "touch";
}

export function mobileScratchpadFilename(args: {
  learnerId?: string;
  assignmentId: string;
  assignmentVersion?: number;
  questionNumber?: number;
}): string {
  const learnerPart = encodeURIComponent(args.learnerId || "anon");
  const assignmentPart = encodeURIComponent(args.assignmentId);
  const versionPart = `v${args.assignmentVersion ?? 1}`;
  const questionPart = `q${args.questionNumber ?? 1}`;
  return `homework-scratchpad-v2-${learnerPart}--${assignmentPart}--${versionPart}--${questionPart}.json`;
}

/** Per-learner, per-assignment, per-version, per-item stroke file on THIS device (MHW-06). */
function scratchFile(args: {
  learnerId?: string;
  assignmentId: string;
  assignmentVersion?: number;
  questionNumber?: number;
}): string | null {
  try {
    // Same guarded legacy-API pattern as crashReport.ts — jest mocks it, and a
    // runtime without the module simply skips persistence (the pad still works).
    const FileSystem = require("expo-file-system/legacy") as {
      documentDirectory: string | null;
      readAsStringAsync: (p: string) => Promise<string>;
      writeAsStringAsync: (p: string, c: string) => Promise<void>;
    };
    if (!FileSystem.documentDirectory) return null;
    return `${FileSystem.documentDirectory}${mobileScratchpadFilename(args)}`;
  } catch {
    return null;
  }
}

/**
 * Purge on-device homework scratchpad files on sign-out or account switch (MHW-06).
 * Removes all legacy unscoped `homework-scratchpad-<id>.json` files as well as
 * any v2 files owned by `learnerId` (or all v2 files when `learnerId` is omitted).
 */
export async function purgeMobileHomeworkScratchpads(learnerId?: string | null): Promise<void> {
  try {
    const FileSystem = require("expo-file-system/legacy") as {
      documentDirectory: string | null;
      readDirectoryAsync?: (p: string) => Promise<string[]>;
      deleteAsync?: (p: string, opts?: { idempotent?: boolean }) => Promise<void>;
    };
    const dir = FileSystem.documentDirectory;
    if (!dir || typeof FileSystem.readDirectoryAsync !== "function" || typeof FileSystem.deleteAsync !== "function") {
      return;
    }
    const entries = await FileSystem.readDirectoryAsync(dir);
    const scopedPrefix = learnerId ? `homework-scratchpad-v2-${encodeURIComponent(learnerId)}--` : "homework-scratchpad-v2-";
    await Promise.all(
      entries
        .filter((name) => {
          if (!name.startsWith("homework-scratchpad-")) return false;
          if (!name.startsWith("homework-scratchpad-v2-")) return true; // legacy unscoped file
          return name.startsWith(scopedPrefix);
        })
        .map((name) => FileSystem.deleteAsync!(`${dir}${name}`, { idempotent: true }).catch(() => undefined)),
    );
  } catch {
    /* file-system unavailable in test/web runtime — safe no-op */
  }
}

function defaultMobileTurnInClient(): ScratchPadTurnInClient {
  return {
    async createSession(input) {
      const res = await webApi.createScratchPadSession(input.learnerId, {
        mode: "math_scratch",
        template: "math_grid",
        prompt: input.prompt ?? "",
        lessonId: input.lessonSessionId,
        lessonSessionId: input.lessonSessionId,
        stepId: input.stepId,
        workMode: input.workMode,
      });
      if (res.status === "success" && res.data?.session?.id) {
        return { sessionId: res.data.session.id, pageId: res.data.pageId };
      }
      return null;
    },
    async autosave(spSessionId, payload) {
      const res = await webApi.autosaveScratchPad(
        spSessionId,
        payload as unknown as Record<string, unknown>,
      );
      return { accepted: res.status === "success" };
    },
    async submit(spSessionId) {
      const res = await webApi.submitScratchPad(spSessionId);
      if (res.status !== "success" || !res.data?.submitted) {
        return { submitted: false };
      }
      const data = res.data as unknown as {
        submitted: boolean;
        artifactId?: string | null;
        artifactRevision?: number;
        recognition?: { recognitionId?: string } | null;
        receipt?: ScratchPadAttemptReceipt | null;
      };
      return {
        submitted: true,
        artifactId: data.artifactId ?? null,
        artifactRevision: data.artifactRevision ?? 1,
        recognitionId: data.recognition?.recognitionId ?? null,
        receipt: data.receipt ?? null,
      };
    },
    async confirm(spSessionId, recognitionId, opts) {
      const res = await webApi.confirmScratchPadRecognition(spSessionId, recognitionId, opts);
      if (res.status !== "success" || !res.data?.confirmed) {
        return { confirmed: false };
      }
      return { confirmed: true, receipt: res.data.receipt ?? null };
    },
  };
}

export interface MobileScratchpadTurnInPayload {
  /** Learner-entered text (typed or AAC); null for stroke-only turn-in on ink steps. */
  text: string | null;
  strokes: Stroke[];
  inputMode: "type" | "switch" | "aac";
  aacSymbols?: Array<{ id: string; label: string }>;
  /** HW-AG1-3: durable scratch-pad session and signed receipt on show_work / answer_by_ink steps. */
  workMode?: ScratchPadWorkMode;
  scratchPadSessionId?: string | null;
  scratchPadReceipt?: ScratchPadAttemptReceipt | null;
  uploadDeferred?: boolean;
}

export interface MobileScratchpadTurnInFeedback {
  verdict: "correct" | "incorrect" | "needs_review";
  support: "supported" | "independent";
  message: string;
  scratchPadSessionId: string;
}

export function HomeworkScratchpadSheet({
  learnerId,
  assignmentId,
  assignmentVersion = 1,
  questionNumber = 1,
  stepId,
  workMode = "scratch",
  turnInEnabled = false,
  turnInClient,
  feedback = null,
  contextText,
  acceptsStrokes = false,
  submitsAnswer = true,
  onTurnIn,
  onActivity,
  onClose,
  hitTarget,
}: {
  learnerId?: string;
  assignmentId: string;
  assignmentVersion?: number;
  questionNumber?: number;
  stepId?: string;
  workMode?: ScratchPadWorkMode;
  turnInEnabled?: boolean;
  turnInClient?: ScratchPadTurnInClient;
  feedback?: MobileScratchpadTurnInFeedback | null;
  contextText?: string | null;
  acceptsStrokes?: boolean;
  submitsAnswer?: boolean;
  onTurnIn?: (payload: MobileScratchpadTurnInPayload) => void;
  onActivity?: () => void;
  onClose: () => void;
  hitTarget: number;
}) {
  const { t, msg } = useHomeworkMsg("homeworkHelper.scratch");
  const tLesson = useTranslations("learner.lesson");
  const showWorkTurnIn = canOfferScratchPadTurnIn(workMode, turnInEnabled);
  const submitLabel =
    showWorkTurnIn || submitsAnswer
      ? tLesson("scratchpadTurnIn.submit")
      : tLesson("scratchpadTurnIn.sendToChat");
  const submittedLabel =
    showWorkTurnIn || submitsAnswer
      ? tLesson("scratchpadTurnIn.turnedIn")
      : tLesson("scratchpadTurnIn.sentToChat");
  const [strokes, setStrokes] = React.useState<Stroke[]>([]);
  const [live, setLive] = React.useState<string | null>(null);
  const [size, setSize] = React.useState({ w: 1, h: 1 });
  const [mode, setMode] = React.useState<"draw" | "keyboard" | "aac">("draw");
  const [typedWork, setTypedWork] = React.useState("");
  const [aacSymbols, setAacSymbols] = React.useState<Array<{ id: string; label: string }>>([]);
  const [aacText, setAacText] = React.useState("");
  const [submittedNotice, setSubmittedNotice] = React.useState(false);
  const minH = Math.max(44, hitTarget);
  const fileKey = mobileScratchpadFilename({
    learnerId,
    assignmentId,
    assignmentVersion,
    questionNumber,
  });

  // Rehydrate this learner + assignment + version + question's marks from the device file (best-effort).
  React.useEffect(() => {
    let alive = true;
    setStrokes([]);
    void (async () => {
      const file = scratchFile({ learnerId, assignmentId, assignmentVersion, questionNumber });
      if (!file) return;
      try {
        const FileSystem = require("expo-file-system/legacy") as {
          readAsStringAsync: (p: string) => Promise<string>;
        };
        const raw = await FileSystem.readAsStringAsync(file);
        const parsed = JSON.parse(raw) as { strokes?: Stroke[] };
        if (alive && Array.isArray(parsed.strokes)) setStrokes(parsed.strokes);
      } catch {
        /* no saved pad yet — start blank */
      }
    })();
    return () => {
      alive = false;
    };
  }, [learnerId, assignmentId, assignmentVersion, questionNumber]);

  const persist = React.useCallback(
    (next: Stroke[]) => {
      const file = scratchFile({ learnerId, assignmentId, assignmentVersion, questionNumber });
      if (!file) return;
      try {
        const FileSystem = require("expo-file-system/legacy") as {
          writeAsStringAsync: (p: string, c: string) => Promise<void>;
        };
        void FileSystem.writeAsStringAsync(file, JSON.stringify({ strokes: next })).catch(() => {});
      } catch {
        /* persistence unavailable — the pad still works for this visit */
      }
    },
    [learnerId, assignmentId, assignmentVersion, questionNumber],
  );

  const livePointsRef = React.useRef<ScratchPadPoint[]>([]);
  const arbiterRef = React.useRef<ReturnType<typeof createPenPalmArbiter> | null>(null);
  if (!arbiterRef.current) arbiterRef.current = createPenPalmArbiter();
  const strokeStartRef = React.useRef<number>(0);

  const handleDrawSample = (event: StagePointerEvent) => {
    if (event.phase === "cancel") {
      arbiterRef.current!.cancel();
      livePointsRef.current = [];
      setLive(null);
      return;
    }
    const valid = event.samples.filter(
      (sample) => Number.isFinite(sample.x) && Number.isFinite(sample.y) && Number.isFinite(sample.tMs),
    );
    const pointerType = normalizeSheetPointerType(event.pointerType);
    const toPoint = (sample: StagePointerEvent["samples"][number]): ScratchPadPoint => {
      const pt: ScratchPadPoint = {
        x: Math.round(sample.x * 100) / 100,
        y: Math.round(sample.y * 100) / 100,
        t: Math.max(0, Math.round(sample.tMs - strokeStartRef.current)),
        pointerType,
      };
      if (typeof sample.pressure === "number" && Number.isFinite(sample.pressure) && sample.pressure > 0) {
        pt.pressure = Math.min(1, Math.round(sample.pressure * 1000) / 1000);
      }
      if (typeof sample.tiltX === "number" && Number.isFinite(sample.tiltX) && sample.tiltX !== 0) {
        pt.tiltX = Math.round(sample.tiltX);
      }
      if (typeof sample.tiltY === "number" && Number.isFinite(sample.tiltY) && sample.tiltY !== 0) {
        pt.tiltY = Math.round(sample.tiltY);
      }
      return pt;
    };

    if (event.phase === "down") {
      if (valid.length === 0) return;
      const decision = arbiterRef.current!.begin(event.pointerId, pointerType);
      if (!decision.accept) return;
      if (decision.preemptedTouch) {
        livePointsRef.current = [];
        setLive(null);
      }
      strokeStartRef.current = valid[0].tMs;
      livePointsRef.current = valid.slice(0, MAX_POINTS_PER_STROKE).map(toPoint);
      setLive(pathFromPoints(livePointsRef.current));
      return;
    }

    if (!arbiterRef.current!.owns(event.pointerId)) return;

    for (const sample of valid) {
      if (livePointsRef.current.length >= MAX_POINTS_PER_STROKE) break;
      livePointsRef.current.push(toPoint(sample));
    }
    setLive(pathFromPoints(livePointsRef.current));

    if (event.phase === "up") {
      arbiterRef.current!.end(event.pointerId);
      const thinned = simplifyPoints(livePointsRef.current.slice(0, MAX_POINTS_PER_STROKE), 1.5);
      livePointsRef.current = [];
      setLive(null);
      if (thinned.length > 0) {
        const d = pathFromPoints(thinned);
        setStrokes((prev) => {
          if (prev.length >= MAX_STROKES_PER_PAGE) return prev;
          const next = [...prev, { d, points: thinned }];
          persist(next);
          return next;
        });
      }
    }
  };

  const [awaitingConfirm, setAwaitingConfirm] = React.useState(false);
  const [confirmedAnswer, setConfirmedAnswer] = React.useState("");
  const [turnInBusy, setTurnInBusy] = React.useState(false);

  const clientRef = React.useRef<ScratchPadTurnInClient | null>(null);
  if (!clientRef.current) clientRef.current = turnInClient ?? defaultMobileTurnInClient();
  const turnInCtrlRef = React.useRef<ReturnType<typeof createScratchPadTurnInController> | null>(null);
  if (!turnInCtrlRef.current) {
    turnInCtrlRef.current = createScratchPadTurnInController({
      learnerId: learnerId ?? "",
      lessonSessionId: assignmentId,
      stepId,
      workMode,
      turnInEnabled,
      prompt: contextText ?? undefined,
      client: clientRef.current,
    });
  }

  const composedText = mode === "aac" ? aacText.trim() : typedWork.trim();
  const canTurnIn =
    Boolean(onTurnIn) &&
    (composedText.length > 0 || (acceptsStrokes && strokes.length > 0));
  const predictions = React.useMemo(
    () => (mode === "keyboard" ? predictWords(typedWork, { contextText, limit: 5 }) : []),
    [mode, typedWork, contextText],
  );

  const submitTurnIn = (viaSwitch = false) => {
    if (!onTurnIn || !canTurnIn) return;
    const inputMode: MobileScratchpadTurnInPayload["inputMode"] =
      mode === "aac" ? "aac" : viaSwitch ? "switch" : "type";
    onTurnIn({
      text: composedText || null,
      strokes,
      inputMode,
      workMode,
      ...(aacSymbols.length > 0 ? { aacSymbols } : {}),
    });
    setSubmittedNotice(true);
  };

  const handleWorkTurnInUpload = async () => {
    if (!showWorkTurnIn || turnInBusy || strokes.length === 0) return;
    setTurnInBusy(true);
    try {
      const converted = convertInkStrokesToScratchPadStrokes(
        strokes.map((st, idx) => ({ id: `m-ink-${idx + 1}`, points: st.points ?? [] })),
      );
      await turnInCtrlRef.current!.uploadWork(converted);
      // Always allow learner to confirm stated answer even if upload failed/offline.
      setAwaitingConfirm(true);
    } finally {
      setTurnInBusy(false);
    }
  };

  const handleWorkTurnInConfirm = async (viaSwitch = false) => {
    if (!onTurnIn || !confirmedAnswer.trim() || turnInBusy) return;
    setTurnInBusy(true);
    try {
      const inputMode: MobileScratchpadTurnInPayload["inputMode"] =
        mode === "aac" ? "aac" : viaSwitch ? "switch" : "type";
      const outcome = await turnInCtrlRef.current!.confirmStatedAnswer(confirmedAnswer, inputMode);
      onTurnIn({
        text: outcome.confirmedAnswer,
        strokes,
        inputMode: outcome.inputMode,
        workMode,
        scratchPadSessionId: outcome.scratchPadSessionId,
        scratchPadReceipt: outcome.scratchPadReceipt,
        uploadDeferred: outcome.uploadDeferred,
      });
      setSubmittedNotice(true);
    } finally {
      setTurnInBusy(false);
    }
  };

  return (
    <Modal transparent animationType="none" visible onRequestClose={onClose}>
      <ScanModalScope visible>
      <View
        style={s.sheetScrim}
        onStartShouldSetResponderCapture={() => {
          onActivity?.();
          return false;
        }}
      >
        <View
          style={s.scratchSheet}
          testID={showWorkTurnIn ? "work-capture" : "homework-scratchpad"}
          accessibilityValue={{ text: fileKey }}
        >
          <View style={s.scratchHead}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.scratchTitle}>{t("title")}</Text>
              <Text style={s.scratchHint}>{t("hint")}</Text>
              <Text style={s.scratchNote} testID="homework-ink-device-only">{t("deviceOnly")}</Text>
            </View>
            <ScanTarget
              onActivate={() => {
                setStrokes([]);
                persist([]);
              }}
              label={msg("clear", "Start fresh")}
            >
              <Pressable
                onPress={() => {
                  setStrokes([]);
                  persist([]);
                }}
                accessibilityRole="button"
                style={[s.scratchClear, { minHeight: minH }]}
              >
                <Text style={s.scratchClearText}>{msg("clear", "Start fresh")}</Text>
              </Pressable>
            </ScanTarget>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            {(
              [
                ["draw", tLesson("scratchpadTurnIn.drawTab")],
                ["keyboard", tLesson("scratchpadTurnIn.keyboardTab")],
                ["aac", tLesson("scratchpadTurnIn.aacTab")],
              ] as const
            ).map(([tabId, label]) => (
              <ScanTarget key={tabId} onActivate={() => setMode(tabId)} label={label}>
                <Pressable
                  onPress={() => setMode(tabId)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: mode === tabId }}
                  testID={`scratchpad-mode-${tabId}`}
                  style={[
                    s.scratchClear,
                    { minHeight: minH },
                    mode === tabId && { borderColor: C.primary, backgroundColor: C.primaryWash },
                  ]}
                >
                  <Text style={s.scratchClearText}>{label}</Text>
                </Pressable>
              </ScanTarget>
            ))}
          </View>

          {mode === "draw" ? (
            <View style={{ gap: 4 }}>
              <TypedStagePointer
                testID="turnin-canvas"
                enabled
                onSample={handleDrawSample}
                style={s.scratchCanvas}
                onLayout={(e: LayoutChangeEvent) =>
                  setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
                }
                accessibilityLabel={t("title")}
              >
                <Svg width={size.w} height={size.h}>
                  {strokes.map((st, i) => (
                    <Path key={i} d={st.d} stroke={C.primaryDeep} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  ))}
                  {live ? (
                    <Path d={live} stroke={C.primaryDeep} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  ) : null}
                </Svg>
              </TypedStagePointer>
              {showWorkTurnIn ? (
                <Text
                  testID="turnin-stroke-count"
                  accessibilityValue={{ text: String(strokes.length) }}
                  style={{ fontSize: 1, height: 1, opacity: 0.01, color: C.ink }}
                >
                  {String(strokes.length)}
                </Text>
              ) : null}
            </View>
          ) : mode === "keyboard" ? (
            <View style={{ gap: 10, marginVertical: 8 }} testID="scratchpad-keyboard-panel">
              <TextInput
                multiline
                value={typedWork}
                onChangeText={(next) => {
                  setTypedWork(next);
                  setSubmittedNotice(false);
                }}
                placeholder={tLesson("scratchpadTurnIn.keyboardPlaceholder")}
                accessibilityLabel={tLesson("scratchpadTurnIn.keyboardLabel")}
                testID="scratchpad-keyboard-input"
                style={{
                  minHeight: 110,
                  borderWidth: 1,
                  borderColor: C.border,
                  borderRadius: RADIUS.md,
                  padding: 12,
                  color: C.ink,
                  backgroundColor: "#fff",
                  textAlignVertical: "top",
                }}
              />
              {predictions.length > 0 ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }} testID="mobile-word-prediction-bar">
                  {predictions.map((word) => (
                    <ScanTarget
                      key={word}
                      onActivate={() => setTypedWork((prev) => applyWordPrediction(prev, word))}
                      label={word}
                    >
                      <Pressable
                        onPress={() => setTypedWork((prev) => applyWordPrediction(prev, word))}
                        accessibilityRole="button"
                        testID={`mobile-word-prediction-${word.toLowerCase()}`}
                        style={[s.scratchClear, { minHeight: 44 }]}
                      >
                        <Text style={s.scratchClearText}>{word}</Text>
                      </Pressable>
                    </ScanTarget>
                  ))}
                </View>
              ) : null}
            </View>
          ) : (
            <ScrollView style={{ maxHeight: 260, marginVertical: 8 }} testID="scratchpad-aac-panel">
              <StudioSymbolField
                label={tLesson("scratchpadTurnIn.aacTab")}
                value={aacText}
                selected={aacSymbols}
                options={[]}
                allowTyping={false}
                onChange={(nextText, nextSymbols) => {
                  setAacText(nextText);
                  setAacSymbols(nextSymbols);
                  setSubmittedNotice(false);
                }}
              />
            </ScrollView>
          )}

          {showWorkTurnIn && awaitingConfirm ? (
            <View style={{ gap: 8, marginVertical: 8 }}>
              <TextInput
                value={confirmedAnswer}
                onChangeText={setConfirmedAnswer}
                placeholder={tLesson("stage.mathExpressionHint")}
                accessibilityLabel={tLesson("stage.mathExpressionLabel")}
                testID="turnin-answer"
                style={{
                  minHeight: 48,
                  borderWidth: 1,
                  borderColor: C.border,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 12,
                  color: C.ink,
                  backgroundColor: "#fff",
                }}
              />
              <Pressable
                onPress={() => void handleWorkTurnInConfirm(false)}
                disabled={!confirmedAnswer.trim() || turnInBusy}
                accessibilityRole="button"
                testID="turnin-confirm"
                style={[
                  s.scratchDone,
                  {
                    minHeight: Math.max(48, hitTarget),
                    opacity: !confirmedAnswer.trim() || turnInBusy ? 0.5 : 1,
                  },
                ]}
              >
                <Text style={s.scratchDoneText}>{tLesson("scratchpadTurnIn.submit")}</Text>
              </Pressable>
            </View>
          ) : null}

          {feedback ? (
            <View
              testID="turnin-feedback"
              accessibilityLiveRegion="polite"
              accessibilityValue={{ text: `${feedback.verdict}:${feedback.support}:${feedback.scratchPadSessionId}` }}
              style={{
                marginVertical: 8,
                padding: 12,
                borderWidth: 1,
                borderColor: C.border,
                borderRadius: RADIUS.md,
                backgroundColor: "#fff",
              }}
            >
              <Text style={s.scratchNote}>{feedback.message}</Text>
            </View>
          ) : null}

          {submittedNotice ? (
            <Text style={s.scratchNote} testID="scratchpad-turn-in-status" accessibilityLiveRegion="polite">
              {submittedLabel}
            </Text>
          ) : null}

          <Text style={s.scratchNote}>{t("note")}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {showWorkTurnIn && mode === "draw" ? (
              <ScanTarget
                onActivate={() => void handleWorkTurnInUpload()}
                label={tLesson("scratchpadTurnIn.submit")}
                enabled={strokes.length > 0 && !turnInBusy}
              >
                <Pressable
                  onPress={() => void handleWorkTurnInUpload()}
                  disabled={strokes.length === 0 || turnInBusy}
                  accessibilityRole="button"
                  testID="turnin-submit"
                  style={[
                    s.scratchDone,
                    {
                      minHeight: Math.max(48, hitTarget),
                      opacity: strokes.length === 0 || turnInBusy ? 0.5 : 1,
                    },
                  ]}
                >
                  <Text style={s.scratchDoneText}>{tLesson("scratchpadTurnIn.submit")}</Text>
                </Pressable>
              </ScanTarget>
            ) : null}
            {onTurnIn && !(showWorkTurnIn && mode === "draw") ? (
              <ScanTarget
                onActivate={() => submitTurnIn(true)}
                label={submitLabel}
                enabled={canTurnIn}
              >
                <Pressable
                  onPress={() => submitTurnIn(false)}
                  disabled={!canTurnIn}
                  accessibilityRole="button"
                  testID="scratchpad-turn-in-button"
                  style={[
                    s.scratchDone,
                    { minHeight: Math.max(48, hitTarget), opacity: canTurnIn ? 1 : 0.5 },
                  ]}
                >
                  <Text style={s.scratchDoneText}>{submitLabel}</Text>
                </Pressable>
              </ScanTarget>
            ) : null}
            <ScanTarget onActivate={onClose} label={t("done")}>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                testID="homework-scratchpad-done"
                style={[s.scratchDone, { minHeight: Math.max(48, hitTarget) }]}
              >
                <Text style={s.scratchDoneText}>{t("done")}</Text>
              </Pressable>
            </ScanTarget>
          </View>
          <ScanControlBar inline />
        </View>
      </View>
      </ScanModalScope>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const s = StyleSheet.create({
  phaseRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  phaseSegments: { flex: 1, flexDirection: "row", alignItems: "center", gap: 5 },
  phaseSegment: { height: 7, borderRadius: RADIUS.pill },
  phaseLabel: { fontSize: 11, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },

  withheldCard: { marginBottom: 6, borderRadius: 12, borderWidth: 1.5, borderColor: C.warnBorder, backgroundColor: "#FFFFFF", paddingHorizontal: 10, paddingVertical: 8 },
  withheldTitle: { fontSize: 12, fontWeight: "800", color: C.warnInkDeep, fontFamily: FONT.body },
  withheldBody: { fontSize: 11.5, fontWeight: "600", color: C.warnInkDeep, fontFamily: FONT.body },
  ladderCard: {
    backgroundColor: C.warnWashCream,
    borderWidth: 1.5,
    borderColor: C.warnBorder,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  ladderHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: 8 },
  ladderHeader: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.6, color: C.sessionSavingFg, fontFamily: FONT.body },
  ladderName: { fontSize: 11, fontWeight: "700", color: C.warnInkBronze, fontFamily: FONT.body },
  ladderReread: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 8 },
  ladderLead: { fontSize: 12.5, fontWeight: "600", color: C.warnInkDeep, fontFamily: FONT.body },
  ladderProblem: { marginTop: 4, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 19, lineHeight: 27, color: C.warnInkDeep },
  ladderSpeak: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: C.warnBorder,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  ladderPrompt: { marginTop: 8, fontSize: 13.5, fontWeight: "600", lineHeight: 21, color: C.warnInkDeep, fontFamily: FONT.body },
  ladderScaffold: { marginTop: 4, fontSize: 13.5, fontWeight: "700", lineHeight: 21, color: C.warnInkDeep, fontFamily: FONT.body },
  ladderBtns: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  ladderNextBtn: {
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: C.warnBorder,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  ladderNextText: { fontSize: 12.5, fontWeight: "800", color: C.sessionSavingFg, fontFamily: FONT.body },
  ladderTryBtn: {
    borderRadius: RADIUS.pill,
    backgroundColor: C.warnInk,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  ladderTryText: { fontSize: 12.5, fontWeight: "800", color: "#FFFFFF", fontFamily: FONT.body },

  sheetScrim: { flex: 1, backgroundColor: "rgba(26,26,46,0.45)", justifyContent: "flex-end" },
  chatSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: "82%",
    minHeight: 320,
    paddingBottom: 10,
  },
  chatHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.warmDivider,
  },
  chatTutor: { fontSize: 13.5, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body, flexShrink: 1 },
  chatAboutPill: { backgroundColor: C.primaryWashDeep, borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 2 },
  chatAboutText: { fontSize: 11, fontWeight: "700", color: C.sessionCompleteFg, fontFamily: FONT.body },
  chatClose: { marginLeft: "auto", alignItems: "center", justifyContent: "center", borderRadius: RADIUS.pill },
  chatCloseText: { fontSize: 15, color: C.warmInkSoft, fontWeight: "800" },
  chatHelpChipRow: { flexDirection: "row", gap: 6, paddingHorizontal: 14, paddingTop: 8 },
  chatHelpChip: { backgroundColor: C.sessionOfflineBg, borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 3 },
  chatHelpChipText: { fontSize: 10.5, fontWeight: "800", color: C.sessionOfflineFg, fontFamily: FONT.body },
  chatScroll: { flexGrow: 0, minHeight: 140, maxHeight: 380 },
  chatEmpty: { fontSize: 12.5, fontWeight: "600", lineHeight: 19, color: C.warmInkSoft, fontFamily: FONT.body },
  bubble: { maxWidth: "88%", paddingHorizontal: 13, paddingVertical: 9, borderRadius: 16 },
  bubbleLearner: { alignSelf: "flex-end", backgroundColor: C.primary, borderBottomRightRadius: 4, maxWidth: "85%" },
  bubbleTutor: { alignSelf: "flex-start", backgroundColor: C.warmSoftBg, borderBottomLeftRadius: 4 },
  messageContext: { fontSize: 10.5, fontWeight: "700", marginBottom: 4, color: C.warmInkSoft, fontFamily: FONT.body },
  bubbleText: { fontSize: 13, lineHeight: 19.5, fontWeight: "600", fontFamily: FONT.body },
  integrityNote: { fontSize: 11, lineHeight: 15, fontWeight: "700", marginTop: 6, color: C.warmInkSoft, fontFamily: FONT.body },
  chatRecovery: { gap: 8, borderWidth: 1, borderColor: C.warnBorder, borderRadius: 12, backgroundColor: C.sessionOfflineBg, padding: 12 },
  chatRecoveryText: { fontSize: 12.5, lineHeight: 19, fontWeight: "700", color: C.sessionOfflineFg, fontFamily: FONT.body },
  chatRecoveryActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chatRecoveryButton: { minWidth: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.warmControlBorder, borderRadius: RADIUS.pill, backgroundColor: "#FFFFFF", paddingHorizontal: 14 },
  chatRecoveryButtonText: { fontSize: 12.5, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },
  chatOffNotice: { borderWidth: 1, borderColor: C.warnBorder, borderRadius: 12, backgroundColor: C.sessionOfflineBg, padding: 12 },
  chatCue: { gap: 4, borderRadius: 10, backgroundColor: "#FFFFFF", padding: 10 },
  chatCueLabel: { fontSize: 11.5, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
  chatCueText: { fontSize: 14, lineHeight: 20, color: C.warmInk, fontFamily: FONT.body },
  composerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: C.warmDivider,
  },
  composerInput: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: C.warmControlBorder,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 13,
    paddingVertical: 10,
    minHeight: 46,
    maxHeight: 110,
    fontSize: 14,
    color: C.warmInk,
    fontFamily: FONT.body,
  },
  composerSend: { backgroundColor: C.primary, borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center" },
  composerSendText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  disabled: { opacity: 0.5 },

  breakRoot: { flex: 1, backgroundColor: C.calmBg, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  breakCircle: {
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: C.calmBorder,
    alignItems: "center",
    justifyContent: "center",
    ...shadow(8),
  },
  breakBreatheIn: { fontSize: 13, fontWeight: "800", color: C.calmFg, fontFamily: FONT.body },
  breakBreatheOut: { fontSize: 12, fontWeight: "700", color: C.infoInkSky, fontFamily: FONT.body, marginTop: 2 },
  breakTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 26, color: C.calmFg, textAlign: "center" },
  breakBody: { fontSize: 15, fontWeight: "600", lineHeight: 24, color: C.infoInkSky, textAlign: "center", maxWidth: 400, fontFamily: FONT.body },
  breakResume: {
    backgroundColor: C.calmFg,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  breakResumeText: { color: "#FFFFFF", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
  breakStop: {
    borderWidth: 1.5,
    borderColor: C.calmBorder,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  breakStopText: { color: C.calmFg, fontSize: 13.5, fontWeight: "800", fontFamily: FONT.body },

  scratchSheet: {
    backgroundColor: C.warmPage,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: "88%",
    padding: 14,
    gap: 10,
  },
  scratchHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  scratchTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 19, color: C.warmInk },
  scratchHint: { fontSize: 12, fontWeight: "700", color: C.warmInkSoft, fontFamily: FONT.body },
  scratchClear: {
    borderWidth: 1.5,
    borderColor: C.warmControlBorder,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  scratchClearText: { fontSize: 12.5, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
  scratchCanvas: {
    height: 320,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: C.warmStageIdle,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  scratchNote: { fontSize: 11.5, fontWeight: "700", color: C.warmInkFaint, fontFamily: FONT.body },
  scratchDone: {
    backgroundColor: C.primary,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  scratchDoneText: { color: "#FFFFFF", fontSize: 13.5, fontWeight: "800", fontFamily: FONT.body },
});
