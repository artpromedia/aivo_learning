"use client";

import * as React from "react";
import { MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec, SceneResponse } from "@aivo/content-pack/client";
import { isRtlLang } from "@aivo/lesson-shell/client";
import { primaryButtonStyle, tileStyle } from "../kit/kitStyles";
import type { LiteracyProps } from "./Compose";
import type { SupportLadder } from "../band/useSupportLadder";

type SpeechProps = LiteracyProps & { speak?: (text: string, options?: { lang?: string }) => void };

function useSpeechLanding(scene: ClientSceneSpec, ladder: SupportLadder) {
  const t = useTranslations("learner.lesson.stage.literacy");
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  const [checking, setChecking] = React.useState(false);
  const check = async (response: SceneResponse, onWrong: () => void) => {
    const previous = status;
    setChecking(true);
    setStatus(t("checking"));
    try {
      const result = await ladder.landed(response, { wrongMessage: scene.oops ?? t("keepWorking") });
      if (result === "wrong") {
        onWrong();
        setStatus(scene.oops ?? t("keepWorking"));
      } else if (result === "right") setStatus(ladder.serverFeedback() ?? scene.prompt);
      else if (result === "unverified") setStatus(ladder.unverifiedMessage);
      else if (result === "dropped") setStatus(previous);
    } finally {
      setChecking(false);
    }
  };
  return { message: status, checking, check };
}

function moveItem(items: string[], id: string, by: -1 | 1) {
  const index = items.indexOf(id);
  const next = index + by;
  if (index < 0 || next < 0 || next >= items.length) return items;
  const result = [...items];
  [result[index], result[next]] = [result[next]!, result[index]!];
  return result;
}

export function Rehearse({ scene, ladder, register, awaitingNext, singleSwitch, speak }: SpeechProps) {
  const t = useTranslations("learner.lesson.stage.literacy");
  const activity = scene.bandActivity?.kind === "rehearse" ? scene.bandActivity : null;
  const [sequence, setSequence] = React.useState<string[]>([]);
  const [notes, setNotes] = React.useState("");
  const [values, setValues] = React.useState<Record<string, number>>({});
  const [adultChecked, setAdultChecked] = React.useState(false);
  const [tried, setTried] = React.useState<string[]>([]);
  const [scan, setScan] = React.useState(0);
  const state = useSpeechLanding(scene, ladder);
  if (!activity) return null;
  const locked = ladder.resolved || ladder.pending || awaitingNext || state.checking;
  const targetStyle = tileStyle(register);
  const rtl = isRtlLang(activity.lang ?? scene.targetVoice);
  const pictures: Array<{ id: string; label: string; glyph?: string }> = activity.pictures
    ?? activity.cards?.map((card) => ({ id: card.id, label: card.text }))
    ?? [];
  const checklistValues = Object.fromEntries(activity.checklist.map((item) => [item.id, values[item.id] ?? 0]));
  const response = (): SceneResponse => activity.mode === "retell"
    ? { sequence: [...sequence] }
    : { drafts: { plan: notes }, values: { ...checklistValues, adultChecked: adultChecked ? 1 : 0 } };
  const submit = () => void state.check(response(), () => setTried(activity.mode === "retell" ? [...sequence] : Object.keys(checklistValues)));
  const scanTargets = activity.mode === "retell" ? pictures.map(({ id }) => `picture:${id}`) : activity.checklist.map(({ id }) => `check:${id}`);
  const selectScanTarget = () => {
    const target = scanTargets[scan];
    if (target?.startsWith("picture:")) {
      const id = target.slice(8);
      setSequence((current) => current.includes(id) ? current : [...current, id]);
    } else if (target?.startsWith("check:")) {
      const id = target.slice(6);
      setValues((current) => ({ ...current, [id]: current[id] ? 0 : 1 }));
    }
  };
  return (
    <section data-testid="literacy-rehearse" data-register={register} style={{ display: "grid", gap: `var(--register-${register}-gap)` }}>
      {activity.model ? <div><p>{activity.model.cue ?? t("modelLine")}</p><p lang={activity.lang} dir={rtl ? "rtl" : undefined}>{activity.model.text}</p><button type="button" style={targetStyle} disabled={locked || !speak} onClick={() => speak?.(activity.model!.text, { lang: activity.lang ?? scene.targetVoice })}>{t("hearModel")}</button></div> : null}
      <p>{t("speechPracticeNote")}</p>
      {activity.mode === "retell" ? <>
        <div role="group" aria-label={t("rehearsePictures")}>{pictures.map((picture) => <button key={picture.id} type="button" style={targetStyle} disabled={locked} aria-pressed={sequence.includes(picture.id)} onClick={() => { setTried([]); setSequence((current) => current.includes(picture.id) ? current.filter((id) => id !== picture.id) : [...current, picture.id]); }}>{picture.glyph ? `${picture.glyph} ` : ""}{picture.label}</button>)}</div>
        <ol aria-label={t("retellOrder")}>{sequence.map((id, index) => <li key={id}><button type="button" style={targetStyle} disabled={locked} onClick={() => { setTried([]); setSequence((current) => current.filter((item) => item !== id)); }} onKeyDown={(event) => { if (event.key === "ArrowUp") { event.preventDefault(); setTried([]); setSequence((current) => moveItem(current, id, -1)); } else if (event.key === "ArrowDown") { event.preventDefault(); setTried([]); setSequence((current) => moveItem(current, id, 1)); } }}>{pictures.find((picture) => picture.id === id)?.label}{tried.includes(id) ? ` — ${t("tried")}` : ""} ({index + 1})</button></li>)}</ol>
      </> : null}
      <div role="group" aria-label={t("selfCheck")}>{activity.checklist.map((item) => <button key={item.id} type="button" style={targetStyle} disabled={locked} aria-pressed={Boolean(values[item.id])} onClick={() => { setTried([]); setValues((current) => ({ ...current, [item.id]: current[item.id] ? 0 : 1 })); }}>{item.label}{tried.includes(item.id) ? ` — ${t("tried")}` : ""}</button>)}</div>
      <label>{t("planNotes")}<textarea disabled={locked} value={notes} onChange={(event) => { setTried([]); setNotes(event.target.value); }} style={targetStyle} /></label>
      <button type="button" style={targetStyle} disabled={locked} aria-pressed={adultChecked} onClick={() => { setTried([]); setAdultChecked((value) => !value); }}>{t("adultChecked")}</button>
      {singleSwitch ? <div role="group" aria-label={t("singleSwitch")}><button type="button" style={targetStyle} disabled={locked || !scanTargets.length} onClick={() => setScan((index) => (index + 1) % Math.max(scanTargets.length, 1))}>{t("scanNext")}</button><button type="button" style={targetStyle} disabled={locked || !scanTargets.length} onClick={selectScanTarget}>{t("scanSelect")}</button></div> : null}
      <p role="status" aria-live="polite">{state.message}</p>
      <button type="button" style={{ ...targetStyle, ...primaryButtonStyle(register) }} disabled={locked} onClick={submit}>{t("check")}</button>
    </section>
  );
}

export function Converse({ scene, ladder, register, awaitingNext, singleSwitch }: SpeechProps) {
  const t = useTranslations("learner.lesson.stage.literacy");
  const activity = scene.bandActivity?.kind === "converse" ? scene.bandActivity : null;
  const [assignments, setAssignments] = React.useState<Record<string, string>>({});
  const [tried, setTried] = React.useState<Record<string, string>>({});
  const [scan, setScan] = React.useState(0);
  const state = useSpeechLanding(scene, ladder);
  if (!activity) return null;
  const locked = ladder.resolved || ladder.pending || awaitingNext || state.checking;
  const targetStyle = tileStyle(register);
  const rtl = isRtlLang(activity.lang ?? scene.targetVoice);
  const turnsTaken = Object.keys(assignments).length;
  const submit = () => void state.check({ assignments: { ...assignments } }, () => setTried({ ...assignments }));
  const selectOption = (turnId: string, optionId: string) => {
    setTried({});
    setAssignments((current) => ({ ...current, [turnId]: optionId }));
  };
  return (
    <section data-testid="literacy-converse" data-register={register} style={{ display: "grid", gap: `var(--register-${register}-gap)` }}>
      {activity.goal ? <p><strong>{t("conversationGoal")}:</strong> {activity.goal}</p> : null}
      <div role="progressbar" aria-label={t("turnProgress")} aria-valuemin={0} aria-valuemax={activity.turns.length} aria-valuenow={turnsTaken} style={{ height: 12, background: "var(--surface-subtle)", borderRadius: 999 }}>
        <div style={{ width: `${(turnsTaken / activity.turns.length) * 100}%`, height: "100%", background: "var(--brand-600)", borderRadius: 999 }} />
      </div>
      <ol aria-label={t("conversationTranscript")}>{activity.turns.map((turn) => <li key={turn.id}><p dir={rtl ? "rtl" : undefined} lang={activity.lang}>{activity.partner.name}: {turn.line}</p>{assignments[turn.id] ? <p dir={rtl ? "rtl" : undefined}>{t("yourReply")}: {turn.options.find((option) => option.id === assignments[turn.id])?.text}</p> : null}</li>)}</ol>
      {activity.turns.map((turn) => <fieldset key={turn.id} disabled={locked}><legend><MessageCircle aria-hidden="true" size={16} /> {t("turnCue")}</legend><div role="group" aria-label={t("turnCue")}>{turn.options.map((option) => <button key={option.id} type="button" style={tileStyle(register, { pressed: assignments[turn.id] === option.id, tried: tried[turn.id] === option.id })} dir={rtl ? "rtl" : undefined} lang={activity.lang} aria-pressed={assignments[turn.id] === option.id} onClick={() => selectOption(turn.id, option.id)}>{option.text}{tried[turn.id] === option.id ? ` — ${t("tried")}` : ""}</button>)}</div></fieldset>)}
      {singleSwitch ? <div role="group" aria-label={t("singleSwitch")}><button type="button" style={targetStyle} disabled={locked} onClick={() => setScan((index) => (index + 1) % activity.turns.reduce((n, turn) => n + turn.options.length, 0))}>{t("scanNext")}</button><button type="button" style={targetStyle} disabled={locked} onClick={() => { const options = activity.turns.flatMap((turn) => turn.options.map((option) => ({ turn: turn.id, option: option.id }))); const target = options[scan]; if (target) selectOption(target.turn, target.option); }}>{t("scanSelect")}</button></div> : null}
      <p role="status" aria-live="polite">{state.message}</p>
      <button type="button" style={{ ...targetStyle, ...primaryButtonStyle(register) }} disabled={locked} onClick={submit}>{t("check")}</button>
    </section>
  );
}
