import * as React from "react";
import { useTranslations } from "@mobile/i18n";
import {
  AssignmentBoard,
  Label,
  Options,
  type P7NativeProps,
} from "./p7NativeUi";
export function TimelineNative(p: P7NativeProps) {
  const [zoom, setZoom] = React.useState(""),
    t = useTranslations("learner.lesson.stage.band.p7"),
    a = p.scene.bandActivity;
  if (a?.kind !== "timeline") return null;
  const view = a.zoom?.find((z) => z.id === zoom);
  return (
    <AssignmentBoard
      p={p}
      items={a.events.map((e) => ({
        ...e,
        label: e.date ? `${e.label} (${e.date})` : e.label,
      }))}
      bins={a.slots}
      questions={
        a.links
          ? a.events
              .slice(1)
              .map((e, i) => ({
                id: `link:${i}`,
                type: "link",
                prompt: `${a.events[i].label} → ${e.label}`,
              }))
          : []
      }
    >
      {a.zoom && (
        <Options
          p={p}
          label={t("zoom")}
          options={a.zoom}
          selected={[zoom]}
          onSelect={(o) => setZoom(o.id)}
        />
      )}
      {view && <Label>{view.label}</Label>}
    </AssignmentBoard>
  );
}
