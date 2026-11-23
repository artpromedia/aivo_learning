/**
 * Native React Native "Help me write" assistant for parent and teacher IEP editors.
 *
 * Parity with web `WritingAssistPanel`:
 *  - Suggestion-only (never submits, signs, consents, or approves).
 *  - Offers "Help me write", "Make this clearer", "Use this wording", "Edit",
 *    "Undo" (preserving nonempty prior text), and "Dismiss".
 *  - Enforces 44pt minimum touch targets, dynamic type scaling, screen-reader
 *    announcements, late-response protection, and strict learner/purpose isolation.
 */
import * as React from "react";
import { View, Pressable, StyleSheet, AccessibilityInfo } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import {
  newClientRequestId,
  requestWritingAssist,
  type WritingAssistMode,
  type WritingAssistPurpose,
  type WritingAssistResponseWire,
} from "@mobile/lib/api/iepCanonical";

export interface IepWritingAssistProps {
  learnerId: string;
  purpose: WritingAssistPurpose;
  recipientLabel: string;
  currentText: string;
  onApplyText: (nextText: string) => void;
  onFocusEditor?: () => void;
  sectionKey?: string;
  threadRequestId?: string;
  baseVersionId?: string | null;
  offline?: boolean;
  testIDPrefix?: string;
}

export function IepWritingAssist({
  learnerId,
  purpose,
  recipientLabel,
  currentText,
  onApplyText,
  onFocusEditor,
  sectionKey,
  threadRequestId,
  baseVersionId,
  offline = false,
  testIDPrefix = "mobile-writing-assist",
}: IepWritingAssistProps) {
  const t = useTranslations("iep.writingAssist");
  const [busyMode, setBusyMode] = React.useState<WritingAssistMode | null>(null);
  const [suggestion, setSuggestion] = React.useState<WritingAssistResponseWire | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [previousText, setPreviousText] = React.useState<string | null>(null);
  const [staleNotice, setStaleNotice] = React.useState(false);

  const scopeRef = React.useRef({ learnerId, purpose, sectionKey: sectionKey ?? "" });
  const reqSeqRef = React.useRef(0);
  const typingSeqRef = React.useRef(0);
  const lastTextRef = React.useRef(currentText);

  React.useEffect(() => {
    if (currentText !== lastTextRef.current) {
      lastTextRef.current = currentText;
      typingSeqRef.current += 1;
    }
  }, [currentText]);

  React.useEffect(() => {
    scopeRef.current = { learnerId, purpose, sectionKey: sectionKey ?? "" };
    reqSeqRef.current += 1;
    setBusyMode(null);
    setSuggestion(null);
    setError(null);
    setPreviousText(null);
    setStaleNotice(false);
  }, [learnerId, purpose, sectionKey, threadRequestId]);

  const runAssist = async (mode: WritingAssistMode) => {
    if (offline || busyMode) return;
    const seq = ++reqSeqRef.current;
    const startedTypingSeq = typingSeqRef.current;
    const snapLearner = learnerId;
    const snapPurpose = purpose;
    const snapSection = sectionKey ?? "";

    setBusyMode(mode);
    setError(null);
    setStaleNotice(false);

    const res = await requestWritingAssist(learnerId, {
      purpose,
      mode,
      currentText,
      sectionKey,
      threadRequestId,
      ...(baseVersionId ? { baseVersionId } : {}),
      requestId: newClientRequestId("wa"),
    });

    if (
      reqSeqRef.current !== seq ||
      scopeRef.current.learnerId !== snapLearner ||
      scopeRef.current.purpose !== snapPurpose ||
      scopeRef.current.sectionKey !== snapSection
    ) {
      return;
    }

    setBusyMode(null);
    if (res.status === "success" && res.data) {
      setSuggestion(res.data);
      if (typingSeqRef.current !== startedTypingSeq) setStaleNotice(true);
      AccessibilityInfo.announceForAccessibility(t("announceReady"));
    } else {
      setError(t("unavailableError"));
      AccessibilityInfo.announceForAccessibility(t("announceUnavailable"));
    }
  };

  const applySuggestion = (focusAfter: boolean) => {
    if (!suggestion) return;
    if (currentText.trim().length > 0 && previousText === null) {
      setPreviousText(currentText);
    }
    lastTextRef.current = suggestion.proposedWording;
    onApplyText(suggestion.proposedWording);
    setStaleNotice(false);
    AccessibilityInfo.announceForAccessibility(t("announceInserted"));
    if (focusAfter) onFocusEditor?.();
  };

  const undoReplace = () => {
    if (previousText === null) return;
    const restored = previousText;
    setPreviousText(null);
    lastTextRef.current = restored;
    onApplyText(restored);
    AccessibilityInfo.announceForAccessibility(t("announceRestored"));
  };

  return (
    <View style={s.box} testID={testIDPrefix}>
      <Text style={s.meta}>{t("recipientVisibility", { recipient: recipientLabel })}</Text>
      <View style={s.row}>
        <Pressable
          testID={`${testIDPrefix}-help-write`}
          accessibilityRole="button"
          accessibilityState={{ disabled: offline || busyMode !== null }}
          disabled={offline || busyMode !== null}
          onPress={() => void runAssist("help_write")}
          style={[s.btnOutline, (offline || busyMode !== null) && s.disabled]}
        >
          <Text style={s.btnOutlineText}>{busyMode === "help_write" ? t("drafting") : t("helpMeWrite")}</Text>
        </Pressable>
        {currentText.trim().length > 0 ? (
          <Pressable
            testID={`${testIDPrefix}-make-clearer`}
            accessibilityRole="button"
            accessibilityState={{ disabled: offline || busyMode !== null }}
            disabled={offline || busyMode !== null}
            onPress={() => void runAssist("make_clearer")}
            style={[s.btnOutline, (offline || busyMode !== null) && s.disabled]}
          >
            <Text style={s.btnOutlineText}>{busyMode === "make_clearer" ? t("refining") : t("makeClearer")}</Text>
          </Pressable>
        ) : null}
        {previousText !== null ? (
          <Pressable
            testID={`${testIDPrefix}-undo`}
            accessibilityRole="button"
            onPress={undoReplace}
            style={s.btnOutline}
          >
            <Text style={s.btnOutlineText}>{t("undo")}</Text>
          </Pressable>
        ) : null}
      </View>

      {offline ? <Text style={s.meta}>{t("offlineNotice")}</Text> : null}
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}

      {suggestion ? (
        <View style={s.card} testID={`${testIDPrefix}-suggestion`}>
          <View style={s.cardHeader}>
            <Text style={s.badge}>
              {suggestion.sourceKind === "starter"
                ? t("starterBadge")
                : suggestion.sourceKind === "evidence_grounded_starter"
                  ? t("evidenceStarterBadge")
                  : t("suggestedWordingBadge")}
            </Text>
            <Pressable
              testID={`${testIDPrefix}-dismiss`}
              accessibilityRole="button"
              onPress={() => setSuggestion(null)}
              style={s.dismissBtn}
            >
              <Text style={s.dismissText}>{t("dismiss")}</Text>
            </Pressable>
          </View>
          {staleNotice ? (
            <Text style={s.warn}>{t("staleNotice")}</Text>
          ) : null}
          <Text style={s.wording}>{suggestion.proposedWording}</Text>
          {suggestion.references.map((ref) => (
            <Text key={ref.id} style={s.refText}>
              {`${ref.label}${ref.date ? ` (${ref.date})` : ""} · ${ref.visibility} — ${ref.excerpt}`}
            </Text>
          ))}
          {suggestion.missingEvidence.length > 0 ? (
            <Text style={s.meta}>{t("missingEvidence", { details: suggestion.missingEvidence.join(" ") })}</Text>
          ) : null}
          <Text style={s.meta}>{suggestion.disclaimer}</Text>
          <View style={s.row}>
            <Pressable
              testID={`${testIDPrefix}-use`}
              accessibilityRole="button"
              onPress={() => applySuggestion(false)}
              style={s.btnPrimary}
            >
              <Text style={s.btnPrimaryText}>{t("useWording")}</Text>
            </Pressable>
            <Pressable
              testID={`${testIDPrefix}-edit`}
              accessibilityRole="button"
              onPress={() => applySuggestion(true)}
              style={s.btnOutline}
            >
              <Text style={s.btnOutlineText}>{t("edit")}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    marginTop: 8,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    gap: 8,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  meta: { fontFamily: FONT.body, fontSize: 12, color: C.muted, lineHeight: 18 },
  error: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.dangerInk, lineHeight: 18 },
  warn: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.warnInk, lineHeight: 18 },
  card: {
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    gap: 8,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  badge: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.ink },
  wording: { fontFamily: FONT.body, fontSize: 14, color: C.ink, lineHeight: 20 },
  refText: { fontFamily: FONT.body, fontSize: 12, color: C.muted, lineHeight: 17 },
  btnPrimary: {
    minHeight: TARGET.min,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    backgroundColor: C.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  btnPrimaryText: { fontFamily: FONT.bodyBold, fontSize: 13, color: "#FFFFFF" },
  btnOutline: {
    minHeight: TARGET.min,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    justifyContent: "center",
    alignItems: "center",
  },
  btnOutlineText: { fontFamily: FONT.bodyBold, fontSize: 13, color: C.ink },
  dismissBtn: { minHeight: TARGET.min, paddingHorizontal: 10, justifyContent: "center" },
  dismissText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.muted },
  disabled: { opacity: 0.55 },
});
