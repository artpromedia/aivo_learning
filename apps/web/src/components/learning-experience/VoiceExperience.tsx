"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { LearnerExpression, ReflectionPrompt, VoiceShareAudience } from "@aivo/aivo-intelligence-contracts";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { ReflectionForm, type ReflectionAnswers } from "@/components/learning-experience/ReflectionForm";
import {
  createLearnerVoiceGoal,
  createLearnerVoiceShare,
  createSupportCardRevision,
  getLearnerSupportCard,
  getLearnerVoiceOverview,
  previewLearnerVoiceShare,
  revokeLearnerVoiceShare,
  submitLearnerVoiceReflection,
  updateLearnerVoiceGoal,
  type LearnerSupportCard,
  type LearnerVoiceGoal,
  type LearnerVoicePreview,
} from "@/lib/api/learning-experience/learner-voice";
import { newIdempotencyKey } from "@/lib/api/learning-experience/transport";

const GOAL_CHOICES = ["practice", "project", "independent", "help"] as const;
const CARD_FIELDS = ["strengths", "preferences", "helpfulSupport", "requests"] as const;
type CardField = (typeof CARD_FIELDS)[number];

function textExpression(value: string, mode: LearnerExpression["mode"] = "text"): LearnerExpression {
  return { mode, value, symbolRefs: [] };
}

function expressionText(expression: LearnerExpression | null | undefined): string {
  return expression?.value ?? "";
}

function cardFields(card: LearnerSupportCard): Record<CardField, string[]> {
  return {
    strengths: card.strengths.map((item) => expressionText(item.expression) || item.key || ""),
    preferences: card.preferences.map((item) => expressionText(item.expression)),
    helpfulSupport: card.usefulSupports.map((item) => expressionText(item.expression)),
    requests: card.requests.map((item) => expressionText(item.expression) || item.requestKey),
  };
}

function supportCardInput(fields: Record<CardField, string[]>) {
  return {
    strengths: fields.strengths.filter(Boolean).map((value) => ({ key: null, expression: textExpression(value) })),
    preferences: fields.preferences.filter(Boolean).map((value) => ({ context: "general", expression: textExpression(value) })),
    usefulSupports: fields.helpfulSupport.filter(Boolean).map((value) => ({ expression: textExpression(value), example: null })),
    requests: fields.requests.filter(Boolean).map((value) => ({ requestKey: "own_words" as const, expression: textExpression(value), context: null })),
  };
}

export function VoiceExperience({
  learnerId,
  enabled,
  objectiveId,
  objectiveLabel,
  projectId,
  workKind,
  workId,
}: {
  learnerId: string;
  enabled: boolean;
  objectiveId?: string;
  objectiveLabel?: string;
  projectId?: string;
  workKind?: string;
  workId?: string;
}) {
  const t = useTranslations("learningExperience");
  const [goals, setGoals] = useState<LearnerVoiceGoal[] | null>(null);
  const [card, setCard] = useState<LearnerSupportCard | null>(null);
  const [audiences] = useState<VoiceShareAudience[]>(["guardians", "teachers", "care_team"]);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(false);
  const [choice, setChoice] = useState<(typeof GOAL_CHOICES)[number] | "">("");
  const [goalText, setGoalText] = useState("");
  const [minutesPerWeek, setMinutesPerWeek] = useState("");
  const [workloadChoices, setWorkloadChoices] = useState<string[]>([]);
  const [reduceMinutes, setReduceMinutes] = useState(false);
  const [editingGoal, setEditingGoal] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [fieldDraft, setFieldDraft] = useState<Record<CardField, string>>({
    strengths: "", preferences: "", helpfulSupport: "", requests: "",
  });
  const [fields, setFields] = useState<Record<CardField, string[]> | null>(null);
  const [selectedAudience, setSelectedAudience] = useState<VoiceShareAudience | "">("");
  const [preview, setPreview] = useState<LearnerVoicePreview | null>(null);
  const previewMatchesSelection = Boolean(
    card && preview && selectedAudience
      && preview.audienceKind === selectedAudience
      && preview.subjectId === card.revisionId,
  );
  const [cardDirty, setCardDirty] = useState(false);
  const [policyMessage, setPolicyMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingGoalKey, setPendingGoalKey] = useState<string | null>(null);
  const [pendingCardKey, setPendingCardKey] = useState<string | null>(null);
  const [pendingShareKey, setPendingShareKey] = useState<string | null>(null);
  const [pendingReflectionKey, setPendingReflectionKey] = useState<string | null>(null);
  const [pendingReflectionDraft, setPendingReflectionDraft] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setFailed(false);
    const [overviewResult, cardResult] = await Promise.all([getLearnerVoiceOverview(), getLearnerSupportCard()]);
    if (overviewResult.status === "success" && overviewResult.data && cardResult.status === "success" && cardResult.data) {
      const nextCard = cardResult.data.card ? {
        ...cardResult.data.card,
        shares: overviewResult.data.shares,
      } : {
        revisionId: null,
        revision: cardResult.data.currentRevision,
        strengths: [],
        preferences: [],
        usefulSupports: [],
        requests: [],
        shares: overviewResult.data.shares,
      };
      setGoals(overviewResult.data.goals);
      setCard(nextCard);
      setFields(cardFields(nextCard));
      setFailed(false);
      setOffline(false);
    } else {
      setGoals(null);
      setCard(null);
      setFields(null);
      setFailed(true);
      setOffline([overviewResult, cardResult].some((result) => result.status === "error" && result.error?.code === "SERVICE_UNREACHABLE"));
    }
    setLoading(false);
  }, [enabled]);

  useEffect(() => { void reload(); }, [reload]);

  const createGoal = async (workloadChoice?: string) => {
    if (!choice) return;
    const requestId = pendingGoalKey ?? newIdempotencyKey();
    setPendingGoalKey(requestId);
    setNotice("");
    setWorkloadChoices([]);
    const result = await createLearnerVoiceGoal({
      clientRequestId: requestId,
      statement: goalText.trim() ? textExpression(goalText.trim()) : { mode: "selection", value: choice, symbolRefs: [] },
      ...(objectiveId ? { objectiveRefs: [objectiveId] } : {}),
      ...(projectId ? { projectId } : {}),
      ...(workloadChoice === "save_without_time"
        ? { minutesPerWeek: null }
        : minutesPerWeek.trim() && Number(minutesPerWeek) > 0
          ? { minutesPerWeek: Number(minutesPerWeek) }
          : {}),
      ...(workloadChoice === "ask_adult" ? { onWorkloadConflict: "save_paused_and_ask_adult" as const } : {}),
    });
    if (result.status === "success" && result.data) {
      const goal = result.data.goal;
      setGoals((previous) => previous ? [...previous, goal] : [goal]);
      setChoice("");
      setGoalText("");
      setMinutesPerWeek("");
      setPendingGoalKey(null);
      setWorkloadChoices([]);
      setReduceMinutes(false);
    } else {
      if (result.error?.code === "workload_conflict") {
        const body = result.error.details?.body as { options?: string[] } | undefined;
        setWorkloadChoices(body?.options ?? []);
        setNotice(t("voice.goalConflict"));
      } else {
        setNotice(t("voice.goalSaveFailed"));
      }
    }
  };

  const reviseGoal = async (goal: LearnerVoiceGoal) => {
    const result = await updateLearnerVoiceGoal(goal.id, {
      expectedVersion: goal.version,
      statement: textExpression(editText),
    });
    if (result.status === "success" && result.data) {
      setGoals((previous) => previous?.map((item) => item.id === goal.id ? result.data!.goal : item) ?? null);
      setEditingGoal(null);
    } else {
      const code = result.error?.code;
      setNotice(code === "stale_version"
        ? t("voice.goalStale")
        : code === "illegal_transition"
          ? t("voice.goalStateUnavailable")
          : code === "SERVICE_UNREACHABLE" || code === "SERVICE_UNCONFIGURED" || code === "feature_disabled"
            ? t("voice.serviceUnavailable")
            : t("voice.goalUpdateFailed"));
      // B14: a stale goal reloads the live version instead of keeping the
      // one this screen was editing against.
      if (code === "stale_version") void reload();
    }
  };

  const addCardChip = (field: CardField) => {
    const value = fieldDraft[field].trim();
    if (!value || !fields) return;
    setFields({ ...fields, [field]: [...fields[field], value] });
    setFieldDraft({ ...fieldDraft, [field]: "" });
    setCardDirty(true);
    setPreview(null);
    setPendingCardKey(null);
    setPendingShareKey(null);
  };

  const saveCard = async () => {
    if (!card || !fields) return null;
    const requestId = pendingCardKey ?? newIdempotencyKey();
    setPendingCardKey(requestId);
    setPolicyMessage("");
    const result = await createSupportCardRevision({
      clientRequestId: requestId,
      expectedRevision: card.revision,
      ...supportCardInput(fields),
    });
    if (result.status !== "success" || !result.data) {
      // B14: every failure is a typed, visible state. A stale version means
      // another device saved first: show it and reload the live card — the
      // learner's chips stay in the fields; nothing is overwritten.
      const code = result.error?.code;
      setNotice(code === "stale_version"
        ? t("voice.cardStale")
        : code === "SERVICE_UNREACHABLE" || code === "SERVICE_UNCONFIGURED" || code === "feature_disabled"
          ? t("voice.serviceUnavailable")
          : code === "relationship_required" || code === "learner_token_required"
            ? t("voice.notAllowed")
            : t("voice.cardSaveFailed"));
      if (code === "stale_version") {
        setPendingCardKey(null);
        const live = await getLearnerSupportCard();
        if (live.status === "success" && live.data) {
          const liveCard = live.data.card
            ? { ...live.data.card, shares: card.shares ?? [] }
            : { revisionId: null, revision: live.data.currentRevision, strengths: [], preferences: [], usefulSupports: [], requests: [], shares: card.shares ?? [] };
          // Keep what the learner typed; adopt the live revision so the next save echoes it.
          setCard(liveCard);
        }
      }
      return null;
    }
    const nextCard = { ...result.data.card, revisionId: result.data.revisionId, shares: card.shares ?? [] };
    setCard(nextCard);
    setFields(cardFields(nextCard));
    setCardDirty(false);
    setPendingCardKey(null);
    setPendingShareKey(null);
    setPreview(null);
    // B14: the version advanced — say so with the number the next save must echo.
    setNotice(t("voice.cardSavedVersion", { version: nextCard.revision }));
    const conflict = result.data.conflicts.find((item) => item.learnerMessage);
    if (conflict) setPolicyMessage(conflict.learnerMessage);
    return nextCard;
  };

  const previewCard = async () => {
    if (!card || !selectedAudience) return;
    const savedCard = cardDirty ? await saveCard() : card;
    if (!savedCard?.revisionId) return;
    const result = await previewLearnerVoiceShare({
      subjectKind: "support_card",
      subjectId: savedCard.revisionId,
      audience: selectedAudience,
    });
    if (result.status === "success" && result.data) {
      setPreview(result.data);
      if (result.data.policyNotice.notice) setPolicyMessage(result.data.policyNotice.notice);
    } else {
      setPreview(null);
      setNotice(result.error?.code === "reference_not_found" ? t("voice.cardShareFailed") : t("voice.cardShareFailed"));
    }
  };

  const shareCard = async () => {
    if (!previewMatchesSelection || !preview) return;
    const requestId = pendingShareKey ?? newIdempotencyKey();
    setPendingShareKey(requestId);
    const result = await createLearnerVoiceShare({
      clientRequestId: requestId,
      subjectKind: preview.subjectKind,
      subjectId: preview.subjectId,
      audience: preview.audienceKind,
      previewDigest: preview.previewDigest,
    });
    if (result.status === "success" && result.data) {
      setCard((current) => current ? { ...current, revisionId: current.revisionId } : current);
      setPendingShareKey(null);
      setPreview(null);
      setNotice(t("voice.cardShared"));
      void reload();
    } else {
      const code = result.error?.code;
      setNotice(code === "stale_version"
        ? t("voice.staleShareVersion")
        : code === "audience_unavailable"
          ? t("voice.shareAudienceUnavailable")
          : t("voice.cardShareFailed"));
      if (result.error?.code === "stale_version") {
        setPreview(null);
        setPendingShareKey(null);
      }
    }
  };

  const onReflection = async (answers: ReflectionAnswers) => {
    if (!workKind || !workId) return;
    const draft = JSON.stringify(answers);
    const requestId = pendingReflectionDraft === draft && pendingReflectionKey ? pendingReflectionKey : newIdempotencyKey();
    setPendingReflectionDraft(draft);
    setPendingReflectionKey(requestId);
    const prompts: ReflectionPrompt[] = ["tried", "helped", "try_next", "help_wanted"];
    const responseValues = [answers.tried, answers.helped, answers.nextTry, answers.helpWanted];
    const responses = Object.fromEntries(prompts.flatMap((prompt, index) =>
      answers.skipped || !responseValues[index]?.trim()
        ? []
        : [[prompt, textExpression(responseValues[index]!.trim(), answers.assistedBy ? "adult_scribed" : "text")]],
    )) as Partial<Record<ReflectionPrompt, LearnerExpression>>;
    const result = await submitLearnerVoiceReflection({
      clientRequestId: requestId,
      ...(workKind === "project" ? { projectId: workId } : { artifactRevisionId: workId }),
      responses,
      skipped: answers.skipped,
    });
    if (result.status !== "success") throw new Error("Reflection not saved");
    setPendingReflectionKey(null);
    setPendingReflectionDraft(null);
  };

  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/learner/work" />;
  if (loading) return <p className="p-6 text-muted">{t("voice.opening")}</p>;
  if (offline) return <LxOffline onRetry={() => void reload()} backHref="/learner/work" />;
  if (failed || !goals || !card || !fields) return <LxUnavailable onRetry={() => void reload()} backHref="/learner/work" />;

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6" data-testid="learner-voice">
      <header>
        <h1 className="font-heading text-3xl font-bold text-ink">{t("voice.title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("voice.subtitle")}</p>
        {objectiveId && objectiveLabel ? <p className="mt-2 text-sm font-semibold text-primary">{t("voice.goalFor", { objective: objectiveLabel })}</p> : null}
      </header>

      <Card>
        <h2 className="font-heading text-xl font-bold text-ink">{t("voice.goalsTitle")}</h2>
        {goals.length === 0 ? <p className="mt-2 text-sm text-muted">{t("voice.noGoals")}</p> : null}
        <ul className="mt-3 space-y-3">
          {goals.map((goal) => (
            <li key={goal.id} className="rounded-xl border border-subtle p-4">
              {editingGoal === goal.id ? (
                <>
                  <label className="block text-sm font-bold">{t("voice.changeWords")}
                    <textarea className="mt-2 min-h-20 w-full rounded-input border border-default p-3" value={editText} onChange={(event) => setEditText(event.target.value)} />
                  </label>
                  <div className="mt-3 flex gap-2">
                    <Button onClick={() => void reviseGoal(goal)}>{t("voice.saveChanges")}</Button>
                    <Button variant="secondary" onClick={() => setEditingGoal(null)}>{t("voice.cancel")}</Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-bold text-ink">{expressionText(goal.statement)}</p>
                  <p className="mt-1 text-xs font-semibold text-muted">{t(`voice.goalStates.${goal.status}`)}</p>
                  {goal.nextStep?.value ? <p className="mt-2 text-sm text-primary">{t("voice.nextStep", { step: goal.nextStep.value })}</p> : null}
                  {goal.workloadFit === "exceeds_capacity" ? <p className="mt-2 text-sm font-semibold text-amber-800">{t("voice.overBudget")}</p> : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {goal.status === "withdrawn" ? null : <Button className="min-h-12" size="sm" variant="secondary" onClick={() => { setEditingGoal(goal.id); setEditText(expressionText(goal.statement)); }}>{t("voice.changeWords")}</Button>}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
        <fieldset className="mt-5">
          <legend className="text-sm font-bold text-ink">{t("voice.goalPrompt")}</legend>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {GOAL_CHOICES.map((id) => (
              <button key={id} type="button" aria-pressed={choice === id} onClick={() => { setChoice(id); setPendingGoalKey(null); }}
                className={`min-h-12 rounded-xl border px-4 py-3 text-left font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${choice === id ? "border-primary bg-primary/10 text-primary" : "border-default bg-card text-ink"}`}>
                {t(`voice.goalChoices.${id}`)}
              </button>
            ))}
          </div>
          <label className="mt-3 block text-sm font-bold">{t("voice.optionalGoalWords")}
            <textarea className="mt-1 min-h-20 w-full rounded-input border border-default p-3 font-normal" value={goalText} onChange={(event) => { setGoalText(event.target.value); setPendingGoalKey(null); }} />
          </label>
          <label className="mt-3 block text-sm font-bold" htmlFor="voice-minutes-per-week">{t("voice.minutesPerWeek")}
            <input id="voice-minutes-per-week" className="mt-1 min-h-12 w-full rounded-input border border-default px-3 font-normal" type="number" min="1" max="1200"
              value={minutesPerWeek} onChange={(event) => { setMinutesPerWeek(event.target.value); setPendingGoalKey(null); }} />
          </label>
          {objectiveId ? <p className="mt-2 text-xs text-muted">{t("voice.goalConnectObjective", { objective: objectiveLabel ?? t("voice.selectedObjective") })}</p> : null}
          {projectId ? <p className="mt-2 text-xs text-muted">{t("voice.goalConnectProject")}</p> : null}
          {workloadChoices.length ? (
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t("voice.overBudget")}>
              {workloadChoices.map((option) => (
                <Button key={option} className="min-h-12" size="sm" variant="secondary" onClick={() => {
                  setPendingGoalKey(null);
                  if (option === "reduce_minutes") setReduceMinutes(true);
                  else void createGoal(option);
                }}>{t(`voice.workloadChoices.${option}`)}</Button>
              ))}
            </div>
          ) : null}
          <Button className="mt-3 min-h-12" disabled={!choice} onClick={() => void createGoal(reduceMinutes ? "reduce_minutes" : undefined)}>{t("voice.addGoal")}</Button>
        </fieldset>
      </Card>

      {workKind && workId ? <ReflectionForm onSubmit={onReflection} /> : null}

      <Card>
        <h2 className="font-heading text-xl font-bold text-ink">{t("voice.cardTitle")}</h2>
        <p className="mt-1 text-sm text-muted">{t("voice.cardDescription")}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {CARD_FIELDS.map((field) => (
            <section key={field} aria-label={t(`voice.cardFields.${field === "helpfulSupport" ? "helpfulSupport" : field}`)}>
              <h3 className="font-bold text-ink">{t(`voice.cardFields.${field === "helpfulSupport" ? "helpfulSupport" : field}`)}</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {fields[field].map((chip, index) => (
                    <li key={`${chip}-${index}`} className="flex min-h-12 items-center gap-2 rounded-full bg-surface px-3 text-sm">
                    {chip}
                    <button type="button" aria-label={t("voice.removeChip", { chip })} className="grid size-11 place-items-center rounded-full font-bold focus-visible:ring-2 focus-visible:ring-primary"
                      onClick={() => { setFields({ ...fields, [field]: fields[field].filter((_, i) => i !== index) }); setCardDirty(true); setPreview(null); setPendingCardKey(null); setPendingShareKey(null); }}>×</button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <label className="sr-only" htmlFor={`support-${field}`}>{t("voice.addToField", { field: t(`voice.cardFields.${field === "helpfulSupport" ? "helpfulSupport" : field}`) })}</label>
                <input id={`support-${field}`} className="min-h-12 min-w-0 flex-1 rounded-input border border-default px-3" value={fieldDraft[field]}
                  onChange={(event) => setFieldDraft({ ...fieldDraft, [field]: event.target.value })} />
                <Button className="min-h-12" size="sm" variant="secondary" onClick={() => addCardChip(field)}>{t("voice.add")}</Button>
              </div>
            </section>
          ))}
        </div>
        <Button className="mt-4 min-h-12" onClick={() => void saveCard()}>{t("voice.saveCard")}</Button>
        <label className="mt-4 block text-sm font-bold">{t("voice.chooseAudience")}
          <select className="mt-1 min-h-12 w-full rounded-input border border-default bg-card px-3" value={selectedAudience} onChange={(event) => {
            setSelectedAudience(event.target.value as VoiceShareAudience | "");
            setPreview(null);
            setPendingShareKey(null);
          }}>
            <option value="">{t("voice.chooseSomeone")}</option>
            {audiences.map((audience) => <option key={audience} value={audience}>{t(`supportRequests.audiences.${audience}`)}</option>)}
          </select>
        </label>
        <Button className="mt-3 min-h-12" variant="secondary" disabled={!selectedAudience} onClick={() => void previewCard()}>{t("voice.previewBeforeSharing")}</Button>
        {previewMatchesSelection && preview ? (
          <section className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4" aria-label={t("voice.cardPreview")}>
            <h3 className="font-bold text-ink">{t("voice.previewAudience", { audience: preview.audience.map((item) => item.displayName).join(", ") || t("voice.chosenPerson") })}</h3>
            <p className="mt-1 text-xs text-muted">{t("portfolio.pinnedVersion")}</p>
            {(() => {
              const projected = preview.preview as Partial<LearnerSupportCard>;
              const projectionFields = cardFields({
                revisionId: preview.subjectId,
                revision: card.revision,
                strengths: projected.strengths ?? [],
                preferences: projected.preferences ?? [],
                usefulSupports: projected.usefulSupports ?? [],
                requests: projected.requests ?? [],
              });
              return <ul className="mt-2 space-y-1 text-sm">
                {CARD_FIELDS.flatMap((field) => projectionFields[field].map((value, index) => <li key={`${field}-${index}`}>{value}</li>))}
              </ul>;
            })()}
            {preview.policyNotice.notice ? <p className="mt-3 text-sm">{preview.policyNotice.notice}</p> : null}
          </section>
        ) : null}
        {selectedAudience ? <Button className="mt-3 min-h-12" disabled={!previewMatchesSelection || !preview?.audienceAvailable} onClick={() => void shareCard()}>{t("voice.shareCard")}</Button> : null}
        {policyMessage ? <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">{policyMessage}</p> : null}
        {card.shares?.length ? (
          <section className="mt-5">
            <h3 className="font-bold text-ink">{t("voice.peopleSharedWith")}</h3>
            <ul className="mt-2 space-y-2">
              {card.shares.map((share) => (
                <li key={share.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle p-3">
                  <span className="text-sm">{t(`supportRequests.audiences.${share.audience}`)} · {t(`voice.shareStates.${share.reviewState ?? (share.status === "revoked" ? "revoked" : share.ackStatus === "pending" ? "sent" : share.ackStatus)}`)}</span>
                  {share.status === "active" ? <Button className="min-h-12" size="sm" variant="ghost" onClick={async () => {
                    const result = await revokeLearnerVoiceShare(share.id);
                    if (result.status === "success") void reload();
                  }}>{t("voice.revoke")}</Button> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </Card>
      {notice ? <p role="status" className="text-sm font-semibold text-muted">{notice}</p> : null}
      <Link href="/learner/work" className="inline-flex min-h-12 items-center font-bold text-primary underline">{t("voice.backToWork")}</Link>
    </main>
  );
}
