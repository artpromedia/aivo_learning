import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View, findNodeHandle } from "react-native";
import { Text } from "./ApprovedType";
import { C, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { attemptSyncPresentation, type AttemptSyncState, type AttemptSyncTone, type SceneFailureOwnership } from "@mobile/lib/attemptSync";
import { DirArrow } from "@mobile/components/DirArrow";

/**
 * AttemptSyncCard — D01 §1 lesson evidence sync (contract C04), the native
 * mirror of the web shell's AttemptSyncStatus. Renders the shared hook's
 * `attemptSync` state and NOTHING else: saved / awaiting check / retryable
 * failure / verified, each decided by a server fact (lib/attemptSync.ts).
 *
 *  - glyph + word, never colour alone; a static glyph, no spinner;
 *  - the failure is the ONE assertive announcement and moves the reader's
 *    focus to a real ≥44pt "Try again" that resends the SAME attempt key
 *    (a fresh one after a 409 key refusal, with its own honest copy);
 *  - a definitive server refusal (404 / 403 / 400 / 409) is "unavailable":
 *    no same-key loop, the focus moves to a real ≥44pt "Back to my
 *    lessons" (the screen's save-and-leave path);
 *  - every other state is a polite live region;
 *  - the verified dot is decorative (hidden from readers) and static: the
 *    native surface has no motion here at all, so calm motion holds;
 *  - `pending` renders nothing — a tap is never a claim;
 *  - the operator diagnostic does not exist on this family/learner app.
 */
export function AttemptSyncCard({
  state,
  tutorName,
  offline,
  sceneOwnsFailure = false,
  onRetry,
  onLeave,
}: {
  state: AttemptSyncState | null;
  tutorName: string;
  /** The screen's honest offline signal (hook online mirror + outbox depth). */
  offline: boolean;
  /** C03: how much of a lost response the scene renderer owns (see `SceneFailureOwnership`). */
  sceneOwnsFailure?: SceneFailureOwnership;
  /** Resends the SAME attempt key (hook `retryAnswer`). */
  onRetry: () => void;
  /** The screen's save-and-leave path: the recovery for a definitive refusal. */
  onLeave?: () => void;
}) {
  const t = useTranslations("learner.lesson.attemptSync");
  const retryRef = React.useRef<View | null>(null);
  const leaveRef = React.useRef<View | null>(null);
  const cardRef = React.useRef<View | null>(null);
  /** Fix 6: a recovery control of this attempt held the reader's focus and
   *  the attempt has not resolved since (kept across the `pending` gap). */
  const recoveringRef = React.useRef(false);
  const presentation = attemptSyncPresentation(state, { sceneOwnsFailure, offline });
  const tone = presentation?.tone ?? null;
  const attemptKey = state?.attemptKey ?? null;
  const retries = state?.retries ?? 0;
  const phase = state?.phase ?? null;

  // Focus lands on the recovery control once per failure (the native
  // counterpart of the web's focus management): "Try again" for a
  // recoverable loss, the exit for a definitive refusal. Fix 6 (verify-5
  // F1): when that control then unmounts because the recovery moved on —
  // the resend landed, or the device went offline — the reader's focus
  // moves onto the card itself instead of being dropped; a passive flow
  // (an offline tap confirmed on reconnect) moves nothing.
  React.useEffect(() => {
    const recovery = tone === "failed" ? retryRef.current : tone === "unavailable" ? leaveRef.current : null;
    let target: View | null = recovery;
    if (tone === "failed" || tone === "unavailable") {
      recoveringRef.current = true;
    } else if (!phase) {
      // Nothing in play (advance / "change my answer"): no recovery to conclude.
      recoveringRef.current = false;
      return;
    } else if (tone === null || !recoveringRef.current) {
      return; // pending or scene-owned, or a passive flow: keep waiting / move nothing.
    } else {
      // A status tone after a recovery: "Awaiting check" keeps it open, a
      // landed receipt concludes it; either way the card takes the focus
      // the unmounted control held.
      if (tone !== "awaiting") recoveringRef.current = false;
      target = cardRef.current;
    }
    if (!target) return;
    const tag = findNodeHandle(target);
    if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
  }, [tone, attemptKey, retries, phase]);

  if (!presentation || !state) return null;
  const palette = TONES[presentation.tone];
  const label = t(presentation.labelKey);
  const body = t(presentation.bodyKey, { tutor: tutorName });

  return (
    <View
      ref={cardRef}
      style={[s.card, { backgroundColor: palette.cardBg, borderColor: palette.border }]}
      accessibilityRole={presentation.role === "alert" ? "alert" : undefined}
      accessibilityLiveRegion={presentation.role === "alert" ? "assertive" : "polite"}
      testID={`attempt-sync-${presentation.tone}`}
    >
      <View style={s.textCol}>
        <View style={[s.pill, { backgroundColor: palette.pillBg, borderColor: palette.border }]}>
          <Text style={[s.glyph, { color: palette.pillInk }]} accessibilityElementsHidden importantForAccessibility="no">
            {presentation.glyph}
          </Text>
          <Text style={[s.pillText, { color: palette.pillInk }]}>{label}</Text>
          {presentation.pulse ? (
            <View style={s.pulseDot} accessibilityElementsHidden importantForAccessibility="no" testID="attempt-sync-pulse" />
          ) : null}
        </View>
        <Text style={[s.body, { color: palette.ink }]}>{body}</Text>
      </View>
      {presentation.retry ? (
        <ScanTarget onActivate={onRetry} label={t("retry")} radius={RADIUS.pill}>
          <Pressable
            ref={retryRef}
            onPress={onRetry}
            accessibilityRole="button"
            accessibilityLabel={t("retry")}
            testID="attempt-sync-retry"
            style={s.retryBtn}
          >
            <Text style={s.retryGlyph} accessibilityElementsHidden importantForAccessibility="no">
              ↻
            </Text>
            <Text style={s.retryText}>{t("retry")}</Text>
          </Pressable>
        </ScanTarget>
      ) : null}
      {presentation.leave && onLeave ? (
        <ScanTarget onActivate={onLeave} label={t("leave")} radius={RADIUS.pill}>
          <Pressable
            ref={leaveRef}
            onPress={onLeave}
            accessibilityRole="button"
            accessibilityLabel={t("leave")}
            testID="attempt-sync-leave"
            style={[s.retryBtn, { backgroundColor: C.dangerInkDeep }]}
          >
            <Text style={s.retryGlyph} accessibilityElementsHidden importantForAccessibility="no">
              <DirArrow dir="back" />
            </Text>
            <Text style={s.retryText}>{t("leave")}</Text>
          </Pressable>
        </ScanTarget>
      ) : null}
    </View>
  );
}

const TONES: Record<AttemptSyncTone, { cardBg: string; pillBg: string; border: string; pillInk: string; ink: string }> = {
  saved: { cardBg: C.card, pillBg: C.successWash, border: C.successBorder, pillInk: C.successInkDeepest, ink: C.ink },
  verified: { cardBg: C.successWash, pillBg: C.card, border: C.successBorder, pillInk: C.successInkDeepest, ink: C.successInkDeepest },
  awaiting: { cardBg: C.card, pillBg: C.warnWash, border: C.warnBorderGold, pillInk: C.warnInkBrown, ink: C.ink },
  failed: { cardBg: C.warnWash, pillBg: C.card, border: C.warnBorderGold, pillInk: C.warnInkBrown, ink: C.warnInkBrown },
  unavailable: { cardBg: C.dangerWash, pillBg: C.card, border: C.dangerBorder, pillInk: C.dangerInkDeep, ink: C.dangerInkDeepest },
};

const s = StyleSheet.create({
  card: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: 10,
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
  },
  textCol: { flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0, gap: 6 },
  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    maxWidth: "100%",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  glyph: { fontSize: 14, fontWeight: "800" },
  pillText: { fontSize: 13, fontWeight: "800", flexShrink: 1 },
  pulseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.successAccent, marginLeft: 2 },
  body: { fontSize: 13.5, fontWeight: "600", lineHeight: 20 },
  retryBtn: {
    minHeight: 44,
    minWidth: 44,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: C.warnInkBrown,
  },
  retryGlyph: { color: C.white, fontSize: 14, fontWeight: "800" },
  retryText: { color: C.white, fontSize: 13.5, fontWeight: "800", flexShrink: 1 },
});
