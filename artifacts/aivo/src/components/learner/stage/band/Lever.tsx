"use client";

import type { SceneBandActivity } from "@aivo/content-pack/client";
import { leverTorque } from "@aivo/content-pack/client";
import { Stepper } from "../kit/Stepper";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Panel, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "lever" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;

function LeverModel({ activity, config, values, setField, register, locked, translate }: P4ModelProps<Activity>) {
  const center = Math.floor(activity.positions / 2);
  const position = Number(config.pos ?? 0);
  const weight = Number(config.weight ?? 0);
  const xFor = (index: number) => 30 + (index / (activity.positions - 1)) * 260;
  const viewHeight = Math.max(200, 190 + Math.max(0, activity.loads.length - 1) * 30);
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <P4Panel register={register} label={translate("common.leverModel")}>
        <svg viewBox={`0 0 320 ${viewHeight}`} role="img" aria-label={translate("common.leverVisual", { position, weight })} style={{ display: "block", width: "100%" }}>
          <line x1="24" y1="82" x2="296" y2="82" stroke="var(--brand-700)" strokeWidth="8" />
          {Array.from({ length: activity.positions }, (_, index) => <line key={index} x1={xFor(index)} y1="70" x2={xFor(index)} y2="96" stroke="var(--ink)" strokeWidth="2" />)}
          <path d={`M${xFor(center) - 24} 139 L${xFor(center)} 91 L${xFor(center) + 24} 139 Z`} fill="var(--brand-wash)" stroke="var(--brand-700)" strokeWidth="3" />
          {activity.loads.map((load, index) => (
            <g key={index}>
              <rect x={xFor(load.pos) - 22} y={52 - load.weight * 4} width="44" height={30 + load.weight * 4} fill="var(--card)" stroke="var(--ink)" strokeWidth="3" />
              <text x={Math.max(90, Math.min(230, xFor(load.pos)))} y={156 + index * 30} textAnchor="middle" fill="var(--ink)">{translate("common.fields.load")} {load.weight}</text>
            </g>
          ))}
          <path d={`M${xFor(position)} 38 V69`} stroke="var(--brand-600)" strokeWidth="5" markerEnd="url(#lever-effort)" />
          <text x="160" y="24" textAnchor="middle" fill="var(--ink)">{translate("common.effortWeight")}</text>
          <defs><marker id="lever-effort" viewBox="0 0 10 10" refX="5" refY="8" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 0 L5 10 Z" fill="var(--brand-600)" /></marker></defs>
        </svg>
      </P4Panel>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))", gap: "var(--space-3)" }}>
        <Stepper register={register} value={position} min={0} max={activity.positions - 1} label={translate("common.effortPosition")} disabled={locked} onChange={(value) => setField("pos", value)} />
        <Stepper register={register} value={weight} min={0} max={activity.effortMax} label={translate("common.effortWeight")} disabled={locked} onChange={(value) => setField("weight", value)} />
      </div>
    </div>
  );
}

export function Lever(props: Props) {
  const activity = props.scene.bandActivity?.kind === "lever" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="lever" derive={(model, config) => leverTorque(model as Activity, config)}>
      {(model) => <LeverModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
