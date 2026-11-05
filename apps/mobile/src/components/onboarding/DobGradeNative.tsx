import * as React from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useLocale, useTranslations } from "@mobile/i18n";
import { api } from "@mobile/shared";
import type { LearnerGradeSuggestion } from "@/lib/api";
import { EXACT_GRADES, type ExactGrade } from "@/lib/onboarding/exact-grade";
import {
  dobFieldOrder,
  dobMonthNames,
  isFarFromSuggestion,
  readDob,
  suggestionChoices,
  type DobFields,
  type DobPart,
  type DobProblem,
} from "@/lib/onboarding/dob";

export type SuggestionPlace = { zipCode?: string; country?: string } | null;

type Suggestion =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: LearnerGradeSuggestion }
  | { status: "failed" };

export const EMPTY_DOB: DobFields = { day: "", month: "", year: "" };

/**
 * Mobile twin of the web DobGradeFields: day, month name and year in the
 * locale's order, then the server's grade suggestion with Confirm / Change.
 */
export function DobGradeNative({
  who,
  dob,
  onDob,
  grade,
  onGrade,
  place,
  serverDobProblem,
  initialMode = "suggested",
}: {
  who: string;
  dob: DobFields;
  onDob: (next: DobFields) => void;
  grade: ExactGrade | null;
  onGrade: (g: ExactGrade | null) => void;
  place: SuggestionPlace;
  serverDobProblem?: DobProblem | null;
  initialMode?: "suggested" | "changing";
}) {
  const tal = useTranslations("onboarding.addLearner");
  const { locale } = useLocale();
  const order = React.useMemo(() => dobFieldOrder(locale), [locale]);
  const months = React.useMemo(() => dobMonthNames(locale), [locale]);
  // Uncontrolled text fields with a stable defaultValue: a state-bound value
  // makes iOS reorder typed digits (see .maestro/helpers/type-verified.yaml).
  const initialDob = React.useRef(dob);
  const initialDay = initialDob.current.day;
  const initialYear = initialDob.current.year;
  const dobRef = React.useRef(dob);
  dobRef.current = dob;
  const [monthOpen, setMonthOpen] = React.useState(false);
  const [mode, setMode] = React.useState<"suggested" | "changing">(initialMode);
  const [suggestion, setSuggestion] = React.useState<Suggestion>({ status: "idle" });
  const state = readDob(dob);
  const dateOfBirth = state.kind === "ok" ? state.dateOfBirth : null;
  const key = dateOfBirth && place ? `${dateOfBirth}|${place.zipCode ?? ""}|${place.country ?? ""}` : null;
  const modeRef = React.useRef(mode);
  modeRef.current = mode;
  const onGradeRef = React.useRef(onGrade);
  onGradeRef.current = onGrade;

  React.useEffect(() => {
    if (!key || !dateOfBirth) {
      setSuggestion({ status: "idle" });
      return;
    }
    if (modeRef.current === "suggested") onGradeRef.current(null);
    let live = true;
    setSuggestion({ status: "loading" });
    const timer = setTimeout(() => {
      void api
        .suggestLearnerGrade({
          dateOfBirth,
          ...(place?.zipCode ? { zipCode: place.zipCode } : {}),
          ...(place?.country ? { country: place.country } : {}),
        })
        .then((res) => {
          if (live) setSuggestion(res.status === "success" && res.data ? { status: "ready", data: res.data } : { status: "failed" });
        })
        .catch(() => live && setSuggestion({ status: "failed" }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // `place` is folded into `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const gradeLabel = (g: string) => (g === "PreK" ? tal("gradePreK") : g === "K" ? tal("gradeK") : tal("gradeNumber", { grade: g }));
  const problem: DobProblem | null = state.kind === "invalid" ? state.detail : (serverDobProblem ?? null);
  const dobMessage = problem
    ? problem === "too_young" ? tal("dobTooYoung") : problem === "too_old" ? tal("dobTooOld") : tal("dobInvalid")
    : null;
  const ready = suggestion.status === "ready" ? suggestion.data : null;
  const choices = ready ? suggestionChoices(ready) : [];
  const nearCutoff = ready?.confidence === "near_cutoff" && choices.length > 1;
  const showGrid = mode === "changing" || suggestion.status === "failed";

  const field = (part: DobPart) => {
    const label = tal(part === "day" ? "dobDay" : part === "month" ? "dobMonth" : "dobYear");
    if (part === "month") {
      const monthName = dob.month ? months[Number(dob.month) - 1] : tal("dobMonthPlaceholder");
      return (
        <View key={part} style={{ flex: 1.6 }}>
          <Text style={st.small}>{label}</Text>
          <Pressable
            testID="onboarding-dob-month"
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${monthName}`}
            accessibilityState={{ expanded: monthOpen }}
            onPress={() => setMonthOpen((v) => !v)}
            style={[st.input, problem && st.inputBad, { justifyContent: "center" }]}
          >
            <Text style={[st.inputText, !dob.month && { color: C.muted }]} numberOfLines={1}>{monthName}</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View key={part} style={{ flex: part === "year" ? 1.2 : 1 }}>
        <Text style={st.small}>{label}</Text>
        {part === "day" ? (
          <TextInput
            testID="onboarding-dob-day"
            defaultValue={initialDay}
            maxLength={2}
            autoComplete="birthdate-day"
            placeholder={tal("dobDayPlaceholder")}
            accessibilityLabel={label}
            onChangeText={(v) => onDob({ ...dobRef.current, [part]: v.replace(/\D/g, "") })}
            keyboardType="number-pad"
            placeholderTextColor={C.muted}
            style={[st.input, problem && st.inputBad]}
          />
        ) : (
          <TextInput
            testID="onboarding-dob-year"
            defaultValue={initialYear}
            maxLength={4}
            autoComplete="birthdate-year"
            placeholder={tal("dobYearPlaceholder")}
            accessibilityLabel={label}
            onChangeText={(v) => onDob({ ...dobRef.current, [part]: v.replace(/\D/g, "") })}
            keyboardType="number-pad"
            placeholderTextColor={C.muted}
            style={[st.input, problem && st.inputBad]}
          />
        )}
      </View>
    );
  };

  const chip = (g: ExactGrade, testID: string, label = gradeLabel(g)) => (
    <Pressable
      key={g}
      testID={testID}
      onPress={() => onGrade(g)}
      accessibilityRole="radio"
      accessibilityState={{ selected: grade === g, checked: grade === g }}
      aria-checked={grade === g}
      accessibilityLabel={label}
      style={[st.chip, grade === g && st.chipOn]}
    >
      <Text style={[st.chipText, grade === g && { color: C.primary }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View>
      <Text style={st.label}>{tal("dobLabel")}</Text>
      <View style={st.row}>{order.map(field)}</View>
      {monthOpen ? (
        <View style={st.wrap} accessibilityRole="radiogroup" accessibilityLabel={tal("dobMonth")}>
          {months.map((m, i) => {
            const on = dob.month === String(i + 1);
            return (
              <Pressable
                key={m}
                testID={`onboarding-dob-month-${i + 1}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, checked: on }}
                aria-checked={on}
                onPress={() => {
                  onDob({ ...dobRef.current, month: String(i + 1) });
                  setMonthOpen(false);
                }}
                style={[st.chip, on && st.chipOn]}
              >
                <Text style={[st.chipText, on && { color: C.primary }]}>{m}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {dobMessage ? <Text testID="onboarding-dob-error" accessibilityLiveRegion="polite" style={st.error}>{dobMessage}</Text> : null}
      <Text style={st.sub}>{tal("dobWhy")}</Text>

      <Text style={st.label}>{tal("exactGrade")}</Text>
      {!showGrid && suggestion.status === "idle" ? <Text testID="onboarding-grade-after-dob" style={st.sub}>{tal("gradeAfterDob")}</Text> : null}
      {!showGrid && suggestion.status === "loading" ? <Text accessibilityLiveRegion="polite" style={st.sub}>{tal("gradeSuggestionLoading")}</Text> : null}
      {suggestion.status === "failed" ? <Text accessibilityLiveRegion="polite" style={st.sub}>{tal("gradeSuggestionFailed", { name: who })}</Text> : null}

      {ready && !showGrid ? (
        <View testID="onboarding-grade-suggestion" style={st.card}>
          <Text accessibilityLiveRegion="polite" style={st.cardText}>
            {nearCutoff
              ? tal("gradeNearCutoff", { name: who })
              : tal("gradeSuggestion", { name: who, grade: gradeLabel(ready.suggestedGrade), schoolYear: ready.schoolYear })}
          </Text>
          {ready.reason === "too_young" ? <Text style={st.sub}>{tal("gradeTooYoungNote", { name: who })}</Text> : null}
          {ready.reason === "past_grade_12" ? <Text style={st.sub}>{tal("gradePastTwelveNote", { name: who })}</Text> : null}
          {ready.confidence === "default_rule" || ready.cutoff.districtMayVary ? (
            <Text testID="onboarding-grade-check-note" style={st.sub}>{tal("gradeCheckNote")}</Text>
          ) : null}
          {nearCutoff ? (
            <View style={st.wrap} accessibilityRole="radiogroup">{choices.map((g) => chip(g, `onboarding-suggested-grade-${g}`))}</View>
          ) : (
            <Pressable
              testID="onboarding-grade-confirm"
              onPress={() => onGrade(ready.suggestedGrade as ExactGrade)}
              accessibilityRole="radio"
              accessibilityState={{ selected: grade === ready.suggestedGrade, checked: grade === ready.suggestedGrade }}
              aria-checked={grade === ready.suggestedGrade}
              accessibilityLabel={`${tal("gradeConfirm")}: ${gradeLabel(ready.suggestedGrade)}`}
              style={[st.chip, { marginTop: 10 }, grade === ready.suggestedGrade && st.chipOn]}
            >
              <Text style={[st.chipText, grade === ready.suggestedGrade && { color: C.primary }]}>{tal("gradeConfirm")}</Text>
            </Pressable>
          )}
          <Pressable testID="onboarding-grade-change" accessibilityRole="button" onPress={() => setMode("changing")} style={st.link}>
            <Text style={st.linkText}>{tal("gradeChange")}</Text>
          </Pressable>
        </View>
      ) : null}

      {showGrid ? (
        <>
          <Text style={st.sub}>{tal("exactGradeHelp")}</Text>
          <View style={st.wrap} accessibilityRole="radiogroup">{EXACT_GRADES.map((g) => chip(g, `onboarding-grade-${g}`))}</View>
          {isFarFromSuggestion(grade, ready?.suggestedGrade) ? (
            <Text testID="onboarding-grade-far-note" accessibilityLiveRegion="polite" style={st.sub}>{tal("gradeFarNote")}</Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  label: { fontWeight: "800", fontSize: 13.5, color: C.ink2, marginTop: 16, marginBottom: 9 },
  small: { fontWeight: "800", fontSize: 12, color: C.ink2, marginBottom: 4 },
  sub: { fontSize: 13, color: C.muted, marginTop: 6, lineHeight: 19, fontFamily: FONT.adultRegular },
  error: { fontSize: 12.5, color: C.dangerInk, marginTop: 6, fontWeight: "700" },
  row: { flexDirection: "row", gap: 8 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 12, height: 50, fontSize: 15, color: C.ink, fontWeight: "600" },
  inputBad: { borderColor: C.dangerInk },
  inputText: { fontSize: 15, color: C.ink, fontWeight: "600" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginTop: 8 },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, minHeight: 44, justifyContent: "center" },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  chipText: { fontWeight: "800", fontSize: 13.5, color: C.ink2 },
  card: { marginTop: 4, padding: 14, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  cardText: { fontWeight: "700", fontSize: 14.5, color: C.ink, lineHeight: 21 },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { fontWeight: "800", fontSize: 13.5, color: C.primary },
});
