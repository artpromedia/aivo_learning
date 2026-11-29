import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "./ApprovedType";
import { MobileButton, MobileCard, MobileField } from "./mobile-foundation";
import { useTranslations } from "@mobile/i18n";
import { useLearnerNames } from "@mobile/useLearnerNames";
import { useErrorText } from "@mobile/lib/useErrorText";
import {
  getProviderServices, logServiceDelivery, isCanonicalNotEnabled,
  type ServicePrescriptionWire, type ServiceDeliveryWire,
} from "@mobile/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import {
  attendanceFor, deliveryAttempt, deliveryBody, deliveryOutcomeLabels, type DeliveryAttempt, type DeliveryOutcome,
} from "@/lib/iep/serviceDeliveryForm";

export function ProviderServiceLog({ learnerId }: { learnerId?: string }) {
  const t = useTranslations("iep.canonical.providerWorkspace");
  const [open, setOpen] = React.useState(false);
  return <MobileCard>
    <MobileButton testID="iep-service-log-open" label={t("logFormHeading")} variant="outline" onPress={() => setOpen(!open)} />
    {open && <ProviderServices key={learnerId ?? "all"} learnerId={learnerId} />}
  </MobileCard>;
}

function ProviderServices({ learnerId }: { learnerId?: string }) {
  const t = useTranslations("iep.canonical.providerWorkspace");
  const tc = useTranslations("iep.canonical");
  const [rxId, select] = React.useState("");
  const ledger = useResult(() => getProviderServices(), [learnerId], { identity: learnerId });
  const prescriptions = (ledger.data?.prescriptions ?? []).filter(p =>
    !p.appliesFromScheduledVersion && (!learnerId || p.learnerId === learnerId));
  const name = useLearnerNames([...new Set(prescriptions.map(p => p.learnerId))]);
  const errorText = useErrorText();
  if (ledger.status === "loading") return <Text accessibilityLiveRegion="polite">{t("loadingServices")}</Text>;
  if (ledger.status === "error" || !ledger.data) {
    if (isCanonicalNotEnabled(ledger.error)) return <Text>{t("notEnabled")}</Text>;
    return <View><Text accessibilityLiveRegion="polite">{errorText(ledger.error, t("errorBootTitle"))}</Text>
      <MobileButton label={t("retry")} onPress={ledger.reload} /></View>;
  }
  if (!prescriptions.length) return <Text>{t("assignedLearnersEmptyTitle")}</Text>;
  const rx = prescriptions.find(p => p.id === rxId);
  return <View style={{ gap: 8 }}>
    <Text>{t("prescriptionLabel")}</Text>
    {prescriptions.map(p => <Choice key={p.id} testID={`iep-service-prescription-${p.id}`} selected={rxId === p.id} onPress={() => select(p.id)}
      label={t("prescriptionOption", { service: p.serviceType, name: name(p.learnerId) ?? tc("nameUnavailable") }) + " · " +
        t("prescribed", { minutes: p.sessionMinutes }) + " · " + p.startDate + " – " + p.endDate} />)}
    {rx && <DeliveryForm key={rx.id} rx={rx} ledger={ledger.data.makeupLedger.filter(d => d.servicePrescriptionId === rx.id)}
      onLogged={ledger.reload} />}
  </View>;
}

function Choice({ label, selected, onPress, checkbox = false, disabled = false, testID }: {
  label: string; selected: boolean; onPress: () => void; checkbox?: boolean; disabled?: boolean; testID?: string;
}) {
  return <Pressable testID={testID} accessibilityRole={checkbox ? "checkbox" : "radio"} accessibilityLabel={label}
    accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onPress}
    style={{ minHeight: 44, justifyContent: "center" }}>
    <Text>{selected ? "✓ " : ""}{label}</Text>
  </Pressable>;
}

function DeliveryForm({ rx, ledger, onLogged }: {
  rx: ServicePrescriptionWire; ledger: ServiceDeliveryWire[]; onLogged: () => void;
}) {
  const t = useTranslations("iep.canonical.providerWorkspace");
  const errorText = useErrorText();
  const [scheduledFor, setScheduled] = React.useState("");
  const [outcome, setOutcome] = React.useState<DeliveryOutcome>("delivered");
  const [minutes, setMinutes] = React.useState("");
  const [attendance, setAttendance] = React.useState(attendanceFor("delivered"));
  const [reason, setReason] = React.useState("");
  const [note, setNote] = React.useState("");
  const [goals, setGoals] = React.useState<string[]>([]);
  const [makeupId, setMakeup] = React.useState("");
  const [error, setError] = React.useState("");
  const [receipt, setReceipt] = React.useState<ServiceDeliveryWire | null>(null);
  const [busy, setBusy] = React.useState(false);
  const saving = React.useRef(false);
  const attempt = React.useRef<DeliveryAttempt | null>(null);
  const missed = outcome.startsWith("missed_");
  const body = deliveryBody({ prescriptionId: rx.id, scheduledFor, outcome, minutes, ...attendance, reason, note,
    goalIds: goals, makeupId: ledger.some(d => d.id === makeupId) ? makeupId : "" });
  const save = async () => {
    if (!body || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    setReceipt(null);
    try {
      attempt.current = deliveryAttempt(attempt.current, body);
      const result = await logServiceDelivery({ ...body, sourceEventId: attempt.current.id });
      if (result.status !== "success" || !result.data) {
        setError(errorText(result.error, t("errorLogGeneric")));
        return;
      }
      attempt.current = null;
      setReceipt(result.data);
      setScheduled(""); setMinutes(""); setNote(""); setReason(""); setGoals([]); setMakeup("");
      onLogged();
    } catch {
      setError(t("errorUnreachable"));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return <View style={{ gap: 8 }}>
    <MobileField testID="iep-service-log-scheduled" label={t("scheduledLabel")} hint={t("localDateTime")} placeholder={t("dateTimeFormatPlaceholder")}
      editable={!busy} value={scheduledFor} onChangeText={setScheduled} autoCapitalize="none" />
    <Text>{t("outcomeLabel")}</Text>
    {(Object.keys(deliveryOutcomeLabels) as DeliveryOutcome[]).map(value =>
      <Choice key={value} label={t(`outcomes.${deliveryOutcomeLabels[value]}`)} selected={outcome === value} disabled={busy}
        onPress={() => { setOutcome(value); setAttendance(attendanceFor(value)); }} />)}
    {!missed ? <MobileField testID="iep-service-log-minutes" label={t("minutesLabel")} editable={!busy} keyboardType="number-pad" value={minutes} onChangeText={setMinutes} />
      : <MobileField label={t("reasonInputLabel")} editable={!busy} value={reason} onChangeText={setReason} />}
    <Choice checkbox label={t("learnerAttended")} selected={attendance.learnerAttended}
      disabled={busy || !missed || outcome === "missed_learner_absent"}
      onPress={() => setAttendance(prev => ({ ...prev, learnerAttended: !prev.learnerAttended }))} />
    <Choice checkbox label={t("providerAttended")} selected={attendance.providerAttended}
      disabled={busy || !missed || outcome === "missed_provider_cancelled"}
      onPress={() => setAttendance(prev => ({ ...prev, providerAttended: !prev.providerAttended }))} />
    {!missed && rx.goalIds.map((id, i) => <Choice checkbox key={id} label={t("goalOption", { number: i + 1 })}
      selected={goals.includes(id)} disabled={busy}
      onPress={() => setGoals(prev => prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id])} />)}
    {!missed && ledger.map(d => <Choice checkbox key={d.id} label={t("makeupFor", { date: new Date(d.scheduledFor).toLocaleString() })}
      selected={makeupId === d.id} disabled={busy} onPress={() => setMakeup(prev => prev === d.id ? "" : d.id)} />)}
    <MobileField label={t("noteLabel")} multiline editable={!busy} value={note} onChangeText={setNote} />
    {error ? <Text accessibilityLiveRegion="polite">{error}</Text> : null}
    {receipt && <View testID="iep-service-log-receipt" accessibilityLiveRegion="polite"><Text>{t(receipt.makeupRequired ? "successMakeup" : "successNoMakeup")}</Text>
      <Text>{t("deliveredMinutes", { minutes: receipt.deliveredMinutes })} · {t("receipt", { id: receipt.id })}</Text></View>}
    <MobileButton testID="iep-service-log-submit" label={t(busy ? "submitBusy" : "submit")} onPress={() => { void save(); }} disabled={!body || busy} />
  </View>;
}
