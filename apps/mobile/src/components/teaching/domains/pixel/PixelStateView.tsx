import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelState {
  program: { width: number; height: number; start: { x: number; y: number; heading: string }; obstacles?: { x: number; y: number }[] };
  goal: { x: number; y: number } | null;
  derived: {
    position: { x: number; y: number; heading: string }; pose: string;
    cells: { x: number; y: number; label: string }[];
    commands: { number: number; notation: string; current: boolean; part: number }[];
    trace: { command: number; notation: string; pose: string; position: { x: number; y: number; heading: string }; blocked: boolean }[];
    routes: string[];
  };
}
export interface PixelDisplayModel<S = PixelState> {
  construct: string;
  beats: { id: string; state: S; caption: string; why?: string }[];
  guided: PixelDisplayTask<S>;
  misconception: { id: string; claimHolds: boolean; prompt: string; state: S; feedbackYes: string; feedbackNo: string; reteach: PixelDisplayModel<S>["beats"]; fresh: PixelDisplayTask<S> };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}
export interface PixelDisplayTask<S = PixelState> { id: string; prompt: string; state: S; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }

const arrows: Record<string, string> = { east: "→", south: "↓", west: "←", north: "↑" };
export function PixelStateView({ state, large = false }: { state: PixelState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel");
  const body = [styles.body, large && styles.large];
  return <View style={styles.wrap} testID="pixel-state">
    <Text style={body}>{s("position", { pose: state.derived.pose })}</Text>
    <View accessibilityLabel={s("grid")} style={styles.grid}>
      {Array.from({ length: state.program.height }, (_, y) => <View key={y} style={styles.row}>
        {state.derived.cells.filter(cell => cell.y === y).map(({ x, label: square }) => {
          const robot = x === state.derived.position.x && y === state.derived.position.y;
          const goal = x === state.goal?.x && y === state.goal.y;
          const obstacle = state.program.obstacles?.some(o => o.x === x && o.y === y);
          const label = square + (robot ? " · " + s("robot") + " " + arrows[state.derived.position.heading] : "") + (goal ? " · " + s("goal") : "") + (obstacle ? " · " + s("obstacle") : "");
          return <View key={x} accessible accessibilityLabel={label} style={styles.cell} testID={robot ? "pixel-robot" : undefined}>
            <Text style={styles.symbol}>{robot ? arrows[state.derived.position.heading] + (goal ? "◎" : "") : obstacle ? "■" : goal ? "◎" : "·"}</Text><Text style={styles.coordinate}>{square}</Text>
          </View>;
        })}
      </View>)}
    </View>
    <Text style={body}>{s("robot")} → · {s("goal")} ◎ · {s("obstacle")} ■</Text>
    <Text style={body}>{s("commands")}</Text>
    {state.derived.commands.map(c => <View key={c.number} style={[styles.command, c.current && styles.current]} accessibilityLabel={c.current ? s("current", { number: c.number }) : undefined}>
      <Text style={body}>{s("part", { number: c.part })} · {c.number}. {c.notation}</Text>
    </View>)}
    {state.derived.routes.length > 0 && <><Text style={body}>{s("routes")}</Text>{state.derived.routes.map((route, i) => <Text style={body} key={i}>{route}</Text>)}</>}
    <View testID="pixel-trace" style={styles.wrap}><Text style={body}>{s("trace")}</Text>
      {state.derived.trace.map((row, i) => <Text key={i} style={body}>{row.command}. {row.notation} · {row.pose}{row.blocked ? " · " + s("blocked") : ""}</Text>)}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, grid: { gap: 3, maxWidth: 360, width: "100%", direction: "ltr" }, row: { flexDirection: "row", gap: 3 },
  cell: { flex: 1, minWidth: 0, aspectRatio: 1, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.sm, alignItems: "center", justifyContent: "center" },
  symbol: { color: C.ink, fontSize: 18 }, coordinate: { color: C.ink, fontSize: 10 },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
  command: { padding: 8, borderWidth: 2, borderColor: C.bg, borderRadius: RADIUS.md }, current: { borderColor: C.ink },
});
