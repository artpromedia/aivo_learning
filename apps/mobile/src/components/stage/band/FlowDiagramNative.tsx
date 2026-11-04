import * as React from "react";
import {
  Button,
  Label,
  Options,
  Surface,
  useP7,
  type P7NativeProps,
} from "./p7NativeUi";
export function FlowDiagramNative(p: P7NativeProps) {
  const ui = useP7(p),
    [path, setPath] = React.useState<string[]>([]),
    [pick, setPick] = React.useState(""),
    a = p.scene.bandActivity;
  if (a?.kind !== "flow") return null;
  const label = (id: string) => a.nodes.find((n) => n.id === id)?.label ?? id,
    last = path.at(-1);
  const choices =
    a.task === "pickEdge"
      ? a.edges.map((e) => ({
          id: `${e.from}>${e.to}`,
          label: `${label(e.from)} → ${label(e.to)} ${e.label ?? ""}`.trim(),
        }))
      : a.nodes
          .filter(
            (n) =>
              !last ||
              a.task !== "path" ||
              a.edges.some(
                (e) =>
                  (e.from === last && e.to === n.id) ||
                  (!e.directed && e.to === last && e.from === n.id),
              ),
          )
          .map((n) => ({ id: n.id, label: n.label, glyph: n.glyph }));
  return (
    <Surface p={p} {...ui}>
      {a.prompt && <Label>{a.prompt}</Label>}
      <Label>{ui.t("connections")}</Label>
      {a.edges.map((e, i) => (
        <Label key={i}>
          {label(e.from)} {e.directed ? "→" : "↔"} {label(e.to)} {e.label}
        </Label>
      ))}
      <Options
        p={p}
        label={ui.t("chooseNode")}
        options={choices}
        selected={[pick]}
        onSelect={(o) => {
          if (a.task === "path") {
            setPath((v) => [...v, o.id]);
            ui.setStatus(
              ui.t("pathState", {
                value: [...path, o.id].map(label).join(" → "),
              }),
            );
          } else {
            setPick(o.id);
            ui.setStatus(o.label);
          }
        }}
      />
      {a.task === "path" && (
        <>
          <Label>
            {ui.t("pathState", { value: path.map(label).join(" → ") })}
          </Label>
          <Button
            p={p}
            label={ui.t("undo")}
            disabled={!path.length}
            onPress={() => setPath((v) => v.slice(0, -1))}
          />
        </>
      )}
      <Button
        p={p}
        primary
        label={ui.t("check")}
        disabled={a.task === "path" ? !path.length : !pick}
        onPress={() =>
          void ui.submit(a.task === "path" ? { path } : { assigned: { pick } })
        }
      />
    </Surface>
  );
}
