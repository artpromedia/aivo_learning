import { View } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, SPACE } from "@mobile/theme";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useSupportRequests } from "@/hooks/useSupportRequests";
import {
  ListGroup,
  ListGroupRow,
  ParentPage,
  ParentResultPanel,
  StatusPill,
} from "@mobile/components/mobile-parent";
import { MobileButton } from "@mobile/components/mobile-foundation";

export function ParentSupportRequests() {
  const { activeLearnerId, role } = useApp();
  const actorId = useSessionUserId();
  return <SupportInbox key={JSON.stringify([actorId, role, activeLearnerId])} learnerId={activeLearnerId} />;
}

function SupportInbox({ learnerId }: { learnerId: string | null }) {
  const t = useTranslations("learningExperience");
  const { entries, reload, acknowledge, ackState, loading, acknowledging } =
    useSupportRequests(learnerId ? [learnerId] : []);
  const entry = learnerId ? entries[learnerId] : undefined;
  const entryStale = !!entry && entry.state !== "ready";

  return (
    <ParentPage
      title={t("supportRequests.title")}
      subtitle={t("supportRequests.description")}
      actions={learnerId ? (
        <MobileButton
          label={t("supportRequests.refresh")}
          disabled={loading || acknowledging}
          loading={loading}
          onPress={() => void reload()}
        />
      ) : undefined}
    >
      {!learnerId ? (
        <ParentResultPanel kind="empty" title={t("supportRequests.selectLearner")} />
      ) : loading || entry?.state === "loading" ? (
        <ParentResultPanel kind="loading" reason={t("supportRequests.loading")} />
      ) : entry?.state === "denied" ? (
        <ParentResultPanel kind="permission" title={t("supportRequests.denied")} />
      ) : entry?.state === "unavailable" && entry.shares.length === 0 ? (
        <ParentResultPanel
          kind="error"
          title={t("supportRequests.unavailable")}
          onRetry={() => void reload()}
        />
      ) : entry?.state === "ready" && entry.shares.length === 0 ? (
        <ParentResultPanel kind="empty" title={t("supportRequests.empty")} />
      ) : entry?.shares.length ? (
        <View style={{ gap: SPACE.md }}>
          {entry.state === "unavailable" ? (
            <ParentResultPanel
              kind="error"
              title={t("supportRequests.unavailable")}
              onRetry={() => void reload()}
            />
          ) : null}
          {entry.shares.map((share) => (
            <ListGroup key={share.id}>
              <ListGroupRow
                title={t("supportRequests.shared")}
                meta={t("supportRequests.status", {
                  state: t(`supportRequests.states.${share.ackStatus === "pending" ? "sent" : share.ackStatus}`),
                })}
                trailing={
                  <StatusPill
                    label={t(`supportRequests.states.${share.ackStatus === "pending" ? "sent" : share.ackStatus}`)}
                    tone={share.ackStatus === "acknowledged" ? "ok" : share.ackStatus === "pending" ? "info" : "neutral"}
                  />
                }
              />
              {entryStale ? (
                <ListGroupRow title={t("supportRequests.stale")} />
              ) : null}
              {(["strengths", "preferences", "usefulSupports", "requests"] as const).flatMap((field) => {
                const values = share.preview[field];
                if (!Array.isArray(values) || !values.length) return [];
                const title = t(`voice.cardFields.${field === "usefulSupports" ? "helpfulSupport" : field}`);
                return values.map((value, index) => {
                  const item = value as { key?: string; expression?: { value?: string }; requestKey?: string };
                  return (
                    <ListGroupRow
                      key={`${field}-${index}`}
                      title={title}
                      meta={item.expression?.value ?? item.key ?? item.requestKey}
                    />
                  );
                });
              })}
              {share.ackStatus === "pending" ? (
                <View style={{ padding: SPACE.sm }}>
                  <MobileButton
                    label={t(ackState(learnerId, share.id) === "pending" ? "supportRequests.ackPending" : "supportRequests.acknowledge")}
                    disabled={loading || entry.state !== "ready" || ackState(learnerId, share.id) === "pending"}
                    onPress={() => void acknowledge(learnerId, share.id)}
                  />
                </View>
              ) : null}
              {ackState(learnerId, share.id) === "failed" ? (
                <Text accessibilityRole="alert" style={{ color: C.ink, fontFamily: FONT.bodyMd }}>
                  {t("supportRequests.ackFailed")}
                </Text>
              ) : null}
            </ListGroup>
          ))}
        </View>
      ) : null}
    </ParentPage>
  );
}
