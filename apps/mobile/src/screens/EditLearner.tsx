import * as React from "react";
import { View, Text, TextInput, StyleSheet } from "react-native";
import { C, FONT, TARGET, useSizeClass } from "@mobile/theme";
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
import { MobileButton, MobileCard, MobileField } from "@mobile/components/mobile-foundation";
import { ParentPressable as Pressable, ParentPage, ParentResultPanel, resultState } from "@mobile/components/mobile-parent";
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
  const sizeClass = useSizeClass();
  const wide = tablet ?? sizeClass !== "compact";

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
      <ParentPage title={t("title")}>
        <RecoveryCard
          kind="not-found"
          title={tState("emptyTitle")}
          body={tState("permBody")}
          actions={[{ label: tActions("back"), onPress: () => { if (!goBack()) navigate("learners"); } }]}
        />
      </ParentPage>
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

  const state = resultState(learner, { isEmpty: (data) => !data });
  const resultPanelKind = state.kind;
  return (
    <View style={[{ width: "100%" }, wide && { maxWidth: 560 }]}>
      <ParentPage title={t("title")} subtitle={t("subtitle")} connection={state.connection}>
        {resultPanelKind ? (
          <ParentResultPanel
            kind={resultPanelKind}
            title={resultPanelKind === "empty" ? tState("emptyTitle") : undefined}
            reason={resultPanelKind === "empty" ? tState("permBody") : undefined}
            onRetry={state.onRetry}
          />
        ) : learner.status === "success" && learner.data ? (
          <MobileCard>
            <MobileField
              ref={nameInput}
              label={t("nameLabel")}
              value={name}
              onChangeText={setName}
              onBlur={() => setTouched(true)}
              editable={!busy}
              accessibilityLabel={t("nameLabel")}
              accessibilityLabelledBy="edit-name-label"
              error={nameError ? t("nameRequired") : undefined}
            />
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
                <Text style={s.errorText}>{errorText(failure, tErrors, t("error"))}</Text>
                {supportRef(failure) ? (
                  <Text style={s.errorRef}>{tErrors("supportRef", { ref: supportRef(failure)! })}</Text>
                ) : null}
                {isRetryable(failure) ? (
                  <Pressable onPress={save} accessibilityRole="button" style={s.errorRetry} testID="edit-learner-retry">
                    <Text style={s.errorRetryText}>{tState("retry")}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <MobileButton label={busy ? t("saving") : t("save")} onPress={save} loading={busy} disabled={busy} />
          </MobileCard>
        ) : null}
      </ParentPage>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading,  fontSize: 18, color: C.ink },
  sub: { fontSize: 14, color: C.muted, marginTop: 2, marginBottom: 16, fontFamily: FONT.adultRegular },
  label: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.ink, marginBottom: 8 },
  input: { borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 14, height: 50, fontSize: 14, color: C.ink, fontFamily: FONT.adultRegular },
  gradeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  gradeBtn: { flexGrow: 1, flexBasis: "45%", borderWidth: 1.5, borderColor: C.border, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingVertical: 12, backgroundColor: C.card },
  gradeBtnOn: { borderColor: C.actionBg, backgroundColor: C.actionBg },
  gradeText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink2 },
  gradeTextOn: { color: C.actionFg, fontFamily: FONT.adultExtraBold },
  errorBox: { backgroundColor: C.dangerWashWarm, borderWidth: 1, borderColor: C.dangerBorderWarm, borderRadius: 8, padding: 12, marginTop: 14 },
  errorText: { color: C.dangerInkDeep, fontFamily: FONT.adultBold, fontSize: 12 },
  errorRef: { color: C.dangerInkDeep, fontFamily: FONT.adultBold, fontSize: 12, marginTop: 6, opacity: 0.85 },
  errorRetry: { marginTop: 10, minHeight: TARGET.min, justifyContent: "center" },
  errorRetryText: { color: C.dangerInkDeep, fontFamily: FONT.adultExtraBold, fontSize: 12, textDecorationLine: "underline" },
  saveBtn: { flexDirection: "row", gap: 8, backgroundColor: C.actionBg, borderRadius: 8, minHeight: 50, alignItems: "center", justifyContent: "center", marginTop: 18 },
  saveText: { color: C.actionFg, fontFamily: FONT.adultExtraBold, fontSize: 14 },
});
