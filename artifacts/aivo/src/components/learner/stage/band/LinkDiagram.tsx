"use client";

import * as React from "react";
import type { SceneBandActivity } from "@aivo/content-pack/client";
import { linkDiagramValues } from "@aivo/content-pack/client";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Button, P4Panel, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "linkdiagram" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;

function LinkDiagramModel({ activity, config, setField, register, locked, translate, resetVersion, rtl }: P4ModelProps<Activity>) {
  const [source, setSource] = React.useState<string | null>(null);
  React.useEffect(() => setSource(null), [resetVersion]);
  const links = Array.isArray(config.links) ? config.links as Array<{ from: string; to: string }> : [];
  const selectNode = (nodeId: string) => {
    if (source === null) {
      setSource(nodeId);
      return;
    }
    if (source === nodeId) {
      setSource(null);
      return;
    }
    const exists = links.some((link) => link.from === source && link.to === nodeId);
    if (!exists && links.length < activity.maxLinks) {
      setField("links", [...links, { from: source, to: nodeId }]);
    }
    setSource(null);
  };
  const indexById = new Map(activity.nodes.map((node, index) => [node.id, index]));
  const xFor = (index: number) => rtl ? 280 - index * (240 / Math.max(1, activity.nodes.length - 1)) : 40 + index * (240 / Math.max(1, activity.nodes.length - 1));
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <P4Panel register={register} label={translate("common.linkDiagram")}>
        <p>{translate("common.selectSourceTarget")}</p>
        <svg viewBox="0 0 320 100" role="img" aria-label={translate("common.linkDiagram")} style={{ display: "block", width: "100%" }}>
          <defs>
            <marker id="p4-link-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0 L10 5 L0 10 Z" fill="var(--brand-700)" />
            </marker>
          </defs>
          {links.map((link, index) => {
            const from = indexById.get(link.from) ?? 0;
            const to = indexById.get(link.to) ?? 0;
            const direction = Math.sign(xFor(to) - xFor(from));
            return <line key={index} x1={xFor(from) + direction * 19} y1="52" x2={xFor(to) - direction * 19} y2="52" stroke="var(--brand-700)" strokeWidth="4" markerEnd={activity.directed ? "url(#p4-link-arrow)" : undefined} />;
          })}
          {activity.nodes.map((node, index) => (
            <g key={node.id}>
              <title>{node.label}</title>
              <circle cx={xFor(index)} cy="52" r="18" fill="var(--brand-wash)" stroke="var(--brand-700)" strokeWidth="3" />
              <text x={xFor(index)} y="57" textAnchor="middle" fill="var(--ink)">{node.label.slice(0, 1).toLocaleUpperCase()}</text>
            </g>
          ))}
        </svg>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-around", gap: "var(--space-2)" }}>
          {activity.nodes.map((node) => (
            <P4Button
              key={node.id}
              register={register}
              disabled={locked || (links.length >= activity.maxLinks && source === null)}
              pressed={source === node.id}
              onClick={() => selectNode(node.id)}
              style={{ display: "grid", justifyItems: "center", alignContent: "center", gap: "var(--space-1)" }}
            >
              <span aria-hidden="true">{node.label.slice(0, 1).toLocaleUpperCase()}</span>
              <span>{node.label}</span>
            </P4Button>
          ))}
        </div>
        {source && (
          <p aria-live="polite" role="status">
            {translate("common.sourceSelected", { node: activity.nodes.find((node) => node.id === source)?.label ?? source })}
          </p>
        )}
      </P4Panel>
      <P4Panel register={register} label={translate("common.links")}>
        <h3 style={{ margin: 0 }}>{translate("common.links")}</h3>
        <ul style={{ margin: 0, paddingInlineStart: "var(--space-5)" }}>
          {links.map((link, index) => (
            <li key={`${link.from}-${link.to}`} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-2)" }}>
              <span>{translate("common.relationship", {
                from: activity.nodes.find((node) => node.id === link.from)?.label ?? link.from,
                to: activity.nodes.find((node) => node.id === link.to)?.label ?? link.to,
              })}</span>
              <P4Button
                register={register}
                disabled={locked}
                ariaLabel={`${translate("common.remove")}: ${translate("common.relationship", {
                  from: activity.nodes.find((node) => node.id === link.from)?.label ?? link.from,
                  to: activity.nodes.find((node) => node.id === link.to)?.label ?? link.to,
                })}`}
                onClick={() => setField("links", links.filter((_, linkIndex) => linkIndex !== index))}
              >
                {translate("common.remove")}
              </P4Button>
            </li>
          ))}
        </ul>
      </P4Panel>
    </div>
  );
}

export function LinkDiagram(props: Props) {
  const activity = props.scene.bandActivity?.kind === "linkdiagram" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="linkdiagram" derive={(model, config) => linkDiagramValues(model as Activity, config)}>
      {(model) => <LinkDiagramModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
