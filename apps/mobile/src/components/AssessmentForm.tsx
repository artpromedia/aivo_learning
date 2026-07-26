import * as React from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { api, useResult } from "@mobile/shared";
import { useTranslations } from "@mobile/i18n";
import {
  ASSESSMENT_SECTIONS as SECTIONS,
  ASSESSMENT_TOTAL as TOTAL,
  isQuestionAnswered,
  type AssessmentAnswers,
  type AssessmentQuestion as Q,
} from "@/lib/assessment/instrument";
import { SECTION_COPY, HELPER_LABELS, OPTION_LABELS, OPTION_EMOJI } from "@mobile/assessmentCopy";

/**
 * Mobile runner for the SHARED learner assessment instrument. The parent (in
 * onboarding) and an invited teacher / caregiver / therapist fill out the EXACT
 * same instrument the web app serves; answers persist through the same role-aware
 * API (getOrCreateParentAssessment / patchAssessmentSection), so AIVO gets
 * consistent multi-rater input. Requires an authenticated session (token).
 */
export function AssessmentForm({
  learnerId,
  finalLabel = "Finish",
  onComplete,
}: {
  learnerId: string;
  finalLabel?: string;
  onComplete: () => void;
}) {
  const t = useTranslations("mobile.components.assessmentForm");
  const loaded = useResult(() => api.getOrCreateParentAssessment(learnerId), [learnerId]);
  const [answers, setAnswers] = React.useState<AssessmentAnswers>({});
  const [step, setStep] = React.useState(0);
  const [errors, setErrors] = React.useState<Set<string>>(new Set());
  const [saving, setSaving] = React.useState(false);
  const [saveErr, setSaveErr] = React.useState(false);

  React.useEffect(() => {
    if (loaded.status === "success" && loaded.data) setAnswers(loaded.data.answers as AssessmentAnswers);
  }, [loaded.status, loaded.data]);

  if (loaded.status === "loading") {
    return <View style={s.center}><ActivityIndicator color={C.primary} /></View>;
  }
  if (loaded.status === "error") {
    return (
      <View style={s.center}>
        <Text style={s.errTitle}>{t("loadError")}</Text>
        <Pressable onPress={loaded.reload} style={s.retry}><Text style={s.retryText}>{t("tryAgain")}</Text></Pressable>
      </View>
    );
  }

  const section = SECTIONS[step];
  const copy = SECTION_COPY[section.key];

  const toggle = (q: Q, opt: string) => {
    setErrors((e) => { const n = new Set(e); n.delete(q.id); return n; });
    setAnswers((prev) => {
      if (q.multi) {
        const cur = (prev[q.id] as string[]) ?? [];
        return { ...prev, [q.id]: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt] };
      }
      return { ...prev, [q.id]: opt };
    });
  };

  const advance = async () => {
    const unanswered = section.questions.filter((q) => !isQuestionAnswered(q, answers)).map((q) => q.id);
    if (unanswered.length) { setErrors(new Set(unanswered)); return; }
    setSaving(true);
    setSaveErr(false);
    const sectionData: AssessmentAnswers = {};
    section.questions.forEach((q) => (sectionData[q.id] = answers[q.id]));
    const res = await api.patchAssessmentSection(learnerId, section.key, sectionData);
    setSaving(false);
    if (res.status !== "success") { setSaveErr(true); return; }
    if (step < TOTAL - 1) setStep(step + 1);
    else onComplete();
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={s.progress}>
        {Array.from({ length: TOTAL }).map((_, i) => (
          <View key={i} style={[s.seg, i <= step && { backgroundColor: C.primary }]} />
        ))}
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <Text style={s.eyebrow}>{copy.eyebrow.toUpperCase()}</Text>
        <Text style={s.title}>{copy.title}</Text>
        <Text style={s.sub}>{copy.sub}</Text>

        {section.questions.map((q) => (
          <View key={q.id} style={{ marginTop: 18 }}>
            <Text style={s.qLabel}>{copy.q[q.labelKey] ?? ""}</Text>
            <Text style={s.helper}>{HELPER_LABELS[q.helper]}</Text>
            <View style={{ gap: 10 }}>
              {q.opts.map((opt) => {
                const selected = q.multi
                  ? ((answers[q.id] as string[]) ?? []).includes(opt)
                  : answers[q.id] === opt;
                return (
                  <Pressable
                    key={opt}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => toggle(q, opt)}
                    style={[s.opt, selected && s.optSel]}
                  >
                    <Text style={s.optEmoji}>{OPTION_EMOJI[opt] ?? "•"}</Text>
                    <Text style={[s.optLabel, selected && { color: C.primaryDeeper }]}>
                      {OPTION_LABELS[opt] ?? opt}
                    </Text>
                    <View style={[s.checkDot, selected && { backgroundColor: C.primary, borderColor: C.primary }]}>
                      {selected ? <Icon name="check" size={13} color="#fff" strokeWidth={3} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            {errors.has(q.id) ? <Text style={s.fieldErr}>{HELPER_LABELS[q.helper]}</Text> : null}
          </View>
        ))}
        {saveErr ? <Text style={s.fieldErr}>{t("saveError")}</Text> : null}
      </ScrollView>

      <View style={s.footer}>
        {step > 0 ? (
          <Pressable onPress={() => setStep(step - 1)} style={s.back}><Text style={s.backText}>{t("back")}</Text></Pressable>
        ) : <View style={{ width: 60 }} />}
        <Text style={s.stepLabel}>{t("stepOf", { step: step + 1, total: TOTAL })}</Text>
        <Pressable onPress={advance} disabled={saving} accessibilityRole="button" style={[s.cta, shadowPurple(8), saving && { opacity: 0.6 }]}>
          <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
            <Text style={s.ctaText}>{saving ? t("saving") : step < TOTAL - 1 ? t("continue") : finalLabel}</Text>
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14 },
  errTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.slateInk, textAlign: "center" },
  retry: { borderWidth: 1, borderColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 18, paddingVertical: 10 },
  retryText: { color: C.primary, fontWeight: "800", fontSize: 14 },
  progress: { flexDirection: "row", gap: 6, paddingHorizontal: 18, paddingTop: 12 },
  seg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.primaryBorderTint },
  scroll: { padding: 18, paddingBottom: 24 },
  eyebrow: { fontWeight: "800", fontSize: 11, color: C.teal, letterSpacing: 1, marginBottom: 6 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 26, color: C.slateInk },
  sub: { fontSize: 14.5, color: C.slateMuted, marginTop: 6, lineHeight: 21, fontFamily: FONT.adultRegular },
  qLabel: { fontFamily: FONT.heading, fontWeight: "600", fontSize: 18, color: C.slateInk },
  helper: { fontSize: 13, color: C.slateMutedLight, marginTop: 2, marginBottom: 10 },
  opt: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.slateBorder, borderRadius: RADIUS.lg, padding: 14, ...shadow(3) },
  optSel: { borderColor: C.primary },
  optEmoji: { fontSize: 20, width: 26, textAlign: "center" },
  optLabel: { flex: 1, fontWeight: "800", fontSize: 15, color: C.slateInk2 },
  checkDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.primaryBorderStrong, alignItems: "center", justifyContent: "center" },
  fieldErr: { color: C.dangerInk, fontWeight: "700", fontSize: 13, marginTop: 8 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14, borderTopWidth: 1, borderTopColor: C.slateBorder, backgroundColor: "#fff" },
  back: { width: 60 },
  backText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  stepLabel: { fontWeight: "800", fontSize: 12.5, color: C.slateMutedLight },
  cta: { borderRadius: RADIUS.pill, overflow: "hidden" },
  ctaGrad: { height: 46, paddingHorizontal: 22, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15 },
});
