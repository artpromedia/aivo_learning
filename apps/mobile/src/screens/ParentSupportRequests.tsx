import * as React from "react";
import { Text, View } from "react-native";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useSupportRequests } from "@/hooks/useSupportRequests";
import { Button, Heading, Notice, Page, lxStyles as styles } from "@mobile/components/learning-experience/ui";

export function ParentSupportRequests() {
  const { activeLearnerId, role } = useApp();
  const actorId = useSessionUserId();
  return <SupportInbox key={JSON.stringify([actorId, role, activeLearnerId])} learnerId={activeLearnerId} />;
}

function SupportInbox({ learnerId }: { learnerId: string | null }) {
  const t = useTranslations("learningExperience");
  const { entries, reload, acknowledge, ackState, loading, acknowledging } = useSupportRequests(learnerId ? [learnerId] : []);
  const entry = learnerId ? entries[learnerId] : undefined;
  return <Page title={t("supportRequests.title")}>
    <Text style={styles.body}>{t("supportRequests.description")}</Text>
    {!learnerId ? <Notice>{t("supportRequests.selectLearner")}</Notice> : <>
      <Button label={t("supportRequests.refresh")} disabled={loading || acknowledging} onPress={() => void reload()} />
      {loading ? <Text accessibilityLiveRegion="polite" style={styles.body}>{t("supportRequests.loading")}</Text> : null}
      {entry?.state === "unavailable" || entry?.state === "denied" ? <Text accessibilityRole="alert" style={styles.body}>{t(entry.state === "denied" ? "supportRequests.denied" : "supportRequests.unavailable")}</Text> : null}
      {entry?.state === "ready" && entry.shares.length === 0 ? <Notice>{t("supportRequests.empty")}</Notice> : null}
      {entry?.shares.map((share) => <View key={share.id} style={styles.card}>
        <Heading>{t("supportRequests.shared")}</Heading>
        {entry.state !== "ready" ? <Text accessibilityLiveRegion="polite" style={styles.body}>{t("supportRequests.stale")}</Text> : null}
        <Text accessibilityLiveRegion="polite" style={styles.body}>{t("supportRequests.status", { state: t(`supportRequests.states.${share.ackStatus === "pending" ? "sent" : share.ackStatus}`) })}</Text>
        {(["strengths", "preferences", "usefulSupports", "requests"] as const).map((field) => {
          const values = share.preview[field];
          return Array.isArray(values) && values.length ? <View key={field}>
            <Heading>{t(`voice.cardFields.${field === "usefulSupports" ? "helpfulSupport" : field}`)}</Heading>
            {values.map((value, index) => {
              const item = value as { key?: string; expression?: { value?: string }; requestKey?: string };
              return <Text key={index} style={styles.body}>{item.expression?.value ?? item.key ?? item.requestKey}</Text>;
            })}
          </View> : null;
        })}
        {share.ackStatus === "pending" ? <Button label={t(ackState(learnerId, share.id) === "pending" ? "supportRequests.ackPending" : "supportRequests.acknowledge")} disabled={loading || entry.state !== "ready" || ackState(learnerId, share.id) === "pending"} onPress={() => void acknowledge(learnerId, share.id)} /> : null}
        {ackState(learnerId, share.id) === "failed" ? <Text accessibilityRole="alert" style={styles.body}>{t("supportRequests.ackFailed")}</Text> : null}
      </View>)}
    </>}
  </Page>;
}
