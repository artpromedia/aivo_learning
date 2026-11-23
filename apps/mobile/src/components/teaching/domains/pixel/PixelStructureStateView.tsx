import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelStructureSnapshot {
  lists: { name: string; storage: string; cells: { index: number; value: string }[] }[];
  dictionary: { key: string; value: string }[];
  output: string | null;
  bitRows: { bit: number; place: number; contribution: number }[];
}
export interface PixelStructureState {
  structure: "store";
  derived: {
    snapshot: PixelStructureSnapshot;
    operations: { notation: string; current: boolean }[];
    trace: { notation: string; state: PixelStructureSnapshot }[];
    bitInputs: { bit: number; place: number }[];
    codebooks: { symbol: string; bits: string; value: number }[][];
  };
}
export function PixelStructureStateView({ state, large = false }: { state: PixelStructureState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, body = [styles.body, large && styles.large], bits: { bit: number; place: number; contribution?: number }[] = d.snapshot.bitRows.length ? d.snapshot.bitRows : d.bitInputs;
  return <View style={styles.wrap} testID="pixel-structure-state">
    <Text style={body}>{s("program")}</Text>{d.operations.map((op, i) => <Text key={i} style={[body, op.current && styles.current]}>{op.current ? "→ " : ""}{op.notation}</Text>)}
    <View testID="pixel-structure-memory"><Text style={body}>{s("memory")}</Text>{d.snapshot.lists.map(list => <View key={list.name} style={styles.box}><Text style={body}>{list.name} → {list.storage}</Text>{list.cells.map(cell => <Text key={cell.index} style={body}>{s("index")}: {cell.index} · {cell.value}</Text>)}{!list.cells.length && <Text style={body}>[]</Text>}</View>)}</View>
    {d.snapshot.dictionary.length > 0 && <View style={styles.box}><Text style={body}>{s("dictionary")}</Text>{d.snapshot.dictionary.map(e => <Text style={body} key={e.key}>{s("dictionaryKey")}: {e.key} · {s("storedValue")}: {e.value}</Text>)}</View>}
    {bits.length > 0 && <View style={styles.box} testID="pixel-structure-bits"><Text style={body}>{s("bitPlaces")}</Text>{bits.map((row, i) => <Text key={i} style={body}>{s("bit")}: {row.bit} · {s("place")}: {row.place} · {s("contribution")}: {row.contribution ?? "·"}</Text>)}</View>}
    {d.codebooks.length > 0 && <View testID="pixel-structure-codebooks"><Text style={body}>{s("codebooks")}</Text>{d.codebooks.map((book, i) => <View key={i} style={styles.box}>{book.map(e => <Text key={e.symbol} style={body}>{e.symbol} → {e.bits} · {s("storedValue")}: {e.value}</Text>)}</View>)}</View>}
    <Text style={body}>{s("console")}</Text><Text style={body} testID="pixel-structure-output">{d.snapshot.output ?? ""}</Text>
    <View testID="pixel-structure-trace"><Text style={body}>{s("trace")}</Text>{d.trace.map((row, i) => <View key={i} style={styles.box}><Text style={body}>{row.notation}</Text>{row.state.lists.map(list => <Text key={list.name} style={body}>{list.name} → {list.storage}: [{list.cells.map(c => c.value).join(", ")}]</Text>)}{row.state.dictionary.map(e => <Text key={e.key} style={body}>{e.key}: {e.value}</Text>)}<Text style={body}>{s("console")}: {row.state.output ?? "·"}</Text></View>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, box: { marginVertical: 4, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
  current: { borderWidth: 1, borderColor: C.ink, borderRadius: RADIUS.md, padding: 8 },
});
