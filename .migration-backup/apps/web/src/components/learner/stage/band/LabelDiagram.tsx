"use client";

import type { SceneBandActivity } from "@aivo/content-pack/client";
import { labelDiagramValues } from "@aivo/content-pack/client";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Select, p4PartLabel, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "labeldiagram" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;

function LabelDiagramModel({ activity, config, setField, register, locked, translate }: P4ModelProps<Activity>) {
  const labels = config.labels && typeof config.labels === "object" ? config.labels as Record<string, number> : {};
  const labelChoices = activity.labels.map((label, index) => ({ value: index, label }));
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <svg viewBox="0 0 320 200" role="img" aria-label={translate("common.numberedDiagram")} style={{ display: "block", width: "100%", border: "1px solid var(--border-default)", borderRadius: "var(--radius-card)" }}>
        <path d="M65 126 C74 68 126 54 166 92 C190 57 245 72 254 123 C232 167 95 171 65 126 Z" fill="var(--brand-wash)" stroke="var(--brand-700)" strokeWidth="4" />
        {activity.parts.map((part, index) => {
          const x = 84 + (index % 3) * 74;
          const y = 84 + Math.floor(index / 3) * 50;
          return <g key={part.id}><title>{p4PartLabel(part)}</title><circle cx={x} cy={y} r="16" fill="var(--card)" stroke="var(--brand-600)" strokeWidth="3" /><text x={x} y={y + 6} textAnchor="middle" fill="var(--ink)">{index + 1}</text></g>;
        })}
      </svg>
      <ol style={{ display: "grid", gap: "var(--space-1)", marginBlock: 0, paddingInlineStart: "var(--space-5)" }}>
        {activity.parts.map((part, index) => <li key={part.id}>{translate("common.part", { number: index + 1 })}: {p4PartLabel(part)}</li>)}
      </ol>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))", gap: "var(--space-3)" }}>
        {activity.parts.map((part, index) => (
          <P4Select
            key={part.id}
            id={`label-${part.id}`}
            label={`${translate("common.part", { number: index + 1 })}: ${p4PartLabel(part)}`}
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

export function LabelDiagram(props: Props) {
  const activity = props.scene.bandActivity?.kind === "labeldiagram" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench
      {...props}
      activity={activity}
      kind="labeldiagram"
      derive={(model, config) => {
        const labels = config && typeof config === "object" ? (config as { labels?: Record<string, number> }).labels : undefined;
        return labels ? labelDiagramValues(model as Activity, labels) : null;
      }}
    >
      {(model) => <LabelDiagramModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
