import * as React from "react";
import { FormulaTextNative, type Formula } from "./FormulaTextNative";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { Circle, G, Rect } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface LabState {
  view: string; gradeBand: string; title: string; source: string;
  derived: { display: {
    formulas?: Formula[]; givens: { label: string; value: string }[]; results: { label: string; value: string }[];
    points: { x: number; y: number; radius: number }[];
    shells: { radius: number; electrons: { x: number; y: number }[] }[];
    ledger: { label: string; before: number; after: number }[];
  } };
}
export interface MatterState extends LabState { atom: { protons: number; neutrons: number; electrons: number } }
export function LabRecordNative({ state, task = false, large = false }: { state: LabState; task?: boolean; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), d = state.derived.display, text = [styles.text, large && styles.large];
  return <View style={styles.stack}>
    <View accessibilityLabel={t("givenRecord")}>{d.givens.map((r, j) => <Text key={j} style={text}><FormulaTextNative text={r.label} formulas={d.formulas} />: <FormulaTextNative text={r.value} formulas={d.formulas} /></Text>)}</View>
    {!!d.ledger.length && <View testID="science-ledger" style={styles.stack}><Text accessibilityRole="header" style={text}>{t("quantityLedger")}</Text>
      <View style={styles.row}>{["recordLabel", "beforeSide", "afterSide"].map(key => <Text key={key} style={[text, styles.cell]}>{t(key)}</Text>)}</View>
      {d.ledger.map((r, j) => <View key={j} style={styles.row}><Text style={[text, styles.cell]}><FormulaTextNative text={r.label} formulas={d.formulas} /></Text><Text style={[text, styles.cell]}>{r.before}</Text><Text style={[text, styles.cell]}>{r.after}</Text></View>)}
    </View>}
    {!task && <View accessibilityLabel={t("computedRecord")}>{d.results.map((r, j) => <Text key={j} style={text}><FormulaTextNative text={r.label} formulas={d.formulas} />: <FormulaTextNative text={r.value} formulas={d.formulas} /></Text>)}</View>}
  </View>;
}
export function MatterViewNative({ state, task = false, large = false }: { state: MatterState; task?: boolean; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), d = state.derived.display, text = [styles.text, large && styles.large];
  return <View style={styles.card} testID="spark-matter">
    <Text accessibilityRole="header" style={text}>{state.title} · {t(`${state.source}Data`)}</Text>
    {(d.points.length > 0 || d.shells.length > 0) && <>
      <Svg viewBox="0 0 240 160" width="100%" height={200} accessibilityRole="image" accessibilityLabel={t(state.view === "atom" ? "atomModel" : "particleModel")} testID="matter-diagram">
        {d.points.length > 0 && <><Rect x="5" y="5" width="225" height="145" fill="none" stroke={C.ink} />{d.points.map((p, j) => <Circle key={j} cx={p.x} cy={p.y} r={p.radius} fill={C.ink} testID="matter-particle" />)}</>}
        {d.shells.map((shell, j) => <G key={j}><Circle cx="120" cy="80" r={shell.radius} fill="none" stroke={C.ink} />{shell.electrons.map((e, k) => <Circle key={k} cx={e.x} cy={e.y} r="3" fill={C.ink} testID="atom-electron" />)}</G>)}
        {state.view === "atom" && <Circle cx="120" cy="80" r="8" fill={C.ink} />}
      </Svg><Text style={text}>{t("notToScale")}</Text>{state.view === "atom" && <Text style={text}>{t("nucleusCounts", { protons: state.atom.protons, neutrons: state.atom.neutrons })}</Text>}
    </>}
    <LabRecordNative state={state} task={task} large={large} />
  </View>;
}
export const styles = StyleSheet.create({ card: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 12, gap: 12 }, stack: { gap: 8 }, row: { flexDirection: "row" }, cell: { flex: 1, borderWidth: 1, borderColor: C.border, padding: 6 }, text: { color: C.ink, fontFamily: FONT.body, fontSize: 16 }, large: { fontSize: 20 } });
