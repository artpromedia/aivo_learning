import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import type { TodayPlanItemVM } from "@aivo/adaptive-states";
import { C, FONT, GRADIENT_CTA, RADIUS, TARGET, shadow, shadowPurple, type WARM_CHROME } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { planCtaKey, planStatusKey } from "@mobile/lib/todayPlan";
import { TutorBadge } from "./TutorBadge";

/**
 * One Today-plan card — native twin of web TodayPlanCard (LEARNER-TODAY-01).
 * Kind eyebrow + server-resolved tutor identity + learner-safe title +
 * honest status chip. `unavailable` renders as a calm dashed card with no
 * primary CTA — never an error, never a dead button. Red/danger chips mark
 * REQUIRED work only, never learner performance (03-STATE-VOCABULARY.md).
 */
const KIND_COLOR: Record<TodayPlanItemVM["kind"], string> = {
  finished: C.successAccent,
  resume: C.primaryDeep,
  due: C.successInk,
  review: C.warnInk,
  idea: C.warnInkOrange,
  choice: C.cyanDeep,
  build: C.slateMuted,
  reset: C.pink,
};

/**
 * The density floor for a card rendered without a resolved presentation:
 * 72px targets and no motion, matching SAFE_UNKNOWN_DENSITY. A read that has
 * not landed is not evidence that a learner needs less support.
 */
const SAFE_CARD_DENSITY = { hitTarget: 72, motionBudget: 0 };

export interface TodayPlanCardProps {
  item: TodayPlanItemVM;
  onStart: (item: TodayPlanItemVM) => void;
  onWhyThis: (item: TodayPlanItemVM) => void;
  /** The learner's hit target and motion budget (tierTheme a11y). */
  density?: { hitTarget: number; motionBudget: number };
  warm?: typeof WARM_CHROME;
}

export function TodayPlanCard({ item, onStart, onWhyThis, density, warm }: TodayPlanCardProps) {
  const d = density ?? SAFE_CARD_DENSITY;
  // The floor may RAISE a target, never lower one below the theme minimum.
  const target = Math.max(d.hitTarget, TARGET.min);
  const t = useTranslations("learner.today");
  const [focused, setFocused] = React.useState(false);
  const completed = item.itemState === "completed";
  const unavailable = item.itemState === "unavailable";
  const title = item.title ?? (item.titleKey ? t("titles." + item.titleKey, item.titleParams ?? {}) : "");
  // GL-F11 / D02: "unknown estimate/progress render nothing — never 0". The
  // session estimator used to clamp an ABSENT lesson shell up to a 3-minute
  // floor, so a plan item with no step data showed an invented duration; with
  // the estimate now nullable, interpolating it directly would print "null".
  const minutes = typeof item.estMinutes === "number" && item.estMinutes > 0 ? item.estMinutes : null;
  const meta =
    minutes === null
      ? item.tutor.subjectLabel
        ? t("metaLineNoMinutes", { tutor: item.tutor.name, subject: item.tutor.subjectLabel })
        : t("metaLineTutorOnly", { tutor: item.tutor.name })
      : item.tutor.subjectLabel
        ? t("metaLine", { tutor: item.tutor.name, subject: item.tutor.subjectLabel, minutes })
        : t("metaLineNoSubject", { tutor: item.tutor.name, minutes });
  const statusKey = planStatusKey(item);
  const ctaKey = planCtaKey(item);
  const primaryCta = !completed && item.kind !== "choice";
  const statusVariant =
    item.required && !completed ? "required" : completed ? "done" : unavailable ? "preparing" : "default";

  return (
    <View
      testID={"plan-card-" + item.kind}
      style={[s.card, !warm && shadow(3), completed ? s.cardDone : unavailable ? s.cardPreparing : null, warm && !completed && !unavailable && { borderColor: warm.border, borderRadius: warm.cardRadius }]}
    >
      <TutorBadge tutor={item.tutor} size={52} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={s.eyebrowRow}>
          <Text style={[s.eyebrow, { color: KIND_COLOR[item.kind] }]}>{t("kinds." + item.kind)}</Text>
          <View style={[s.statusChip, STATUS_BG[statusVariant]]}>
            <Text style={[s.statusText, STATUS_FG[statusVariant]]}>{t(statusKey)}</Text>
          </View>
        </View>
        <Text style={s.title} numberOfLines={warm ? undefined : 2}>
          {title}
        </Text>
        <Text style={[s.meta, warm && { fontFamily: warm.bodyFont, fontWeight: "normal" }]} numberOfLines={warm ? undefined : 1}>
          {meta}
        </Text>
      </View>
      {item.whyThis ? (
        <Pressable
          onPress={() => onWhyThis(item)}
          accessibilityRole="button"
          accessibilityLabel={t("whyThis")}
          // The learner's own target, not a fixed constant (GL-F11).
          style={[s.whyBtn, { width: target, height: target, borderRadius: target / 2 }]}
        >
          <Text style={s.whyBtnText}>?</Text>
        </Pressable>
      ) : null}
      {unavailable ? null : primaryCta ? (
        <Pressable
          onPress={() => onStart(item)}
          accessibilityRole="button"
          testID={"plan-cta-" + item.kind}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          // Shadow is a motion-adjacent flourish; at a zero motion budget the
          // card stays flat.
          style={({ pressed }) => [s.ctaWrap, warm ? {
            borderRadius: warm.action.radius,
            overflow: "visible",
            backgroundColor: pressed ? warm.action.pressed : warm.action.background,
            ...(focused ? { outlineColor: warm.action.focus, outlineWidth: 2, outlineOffset: 2 } : {}),
          } : d.motionBudget > 0 ? shadowPurple(6) : null]}
        >
          {warm ? (
            <View style={[s.ctaGrad, { minHeight: target, paddingVertical: 8 }]}>
              <Text style={{ color: warm.action.foreground, fontFamily: warm.action.font, fontSize: 14, textAlign: "center" }}>{t(ctaKey)}</Text>
            </View>
          ) : (
            <LinearGradient
              colors={GRADIENT_CTA}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[s.ctaGrad, { minHeight: target }]}
            >
              <Text style={s.ctaText}>{t(ctaKey)}</Text>
            </LinearGradient>
          )}
        </Pressable>
      ) : (
        <Pressable
          onPress={() => onStart(item)}
          accessibilityRole="button"
          testID={"plan-cta-" + item.kind}
          style={[s.outlineBtn, { minHeight: target }]}
        >
          <Text style={s.outlineBtnText}>{t(ctaKey)}</Text>
        </Pressable>
      )}
    </View>
  );
}

type StatusVariant = "required" | "done" | "preparing" | "default";

const STATUS_BG: Record<StatusVariant, { backgroundColor: string }> = {
  required: { backgroundColor: C.dangerWash },
  done: { backgroundColor: C.successWash },
  preparing: { backgroundColor: C.slateSurface },
  default: { backgroundColor: C.primaryWash },
};
const STATUS_FG: Record<StatusVariant, { color: string }> = {
  required: { color: C.dangerInk },
  done: { color: C.successInk },
  preparing: { color: C.slateMuted },
  default: { color: C.primaryDeep },
};

const s = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    padding: 14,
  },
  cardDone: { borderColor: C.successBorder, backgroundColor: C.successWashCool, opacity: 0.92 },
  cardPreparing: { borderStyle: "dashed", borderColor: C.slateBorder, backgroundColor: C.slateBg },
  eyebrowRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  eyebrow: { fontSize: 10.5, fontWeight: "800", textTransform: "uppercase", letterSpacing: 1, fontFamily: FONT.body },
  statusChip: { borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 3 },
  statusText: { fontSize: 11, fontWeight: "800", fontFamily: FONT.body },
  title: { marginTop: 3, fontFamily: FONT.heading, fontSize: 16, fontWeight: "700", color: C.ink },
  meta: { marginTop: 2, fontFamily: FONT.body, fontSize: 12.5, fontWeight: "700", color: C.muted },
  whyBtn: {
    width: TARGET.min,
    height: TARGET.min,
    borderRadius: TARGET.min / 2,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    alignItems: "center",
    justifyContent: "center",
  },
  whyBtnText: { fontSize: 15, fontWeight: "800", color: C.primary },
  ctaWrap: { borderRadius: RADIUS.pill, overflow: "hidden" },
  ctaGrad: { minHeight: TARGET.min, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  ctaText: { color: C.white, fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 13 },
  outlineBtn: {
    minHeight: TARGET.min,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.card,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  outlineBtnText: { fontWeight: "800", fontSize: 13, color: C.ink2, fontFamily: FONT.body },
});
