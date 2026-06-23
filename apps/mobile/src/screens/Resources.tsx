import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Card, Tag } from "@mobile/components/ui";

type ParentResource = { title: string; desc: string; cat: string };
type CaregiverCard = { emoji: string; title: string; body: string; cta: string };

export function Resources({ tablet }: { tablet?: boolean }) {
  const { role, currentUser, setScreen } = useApp();
  const t = useTranslations(role === "caregiver" ? "caregiver.resources" : "parent.resources");
  const parentId = currentUser?.userId ?? "sarah";
  const learners = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  const name = learners.data?.[0]?.firstName ?? "your learner";

  if (role === "caregiver") {
    const cards = (t.raw<CaregiverCard[]>("cards") ?? []).map((c) => ({ ...c, body: c.body.replace(/\{learner\}/g, name) }));
    return (
      <View>
        <Text style={[s.title, tablet && { fontSize: 27 }]}>{t("title")}</Text>
        <Text style={s.sub}>{t("subtitle", { learner: name, inviter: "Sarah" })}</Text>
        <View style={[s.grid, tablet && { flexDirection: "row", flexWrap: "wrap" }]}>
          {cards.map((card) => (
            <Card key={card.title} style={tablet ? { flexBasis: "48%", flexGrow: 1 } : undefined}>
              <Text style={s.emoji}>{card.emoji}</Text>
              <Text style={s.cardTitle}>{card.title}</Text>
              <Text style={s.body}>{card.body}</Text>
              <Pressable onPress={() => setScreen("messages")} accessibilityRole="button" style={s.textButton}>
                <Text style={s.textButtonText}>{card.cta}</Text>
              </Pressable>
            </Card>
          ))}
        </View>
        <Card style={{ marginTop: 14 }}>
          <Text style={s.cardTitle}>{t("helpTitle")}</Text>
          <Text style={s.body}>{t("helpBody", { inviter: "Sarah" })}</Text>
          <Pressable onPress={() => setScreen("messages")} accessibilityRole="button" style={[s.primary, { marginTop: 12 }]}>
            <Text style={s.primaryText}>{t("openMessages")}</Text>
          </Pressable>
        </Card>
      </View>
    );
  }

  const recommended = t.raw<ParentResource[]>("recommended") ?? [];
  const list = t.raw<ParentResource[]>("list") ?? [];
  const saved = ["iepChecklist", "visualSchedule", "readingRoutines"];

  return (
    <View>
      <Text style={[s.title, tablet && { fontSize: 27 }]}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle", { learner: name })}</Text>
      <Text style={s.section}>{t("recommendedFor", { learner: name })}</Text>
      <View style={[s.grid, tablet && { flexDirection: "row", flexWrap: "wrap" }]}>
        {recommended.map((item) => <ResourceCard key={item.title} item={item} label={t(`categories.${item.cat}`)} />)}
      </View>
      <Text style={[s.section, { marginTop: 18 }]}>{t("savedTitle")}</Text>
      <Card>
        {saved.map((key, index) => (
          <View key={key} style={[s.savedRow, index < saved.length - 1 && s.divider]}>
            <Text style={s.savedText}>{t(`saved.${key}`)}</Text>
            <Tag label="Saved" tone="info" />
          </View>
        ))}
      </Card>
      <Text style={[s.section, { marginTop: 18 }]}>Library</Text>
      <View style={{ gap: 10 }}>
        {list.map((item) => <ResourceCard key={item.title} item={item} label={t(`categories.${item.cat}`)} />)}
      </View>
    </View>
  );
}

function ResourceCard({ item, label }: { item: ParentResource; label: string }) {
  return (
    <Card style={{ flexBasis: "48%", flexGrow: 1 }}>
      <Tag label={label} tone="info" />
      <Text style={s.cardTitle}>{item.title}</Text>
      <Text style={s.body}>{item.desc}</Text>
    </Card>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  section: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink, marginBottom: 10 },
  grid: { gap: 12 },
  emoji: { fontSize: 28, marginBottom: 10 },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink, marginTop: 8 },
  body: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  textButton: { marginTop: 11, alignSelf: "flex-start" },
  textButtonText: { color: C.primary, fontWeight: "800", fontSize: 13 },
  primary: { backgroundColor: C.primary, borderRadius: RADIUS.md, padding: 13, alignItems: "center" },
  primaryText: { color: "#fff", fontWeight: "800" },
  savedRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingVertical: 10 },
  savedText: { flex: 1, color: C.ink, fontWeight: "800", fontSize: 13.5 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
});
