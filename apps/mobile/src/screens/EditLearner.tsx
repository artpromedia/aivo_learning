import * as React from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet } from "react-native";
import { C, FONT, RADIUS, TARGET, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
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
  const [error, setError] = React.useState<string | null>(null);
  const [seeded, setSeeded] = React.useState(false);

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
    setError(null);
    const res = await api.updateLearner(learnerId, { name: name.trim(), gradeLevel: grade || undefined });
    setBusy(false);
    if (res.status === "success") {
      // Server-confirmed: reflect the new name in the nav context, then leave.
      setDetail({ kind: "learner", id: learnerId, title: name.trim() });
      if (canGoBack) goBack();
      else navigate("learner-detail", { detail: { kind: "learner", id: learnerId, title: name.trim() } });
    } else {
      setError(res.error?.message ?? t("error"));
    }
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

            {error ? (
              <View accessibilityLiveRegion="polite" style={s.errorBox}>
                <Text style={s.errorText}>{error}</Text>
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
  input: { borderWidth: 1.5, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.ink, fontFamily: FONT.adultRegular },
  gradeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  gradeBtn: { flexGrow: 1, flexBasis: "45%", borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center", paddingVertical: 12, backgroundColor: "#fff" },
  gradeBtnOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  gradeText: { fontWeight: "700", fontSize: 13.5, color: C.ink2 },
  gradeTextOn: { color: C.primary, fontWeight: "800" },
  errorBox: { backgroundColor: C.dangerWashWarm, borderWidth: 1, borderColor: C.dangerBorderWarm, borderRadius: RADIUS.md, padding: 12, marginTop: 14 },
  errorText: { color: C.dangerInkDeep, fontWeight: "700", fontSize: 13 },
  saveBtn: { flexDirection: "row", gap: 8, backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: 50, alignItems: "center", justifyContent: "center", marginTop: 18, ...shadow(4) },
  saveText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
