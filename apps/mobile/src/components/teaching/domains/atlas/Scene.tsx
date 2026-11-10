import * as React from "react";
import { ScrollView, View } from "react-native";
import Svg, { Circle, Defs, Line, Marker, Path, Polygon, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { ART } from "@mobile/theme";
import { Copy, Action, s } from "./ui";
import type { SceneState } from "./types";

const colours: Record<string, string> = { red: ART.red100, blue: ART.blue100, green: ART.green100, plain: "#fff" };

export function Scene({ kind, state, large, worked = false }: { kind: string; state: SceneState; large: boolean; worked?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.atlas");
  const titles: Record<string, string> = {
    atlas_grid_map: t("scene.atlas_grid_map"), atlas_route: t("scene.atlas_route"), atlas_lat_long: t("scene.atlas_lat_long"),
    atlas_climate_chart: t("scene.atlas_climate_chart"), atlas_elevation: t("scene.atlas_elevation"), atlas_data_layers: t("scene.atlas_data_layers"),
    atlas_population: t("scene.atlas_population"), atlas_flow_chain: t("scene.atlas_flow_chain"), atlas_region_compare: t("scene.atlas_region_compare"),
    atlas_decision_matrix: t("scene.atlas_decision_matrix"), atlas_place_sort: t("scene.atlas_place_sort"),
  };
  const p = state.presentation, id = React.useId().replace(/:/g, "");
  const [layers, setLayers] = React.useState(p.layers), [tableOpen, setTableOpen] = React.useState(false);
  const [card, setCard] = React.useState<string | null>(null), [placed, setPlaced] = React.useState<Record<string, string>>({});
  const [notice, setNotice] = React.useState("");
  const table = <View style={s.panel} testID="atlas-table"><Copy large={large} accessibilityRole="header">{titles[kind]}</Copy><ScrollView horizontal nestedScrollEnabled accessibilityLabel={t("table")} style={{ maxWidth: "100%" }}>
    <View>{p.rows.map((row, i) => <View key={i} style={{ flexDirection: "row" }}>{row.map((value, j) => <Copy key={j} large={large} style={{ width: row.length === 1 ? p.columns * 150 : 150, padding: 8 }}>{value}</Copy>)}</View>)}</View>
  </ScrollView></View>;
  const renderCard = (c: typeof p.cards[number]) => <View key={c.id} style={{ backgroundColor: colours[c.colour], padding: c.size === "large" ? 12 : c.size === "small" ? 2 : 6 }}>
    <Action label={`${c.label}. ${c.description}`} testID={`atlas-card-${c.id}`} selected={card === c.id} onPress={() => setCard(c.id)} large={large}><Copy large={large} style={s.bold}>{c.label}</Copy><Copy large={large}>{c.description}</Copy></Action>
  </View>;
  if (state.view === "table") return <View testID="atlas-view-table">{table}</View>;
  if (state.view === "steps") return <View testID="atlas-view-steps" style={s.wrap}>{(worked ? p.steps : state.inputLabels ?? []).map((text, i) => <Copy key={i} large={large}>{text}</Copy>)}</View>;
  return <View testID="atlas-view-map" style={s.wrap}>
    {p.schematic && <Copy large={large} style={s.bold}>{t("schematic")}</Copy>}
    {p.layers.length > 0 && <View style={s.wrap}><Copy large={large}>{t("layers")}</Copy>{p.layers.map(layer => <Action key={layer} label={layer} role="checkbox" checked={layers.includes(layer)} large={large} onPress={() => setLayers(values => values.includes(layer) ? values.filter(v => v !== layer) : [...values, layer])} />)}</View>}
    {p.marks.length > 0 && !large && <View accessible accessibilityRole="image" accessibilityLabel={titles[kind]} style={{ width: "100%", aspectRatio: 4 / 3 }} testID="atlas-svg">
      <Svg width="100%" height="100%" viewBox="0 0 640 480">
        <Defs><Marker id={`${id}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><Path d="M 0 0 L 10 5 L 0 10 z" fill={ART.slate600} /></Marker></Defs>
        {p.marks.filter(m => !m.layer || layers.includes(m.layer)).map((m, i) => {
          if (m.type === "text") return <SvgText key={i} x={m.x} y={m.y} fontSize={m.fontSize ?? 22} fill={m.colour}>{m.text}</SvgText>;
          if (m.type === "rect") return <Rect key={i} x={m.x} y={m.y} width={m.width} height={m.height} fill={m.colour} stroke={ART.slate600} />;
          if (m.type === "circle") return <Circle key={i} cx={m.x} cy={m.y} r={m.r} fill="none" stroke={m.colour} strokeWidth={3} />;
          if (m.type === "polyline") return <Polyline key={i} points={m.points} fill="none" stroke={m.colour} strokeWidth={3} />;
          if (m.type === "polygon") return <Polygon key={i} points={m.points} fill={m.colour} stroke={m.colour} />;
          return <Line key={i} x1={m.x} y1={m.y} x2={m.x2} y2={m.y2} stroke={m.colour} strokeWidth={2} markerEnd={m.arrow ? `url(#${id}-arrow)` : undefined} />;
        })}
      </Svg>
    </View>}
    {p.cards.length > 0 && <View style={s.wrap}><Copy large={large}>{t("moveHelp")}</Copy>{p.cards.filter(c => !placed[c.id]).map(renderCard)}<Copy large={large} style={s.bold}>{t("bins")}</Copy>
      {p.bins.map(bin => <View key={bin.id} style={s.panel} testID={`atlas-bin-${bin.id}`}><Action label={bin.label} large={large} disabled={!card} onPress={() => {
        if (!card) return;
        setPlaced(values => { const next = { ...values }; if (state.rule?.mode === "sequence") for (const [id, target] of Object.entries(next)) if (target === bin.id) delete next[id]; next[card] = bin.id; return next; });
        setNotice(t("placed", { bin: bin.label })); setCard(null);
      }} />{p.cards.filter(c => placed[c.id] === bin.id).map(renderCard)}</View>)}<Copy large={large} accessibilityLiveRegion="polite">{notice}</Copy>
    </View>}
    {large || p.marks.length === 0 && p.cards.length === 0 ? table : <><Action label={tableOpen ? t("hideTable") : t("table")} onPress={() => setTableOpen(v => !v)} large={large} />{tableOpen && table}</>}
  </View>;
}
