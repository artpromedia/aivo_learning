/**
 * In-lesson chat with the tutor — the mobile twin of the web shell's
 * `ChatDrawer` (apps/web/src/components/learner/lesson-shell/ChatDrawer.tsx).
 *
 * TWO surfaces, ONE machine:
 *   • phone  → a bottom-sheet `Modal` (design "Adaptive Lesson Shell - Phone",
 *     70%-height sheet with a scrim that closes on tap);
 *   • Pad/tablet → a ~340px right-hand side panel (design "Adaptive Lesson
 *     Shell - Pad", `width: 340px` with a left border).
 *
 * Replies are REAL: `api.tutorTurn` is the same shared wire call the web
 * drawer makes, carrying the same `{ sessionId, stepId, prompt, message,
 * mode }` context. That matters for truthfulness — the server owns the
 * deterministic homework guardrail ("I help you learn it — I won't do it for
 * you") and the crisis-safety route, so mobile inherits both instead of
 * re-implementing (or faking) them client-side. The homework banner rendered
 * here is the learner-facing PROMISE of that server behaviour, not the
 * mechanism.
 *
 * A failed turn shows the honest `chatError` line — never an invented answer.
 * Telemetry is count-only (`onLog` → the session hook's `chat_message`
 * event, message LENGTH only), exactly as on web: chat content is never
 * shipped into the event stream.
 *
 * Every control is a switch-scan target (design §10: every actionable control
 * reachable). The scanner's own Move/Select bar is never scanned.
 *
 * The phone variant presents as a native `Modal`, whose window sits above the
 * app-root scan bar — so the sheet hosts its OWN `ScanControlBar` (the hoist
 * SwitchScan.tsx now provides, spec §10): the AIVO scanner's Move/Select
 * controls stay operable while the sheet is open, driving the same shared
 * scan cycle. The PLATFORM switch pathway — iOS Switch Control / Android
 * Switch Access, which every ScanTarget exposes as an accessibility element
 * with an activate action — reaches the sheet as before. The Pad variant is
 * an in-tree panel the root bar already covers.
 */
import * as React from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { api } from "@mobile/shared";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { ScanControlBar, ScanModalScope, ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { minTarget } from "@mobile/lib/minTarget";

export interface LessonChatProps {
  /** "sheet" = phone bottom sheet; "panel" = Pad/tablet right rail panel. */
  variant: "sheet" | "panel";
  tutor: TutorShellIdentity;
  learnerId: string;
  tutorSlug: string;
  mode: "lesson" | "homework";
  /** Live shell session — lets the turn derive a real observation from durable state. */
  sessionId: string | null;
  stepId: string | null;
  stepPrompt: string | null;
  onClose: () => void;
  /** Telemetry: count-only chat log (never message content). */
  onLog: (message: string) => void;
  onDiscoveryFailure: (error: { code?: string; details?: unknown } | null | undefined) => boolean;
}

interface ChatMessage {
  role: "user" | "tutor";
  text: string;
}

export function LessonChat({
  variant,
  tutor,
  learnerId,
  tutorSlug,
  mode,
  sessionId,
  stepId,
  stepPrompt,
  onClose,
  onLog,
  onDiscoveryFailure,
}: LessonChatProps) {
  const t = useTranslations("learner.lesson");
  const { a11y } = useLearnerProfile();
  const closeSize = minTarget(a11y);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [input, setInput] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  const logRef = React.useRef<ScrollView | null>(null);
  const busyRef = React.useRef(false);

  const send = React.useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busyRef.current) return;
      busyRef.current = true;
      setMessages((prev) => [...prev, { role: "user", text }]);
      setInput("");
      onLog(text);
      setThinking(true);
      try {
        const result = await api.tutorTurn(learnerId, {
          tutorId: tutorSlug,
          signal: "explain",
          // `mode` rides along so the server's deterministic homework guardrail
          // still applies when no durable session is attached.
          context: { sessionId, stepId, prompt: stepPrompt, message: text, mode },
        });
        if (result.status === "error" && onDiscoveryFailure(result.error)) {
          onClose();
          return;
        }
        const reply =
          result.status === "success" && result.data?.utterance ? result.data.utterance : t("chatError");
        setMessages((prev) => [...prev, { role: "tutor", text: reply }]);
      } finally {
        setThinking(false);
        busyRef.current = false;
      }
    },
    [learnerId, tutorSlug, sessionId, stepId, stepPrompt, mode, onLog, t],
  );

  const chips = [t("chatExplainAgain"), t("chatExample"), t("chatWhy")];
  const canSend = input.trim().length > 0 && !thinking;

  const body = (
    <>
      <View style={[s.header, { backgroundColor: tutor.tint, borderBottomColor: tutor.border }]}>
        <Text style={{ fontSize: 18 }} accessibilityElementsHidden>
          {tutor.emoji}
        </Text>
        <Text style={[s.headerTitle, { color: tutor.color }]} numberOfLines={1}>
          {t("chatTitle", { tutor: tutor.name })}
        </Text>
        <ScanTarget onActivate={onClose} label={t("a11y.closeChat")} radius={Math.round(closeSize / 2)}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("a11y.closeChat")}
            style={[s.closeBtn, { minWidth: closeSize, minHeight: closeSize, borderRadius: Math.round(closeSize / 2) }]}
          >
            <Text style={[s.closeBtnText, { color: tutor.color }]}>✕</Text>
          </Pressable>
        </ScanTarget>
      </View>

      {/* The learner-facing promise of the SERVER's homework guardrail. */}
      {mode === "homework" ? (
        <View style={s.guardrail} accessibilityRole="alert">
          <Text style={s.guardrailText}>{t("homeworkGuardrail")}</Text>
        </View>
      ) : null}

      <ScrollView
        ref={logRef}
        style={s.log}
        contentContainerStyle={s.logContent}
        onContentSizeChange={() => logRef.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
      >
        {messages.map((message, i) => (
          <View
            key={`${message.role}-${i}`}
            style={[s.bubble, message.role === "user" ? s.bubbleMe : s.bubbleTutor]}
          >
            <Text style={s.bubbleText}>{message.text}</Text>
          </View>
        ))}
        {thinking ? (
          <View style={[s.bubble, s.bubbleTutor]} accessibilityLiveRegion="polite">
            <ActivityIndicator color={C.muted} accessibilityLabel={t("chatThinking")} />
          </View>
        ) : null}
      </ScrollView>

      <View style={s.composer}>
        <View style={s.chipRow}>
          {chips.map((chip) => (
            <ScanTarget key={chip} onActivate={() => void send(chip)} label={chip} enabled={!thinking} radius={999}>
              <Pressable
                onPress={() => void send(chip)}
                disabled={thinking}
                accessibilityRole="button"
                style={[s.chip, thinking && s.disabled]}
              >
                <Text style={s.chipText}>{chip}</Text>
              </Pressable>
            </ScanTarget>
          ))}
        </View>
        <View style={s.inputRow}>
          <TextInput
            value={input}
            onChangeText={setInput}
            editable={!thinking}
            onSubmitEditing={() => void send(input)}
            returnKeyType="send"
            placeholder={t("talkPlaceholder", { tutor: tutor.name })}
            placeholderTextColor={C.muted}
            accessibilityLabel={t("talkPlaceholder", { tutor: tutor.name })}
            style={s.input}
          />
          <ScanTarget onActivate={() => void send(input)} label={t("send")} enabled={canSend} radius={RADIUS.md}>
            <Pressable
              onPress={() => void send(input)}
              disabled={!canSend}
              accessibilityRole="button"
              accessibilityLabel={t("send")}
              style={[s.sendBtn, { backgroundColor: tutor.color }, !canSend && s.disabled]}
            >
              <Text style={s.sendBtnText}>{t("send")}</Text>
            </Pressable>
          </ScanTarget>
        </View>
      </View>
    </>
  );

  if (variant === "panel") {
    return (
      <View style={s.panel} accessibilityLabel={t("chatTitle", { tutor: tutor.name })}>
        {body}
      </View>
    );
  }

  return (
    <Modal visible transparent animationType={a11y?.reduceMotion ? "none" : "slide"} onRequestClose={onClose}><ScanModalScope>
      <KeyboardAvoidingView
        style={s.sheetWrap}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        testID="lesson-chat-keyboard-avoid"
      >
        {/* Tap-outside scrim. Deliberately NOT a scan target: it duplicates the
            header's ✕ (which is one), and a full-screen invisible target in the
            cycle would be a trap rather than an affordance. */}
        <Pressable
          style={{ flex: 1 }}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("a11y.closeChat")}
        />
        <View style={s.sheet} accessibilityViewIsModal onAccessibilityEscape={onClose} accessibilityLabel={t("chatTitle", { tutor: tutor.name })}>
          <View style={s.sheetHandle} />
          {body}
          {/* The Modal window occludes the app-root scan bar — host the
              Move/Select controls in here so switch users can operate the
              sheet (spec §10). Renders nothing while scanning is off. */}
          <ScanControlBar inline />
        </View>
      </KeyboardAvoidingView>
    </ScanModalScope></Modal>
  );
}

const s = StyleSheet.create({
  // Pad right panel — the design's 340px drawer. A definite min/max height
  // keeps the message log's `flex: 1` meaningful inside the tablet row (RN has
  // no viewport-anchored drawer: the lesson surface scrolls in the app
  // chrome's ScrollView, so the panel is a column, not an overlay).
  panel: {
    width: 340,
    // A 1116px Pad has room for the design's full 340; a 820px tablet does
    // not, so the panel yields rather than crushing the stage beside it.
    maxWidth: "45%",
    alignSelf: "flex-start",
    minHeight: 480,
    maxHeight: 720,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.lg,
    overflow: "hidden",
    ...shadow(8),
  },
  // Phone bottom sheet — 70% height, rounded top corners, scrim above.
  sheetWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,.35)" },
  sheet: {
    height: "70%",
    backgroundColor: C.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
    paddingTop: 10,
    ...shadow(14),
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: C.border,
    alignSelf: "center",
    marginBottom: 8,
  },

  header: { flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  headerTitle: { flex: 1, fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 15 },
  closeBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.75)", alignItems: "center", justifyContent: "center" },
  closeBtnText: { fontSize: 14, fontWeight: "800" },

  guardrail: { backgroundColor: C.successWashCool, borderBottomWidth: 1, borderBottomColor: C.successBorderTint, paddingHorizontal: 16, paddingVertical: 9 },
  guardrailText: { fontSize: 11.5, fontWeight: "800", color: C.successInkDeep },

  log: { flex: 1 },
  logContent: { padding: 14, gap: 8 },
  bubble: { maxWidth: "86%", borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9 },
  bubbleMe: { alignSelf: "flex-end", backgroundColor: C.primaryWash5, borderColor: C.primaryBorderLight, borderBottomRightRadius: 4 },
  bubbleTutor: { alignSelf: "flex-start", backgroundColor: C.slateSurface, borderColor: C.border, borderTopLeftRadius: 4 },
  bubbleText: { fontSize: 13.5, fontWeight: "600", color: C.ink2, lineHeight: 20 },

  composer: { borderTopWidth: 1, borderTopColor: C.divider, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 16, gap: 8 },
  // Composer targets sit on the 48px floor (spec §2 target sizes).
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.pill, paddingHorizontal: 12, minHeight: 48, justifyContent: "center" },
  chipText: { fontSize: 12, fontWeight: "800", color: C.primary },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  input: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    minHeight: 48,
    fontSize: 13.5,
    color: C.ink,
    fontFamily: FONT.body,
    backgroundColor: C.card,
  },
  sendBtn: { borderRadius: RADIUS.md, paddingHorizontal: 15, minHeight: 48, alignItems: "center", justifyContent: "center" },
  sendBtnText: { color: C.white, fontWeight: "800", fontSize: 13 },
  disabled: { opacity: 0.5 },
});
