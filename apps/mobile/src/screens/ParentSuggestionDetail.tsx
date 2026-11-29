import * as React from "react";
import { DifficultyDecision } from "@mobile/components/DifficultyDecision";
import { PlacementInUse } from "@mobile/components/PlacementInUse";
import { View } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useGuardianLearners } from "@mobile/components/LearnerPicker";
import { decideProfileRecommendation, amendProfileRecommendation, dismissProfileRecommendationForNow, decisionConflict, suppressionActive, listRecommendationEngagements, type RecommendationEngagement, type ProfileRecommendation } from "@/lib/api/recommendation-approvals";
import type { Result } from "@/lib/contracts/types";
import { renderSuggestionValue, useSuggestionConnection, validSuggestionId, type ParentSuggestion } from "@mobile/lib/parentSuggestions";
import { SuggestionButton, SuggestionChange, SuggestionState, suggestionStyles as s, useSuggestionsWithFollowUps } from "./ParentSuggestions";

type Decision = "approve" | "amend" | "decline" | "notNow";
type Attempt = { decision: Decision; value: string };

export function ParentSuggestionDetail() {
  const intent = useRouteIntent("parent-suggestion-detail");
  const learnerId = intent?.params.learnerId ?? "";
  const id = intent?.query.recommendation ?? "";
  const roster = useGuardianLearners({ permission: "caregiver.recommendations.view" });
  if (roster.loading) return <SuggestionState kind="loading" />;
  if (!validSuggestionId(id) || !roster.permitted || !roster.list.some(row => row.id === learnerId)) return <SuggestionState kind="notFound" />;
  return <SuggestionDetailContent key={`${learnerId}:${id}`} learnerId={learnerId} id={id} />;
}

export function SuggestionDetailContent({ learnerId, id }: { learnerId: string; id: string }) {
  const { navigate } = useApp();
  const t = useTranslations("mobile.pages.parentSuggestions");
  const connection = useSuggestionConnection();
  const validId = validSuggestionId(id);
  const { result, reload } = useSuggestionsWithFollowUps(validId ? learnerId : "", connection.offline);
  const [mode, setMode] = React.useState<Decision | null>(null);
  const [value, setValue] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const locked = React.useRef(false);
  const mounted = React.useRef(true);
  const [receipt, setReceipt] = React.useState<ParentSuggestion | null>(null);
  const [state, setState] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState<string | undefined>();
  const [attempt, setAttempt] = React.useState<(Attempt & { recommendation: ParentSuggestion }) | null>(null);
  const [engagements, setEngagements] = React.useState<RecommendationEngagement[]>([]);
  const row: ParentSuggestion | undefined = (result?.status === "success" && Array.isArray(result.data) ? result.data.find(rec => rec.id === id && rec.learnerId === learnerId) : undefined) ?? attempt?.recommendation;
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  React.useEffect(() => {
    let alive = true;
    setEngagements([]);
    if (row && !connection.offline) void listRecommendationEngagements(id).then(r => {
      if (alive && r.status === "success") setEngagements((r.data ?? []).filter(e => e.recommendationId === id && e.learnerId === learnerId));
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [id, learnerId, row, receipt, connection.offline]);
  const retryRead = () => { connection.refresh(); setState(null); setReason(undefined); setAttempt(null); setMode(null); reload(); };
  const retryConnection = () => { if (attempt) connection.refresh(); else retryRead(); };

  const submit = async (next: Attempt) => {
    if (locked.current || connection.refresh() || !row || row.safety.affectsIEP || row.decisionScope === "school_governed" || row.status !== "PENDING") return;
    locked.current = true;
    setBusy(true);
    setAttempt({ ...next, recommendation: row });
    setState(null);
    setReason(undefined);
    let response: Result<ProfileRecommendation | null>;
    try {
      response = next.decision === "amend" ? await amendProfileRecommendation(id, next.value)
        : next.decision === "notNow" ? await dismissProfileRecommendationForNow(id)
          : await decideProfileRecommendation(id, next.decision === "approve" ? "accept" : "decline");
    } catch {
      response = { status: "error", error: { code: "SERVICE_UNREACHABLE" } } as Result<ProfileRecommendation | null>;
    }
    locked.current = false;
    if (!mounted.current) return;
    setBusy(false);
    if (response.status === "success") {
      const confirmed = response.data;
      if (confirmed && confirmed.id === id && confirmed.learnerId === learnerId && ["APPROVED", "AMENDED", "DECLINED", "APPLIED", "FAILED"].includes(confirmed.status)) {
        setReceipt(confirmed);
        setMode(null);
        setAttempt(null);
      } else setState("unknownAck");
      return;
    }
    if (response.status !== "error") { setState("unknownAck"); return; }
    const conflict = decisionConflict(response);
    const code = response.error?.code ?? "";
    const policy = response.error?.details?.error;
    setReason(typeof policy === "string" ? policy : code);
    setState(conflict === "already_decided" ? "elsewhere" : conflict === "stale_recommendation" ? "stale"
      : policy === "school_governed_decision" || code === "school_governed_decision" ? "school"
        : code === "SVC_403" || code === "FORBIDDEN" || code === "RECOMMENDATIONS_FORBIDDEN" ? "notAllowed"
          : code === "SVC_404" ? "notFound"
            : ["SERVICE_UNREACHABLE", "NETWORK_ERROR", "TIMEOUT", "REQUEST_TIMEOUT"].includes(code) ? "unknownAck" : "failed");
  };

  const back = <SuggestionButton id="suggestions-back" label={t("back")} disabled={busy} onPress={() => navigate("parent-suggestions")} />;
  if (!validId) return <SuggestionState kind="notFound" />;
  if (connection.offline && !row && !receipt) return <SuggestionState kind="offline" onRetry={retryConnection} />;
  if (!receipt && !row && (!result || result.status === "loading")) return <SuggestionState kind="loading" />;
  if (!receipt && !row && result?.status === "error") {
    const code = result.error?.code;
    return <SuggestionState kind={code === "SERVICE_UNCONFIGURED" ? "notConfigured" : code === "RECOMMENDATIONS_FORBIDDEN" || code === "FORBIDDEN" ? "denied" : "unavailable"} reason={code} onRetry={retryRead} />;
  }
  if (!receipt && !row && !Array.isArray(result?.data)) return <SuggestionState kind="unavailable" onRetry={retryRead} />;
  if (!receipt && !row) return <View><SuggestionState kind="notFound" />{back}</View>;
  const history = engagements.length ? <View testID="suggestions-history" style={s.panel}><Text style={s.heading}>{t("history")}</Text>{engagements.map(e => <View key={e.id} testID={`suggestions-engagement-${e.id}`}><Text style={s.text}>{e.actorRole} · {e.kind} · {e.createdAt}</Text>{e.body ? <Text style={s.text}>{e.body}</Text> : null}</View>)}</View> : null;
  if (receipt) return <View testID="suggestions-confirmed" style={s.stack}>
    <Text style={s.heading}>{t("receipt")}</Text><Text style={s.text}>{receipt.title}</Text>
    <SuggestionState kind={receipt.status === "APPLIED" ? "applied" : receipt.status === "FAILED" ? "applyFailed" : receipt.status === "DECLINED" ? "declined" : receipt.status === "AMENDED" ? "amended" : "approved"} />
    {renderSuggestionValue(receipt.amendedValue) !== null ? <Text testID="suggestions-amended-value" style={s.text}>{renderSuggestionValue(receipt.amendedValue)}</Text> : null}
    {receipt.decidedRole ? <Text testID="suggestions-decidedRole" style={s.text}>{receipt.decidedRole}</Text> : null}
    {receipt.decidedAt ? <Text testID="suggestions-decidedAt" style={s.text}>{receipt.decidedAt}</Text> : null}
    {suppressionActive(receipt) ? <Text testID="suggestions-suppressed" style={s.text}>{t("suppressed")}</Text> : null}{history}{back}
  </View>;
  if (!row) return null;
  if (row.difficultyDecision) return <View testID="suggestions-detail" style={s.stack}>
    <Text style={s.heading}>{row.title}</Text><Text style={s.text}>{row.parentSummary}</Text>
    <DifficultyDecision key={row.id} row={row} offline={connection.offline} reload={reload} />
    {history}{back}
  </View>;
  const status: string = row.status;
  const terminal = state && !["failed", "unknownAck"].includes(state);
  const blocked = row.safety.affectsIEP ? "iep" : row.decisionScope === "school_governed" ? "school" : status === "EXPIRED" ? "expired" : status !== "PENDING" ? "notFound" : null;
  return <View testID="suggestions-detail" style={s.stack}>
    <Text style={s.heading}>{row.title}</Text><Text style={s.heading}>{t("why")}</Text><Text testID="suggestions-why" style={s.text}>{row.parentSummary}</Text>
    <SuggestionChange from={row.currentValue} to={row.proposedValue} />
    <PlacementInUse recommendation={row} />
    <Text style={s.text}>{t("declineEffect")}</Text><Text style={s.text}>{t("approvalRule")}</Text>
    {connection.offline ? <SuggestionState kind="offline" onRetry={retryConnection} /> : null}
    {state ? <SuggestionState kind={state} reason={reason} onRetry={state === "stale" ? retryRead : undefined} /> : null}
    {blocked ? <SuggestionState kind={blocked} /> : null}
    {!blocked && !terminal ? <View testID="suggestions-actions" style={s.stack}>
      {(["approve", "amend", "decline", "notNow"] as const).map(decision => <SuggestionButton key={decision} id={`suggestions-${decision}`} label={t(busy ? "saving" : decision)} primary={decision === "approve"} busy={busy} disabled={connection.offline || !!attempt} onPress={() => setMode(decision)} />)}
      {mode && !attempt ? <View testID="suggestions-confirm-step" style={s.panel}>
        <Text style={s.text}>{t("confirm")}</Text>
        {mode === "amend" ? <><Text nativeID="suggestion-amend-label" style={s.text}>{t("amendLabel")}</Text><TextInput testID="suggestions-amend-input" accessibilityLabel={t("amendLabel")} accessibilityLabelledBy="suggestion-amend-label" value={value} onChangeText={setValue} multiline editable={!busy && !connection.offline} style={s.input} /></> : null}
        <SuggestionButton id="suggestions-submit" label={t(busy ? "saving" : "confirm")} primary busy={busy} disabled={connection.offline || (mode === "amend" && !value.trim())} onPress={() => { void submit({ decision: mode, value: value.trim() }); }} />
        <SuggestionButton id="suggestions-cancel" label={t("cancel")} disabled={connection.offline} busy={busy} onPress={() => setMode(null)} />
      </View> : null}
      {attempt && !busy ? <SuggestionButton id="suggestions-write-retry" label={t("retry")} disabled={connection.offline} onPress={() => { void submit(attempt); }} /> : null}
    </View> : null}
    {history}{back}
  </View>;
}
