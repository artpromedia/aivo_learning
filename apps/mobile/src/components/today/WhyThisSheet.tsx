import * as React from "react";
import { AccessibilityInfo, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../ApprovedType";
import type { EvidenceChipVM, TodayPlanItemVM } from "@aivo/adaptive-states";
import { C, FONT, RADIUS, TARGET, shadow } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { ScanControlBar, ScanModalScope, ScanTarget } from "@mobile/components/SwitchScan";
import { Icon } from "@mobile/icons";
import { DirArrow } from "@mobile/components/DirArrow";

export interface WhyThisSheetProps {
  item: TodayPlanItemVM | null;
  onClose: () => void;
  onStart: (item: TodayPlanItemVM) => void;
  onChoose: (item: TodayPlanItemVM, choiceId: string) => void;
}

const EVIDENCE_BG: Record<EvidenceChipVM["tone"], string> = {
  positive: C.successWash,
  early: C.warnWash,
  unknown: C.slateSurface,
  supported: C.tealWash,
};
const EVIDENCE_FG: Record<EvidenceChipVM["tone"], string> = {
  positive: C.successInk,
  early: C.warnInk,
  unknown: C.slateMuted,
  supported: C.teal,
};

/**
 * "Why this next?" bottom sheet — native twin of web WhyThisDrawer
 * (LEARNER-WHYTHIS-02). Section bodies are either REAL authored content the
 * server composed (lesson byEnd/why, tutor promise) or chrome keys resolved
 * from the SAME catalog web reads — never client-invented explanations,
 * never probabilities shown to the learner.
 */
export function WhyThisSheet({ item, onClose, onStart, onChoose }: WhyThisSheetProps) {
  const t = useTranslations("learner.whyThis");
  const tt = useTranslations("learner.today");
  const { a11y } = useLearnerProfile();
  const why = item?.whyThis ?? null;

  React.useEffect(() => {
    if (item && why) AccessibilityInfo.announceForAccessibility(t("title"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, why]);

  if (!item || !why) return null;

  const title = item.title ?? (item.titleKey ? tt("titles." + item.titleKey, item.titleParams ?? {}) : "");
  const isChoice = item.kind === "choice";

  return (
    <Modal visible transparent animationType={a11y?.reduceMotion ? "none" : "slide"} onRequestClose={onClose}>
      <ScanModalScope>
        <View style={s.wrap}>
          <Pressable
            style={{ flex: 1 }}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("close")}
          />
          <View style={s.sheet} accessibilityViewIsModal accessibilityLabel={t("title")} testID="why-this-sheet">
            <View style={s.handle} />
            <View style={s.header}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.slateSurface, alignItems: "center", justifyContent: "center" }}>
                <Icon name={item.kind === "reset" ? "calm" : "resources"} size={20} color={C.ink} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.kicker}>{t("title")}</Text>
                <Text style={s.headTitle} numberOfLines={1}>
                  {title}
                </Text>
              </View>
              <ScanTarget onActivate={onClose} label={t("close")} radius={TARGET.min / 2}>
                <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} style={s.closeBtn}>
                  <Text style={s.closeBtnText}>✕</Text>
                </Pressable>
              </ScanTarget>
            </View>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body}>
              {why.sections.map((section) => (
                <View key={section.headingKey} style={{ gap: 4 }}>
                  <Text style={s.sectionHead}>{t(section.headingKey)}</Text>
                  <Text style={s.sectionBody}>
                    {section.body ??
                      (section.bodyKey ? t("bodies." + section.bodyKey, section.params ?? {}) : "")}
                  </Text>
                </View>
              ))}
              {why.evidence.length > 0 ? (
                <View style={s.chipRow}>
                  {why.evidence.map((chip) => (
                    <View key={chip.label} style={[s.evidenceChip, { backgroundColor: EVIDENCE_BG[chip.tone] }]}>
                      <Text style={[s.evidenceChipText, { color: EVIDENCE_FG[chip.tone] }]}>{chip.label}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {why.choices.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={s.sectionHead}>{t("chooseHow")}</Text>
                  {why.choices.map((choice) => (
                    <ScanTarget key={choice.id} onActivate={() => onChoose(item, choice.id)} label={choice.title} radius={RADIUS.lg}>
                      <Pressable
                        onPress={() => onChoose(item, choice.id)}
                        accessibilityRole="button"
                        style={s.choiceRow}
                      >
                        <Text style={s.choiceEmoji}>{choice.emoji}</Text>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.choiceTitle}>{choice.title}</Text>
                          <Text style={s.choiceSubtitle}>{choice.subtitle}</Text>
                        </View>
                        <Text style={s.choiceArrow}><DirArrow dir="forward" /></Text>
                      </Pressable>
                    </ScanTarget>
                  ))}
                </View>
              ) : null}
            </ScrollView>
            <View style={s.footer}>
              <Text style={s.footerText}>{t("footers." + why.footerKey)}</Text>
              {isChoice ? null : (
                <ScanTarget onActivate={() => onStart(item)} label={t(why.ctaLabelKey)} radius={RADIUS.pill}>
                  <Pressable onPress={() => onStart(item)} accessibilityRole="button" style={s.cta}>
                    <Text style={s.ctaText}>{t(why.ctaLabelKey)}</Text>
                  </Pressable>
                </ScanTarget>
              )}
            </View>
            <ScanControlBar inline />
          </View>
        </View>
      </ScanModalScope>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,.4)" },
  sheet: {
    maxHeight: "86%",
    backgroundColor: C.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
    paddingTop: 10,
    ...shadow(14),
  },
  handle: { width: 40, height: 4, borderRadius: RADIUS.pill, backgroundColor: C.border, alignSelf: "center", marginBottom: 8 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  kicker: { fontSize: 10.5, fontWeight: "800", textTransform: "uppercase", letterSpacing: 1, color: C.primary, fontFamily: FONT.body },
  headTitle: { marginTop: 2, fontFamily: FONT.heading, fontSize: 16, fontWeight: "700", color: C.ink },
  closeBtn: {
    width: TARGET.min,
    height: TARGET.min,
    borderRadius: TARGET.min / 2,
    backgroundColor: C.slateSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtnText: { fontSize: 14, fontWeight: "800", color: C.ink2 },
  body: { padding: 18, gap: 16, paddingBottom: 24 },
  sectionHead: { fontSize: 10.5, fontWeight: "800", textTransform: "uppercase", letterSpacing: 1, color: C.muted, fontFamily: FONT.body },
  sectionBody: { marginTop: 2, fontSize: 13.5, fontWeight: "600", lineHeight: 19, color: C.ink2, fontFamily: FONT.body },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  evidenceChip: { borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 5 },
  evidenceChipText: { fontSize: 11.5, fontWeight: "800", fontFamily: FONT.body },
  choiceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: TARGET.min + 8,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.slateBg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  choiceEmoji: { fontSize: 20 },
  choiceTitle: { fontFamily: FONT.body, fontWeight: "800", fontSize: 13.5, color: C.ink },
  choiceSubtitle: { fontFamily: FONT.body, fontWeight: "700", fontSize: 11.5, color: C.muted, marginTop: 1 },
  choiceArrow: { fontWeight: "800", color: C.primary, fontSize: 16 },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  footerText: { flex: 1, fontSize: 11.5, fontWeight: "700", color: C.muted, fontFamily: FONT.body },
  cta: {
    minHeight: TARGET.min,
    borderRadius: RADIUS.pill,
    backgroundColor: C.primary,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { color: C.white, fontWeight: "800", fontSize: 13.5, fontFamily: FONT.headingMd },
});
