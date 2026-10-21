import * as React from "react";
import { Text, View } from "react-native";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { acknowledgeSupportRequest, getAdultSupportRequests } from "@mobile/lib/learning-experience/api";
import { Button, Heading, Notice, Page, lxStyles as styles } from "@mobile/components/learning-experience/ui";

/** Support requests the active learner sent to this grown-up (web /parent/support-requests). */
export function ParentSupportRequests() {
  const t = useTranslations("learningExperience");
  const { activeLearnerId } = useApp();
  const [requests, setRequests] = React.useState<Array<{ shareId: string; state: string; subjectKind: string }>>([]);
  React.useEffect(() => {
    if (!activeLearnerId) { setRequests([]); return; }
    void getAdultSupportRequests(activeLearnerId).then((result) => result.ok && setRequests(result.data.requests.map((share) => ({
      shareId: share.id, state: share.ackStatus, subjectKind: share.subjectKind,
    }))));
  }, [activeLearnerId]);
  return <Page title={t("supportRequests.title")}><Text style={styles.body}>{t("supportRequests.description")}</Text>{requests.length ? requests.map((request) => <View key={request.shareId} style={styles.card}><Heading>{t(`supportRequests.audiences.${request.subjectKind}`)}</Heading><Text style={styles.body}>{t(`supportRequests.states.${request.state}`)}</Text><Button label={t("supportRequests.acknowledge")} onPress={() => activeLearnerId && void acknowledgeSupportRequest(activeLearnerId, request.shareId).then((result) => result.ok && setRequests((old) => old.filter((item) => item.shareId !== request.shareId)))} /></View>) : <Notice>{t("supportRequests.empty")}</Notice>}</Page>;
}
