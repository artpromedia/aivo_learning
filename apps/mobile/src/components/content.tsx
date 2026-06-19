import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, kpiColor, iconTint } from "@mobile/theme";
import { Avatar, EmojiTile, Tag, Card, HeadingText } from "@mobile/components/ui";

export interface PageKpi { label: string; value: string; sub: string }
export interface PageItem { av?: string; icon?: string; title: string; sub: string; tag?: string }
export interface PageSection { title: string; link?: string; items: PageItem[] }
export interface StandardPageData {
  title: string;
  sub: string;
  action?: string;
  kpis?: PageKpi[];
  sections: PageSection[];
}

export function KpiGrid({ kpis }: { kpis: PageKpi[] }) {
  return (
    <View style={s.kpiWrap}>
      {kpis.map((k, i) => (
        <View key={k.label + i} style={s.kpi}>
          <Text style={s.kpiLabel}>{k.label}</Text>
          <Text style={[s.kpiValue, { color: kpiColor(i) }]}>{k.value}</Text>
          <Text style={s.kpiSub}>{k.sub}</Text>
        </View>
      ))}
    </View>
  );
}

export function ItemRow({ item, index, last }: { item: PageItem; index: number; last: boolean }) {
  return (
    <View style={[s.row, !last && s.rowDivider]}>
      {item.av ? <Avatar text={item.av} size={36} /> : <EmojiTile emoji={item.icon || "•"} bg={iconTint(index)} size={36} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={s.itemTitle}>{item.title}</Text>
        <Text numberOfLines={1} style={s.itemSub}>{item.sub}</Text>
      </View>
      {item.tag ? <Tag label={item.tag} /> : null}
    </View>
  );
}

export function SectionCard({ section, tintOffset = 0 }: { section: PageSection; tintOffset?: number }) {
  return (
    <Card style={{ marginBottom: 14 }}>
      <View style={s.secHead}>
        <HeadingText style={{ fontSize: 15 }}>{section.title}</HeadingText>
        {section.link ? <Text style={s.secLink}>{section.link}</Text> : null}
      </View>
      {section.items.map((it, i) => (
        <ItemRow key={it.title + i} item={it} index={tintOffset + i} last={i === section.items.length - 1} />
      ))}
    </Card>
  );
}

const s = StyleSheet.create({
  kpiWrap: { flexDirection: "row", flexWrap: "wrap", gap: 11, marginBottom: 18 },
  kpi: { width: "47%", flexGrow: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 15, padding: 14 },
  kpiLabel: { fontSize: 11.5, fontWeight: "800", color: C.muted },
  kpiValue: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, marginTop: 2 },
  kpiSub: { fontSize: 11, color: C.muted, fontWeight: "700" },
  secHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  secLink: { fontSize: 12, fontWeight: "800", color: C.primary },
  row: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 10 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: "#F4F2FB" },
  itemTitle: { fontWeight: "800", fontSize: 13, color: C.ink },
  itemSub: { fontSize: 11.5, color: C.muted },
});
