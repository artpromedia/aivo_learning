"use client";

import * as React from "react";
import type { SceneBandActivity } from "@aivo/content-pack/client";
import { designEvaluate } from "@aivo/content-pack/client";
import { InteractiveCanvas } from "../kit/InteractiveCanvas";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Button, P4Panel, P4Select, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "design" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;
const STEPS = ["define", "sketch", "build", "test", "log", "improve"] as const;

function DesignModel({ activity, config, setField, register, locked, translate, resetVersion }: P4ModelProps<Activity>) {
  const existingTests = Array.isArray(config.tests) ? config.tests as number[][] : [];
  const defaultSelection = existingTests.at(-1) ?? activity.choices.map(() => 0);
  const [selection, setSelection] = React.useState(defaultSelection);
  const [step, setStep] = React.useState(0);
  React.useEffect(() => {
    setSelection((current) => current.map(() => 0));
    setStep(0);
  }, [resetVersion]);
  const tests = Array.isArray(config.tests) ? config.tests as number[][] : [];
  const totalsFor = (choices: number[]) => activity.choices.reduce<Record<string, number>>((total, choice, index) => {
    Object.entries(choice.options[choices[index] ?? 0]?.metrics ?? {}).forEach(([metric, value]) => {
      total[metric] = (total[metric] ?? 0) + value;
    });
    return total;
  }, {});
  const criterionPass = (criterion: Activity["criteria"][number], totals: Record<string, number>) => {
    const value = totals[criterion.metric] ?? 0;
    return (criterion.min === undefined || value >= criterion.min) && (criterion.max === undefined || value <= criterion.max);
  };
  const metricsForTests = tests.map((test) => totalsFor(test));
  const metricLabel = (metric: string) => activity.metrics.find((entry) => entry.id === metric)?.label
    ?? translate(`common.fields.${metric}`);
  const weightedScore = (metrics: Record<string, number>) => Object.entries(activity.weights ?? {}).reduce((score, [metric, weight]) => score + (metrics[metric] ?? 0) * weight, 0);
  const showWeightedScore = (register === "g68" || register === "g912") && Object.keys(activity.weights ?? {}).length > 0;
  const selectOption = (index: number, value: string) => setSelection((current) => current.map((item, itemIndex) => itemIndex === index ? Number(value) : item));
  const recordTest = () => {
    if (locked || tests.length >= activity.maxTests) return;
    setField("tests", [...tests, selection]);
    setStep(4);
  };

  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <nav aria-label={translate("common.designProcess")} style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
        {STEPS.map((name, index) => (
          <P4Button key={name} register={register} pressed={step === index} onClick={() => setStep(index)}>
            {translate(`common.designSteps.${name}`)}
          </P4Button>
        ))}
      </nav>
      <P4Panel register={register} label={translate("common.criteria")}>
        <h3 style={{ margin: 0 }}>{translate("common.criteria")}</h3>
        <ul style={{ margin: 0, paddingInlineStart: "var(--space-5)" }}>
          {activity.criteria.map((criterion) => (
            <li key={criterion.id}>
              {metricLabel(criterion.metric)}: {criterion.min !== undefined ? translate("common.minimum", { value: criterion.min }) : translate("common.maximum", { value: criterion.max ?? 0 })}
            </li>
          ))}
        </ul>
        <h3 style={{ margin: 0 }}>{translate("common.constraints")}</h3>
        <ul style={{ margin: 0, paddingInlineStart: "var(--space-5)" }}>
          {activity.constraints.map((constraint) => (
            <li key={constraint.id}>{metricLabel(constraint.metric)}: {translate("common.maximum", { value: constraint.max })}</li>
          ))}
        </ul>
      </P4Panel>
      {step === 1 && (
        <P4Panel register={register} label={translate("common.sketch")}>
          <p>{translate("common.sketchUnscored")}</p>
          <InteractiveCanvas register={register} rows={3} columns={4} describeState={() => translate("common.sketchCell")} />
        </P4Panel>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))", gap: "var(--space-3)" }}>
        {activity.choices.map((choice, index) => (
          <P4Select
            key={choice.id}
            id={`design-${choice.id}`}
            label={choice.label}
            value={selection[index] ?? 0}
            choices={choice.options.map((option, optionIndex) => ({
              value: optionIndex,
              label: option.label,
            }))}
            register={register}
            locked={locked}
            onChange={(value) => selectOption(index, value)}
          />
        ))}
      </div>
      <P4Button register={register} disabled={locked || tests.length >= activity.maxTests} onClick={recordTest}>
        {translate("common.test")}
      </P4Button>
      <P4Panel register={register} label={translate("common.testLog")}>
        <h3 style={{ margin: 0 }}>{translate("common.testLog")}</h3>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th scope="col" style={{ textAlign: "start" }}>{translate("common.trialHeader")}</th>{activity.metrics.map((metric) => <th key={metric.id} scope="col">{metric.label}</th>)}{activity.criteria.map((criterion) => <th key={criterion.id} scope="col">{translate("common.criteria")}: {metricLabel(criterion.metric)}</th>)}{showWeightedScore && <th scope="col">{translate("common.weightedScore")}</th>}</tr></thead>
          <tbody>{tests.map((test, index) => {
            const totals = metricsForTests[index] ?? totalsFor(test);
            return <tr key={index}><th scope="row" style={{ textAlign: "start" }}>{translate("common.trial", { number: index + 1 })}</th>{activity.metrics.map((metric) => <td key={metric.id}>{totals[metric.id] ?? 0}</td>)}{activity.criteria.map((criterion) => { const passed = criterionPass(criterion, totals); return <td key={criterion.id}><span aria-hidden="true">{passed ? "✓" : "×"} </span>{translate(passed ? "common.pass" : "common.notYet")}</td>; })}{showWeightedScore && <td>{weightedScore(totals)}</td>}</tr>;
          })}</tbody>
        </table>
        {tests.length === 0 && <p>{translate("common.noTests")}</p>}
        {register === "g912" && <p>{translate("common.tradeoffNote", {
          first: activity.metrics[0]?.label ?? translate("common.fields.strength"),
          second: activity.metrics[1]?.label ?? translate("common.fields.cost"),
        })}</p>}
      </P4Panel>
    </div>
  );
}

export function DesignLoop(props: Props) {
  const activity = props.scene.bandActivity?.kind === "design" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="design" derive={(model, config) => designEvaluate(model as Activity, config)}>
      {(model) => <DesignModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
