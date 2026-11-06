"use client";

import type { SceneBandActivity } from "@aivo/content-pack/client";
import { particleState } from "@aivo/content-pack/client";
import { Stepper } from "../kit/Stepper";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Panel, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "particles" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;

function ParticlesModel({ activity, config, values, setField, register, locked, translate }: P4ModelProps<Activity>) {
  const temperature = Number(config.temp ?? activity.start);
  const stateIndex = Math.max(0, Math.min(2, values?.state ?? 0));
  const stateNames = ["solid", "liquid", "gas"];
  const positions = stateIndex === 0
    ? Array.from({ length: 24 }, (_, index) => ({ x: 42 + (index % 6) * 43, y: 32 + Math.floor(index / 6) * 30 }))
    : stateIndex === 1
      ? Array.from({ length: 24 }, (_, index) => ({ x: 35 + ((index * 37) % 240), y: 55 + ((index * 19) % 56) }))
      : Array.from({ length: 24 }, (_, index) => ({ x: 28 + ((index * 71) % 260), y: 18 + ((index * 43) % 126) }));
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <P4Panel register={register} label={translate("common.particleModel")}>
        <svg viewBox="0 0 300 160" role="img" aria-label={`${translate("common.particleVisual", { state: translate(`common.states.${stateNames[stateIndex]}`), temperature })} °C`} style={{ display: "block", width: "100%" }}>
          <rect x="12" y="8" width="276" height="144" rx="12" fill="var(--card)" stroke="var(--border-default)" strokeWidth="3" />
          {positions.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="7" fill="var(--brand-600)" />)}
        </svg>
      </P4Panel>
      <Stepper
        register={register}
        value={temperature}
        min={activity.min}
        max={activity.max}
        step={activity.step}
        label={`${translate("common.fields.temp")} (°C)`}
        disabled={locked}
        onChange={(value) => setField("temp", value)}
      />
    </div>
  );
}

export function Particles(props: Props) {
  const activity = props.scene.bandActivity?.kind === "particles" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="particles" derive={(model, config) => particleState(model as Activity, config)}>
      {(model) => <ParticlesModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
