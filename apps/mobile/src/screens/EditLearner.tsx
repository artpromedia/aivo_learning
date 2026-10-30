import * as React from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet } from "react-native";
import { C, FONT, RADIUS, TARGET, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import {
  errorText,
  invalidFields,
  isRetryable,
  supportRef,
  type ResultError,
} from "@/lib/errors/presentation";
import { DataState, FieldError } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";

const GRADES = ["preK", "k2", "g35", "g68", "g912"] as const;

/**
 * Native learner edit form (web /parent/learners/[learnerId]/edit parity,
 * P-05). The SAME contract as the web page: prefill from api.getLearner,
 * save through api.updateLearner({ name, gradeLevel }) — success is the
 * server's 200, never assumed. Unsaved edits arm the shared nav guard, so
 * hardware Back asks before discarding.
 */
export function EditLearner({ tablet }: { tablet?: boolean }) {
  const { detail, goBack, canGoBack, navigate, setDetail } = useApp();
  const intent = useRouteIntent("learner-edit");
  const t = useTranslations("parent.learnerProfile.edit");
  const ta = useTranslations("onboarding.addLearner"); // reuse the grade-band labels
  const tActions = useTranslations("mobile.actions");
  const tState = useTranslations("mobile.states");
  const tErrors = useTranslations("errors");

  // The learner comes from the route intent (deep link) or the tapped roster
  // row (detail). Never "the first learner" — a missing id is a recovery
  // state, not an invitation to guess.
  const learnerId = intent?.params.learnerId ?? detail?.id ?? "";

  const learner = useData<Learner | undefined>(
    () => (learnerId ? api.getLearner(learnerId) : Promise.resolve({ status: "success" as const, data: undefined })),
    [learnerId],
    undefined,
  );

  const [name, setName] = React.useState("");
  const [grade, setGrade] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  // The FAILURE, not a pre-rendered string: the screen decides how to present
  // it, so the message, the support reference and which field to mark all come
  // from the same structured source.
  const [failure, setFailure] = React.useState<ResultError | null>(null);
  const [seeded, setSeeded] = React.useState(false);
  const nameInput = React.useRef<TextInput>(null);

  // Prefill once from the loaded record (same seeding rule as web).
  React.useEffect(() => {
    if (!seeded && learner.status === "success" && learner.data) {
      setName(learner.data.firstName ?? "");
      const band = (learner.data.gradeBand ?? "") as string;
      setGrade((GRADES as readonly string[]).includes(band) ? band : "");
      setSeeded(true);
    }
  }, [seeded, learner.status, learner.data]);

  const savedName = learner.data?.firstName ?? "";
  const savedGrade = (learner.data?.gradeBand ?? "") as string;
  const dirty = seeded && !busy && (name.trim() !== savedName || (grade || "") !== ((GRADES as readonly string[]).includes(savedGrade) ? savedGrade : ""));
  useUnsavedChanges("learner-edit", dirty, tActions("discardBody"));

  if (!learnerId) {
    return (
      <RecoveryCard
        kind="not-found"
        title={tState("emptyTitle")}
        body={tState("permBody")}
        actions={[{ label: tActions("back"), onPress: () => { if (!goBack()) navigate("learners"); } }]}
      />
    );
  }

  const canSubmit = name.trim().length > 0;
  const nameError = touched && !canSubmit;

  const save = async () => {
    setTouched(true);
    if (!canSubmit || busy) return;
    setBusy(true);
    setFailure(null);
    const res = await api.updateLearner(learnerId, { name: name.trim(), gradeLevel: grade || undefined });
    setBusy(false);
    if (res.status === "success") {
      // Server-confirmed: reflect the new name in the nav context, then leave.
      setDetail({ kind: "learner", id: learnerId, title: name.trim() });
      if (canGoBack) goBack();
      else navigate("learner-detail", { detail: { kind: "learner", id: learnerId, title: name.trim() } });
      return;
    }
    // A failed save stays a failed save: the form keeps the typed values, the
    // banner explains what happened in the reader's language, and the offending
    // field is focused. The server's own `error.message` is never shown — it is
    // English engineer-facing text, and it used to take precedence over the
    // localized copy this screen already had.
    setFailure(res.error ?? null);
    if (invalidFields(res.error, ["name", "firstName"]).length > 0) nameInput.current?.focus();
  };

  return (
    <View style={tablet ? { maxWidth: 560 } : undefined}>
      <DataState<Learner | undefined> r={learner} isEmpty={(d) => !d}>
        {() => (
          <Card>
            <Text style={s.title} accessibilityRole="header">{t("title")}</Text>
            <Text style={s.sub}>{t("subtitle")}</Text>

            <Text style={s.label} nativeID="edit-name-label">{t("nameLabel")}</Text>
            <TextInput
              ref={nameInput}
              value={name}
              onChangeText={setName}
              onBlur={() => setTouched(true)}
              editable={!busy}
              accessibilityLabel={t("nameLabel")}
              accessibilityLabelledBy="edit-name-label"
              style={[s.input, nameError && { borderColor: C.dangerAccent }]}
            />
            {nameError ? <FieldError>{t("nameRequired")}</FieldError> : null}

            <Text style={[s.label, { marginTop: 16 }]}>{t("gradeLabel")}</Text>
            <View style={s.gradeGrid}>
              {GRADES.map((g) => (
                <Pressable
                  key={g}
                  onPress={() => setGrade(g)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityState={{ selected: grade === g }}
                  accessibilityLabel={ta(`grades.${g}`)}
                  style={[s.gradeBtn, grade === g && s.gradeBtnOn, { minHeight: TARGET.min }]}
                >
                  <Text style={[s.gradeText, grade === g && s.gradeTextOn]}>{ta(`grades.${g}`)}</Text>
                </Pressable>
              ))}
            </View>

            {failure ? (
              <View accessibilityLiveRegion="assertive" style={s.errorBox} testID="edit-learner-error">
                <Text style={s.errorText}>
                  {errorText(failure, tErrors, t("error"))}
                </Text>
                {supportRef(failure) ? (
                  // An opaque correlation id the service actually returned —
                  // useful to support, so it is kept, but as a labelled
                  // reference rather than as the explanation.
                  <Text style={s.errorRef}>
                    {tErrors("supportRef", { ref: supportRef(failure)! })}
                  </Text>
                ) : null}
                {isRetryable(failure) ? (
                  <Pressable
                    onPress={save}
                    accessibilityRole="button"
                    style={s.errorRetry}
                    testID="edit-learner-retry"
                  >
                    <Text style={s.errorRetryText}>{tState("retry")}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            <Pressable
              onPress={save}
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              style={[s.saveBtn, busy && { opacity: 0.7 }]}
            >
              {busy ? <ActivityIndicator color="#fff" /> : null}
              <Text style={s.saveText}>{busy ? t("saving") : t("save")}</Text>
            </Pressable>
          </Card>
        )}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 20, color: C.ink },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 2, marginBottom: 16, fontFamily: FONT.adultRegular },
  label: { fontWeight: "800", fontSize: 13, color: C.ink, marginBottom: 8 },
  input: { borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.ink, fontFamily: FONT.adultRegular },
  gradeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  gradeBtn: { flexGrow: 1, flexBasis: "45%", borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center", paddingVertical: 12, backgroundColor: C.card },
  gradeBtnOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  gradeText: { fontWeight: "700", fontSize: 13.5, color: C.ink2 },
  gradeTextOn: { color: C.primary, fontWeight: "800" },
  errorBox: { backgroundColor: C.dangerWashWarm, borderWidth: 1, borderColor: C.dangerBorderWarm, borderRadius: RADIUS.md, padding: 12, marginTop: 14 },
  errorText: { color: C.dangerInkDeep, fontWeight: "700", fontSize: 13 },
  errorRef: { color: C.dangerInkDeep, fontWeight: "600", fontSize: 11.5, marginTop: 6, opacity: 0.85 },
  errorRetry: { marginTop: 10, minHeight: TARGET.min, justifyContent: "center" },
  errorRetryText: { color: C.dangerInkDeep, fontWeight: "800", fontSize: 13, textDecorationLine: "underline" },
  saveBtn: { flexDirection: "row", gap: 8, backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: 50, alignItems: "center", justifyContent: "center", marginTop: 18, ...shadow(4) },
  saveText: { color: C.white, fontWeight: "800", fontSize: 15 },
});
