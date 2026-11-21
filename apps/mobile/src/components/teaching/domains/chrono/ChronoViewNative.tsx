import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { Defs, G, Line, Marker, Path, Rect, Text as SvgText } from "react-native-svg";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { ChronoKind, Display, Translate } from "./types";

export const LargeText = React.createContext(false);
export function Copy({ children, heading = false, strong = false, live = false, testID }: { children: React.ReactNode; heading?: boolean; strong?: boolean; live?: boolean; testID?: string }) {
  const large = React.useContext(LargeText);
  return <Text testID={testID} accessibilityRole={heading ? "header" : "text"} accessibilityLiveRegion={live ? "polite" : "none"} style={[s.copy, large && s.large, strong && s.strong, heading && s.heading]}>{children}</Text>;
}
interface Props { display: Display; t: Translate; task?: boolean }
function Notes({ display }: Props) { return <View style={s.stack}>{display.notes.map((note, index) => <Copy key={index}>{note}</Copy>)}</View>; }
function Rows({ display }: Props) { return <View style={s.stack} accessibilityRole="list">{display.rows.map((row, index) => <View key={index} style={s.card}><Copy strong>{row.label}</Copy>{!!row.detail && <Copy>{row.detail}</Copy>}</View>)}</View>; }
function Sources({ display, t }: Props) { return <View style={s.stack}>{display.sources.map((source, index) => <View key={index} style={s.card}>
  <Copy heading>{source.title}</Copy>{!!source.byline && <Copy>{source.byline}</Copy>}{!!source.provenance && <Copy>{source.provenance}</Copy>}{!!source.citation && <><Copy strong>{t("provenance")}</Copy><Copy>{source.citation}</Copy></>}
  <Copy strong>{t("original")}</Copy><View style={s.quote}><Copy testID="chrono-original">{source.original}</Copy></View>
  {!!source.supportedReading && <View style={s.separate}><Copy strong>{t("supportedReading")}</Copy><Copy>{source.supportedReading}</Copy></View>}
  {!!source.bridge && <View style={s.separate}><Copy strong>{t("bridge")}</Copy><Copy>{source.bridge}</Copy></View>}
</View>)}</View>; }
function TimelineView(props: Props) { return <View style={s.stack}>{props.display.lanes.map((lane, index) => <View key={index} style={s.card}><Copy heading>{lane.label}</Copy><View accessibilityRole="list" style={s.stack}>{lane.events.map((event, at) => <View key={at} style={s.card}><Copy strong>{event.label}</Copy><Copy>{event.date}</Copy>{!!event.status && <Copy>{event.status}</Copy>}</View>)}</View></View>)}<Notes {...props} /></View>; }
function SourceView(props: Props) { return <View style={s.stack}><Sources {...props} /><Notes {...props} /></View>; }
function CauseView(props: Props) { return <View style={s.stack}><Copy heading>{props.t("causeDiagram")}</Copy><Rows {...props} /><Notes {...props} /></View>; }
function MapView({ display, t }: Props) {
  const id = React.useId().replace(/:/g, ""); const map = display.map;
  if (!map) return <Copy>{t("unavailable")}</Copy>;
  return <View style={s.stack}><Copy heading>{t("map")}</Copy><Copy>{map.north}. {map.scale}</Copy>
    <View style={s.map} accessible accessibilityRole="image" accessibilityLabel={`${display.title}. ${t("mapHelp")}`} testID="chrono-map"><Svg width="100%" height="100%" viewBox="-12 -12 124 124">
      <Defs><Marker id={`${id}-arrow`} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={4} markerHeight={4} orient="auto-start-reverse"><Path d="M 0 0 L 10 5 L 0 10 z" fill={C.ink} /></Marker></Defs>
      <Rect x={0} y={0} width={100} height={100} fill="none" stroke={C.ink} strokeWidth={0.4} />
      {map.routes.map((route, index) => <Line key={index} x1={route.x1} y1={route.y1} x2={route.x2} y2={route.y2} stroke={C.ink} strokeWidth={0.5} markerEnd={`url(#${id}-arrow)`} />)}
      {map.points.map((point, index) => <G key={index}><SvgText x={point.x} y={point.y} textAnchor="middle" fontSize={6} fill={C.ink}>{point.glyph}</SvgText><SvgText x={point.x} y={point.y} dy={6} textAnchor="middle" fontSize={4} fill={C.ink}>{point.marker}</SvgText></G>)}
    </Svg></View>
    <Copy heading>{t("key")}</Copy>{map.key.map((entry, index) => <Copy key={index}>{entry.glyph} {entry.label}</Copy>)}
    <Copy heading>{t("textMap")}</Copy>{map.points.map((point, index) => <Copy key={index}>{point.marker}. {point.label}: {point.symbolLabel}. {point.positionLabel}</Copy>)}
    <Rows display={display} t={t} /><Notes display={display} t={t} />
  </View>;
}
function CivicView(props: Props) { return <View style={s.stack}><Copy heading>{props.t("process")}</Copy><Rows {...props} /><Sources {...props} /><Notes {...props} /></View>; }
function EconomicView({ display, t }: Props) { return <View style={s.stack}><Copy heading>{t("economy")}</Copy><View testID="chrono-table"><View style={s.tableRow}><View style={s.cell}><Copy strong>{t("item")}</Copy></View><View style={s.cell}><Copy strong>{t("detail")}</Copy></View></View>{display.rows.map((row, index) => <View key={index} style={s.tableRow}><View style={s.cell}><Copy strong>{row.label}</Copy></View><View style={s.cell}><Copy>{row.detail}</Copy></View></View>)}</View><Notes display={display} t={t} /></View>; }
function ClaimView(props: Props) { return <View style={s.stack}><Copy heading>{props.t("claims")}</Copy><Sources {...props} /><Notes {...props} /></View>; }
const views = { "chrono-timeline": TimelineView, "chrono-source-inquiry": SourceView, "chrono-cause-consequence": CauseView, "chrono-place-map": MapView, "chrono-civic-process": CivicView, "chrono-economic-choice": EconomicView, "chrono-claim-check": ClaimView };
export function ChronoViewNative({ kind, ...props }: Props & { kind: ChronoKind }) { const Content = views[kind]; return <View style={s.stack} testID={`chrono-view-${kind}`}>{!props.task && kind !== "chrono-source-inquiry" && <Copy heading>{props.display.title}</Copy>}{!!props.display.context && <Copy>{props.display.context}</Copy>}<Content {...props} /></View>; }
const s = StyleSheet.create({ stack: { gap: 12, minWidth: 0, alignSelf: "stretch" }, copy: { fontFamily: FONT.body, fontSize: 16, lineHeight: 25, color: C.ink, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 }, strong: { fontFamily: FONT.bodyBold }, heading: { fontFamily: FONT.heading }, card: { borderWidth: 1, borderColor: C.muted, borderRadius: RADIUS.md, backgroundColor: C.white, padding: 12, gap: 8, minWidth: 0 }, quote: { borderLeftWidth: 4, borderColor: C.muted, paddingLeft: 12 }, separate: { borderTopWidth: 1, borderColor: C.muted, paddingTop: 12, gap: 8 }, map: { width: "100%", aspectRatio: 1 }, tableRow: { flexDirection: "row", alignItems: "stretch" }, cell: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: C.muted, padding: 8 } });
