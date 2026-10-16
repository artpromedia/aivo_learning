import * as React from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";
import { api } from "@mobile/shared";
import type { MeasurementParticipation, MeasurementParticipationList } from "@/lib/api/measurement";
import { C, FONT } from "@mobile/theme";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Card } from "@mobile/components/ui";

const EVIDENCE_CLASSES = [
  "independent",
  "supported",
  "access_barrier",
  "not_assessed",
] as const;

function purposeKey(purpose: MeasurementParticipation["protocol"]["purpose"]) {
  return purpose === "operational_pilot" ? "operationalPilot" : "researchStudy";
}

function conflictCode(code: string) {
  return code === "SVC_409" || code === "ILLEGAL_TRANSITION" || code === "VERSION_CONFLICT";
}

export function MeasurementParticipationCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("measurement");
  const result = useData<MeasurementParticipationList>(
    () => api.getLearnerMeasurementParticipation(learnerId),
    [learnerId],
    { participants: [] },
  );
  const [pending, setPending] = React.useState(false);
  const [receipt, setReceipt] = React.useState<{ participantId: string; value: unknown } | null>(null);
  const [withdrawError, setWithdrawError] = React.useState<{ participantId: string; code: string } | null>(null);
  const [staleParticipantId, setStaleParticipantId] = React.useState<string | null>(null);
  const requestInFlight = React.useRef(false);

  const submitWithdrawal = async (participant: MeasurementParticipation) => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setPending(true);
    setWithdrawError(null);
    setStaleParticipantId(null);
    try {
      const response = await api.withdrawLearnerMeasurementParticipation(learnerId, participant.participantId);
      if (response.status === "success" && response.data?.participant) {
        setReceipt({ participantId: participant.participantId, value: response.data.participant });
      } else if (conflictCode(response.error?.code ?? "")) {
        setStaleParticipantId(participant.participantId);
      } else {
        setWithdrawError({
          participantId: participant.participantId,
          code: response.error?.code ?? "SERVICE_UNAVAILABLE",
        });
      }
    } finally {
      requestInFlight.current = false;
      setPending(false);
    }
  };

  const confirmWithdrawal = (participant: MeasurementParticipation) => {
    Alert.alert(t("withdrawTitle"), t("withdrawBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("confirmWithdraw"), style: "destructive", onPress: () => { void submitWithdrawal(participant); } },
    ]);
  };

  if (result.status === "loading") {
    return (
      <Card testID="measurement-participation-card">
        <Text style={{ color: C.ink, fontFamily: FONT.heading, fontWeight: "700", fontSize: 17 }}>{t("participation")}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 14 }}>
          <ActivityIndicator color={C.primary} />
          <Text style={{ color: C.muted, fontFamily: FONT.adultRegular }}>{t("loading")}</Text>
        </View>
      </Card>
    );
  }

  const participants = result.status === "success" ? result.data?.participants : undefined;
  if (result.status === "error" || !participants) {
    const forbidden = result.error?.code === "SVC_403" || result.error?.code === "FORBIDDEN";
    return (
      <Card testID="measurement-participation-card">
        <Text style={{ color: C.ink, fontFamily: FONT.heading, fontWeight: "700", fontSize: 17 }}>{t("participation")}</Text>
        <Text accessibilityRole="alert" style={{ marginTop: 8, color: C.muted, fontFamily: FONT.adultRegular }}>
          {forbidden ? t("participationForbidden") : t("participationUnavailable")}
        </Text>
        {!forbidden && (
          <Pressable accessibilityRole="button" onPress={result.reload} style={{ marginTop: 12 }}>
            <Text style={{ color: C.primary, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t("reloadLatest")}</Text>
          </Pressable>
        )}
      </Card>
    );
  }

  if (participants.length === 0) return null;

  return (
    <Card testID="measurement-participation-card">
      <Text style={{ color: C.ink, fontFamily: FONT.heading, fontWeight: "700", fontSize: 17 }}>{t("participation")}</Text>
      {participants.map((participant) => {
        const windows = [...new Set(participant.observationCounts.map((item) => item.window))];
        return (
          <View key={participant.participantId} style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.border }}>
            <Text style={{ color: C.ink, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{participant.protocol.title}</Text>
            <Text style={{ marginTop: 3, color: C.muted, fontFamily: FONT.adultRegular }}>{t(purposeKey(participant.protocol.purpose))}</Text>
            <Text style={{ marginTop: 10, color: C.muted, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t("consentPurpose")}</Text>
            <Text style={{ color: C.ink, fontFamily: FONT.adultRegular }}>{participant.protocol.consentPurpose ?? t("notReported")}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 8 }}>
              <Text style={{ color: C.ink, fontFamily: FONT.adultRegular }}>{t("stage")}: {participant.stage}</Text>
              <Text style={{ color: C.ink, fontFamily: FONT.adultRegular }}>{t("exit")}: {participant.exit ?? t("notExited")}</Text>
            </View>
            {participant.exitReason ? (
              <Text style={{ marginTop: 6, color: C.muted, fontFamily: FONT.adultRegular }}>{t("exitReason")}: {participant.exitReason}</Text>
            ) : null}
            <Text style={{ marginTop: 12, color: C.ink, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t("observations")}</Text>
            {windows.length === 0 ? (
              <Text style={{ marginTop: 4, color: C.muted, fontFamily: FONT.adultRegular }}>{t("noObservations")}</Text>
            ) : windows.map((window) => (
              <View key={window} style={{ marginTop: 8 }}>
                <Text style={{ color: C.muted, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t("window")}: {window}</Text>
                {EVIDENCE_CLASSES.map((evidenceClass) => {
                  const count = participant.observationCounts.find(
                    (item) => item.window === window && item.evidenceClass === evidenceClass,
                  )?.count;
                  const key = evidenceClass === "access_barrier"
                    ? "accessBarrier"
                    : evidenceClass === "not_assessed" ? "notAssessed" : evidenceClass;
                  return (
                    <View key={evidenceClass} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
                      <Text style={{ color: C.muted, fontFamily: FONT.adultRegular }}>{t(key)}</Text>
                      <Text style={{ color: C.ink, fontFamily: FONT.adultRegular, fontWeight: "700" }}>
                        {count === undefined ? t("notReported") : count}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ))}
            {staleParticipantId === participant.participantId ? (
              <View style={{ marginTop: 10 }}>
                <Text accessibilityRole="alert" style={{ color: C.dangerInk, fontFamily: FONT.adultRegular }}>{t("withdrawStale")}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setStaleParticipantId(null);
                    result.reload();
                  }}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <Text style={{ color: C.primary, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t("reloadLatest")}</Text>
                </Pressable>
              </View>
            ) : null}
            {withdrawError?.participantId === participant.participantId ? (
              <Text accessibilityRole="alert" style={{ marginTop: 8, color: C.dangerInk, fontFamily: FONT.adultRegular }}>
                {withdrawError.code === "SVC_403" || withdrawError.code === "FORBIDDEN"
                  ? t("participationForbidden")
                  : t("withdrawUnavailable")}
              </Text>
            ) : null}
            {receipt?.participantId === participant.participantId ? (
              <View accessibilityLiveRegion="polite" style={{ marginTop: 10, padding: 10, borderRadius: 8, backgroundColor: C.bg }}>
                <Text style={{ color: C.ink, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t("withdrawalRecorded")}</Text>
                <Text selectable style={{ marginTop: 4, color: C.ink, fontFamily: FONT.adultRegular, fontSize: 11 }}>
                  {JSON.stringify(receipt.value, null, 2)}
                </Text>
              </View>
            ) : null}
            {!participant.exit && receipt?.participantId !== participant.participantId ? (
              <Pressable
                accessibilityRole="button"
                disabled={pending}
                onPress={() => confirmWithdrawal(participant)}
                style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start", marginTop: 8 }}
              >
                <Text style={{ color: C.primary, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t("withdraw")}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}
