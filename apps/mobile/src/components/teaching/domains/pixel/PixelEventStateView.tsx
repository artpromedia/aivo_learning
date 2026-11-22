import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelEventState {
  world: { width: number; height: number };
  derived: {
    sprite: { x: number; y: number; square: string };
    cells: { x: number; y: number; label: string }[];
    variables: { name: string; value: string }[];
    console: string[];
    blocks: { id: string; notation: string; current: boolean; hat: boolean }[];
    triggers: { number: number; notation: string; current: boolean }[];
    trace: { trigger: number; event: string; line: string; notation: string; variables: { name: string; value: string }[]; sprite: { square: string } }[];
  };
}

export function PixelEventStateView({ state, large = false }: { state: PixelEventState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), body = [styles.body, large && styles.large];
  return <View style={styles.wrap} testID="pixel-event-state">
    <Text style={body}>{s("sprite")} · {state.derived.sprite.square}</Text>
    <View accessibilityLabel={s("spriteWorld")} style={styles.grid}>
      {Array.from({ length: state.world.height }, (_, y) => <View key={y} style={styles.row}>{state.derived.cells.filter(c => c.y === y).map(cell => {
        const sprite = cell.x === state.derived.sprite.x && cell.y === state.derived.sprite.y;
        return <View key={cell.label} accessible accessibilityLabel={cell.label + (sprite ? " · " + s("sprite") : "")} style={styles.cell} testID={sprite ? "pixel-sprite" : undefined}><Text style={body}>{sprite ? "★" : "·"}</Text><Text style={styles.square}>{cell.label}</Text></View>;
      })}</View>)}
    </View>
    <Text style={body}>{s("triggers")}</Text>{state.derived.triggers.map(e => <Text key={e.number} style={body}>{e.number}. {e.notation}</Text>)}
    <Text style={body}>{s("blocks")}</Text>{state.derived.blocks.map(b => <View key={b.id} style={[styles.block, b.current && styles.current, b.hat && styles.hat]} accessibilityLabel={b.current ? s("currentBlock", { line: b.id }) : undefined}><Text style={body}>{b.notation}</Text></View>)}
    <Text style={body}>{s("memory")}</Text>{state.derived.variables.map(v => <Text key={v.name} style={body}>{v.name} = {v.value}</Text>)}
    <Text style={body}>{s("console")}</Text><Text style={body} testID="pixel-event-console">{state.derived.console.join("\n")}</Text>
    <View style={styles.wrap} testID="pixel-event-trace"><Text style={body}>{s("eventTrace")}</Text>{state.derived.trace.map((r, i) => <Text style={body} key={i}>{r.trigger}. {r.event} · {r.notation} · {r.variables.map(v => `${v.name} = ${v.value}`).join(" · ")} · {r.sprite.square}</Text>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, grid: { gap: 3, maxWidth: 360, width: "100%", direction: "ltr" }, row: { flexDirection: "row", gap: 3 },
  cell: { flex: 1, minWidth: 0, aspectRatio: 1, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.sm, alignItems: "center", justifyContent: "center" },
  square: { color: C.ink, fontSize: 10 }, body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
  block: { padding: 8, borderWidth: 2, borderColor: C.bg, borderRadius: RADIUS.md }, current: { borderColor: C.ink }, hat: { backgroundColor: C.border },
});
