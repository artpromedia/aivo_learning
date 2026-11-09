"use client";

import * as React from "react";
import { UnavailableCard } from "@aivo/learner-ui";
import { Button, Choices, Describe, Save, useWhole } from "./shared";
import { Allocator } from "./compass";
import type { Payload, Value } from "./types";

export function MoveCounter({ payload }: { payload: Payload<"VIG-MOVE@v1"> }) {
  const { t } = useWhole();
  const [movementId, setMovement] = React.useState(payload.movements[0].id);
  const [variant, setVariant] = React.useState<"seated" | "standing">("seated");
  const [reps, setReps] = React.useState(0);
  const [stoppedForPain, setStopped] = React.useState(false);
  const movement = payload.movements.find(m => m.id === movementId)!;
  return <>
    <p>{t("movementSafety")}</p>
    <Button data-testid="pain-stop" aria-pressed={stoppedForPain} onClick={() => setStopped(true)}>{t("painStop")}</Button>
    <fieldset disabled={stoppedForPain} style={{ border: 0, margin: 0, padding: 0 }}>
      <legend>{t("movement")}</legend>
      <Choices options={payload.movements} selected={[movementId]} onSelect={id => { setMovement(id); setReps(0); }} label={t("chooseMovement")} />
      <Choices options={[{ id: "seated", label: t("seated") }, { id: "standing", label: t("standing") }]} selected={[variant]} onSelect={id => setVariant(id as "seated" | "standing")} label={t("movementVariant")} />
      <p>{variant === "seated" ? movement.seatedAlternative : movement.label}</p>
      <Button data-testid="move-count" onClick={() => setReps(n => n + 1)}>{t("countMovement")}</Button>
    </fieldset>
    <Describe>{stoppedForPain ? t("painStopped") : t("movementState", { value: variant === "seated" ? movement.seatedAlternative : movement.label, reps, variant: t(variant) })}</Describe>
    <Save value={{ movementId, variant, reps, stoppedForPain } satisfies Value<"VIG-MOVE@v1">} />
  </>;
}

export function BodyMap({ payload }: { payload: Payload<"VIG-BODY@v1"> }) {
  const { t } = useWhole();
  const [regionId, setRegion] = React.useState("");
  return <>
    <svg role="img" aria-label={t("bodyOutline")} viewBox="0 0 100 160" style={{ blockSize: "12rem", maxInlineSize: "100%", justifySelf: "center" }}>
      <circle cx="50" cy="20" r="15" fill="var(--card)" stroke="var(--ink)" />
      <path d="M50 35 L50 95 M15 65 L50 45 L85 65 M25 150 L50 95 L75 150" fill="none" stroke="var(--ink)" strokeWidth="4" />
    </svg>
    <Choices options={payload.regions} selected={[regionId]} onSelect={setRegion} label={t("bodyRegions")} />
    <Describe>{t("selection", { value: payload.regions.find(r => r.id === regionId)?.label ?? t("none") })}</Describe>
    <Save disabled={!regionId} value={{ regionId } satisfies Value<"VIG-BODY@v1">} />
  </>;
}

export function VigorPlan({ payload }: { payload: Payload<"VIG-PLAN@v1"> }) {
  return payload.mode === "plate" ? <Allocator payload={payload} /> : <TrainingPlan payload={payload} />;
}
function TrainingPlan({ payload }: { payload: Extract<Payload<"VIG-PLAN@v1">, { mode: "training" }> }) {
  const { t } = useWhole();
  const [days, setDays] = React.useState<Extract<Value<"VIG-PLAN@v1">, { days: unknown }>["days"]>(() => Array.from({ length: payload.days }, () => ({ intensity: "rest" })));
  const [activeDay, setActiveDay] = React.useState(0);
  const update = (patch: Partial<(typeof days)[number]>) => setDays(d => d.map((day, i) => i === activeDay ? { ...day, ...patch } : day));
  return <>
    <p>{t("trainingConstraints", { rest: payload.minRestDays, variety: payload.minActivityTypes })}</p>
    <Choices options={days.map((_, i) => ({ id: String(i), label: t("day", { n: i + 1 }) }))} selected={[String(activeDay)]} onSelect={id => setActiveDay(Number(id))} label={t("chooseDay")} />
    <Choices options={payload.activityTypes.map(id => ({ id, label: id }))} selected={days[activeDay].activityType ? [days[activeDay].activityType!] : []} onSelect={id => update({ activityType: id })} label={t("activityType")} />
    <Choices options={["rest", "easy", "hard"].map(id => ({ id, label: t(id) }))} selected={[days[activeDay].intensity]} onSelect={id => update({ intensity: id as "rest" | "easy" | "hard" })} label={t("effort")} />
    <Describe>{days.map((day, i) => `${t("day", { n: i + 1 })}: ${day.activityType ?? t("none")}, ${t(day.intensity)}`).join("; ")}</Describe>
    <Save value={{ days } satisfies Value<"VIG-PLAN@v1">} />
  </>;
}

export function InfoCardQuiz({ payload }: { payload: Payload<"VIG-LIT@v1"> }) {
  const { t } = useWhole();
  const [answerId, setAnswer] = React.useState("");
  const [alternate, setAlternate] = React.useState(false);
  if (payload.sensitivity === "sensitive" && payload.districtApproved !== true) return <>
    <UnavailableCard toolName={t("approvalNeeded")} body={t("approvalBody")} icon="!" alternateLabel={t("safeAlternative")} onAlternate={() => setAlternate(true)} announce={t("approvalNeeded")} />
    {alternate ? <p role="status">{t("alternateContent")}</p> : null}
  </>;
  return <>
    <article aria-label={payload.topic}><h3>{payload.topic}</h3><p>{payload.info}</p></article>
    <Choices options={payload.options} selected={[answerId]} onSelect={setAnswer} label={t("infoQuestion")} />
    <Describe>{t("selection", { value: payload.options.find(o => o.id === answerId)?.label ?? t("none") })}</Describe>
    <Save disabled={!answerId} value={{ answerId } satisfies Value<"VIG-LIT@v1">} />
  </>;
}
