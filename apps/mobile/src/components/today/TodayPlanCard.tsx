import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../ApprovedType";
import type { TodayPlanItemVM } from "@aivo/adaptive-states";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { planCtaKey } from "@mobile/lib/todayPlan";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { Icon } from "@mobile/icons";
import { subjectDisplayName, normalizeSubjectId } from "@/lib/subjects/canonical";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";

const LEARNER_MIN_TARGET = 64;

/**
 * The density floor for a card rendered without a resolved presentation:
 * 72px targets and no motion, matching SAFE_UNKNOWN_DENSITY.
 */
const SAFE_CARD_DENSITY = { hitTarget: 72, motionBudget: 0 };

function isDiscoveryItem(item: TodayPlanItemVM): boolean {
  const targetKind = (item as { target?: { kind?: string } }).target?.kind;
  return (
    targetKind === "discovery" ||
    item.id === "discovery:baseline" ||
    Boolean(item.titleKey && item.titleKey.startsWith("discovery"))
  );
}

function subjectIconName(subjectKey: string | null, kind: TodayPlanItemVM["kind"], discovery: boolean): string {
  if (discovery) return "compass";
  if (kind === "reset") return "calm";
  const norm = subjectKey ? normalizeSubjectId(subjectKey) : null;
  switch (norm) {
    case "math": return "hash";
    case "science": return "brain";
    case "social-studies": return "syllabus";
    case "coding": return "code";
    case "speech": return "mic";
    case "social": return "heart";
    case "geography":
    case "world-languages": return "globe";
    case "music": return "music";
    case "physical-education": return "activity";
    case "engineering": return "wrench";
    case "executive-function":
    case "life": return "compass";
    case "art": return "palette";
    default: return "resources";
  }
}

export interface TodayPlanCardProps {
  item: TodayPlanItemVM;
  onStart: (item: TodayPlanItemVM) => void;
  onWhyThis?: (item: TodayPlanItemVM) => void;
  /** The learner's hit target and motion budget (tierTheme a11y). */
  density?: { hitTarget: number; motionBudget: number };
}

export function TodayPlanCard({ item, onStart, density }: TodayPlanCardProps) {
  const d = density ?? SAFE_CARD_DENSITY;
  const target = Math.max(d.hitTarget, LEARNER_MIN_TARGET);
  const t = useTranslations("learner.today");
  const tSubject = useTranslations("subjectNames");
  const completed = item.itemState === "completed";
  const unavailable = item.itemState === "unavailable";
  const discovery = isDiscoveryItem(item);
  const title = item.title ?? (item.titleKey ? t("titles." + item.titleKey, item.titleParams ?? {}) : "");

  const rawSubject =
    item.subjectKey ??
    item.tutor?.subjectKey ??
    (item.tutor?.id ? subjectKeyForTutor(item.tutor.id) : null) ??
    (item.tutor?.subjectLabel || null);
  const subjectLabel = !discovery && rawSubject ? subjectDisplayName(rawSubject, tSubject) : "";

  const minutes = typeof item.estMinutes === "number" && item.estMinutes > 0 ? item.estMinutes : null;
  const meta =
    minutes === null
      ? subjectLabel
        ? t("metaLineNoMinutes", { subject: subjectLabel })
        : ""
      : subjectLabel
        ? t("metaLine", { subject: subjectLabel, minutes })
        : t("metaLineNoSubject", { minutes });

  const statusKey = completed
    ? "done"
    : unavailable
      ? "preparing"
      : item.required
        ? "required"
        : null;
  const ctaKey = planCtaKey(item);
  const primaryCta = !completed && item.kind !== "choice";
  const palette = T.themes.light;

  return (
    <View
      testID={"plan-card-" + item.kind}
      style={[
        s.card,
        { backgroundColor: unavailable ? palette.background : palette.card, borderColor: palette.line },
        unavailable ? s.cardPreparing : null,
      ]}
    >
      <View
        style={[s.iconBox, { backgroundColor: palette.background, borderColor: palette.line }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon name={subjectIconName(rawSubject, item.kind, discovery)} size={26} color={palette.ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {!discovery || statusKey ? (
          <View style={s.eyebrowRow}>
            {!discovery ? (
              <Text style={[s.eyebrow, { color: palette.muted }]}>{t("kinds." + item.kind)}</Text>
            ) : null}
            {statusKey ? (
              <View style={[s.statusChip, { backgroundColor: palette.background, borderColor: palette.border }]}>
                <Text style={[s.statusText, { color: palette.ink }]}>{t(statusKey)}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <Text style={[s.title, { color: palette.ink }]} numberOfLines={2}>
          {title}
        </Text>
        {meta ? (
          <Text style={[s.meta, { color: palette.muted }]} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      {unavailable ? null : primaryCta ? (
        <ScanTarget onActivate={() => onStart(item)} label={t(ctaKey)} radius={RADIUS.lg}>
          <Pressable
            onPress={() => onStart(item)}
            accessibilityRole="button"
            testID={"plan-cta-" + item.kind}
            style={[
              s.primaryBtn,
              {
                minHeight: target,
                minWidth: target,
                backgroundColor: palette.accent,
              },
            ]}
          >
            <Text style={[s.primaryBtnText, { color: palette.onAccent }]}>{t(ctaKey)}</Text>
          </Pressable>
        </ScanTarget>
      ) : (
        <ScanTarget onActivate={() => onStart(item)} label={t(ctaKey)} radius={RADIUS.lg}>
          <Pressable
            onPress={() => onStart(item)}
            accessibilityRole="button"
            testID={"plan-cta-" + item.kind}
            style={[
              s.outlineBtn,
              {
                minHeight: target,
                minWidth: target,
                backgroundColor: palette.card,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[s.outlineBtnText, { color: palette.ink }]}>{t(ctaKey)}</Text>
          </Pressable>
        </ScanTarget>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: 14,
    ...shadow(2),
  },
  cardPreparing: { borderStyle: "dashed" },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrowRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  eyebrow: { fontSize: 11, fontWeight: "700", textTransform: "uppercase", letterSpacing: 1, fontFamily: FONT.body },
  statusChip: { borderRadius: RADIUS.pill, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 3 },
  statusText: { fontSize: 11, fontWeight: "700", fontFamily: FONT.body },
  title: { marginTop: 3, fontFamily: FONT.heading, fontSize: 16, fontWeight: "700" },
  meta: { marginTop: 2, fontFamily: FONT.body, fontSize: 13, fontWeight: "600" },
  primaryBtn: {
    minHeight: LEARNER_MIN_TARGET,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 14 },
  outlineBtn: {
    minHeight: LEARNER_MIN_TARGET,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  outlineBtnText: { fontWeight: "700", fontSize: 14, fontFamily: FONT.body },
});
