import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { Card, Tag } from "@mobile/components/ui";

type Policy = { name: string; desc: string; version: string };
type Subprocessor = { name: string; desc: string };

export function Privacy({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("parent.privacy");
  const cards = ["consent", "export", "delete"] as const;
  const policies = t.raw<Policy[]>("policies") ?? [];
  const subprocessors = t.raw<Subprocessor[]>("subprocessors") ?? [];

  return (
    <View>
      <Text style={[s.title, tablet && { fontSize: 27 }]}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle")}</Text>
      <View style={[s.grid, tablet && { flexDirection: "row" }]}>
        {cards.map((key) => (
          <Card key={key} style={tablet ? { flex: 1 } : undefined}>
            <Text style={s.cardTitle}>{t(`cards.${key}Title`)}</Text>
            <Text style={s.body}>{t(`cards.${key}Body`)}</Text>
          </Card>
        ))}
      </View>
      <Card style={{ marginTop: 14 }}>
        <Text style={s.section}>{t("policiesTitle")}</Text>
        {policies.map((policy, index) => (
          <View key={policy.name} style={[s.row, index < policies.length - 1 && s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle}>{policy.name}</Text>
              <Text style={s.rowSub}>{policy.desc}</Text>
            </View>
            <Tag label={policy.version} tone="info" />
          </View>
        ))}
      </Card>
      <Card style={{ marginTop: 14 }}>
        <Text style={s.section}>{t("subprocessorsTitle")}</Text>
        <Text style={s.body}>{t("subprocessorsBody")}</Text>
        <View style={{ gap: 10, marginTop: 12 }}>
          {subprocessors.map((processor) => (
            <View key={processor.name} style={s.processor}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{processor.name}</Text>
                <Text style={s.rowSub}>{processor.desc}</Text>
              </View>
              <Tag label={t("active")} tone="ok" />
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  grid: { gap: 12 },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink },
  section: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink, marginBottom: 8 },
  body: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  rowTitle: { color: C.ink, fontWeight: "800", fontSize: 13.5 },
  rowSub: { color: C.muted, fontSize: 12.2, marginTop: 2, lineHeight: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  processor: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 12 },
});
