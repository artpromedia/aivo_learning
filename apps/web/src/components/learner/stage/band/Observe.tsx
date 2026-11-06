"use client";

import type { SceneBandActivity } from "@aivo/content-pack/client";
import { observeValues } from "@aivo/content-pack/client";
import { P4SequenceStepper, P4Select, type P4ModelProps } from "./P4ModelKit";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";

type Activity = Extract<SceneBandActivity, { kind: "observe" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;

function ObserveModel({ activity, config, setField, register, locked, translate }: P4ModelProps<Activity>) {
  const labels = config.labels && typeof config.labels === "object" ? config.labels as Record<string, number> : {};
  const zoom = Number(config.zoom ?? activity.zoomLevels[0]);
  const labelChoices = activity.labels.map((label, index) => ({ value: index, label }));
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <div style={{ overflow: "hidden", border: "1px solid var(--border-default)", borderRadius: "var(--radius-card)", padding: "var(--space-3)", textAlign: "center" }}>
        <svg viewBox="0 0 48 48" aria-hidden="true" style={{ width: "var(--register-" + register + "-target)", height: "var(--register-" + register + "-target)" }}>
          <circle cx="19" cy="19" r="13" fill="none" stroke="var(--brand-700)" strokeWidth="4" />
          <path d="M29 29 L42 42" stroke="var(--brand-700)" strokeWidth="5" strokeLinecap="round" />
        </svg>
        <svg
          viewBox="0 0 240 160"
          role="img"
          aria-label={translate("common.magnifiedDiagram", { zoom })}
          style={{ display: "block", width: "100%", transform: `scale(${zoom})`, transformOrigin: "center", color: "var(--brand-700)" }}
        >
          {activity.glyph === "cell" ? (
            <><circle cx="120" cy="80" r="55" fill="var(--brand-wash)" stroke="var(--brand-700)" strokeWidth="4" /><circle cx="126" cy="78" r="20" fill="var(--brand-600)" /><circle cx="86" cy="56" r="8" fill="var(--brand-600)" /><circle cx="157" cy="110" r="10" fill="var(--brand-600)" /></>
          ) : (
            <><path d="M120 142 C44 112 42 46 120 20 C198 47 194 112 120 142 Z" fill="var(--brand-wash)" stroke="var(--brand-700)" strokeWidth="4" /><path d="M120 30 V140 M120 68 L80 47 M120 91 L164 67 M120 114 L82 98" fill="none" stroke="var(--brand-600)" strokeWidth="4" /></>
          )}
          {activity.parts.map((part, index) => <g key={part.id}><circle cx={65 + (index % 3) * 56} cy={54 + Math.floor(index / 3) * 48} r="13" fill="var(--card)" stroke="var(--ink)" strokeWidth="2" /><text x={65 + (index % 3) * 56} y={59 + Math.floor(index / 3) * 48} textAnchor="middle" fill="var(--ink)">{index + 1}</text></g>)}
        </svg>
      </div>
      <P4SequenceStepper
        register={register}
        values={activity.zoomLevels}
        value={zoom}
        label={translate("common.fields.zoom")}
        locked={locked}
        onChange={(value) => setField("zoom", value)}
      />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))", gap: "var(--space-3)" }}>
        {activity.parts.map((part, index) => (
          <P4Select
            key={part.id}
            id={`observe-${part.id}`}
            label={`${translate("common.part", { number: index + 1 })}: ${part.hint}`}
            value={Number(labels[part.id] ?? 0)}
            choices={labelChoices}
            register={register}
            locked={locked}
            onChange={(value) => setField("labels", { ...labels, [part.id]: Number(value) })}
          />
        ))}
      </div>
    </div>
  );
}

export function Observe(props: Props) {
  const activity = props.scene.bandActivity?.kind === "observe" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="observe" derive={(model, config) => observeValues(model as Activity, config)}>
      {(model) => <ObserveModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
