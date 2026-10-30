import * as React from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouteIntent } from "@mobile/AppContext";
import { useTranslations, useLocale } from "@mobile/i18n";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import {
  fetchNativeCareOverview,
  submitNativeCareEvidence,
  type CareEvidenceDraft,
  type NativeEnvelope,
} from "@mobile/lib/api/nativeParity";

const SETTINGS: CareEvidenceDraft["setting"][] = ["home", "school", "clinic", "community"];
const OUTCOMES: CareEvidenceDraft["outcome"][] = ["worked-well", "mixed", "did-not-help", "not-sure"];
const CONFIDENCE: CareEvidenceDraft["confidence"][] = ["high", "medium", "low"];

export function TherapistAdaptiveCare() {
  const intent = useRouteIntent("care-adaptive");
  const learnerId = intent?.params.learnerId ?? "";
  const t = useTranslations("careAdaptive");
  const overview = useTranslations("careAdaptive.overview");
  const skillT = useTranslations("states.skill");
  const stateT = useTranslations("mobile.states");
  const errorT = useTranslations("errors");
  const { locale } = useLocale();
  const [envelope, setEnvelope] = React.useState<NativeEnvelope<Record<string, any>> | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [retry, setRetry] = React.useState(0);
  const [setting, setSetting] = React.useState<CareEvidenceDraft["setting"]>("clinic");
  const [outcome, setOutcome] = React.useState<CareEvidenceDraft["outcome"]>("worked-well");
  const [confidence, setConfidence] = React.useState<CareEvidenceDraft["confidence"]>("medium");
  const [observed, setObserved] = React.useState("");
  const [supportUsed, setSupportUsed] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<string | null>(null);
  const operation = React.useRef<{ learnerId: string; draft: string; key: string } | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setEnvelope(null);
    setMessage(null);
    if (!learnerId) {
      setLoading(false);
      return () => { cancelled = true; };
    }
    void fetchNativeCareOverview(learnerId).then((result) => {
      if (cancelled) return;
      setEnvelope(result);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [learnerId, retry]);

  const updateDraft = (fn: () => void) => {
    operation.current = null;
    setReceipt(null);
    setMessage(null);
    fn();
  };
  const draft: CareEvidenceDraft = { setting, outcome, confidence, observed: observed.trim(), supportUsed: supportUsed.trim() };
  const draftIdentity = JSON.stringify(draft);
  const nextValue = <T extends string>(values: readonly T[], current: T): T =>
    values[(values.indexOf(current) + 1) % values.length];
  const submit = async () => {
    if (!learnerId || !draft.observed || submitting) return;
    const slot = operation.current;
    const key = slot?.learnerId === learnerId && slot.draft === draftIdentity
      ? slot.key
      : globalThis.crypto?.randomUUID?.() ?? `care-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    operation.current = { learnerId, draft: draftIdentity, key };
    setSubmitting(true);
    setMessage(null);
    setReceipt(null);
    const result = await submitNativeCareEvidence(learnerId, draft, key);
    setSubmitting(false);
    if (result.state === "success") {
      operation.current = null;
      setReceipt(result.receiptId);
      setObserved("");
      setSupportUsed("");
      return;
    }
    if (result.state === "denied") {
      operation.current = null;
      setEnvelope({ state: "denied", data: null });
      return;
    }
    if (result.state === "invalid" || result.state === "conflict" || result.state === "unavailable") {
      operation.current = null;
    }
    setMessage(
      result.state === "invalid" ? errorT("invalid")
        : result.state === "conflict" ? errorT("conflict")
          : result.state === "unavailable" ? t("evidence.unavailableBody")
            : t("evidence.errorBody"),
    );
  };

  if (!learnerId) return <Recovery title={t("page.noLearnerTitle")} body={t("page.noLearnerBody")} />;
  if (loading) return <Recovery title={stateT("loading")} body={stateT("loading")} />;
  if (envelope?.state === "denied") return <Recovery title={stateT("accessRevoked.title")} body={stateT("accessRevoked.body")} />;
  if (!envelope || envelope.data === null) {
    return <Recovery title={t("overview.unavailableTitle")} body={t("overview.unavailableBody")} onRetry={() => setRetry((v) => v + 1)} retry={stateT("retry")} />;
  }
  const data = envelope.data;
  const date = (value: unknown) => typeof value === "string"
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(value))
    : null;
  const cycle = <T extends string>(values: readonly T[], value: T, setter: (value: T) => void, label: string) => (
    <Pressable accessibilityRole="button" onPress={() => setter(nextValue(values, value))} style={styles.choice}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={styles.root} testID="therapist-adaptive-care">
      <Text style={styles.title}>{t("page.title")}</Text>
      {data.learnerFirstName ? <Text style={styles.body}>{t("page.therapistSubtitle", { learner: data.learnerFirstName })}</Text> : null}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{overview("reviewTitle")}</Text>
        <Text style={styles.body}>{data.review.dueNow > 0 ? overview("reviewDueNow", { count: data.review.dueNow }) : overview("reviewNoneDue")}</Text>
        <Text style={styles.body}>{data.review.nextReviewAt
          ? overview("reviewNext", { date: date(data.review.nextReviewAt), ahead: data.review.scheduledAhead })
          : overview("reviewNoUpcoming")}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{overview("outcomesTitle", { days: data.outcomes.windowDays })}</Text>
        {data.outcomes.total > 0 ? (
          <Text style={styles.body}>
            {data.outcomes.remembered} · {skillT("remembered-later")} · {data.outcomes.almost} · {overview("outcomeAlmost")} · {data.outcomes.restored} · {skillT("lapsed-restored")}
          </Text>
        ) : <Text style={styles.body}>{overview("outcomesNone")}</Text>}
        {data.outcomes.restored > 0 ? <Text style={styles.body}>{overview("restoredNote")}</Text> : null}
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{overview("planTitle")}</Text>
        <Text style={styles.body}>{data.plan.present ? overview("planPresent", { count: data.plan.itemCount }) : overview("planAbsent")}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{overview("practiceTitle", { days: data.practice.windowDays })}</Text>
        <Text style={styles.body}>{data.practice.completedLessons > 0
          ? overview("practiceCount", { count: data.practice.completedLessons })
          : overview("practiceNone")}</Text>
        {data.practice.subjects.length > 0 ? <Text style={styles.body}>{overview("practiceSubjects", { subjects: data.practice.subjects.join(", ") })}</Text> : null}
      </View>
      <Text style={styles.meta}>{overview("aggregateNote")}</Text>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t("evidence.title")}</Text>
        <Text style={styles.body}>{t("evidence.masteryGuarantee")}</Text>
        <Text style={styles.label}>{t("evidence.settingLabel")}</Text>
        {cycle(SETTINGS, setting, (value) => updateDraft(() => setSetting(value)), t(`evidence.setting.${setting}`))}
        <Text style={styles.label}>{t("evidence.observedLabel")}</Text>
        <TextInput accessibilityLabel={t("evidence.observedLabel")} multiline value={observed} onChangeText={(value) => updateDraft(() => setObserved(value))} placeholder={t("evidence.observedPlaceholder")} style={styles.input} />
        <Text style={styles.label}>{t("evidence.supportLabel")}</Text>
        <TextInput accessibilityLabel={t("evidence.supportLabel")} value={supportUsed} onChangeText={(value) => updateDraft(() => setSupportUsed(value))} placeholder={t("evidence.supportPlaceholder")} style={styles.input} />
        <Text style={styles.label}>{t("evidence.outcomeLabel")}</Text>
        {cycle(OUTCOMES, outcome, (value) => updateDraft(() => setOutcome(value)), t(`evidence.outcome.${outcome}`))}
        <Text style={styles.label}>{t("evidence.confidenceLabel")}</Text>
        {cycle(CONFIDENCE, confidence, (value) => updateDraft(() => setConfidence(value)), t(`evidence.confidence.${confidence}`))}
        {message ? <Text accessibilityRole="alert" style={styles.alert}>{message}</Text> : null}
        {receipt ? <Text accessibilityLiveRegion="polite" style={styles.body}>{t("evidence.receipt", { id: receipt })}</Text> : null}
        <Pressable accessibilityRole="button" disabled={!observed.trim() || submitting} onPress={() => void submit()} style={[styles.button, (!observed.trim() || submitting) && styles.disabled]}>
          <Text style={styles.buttonText}>{submitting ? t("evidence.submitting") : t("evidence.submit")}</Text>
        </Pressable>
        <Text style={styles.meta}>{t("evidence.attributionNote")}</Text>
      </View>
    </ScrollView>
  );
}

function Recovery({ title, body, onRetry, retry }: { title: string; body: string; onRetry?: () => void; retry?: string }) {
  return <View style={styles.root}><Text style={styles.title}>{title}</Text><Text style={styles.body}>{body}</Text>{onRetry && retry ? <Pressable onPress={onRetry} accessibilityRole="button"><Text style={styles.buttonText}>{retry}</Text></Pressable> : null}</View>;
}

const styles = StyleSheet.create({
  root: { padding: 20, gap: 12, width: "100%", maxWidth: 760, alignSelf: "center" },
  title: { color: C.ink, fontFamily: FONT.heading, fontSize: 23, fontWeight: "700" },
  body: { color: C.muted, fontFamily: FONT.body, fontSize: 14, lineHeight: 21 },
  card: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.card, padding: 16, gap: 8 },
  cardTitle: { color: C.ink, fontFamily: FONT.heading, fontSize: 16, fontWeight: "700" },
  meta: { color: C.muted, fontSize: 12 },
  label: { color: C.ink, fontFamily: FONT.body, fontWeight: "700", marginTop: 4 },
  input: { minHeight: 46, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12, color: C.ink, backgroundColor: C.card },
  choice: { minHeight: TARGET.min, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, justifyContent: "center", paddingHorizontal: 12 },
  text: { color: C.ink, fontFamily: FONT.body },
  button: { minHeight: TARGET.min, borderRadius: RADIUS.md, paddingHorizontal: 16, justifyContent: "center", alignSelf: "flex-start", backgroundColor: C.primary },
  disabled: { opacity: 0.5 },
  buttonText: { color: C.white, fontFamily: FONT.body, fontWeight: "700" },
  alert: { color: C.dangerInk, fontFamily: FONT.body, fontSize: 14 },
});
