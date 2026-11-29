import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { PlacementInUse } from "@mobile/components/PlacementInUse";
import { resolveDeepRoute } from "@mobile/routeParity";
import { renderSuggestionValue, usePendingSuggestions, useSuggestionConnection } from "@mobile/lib/parentSuggestions";
import { listPendingProfileRecommendations, type ProfileRecommendation } from "@/lib/api/recommendation-approvals";
import type { Result } from "@/lib/contracts/types";

export function ParentSuggestions() {
  const t = useTranslations("mobile.pages.parentSuggestions");
  const roster = useGuardianLearners({ permission: "caregiver.recommendations.view" });
  return <View testID="suggestions-root"><Text style={suggestionStyles.heading}>{t("title")}</Text>
    <LearnerSwitcher list={roster.list} activeId={roster.activeId} onPick={roster.setActiveLearnerId} />
    <ScopeGate scope={roster.scope} noAccess={roster.noAccess} mustChoose={roster.mustChoose} hasActive={!!roster.active} permitted={roster.permitted} loading={roster.loading} sectionKey="notifications">
      {roster.active ? <SuggestionEntriesWithFollowUps learnerId={roster.active.id} /> : null}
    </ScopeGate>
  </View>;
}

export function SuggestionButton({ id, label, onPress, disabled = false, busy = false, primary = false }: { id: string; label: string; onPress: () => void; disabled?: boolean; busy?: boolean; primary?: boolean }) {
  const [focused, setFocused] = React.useState(false);
  return <Pressable testID={id} accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={[suggestionStyles.button, primary && suggestionStyles.primary, focused && suggestionStyles.focus, (disabled || busy) && suggestionStyles.disabled]}>
    <Text style={[suggestionStyles.text, primary && suggestionStyles.primaryText]}>{label}</Text>
  </Pressable>;
}

export function SuggestionState({ kind, reason, onRetry }: { kind: string; reason?: string; onRetry?: () => void }) {
  const t = useTranslations("mobile.pages.parentSuggestions");
  return <View testID={`suggestions-${kind}`} style={suggestionStyles.panel} accessibilityLiveRegion="polite">
    <Text style={suggestionStyles.text}>{t(kind)}</Text>
    {reason ? <Text testID="suggestions-reason" style={suggestionStyles.text}>{reason}</Text> : null}
    {onRetry ? <SuggestionButton id="suggestions-retry" label={t("retry")} onPress={onRetry} /> : null}
  </View>;
}

export function SuggestionChange({ from, to }: { from: unknown; to: unknown }) {
  const t = useTranslations("mobile.pages.parentSuggestions");
  const before = renderSuggestionValue(from), after = renderSuggestionValue(to);
  return before !== null && after !== null ? <View testID="suggestions-change" style={suggestionStyles.card}>
    <Text style={suggestionStyles.text}>{t("change")}</Text><Text style={suggestionStyles.text}>{t("fromTo", { from: before, to: after })}</Text>
  </View> : null;
}

export function PendingSuggestionEntries({ learnerId }: { learnerId: string }) {
  const connection = useSuggestionConnection();
  const read = usePendingSuggestions(learnerId, connection.offline);
  return <SuggestionEntries learnerId={learnerId} connection={connection} read={read} />;
}

function SuggestionEntriesWithFollowUps({ learnerId }: { learnerId: string }) {
  const connection = useSuggestionConnection();
  const read = useSuggestionsWithFollowUps(learnerId, connection.offline);
  return <SuggestionEntries learnerId={learnerId} connection={connection} read={read} />;
}

export function useSuggestionsWithFollowUps(learnerId: string, offline: boolean) {
  const [revision, setRevision] = React.useState(0);
  const [read, setRead] = React.useState<{ learnerId: string; result: Result<ProfileRecommendation[]> | null }>();
  React.useEffect(() => {
    if (!learnerId || offline) return;
    let active = true;
    setRead({ learnerId, result: null });
    void listPendingProfileRecommendations(learnerId, true).then(result => {
      if (active) setRead({ learnerId, result });
    }).catch(() => {
      if (active) setRead({ learnerId, result: { status: "error", error: {
        code: "RECOMMENDATIONS_UNAVAILABLE", message: "Recommendations are unavailable right now.",
      } } });
    });
    return () => { active = false; };
  }, [learnerId, offline, revision]);
  return { result: read?.learnerId === learnerId ? read.result : null, reload: () => setRevision(v => v + 1) };
}

function SuggestionEntries({ learnerId, connection, read }: {
  learnerId: string;
  connection: ReturnType<typeof useSuggestionConnection>;
  read: ReturnType<typeof usePendingSuggestions>;
}) {
  const { navigate } = useApp();
  const { result, reload } = read;
  const t = useTranslations("mobile.pages.parentSuggestions");
  const retry = () => { connection.refresh(); reload(); };
  if (connection.offline) return <SuggestionState kind="offline" onRetry={retry} />;
  if (!result || result.status === "loading") return <SuggestionState kind="loading" />;
  if (result.status === "error") {
    const code = result.error?.code;
    const kind = code === "SERVICE_UNCONFIGURED" ? "notConfigured" : code === "RECOMMENDATIONS_FORBIDDEN" || code === "FORBIDDEN" ? "denied" : "unavailable";
    return <SuggestionState kind={kind} reason={code} onRetry={retry} />;
  }
  if (!Array.isArray(result.data)) return <SuggestionState kind="unavailable" onRetry={retry} />;
  const rows = result.data.filter(row => row.learnerId === learnerId);
  if (!rows.length) return <SuggestionState kind="empty" />;
  return <View testID="suggestions-list" style={suggestionStyles.stack}>{rows.map(row => <View key={row.id} testID={`suggestion-row-${row.id}`} style={suggestionStyles.card}>
    <Icon name="brain" color={C.actionBg} /><Text style={suggestionStyles.heading}>{row.title}</Text><Text style={suggestionStyles.text}>{row.parentSummary}</Text>
    <SuggestionChange from={row.currentValue} to={row.proposedValue} />
    <PlacementInUse recommendation={row} />
    <SuggestionButton id={`suggestion-open-${row.id}`} label={t("review")} onPress={() => {
      const route = resolveDeepRoute("parent", ["parent", "learners", learnerId], { query: { recommendation: row.id } });
      if (route?.status === "match") navigate(route.intent.screen, { intent: route.intent });
    }} />
  </View>)}</View>;
}

export const suggestionStyles = StyleSheet.create({
  stack: { gap: 12 },
  heading: { fontFamily: FONT.heading, fontSize: 20, color: C.ink, marginBottom: 8 },
  text: { fontFamily: FONT.body, fontSize: 14, lineHeight: 21, color: C.ink },
  panel: { padding: 16, gap: 12, borderWidth: 1, borderColor: C.border, borderRadius: 12, backgroundColor: C.card },
  card: { padding: 12, gap: 8, borderWidth: 1, borderColor: C.border, borderRadius: 8, backgroundColor: C.card },
  button: { minHeight: 44, padding: 12, justifyContent: "center", borderWidth: 1, borderColor: C.border, borderRadius: 6, backgroundColor: C.card },
  primary: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  primaryText: { color: C.actionFg },
  focus: { borderColor: C.actionBg, borderWidth: 2 },
  disabled: { opacity: 0.55 },
  input: { minHeight: 88, padding: 12, borderWidth: 1, borderColor: C.actionBg, borderRadius: 6, color: C.ink, fontSize: 14, textAlignVertical: "top", backgroundColor: C.card },
});
