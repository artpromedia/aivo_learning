"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { AssignmentBoard, Options, type P7Props } from "./p7Shared";

export function Timeline(props: P7Props) {
  const t = useTranslations("learner.lesson.stage.band.p7");
  const [zoom, setZoom] = React.useState("");
  const a = props.scene.bandActivity;
  if (a?.kind !== "timeline") return null;
  const view = a.zoom?.find(z => z.id === zoom);
  return <AssignmentBoard props={props} items={a.events.map(e => ({ ...e, label: e.date ? `${e.label} (${e.date})` : e.label }))} bins={a.slots} extra={a.links ? a.events.slice(1).map((event, i) => ({ id: `link:${i}`, prompt: `${a.events[i].label} → ${event.label}`, type: "choice", options: [t("because"), t("so")] })).map(q => ({ ...q, type: "link" })) : undefined}>
    {a.zoom && <Options props={props} label={t("zoom")} options={a.zoom} selected={[zoom]} onSelect={o => setZoom(o.id)} />}
    {view && <p>{view.label}</p>}
  </AssignmentBoard>;
}
