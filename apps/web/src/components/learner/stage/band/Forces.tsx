"use client";

import type { SceneBandActivity } from "@aivo/content-pack/client";
import { netForce } from "@aivo/content-pack/client";
import { Stepper } from "../kit/Stepper";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Panel, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "forces" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;

function ForcesModel({ activity, config, values, setField, register, locked, translate, rtl }: P4ModelProps<Activity>) {
  const left = Number(config.left ?? 1);
  const right = Number(config.right ?? 0);
  const arrowScale = 105 / Math.max(1, activity.maxForce);
  const leftLength = left > 0 ? Math.max(22, left * arrowScale) : 0;
  const rightLength = right > 0 ? Math.max(22, right * arrowScale) : 0;
  const leftEdge = 138;
  const rightEdge = 182;
  const leftTip = rtl ? rightEdge + leftLength : leftEdge - leftLength;
  const rightTip = rtl ? leftEdge - rightLength : rightEdge + rightLength;
  const leftStart = rtl ? rightEdge : leftEdge;
  const rightStart = rtl ? leftEdge : rightEdge;
  const arrowY = 94;
  const leftLabelX = leftTip + (rtl ? 7 : -7);
  const rightLabelX = rightTip + (rtl ? -7 : 7);
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <P4Panel register={register} label={translate("common.forceModel")}>
        <svg viewBox="0 0 320 150" role="img" aria-label={translate("common.forceVisual", { left, right })} style={{ display: "block", width: "100%" }}>
          <path d="M18 128 L302 96" fill="none" stroke="var(--border-default)" strokeWidth="7" />
          <rect x="138" y="77" width="44" height="35" rx="5" fill="var(--brand-wash)" stroke="var(--brand-600)" strokeWidth="3" />
          {left > 0 && <line x1={leftStart} y1={arrowY} x2={leftTip} y2={arrowY} stroke="var(--brand-700)" strokeWidth="5" markerEnd="url(#force-arrow)" />}
          {right > 0 && <line x1={rightStart} y1={arrowY} x2={rightTip} y2={arrowY} stroke="var(--ink)" strokeWidth="5" markerEnd="url(#force-arrow-dark)" />}
          <text x={leftLabelX} y={arrowY + 5} textAnchor={rtl ? "start" : "end"} fill="var(--ink)">{left} N</text>
          <text x={rightLabelX} y={arrowY + 5} textAnchor={rtl ? "end" : "start"} fill="var(--ink)">{right} N</text>
          <defs>
            <marker id="force-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 Z" fill="var(--brand-700)" />
            </marker>
            <marker id="force-arrow-dark" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 Z" fill="var(--ink)" />
            </marker>
          </defs>
        </svg>
      </P4Panel>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))", gap: "var(--space-3)" }}>
        {(["left", "right"] as const).map((field) => (
          <Stepper
            key={field}
            register={register}
            value={Number(config[field] ?? 0)}
            min={0}
            max={activity.maxForce}
            step={activity.step}
            label={translate(field === "left" ? "common.pushLeft" : "common.pushRight")}
            disabled={locked}
            onChange={(value) => setField(field, value)}
          />
        ))}
      </div>
    </div>
  );
}

export function Forces(props: Props) {
  const activity = props.scene.bandActivity?.kind === "forces" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="forces" derive={(model, config) => netForce(model as Activity, config)}>
      {(model) => <ForcesModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
