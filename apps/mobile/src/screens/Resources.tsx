import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Result } from "@mobile/shared";
import type { ResourceLibrary, ResourceLibraryItem, SavedResourceRef } from "@/lib/api";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations, useLocale } from "@mobile/i18n";
import { Card, Tag } from "@mobile/components/ui";
import { useGuardianLearners } from "@mobile/components/LearnerPicker";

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
// surface as a recommended resource alongside the server-provided library.
const RECO_CAT: Record<Recommendation["category"], string> = {
  plan: "learningTips",
  schedule: "homeStrategies",
  accommodation: "iepSupport",
  pacing: "learningTips",
};

/**
 * Caregiver/parent resources hub — SERVER-driven content end to end:
 *   • the editorial library, caregiver cards and category labels come from
 *     /api/parent/resources (locale-materialized server-side, so content
 *     updates reach installed apps without a store release);
 *   • the "recommended" rail is personalised from family-svc recommendations
 *     (api.listRecommendations) for the active learner, falling back to the
 *     server's editorial rail when none exist;
 *   • "Saved" is the guardian's REAL durable saved list (saved_resources),
 *     toggled per item — never a fixture.
 */
export function Resources({ tablet }: { tablet?: boolean }) {
  const { role, setScreen } = useApp();
  const { locale } = useLocale();
  const t = useTranslations(role === "caregiver" ? "caregiver.resources" : "parent.resources");
  const tc = useTranslations("common");
  // Role-aware learner resolution: parent → own roster; caregiver → ACCEPTED
  // access grants (CGV-01), never a parent-roster read keyed on the caregiver's
  // own id. Recommendations require the caregiver's recommendations grant.
  const { scope, list: learnerList, active: activeLearner, can } = useGuardianLearners({ permission: "caregiver.resources.view" });
  const canRecommendations = scope !== "caregiver" || can("caregiver.recommendations.view");
  const name = activeLearner?.firstName ?? tc("aLearner");

  const content = useData<ResourceLibrary | undefined>(
    () => api.getResourceLibrary(locale) as Promise<Result<ResourceLibrary | undefined>>,
    [locale],
    undefined as never,
  );
  const [savedOverride, setSavedOverride] = React.useState<SavedResourceRef[] | null>(null);
  const savedList = savedOverride ?? content.data?.saved ?? [];
  const savedKeys = new Set(savedList.map((s) => s.resourceKey));

  const recs = useData<Recommendation[]>(
    () => (activeLearner && canRecommendations ? (api.listRecommendations(activeLearner.id) as Promise<Result<Recommendation[]>>) : present<Recommendation[]>([])),
    [activeLearner?.id, canRecommendations],
    [],
  );

  const toggleSave = async (item: ResourceLibraryItem) => {
    const next = !savedKeys.has(item.key);
    const res = await api.setResourceSaved(item.key, next, { title: item.title, category: item.cat });
    if (res.status === "success" && res.data) setSavedOverride(res.data.saved);
  };

  const label = (cat: string) => content.data?.categories?.[cat] ?? t(`categories.${cat}`);

  if (role === "caregiver") {
    const cards = (content.data?.cards ?? []).map((c) => ({ ...c, body: c.body.replace(/\{learner\}/g, name) }));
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

  const library = content.data?.library ?? [];
  // Real recommendations from family-svc (mastery-derived); fall back to the
  // server's editorial recommended-rail only when no recommendations exist for
  // this learner.
  const recItems: ResourceLibraryItem[] = (recs.data ?? []).map((r) => ({
    key: r.id,
    title: r.title,
    desc: r.summary,
    cat: RECO_CAT[r.category] ?? "learningTips",
  }));
  const recommendedCards: ResourceLibraryItem[] = recItems.length > 0 ? recItems : content.data?.recommended ?? [];

  return (
    <View>
      <Text style={[s.title, tablet && { fontSize: 27 }]}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle", { learner: name })}</Text>
      <Text style={s.section}>{t("recommendedFor", { learner: name })}</Text>
      <View style={[s.grid, tablet && { flexDirection: "row", flexWrap: "wrap" }]}>
        {recommendedCards.map((item) => (
          <ResourceCard key={item.key} item={item} label={label(item.cat)} saved={savedKeys.has(item.key)} onToggleSave={() => toggleSave(item)} />
        ))}
      </View>
      {savedList.length > 0 ? (
        <>
          <Text style={[s.section, { marginTop: 18 }]}>{t("savedTitle")}</Text>
          <Card>
            {savedList.map((item, index) => (
              <View key={item.resourceKey} style={[s.savedRow, index < savedList.length - 1 && s.divider]}>
                <Text style={s.savedText}>{item.title || item.resourceKey}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t("unsave")}: ${item.title || item.resourceKey}`}
                  onPress={() => toggleSave({ key: item.resourceKey, title: item.title, desc: "", cat: item.category })}
                >
                  <Tag label={t("savedTag")} tone="info" />
                </Pressable>
              </View>
            ))}
          </Card>
        </>
      ) : null}
      <Text style={[s.section, { marginTop: 18 }]}>{t("libraryTitle")}</Text>
      <View style={{ gap: 10 }}>
        {library.map((item) => (
          <ResourceCard key={item.key} item={item} label={label(item.cat)} saved={savedKeys.has(item.key)} onToggleSave={() => toggleSave(item)} />
        ))}
      </View>
    </View>
  );
}

function ResourceCard({ item, label, saved, onToggleSave }: { item: ResourceLibraryItem; label: string; saved: boolean; onToggleSave: () => void }) {
  const t = useTranslations("parent.resources");
  return (
    <Card style={{ flexBasis: "48%", flexGrow: 1 }}>
      <View style={s.cardHead}>
        <Tag label={label} tone="info" />
        <Pressable
          onPress={onToggleSave}
          accessibilityRole="button"
          accessibilityState={{ selected: saved }}
          accessibilityLabel={`${saved ? t("unsave") : t("save")}: ${item.title}`}
          hitSlop={8}
        >
          <Text style={[s.saveStar, saved && s.saveStarOn]}>{saved ? "★" : "☆"}</Text>
        </Pressable>
      </View>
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
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink, marginTop: 8 },
  body: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  textButton: { marginTop: 11, alignSelf: "flex-start" },
  textButtonText: { color: C.primary, fontWeight: "800", fontSize: 13 },
  primary: { backgroundColor: C.primary, borderRadius: RADIUS.md, padding: 13, alignItems: "center" },
  primaryText: { color: C.white, fontWeight: "800" },
  savedRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingVertical: 10 },
  savedText: { flex: 1, color: C.ink, fontWeight: "800", fontSize: 13.5 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  learnerLine: { color: C.muted, fontSize: 12.5, marginBottom: 6 },
  saveStar: { fontSize: 20, color: C.muted },
  saveStarOn: { color: C.primary },
});
