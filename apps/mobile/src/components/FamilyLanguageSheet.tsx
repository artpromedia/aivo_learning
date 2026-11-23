/**
 * The mobile family learning-language cascade (unified-i18n Wave 7, mission E).
 *
 * Offered ONLY to accounts whose language-preferences payload carries
 * `capabilities.canManageFamilyLanguage: true` (server-computed guardianship —
 * never inferred from a client role string). It drives the SAME cascade API the
 * web parity screens use: preview → review-what-changes → apply → undo window.
 *
 * The review step is the contract's honesty guarantee rendered natively: a
 * learner who carries their own language is listed as PRESERVED (a choice made
 * for one child is never silently overwritten), a partially-preserved learner
 * says so, and nothing is written until the guardian confirms.
 */
import * as React from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useLocale, useTranslations } from "@mobile/i18n";
import {
  applyFamilyCascade,
  previewFamilyCascade,
  undoFamilyCascade,
  LocaleApiError,
  type CascadePreview,
  type CascadeResult,
} from "@/lib/api/locale";
import { LOCALE_NATIVE_NAMES, isSupportedLocale, type SupportedLocale } from "@aivo/i18n-contract";
import { useLearnerNames } from "@mobile/useLearnerNames";

const TAP = 44;

const KNOWN_ERRORS = new Set([
  "LOCALE_UNSUPPORTED",
  "LOCALE_NOT_ENABLED_FOR_ORG",
  "LOCALE_NOT_CERTIFIED_FOR_SCOPE",
  "LOCKED_BY_ORG_POLICY",
  "LANGUAGE_PREFERENCE_FORBIDDEN",
  "LEARNER_NOT_IN_FAMILY",
  "CASCADE_UNDO_EXPIRED",
  "CASCADE_BATCH_NOT_FOUND",
  "CASCADE_ALREADY_UNDONE",
  "ORG_POLICY_INVALID",
  "NETWORK",
]);

type Phase = "loading" | "review" | "applying" | "success" | "undoing" | "undone";

export function FamilyLanguageSheet({
  visible,
  locale,
  onClose,
}: {
  visible: boolean;
  /** The language to cascade — the guardian's effective interface language. */
  locale: SupportedLocale;
  onClose: () => void;
}) {
  const t = useTranslations("language");
  const tc = useTranslations("common");
  const { nativeName } = useLocale();
  const [phase, setPhase] = React.useState<Phase>("loading");
  const [preview, setPreview] = React.useState<CascadePreview | null>(null);
  const [result, setResult] = React.useState<CascadeResult | null>(null);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);

  const localeLabel = nativeName(locale);
  const learnerIds = React.useMemo(
    () => (preview ? preview.learners.map((l) => l.learnerId) : []),
    [preview],
  );
  const nameOf = useLearnerNames(learnerIds);

  const codeOf = (err: unknown) =>
    err instanceof LocaleApiError && KNOWN_ERRORS.has(err.code) ? err.code : "UNKNOWN";

  const loadPreview = React.useCallback(async () => {
    setPhase("loading");
    setErrorCode(null);
    try {
      const p = await previewFamilyCascade(locale);
      setPreview(p);
      setPhase("review");
    } catch (err) {
      setErrorCode(codeOf(err));
      setPhase("review");
    }
  }, [locale]);

  React.useEffect(() => {
    if (!visible) return;
    setResult(null);
    void loadPreview();
  }, [visible, loadPreview]);

  const onApply = React.useCallback(async () => {
    setPhase("applying");
    setErrorCode(null);
    try {
      const r = await applyFamilyCascade(locale);
      setResult(r);
      setPhase("success");
    } catch (err) {
      setErrorCode(codeOf(err));
      setPhase("review");
    }
  }, [locale]);

  const onUndo = React.useCallback(async () => {
    if (!result) return;
    setPhase("undoing");
    setErrorCode(null);
    try {
      await undoFamilyCascade(result.batchId, result.undoToken);
      setPhase("undone");
    } catch (err) {
      setErrorCode(codeOf(err));
      setPhase("success");
    }
  }, [result]);

  /** A preserved learner keeps THEIR value — show it when the preview names one. */
  const preservedLabel = (values: Partial<Record<string, SupportedLocale>>): string => {
    const first = Object.values(values).find((v) => isSupportedLocale(v));
    return first ? LOCALE_NATIVE_NAMES[first] : localeLabel;
  };

  if (!visible) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Pressable style={s.backdropTouch} onPress={onClose} accessible={false} />
        <View style={s.sheet} testID="family-language-sheet">
          <Text style={s.title} accessibilityRole="header">
            {t("family.title")}
          </Text>

          {phase === "loading" ? (
            <View style={s.loadingRow}>
              <ActivityIndicator color={C.primary} />
              <Text style={s.body}>{t("switcher.applying")}</Text>
            </View>
          ) : null}

          {phase === "review" || phase === "applying" ? (
            <>
              <Text style={s.body}>
                {t("cascade.reviewBody", {
                  locale: localeLabel,
                  count: preview?.learners.length ?? 0,
                })}
              </Text>
              <ScrollView style={s.list}>
                {(preview?.learners ?? []).map((learner) => (
                  <View key={learner.learnerId} style={s.learnerRow}>
                    <Text style={s.learnerName}>
                      {learner.displayName ?? nameOf(learner.learnerId) ?? tc("nameUnavailable")}
                    </Text>
                    <Text style={s.learnerOutcome}>
                      {learner.outcome === "will_change"
                        ? t("cascade.reviewWillChange", { locale: localeLabel })
                        : learner.outcome === "preserved"
                          ? t("cascade.reviewPreserved", {
                              locale: preservedLabel(learner.preservedValues),
                            })
                          : t("cascade.reviewPartial")}
                    </Text>
                    {learner.outcome !== "will_change" ? (
                      <Text style={s.learnerDetail}>{t("cascade.reviewPreservedDetail")}</Text>
                    ) : null}
                  </View>
                ))}
              </ScrollView>
              {preview ? (
                <Text style={s.summary}>
                  {t("cascade.reviewSummary", {
                    willChange: preview.counts.willChange + preview.counts.partiallyPreserved,
                    preserved: preview.counts.preserved,
                  })}
                </Text>
              ) : null}
              <Text style={s.reassure}>{t("cascade.offerReassure")}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ busy: phase === "applying", disabled: !preview }}
                disabled={phase === "applying" || !preview}
                onPress={() => void onApply()}
                style={[s.primary, (phase === "applying" || !preview) && s.dim]}
                testID="family-cascade-apply"
              >
                {phase === "applying" ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={s.primaryText}>{t("cascade.reviewApply")}</Text>
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={onClose}
                style={s.secondary}
                testID="family-cascade-back"
              >
                <Text style={s.secondaryText}>{t("cascade.reviewBack")}</Text>
              </Pressable>
            </>
          ) : null}

          {phase === "success" || phase === "undoing" ? (
            <>
              {/* ONE polite announcement for the completed cascade — in the
                  (already-active) language it was applied in. */}
              <Text style={s.successTitle} accessibilityLiveRegion="polite">
                {t("cascade.announceApplied", {
                  locale: localeLabel,
                  updated: result?.counts.updated ?? 0,
                  preserved: result?.counts.preserved ?? 0,
                })}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ busy: phase === "undoing" }}
                disabled={phase === "undoing"}
                onPress={() => void onUndo()}
                style={[s.secondary, phase === "undoing" && s.dim]}
                testID="family-cascade-undo"
              >
                <Text style={s.secondaryText}>{t("cascade.successUndo")}</Text>
              </Pressable>
              <Text style={s.reassure}>{t("cascade.successUndoHelp")}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={onClose}
                style={s.primary}
                testID="family-cascade-done"
              >
                <Text style={s.primaryText}>{t("cascade.successDone")}</Text>
              </Pressable>
            </>
          ) : null}

          {phase === "undone" ? (
            <>
              <Text style={s.successTitle} accessibilityLiveRegion="polite">
                {t("cascade.announceUndone")}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={onClose}
                style={s.primary}
                testID="family-cascade-done"
              >
                <Text style={s.primaryText}>{t("cascade.successDone")}</Text>
              </Pressable>
            </>
          ) : null}

          {errorCode ? (
            <View style={s.errorBox} accessibilityLiveRegion="assertive">
              <Text style={s.errorText}>{t(`error.${errorCode}`, { locale: localeLabel })}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void (result ? onUndo() : preview ? onApply() : loadPreview())}
                style={s.retry}
              >
                <Text style={s.retryText}>{t("error.retry")}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(20,16,40,0.45)", justifyContent: "flex-end" },
  backdropTouch: { flex: 1 },
  sheet: {
    backgroundColor: C.card,
    borderTopStartRadius: 22,
    borderTopEndRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 24,
    maxHeight: "85%",
  },
  title: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.ink },
  body: { fontSize: 13.5, color: C.slateMuted, marginTop: 6, lineHeight: 19 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 16 },
  list: { marginTop: 10, maxHeight: 260 },
  learnerRow: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 8,
  },
  learnerName: { fontWeight: "800", fontSize: 14.5, color: C.ink },
  learnerOutcome: { fontSize: 12.5, fontWeight: "700", color: C.primary, marginTop: 2 },
  learnerDetail: { fontSize: 12, color: C.muted, marginTop: 2, lineHeight: 16 },
  summary: { fontSize: 12.5, fontWeight: "700", color: C.ink, marginTop: 8 },
  reassure: { fontSize: 12, color: C.muted, marginTop: 6 },
  successTitle: { fontSize: 14.5, fontWeight: "800", color: C.successInk, marginTop: 8, lineHeight: 20 },
  primary: {
    minHeight: TAP,
    marginTop: 12,
    borderRadius: RADIUS.pill,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  primaryText: { color: C.white, fontWeight: "800", fontSize: 14.5 },
  secondary: {
    minHeight: TAP,
    marginTop: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  secondaryText: { color: C.ink, fontWeight: "800", fontSize: 14.5 },
  dim: { opacity: 0.7 },
  errorBox: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: C.dangerBorder,
    backgroundColor: C.dangerWash,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  errorText: { fontSize: 13, color: C.dangerInk, lineHeight: 18 },
  retry: { minHeight: TAP, justifyContent: "center", marginTop: 4 },
  retryText: { fontWeight: "800", fontSize: 13.5, color: C.dangerInk },
});

export default FamilyLanguageSheet;
