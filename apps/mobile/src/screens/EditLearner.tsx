import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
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
import { DobGradeNative, EMPTY_DOB, type SuggestionPlace } from "@mobile/components/onboarding/DobGradeNative";
import { readDob, type DobFields, type DobProblem } from "@/lib/onboarding/dob";
import { dobProblemOf } from "@/lib/onboarding/dob-errors";
import { LEARNER_NAME_MAX_LENGTH } from "@/lib/onboarding/learner-name";
import { enrolledGradeLevel, exactGradeOf, type ExactGrade } from "@/lib/onboarding/exact-grade";

/**
 * Native learner edit form (web /parent/learners/[learnerId]/edit parity,
 * P-05). The SAME contract as the web page: prefill from api.getLearner,
 * save through api.updateLearner({ name, gradeLevel, dateOfBirth }) — success is the
 * server's 200, never assumed. Unsaved edits arm the shared nav guard, so
 * hardware Back asks before discarding.
 */
export function EditLearner({ tablet }: { tablet?: boolean }) {
  const { detail, goBack, canGoBack, navigate, setDetail } = useApp();
  const intent = useRouteIntent("learner-edit");
  const t = useTranslations("parent.learnerProfile.edit");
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
  const [grade, setGrade] = React.useState<ExactGrade | null>(null);
  const [dob, setDob] = React.useState<DobFields>(EMPTY_DOB);
  const [serverDobProblem, setServerDobProblem] = React.useState<DobProblem | null>(null);
  const context = useData(() => api.getParentOnboardingContext(), [], undefined);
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
      setGrade(exactGradeOf(learner.data.gradeLevel ?? learner.data.gradeBand) || null);
      setSeeded(true);
    }
  }, [seeded, learner.status, learner.data]);

  const savedName = learner.data?.firstName ?? "";
  const savedGrade = exactGradeOf(learner.data?.gradeLevel ?? learner.data?.gradeBand);
  const dobState = readDob(dob);
  const dirty = seeded && !busy && (name.trim() !== savedName || (grade ?? "") !== savedGrade || dobState.kind !== "empty");
  const row = context.status === "success" ? context.data?.learners?.find((l) => l.id === learnerId) : undefined;
  const place: SuggestionPlace = row?.zip ? { zipCode: row.zip } : row?.country ? { country: row.country } : {};
  // What is on file, for the picker (same rule as the web page): a new date
  // of birth moves the grade to the one that date suggests, except when the
  // grade on file is one the parent chose (`parent_override` or
  // `parent_selected`, O29), which stays until they ask for the suggestion.
  //
  // Whether the parent chose it is taken ONLY from what identity-svc answered
  // on the onboarding-context request (`canonicalGradeSources`). A context
  // row and the learner record can hold the source of an earlier save, and
  // the family-svc detail read carries none. `undefined` is "not known": the
  // context is still loading, could not be read, or identity-svc did not
  // answer for this learner. A grade that may be an override is kept like
  // one, so the suggestion is then offered and never applied.
  const gradeSourceOnFile = context.status === "success" ? context.data?.canonicalGradeSources?.[learnerId] : undefined;
  const keepGradeOnFile =
    gradeSourceOnFile === undefined || gradeSourceOnFile === "parent_override" || gradeSourceOnFile === "parent_selected";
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

  const hasName = name.trim().length > 0;
  const canSubmit = hasName && !!grade && (dobState.kind === "empty" || dobState.kind === "ok") && !serverDobProblem;
  const nameError = touched && !hasName;

  const save = async () => {
    setTouched(true);
    if (!canSubmit || busy || !grade) return;
    setBusy(true);
    setFailure(null);
    const res = await api.updateLearner(learnerId, {
      name: name.trim(),
      gradeLevel: enrolledGradeLevel(grade),
      ...(dobState.kind === "ok" ? { dateOfBirth: dobState.dateOfBirth } : {}),
    });
    if (res.status === "success") {
      // O30 (web child-settings parity): the save landed in identity-svc; ask
      // for the one read-back that brings the guardian's stored row up to
      // date, so the profile header shown next has the saved grade, age and
      // name. Fail-soft: the save has landed whatever this answers.
      try {
        await api.readBackLearnerAfterSave(learnerId);
      } catch {
        // The header then shows the row as stored until the next roster read.
      }
    }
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
    const problem = dobProblemOf(res.error);
    if (problem) {
      setServerDobProblem(problem);
      return;
    }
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
              maxLength={LEARNER_NAME_MAX_LENGTH}
              onBlur={() => setTouched(true)}
              editable={!busy}
              accessibilityLabel={t("nameLabel")}
              accessibilityLabelledBy="edit-name-label"
              error={nameError ? t("nameRequired") : undefined}
            />
            <Text style={[s.sub, { marginTop: 16, marginBottom: 0 }]}>{t(learner.data.needsDateOfBirth ? "dobMissing" : "dobKeep")}</Text>
            <DobGradeNative
              who={name.trim() || learner.data.firstName}
              dob={dob}
              onDob={(next) => { setDob(next); setServerDobProblem(null); }}
              grade={grade}
              onGrade={setGrade}
              place={place}
              serverDobProblem={serverDobProblem}
              initialMode="changing"
              followDobSuggestion
              gradeOnFile={savedGrade || null}
              keepGradeOnFile={keepGradeOnFile}
            />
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
            <MobileButton label={busy ? t("saving") : t("save")} onPress={save} loading={busy} disabled={busy || !canSubmit} />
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
  errorBox: { backgroundColor: C.dangerWashWarm, borderWidth: 1, borderColor: C.dangerBorderWarm, borderRadius: 8, padding: 12, marginTop: 14 },
  errorText: { color: C.dangerInkDeep, fontFamily: FONT.adultBold, fontSize: 12 },
  errorRef: { color: C.dangerInkDeep, fontFamily: FONT.adultBold, fontSize: 12, marginTop: 6, opacity: 0.85 },
  errorRetry: { marginTop: 10, minHeight: TARGET.min, justifyContent: "center" },
  errorRetryText: { color: C.dangerInkDeep, fontFamily: FONT.adultExtraBold, fontSize: 12, textDecorationLine: "underline" },
  saveBtn: { flexDirection: "row", gap: 8, backgroundColor: C.actionBg, borderRadius: 8, minHeight: 50, alignItems: "center", justifyContent: "center", marginTop: 18 },
  saveText: { color: C.actionFg, fontFamily: FONT.adultExtraBold, fontSize: 14 },
});
