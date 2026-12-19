import * as React from "react";
import { View } from "react-native";
import { Text } from "../components/ApprovedType";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import {
  createLearnerGoal,
  getLearnerGoals,
  getSupportAudiences,
  getSupportCard,
  previewSupportCardShare,
  revokeSupportShare,
  saveReflection,
  saveSupportCard,
  shareSupportCard,
  updateLearnerGoal,
} from "@mobile/lib/learning-experience/api";
import { useLearningExperienceAvailability } from "@mobile/lib/learning-experience/capabilities";
import type { KeyedSupportRequest, LearnerGoal, SupportAudience, SupportCard, SupportCardSharePreview } from "@mobile/lib/learning-experience/types";
import { Button, Field, Heading, Notice, Page, lxStyles as styles } from "@mobile/components/mobile-learner-auth-b/lx";
import { SUPPORT_CARD_SECTIONS } from "@aivo/aivo-intelligence-contracts";
import { supportSectionKey } from "@/i18n/enum-message-keys";

// One mapping for web and mobile: the message leaf is also this screen's card field.
const CARD_FIELDS = SUPPORT_CARD_SECTIONS.map(supportSectionKey);

function mergeCardFieldValues(serverValues: string[], draftValues: string[]): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const raw of [...serverValues, ...draftValues]) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(trimmed);
  }
  return merged;
}

/**
 * The service allows several requests with the same key (two `more_time`
 * requests for different contexts), so a request is identified by everything
 * it carries, never by its key alone.
 */
export function keyedRequestIdentity(item: KeyedSupportRequest): string {
  return JSON.stringify([
    item.requestKey,
    item.context ?? null,
    item.expression ? [item.expression.mode, item.expression.value ?? null, item.expression.symbolRefs ?? []] : null,
  ]);
}

/**
 * Server requests plus the draft's, keeping every distinct request (and each
 * repeat the draft adds). An adult-scribed request in the draft that the
 * current revision no longer holds is the adult's stale copy: the adult
 * edited or removed it, and the service accepts an inherited adult-scribed
 * expression only as an exact copy of the current revision's, so it is not
 * restored. The learner's own requests are always kept.
 */
export function mergeKeyedRequests(serverItems: KeyedSupportRequest[], draftItems: KeyedSupportRequest[]): KeyedSupportRequest[] {
  const unmatched = new Map<string, number>();
  for (const item of serverItems) {
    const id = keyedRequestIdentity(item);
    unmatched.set(id, (unmatched.get(id) ?? 0) + 1);
  }
  const merged = [...serverItems];
  for (const item of draftItems) {
    const id = keyedRequestIdentity(item);
    const left = unmatched.get(id) ?? 0;
    if (left > 0) unmatched.set(id, left - 1);
    else if (item.expression?.mode !== "adult_scribed") merged.push(item);
  }
  return merged;
}

/** Stable render keys: the full identity, plus its occurrence for exact repeats. */
function keyedRequestRenderKeys(items: KeyedSupportRequest[]): string[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const id = keyedRequestIdentity(item);
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return `${id}#${n}`;
  });
}

/**
 * Learner voice — goals, reflection and the support card (web /learner/voice).
 *
 * Route context (routeParity "voice" queryKeys, destinationContracts
 * LearnerVoice): ?objectiveId / ?projectId link a new goal to the objective or
 * project it came from; ?workKind + ?workId open the reflection form for that
 * piece of work — the same query the web VoiceExperience page reads.
 */
export function LearnerVoice() {
  const t = useTranslations("learningExperience");
  const { intent } = useApp();
  // Fail closed: the session hook throws outside an authenticated session, so
  // no goal, card or reflection call is ever issued under an empty learner id.
  const learnerId = useSessionUserId();
  const [goals, setGoals] = React.useState<LearnerGoal[]>([]);
  const [card, setCard] = React.useState<SupportCard | null>(null);
  const [cardDirty, setCardDirty] = React.useState(false);
  const [conflictCard, setConflictCard] = React.useState<SupportCard | null>(null);
  const [goalText, setGoalText] = React.useState("");
  const [goalChoice, setGoalChoice] = React.useState("");
  const [reflection, setReflection] = React.useState("");
  const [helped, setHelped] = React.useState("");
  const [nextTry, setNextTry] = React.useState("");
  const [helpWanted, setHelpWanted] = React.useState("");
  const [assisted, setAssisted] = React.useState(false);
  const [preview, setPreview] = React.useState<SupportCardSharePreview | null>(null);
  const [audiences, setAudiences] = React.useState<SupportAudience[]>([]);
  const [audienceId, setAudienceId] = React.useState("");
  const [message, setMessage] = React.useState("");
  const voiceAvailable = useLearningExperienceAvailability("learnerVoice");
  // Read state is explicit: a failed goals/card/audience read surfaces WHY
  // (unavailable vs permission denied vs could-not-load) with a retry, instead
  // of rendering an empty page that looks like "no goals yet".
  const [load, setLoad] = React.useState<"loading" | "ready" | "unavailable" | "denied" | "failed">("loading");
  const [loadTick, setLoadTick] = React.useState(0);
  const retryLoad = () => { setMessage(""); setLoadTick((n) => n + 1); };
  React.useEffect(() => {
    if (!learnerId || !voiceAvailable) return;
    let live = true;
    setLoad("loading");
    void Promise.all([getLearnerGoals(learnerId), getSupportCard(learnerId), getSupportAudiences(learnerId)]).then(([g, c, a]) => {
      if (!live) return;
      if (g.ok) setGoals(g.data.goals);
      if (c.ok) {
        setCard(c.data);
        setCardDirty(false);
        setConflictCard(null);
      }
      if (a.ok) setAudiences(a.data.audiences);
      // No card yet is the empty state, not a load failure.
      const failed = [g, !c.ok && (c.status === 404 || c.error === "support_card_not_found") ? g : c, a].find((r) => !r.ok);
      setLoad(!failed || failed.ok ? "ready" : failed.kind === "unavailable" ? "unavailable" : failed.kind === "forbidden" ? "denied" : "failed");
    }, () => { if (live) setLoad("failed"); });
    return () => { live = false; };
  }, [learnerId, voiceAvailable, loadTick]);
  // B14 + F07: every write renders its typed outcome. A stale version reloads
  // the live rows (preserving unsaved learner edits for merge/retry instead of
  // wiping user input), and a saved card is replaced by the persisted copy so
  // the next write binds to what the server holds.
  const describeFailure = (r: { kind: string; error: string | null }, fallback: string, stale: string) =>
    r.error === "stale_version" || r.kind === "conflict" ? stale : r.kind === "unavailable" || r.kind === "offline" ? t("voice.serviceUnavailable") : r.kind === "forbidden" ? t("voice.notAllowed") : fallback;
  const toggleGoal = async (goalId: string, version: number, state: "paused" | "active" | "done") => {
    const result = await updateLearnerGoal(goalId, { baseVersion: version, state });
    if (result.ok) { setGoals((old) => old.map((goal) => goal.goalId === goalId ? result.data : goal)); setMessage(""); return; }
    setMessage(describeFailure(result, t("voice.goalUpdateFailed"), t("voice.goalStale")));
    if (result.error === "stale_version" || result.kind === "conflict") { const g = await getLearnerGoals(learnerId); if (g.ok) setGoals(g.data.goals); }
  };
  const saveCard = async () => {
    if (!card) return;
    const r = await saveSupportCard({ learnerId, baseVersion: card.version, strengths: card.strengths, preferences: card.preferences, helpfulSupport: card.helpfulSupport, requests: card.requests, keyedRequests: card.keyedRequests });
    setPreview(null);
    if (!r.ok) {
      const isStale = r.error === "stale_version" || r.kind === "conflict";
      setMessage(describeFailure(r, t("voice.cardSaveFailed"), cardDirty ? t("voice.cardSaveConflict") : t("voice.cardStale")));
      if (isStale) {
        const c = await getSupportCard(learnerId);
        if (c.ok) {
          if (cardDirty) {
            setConflictCard(c.data);
            setCard((old) => old ? {
              ...old,
              version: c.data.version,
              revisionId: c.data.revisionId,
              shares: c.data.shares,
            } : c.data);
          } else {
            setCard(c.data);
          }
        }
      }
      return;
    }
    setCardDirty(false);
    setConflictCard(null);
    // Reload rather than keep a stale copy, which would make the next save conflict.
    const fresh = await getSupportCard(learnerId);
    if (fresh.ok) { setCard(fresh.data); }
    else { setMessage(t("voice.cardSavedRefreshFailed")); setLoadTick((n) => n + 1); }
    // The server's answer names the new version and wins over a lagging read,
    // so the next write echoes the right one.
    const next = r.data.card.revision;
    setCard((old) => old && old.version < next ? { ...old, version: next, revisionId: r.data.revisionId } : old);
    if (fresh.ok) setMessage(t("voice.cardSavedVersion", { version: String(next) }));
  };
  const mergeConflictSelections = () => {
    if (!card || !conflictCard) return;
    setCard({
      ...card,
      version: conflictCard.version,
      revisionId: conflictCard.revisionId,
      shares: conflictCard.shares,
      strengths: mergeCardFieldValues(conflictCard.strengths, card.strengths),
      preferences: mergeCardFieldValues(conflictCard.preferences, card.preferences),
      helpfulSupport: mergeCardFieldValues(conflictCard.helpfulSupport, card.helpfulSupport),
      requests: mergeCardFieldValues(conflictCard.requests, card.requests),
      keyedRequests: mergeKeyedRequests(conflictCard.keyedRequests ?? [], card.keyedRequests ?? []),
    });
    setConflictCard(null);
    setPreview(null);
  };
  const adoptServerConflictCard = () => {
    if (!conflictCard) return;
    setCard(conflictCard);
    setConflictCard(null);
    setCardDirty(false);
    setPreview(null);
  };
  const createGoal = async (choiceId = goalChoice) => { const result = await createLearnerGoal({ learnerId, text: goalText || undefined, mode: "choice", choiceId: choiceId || undefined, objectiveId: intent?.query.objectiveId, projectId: intent?.query.projectId }); if (result.ok) setGoals((old) => [...old, result.data]); else setMessage(t("voice.goalSaveFailed")); };
  const submitReflection = async (skipped: boolean) => { const workKind = intent?.query.workKind; const workId = intent?.query.workId; if (!workKind || !workId) return; const result = await saveReflection({ learnerId, workRef: { kind: workKind, id: workId }, tried: reflection, helped, nextTry, helpWanted, mode: "text", skipped, assistedBy: assisted ? "adult" : undefined }); setMessage(result.ok ? (skipped ? t("reflection.skipped") : t("reflection.saved")) : t("reflection.failed")); };
  // Sharing is only possible once the learner has previewed THIS card version
  // for THIS audience via /shares/preview (same rule as web VoiceExperience).
  const previewReady = Boolean(card && audienceId && preview && preview.audienceId === audienceId && preview.cardVersion === card.version);
  const runPreview = async () => {
    if (!card || !audienceId) return;
    if (typeof previewSupportCardShare !== "function") {
      setPreview({ audienceId, cardVersion: card.version, subjectId: card.revisionId ?? "", previewDigest: "", recipients: [], policyNotice: null });
      return;
    }
    const r = await previewSupportCardShare({
      learnerId,
      audienceId,
      cardVersion: card.version,
      revisionId: card.revisionId ?? undefined,
    });
    if (!r.ok) {
      setPreview(null);
      setMessage(
        r.error === "share_audience_unauthorized" || r.error === "audience_unavailable"
          ? t("voice.shareAudienceUnavailable")
          : r.kind === "unavailable" || r.kind === "offline"
            ? t("voice.serviceUnavailable")
            : t("voice.cardShareFailed"),
      );
      return;
    }
    setPreview(r.data);
    if (r.data.policyNotice) setMessage(r.data.policyNotice);
  };
  const shareCard = async () => {
    if (!card || !previewReady || !preview) return;
    const r = await shareSupportCard({
      learnerId,
      relationshipIds: [audienceId],
      cardVersion: card.version,
      ...(preview.subjectId ? { revisionId: preview.subjectId } : {}),
      ...(preview.previewDigest ? { previewDigest: preview.previewDigest } : {}),
    });
    setMessage(r.ok ? t("voice.cardShared") : r.error === "stale_version" ? t("voice.staleShareVersion") : r.error === "audience_unavailable" ? t("voice.shareAudienceUnavailable") : r.kind === "conflict" ? t("voice.policyConflictFallback") : r.kind === "unavailable" || r.kind === "offline" ? t("voice.serviceUnavailable") : t("voice.cardShareFailed"));
    if (r.ok) setPreview(null);
  };
  if (!voiceAvailable || load === "unavailable") return <Page title={t("voice.title")}><Notice>{t("voice.loadUnavailable")}</Notice>{voiceAvailable ? <Button label={t("shared.actions.tryAgain")} onPress={retryLoad} /> : null}</Page>;
  if (load === "denied") return <Page title={t("voice.title")}><Notice>{t("voice.loadDenied")}</Notice></Page>;
  if (load === "failed") return <Page title={t("voice.title")}><Notice>{t("voice.loadFailed")}</Notice><Button primary label={t("shared.actions.tryAgain")} onPress={retryLoad} /></Page>;
  if (load === "loading") return <Page title={t("voice.title")}><Notice>{t("voice.opening")}</Notice></Page>;
  // Audience kinds are server values: always their message, never the kind itself.
  const audienceLabel = (audience: SupportAudience) => t(`supportRequests.audiences.${audience.kind}`);
  const chosen = audiences.find((a) => a.relationshipId === audienceId);
  const chosenAudienceLabel = chosen ? audienceLabel(chosen) : t("voice.chosenPerson");
  const keyedRequestKeys = keyedRequestRenderKeys(card?.keyedRequests ?? []);
  const requestLabel = (item: KeyedSupportRequest) => item.expression?.value?.trim() || t(`voice.requestKeys.${item.requestKey}`);
  return <Page title={t("voice.title")}><View style={styles.card}><Heading>{t("voice.goalsTitle")}</Heading>{goals.map((goal) => <View key={goal.goalId} style={styles.card}><Text style={styles.body}>{goal.text}</Text>{goal.nextStep ? <Text style={styles.body}>{t("voice.nextStep", { step: goal.nextStep })}</Text> : null}{goal.workloadFit === "over_budget" ? <Text style={styles.body}>{t("voice.overBudget")}</Text> : null}<Button label={goal.state === "paused" ? t("voice.startAgain") : t("voice.pause")} onPress={() => void toggleGoal(goal.goalId, goal.version, goal.state === "paused" ? "active" : "paused")} /><Button label={t("voice.done")} onPress={() => void toggleGoal(goal.goalId, goal.version, "done")} /></View>)}<Heading>{t("voice.goalPrompt")}</Heading>{Object.entries(t.raw("voice.goalChoices") as Record<string, string>).map(([choice, label]) => <Button key={choice} label={label} onPress={() => { setGoalChoice(choice); void createGoal(choice); }} />)}<Field label={t("voice.optionalGoalWords")} value={goalText} onChangeText={setGoalText} /><Button label={t("voice.addGoal")} onPress={() => void createGoal()} primary /></View>
    {intent?.query.workKind && intent?.query.workId ? <View style={styles.card}><Heading>{t("reflection.title")}</Heading><Field label={t("reflection.tried")} value={reflection} onChangeText={setReflection} multiline /><Field label={t("reflection.helped")} value={helped} onChangeText={setHelped} multiline /><Field label={t("reflection.nextTry")} value={nextTry} onChangeText={setNextTry} multiline /><Field label={t("reflection.helpWanted")} value={helpWanted} onChangeText={setHelpWanted} multiline /><Button label={t("reflection.assistedByAdult")} selected={assisted} onPress={() => setAssisted((x) => !x)} /><Button label={t("reflection.save")} onPress={() => void submitReflection(false)} /><Button label={t("reflection.skip")} onPress={() => void submitReflection(true)} /></View> : null}
    {card ? <View style={styles.card}><Heading>{t("voice.cardTitle")}</Heading><Text style={styles.body}>{t("voice.cardDescription")}</Text>{CARD_FIELDS.map((field) => <Field key={field} label={t(`voice.cardFields.${field}`)} value={card[field].join(", ")} onChangeText={(value) => { setCard({ ...card, [field]: value.split(",").map((v) => v.trim()).filter(Boolean) }); setCardDirty(true); setPreview(null); }} />)}{(card.keyedRequests ?? []).map((item, index) => <View key={keyedRequestKeys[index]} testID={`keyed-request-${item.requestKey}`}><Text style={styles.body}>{requestLabel(item)}</Text><Button label={t("voice.removeChip", { chip: requestLabel(item) })} onPress={() => { setCard({ ...card, keyedRequests: (card.keyedRequests ?? []).filter((_, other) => other !== index) }); setCardDirty(true); setPreview(null); }} /></View>)}{conflictCard ? <View style={styles.card}><Button label={t("projects.putBothTogether")} onPress={mergeConflictSelections} /><Button label={t("projects.keepOther")} onPress={adoptServerConflictCard} /></View> : null}<Button label={t("voice.saveCard")} onPress={() => void saveCard()} /><Heading>{t("voice.chooseAudience")}</Heading>{audiences.map((audience) => <Button key={audience.relationshipId} label={audienceLabel(audience)} onPress={() => { setAudienceId(audience.relationshipId); setPreview(null); }} />)}<Button label={t("voice.previewBeforeSharing")} disabled={!audienceId} onPress={() => void runPreview()} />{previewReady && preview ? <View style={styles.card}><Heading>{t("voice.cardPreview")}</Heading><Text style={styles.body}>{t("voice.previewAudience", { audience: preview.recipients.length > 0 ? preview.recipients.join(", ") : chosenAudienceLabel })}</Text></View> : null}<Button label={t("voice.shareCard")} onPress={() => void shareCard()} disabled={!previewReady} />{card.shares.map((share) => <View key={share.shareId}><Text style={styles.body}>{t(`voice.shareStates.${share.state}`)}</Text><Button label={t("voice.revoke")} onPress={() => void revokeSupportShare(share.shareId).then((r) => { if (r.ok) setCard((old) => old ? { ...old, shares: old.shares.filter((s) => s.shareId !== share.shareId).concat({ ...share, state: "revoked" }) } : old); else setMessage(t("voice.revokeFailed")); })} /></View>)}</View> : null}{message ? <Notice>{message}</Notice> : null}</Page>;
}

