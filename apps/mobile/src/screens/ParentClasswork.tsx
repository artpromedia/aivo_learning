import { StyleSheet, View } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, SPACE, useSizeClass } from "@mobile/theme";
import { getParentClasswork, type ParentClassworkView } from "@/lib/api/classroom-sync";
import { useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import {
  ListGroup,
  ListGroupRow,
  ParentPage,
  ParentResultPanel,
  StatusPill,
  resultState,
} from "@mobile/components/mobile-parent";

export function ParentClasswork({ tablet }: { tablet?: boolean }) {
  const intent = useRouteIntent("parent-classwork");
  const t = useTranslations("parent.classwork");
  const tShared = useTranslations("integrations.classroomSync");
  const learnerId = intent?.params.learnerId ?? intent?.learnerContext ?? "";
  const sizeClass = useSizeClass();
  const wide = tablet ?? sizeClass !== "compact";

  const view = useData<ParentClassworkView | undefined>(
    () => getParentClasswork(learnerId),
    [learnerId],
    undefined as never,
  );
  const state = resultState(view, { isEmpty: (data) => !data || data.entries.length === 0 });
  const resultPanelKind = state.kind;

  return (
    <View style={[styles.container, wide && styles.wide]}>
      <ParentPage title={t("title")} subtitle={t("subtitle")} connection={state.connection}>
        {resultPanelKind ? (
          <ParentResultPanel kind={resultPanelKind} onRetry={state.onRetry} testID="parent-classwork-state" />
        ) : view.status === "success" && view.data ? (
          <View style={styles.content}>
            {(() => {
              const data = view.data!;
              const behind = data.updatedAt
                ? Date.now() - new Date(data.updatedAt).getTime() > 48 * 3600_000
                : true;
              return (
                <>
                  <Text style={styles.freshness} accessibilityRole="text">
                    {data.updatedAt
                      ? behind
                        ? t("mayBeBehind", { when: new Date(data.updatedAt).toLocaleString() })
                        : t("updatedAt", { when: new Date(data.updatedAt).toLocaleString() })
                      : t("noUpdatesYet")}
                  </Text>
                  <ListGroup testID="parent-classwork-list">
                    {data.entries.map((entry) => {
                      const sourceLabel = entry.sourceStatus
                        ? entry.sourceStatus === "TURNED_IN"
                          ? tShared("source.TURNED_IN")
                          : entry.sourceStatus === "RETURNED"
                            ? tShared("source.RETURNED")
                            : tShared("source.ASSIGNED")
                        : undefined;
                      const practiceLabel = entry.practiceStatus === "COMPLETE"
                        ? tShared("practice.COMPLETE")
                        : entry.practiceStatus === "IN_PROGRESS"
                          ? tShared("practice.IN_PROGRESS")
                          : tShared("practice.NOT_STARTED");
                      return (
                        <ListGroupRow
                          key={entry.id}
                          title={entry.title ?? t("untitled")}
                          meta={entry.courseName ?? undefined}
                          trailing={
                            <View style={styles.pills}>
                              {sourceLabel ? (
                                <StatusPill
                                  label={sourceLabel}
                                  tone={entry.sourceStatus === "TURNED_IN" || entry.sourceStatus === "RETURNED" ? "ok" : "neutral"}
                                />
                              ) : null}
                              <StatusPill
                                label={practiceLabel}
                                tone={entry.practiceStatus === "COMPLETE" ? "ok" : entry.practiceStatus === "IN_PROGRESS" ? "info" : "neutral"}
                              />
                            </View>
                          }
                        />
                      );
                    })}
                  </ListGroup>
                </>
              );
            })()}
          </View>
        ) : null}
      </ParentPage>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%" },
  wide: { maxWidth: 760 },
  content: { gap: SPACE.md },
  freshness: { color: C.muted, fontFamily: FONT.bodyMd, fontSize: 12 },
  pills: { alignItems: "flex-end", gap: SPACE.xs },
});
