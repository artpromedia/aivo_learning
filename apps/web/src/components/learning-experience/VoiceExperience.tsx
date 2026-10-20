"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { ReflectionForm, type ReflectionAnswers } from "@/components/learning-experience/ReflectionForm";
import { isLxEnabled, useLxCapabilities } from "@/lib/api/learning-experience/capabilities";
import {
  createLearnerGoal,
  getSupportCard,
  listLearnerGoals,
  listSupportAudiences,
  revokeSupportShare,
  shareSupportCard,
  submitLearnerReflection,
  updateLearnerGoal,
  updateSupportCard,
  type LearnerGoal,
  type SupportAudience,
  type SupportCard,
} from "@/lib/api/learning-experience/learner-voice";

const GOAL_CHOICES = ["practice", "project", "independent", "help"] as const;
const CARD_FIELDS = ["strengths", "preferences", "helpfulSupport", "requests"] as const;
type CardField = (typeof CARD_FIELDS)[number];
const CARD_LABEL_KEYS: Record<CardField, string> = {
  strengths: "strengths",
  preferences: "preferences",
  helpfulSupport: "helpfulSupport",
  requests: "requests",
};

export function VoiceExperience({
  learnerId,
  objectiveId,
  objectiveLabel,
  projectId,
  workKind,
  workId,
}: {
  learnerId: string;
  objectiveId?: string;
  objectiveLabel?: string;
  projectId?: string;
  workKind?: string;
  workId?: string;
}) {
  const t = useTranslations("learningExperience");
  const capability = useLxCapabilities(learnerId);
  const [goals, setGoals] = useState<LearnerGoal[] | null>(null);
  const [card, setCard] = useState<SupportCard | null>(null);
  const [audiences, setAudiences] = useState<SupportAudience[] | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(false);
  const [choice, setChoice] = useState<(typeof GOAL_CHOICES)[number] | "">("");
  const [goalText, setGoalText] = useState("");
  const [editingGoal, setEditingGoal] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [fieldDraft, setFieldDraft] = useState<Record<CardField, string>>({
    strengths: "", preferences: "", helpfulSupport: "", requests: "",
  });
  const [selectedAudience, setSelectedAudience] = useState("");
  const [previewed, setPreviewed] = useState(false);
  const [cardDirty, setCardDirty] = useState(false);
  const [policyMessage, setPolicyMessage] = useState("");
  const [notice, setNotice] = useState("");

  const enabled = isLxEnabled(capability, "learnerVoice");
  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setReadFailed(false);
    const [goalResult, cardResult, audienceResult] = await Promise.all([
      listLearnerGoals(learnerId),
      getSupportCard(learnerId),
      listSupportAudiences(learnerId),
    ]);
    if (goalResult.ok && cardResult.ok && audienceResult.ok) {
      setGoals(goalResult.data.goals);
      setCard(cardResult.data);
      setAudiences(audienceResult.data.audiences);
      setReadFailed(false);
      setOffline(false);
    } else {
      setGoals(null);
      setCard(null);
      setAudiences(null);
      setReadFailed(true);
      setOffline(
        (!goalResult.ok && goalResult.kind === "offline")
        || (!cardResult.ok && cardResult.kind === "offline")
        || (!audienceResult.ok && audienceResult.kind === "offline"),
      );
    }
    setLoading(false);
  }, [enabled, learnerId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const updateCardLocal = (field: CardField, next: string[]) => {
    setCard((current) => current ? { ...current, [field]: next } : current);
    setCardDirty(true);
    setPreviewed(false);
  };

  const createGoal = async () => {
    if (!choice) return;
    setNotice("");
    const result = await createLearnerGoal({
      learnerId,
      mode: "choice",
      choiceId: choice,
      ...(goalText.trim() ? { text: goalText.trim() } : {}),
      ...(objectiveId ? { objectiveId } : {}),
      ...(projectId ? { projectId } : {}),
    });
    if (!result.ok || !goals) {
      setNotice(t("voice.goalSaveFailed"));
      return;
    }
    setGoals([...goals, result.data]);
    setChoice("");
    setGoalText("");
  };

  const reviseGoal = async (goal: LearnerGoal) => {
    const result = await updateLearnerGoal(goal.goalId, { baseVersion: goal.version, text: editText });
    if (!result.ok) {
      if (result.kind === "conflict") {
        await reload();
        setNotice(t("voice.goalConflict"));
      } else setNotice(t("voice.goalSaveFailed"));
      return;
    }
    setGoals((previous) => previous?.map((item) => item.goalId === goal.goalId ? result.data : item) ?? null);
    setEditingGoal(null);
  };

  const changeGoalState = async (goal: LearnerGoal, state: "active" | "paused" | "done") => {
    const result = await updateLearnerGoal(goal.goalId, { baseVersion: goal.version, state });
    if (result.ok) setGoals((previous) => previous?.map((item) => item.goalId === goal.goalId ? result.data : item) ?? null);
    else setNotice(t("voice.goalUpdateFailed"));
  };

  const addCardChip = (field: CardField) => {
    const value = fieldDraft[field].trim();
    if (!value || !card) return;
    updateCardLocal(field, [...card[field], value]);
    setFieldDraft((previous) => ({ ...previous, [field]: "" }));
  };

  const saveCard = async () => {
    if (!card) return;
    const result = await updateSupportCard({ learnerId, baseVersion: card.version, ...Object.fromEntries(CARD_FIELDS.map((field) => [field, card[field]])) } as {
      learnerId: string; baseVersion: number; strengths: string[]; preferences: string[]; helpfulSupport: string[]; requests: string[];
    });
    if (result.ok) {
      setCard(result.data);
      setCardDirty(false);
      setNotice(t("voice.cardSaved"));
      setPreviewed(false);
    } else setNotice(t("voice.cardSaveFailed"));
  };

  const shareCard = async () => {
    if (!card || !selectedAudience || !previewed) return;
    setPolicyMessage("");
    let cardToShare = card;
    if (cardDirty) {
      const saved = await updateSupportCard({
        learnerId,
        baseVersion: card.version,
        ...Object.fromEntries(CARD_FIELDS.map((field) => [field, card[field]])),
      } as {
        learnerId: string; baseVersion: number; strengths: string[]; preferences: string[]; helpfulSupport: string[]; requests: string[];
      });
      if (!saved.ok) {
        setNotice(t("voice.cardSaveFailed"));
        return;
      }
      cardToShare = saved.data;
      setCard(saved.data);
      setCardDirty(false);
    }
    const result = await shareSupportCard({
      learnerId,
      relationshipIds: [selectedAudience],
      cardVersion: cardToShare.version,
    });
    if (result.ok) {
      setCard({ ...cardToShare, shares: [...cardToShare.shares, result.data] });
      setNotice(t("voice.cardShared"));
    } else if (result.kind === "conflict") {
      const body = result.body as { learnerMessage?: unknown } | null;
      setPolicyMessage(typeof body?.learnerMessage === "string" ? body.learnerMessage : t("voice.policyConflictFallback"));
    } else setNotice(t("voice.cardShareFailed"));
  };

  const onReflection = async (answers: ReflectionAnswers) => {
    if (!workKind || !workId) return;
    const result = await submitLearnerReflection({
      learnerId,
      workRef: { kind: workKind, id: workId },
      ...answers,
    });
    if (!result.ok) throw new Error("Reflection not saved");
  };

  if (capability.status === "loading") return <p className="p-6 text-muted">{t("voice.opening")}</p>;
  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/learner/work" />;
  if (loading) return <p className="p-6 text-muted">{t("voice.opening")}</p>;
  if (offline) return <LxOffline onRetry={() => void reload()} backHref="/learner/work" />;
  if (readFailed || !goals || !card || !audiences) {
    return <LxUnavailable onRetry={() => void reload()} backHref="/learner/work" />;
  }

  const audience = audiences.find((item) => item.relationshipId === selectedAudience);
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
          {goals.map((goal) => {
            const canPause = goal.state === "active";
            const canResume = goal.state === "paused";
            const isDone = goal.state === "done";
            return (
            <li key={goal.goalId} className="rounded-xl border border-subtle p-4">
              {editingGoal === goal.goalId ? (
                <>
                  <label className="block text-sm font-bold">Change my goal
                    <textarea className="mt-2 min-h-20 w-full rounded-input border border-default p-3" value={editText} onChange={(event) => setEditText(event.target.value)} />
                  </label>
                  <div className="mt-3 flex gap-2">
                    <Button onClick={() => void reviseGoal(goal)}>{t("voice.saveChanges")}</Button>
                    <Button variant="secondary" onClick={() => setEditingGoal(null)}>{t("voice.cancel")}</Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-bold text-ink">{goal.text}</p>
                  {goal.objective?.label ? <p className="mt-1 text-sm text-muted">{goal.objective.label}</p> : null}
                  {goal.nextStep ? <p className="mt-2 text-sm text-primary">{t("voice.nextStep", { step: goal.nextStep })}</p> : null}
                  {goal.workloadFit === "over_budget" ? <p className="mt-2 text-sm font-semibold text-amber-800">{t("voice.overBudget")}</p> : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button className="min-h-11" size="sm" variant="secondary" onClick={() => { setEditingGoal(goal.goalId); setEditText(goal.text); }}>{t("voice.changeWords")}</Button>
                    {canPause ? <Button className="min-h-11" size="sm" variant="ghost" onClick={() => void changeGoalState(goal, "paused")}>{t("voice.pause")}</Button> : null}
                    {canResume ? <Button className="min-h-11" size="sm" variant="secondary" onClick={() => void changeGoalState(goal, "active")}>{t("voice.startAgain")}</Button> : null}
                    {!isDone ? <Button className="min-h-11" size="sm" variant="ghost" onClick={() => void changeGoalState(goal, "done")}>{t("voice.done")}</Button> : <span className="self-center text-sm font-semibold text-muted">{t("voice.done")}</span>}
                  </div>
                </>
              )}
            </li>
            );
          })}
        </ul>
        <fieldset className="mt-5">
          <legend className="text-sm font-bold text-ink">{t("voice.goalPrompt")}</legend>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {GOAL_CHOICES.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={choice === id}
                onClick={() => setChoice(id)}
                className={`min-h-12 rounded-xl border px-4 py-3 text-left font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${choice === id ? "border-primary bg-primary/10 text-primary" : "border-default bg-card text-ink"}`}
              >{t(`voice.goalChoices.${id}`)}</button>
            ))}
          </div>
          <label className="mt-3 block text-sm font-bold">{t("voice.optionalGoalWords")}
            <textarea className="mt-1 min-h-20 w-full rounded-input border border-default p-3 font-normal" value={goalText} onChange={(event) => setGoalText(event.target.value)} />
          </label>
          {objectiveId ? <p className="mt-2 text-xs text-muted">{t("voice.goalConnectObjective", { objective: objectiveLabel ?? t("voice.selectedObjective") })}</p> : null}
          {projectId ? <p className="mt-2 text-xs text-muted">{t("voice.goalConnectProject")}</p> : null}
          <Button className="mt-3 min-h-11" disabled={!choice} onClick={() => void createGoal()}>{t("voice.addGoal")}</Button>
        </fieldset>
      </Card>

      {workKind && workId ? <ReflectionForm onSubmit={onReflection} /> : null}

      <Card>
        <h2 className="font-heading text-xl font-bold text-ink">{t("voice.cardTitle")}</h2>
        <p className="mt-1 text-sm text-muted">{t("voice.cardDescription")}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {CARD_FIELDS.map((field) => (
            <section key={field} aria-label={t(`voice.cardFields.${CARD_LABEL_KEYS[field]}`)}>
              <h3 className="font-bold text-ink">{t(`voice.cardFields.${CARD_LABEL_KEYS[field]}`)}</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {card[field].map((chip, index) => (
                  <li key={`${chip}-${index}`} className="flex min-h-11 items-center gap-2 rounded-full bg-surface px-3 text-sm">
                    {chip}
                    <button type="button" aria-label={t("voice.removeChip", { chip })} className="grid size-11 place-items-center rounded-full font-bold focus-visible:ring-2 focus-visible:ring-primary" onClick={() => updateCardLocal(field, card[field].filter((_, i) => i !== index))}>×</button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <label className="sr-only" htmlFor={`support-${field}`}>{t("voice.addToField", { field: t(`voice.cardFields.${CARD_LABEL_KEYS[field]}`) })}</label>
                <input id={`support-${field}`} className="min-h-11 min-w-0 flex-1 rounded-input border border-default px-3" value={fieldDraft[field]} onChange={(event) => setFieldDraft((previous) => ({ ...previous, [field]: event.target.value }))} />
                <Button className="min-h-11" size="sm" variant="secondary" onClick={() => addCardChip(field)}>{t("voice.add")}</Button>
              </div>
            </section>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => void saveCard()}>{t("voice.saveCard")}</Button>
          <Button variant="secondary" onClick={() => { setPreviewed(true); setPolicyMessage(""); }}>{t("voice.previewBeforeSharing")}</Button>
        </div>
        {previewed ? (
          <section className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4" aria-label={t("voice.cardPreview")}>
            <h3 className="font-bold text-ink">{t("voice.previewAudience", { audience: audience?.label ?? t("voice.chosenPerson") })}</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {CARD_FIELDS.flatMap((field) => card[field].map((item, index) => <li key={`${field}-${index}`}><strong>{t(`voice.cardFields.${CARD_LABEL_KEYS[field]}`)}:</strong> {item}</li>))}
            </ul>
            <label className="mt-3 block text-sm font-bold">{t("voice.chooseAudience")}
              <select className="mt-1 min-h-11 w-full rounded-input border border-default bg-card px-3" value={selectedAudience} onChange={(event) => {
                setSelectedAudience(event.target.value);
                setPreviewed(false);
              }}>
                <option value="">{t("voice.chooseSomeone")}</option>
                {audiences.map((item) => <option key={item.relationshipId} value={item.relationshipId}>{item.label}</option>)}
              </select>
            </label>
            <Button className="mt-3 min-h-11" disabled={!selectedAudience} onClick={() => void shareCard()}>{t("voice.shareCard")}</Button>
          </section>
        ) : null}
        {policyMessage ? <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">{policyMessage}</p> : null}
        {card.shares.length ? (
          <section className="mt-5">
            <h3 className="font-bold text-ink">{t("voice.peopleSharedWith")}</h3>
            <ul className="mt-2 space-y-2">
              {card.shares.map((share) => {
                const stateLabel = t(`voice.shareStates.${share.state}`);
                const canRevoke = share.state !== "revoked";
                return (
                <li key={share.shareId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle p-3">
                  <span className="text-sm">{share.audience.map((item) => item.label).join(", ")} · {stateLabel}</span>
                  {canRevoke ? <Button className="min-h-11" size="sm" variant="ghost" onClick={async () => {
                    const result = await revokeSupportShare(share.shareId);
                    if (result.ok) setCard({ ...card, shares: card.shares.map((item) => item.shareId === share.shareId ? { ...item, state: "revoked" } : item) });
                  }}>{t("voice.revoke")}</Button> : null}
                </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </Card>
      {notice ? <p role="status" className="text-sm font-semibold text-muted">{notice}</p> : null}
      <Link href="/learner/work" className="inline-flex min-h-11 items-center font-bold text-primary underline">{t("voice.backToWork")}</Link>
    </main>
  );
}
