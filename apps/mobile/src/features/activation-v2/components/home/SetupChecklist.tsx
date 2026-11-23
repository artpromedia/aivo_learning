/**
 * F2 — progressive setup checklist rendered on ParentHome (composition over
 * existing reads: ReadinessKit sources, ParentBrain tasks, CareTeam, IepImport,
 * PIN state). Each item: value line · effort chip · what it unblocks · plan
 * gating (care-team seats are Pro+). Done items collapse to a single row.
 */
import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../../../../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { MIN_TARGET } from "../../accessibility/a11y";

export type ChecklistItemId =
  | "assessment"
  | "secondParent"
  | "careTeam"
  | "iep"
  | "baseline"
  | "review"
  | "pin";

export interface ChecklistItem {
  id: ChecklistItemId;
  done: boolean;
  /** e.g. review is blocked until baseline completes. */
  blockedBy: "baseline" | null;
  /** Care-team invites need Pro/Premium seats. */
  needsPlan: "pro" | null;
  effortMinutes: number;
  withLearner: boolean;
}

export const CHECKLIST_ORDER: ChecklistItemId[] = [
  "assessment",
  "baseline",
  "careTeam",
  "secondParent",
  "iep",
  "review",
  "pin",
];

const SUB_KEY: Record<ChecklistItemId, { title: string; sub: string; unblocks: string | null }> = {
  assessment: { title: "itemAssessment", sub: "itemAssessmentSub", unblocks: "itemAssessmentUnblocks" },
  secondParent: { title: "itemSecondParent", sub: "itemSecondParentSub", unblocks: null },
  careTeam: { title: "itemCareTeam", sub: "itemCareTeamSub", unblocks: null },
  iep: { title: "itemIep", sub: "itemIepSub", unblocks: null },
  baseline: { title: "itemBaseline", sub: "itemBaselineSub", unblocks: "itemBaselineUnblocks" },
  review: { title: "itemReview", sub: "itemReviewSub", unblocks: null },
  pin: { title: "itemPin", sub: "itemPinSub", unblocks: "itemPinUnblocks" },
};

export function SetupChecklist(p: {
  learnerName: string;
  items: ChecklistItem[];
  snapshotAnswerCount: number;
  onOpen: (id: ChecklistItemId) => void;
}) {
  const t = useTranslations("activation.home");
  const done = p.items.filter((i) => i.done).length;
  const ordered = CHECKLIST_ORDER.map((id) => p.items.find((i) => i.id === id)).filter(
    (x): x is ChecklistItem => !!x,
  );
  return (
    <View testID="act-home-checklist">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 16.5, color: C.ink }}>
          {t("checklistTitle")}
        </Text>
        <Text style={{ fontSize: 11, fontWeight: "800", color: C.muted }}>
          {t("checklistProgress", { done, total: ordered.length })}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: ordered.length, now: done }}
        style={{ height: 6, borderRadius: 3, backgroundColor: C.border, marginTop: 8, overflow: "hidden" }}
      >
        <View style={{ width: `${Math.round((done / ordered.length) * 100)}%`, height: "100%", backgroundColor: C.primary }} />
      </View>
      <View style={{ gap: 8, marginTop: 12 }}>
        {ordered.map((item) => {
          const k = SUB_KEY[item.id];
          const blocked = item.blockedBy != null && !p.items.find((x) => x.id === item.blockedBy)?.done;
          if (item.done)
            return (
              <View key={item.id} testID={`act-check-${item.id}-done`} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, paddingHorizontal: 4 }}>
                <Text style={{ color: C.successInkGreen, fontWeight: "800" }}>✓</Text>
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: C.muted, textDecorationLine: "line-through" }}>
                  {t(k.title, { name: p.learnerName })}
                </Text>
              </View>
            );
          return (
            <Pressable
              key={item.id}
              onPress={blocked ? undefined : () => p.onOpen(item.id)}
              accessibilityRole="button"
              accessibilityState={{ disabled: blocked }}
              accessibilityLabel={t(k.title, { name: p.learnerName })}
              accessibilityHint={t(k.sub, { name: p.learnerName, count: p.snapshotAnswerCount, remaining: 12 })}
              testID={`act-check-${item.id}`}
              style={({ pressed }) => [
                { minHeight: MIN_TARGET, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.xl, padding: 13 },
                pressed && !blocked && { opacity: 0.92 },
                blocked && { opacity: 0.72 },
              ]}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                <Text style={{ flex: 1, fontSize: 13, fontWeight: "800", color: C.ink }}>{t(k.title, { name: p.learnerName })}</Text>
                <View style={{ backgroundColor: blocked ? C.warnWash : C.slateSurface, borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Text style={{ fontSize: 10, fontWeight: "800", color: blocked ? C.warnInk : C.muted }}>
                    {blocked
                      ? t("afterBaseline")
                      : item.withLearner
                        ? t("effortWithLearner", { minutes: item.effortMinutes, name: p.learnerName })
                        : t("effortMinutes", { minutes: item.effortMinutes })}
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 11.5, fontWeight: "600", color: C.muted, lineHeight: 17, marginTop: 3 }}>
                {t(k.sub, { name: p.learnerName, count: p.snapshotAnswerCount, remaining: 12 })}
              </Text>
              {k.unblocks ? (
                <Text style={{ fontSize: 10.5, fontWeight: "800", color: C.primary, marginTop: 5 }}>
                  {t("unblocks", { value: t(k.unblocks) })}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
