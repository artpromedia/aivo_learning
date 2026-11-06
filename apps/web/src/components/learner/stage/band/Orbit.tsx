"use client";

import type { SceneBandActivity } from "@aivo/content-pack/client";
import { moonPhase } from "@aivo/content-pack/client";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Button, P4Panel, P4SequenceStepper, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "orbit" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;

function OrbitModel({ activity, config, values, setField, register, locked, translate }: P4ModelProps<Activity>) {
  const position = Number(config.position ?? 0);
  const aligned = Boolean(config.aligned);
  const stepValues = Array.from({ length: activity.mode === "seasons" ? 4 : 8 }, (_, index) => index);
  const moonX = activity.mode === "eclipse" ? (aligned ? 110 : 194) : 160 + Math.cos(position * Math.PI / 4) * 72;
  const moonY = activity.mode === "eclipse" ? (aligned ? 110 : 95) : 100 + Math.sin(position * Math.PI / 4) * 48;
  const seasonKeys = ["winter", "spring", "summer", "autumn"];
  const phaseKeys = ["new", "waxingCrescent", "firstQuarter", "waxingGibbous", "full", "waningGibbous", "lastQuarter", "waningCrescent"];
  const result = activity.mode === "seasons"
    ? `${translate(`common.seasons.${seasonKeys[values?.season ?? 0]}`)} · ${translate("common.northernHemisphere")}`
    : activity.mode === "phases"
      ? translate(`common.phases.${phaseKeys[values?.phase ?? 0]}`)
      : translate(values?.eclipse ? "common.alignedEclipse" : "common.noEclipse");
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <P4Panel register={register} label={translate("common.orbitModel")}>
        <svg viewBox="0 0 320 220" role="img" aria-label={translate("common.orbitVisual", { result })} style={{ display: "block", width: "100%" }}>
          <circle cx="160" cy="110" r="74" fill="none" stroke="var(--border-default)" strokeWidth="2" />
          <circle cx="58" cy="110" r="28" fill="var(--brand-wash)" stroke="var(--brand-600)" strokeWidth="3" />
          <text x="58" y="116" textAnchor="middle" fill="var(--ink)">{translate("common.sun")}</text>
          <circle cx="160" cy="110" r="18" fill="var(--brand-600)" />
          <text x="160" y="153" textAnchor="middle" fill="var(--ink)">{translate("common.earth")}</text>
          <circle cx={moonX} cy={moonY} r="10" fill="var(--card)" stroke="var(--ink)" strokeWidth="3" />
          {activity.mode === "seasons" && <line x1="153" y1="80" x2="167" y2="140" stroke="var(--ink)" strokeWidth="3" />}
          {activity.mode === "phases" && (
            <g aria-hidden="true">
              <circle cx="254" cy="44" r="18" fill="var(--brand-wash)" stroke="var(--brand-700)" strokeWidth="2" />
              <text x="254" y="50" textAnchor="middle" fill="var(--ink)">
                {["●", "◔", "◑", "◕", "○", "◕", "◑", "◔"][values?.phase ?? 0]}
              </text>
            </g>
          )}
        </svg>
        {activity.mode === "eclipse" && (
          <P4Button register={register} disabled={locked} pressed={aligned} onClick={() => setField("aligned", !aligned)}>
            {translate(aligned ? "common.aligned" : "common.notAligned")}
          </P4Button>
        )}
      </P4Panel>
      <P4SequenceStepper
        register={register}
        values={stepValues}
        value={position}
        label={translate("common.fields.position")}
        locked={locked}
        onChange={(value) => setField("position", value)}
      />
    </div>
  );
}

export function Orbit(props: Props) {
  const activity = props.scene.bandActivity?.kind === "orbit" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="orbit" derive={(model, config) => moonPhase(model as Activity, config)}>
      {(model) => <OrbitModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
