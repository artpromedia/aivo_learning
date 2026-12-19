"use client";

import Link from "next/link";
import type * as React from "react";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { VOICE_SHARE_AUDIENCES, type LearnerExpression, type ReflectionPrompt, type SupportCardSection, type VoiceShareAudience } from "@aivo/aivo-intelligence-contracts";
import { StageAction } from "@/components/learner/stage/StageAction";
import { LearnerStagePage, stageStyles as s } from "@/components/learning-experience/LearnerStagePage";
import { CARD_SECTIONS, cardChips, previewTexts, supportCardInput, visibleChips, type CardChips } from "@/components/learning-experience/support-card-chips";
import { supportSectionKey } from "@/i18n/enum-message-keys";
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

function textExpression(value: string, mode: LearnerExpression["mode"] = "text"): LearnerExpression {
  return { mode, value, symbolRefs: [] };
}

function expressionText(expression: LearnerExpression | null | undefined): string {
  return expression?.value ?? "";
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
  const chipsFor = (value: Pick<LearnerSupportCard, "strengths" | "preferences" | "usefulSupports" | "requests">) =>
    cardChips(value, (key) => t(`voice.requestKeys.${key}`));
  const sectionTitle = (section: SupportCardSection) => t(`voice.cardFields.${supportSectionKey(section)}`);
  const [goals, setGoals] = useState<LearnerVoiceGoal[] | null>(null);
  const [card, setCard] = useState<LearnerSupportCard | null>(null);
  const audiences: readonly VoiceShareAudience[] = VOICE_SHARE_AUDIENCES;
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
  const [fieldDraft, setFieldDraft] = useState<Record<SupportCardSection, string>>({
    strengths: "", preferences: "", useful_supports: "", requests: "",
  });
  const [fields, setFields] = useState<CardChips | null>(null);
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
      setFields(cardChips(nextCard, (key) => t(`voice.requestKeys.${key}`)));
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
  }, [enabled, t]);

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

  const addCardChip = (field: SupportCardSection) => {
    const value = fieldDraft[field].trim();
    if (!value || !fields) return;
    setFields({ ...fields, [field]: [...fields[field], { text: value }] });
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
    setFields(chipsFor(nextCard));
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

  const page = (children: React.ReactNode) => <LearnerStagePage testId="learner-voice">{children}</LearnerStagePage>;
  if (!enabled) return page(<LxUnavailable onRetry={() => window.location.reload()} backHref="/learner/work" />);
  if (loading) return page(<p role="status" className={s.lead}>{t("voice.opening")}</p>);
  if (offline) return page(<LxOffline onRetry={() => void reload()} backHref="/learner/work" />);
  if (failed || !goals || !card || !fields) return page(<LxUnavailable onRetry={() => void reload()} backHref="/learner/work" />);

  const touchCard = () => { setCardDirty(true); setPreview(null); setPendingCardKey(null); setPendingShareKey(null); };

  return (
    <LearnerStagePage testId="learner-voice" labelledBy="learner-voice-title">
      <header className={s.header}>
        <h1 id="learner-voice-title">{t("voice.title")}</h1>
        <p className={s.lead}>{t("voice.subtitle")}</p>
        {objectiveId && objectiveLabel ? <p><strong>{t("voice.goalFor", { objective: objectiveLabel })}</strong></p> : null}
      </header>

      <section className={s.card} aria-labelledby="voice-goals">
        <h2 id="voice-goals">{t("voice.goalsTitle")}</h2>
        {goals.length === 0 ? <p className={s.muted}>{t("voice.noGoals")}</p> : null}
        <ul className={s.list}>
          {goals.map((goal) => (
            <li key={goal.id} className={s.item}>
              {editingGoal === goal.id ? (
                <>
                  <label className={s.field}>{t("voice.changeWords")}
                    <textarea value={editText} onChange={(event) => setEditText(event.target.value)} />
                  </label>
                  <div className={s.actions}>
                    <StageAction actionId={`goal-save-${goal.id}`} label={t("voice.saveChanges")} primary onPress={() => reviseGoal(goal)}>{t("voice.saveChanges")}</StageAction>
                    <StageAction actionId={`goal-cancel-${goal.id}`} label={t("voice.cancel")} onPress={() => setEditingGoal(null)}>{t("voice.cancel")}</StageAction>
                  </div>
                </>
              ) : (
                <>
                  <p><strong>{expressionText(goal.statement)}</strong></p>
                  <p className={s.small}>{t(`voice.goalStates.${goal.status}`)}</p>
                  {goal.nextStep?.value ? <p>{t("voice.nextStep", { step: goal.nextStep.value })}</p> : null}
                  {goal.workloadFit === "exceeds_capacity" ? <p className={s.notice}>{t("voice.overBudget")}</p> : null}
                  {goal.status === "withdrawn" ? null : (
                    <div className={s.actions}>
                      <StageAction actionId={`goal-edit-${goal.id}`} label={t("voice.changeWords")} onPress={() => { setEditingGoal(goal.id); setEditText(expressionText(goal.statement)); }}>{t("voice.changeWords")}</StageAction>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        <fieldset className={s.choices}>
          <legend>{t("voice.goalPrompt")}</legend>
          {GOAL_CHOICES.map((id) => {
            // i18n-dynamic: GOAL_CHOICES is a closed local list, each keyed in voice.goalChoices.
            const label = t(`voice.goalChoices.${id}`);
            return (
              <StageAction key={id} actionId={`goal-choice-${id}`} label={label} selected={choice === id}
                onPress={() => { setChoice(id); setPendingGoalKey(null); }}>
                {label}
              </StageAction>
            );
          })}
        </fieldset>
        <label className={s.field}>{t("voice.optionalGoalWords")}
          <textarea value={goalText} onChange={(event) => { setGoalText(event.target.value); setPendingGoalKey(null); }} />
        </label>
        <label className={s.field} htmlFor="voice-minutes-per-week">{t("voice.minutesPerWeek")}
          <input id="voice-minutes-per-week" type="number" min="1" max="1200"
            value={minutesPerWeek} onChange={(event) => { setMinutesPerWeek(event.target.value); setPendingGoalKey(null); }} />
        </label>
        {objectiveId ? <p className={s.small}>{t("voice.goalConnectObjective", { objective: objectiveLabel ?? t("voice.selectedObjective") })}</p> : null}
        {projectId ? <p className={s.small}>{t("voice.goalConnectProject")}</p> : null}
        {workloadChoices.length ? (
          <div className={s.actions} role="group" aria-label={t("voice.overBudget")}>
            {workloadChoices.filter((option) => t.has(`voice.workloadChoices.${option}`)).map((option) => {
              // Options come from the server's workload_conflict body; one with no message is left out.
              // i18n-dynamic: guarded by the t.has filter above.
              const label = t(`voice.workloadChoices.${option}`);
              return (
                <StageAction key={option} actionId={`workload-${option}`} label={label} onPress={() => {
                  setPendingGoalKey(null);
                  if (option === "reduce_minutes") setReduceMinutes(true);
                  else void createGoal(option);
                }}>{label}</StageAction>
              );
            })}
          </div>
        ) : null}
        <div className={s.actions}>
          <StageAction actionId="goal-add" label={t("voice.addGoal")} primary disabled={!choice} onPress={() => createGoal(reduceMinutes ? "reduce_minutes" : undefined)}>{t("voice.addGoal")}</StageAction>
        </div>
      </section>

      {workKind && workId ? <section className={s.card}><ReflectionForm onSubmit={onReflection} /></section> : null}

      <section className={s.card} aria-labelledby="voice-card">
        <h2 id="voice-card">{t("voice.cardTitle")}</h2>
        <p className={s.muted}>{t("voice.cardDescription")}</p>
        <div className={s.split}>
          {CARD_SECTIONS.map((field) => (
            <section key={field} className={s.stack} aria-label={sectionTitle(field)} data-section={field}>
              <h3>{sectionTitle(field)}</h3>
              <ul className={s.chips}>
                {visibleChips(fields[field]).map((chip) => (
                  <li key={`${chip.text}-${chip.index}`} className={s.chip}>
                    {chip.text}
                    <button type="button" aria-label={t("voice.removeChip", { chip: chip.text })} className={s.chipRemove}
                      onClick={() => { setFields({ ...fields, [field]: fields[field].filter((_, i) => i !== chip.index) }); touchCard(); }}>
                      <X aria-hidden="true" className={s.chipIcon} />
                    </button>
                  </li>
                ))}
              </ul>
              <div className={s.actions}>
                <label className={s.field}>
                  <span className={s.small}>{t("voice.addToField", { field: sectionTitle(field) })}</span>
                  <input id={`support-${field}`} value={fieldDraft[field]}
                    onChange={(event) => setFieldDraft({ ...fieldDraft, [field]: event.target.value })} />
                </label>
                <StageAction actionId={`support-add-${field}`} label={t("voice.add")} onPress={() => addCardChip(field)}>{t("voice.add")}</StageAction>
              </div>
            </section>
          ))}
        </div>
        <div className={s.actions}>
          <StageAction actionId="support-card-save" label={t("voice.saveCard")} primary onPress={async () => { await saveCard(); }}>{t("voice.saveCard")}</StageAction>
        </div>
        <fieldset className={s.choices}>
          <legend>{t("voice.chooseAudience")}</legend>
          {audiences.map((audience) => (
            <StageAction key={audience} actionId={`voice-audience-${audience}`} label={t(`supportRequests.audiences.${audience}`)} selected={selectedAudience === audience}
              onPress={() => { setSelectedAudience(audience); setPreview(null); setPendingShareKey(null); }}>
              {t(`supportRequests.audiences.${audience}`)}
            </StageAction>
          ))}
        </fieldset>
        <div className={s.actions}>
          <StageAction actionId="support-card-preview" label={t("voice.previewBeforeSharing")} disabled={!selectedAudience} onPress={() => previewCard()}>{t("voice.previewBeforeSharing")}</StageAction>
        </div>
        {previewMatchesSelection && preview ? (
          <section className={s.pane} aria-label={t("voice.cardPreview")}>
            <h3>{t("voice.previewAudience", { audience: preview.audience.map((item) => item.displayName).join(", ") || t("voice.chosenPerson") })}</h3>
            <p className={s.small}>{t("portfolio.pinnedVersion")}</p>
            <ul className={s.list}>
              {CARD_SECTIONS.flatMap((field) => previewTexts(preview.preview, (key) => t(`voice.requestKeys.${key}`))[field].map((text, index) => <li key={`${field}-${index}`}>{text}</li>))}
            </ul>
            {preview.policyNotice.notice ? <p>{preview.policyNotice.notice}</p> : null}
          </section>
        ) : null}
        {selectedAudience ? (
          <div className={s.actions}>
            <StageAction actionId="support-card-share" label={t("voice.shareCard")} primary disabled={!previewMatchesSelection || !preview?.audienceAvailable} onPress={() => shareCard()}>{t("voice.shareCard")}</StageAction>
          </div>
        ) : null}
        {policyMessage ? <p role="status" className={s.notice}>{policyMessage}</p> : null}
        {card.shares?.length ? (
          <section className={s.stack} aria-labelledby="voice-shared-with">
            <h3 id="voice-shared-with">{t("voice.peopleSharedWith")}</h3>
            <ul className={s.list}>
              {card.shares.map((share) => (
                <li key={share.id} className={`${s.item} ${s.itemRow}`}>
                  <span>{t(`supportRequests.audiences.${share.audience}`)} · {t(`voice.shareStates.${share.reviewState ?? (share.status === "revoked" ? "revoked" : share.ackStatus === "pending" ? "sent" : share.ackStatus)}`)}</span>
                  {share.status === "active" ? <StageAction actionId={`voice-revoke-${share.id}`} label={t("voice.revoke")} onPress={async () => {
                    const result = await revokeLearnerVoiceShare(share.id);
                    if (result.status === "success") void reload();
                  }}>{t("voice.revoke")}</StageAction> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </section>
      {notice ? <p role="status" className={s.notice}>{notice}</p> : null}
      <Link href="/learner/work" className={s.link}>{t("voice.backToWork")}</Link>
    </LearnerStagePage>
  );
}
