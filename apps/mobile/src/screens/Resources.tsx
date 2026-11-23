import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, SPACE, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { api } from "@mobile/shared";
import type { Result } from "@mobile/shared";
import type { ResourceLibrary, ResourceLibraryItem, SavedResourceRef } from "@/lib/api";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations, useLocale } from "@mobile/i18n";
import { MobileButton, MobileCard, MobileState } from "@mobile/components/mobile-foundation";
import { useGuardianLearners } from "@mobile/components/LearnerPicker";
import { ScreenTitle, StatusBadge, UnavailableValue, isPermissionError } from "@mobile/components/mobile-staff-caregiver";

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
  const caregiverT = useTranslations("caregiver.resources");
  const parentT = useTranslations("parent.resources");
  const resourceT = useTranslations("mobileStaffCaregiver.resources");
  const tc = useTranslations("common");
  const stateT = useTranslations("mobile.states");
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
  const [saveError, setSaveError] = React.useState(false);
  const savedList = savedOverride ?? content.data?.saved ?? [];
  const savedKeys = new Set(savedList.map((s) => s.resourceKey));

  const recs = useData<Recommendation[]>(
    () => (activeLearner && canRecommendations ? (api.listRecommendations(activeLearner.id) as Promise<Result<Recommendation[]>>) : present<Recommendation[]>([])),
    [activeLearner?.id, canRecommendations],
    [],
  );

  const toggleSave = async (item: ResourceLibraryItem) => {
    const next = !savedKeys.has(item.key);
    setSaveError(false);
    try {
      const res = await api.setResourceSaved(item.key, next, { title: item.title, category: item.cat });
      if (res.status === "success" && res.data) setSavedOverride(res.data.saved);
      else setSaveError(true);
    } catch {
      setSaveError(true);
    }
  };

  const label = (cat: string) => content.data?.categories?.[cat] ?? parentT(`categories.${cat}`);
  if (content.status === "loading") return <MobileState kind="loading" />;
  if (content.status === "error") {
    return <MobileState kind={isPermissionError(content.error?.code) ? "permission" : "unavailable"} onRetry={content.reload} />;
  }
  if (content.data == null) return <UnavailableValue reason={stateT("errorBody")} onRetry={content.reload} />;
  if (
    (role === "caregiver" && (content.data.cards ?? []).length === 0) ||
    (role !== "caregiver" && recs.status === "success" && recs.data != null && recs.data.length === 0 &&
      (content.data.library ?? []).length === 0 && (content.data.recommended ?? []).length === 0 && (content.data.saved ?? []).length === 0)
  ) return <MobileState kind="empty" />;

  if (role === "caregiver") {
    const cards = (content.data?.cards ?? []).map((c) => ({ ...c, body: c.body.replace(/\{learner\}/g, name) }));
    return (
      <View>
        <ScreenTitle title={caregiverT("title")} subtitle={caregiverT("subtitle", { learner: name, inviter: tc("theParent") })} />
        {saveError ? <Text accessibilityRole="alert" style={s.saveError}>{stateT("errorBody")}</Text> : null}
        {learnerList.map((l) => (
          <Text key={l.id} style={s.learnerLine}>
            {parentT("recommendedFor", { learner: l.firstName })}
          </Text>
        ))}
        <View style={[s.grid, tablet && { flexDirection: "row", flexWrap: "wrap" }]}>
          {cards.map((card) => (
            <MobileCard key={card.title} style={tablet ? { flexBasis: "48%", flexGrow: 1 } : undefined}>
              <Icon name="resources" color={C.primary} size={24} />
              <Text style={s.cardTitle}>{card.title}</Text>
              <Text style={s.body}>{card.body}</Text>
              <MobileButton label={card.cta} variant="outline" onPress={() => setScreen("messages")} />
            </MobileCard>
          ))}
        </View>
        <MobileCard style={{ marginTop: SPACE.md }}>
          <Text style={s.cardTitle}>{caregiverT("helpTitle")}</Text>
          <Text style={s.body}>{caregiverT("helpBody", { inviter: tc("theParent") })}</Text>
          <MobileButton label={resourceT("openMessages")} onPress={() => setScreen("messages")} />
        </MobileCard>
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
      <ScreenTitle title={parentT("title")} subtitle={parentT("subtitle", { learner: name })} />
      {saveError ? <Text accessibilityRole="alert" style={s.saveError}>{stateT("errorBody")}</Text> : null}
      <Text style={s.section}>{parentT("recommendedFor", { learner: name })}</Text>
      {recs.status === "error" ? <MobileState kind={isPermissionError(recs.error?.code) ? "permission" : "unavailable"} onRetry={recs.reload} /> : null}
      {recs.status === "loading" ? <MobileState kind="loading" /> : null}
      {recs.status === "success" && recs.data == null ? (
        <UnavailableValue reason={stateT("errorBody")} onRetry={recs.reload} />
      ) : null}
      <View style={[s.grid, tablet && { flexDirection: "row", flexWrap: "wrap" }]}>
        {recommendedCards.map((item) => (
          <ResourceCard key={item.key} item={item} label={label(item.cat)} saved={savedKeys.has(item.key)} onToggleSave={() => toggleSave(item)} />
        ))}
      </View>
      {savedList.length > 0 ? (
        <>
          <Text style={[s.section, { marginTop: SPACE.lg }]}>{parentT("savedTitle")}</Text>
          <MobileCard>
            {savedList.map((item, index) => (
              <View key={item.resourceKey} style={[s.savedRow, index < savedList.length - 1 && s.divider]}>
                <Text style={s.savedText}>{item.title || item.resourceKey}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${resourceT("unsave")}: ${item.title || item.resourceKey}`}
                  onPress={() => toggleSave({ key: item.resourceKey, title: item.title, desc: "", cat: item.category })}
                  style={s.saveControl}
                >
                  <StatusBadge label={resourceT("savedTag")} tone="info" />
                </Pressable>
              </View>
            ))}
          </MobileCard>
        </>
      ) : null}
      <Text style={[s.section, { marginTop: SPACE.lg }]}>{parentT("libraryTitle")}</Text>
      <View style={{ gap: SPACE.sm }}>
        {library.map((item) => (
          <ResourceCard key={item.key} item={item} label={label(item.cat)} saved={savedKeys.has(item.key)} onToggleSave={() => toggleSave(item)} />
        ))}
      </View>
    </View>
  );
}

function ResourceCard({ item, label, saved, onToggleSave }: { item: ResourceLibraryItem; label: string; saved: boolean; onToggleSave: () => void }) {
  const cardT = useTranslations("mobileStaffCaregiver.resources");
  return (
    <MobileCard style={{ flexBasis: "48%", flexGrow: 1 }}>
      <View style={s.cardHead}>
        <StatusBadge label={label} tone="info" />
        <Pressable
          onPress={onToggleSave}
          accessibilityRole="button"
          accessibilityState={{ selected: saved }}
          accessibilityLabel={`${saved ? cardT("unsave") : cardT("save")}: ${item.title}`}
          hitSlop={8}
          style={s.saveControl}
        >
          <Icon name="resources" color={saved ? C.primary : C.muted} size={20} />
        </Pressable>
      </View>
      <Text style={s.cardTitle}>{item.title}</Text>
      <Text style={s.body}>{item.desc}</Text>
    </MobileCard>
  );
}

const s = StyleSheet.create({
  section: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, marginBottom: SPACE.sm },
  grid: { gap: SPACE.sm },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.xs },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, marginTop: SPACE.xs },
  body: { color: C.muted, fontSize: 16, lineHeight: 19, marginTop: SPACE.xs },
  savedRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm, paddingVertical: SPACE.sm },
  savedText: { flex: 1, color: C.ink, fontWeight: "800", fontSize: 14 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  learnerLine: { color: C.muted, fontSize: 14, marginBottom: SPACE.xs },
  saveControl: { minWidth: TARGET.min, minHeight: TARGET.min, alignItems: "center", justifyContent: "center" },
  saveError: { color: C.dangerInk, fontSize: 14, fontWeight: "700", marginBottom: SPACE.sm },
});
