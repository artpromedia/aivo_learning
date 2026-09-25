import React, { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { AREA_COLOR, F, R, T, TARGET, TONE } from "./theme-bridge";
import { Chip, type CoverageState } from "./Chips";
import { s } from "./strings";

/**
 * Two-pane tablet layout for the native Learning Profile (board 2c). Used by LearningProfile.tsx when
 * useWindowDimensions().width >= 768. Rail rows scroll the content pane to the matching section.
 */
export interface RailSection { key: string; name: string; color: string; chip: string; chipTone: { bg: string; fg: string } }

export function LearningProfileTabletLayout({ learnerName, learnerMeta, initial, sections, governance, onBack, children }: {
  learnerName: string; learnerMeta: string; initial: string; sections: RailSection[]; governance: { title: string; body: string }; onBack: () => void;
  /** Content sections in the same order as `sections`; each is wrapped and measured for rail navigation. */
  children: React.ReactNode[];
}) {
  const scroll = useRef<ScrollView>(null);
  const offsets = useRef<Record<string, number>>({});
  const [active, setActive] = useState(sections[0]?.key);
  const jump = (key: string) => { setActive(key); scroll.current?.scrollTo({ y: Math.max(0, (offsets.current[key] ?? 0) - 12), animated: true }); };
  const onLayoutFor = (key: string) => (e: LayoutChangeEvent) => { offsets.current[key] = e.nativeEvent.layout.y; };

  return (
    <View style={st.root}>
      <View style={st.rail} accessibilityRole="tablist">
        <Pressable onPress={onBack} accessibilityRole="button" style={st.back} hitSlop={8}><Text style={st.backText}>‹ {s("back")}</Text></Pressable>
        <View style={st.learner}>
          <View style={st.avatar}><Text style={st.avatarText}>{initial}</Text></View>
          <View><Text style={st.learnerName}>{learnerName}</Text><Text style={st.learnerMeta}>{learnerMeta}</Text></View>
        </View>
        <Text style={st.eyebrow}>{s("title")}</Text>
        {sections.map((sec) => {
          const isActive = sec.key === active;
          return (
            <Pressable key={sec.key} onPress={() => jump(sec.key)} accessibilityRole="tab" accessibilityState={{ selected: isActive }} style={[st.row, isActive && st.rowActive]}>
              <View style={[st.dot, { backgroundColor: sec.color }]} />
              <Text style={[st.rowText, isActive && { color: T.primary }]}>{sec.name}</Text>
              <Chip label={sec.chip} tone={sec.chipTone} small />
            </Pressable>
          );
        })}
        <View style={st.governance}><Text style={st.governanceTitle}>{governance.title}</Text><Text style={st.governanceBody}>{governance.body}</Text></View>
      </View>
      <ScrollView ref={scroll} style={st.pane} contentContainerStyle={st.paneContent}>
        <View style={st.grid}>
          {React.Children.map(children, (child, i) => (
            <View key={sections[i]?.key ?? i} onLayout={onLayoutFor(sections[i]?.key ?? String(i))} style={[st.cell, sections[i]?.key === "discovery" || sections[i]?.key === "ack" ? st.cellFull : null]}>{child}</View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, flexDirection: "row", backgroundColor: T.bg },
  rail: { width: 300, borderRightWidth: 1, borderRightColor: T.border, backgroundColor: T.card, padding: 12, gap: 6 },
  back: { alignSelf: "flex-start", minHeight: 40, justifyContent: "center", paddingHorizontal: 4 },
  backText: { fontFamily: F.bold, fontSize: 14, color: T.primary },
  learner: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 8, paddingBottom: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: T.primary, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: F.display, fontSize: 16, color: "#FFFFFF" },
  learnerName: { fontFamily: F.bold, fontSize: 15, color: T.ink },
  learnerMeta: { fontFamily: F.body, fontSize: 12, color: T.muted },
  eyebrow: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1, textTransform: "uppercase", color: T.muted, paddingHorizontal: 8, paddingBottom: 4 },
  row: { minHeight: TARGET, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  rowActive: { backgroundColor: TONE.primarySoft.bg },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rowText: { flex: 1, fontFamily: F.bold, fontSize: 14, color: T.ink },
  governance: { marginTop: "auto", borderRadius: 16, backgroundColor: TONE.primarySoft.bg, padding: 12, gap: 2 },
  governanceTitle: { fontFamily: F.bold, fontSize: 12, color: TONE.primarySoft.fg },
  governanceBody: { fontFamily: F.body, fontSize: 12, lineHeight: 17, color: TONE.primarySoft.fg },
  pane: { flex: 1 },
  paneContent: { padding: 24, paddingBottom: 40 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  cell: { width: "48.5%", flexGrow: 1 },
  cellFull: { width: "100%" },
});

export const railToneFor = (state: CoverageState) => (state === "sufficient" ? TONE.emerald : state === "not_started" ? TONE.slate : state === "assessing" ? TONE.violet : state === "provisional" || state === "insufficient" ? TONE.amber : TONE.orange);
export const areaColorFor = (key: keyof typeof AREA_COLOR) => AREA_COLOR[key];
export const RAIL_RADIUS = R.card;
