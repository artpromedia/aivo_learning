import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { Balance, Cell, Decision, Effort, Labels, Movement, Rhythm, Tactics, Trajectory, VigorKind, VigorState } from "./vigor-types";

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
const coordinates = (cells: Cell[]) => cells.map(c => `(${c.x + 1}, ${c.y + 1})`).join(" → ");
function Grid({ cols, rows, mark, minX = 0, minY = 0 }: { cols: number; rows: number; mark: (c: Cell) => string; minX?: number; minY?: number }) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor");
  return <View style={styles.grid}>{Array.from({ length: rows }, (_, y) => <View key={y} style={styles.gridRow} testID="vigor-grid-row">{Array.from({ length: cols }, (_, x) => {
    const c = { x: minX + x, y: minY + y }, value = mark(c);
    const label = value.replace(/\bS\b/g, t("start")).replace(/\bG\b/g, t("goal"));
    return <View key={x} accessible accessibilityLabel={`${t("coordinate", { x: c.x + 1, y: c.y + 1 })}: ${label || t("openSpace")}`} style={styles.cell}><Text style={styles.symbol}>{value}</Text></View>;
  })}</View>)}</View>;
}
function Copy({ children, large = false }: { children: React.ReactNode; large?: boolean }) { return <Text style={[styles.body, large && styles.large]}>{children}</Text>; }
export function VigorSceneNative({ kind, state, large, task = false }: { kind: VigorKind; state: VigorState; large: boolean; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor");
  const text = (value: React.ReactNode) => <Copy large={large}>{value}</Copy>;
  let scene: React.ReactNode;
  if (kind === "movement_pathway") {
    const s = state as Movement;
    scene = <><Grid cols={s.cols} rows={s.rows} mark={c => same(c, s.start) ? "S" : same(c, s.goal) ? "G" : s.blocked.some(b => same(b, c)) ? "×" : s.derived.visited.some(b => same(b, c)) ? String(s.derived.visited.findIndex(b => same(b, c)) + 1) : ""} />
      {text(`S · ${t("start")} (${s.start.x + 1}, ${s.start.y + 1}) · G · ${t("goal")} (${s.goal.x + 1}, ${s.goal.y + 1})`)}
      {text(t("path", { cells: coordinates(s.derived.visited) }))}
      {s.blocked.map((b, i) => <Copy key={i} large={large}>× {b.label} ({b.x + 1}, {b.y + 1})</Copy>)}</>;
  } else if (kind === "rhythm_sequence") {
    const s = state as Rhythm;
    scene = <View style={styles.row} accessibilityLabel={t("timeline")}>{Array.from({ length: s.derived.totalCounts }, (_, i) => <View key={i} style={styles.count}><Copy large={large}>{i + 1}</Copy><Copy large={large}>{s.derived.landings.find(l => l.count === i + 1)?.move ?? "—"}</Copy></View>)}</View>;
  } else if (kind === "object_trajectory") {
    const s = state as Trajectory, cells = [...s.derived.path, s.target.center, ...(s.obstacle ? [s.obstacle.cell] : [])];
    const minX = Math.min(0, ...cells.map(c => c.x)), maxX = Math.max(7, ...cells.map(c => c.x)), maxY = Math.max(8, ...cells.map(c => c.y));
    scene = <><Grid cols={maxX - minX + 1} rows={maxY + 1} minX={minX} mark={c => [same(c, s.target.center) ? "G" : "", same(c, s.derived.landing) ? "●" : "", s.obstacle && same(c, s.obstacle.cell) ? "×" : "", s.derived.path.some(p => same(p, c)) ? String(s.derived.path.findIndex(p => same(p, c)) + 1) : ""].filter(Boolean).join(" ")} />
      {text(t("path", { cells: coordinates(s.derived.path) }))}{text(`G · ${t("goal")}: ${s.target.label} (${s.target.center.x + 1}, ${s.target.center.y + 1})`)}
      {text(`${s.object} · ${s.sendType} · ${s.force} · ${s.direction} · ${s.releaseHeight} · ${s.surface}`)}{s.obstacle && text(`× ${s.obstacle.label}`)}</>;
  } else if (kind === "tactics_board") {
    const s = state as Tactics, players = [...s.ownTeam, ...s.opponents];
    scene = <><Grid cols={s.cols} rows={s.rows} mark={c => {
      const player = players.findIndex(p => same(p.cell, c));
      if (player >= 0) return String(player + 1);
      return [same(c, s.goal) ? "G" : "", [...s.supportCandidates, ...s.defenseCandidates].some(p => same(p.cell, c)) ? "□" : "", s.derived.lanes.some(l => l.cells.some(p => same(p, c))) ? "·" : "", s.derived.defensiveLaneCells?.some(p => same(p, c)) ? "┆" : ""].filter(Boolean).join(" ");
    }} />
      {text(`G · ${t("goal")} (${s.goal.x + 1}, ${s.goal.y + 1})`)}
      {players.map((p, i) => <Copy key={p.id} large={large}>{i + 1}. {p.name} ({p.cell.x + 1}, {p.cell.y + 1}) {p.id === s.ballHolder ? `● ${t("ball")}` : ""} {"turns" in p && typeof p.turns === "number" ? t("turns", { n: p.turns }) : ""}</Copy>)}
      {s.derived.lanes.map(l => <Copy key={l.teammate} large={large}>{players.find(p => p.id === l.teammate)?.name} · {t("path", { cells: coordinates(l.cells) })}</Copy>)}
      {text(t("path", { cells: coordinates(s.derived.defensiveLaneCells ?? []) }))}</>;
  } else if (kind === "balance_base") {
    const s = state as Balance;
    scene = <>{s.positions.map(p => <View key={p.id} style={styles.card}>
      <Copy large={large}>{p.shape}</Copy>
      <View style={styles.balance}>
        <View style={[styles.support, { width: { narrow: "20%", medium: "50%", wide: "80%" }[p.baseWidth] as `${number}%` }]} />
        <View style={[styles.center, { left: p.centerOverBase ? "48%" : "90%", top: { low: 66, middle: 40, high: 10 }[p.centerHeight] }]} />
      </View>
      <Copy large={large}>{p.baseWidth} · {p.centerHeight} · {p.basePoints.join(", ")}</Copy>
      <Copy large={large}>{t("contacts", { n: s.derived.positions.find(v => v.id === p.id)!.contactCount })}</Copy>
      <Copy large={large}>{t("center", { value: t(p.centerOverBase ? "yes" : "no") })}</Copy>
    </View>)}</>;
  } else if (kind === "effort_planner") {
    const s = state as Effort;
    scene = <>{text(`${s.character} · ${t("fictional")}`)}{s.mode !== "body" && <>{text(t("goalPlan", { components: s.goal.components.join(", "), days: s.goal.minRestDays }))}
      {s.weeklyPlan.map(c => <View key={c.day} style={styles.card}><Copy large={large}>{c.day} · {c.activity}</Copy><Copy large={large}>{c.component} · {c.intensity}</Copy><Copy large={large}>{t("minutes", { n: c.minutes })}</Copy></View>)}
      {text(t("reference", { n: s.referenceMinutes }))}</>}
      <View style={styles.card}>{text(t("body"))}{text(t(`activity.${s.bodyActivity}`))}
        {text(`${s.bodySystem} · ${t("pulse", { before: s.fictionalPulse.before, after: s.fictionalPulse.after })}`)}{text(t(`talk.${s.talkEvidence}`))}
        {s.derived.talkScale?.map(v => <Copy key={v.level} large={large}>{v.level}: {t(`talk.${v.evidence}`)}</Copy>)}
        {text(t(`warmup.${s.warmupStage}`))}{text(s.fittEdit.text)}{text(s.derived.bodySignalText)}
        {text(`${s.conditions} · ${t("water")}: ${t(s.waterAvailable ? "yes" : "no")} · ${t("shade")}: ${t(s.shadeAvailable ? "yes" : "no")}`)}
        {!task && text(s.derived.bodyEffect)}
      </View></>;
  } else if (kind === "label_compare") {
    const s = state as Labels;
    scene = <>{text(`${s.nutrient} (${s.nutrient === "sodium" ? "mg" : "g"})`)}<View style={styles.table}>
      <View style={styles.tableRow}><View style={styles.tableCell} />{s.foods.map(f => <View key={f.name} style={styles.tableCell}><Copy large={large}>{f.name}</Copy></View>)}</View>
      {[t("serving"), t("pack"), t("eaten")].map((label, row) => <View key={row} style={styles.tableRow}><View style={styles.tableCell}><Copy large={large}>{label}</Copy></View>{s.foods.map((f, i) => <View key={i} style={styles.tableCell}>
        <Copy large={large}>{row === 0 ? f.perServing[s.nutrient] : row === 1 ? s.derived.packTotals[i]![s.nutrient] : s.derived.eatenTotals[i]![s.nutrient]}</Copy>
        <Copy large={large}>{row === 0 ? f.servingLabel : t("servings", { n: row === 1 ? f.servingsPerPack : f.servingsEaten })}</Copy>
      </View>)}</View>)}</View></>;
  } else {
    const s = state as Decision;
    scene = <>{text(s.setting)}{s.cues.map(c => <View key={c.id} style={styles.card}><Copy large={large}>{c.text}</Copy></View>)}{!task && s.derived.flaggedCueTexts.map((v, i) => <Copy key={i} large={large}>{v}</Copy>)}</>;
  }
  return <View style={styles.wrap} testID={`vigor-scene-${kind}`}><Text accessibilityRole="header" style={[styles.body, large && styles.large]}>{state.title}</Text>{scene}</View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  body: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
  grid: { width: "100%", maxWidth: 360, direction: "ltr" }, gridRow: { flexDirection: "row" },
  cell: { flex: 1, aspectRatio: 1, borderWidth: 0.5, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  symbol: { fontFamily: FONT.body, fontSize: 12, color: C.ink, textAlign: "center" },
  card: { padding: 10, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, gap: 6 },
  count: { minWidth: 56, maxWidth: 150, flexShrink: 1, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  balance: { width: "100%", maxWidth: 240, height: 100, alignItems: "center" },
  support: { position: "absolute", bottom: 0, height: 8, backgroundColor: C.ink },
  center: { position: "absolute", width: 12, height: 12, borderRadius: 6, backgroundColor: C.ink },
  table: { width: "100%" }, tableRow: { flexDirection: "row", borderBottomWidth: 1, borderColor: C.border },
  tableCell: { flex: 1, minWidth: 0, padding: 6, gap: 4 },
});
