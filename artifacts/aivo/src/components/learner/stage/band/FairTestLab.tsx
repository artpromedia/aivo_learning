"use client";

import * as React from "react";
import type { SceneBandActivity } from "@aivo/content-pack/client";
import { fairTestCheck } from "@aivo/content-pack/client";
import { registerTarget } from "../kit/kitStyles";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { DataTableChart } from "../kit/DataTableChart";
import { P4Button, P4Panel, P4Select, p4PictureGlyph, type P4ModelProps } from "./P4ModelKit";

type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;
type Activity = Extract<SceneBandActivity, { kind: "fairtest" }>;

function FairTestModel({ activity, config, setField, register, locked, translate, resetVersion }: P4ModelProps<Activity>) {
  const defaults = React.useMemo(
    () => Object.fromEntries(activity.variables.map((variable) => [variable.id, variable.control])),
    [activity],
  );
  const [draft, setDraft] = React.useState<Record<string, number>>(defaults);
  const [reasoning, setReasoning] = React.useState("");
  React.useEffect(() => {
    setDraft(defaults);
    setReasoning("");
  }, [resetVersion, defaults]);
  const trials = Array.isArray(config.trials) ? config.trials as Array<Record<string, number>> : [];
  const state = fairTestCheck(activity, { trials, claim: Number(config.claim ?? 0) });
  const previous = trials.at(-1) ?? defaults;
  const changedCount = activity.variables.filter((variable) => Number(previous[variable.id] ?? variable.control) !== Number(draft[variable.id] ?? variable.control)).length;
  const rows = trials.map((trial, index) => ({
    label: translate("common.trial", { number: index + 1 }),
    value: Number(state?.observations[index] ?? 0),
    variables: activity.variables.map((variable) =>
      `${variable.label}: ${variable.options[Number(trial[variable.id] ?? variable.control)] ?? ""}`,
    ),
  }));
  const evidence = Array.isArray(config.evidence) ? config.evidence as number[] : [];
  const setDraftValue = (id: string, value: string) => setDraft((current) => ({ ...current, [id]: Number(value) }));
  const runTrial = () => {
    if (locked || trials.length >= (activity.maxTrials ?? 4)) return;
    setField("trials", [...trials, { ...draft }]);
  };
  const toggleEvidence = (index: number, selected: boolean) => {
    setField("evidence", selected
      ? [...evidence, index]
      : evidence.filter((trialIndex) => trialIndex !== index));
  };
  const claimChoices = activity.claims.map((claim, index) => ({ value: index, label: claim }));
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <P4Panel register={register} label={translate("common.fairTestLab")}>
        {activity.variables.map((variable) => {
          if (register === "prek2" && variable.id !== activity.testVariable) return null;
          const disabled = locked || (register === "g68" && variable.id !== activity.testVariable);
          const choices = variable.options.map((option, index) => ({
            value: index,
            label: option,
            glyph: p4PictureGlyph(option, index),
          }));
          return register === "prek2" ? (
            <fieldset key={variable.id} style={{ border: 0, padding: 0, margin: 0 }}>
              <legend>{variable.label}</legend>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                {choices.map((choice, index) => (
                  <P4Button key={choice.value} register={register} disabled={disabled} pressed={Number(draft[variable.id]) === index} onClick={() => setDraftValue(variable.id, String(index))}>
                    <span aria-hidden="true" style={{ fontSize: "var(--register-prek2-type-heading)" }}>{choice.glyph}</span>
                    {choice.label}
                  </P4Button>
                ))}
              </div>
            </fieldset>
          ) : (
            <P4Select
              key={variable.id}
              id={`fairtest-${variable.id}`}
              label={variable.label}
              value={Number(draft[variable.id] ?? variable.control)}
              choices={choices}
              register={register}
              locked={disabled}
              onChange={(value) => setDraftValue(variable.id, value)}
            />
          );
        })}
        {register === "g68" && <p>{translate("kinds.fairtest.keptSame")}</p>}
        {register === "g35" && changedCount > 1 && <p role="alert">{translate("kinds.fairtest.warning")}</p>}
        <P4Button register={register} disabled={locked || trials.length >= (activity.maxTrials ?? 4)} onClick={runTrial}>
          {translate("common.runTrial")}
        </P4Button>
      </P4Panel>
      <P4Panel register={register} label={translate("common.notebook")}>
        {rows.length === 0 ? (
          <>
            <h3 style={{ margin: 0 }}>{translate("common.notebook")}</h3>
            <p>{translate("common.noTrials")}</p>
          </>
        ) : (
          <>
            <table style={{ borderCollapse: "collapse", width: "100%" }}>
              <caption style={{ textAlign: "start" }}>{translate("common.notebook")}</caption>
              <thead>
                <tr>
                  <th scope="col" style={{ textAlign: "start" }}>{translate("common.trialHeader")}</th>
                  {activity.variables.map((variable) => <th key={variable.id} scope="col">{variable.label}</th>)}
                  <th scope="col">{activity.outcomeLabel} ({activity.unit})</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.label}>
                    <th scope="row" style={{ textAlign: "start" }}>{row.label}</th>
                    {row.variables.map((value, index) => <td key={`${row.label}-${index}`}>{value.split(": ").at(-1)}</td>)}
                    <td>{row.value} {activity.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DataTableChart register={register} rows={rows.map(({ label, value }) => ({ label, value }))} showTable={false} />
          </>
        )}
      </P4Panel>
      <P4Panel register={register} label={translate("common.claim")}>
        <P4Select id="fairtest-claim" label={translate("common.claim")} value={Number(config.claim ?? 0)} choices={claimChoices} register={register} locked={locked} onChange={(value) => setField("claim", Number(value))} />
        <h3 style={{ margin: 0 }}>{translate("common.evidence")}</h3>
        {rows.length === 0 ? <p>{translate("common.noTrials")}</p> : rows.map((row, index) => (
          <label key={row.label} data-register-target={register} style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", minHeight: registerTarget(register) }}>
            <input
              type="checkbox"
              data-register-target={register}
              checked={evidence.includes(index)}
              disabled={locked}
              onChange={(event) => toggleEvidence(index, event.currentTarget.checked)}
              style={{ width: registerTarget(register), height: registerTarget(register), accentColor: "var(--brand-700)" }}
            />
            <span>{row.label}: {row.variables.join("; ")}; {row.value} {activity.unit}</span>
          </label>
        ))}
        <label style={{ display: "grid", gap: "var(--space-2)" }}>
          <span>{translate("common.reasoning")}</span>
          <textarea
            value={reasoning}
            onChange={(event) => setReasoning(event.currentTarget.value)}
            rows={3}
            style={{ boxSizing: "border-box", minHeight: `calc(var(--register-${register}-target) * 3)`, width: "100%", padding: "var(--space-3)", color: "var(--ink)", backgroundColor: "var(--card)", border: "1px solid var(--border-default)", borderRadius: "var(--radius-row)", fontSize: `var(--register-${register}-type-body)` }}
          />
        </label>
        <p>{translate("common.reasoningUnscored")}</p>
      </P4Panel>
    </div>
  );
}

export function FairTestLab(props: Props) {
  const activity = props.scene.bandActivity?.kind === "fairtest" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench
      {...props}
      activity={activity}
      kind="fairtest"
      derive={(model, config) => {
        const state = fairTestCheck(model as Activity, config);
        return state ? { fair: state.fair, claim: state.claim } : null;
      }}
    >
      {(model) => <FairTestModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
