"use client";

import * as React from "react";
import { Button, Choices, Describe, Save, Share, TextField, useWhole } from "./shared";
import type { Payload, Value } from "./types";

export function CheckIn({ payload, privateSharing = true }: { payload: Payload<"HAR-CHECK@v1">; privateSharing?: boolean }) {
  const { t } = useWhole();
  const [optionId, setOption] = React.useState("");
  const [note, setNote] = React.useState("");
  const [intensity, setIntensity] = React.useState<number | undefined>();
  const [shareWithAdult, setShare] = React.useState(false);
  return <>
    <Choices options={payload.options} selected={[optionId]} onSelect={setOption} label={t("checkIn")} />
    {payload.allowIntensity ? <Choices options={[1, 2, 3, 4].map(n => ({ id: String(n), label: t("intensity", { n }) }))} selected={intensity === undefined ? [] : [String(intensity)]} onSelect={id => setIntensity(Number(id))} label={t("intensityOptional")} /> : null}
    {payload.allowNote ? <TextField label={t("noteOptional")} value={note} onChange={setNote} multiline /> : null}
    {privateSharing ? <Share checked={shareWithAdult} onChange={setShare} /> : null}
    <Describe>{t("selection", { value: payload.options.find(o => o.id === optionId)?.label ?? t("none") })} {t(shareWithAdult ? "sharingOn" : "sharingOff")}</Describe>
    <Save disabled={!optionId} value={{ optionId, ...(intensity === undefined ? {} : { intensity }), ...(payload.allowNote ? { note } : {}), shareWithAdult } satisfies Value<"HAR-CHECK@v1">} />
  </>;
}

export function CalmGuide({ payload }: { payload: Payload<"HAR-CALM@v1"> }) {
  const { t } = useWhole();
  const [toolId, setTool] = React.useState(payload.tools[0].id);
  const [stepsCompleted, setCompleted] = React.useState(0);
  const tool = payload.tools.find(o => o.id === toolId)!;
  return <>
    <Choices options={payload.tools} selected={[toolId]} label={t("calmTool")} onSelect={id => { setTool(id); setCompleted(0); }} />
    <p>{t("ownPace")}</p>
    <div role="group" aria-label={tool.label} style={{ border: "2px solid var(--border-default)", borderRadius: "var(--radius-card)", padding: "var(--space-4)" }}>
      <p>{tool.steps[Math.min(stepsCompleted, tool.steps.length - 1)]}</p>
      <Button disabled={stepsCompleted === 0} onClick={() => setCompleted(n => n - 1)}>{t("back")}</Button>
      <Button disabled={stepsCompleted >= tool.steps.length} onClick={() => setCompleted(n => n + 1)}>{t("nextStep")}</Button>
    </div>
    <Describe>{t("stepState", { done: stepsCompleted, total: tool.steps.length })}</Describe>
    <Save value={{ toolId, stepsCompleted } satisfies Value<"HAR-CALM@v1">} />
  </>;
}

export function Scenario({ payload }: { payload: Payload<"HAR-SCEN@v1"> }) {
  const { t } = useWhole();
  const [path, setPath] = React.useState([payload.start]);
  const [reflection, setReflection] = React.useState("");
  const node = payload.nodes.find(n => n.id === path[path.length - 1]);
  const ended = payload.endNodes.includes(path[path.length - 1]);
  return <>
    <article><p>{node?.text}</p>{node?.perspective ? <p>{t("perspective", { value: node.perspective })}</p> : null}</article>
    {!ended && node ? <Choices options={node.choices} selected={[]} onSelect={id => { const choice = node.choices.find(c => c.id === id); if (choice) setPath(p => [...p, choice.next]); }} label={t("nextAction")} /> : <p>{t("pathEnd")}</p>}
    <Button disabled={path.length <= 1} onClick={() => setPath(p => p.slice(0, -1))}>{t("back")}</Button>
    <TextField label={t("reflectionOptional")} value={reflection} onChange={setReflection} multiline />
    <Describe>{t("pathState", { value: path.map(id => payload.nodes.find(n => n.id === id)?.text ?? id).join(" → ") })}</Describe>
    <Save value={{ path, reflection } satisfies Value<"HAR-SCEN@v1">} />
  </>;
}

export function GoalPlanner({ payload }: { payload: Payload<"HAR-GOAL@v1"> }) {
  const { t } = useWhole();
  const [goal, setGoal] = React.useState("");
  const [steps, setSteps] = React.useState("");
  const [obstacle, setObstacle] = React.useState("");
  const [ifThenPlan, setPlan] = React.useState("");
  const [checkBack, setCheckBack] = React.useState("");
  const [shareWithAdult, setShare] = React.useState(false);
  return <>
    <p>{payload.prompt}</p>
    <div className="whole-board">
      <TextField label={t("goal")} value={goal} onChange={setGoal} />
      <TextField label={t("steps")} value={steps} onChange={setSteps} multiline />
      <TextField label={t("obstacle")} value={obstacle} onChange={setObstacle} />
      <TextField label={t("ifThenPlan")} value={ifThenPlan} onChange={setPlan} />
      <TextField label={t("checkBack")} value={checkBack} onChange={setCheckBack} />
    </div>
    <Share checked={shareWithAdult} onChange={setShare} />
    <Describe>{t(shareWithAdult ? "sharingOn" : "sharingOff")}</Describe>
    <Save value={{ goal, steps: steps.split("\n").filter(s => s.trim()), obstacle, ifThenPlan, checkBack, shareWithAdult } satisfies Value<"HAR-GOAL@v1">} />
  </>;
}
