import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../components/ApprovedType";
import { useRouteIntent } from "@mobile/AppContext";
import { useTranslations, useLocale } from "@mobile/i18n";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { MobileButton, MobileCard, MobileField, MobileState } from "@mobile/components/mobile-foundation";
import { ScreenTitle } from "@mobile/components/mobile-staff-caregiver";
import { fetchNativeCareOverview, submitNativeCareEvidence, type CareEvidenceDraft, type NativeEnvelope, type NativeCareData } from "@mobile/lib/api/nativeParity";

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
  const [envelope, setEnvelope] = React.useState<NativeEnvelope<NativeCareData> | null>(null);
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

  if (!learnerId) return <Recovery kind="unavailable" title={t("page.noLearnerTitle")} body={t("page.noLearnerBody")} />;
  if (loading) return <Recovery kind="loading" title={stateT("loading")} body={stateT("loading")} />;
  if (envelope?.state === "denied") return <Recovery kind="permission" title={stateT("accessRevoked.title")} body={stateT("accessRevoked.body")} />;
  if (!envelope || envelope.data === null) {
    return <Recovery kind="unavailable" title={t("overview.unavailableTitle")} body={t("overview.unavailableBody")} onRetry={() => setRetry((v) => v + 1)} />;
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
    <View style={styles.root} testID="therapist-adaptive-care">
      <ScreenTitle title={t("page.title")} />
      {data.learnerFirstName ? <Text style={styles.body}>{t("page.therapistSubtitle", { learner: data.learnerFirstName })}</Text> : null}
      <MobileCard>
        <Text style={styles.cardTitle}>{overview("reviewTitle")}</Text>
        <Text style={styles.body}>{data.review.dueNow > 0 ? overview("reviewDueNow", { count: data.review.dueNow }) : overview("reviewNoneDue")}</Text>
        <Text style={styles.body}>{data.review.nextReviewAt
          ? overview("reviewNext", { date: date(data.review.nextReviewAt), ahead: data.review.scheduledAhead })
          : overview("reviewNoUpcoming")}</Text>
      </MobileCard>
      <MobileCard>
        <Text style={styles.cardTitle}>{overview("outcomesTitle", { days: data.outcomes.windowDays })}</Text>
        {data.outcomes.total > 0 ? (
          <Text style={styles.body}>
            {data.outcomes.remembered} · {skillT("remembered-later")} · {data.outcomes.almost} · {overview("outcomeAlmost")} · {data.outcomes.restored} · {skillT("lapsed-restored")}
          </Text>
        ) : <Text style={styles.body}>{overview("outcomesNone")}</Text>}
        {data.outcomes.restored > 0 ? <Text style={styles.body}>{overview("restoredNote")}</Text> : null}
      </MobileCard>
      <MobileCard>
        <Text style={styles.cardTitle}>{overview("planTitle")}</Text>
        <Text style={styles.body}>{data.plan.present ? overview("planPresent", { count: data.plan.itemCount }) : overview("planAbsent")}</Text>
      </MobileCard>
      <MobileCard>
        <Text style={styles.cardTitle}>{overview("practiceTitle", { days: data.practice.windowDays })}</Text>
        <Text style={styles.body}>{data.practice.completedLessons > 0
          ? overview("practiceCount", { count: data.practice.completedLessons })
          : overview("practiceNone")}</Text>
        {data.practice.subjects.length > 0 ? <Text style={styles.body}>{overview("practiceSubjects", { subjects: data.practice.subjects.join(", ") })}</Text> : null}
      </MobileCard>
      <Text style={styles.meta}>{overview("aggregateNote")}</Text>
      <MobileCard>
        <Text style={styles.cardTitle}>{t("evidence.title")}</Text>
        <Text style={styles.body}>{t("evidence.masteryGuarantee")}</Text>
        <Text style={styles.label}>{t("evidence.settingLabel")}</Text>
        {cycle(SETTINGS, setting, (value) => updateDraft(() => setSetting(value)), t(`evidence.setting.${setting}`))}
        <MobileField label={t("evidence.observedLabel")} multiline value={observed} onChangeText={(value) => updateDraft(() => setObserved(value))} placeholder={t("evidence.observedPlaceholder")} />
        <MobileField label={t("evidence.supportLabel")} value={supportUsed} onChangeText={(value) => updateDraft(() => setSupportUsed(value))} placeholder={t("evidence.supportPlaceholder")} />
        <Text style={styles.label}>{t("evidence.outcomeLabel")}</Text>
        {cycle(OUTCOMES, outcome, (value) => updateDraft(() => setOutcome(value)), t(`evidence.outcome.${outcome}`))}
        <Text style={styles.label}>{t("evidence.confidenceLabel")}</Text>
        {cycle(CONFIDENCE, confidence, (value) => updateDraft(() => setConfidence(value)), t(`evidence.confidence.${confidence}`))}
        {message ? <Text accessibilityRole="alert" style={styles.alert}>{message}</Text> : null}
        {receipt ? <Text accessibilityLiveRegion="polite" style={styles.body}>{t("evidence.receipt", { id: receipt })}</Text> : null}
        <MobileButton label={submitting ? t("evidence.submitting") : t("evidence.submit")} disabled={!observed.trim()} loading={submitting} onPress={() => void submit()} />
        <Text style={styles.meta}>{t("evidence.attributionNote")}</Text>
      </MobileCard>
    </View>
  );
}

function Recovery({ kind, title, body, onRetry }: { kind: "loading" | "unavailable" | "permission"; title: string; body: string; onRetry?: () => void }) {
  return <MobileState kind={kind} title={title} reason={body} onRetry={onRetry} />;
}

const styles = StyleSheet.create({
  root: { gap: SPACE.md, width: "100%", maxWidth: 760, alignSelf: "center" },
  cardTitle: { color: C.ink, fontFamily: FONT.headingMd, fontSize: 16, fontWeight: "700" },
  body: { color: C.muted, fontFamily: FONT.bodyMd, fontSize: 14, lineHeight: 21 },
  meta: { color: C.muted, fontSize: 12 },
  label: { color: C.ink, fontFamily: FONT.bodyBold, fontSize: 14, marginTop: SPACE.xs },
  choice: { minHeight: TARGET.min, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, justifyContent: "center", paddingHorizontal: SPACE.sm },
  text: { color: C.ink, fontFamily: FONT.bodyMd, fontSize: 14 },
  alert: { color: C.dangerInk, fontFamily: FONT.bodyMd, fontSize: 14 },
});
