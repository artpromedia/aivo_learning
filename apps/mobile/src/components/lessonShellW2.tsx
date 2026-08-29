/**
 * W2 lesson-shell chrome — the mobile renderers of the Aivo redesign's
 * adaptive lesson shell grammar (docs/design-implementation/specs/w2-spec.md),
 * mirroring apps/web/src/components/learner/lesson-shell/* semantically:
 * the SAME shared machine (useLessonSession), the SAME presentation contract
 * (lessonShellPresentation from @/components/home/contract) and the SAME
 * learner.lesson.* catalog — rendered platform-appropriately.
 *
 *   • SessionChip / deriveSessionChipState — W2 §8 session states. "saved" is
 *     the resting truth; every other state comes from REAL machine state
 *     (status "saving"/"complete", the app's real offline signal, a real
 *     resume). Nothing here can fabricate a state.
 *   • LessonShellHeader — W2 §4.1: tutor identity from the canonical registry
 *     art (TutorTile) + subject pill + promise (both hidden on phone),
 *     session chip, labeled Save & exit ("Exit" on phone).
 *   • StageRoadmap — W2 §4.3: "My lesson" side rail (tablet) or the top
 *     segment bar (phone), driven by shellPresentation.stageUi.
 *   • PromptCard — W2 §4.4: tutor-accent strip, "{Stage} · with {Tutor}"
 *     kicker, the prompt as the step heading, 44px read-aloud control.
 *   • SupportLauncher + SupportSheet — W2 §4.7: ONE consolidated Support
 *     control (🛟 FAB on phone, rail pill on tablet) opening a bottom sheet
 *     with the eight supports in prototype order, profile-filtered by the
 *     shared contract; the hint entry drives the REAL server ladder and the
 *     final rung reviews the attempt with the tutor — never an answer.
 *   • PreSymbolicLesson — W2 §3: the bespoke cause-and-effect screen that
 *     REPLACES the shell at profile 5 (one tile that speaks through the real
 *     speech seam and logs a real session event; Help/Break; zero animation).
 */
import * as React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import type { LessonShellPresentation } from "@/components/home/contract";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { ScanControlBar, ScanTarget } from "@mobile/components/SwitchScan";
import { TutorTile } from "@mobile/components/TutorTile";
import { useTranslations } from "@mobile/i18n";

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
 * W2 §8 session-state derivation — the exact rule the web shell uses
 * (LessonShellClient): offline wins, then the machine's own saving/complete,
 * then a REAL resume flash, and "saved" as the resting truth (the event log
 * persists durably). `offline` must be the app's real connectivity signal
 * (the hook's online mirror OR a non-empty durable outbox) — never invented.
 */
export function deriveSessionChipState(args: {
  offline: boolean;
  status: string;
  resumedFlash: boolean;
}): LessonSessionChipState {
  if (args.offline) return "offline";
  if (args.status === "saving") return "saving";
  if (args.status === "complete") return "complete";
  if (args.resumedFlash) return "resumed";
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

export function SessionChip({ state }: { state: LessonSessionChipState }) {
  const t = useTranslations("learner.lesson");
  const colors = SESSION_CHIP_COLORS[state];
  return (
    <View
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      testID="lesson-session-chip"
      style={[w.sessionChip, { backgroundColor: colors.bg, borderColor: colors.border }]}
    >
      <Text style={[w.sessionChipText, { color: colors.fg }]}>{t(`session.${state}`)}</Text>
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
   * resume offer, completeError) — the chip never claims a resting "Saved"
   * before the machine has one.
   */
  sessionState: LessonSessionChipState | null;
  onExit: () => void;
  exiting?: boolean;
  /** Production chrome slot (Focus status chip) — kept beside the session chip. */
  children?: React.ReactNode;
}

/**
 * W2 §4.1 shell header: registry avatar art (TutorTile — the canonical
 * @aivo/lesson-shell identity, same source as web's tutor art) · name ·
 * subject pill + promise (wide only) · session chip · labeled Save & exit.
 */
export function LessonShellHeader({ tutor, narrow, sessionState, onExit, exiting, children }: LessonShellHeaderProps) {
  const t = useTranslations("learner.lesson");
  return (
    <View style={w.header}>
      <TutorTile tutorId={tutor.slug} size={46} tintOverride={tutor.tint} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={w.headerNameRow}>
          <Text style={w.headerName} numberOfLines={1}>{tutor.name}</Text>
          {!narrow && tutor.subject ? (
            <View style={[w.subjectPill, { backgroundColor: tutor.tint }]}>
              <Text style={[w.subjectPillText, { color: tutor.color }]}>{tutor.subject}</Text>
            </View>
          ) : null}
        </View>
        {!narrow && tutor.promise ? (
          <Text style={w.headerPromise} numberOfLines={1}>{tutor.promise}</Text>
        ) : null}
      </View>
      {children}
      {sessionState ? <SessionChip state={sessionState} /> : null}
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
}

/**
 * W2 §4.3 stage navigation. Never color-only: done stages carry a ✓ glyph
 * and every item exposes a state-bearing accessibility label. Which variant
 * (or none) renders is the caller's read of shellPresentation.stageUi.
 */
export function StageRoadmap({ variant, stageIndex, tutor }: StageRoadmapProps) {
  const t = useTranslations("learner.lesson");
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
    return (
      <View style={w.topBar} accessibilityLabel={t("a11y.roadmap")} testID="lesson-roadmap-top">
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
        <Text style={w.topBarLabel}>{items[clamped].label}</Text>
      </View>
    );
  }

  // Side rail: "My lesson" header · six named rows · "Stage n of 6" footer.
  return (
    <View style={w.rail} accessibilityLabel={t("a11y.roadmap")} testID="lesson-roadmap-side">
      <Text style={w.railHeader}>{t("myLesson")}</Text>
      {items.map(({ key, label, state, aria }, i) => (
        <View key={key} accessibilityLabel={aria} style={[w.railRow, state === "current" && { backgroundColor: tutor.tint }]}>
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
                state === "current" && { color: "#fff" },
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
      <Text style={w.railFooter}>{t("stageOf", { current: clamped + 1, total: STAGE_KEYS.length })}</Text>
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
  onReadAloud: () => void;
}

/**
 * W2 §4.4 prompt card: white card with a 5px tutor-accent top strip, the
 * "{Stage} · with {Tutor}" kicker, the prompt as the step heading, and the
 * 44px read-aloud control. Identity art lives in the shell header — the card
 * carries the accent, not the avatar.
 */
export function PromptCard({ tutor, stageKey, text, largeText, autoRead, onReadAloud }: PromptCardProps) {
  const t = useTranslations("learner.lesson");
  return (
    <View style={w.promptCard} testID="lesson-prompt-card">
      <View style={[w.promptAccent, { backgroundColor: tutor.color }]} />
      <View style={w.promptRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[w.promptKicker, { color: tutor.color }]}>
            {t("promptKicker", { stage: t(`stages.${stageKey}`), tutor: tutor.name })}
          </Text>
          <Text style={[w.promptHeading, largeText && w.promptHeadingLarge]}>{text}</Text>
        </View>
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
  tutor: TutorShellIdentity;
  /** The SHARED presentation contract — filtering/compaction never hand-coded. */
  presentation: LessonShellPresentation;
  /** SERVER-revealed hints for the current step (view.revealedHints). */
  revealedHints: string[];
  hintsTotal: number;
  onClose: () => void;
  onReadAloud: () => void;
  onAnotherWay: () => void;
  /** The REAL server hint ladder (the shared hook's stuck()). */
  onHint: () => void;
  /** Opens the real in-lesson tutor chat (review — never an answer). */
  onAskTutor: () => void;
  onBreak: () => void;
  /** AAC & input settings — a real destination, never a dead control. */
  onAacInput: () => void;
  onSaveExit: () => void;
}

interface SupportItem {
  id: string;
  emoji: string;
  label: string;
  sub: string;
  onPress: () => void;
}

/**
 * W2 §4.7 support bottom sheet: the supports in the prototype's fixed
 * order, read aloud · show me differently · hint · ask tutor · take a break ·
 * AAC & input · save & exit. Nothing is ever filtered out (rule 6): the
 * shared contract decides how each item is DRAWN
 * (presentation.supportRepresentation), never whether it exists. First-word
 * labels (subs hidden) still apply for Low/Non-Verbal. Scratchpad is not
 * composed on this surface yet because no in-lesson scratchpad exists on
 * native, and a dead control is worse than a missing one; wiring it is the
 * next-wave tray redesign. The hint box is fed by the SERVER's revealed
 * hints; its final rung opens the tutor chat to review the attempt together.
 */
export function SupportSheet({
  tutor,
  presentation,
  revealedHints,
  hintsTotal,
  onClose,
  onReadAloud,
  onAnotherWay,
  onHint,
  onAskTutor,
  onBreak,
  onAacInput,
  onSaveExit,
}: SupportSheetProps) {
  const t = useTranslations("learner.lesson.support");
  const insets = React.useContext(SafeAreaInsetsContext);

  const all: SupportItem[] = [
    { id: "read_aloud", emoji: "🔊", label: t("readAloud"), sub: t("readAloudSub"), onPress: onReadAloud },
    { id: "show_differently", emoji: "🔁", label: t("showDifferently"), sub: t("showDifferentlySub"), onPress: onAnotherWay },
    { id: "hint", emoji: "💡", label: t("hint"), sub: t("hintSub"), onPress: onHint },
    { id: "ask_tutor", emoji: "💬", label: t("askTutor", { tutor: tutor.name }), sub: t("askTutorSub"), onPress: onAskTutor },
    { id: "break", emoji: "🫧", label: t("takeBreak"), sub: t("takeBreakSub"), onPress: onBreak },
    { id: "aac_input", emoji: "🅰️", label: t("aacInput"), sub: t("aacInputSub"), onPress: onAacInput },
    { id: "save_exit", emoji: "💾", label: t("saveExit"), sub: t("saveExitSub"), onPress: onSaveExit },
  ];
  // Rule 6: a support is re-presented, never removed. Nothing is filtered
  // out of the sheet for any profile or mode; the shared presentation
  // contract only decides HOW each item is drawn
  // (presentation.supportRepresentation).
  const items = all;
  const compact = presentation.compactSupportLabels;
  const compactLabel = (label: string) => label.split(/\s+/)[0] ?? label;

  const hintCount = revealedHints.length;
  const totalRungs = hintsTotal || hintCount;
  const rung = Math.min(hintCount, totalRungs);
  const finalRung = hintCount > 0 && rung >= totalRungs;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={w.sheetWrap}>
        {/* The scrim is the leave-without-choosing path — scannable too. */}
        <ScanTarget onActivate={onClose} label={t("closeAria")} radius={0} style={{ flex: 1 }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("closeAria")} testID="lesson-support-scrim" />
        </ScanTarget>
        <View
          style={[w.sheet, { paddingBottom: Math.max(insets?.bottom ?? 0, 22) }]}
          accessibilityViewIsModal
          accessibilityLabel={t("label")}
          testID="lesson-support-sheet"
        >
          <View style={w.sheetHandle} />
          <View style={w.sheetHeader}>
            <Text style={w.sheetTitle}>{t("label")}</Text>
            <ScanTarget onActivate={onClose} label={t("closeAria")} radius={20}>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t("closeAria")}
                testID="lesson-support-close"
                style={w.sheetCloseBtn}
              >
                <Text style={{ fontSize: 15, color: C.warmInkSoft }} accessibilityElementsHidden>✕</Text>
              </Pressable>
            </ScanTarget>
          </View>
          <View style={w.sheetGrid}>
            {items.map((item) => (
              <ScanTarget key={item.id} onActivate={item.onPress} label={item.label} radius={RADIUS.md} style={w.sheetCell}>
                <Pressable
                  onPress={item.onPress}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  testID={`support-item-${item.id}`}
                  style={w.sheetItem}
                >
                  <Text style={{ fontSize: 22 }} accessibilityElementsHidden>{item.emoji}</Text>
                  <Text style={w.sheetItemLabel} numberOfLines={1}>
                    {compact ? compactLabel(item.label) : item.label}
                  </Text>
                  {!compact ? (
                    <Text style={w.sheetItemSub} numberOfLines={1}>{item.sub}</Text>
                  ) : null}
                </Pressable>
              </ScanTarget>
            ))}
          </View>
          {/* Hint ladder — the SERVER's revealed rungs for THIS step. */}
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
          {/* The Modal window occludes the app-root scan bar — host the
              Move/Select controls in here (SwitchScan hoist pattern). */}
          <ScanControlBar inline />
        </View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Pre-Symbolic cause-and-effect screen (W2 §3)
// ---------------------------------------------------------------------------

/**
 * Per-tutor cause-effect emoji + word — the W2 §3 PRE map (approved copy).
 * Canonical source: apps/web/src/components/learner/lesson-shell/
 * PreSymbolicLesson.tsx PRESYM_TILES — keep the two in lockstep.
 */
export const PRESYM_TILES: Record<string, { emoji: string; word: string }> = {
  nova: { emoji: "🔵", word: "More!" },
  sage: { emoji: "📖", word: "Story" },
  spark: { emoji: "💧", word: "Splash" },
  chrono: { emoji: "🕰️", word: "Tick" },
  pixel: { emoji: "🤖", word: "Beep" },
  echo: { emoji: "🎵", word: "Sound" },
  harmony: { emoji: "💜", word: "Warm" },
  atlas: { emoji: "🌍", word: "World" },
  cadence: { emoji: "🥁", word: "Boom" },
  vigor: { emoji: "🏃", word: "Go" },
  lingua: { emoji: "👋", word: "Hola" },
  forge: { emoji: "⚙️", word: "Turn" },
  compass: { emoji: "⭐", word: "Next" },
  muse: { emoji: "🎨", word: "Color" },
};

export interface PreSymbolicLessonProps {
  tutor: TutorShellIdentity;
  /** Speaks through the shell's real speech seam (session.readAloud). */
  speak: (text: string) => void;
  /** Durable session event sink — every tap is a real logged interaction. */
  onTileEvent: (payload: Record<string, string | number | boolean>) => void;
  /** Help: logs a real stage_help_request + speaks — never a dead control. */
  onHelp: () => void;
  onBreak: () => void;
}

/**
 * W2 §3: at the pre_symbolic profile the ENTIRE lesson shell is replaced by
 * this screen — no roadmap, no session chip, no CTA, no support tray.
 * Motion budget is ZERO at this profile: the prototype's pulse animation is
 * intentionally not rendered, and nothing here animates.
 */
export function PreSymbolicLesson({ tutor, speak, onTileEvent, onHelp, onBreak }: PreSymbolicLessonProps) {
  const t = useTranslations("learner.lesson.presym");
  const tile = PRESYM_TILES[tutor.slug] ?? { emoji: tutor.emoji, word: tutor.name };
  const tapsRef = React.useRef(0);

  const onTile = () => {
    speak(tile.word);
    tapsRef.current += 1;
    onTileEvent({ presym: true, word: tile.word, taps: tapsRef.current });
  };

  return (
    <View style={w.presymRoot} testID="lesson-presym-root">
      <View style={w.presymHeader}>
        <TutorTile tutorId={tutor.slug} size={72} tintOverride={tutor.tint} />
        <Text style={w.presymName} numberOfLines={1}>{tutor.name}</Text>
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
  header: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff", borderWidth: 1, borderColor: C.warmDivider, borderRadius: RADIUS.lg, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12, ...shadow(3) },
  headerNameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.warmInk, flexShrink: 1 },
  subjectPill: { borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3 },
  subjectPillText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  headerPromise: { fontSize: 12, fontWeight: "600", color: C.warmInkSoft, marginTop: 2, fontFamily: FONT.body },
  exitBtn: { minHeight: 44, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: "#fff", paddingHorizontal: 13, alignItems: "center", justifyContent: "center" },
  exitBtnText: { fontSize: 12.5, fontWeight: "800", color: C.warmInkSoft },
  disabled: { opacity: 0.6 },

  // W2 §4.3 top segment bar.
  topBar: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  topBarSegments: { flex: 1, flexDirection: "row", gap: 4 },
  topSegment: { flex: 1, height: 8, borderRadius: RADIUS.pill },
  topBarLabel: { fontSize: 11.5, fontWeight: "800", color: C.warmInkSoft },

  // W2 §4.3 side rail.
  rail: { backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.warmDivider, borderRadius: RADIUS.xl, paddingHorizontal: 10, paddingVertical: 12, marginBottom: 12 },
  railHeader: { fontSize: 10.5, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", color: C.warmInkSoft, marginBottom: 8, paddingHorizontal: 4 },
  railRow: { flexDirection: "row", alignItems: "center", gap: 9, borderRadius: RADIUS.md, paddingHorizontal: 6, paddingVertical: 6, marginBottom: 2 },
  railDot: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  railDotText: { fontSize: 12, fontWeight: "800" },
  railLabel: { flex: 1, fontSize: 12.5, fontWeight: "700" },
  railFooter: { fontSize: 11, fontWeight: "700", color: C.warmInkSoft, marginTop: 6, paddingHorizontal: 4 },

  // W2 §4.4 prompt card.
  promptCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.warmCardBorder, borderRadius: RADIUS.xl, overflow: "hidden", marginBottom: 12, ...shadow(2) },
  promptAccent: { height: 5, opacity: 0.85 },
  promptRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 16, paddingVertical: 13 },
  promptKicker: { fontSize: 11, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 4 },
  promptHeading: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 19, lineHeight: 25, color: C.warmInk },
  promptHeadingLarge: { fontSize: 22, lineHeight: 29 },
  readAloudBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  autoReadBadge: { alignSelf: "flex-start", borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 4, marginLeft: 16, marginBottom: 12 },
  autoReadBadgeText: { fontSize: 11, fontWeight: "800" },

  // W2 §4.7 support launcher + sheet.
  supportLauncher: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 56, borderRadius: RADIUS.pill, backgroundColor: C.toastNavy, paddingHorizontal: 20, ...shadow(10) },
  supportLauncherPill: { alignSelf: "stretch", marginBottom: 12 },
  supportLauncherText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  sheetWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,.35)" },
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 12, ...shadow(14) },
  sheetHandle: { width: 44, height: 5, borderRadius: RADIUS.pill, backgroundColor: C.warmControlBorder, alignSelf: "center", marginBottom: 10 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  sheetTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", color: C.warmInkSoft },
  sheetCloseBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  sheetGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sheetCell: { flexBasis: "47%", flexGrow: 1 },
  sheetItem: { minHeight: 72, borderWidth: 1.5, borderColor: C.warmCardBorder, borderRadius: RADIUS.lg, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 8 },
  sheetItemLabel: { fontSize: 12.5, fontWeight: "800", color: C.warmInk },
  sheetItemSub: { fontSize: 11, fontWeight: "600", color: C.warmInkSoft },
  hintBox: { backgroundColor: C.sessionSavingBg, borderWidth: 1.5, borderColor: C.sessionSavingBorder, borderRadius: RADIUS.lg, padding: 12, marginTop: 12 },
  hintHeader: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: C.sessionSavingFg, marginBottom: 4 },
  hintText: { fontSize: 13, fontWeight: "600", color: C.warnInkBrown, lineHeight: 19, fontFamily: FONT.body, marginBottom: 10 },
  hintBtn: { minHeight: 44, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: C.sessionSavingBorder, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  hintBtnText: { fontSize: 13, fontWeight: "800", color: C.sessionSavingFg },

  // W2 §3 Pre-Symbolic screen (zero animation by construction).
  presymRoot: { flex: 1, gap: 18, paddingVertical: 6 },
  presymHeader: { flexDirection: "row", alignItems: "center", gap: 14 },
  presymName: { flex: 1, fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 26, color: C.warmInk },
  presymHearBtn: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: C.warmControlBorder, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  presymTileWrap: { flex: 1, minHeight: 220, borderWidth: 4, borderRadius: 32, overflow: "hidden" },
  presymTileFill: { flex: 1, minHeight: 212, alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 24 },
  presymTileWord: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 34, color: "#fff" },
  presymBtnRow: { flexDirection: "row", gap: 16 },
  presymSupportBtn: { minHeight: 92, borderWidth: 2.5, borderRadius: 24, alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 10 },
  presymSupportText: { fontSize: 18, fontWeight: "800" },
});
