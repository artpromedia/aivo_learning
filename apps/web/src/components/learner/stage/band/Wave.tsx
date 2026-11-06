"use client";

import type { SceneBandActivity } from "@aivo/content-pack/client";
import { waveValues } from "@aivo/content-pack/client";
import { Stepper } from "../kit/Stepper";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Panel, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "wave" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;

function WaveModel({ activity, config, setField, register, locked, translate, rtl }: P4ModelProps<Activity>) {
  const amplitude = Number(config.amplitude ?? 1);
  const wavelength = Number(config.wavelength ?? 1);
  const waveHeight = 42 * amplitude / Math.max(1, activity.maxAmplitude);
  const cycles = activity.maxWavelength / Math.max(1, wavelength);
  const waveWidth = 220;
  const period = waveWidth / cycles;
  const firstCycleStart = 56;
  const peakX = firstCycleStart + period / 4;
  const amplitudeLabelX = peakX + 28;
  const crestY = 76 - waveHeight;
  const points = Array.from({ length: 121 }, (_, index) => {
    const x = firstCycleStart + (index / 120) * waveWidth;
    const y = 76 - Math.sin((index / 120) * Math.PI * 2 * cycles) * waveHeight;
    return `${index === 0 ? "M" : "L"} ${x} ${y}`;
  }).join(" ");
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <P4Panel register={register} label={translate("common.waveDiagram")}>
        <svg viewBox="0 0 300 170" role="img" aria-label={translate("common.waveVisual", { amplitude, wavelength })} style={{ display: "block", width: "100%" }}>
          <line x1="26" y1="76" x2="288" y2="76" stroke="var(--border-default)" strokeWidth="2" />
          <line x1="26" y1="18" x2="26" y2="120" stroke="var(--border-default)" strokeWidth="2" />
          <path d={points} fill="none" stroke="var(--brand-700)" strokeWidth="4" />
          <defs>
            <marker id="p4-wave-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 Z" fill="var(--ink)" />
            </marker>
          </defs>
          <line x1={peakX} y1="76" x2={peakX} y2={crestY} stroke="var(--ink)" strokeWidth="2" markerStart="url(#p4-wave-arrow)" markerEnd="url(#p4-wave-arrow)" />
          <text x={amplitudeLabelX} y={crestY - 12} direction={rtl ? "rtl" : "ltr"} textAnchor="start" fill="var(--ink)">{translate("common.fields.amplitude")}</text>
          <line x1={firstCycleStart} y1="132" x2={firstCycleStart + period} y2="132" stroke="var(--brand-600)" strokeWidth="2" markerStart="url(#p4-wave-arrow)" markerEnd="url(#p4-wave-arrow)" />
          <text x={firstCycleStart + period / 2} y="153" textAnchor="middle" fill="var(--ink)">{translate("common.fields.wavelength")}</text>
        </svg>
      </P4Panel>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))", gap: "var(--space-3)" }}>
        {(["amplitude", "wavelength"] as const).map((field) => (
          <Stepper
            key={field}
            register={register}
            value={Number(config[field] ?? 1)}
            min={1}
            max={field === "amplitude" ? activity.maxAmplitude : activity.maxWavelength}
            label={translate(`common.fields.${field}`)}
            disabled={locked}
            onChange={(value) => setField(field, value)}
          />
        ))}
      </div>
    </div>
  );
}

export function Wave(props: Props) {
  const activity = props.scene.bandActivity?.kind === "wave" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="wave" derive={(model, config) => waveValues(model as Activity, config)}>
      {(model) => <WaveModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
