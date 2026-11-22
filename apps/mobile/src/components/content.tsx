import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, shadow, kpiColor, iconTint } from "@mobile/theme";
import { Avatar, EmojiTile, Tag, Card, HeadingText } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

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

/** KPI tiles — 2-up on phone, 4-up on tablet (per MobileAppTablet). */
export function KpiGrid({ kpis, tablet }: { kpis: PageKpi[]; tablet?: boolean }) {
  const basis = tablet ? "23%" : "47%";
  return (
    <View style={s.kpiWrap}>
      {kpis.map((k, i) => (
        <View key={k.label + i} style={[s.kpi, { flexBasis: basis }]}>
          <Text style={s.kpiLabel}>{k.label}</Text>
          <Text style={[s.kpiValue, { color: kpiColor(i) }]}>{k.value}</Text>
          <Text style={s.kpiSub}>{k.sub}</Text>
        </View>
      ))}
    </View>
  );
}

export function ItemRow({ item, index, last, onPress }: { item: PageItem; index: number; last: boolean; onPress?: () => void }) {
  const inner = (
    <>
      {item.av ? <Avatar text={item.av} size={36} /> : <EmojiTile emoji={item.icon || "•"} bg={iconTint(index)} size={36} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={s.itemTitle}>{item.title}</Text>
        <Text numberOfLines={1} style={s.itemSub}>{item.sub}</Text>
      </View>
      {item.tag ? <Tag label={item.tag} /> : null}
      {onPress ? <Icon name="chevron" size={16} color={C.muted} /> : null}
    </>
  );
  if (onPress) return <Pressable onPress={onPress} accessibilityRole="button" style={[s.row, !last && s.rowDivider]}>{inner}</Pressable>;
  return <View style={[s.row, !last && s.rowDivider]}>{inner}</View>;
}

export function SectionCard({ section, tintOffset = 0, style, onItemPress }: { section: PageSection; tintOffset?: number; style?: object; onItemPress?: (item: PageItem) => void }) {
  return (
    <Card style={[{ marginBottom: 0 }, style] as object[]}>
      <View style={s.secHead}>
        <HeadingText style={{ fontSize: 16 }}>{section.title}</HeadingText>
        {section.link ? <Text style={s.secLink}>{section.link}</Text> : null}
      </View>
      {section.items.map((it, i) => (
        <ItemRow key={it.title + i} item={it} index={tintOffset + i} last={i === section.items.length - 1}
          onPress={onItemPress ? () => onItemPress(it) : undefined} />
      ))}
    </Card>
  );
}

/** Sections — single column on phone, balanced 2-column grid on tablet. */
export function SectionGrid({ sections, tablet, onItemPress }: { sections: PageSection[]; tablet?: boolean; onItemPress?: (item: PageItem) => void }) {
  let tint = 0;
  const cards = sections.map((sec, i) => {
    const node = (
      <View key={sec.title + i} style={tablet ? { flexBasis: "48%", flexGrow: 1 } : { width: "100%" }}>
        <SectionCard section={sec} tintOffset={tint} onItemPress={onItemPress} />
      </View>
    );
    tint += sec.items.length;
    return node;
  });
  return <View style={[s.sectionWrap, tablet && { flexDirection: "row", flexWrap: "wrap" }]}>{cards}</View>;
}

const s = StyleSheet.create({
  kpiWrap: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 18 },
  kpi: { flexGrow: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 15, ...shadow(3) },
  kpiLabel: { fontSize: 11.5, fontWeight: "800", color: C.muted },
  kpiValue: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, marginTop: 2 },
  kpiSub: { fontSize: 11, color: C.muted, fontWeight: "700" },
  sectionWrap: { gap: 14 },
  secHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  secLink: { fontSize: 12, fontWeight: "800", color: C.primary },
  row: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 10 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  itemTitle: { fontWeight: "800", fontSize: 13.5, color: C.ink },
  itemSub: { fontSize: 12, color: C.muted },
});
