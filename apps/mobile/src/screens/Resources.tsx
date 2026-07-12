import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Result } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Card, Tag } from "@mobile/components/ui";
import { useGuardianLearners } from "@mobile/components/LearnerPicker";

type ParentResource = { title: string; desc: string; cat: string };
type CaregiverCard = { emoji: string; title: string; body: string; cta: string };
type Recommendation = {
  id: string;
  learnerId: string;
  category: "plan" | "schedule" | "accommodation" | "pacing";
  title: string;
  summary: string;
  status: string;
};

// Map family-svc recommendation categories onto the resource-library category
// taxonomy (kept i18n-stable). The Recommendation type covers learning-plan
// nudges, schedules, accommodations, and pacing changes — each of which we
// surface as a recommended resource alongside the editorial library.
const RECO_CAT: Record<Recommendation["category"], string> = {
  plan: "learningTips",
  schedule: "homeStrategies",
  accommodation: "iepSupport",
  pacing: "learningTips",
};

/**
 * Caregiver/parent resources hub — wired to the shared api client. The
 * "recommended" rail is driven by family-svc recommendations (api.listRecommendations)
 * for the active learner so it personalises per-learner; the library list and
 * caregiver cards remain editorial (i18n) because they are CMS-style content,
 * matching the web /parent/resources and /caregiver/resources surfaces.
 */
export function Resources({ tablet }: { tablet?: boolean }) {
  const { role, setScreen } = useApp();
  const t = useTranslations(role === "caregiver" ? "caregiver.resources" : "parent.resources");
  const tc = useTranslations("common");
  // Role-aware learner resolution: parent → own roster; caregiver → ACCEPTED
  // access grants (CGV-01), never a parent-roster read keyed on the caregiver's
  // own id. Recommendations require the caregiver's recommendations grant.
  const { scope, list: learnerList, active: activeLearner, can } = useGuardianLearners({ permission: "caregiver.resources.view" });
  const canRecommendations = scope !== "caregiver" || can("caregiver.recommendations.view");
  const name = activeLearner?.firstName ?? tc("aLearner");
  const recs = useData<Recommendation[]>(
    () => (activeLearner && canRecommendations ? (api.listRecommendations(activeLearner.id) as Promise<Result<Recommendation[]>>) : present<Recommendation[]>([])),
    [activeLearner?.id, canRecommendations],
    [],
  );

  if (role === "caregiver") {
    const cards = (t.raw<CaregiverCard[]>("cards") ?? []).map((c) => ({ ...c, body: c.body.replace(/\{learner\}/g, name) }));
    return (
      <View>
        <Text style={[s.title, tablet && { fontSize: 27 }]}>{t("title")}</Text>
        <Text style={s.sub}>{t("subtitle", { learner: name, inviter: tc("theParent") })}</Text>
        {learnerList.map((l) => (
          <Text key={l.id} style={s.learnerLine}>
            {t("recommendedFor", { learner: l.firstName })}
          </Text>
        ))}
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
          <Text style={s.body}>{t("helpBody", { inviter: tc("theParent") })}</Text>
          <Pressable onPress={() => setScreen("messages")} accessibilityRole="button" style={[s.primary, { marginTop: 12 }]}>
            <Text style={s.primaryText}>{t("openMessages")}</Text>
          </Pressable>
        </Card>
      </View>
    );
  }

  const fallbackRecommended = t.raw<ParentResource[]>("recommended") ?? [];
  const list = t.raw<ParentResource[]>("list") ?? [];
  const saved = ["iepChecklist", "visualSchedule", "readingRoutines"];
  // Real recommendations from family-svc (mastery-derived); fall back to the
  // editorial recommended-rail only when no recommendations exist for this
  // learner. Each tile renders the recommendation title/summary and uses the
  // mapped editorial category so the Tag tint stays consistent with the library.
  const recItems = recs.data?.map((r) => ({
    title: r.title,
    desc: r.summary,
    cat: RECO_CAT[r.category] ?? "learningTips",
  })) ?? [];
  const recommendedCards: ParentResource[] = recItems.length > 0 ? recItems : fallbackRecommended;

  return (
    <View>
      <Text style={[s.title, tablet && { fontSize: 27 }]}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle", { learner: name })}</Text>
      <Text style={s.section}>{t("recommendedFor", { learner: name })}</Text>
      <View style={[s.grid, tablet && { flexDirection: "row", flexWrap: "wrap" }]}>
        {recommendedCards.map((item) => <ResourceCard key={item.title} item={item} label={t(`categories.${item.cat}`)} />)}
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
  learnerLine: { color: C.muted, fontSize: 12.5, marginBottom: 6 },
});
