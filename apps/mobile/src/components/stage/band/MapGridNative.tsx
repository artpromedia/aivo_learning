import * as React from "react";
import { ScrollView, View } from "react-native";
import { NATIVE_TOKENS as T } from "@aivo/design-tokens";
import { describeMap } from "@aivo/content-pack/scene-client";
import {
  Button,
  Label,
  Options,
  Questions,
  Surface,
  patterns,
  useP7,
  type P7NativeProps,
} from "./p7NativeUi";
const terrain: Record<string, string> = {
  land: "▦",
  water: "≋",
  forest: "♧",
  mountain: "△",
  desert: "∴",
  ice: "✳",
  city: "▥",
  road: "═",
  park: "❀",
  farm: "▤",
};
export function MapGridNative(p: P7NativeProps) {
  const ui = useP7(p),
    [cursor, setCursor] = React.useState(0),
    [zoom, setZoom] = React.useState(1),
    [text, setText] = React.useState(false),
    [layers, setLayers] = React.useState<string[]>([]),
    [assigned, setAssigned] = React.useState<Record<string, string | number>>(
      {},
    ),
    a = p.scene.bandActivity;
  if (a?.kind !== "mapgrid") return null;
  const describe = (i: number) => {
    const d = describeMap(a, i, layers);
    return [
      ui.t("cell", {
        row: d.row + 1,
        column: d.col + 1,
        terrain: ui.t(`terrain.${d.terrain}`),
      }),
      ...d.labels,
      ...d.markers.map((m) => m.label),
      ...d.layers.map((l) => `${l.label}: ${l.value}`),
      ...(a.axes
        ? [
            ui.t("coordinates", {
              lat: a.axes.lat[d.row],
              lon: a.axes.lon[d.col],
            }),
          ]
        : []),
    ].join(". ");
  };
  const move = (index: number) => {
    const i = Math.max(0, Math.min(a.cells.length - 1, index));
    setCursor(i);
    ui.setStatus(describe(i));
  };
  const cells = a.cells.map((_, i) => ({
    id: String(i),
    value: i,
    label: describe(i),
    glyph: terrain[a.cells[i]],
  }));
  return (
    <Surface p={p} {...ui}>
      {a.compass && <View accessible accessibilityLabel={ui.t("compass")} style={{ alignItems: "center", padding: T.register[p.register].pad, borderWidth: 1, borderColor: T.workspace.border, borderRadius: T.radius.md }}><Label>N ↑</Label><Label>W ←  +  → E</Label><Label>↓ S</Label></View>}
      {a.legend && (
        <View style={{ borderWidth: 1, borderColor: T.workspace.border, borderRadius: T.radius.md, padding: T.register[p.register].pad }}>
          <Label>{ui.t("legend")}</Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>{[...new Set(a.cells)].map(c => <View key={c} style={{ width: "50%", padding: T.register[p.register].gap }}><Label>{terrain[c]} {ui.t(`terrain.${c}`)}</Label></View>)}</View>
          {a.markers?.map(m => <Label key={m.id}>{m.glyph} {m.label}</Label>)}
        </View>
      )}
      <Label>{ui.t("mapZoom")}</Label>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: T.register[p.register].gap }}><Button
        p={p}
        label={ui.t("zoomOut")}
        disabled={zoom === 1}
        onPress={() => setZoom(1)}
      />
      <Button
        p={p}
        label={ui.t("zoomIn")}
        disabled={zoom === 2}
        onPress={() => setZoom(2)}
      />
      <Button
        p={p}
        label={ui.t("showText")}
        selected={text}
        onPress={() => setText((v) => !v)}
      />
      </View>
      {a.layers?.map((l) => (
        <Button
          p={p}
          key={l.id}
          role="checkbox"
          label={l.label}
          glyph={patterns[l.pattern]}
          selected={layers.includes(l.id)}
          onPress={() => {
            setLayers((v) =>
              v.includes(l.id) ? v.filter((id) => id !== l.id) : [...v, l.id],
            );
            ui.setStatus(ui.t("selection", { value: l.label }));
          }}
        />
      ))}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={describe(cursor)}
        accessibilityValue={{
          min: 0,
          max: a.cells.length - 1,
          now: cursor,
          text: describe(cursor),
        }}
        accessibilityActions={[
          { name: "increment", label: ui.t("next") },
          { name: "decrement", label: ui.t("previous") },
        ]}
        onAccessibilityAction={(e) =>
          move(cursor + (e.nativeEvent.actionName === "increment" ? 1 : -1))
        }
      >
        <Label>{describe(cursor)}</Label>
      </View>
      <Button
        p={p}
        label={ui.t("previous")}
        disabled={!cursor}
        onPress={() => move(cursor - 1)}
      />
      <Button
        p={p}
        label={ui.t("next")}
        disabled={cursor === a.cells.length - 1}
        onPress={() => move(cursor + 1)}
      />
      <ScrollView horizontal accessibilityLabel={ui.t("map")}><View style={{ direction: "ltr" }}>
        {a.axes && <View style={{ flexDirection: "row" }}><View style={{ width: T.register[p.register].target }} />{a.axes.lon.map((v, i) => <View key={i} style={{ width: T.register[p.register].target * zoom, alignItems: "center" }}><Label>{v}°</Label></View>)}</View>}
        {Array.from({ length: a.rows }, (_, row) => <View key={row} style={{ flexDirection: "row" }}>
          {a.axes && <View style={{ width: T.register[p.register].target, justifyContent: "center" }}><Label>{a.axes.lat[row]}°</Label></View>}
          {cells.slice(row * a.cols, (row + 1) * a.cols).map(c => <Button key={c.id} p={p} label={c.label} selected={cursor === c.value}
            style={{ width: T.register[p.register].target * zoom, height: T.register[p.register].target * zoom, overflow: "hidden", padding: 0, backgroundColor: ["water", "forest", "park"].includes(a.cells[Number(c.id)]) ? T.color.primaryWash : T.workspace.panel }}
            onPress={() => move(Number(c.id))}>
            <View style={{ position: "absolute", inset: 0, backgroundColor: ["water", "forest", "park"].includes(a.cells[Number(c.id)]) ? T.color.primaryWash : T.workspace.panel, alignItems: "center", justifyContent: "center" }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Label>{c.glyph} {a.markers?.filter(m => m.cell === c.value).map(m => m.glyph).join(" ")}{layers.map(id => ` ${a.layers?.find(l => l.id === id)?.values[Number(c.id)]}`).join("")}</Label></View>
          </Button>)}
        </View>)}
      </View></ScrollView>
      {text &&
        cells.map((c) => (
          <Label key={c.id}>
            {c.glyph} {c.label}
          </Label>
        ))}
      {a.flows?.map((f, i) => (
        <Label key={i}>
          {describe(f.from)} → {describe(f.to)}: {f.label} ({f.weight})
        </Label>
      ))}
      <Questions
        p={p}
        questions={a.questions}
        assigned={assigned}
        setAssigned={setAssigned}
        choices={() => cells}
      />
      <Button
        p={p}
        primary
        label={ui.t("check")}
        disabled={a.questions.some(
          (q) => assigned[q.id] === undefined || assigned[q.id] === "",
        )}
        onPress={() => void ui.submit({ assigned })}
      />
    </Surface>
  );
}
