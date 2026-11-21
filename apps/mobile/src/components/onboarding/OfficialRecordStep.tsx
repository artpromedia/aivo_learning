import * as React from "react";
import { View, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useResult } from "@mobile/shared";
import { GradientButton } from "@mobile/components/ui";
import { getAdaptiveOnboardingProjection } from "@/lib/api/onboarding-projection";
import { stationStateFromProjection } from "@/lib/onboarding/official-record-station";

/**
 * Official-record onboarding station (web /onboarding/official-record parity,
 * canonical stage id `official_record`) — the HONEST mobile variant.
 *
 * No native IEP upload surface exists in this app, so the station never
 * fakes one: it renders the server-truth status from the canonical
 * onboarding projection (record on file with its reviewed-evidence count /
 * an upload awaiting claim review / nothing provided) and directs the
 * guardian to the web app to upload and review — never a dead button.
 *
 * Product rules stated on screen, enforced server-side:
 *   - the official record (IEP/504) is OPTIONAL and skipping carries no
 *     penalty — continue and skip are the same system minimum;
 *   - an uploaded document NEVER changes placement automatically: a guardian
 *     reviews every extracted claim before anything becomes evidence.
 */
export function OfficialRecordStep({
  learnerId,
  who,
  onContinue,
}: {
  learnerId: string;
  who: string;
  onContinue: () => void;
}) {
  const t = useTranslations("mobile.pages.onboarding.officialRecord");

  const projection = useResult(() => getAdaptiveOnboardingProjection(learnerId), [learnerId]);
  const state =
    projection.status === "success" ? stationStateFromProjection(projection.data) : null;

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub", { who })}</Text>

      {/* Optional-but-valuable framing. */}
      <View style={s.infoCard}>
        <Icon name="shield" size={16} color={C.primary} />
        <Text style={s.infoText}>{t("optionalNote", { who })}</Text>
      </View>

      {/* HARD RULE: never changes placement automatically. */}
      <View style={[s.infoCard, { backgroundColor: C.primaryWash, borderColor: C.primaryWash }]}>
        <Icon name="lock" size={16} color={C.primary} />
        <Text style={[s.infoText, { color: C.primary }]}>{t("neverAuto")}</Text>
      </View>

      {/* Server-truth status from the canonical projection. */}
      {projection.status === "loading" ? (
        <View style={s.statusRow} accessibilityLiveRegion="polite">
          <ActivityIndicator color={C.primary} />
          <Text style={s.statusMuted}>{t("checking")}</Text>
        </View>
      ) : state === null ? (
        <View style={s.statusRow}>
          <Text style={s.statusMuted}>{t("checkError")}</Text>
        </View>
      ) : state.kind === "on_file" ? (
        <View style={[s.statusRow, { backgroundColor: C.successWash, borderColor: C.successBorder }]}>
          <Icon name="check" size={15} color={C.teal} strokeWidth={2.6} />
          <Text style={[s.statusText, { color: C.teal }]}>
            {t("statusOnFile", { count: state.reviewedEvidenceCount })}
          </Text>
        </View>
      ) : state.kind === "in_review" ? (
        <View style={[s.statusRow, { backgroundColor: C.warnWash, borderColor: C.warnBorderSand }]}>
          <Icon name="sessions" size={15} color={C.warnInk} />
          <Text style={[s.statusText, { color: C.warnInk }]}>{t("statusInReview")}</Text>
        </View>
      ) : (
        <View style={s.statusRow}>
          <Icon name="iep" size={15} color={C.slateMuted} />
          <Text style={s.statusMuted}>{t("statusNone")}</Text>
        </View>
      )}

      {/* Honest hand-off: upload + claim review live on the web app. */}
      <Text style={s.webHint}>{t("webHint")}</Text>

      <View style={{ marginTop: 16 }}>
        <GradientButton label={t("continue")} onPress={onContinue} />
      </View>
      <Pressable onPress={onContinue} accessibilityRole="button" style={s.skipBtn}>
        <Text style={s.skipText}>{t("skip")}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  sub: { fontSize: 14, color: C.slateMuted, marginTop: 4, marginBottom: 8, lineHeight: 20, fontFamily: FONT.adultRegular },
  infoCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, padding: 13, marginTop: 10 },
  infoText: { flex: 1, fontSize: 12.5, color: C.slateInk2, fontWeight: "600", lineHeight: 18 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 9, borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 12, marginTop: 14 },
  statusText: { flex: 1, fontWeight: "800", fontSize: 12.5, lineHeight: 18 },
  statusMuted: { flex: 1, fontWeight: "700", fontSize: 12.5, color: C.slateMuted, lineHeight: 18 },
  webHint: { marginTop: 12, fontSize: 12.5, color: C.slateMuted, fontWeight: "600", lineHeight: 18 },
  skipBtn: { alignItems: "center", padding: 14, minHeight: TARGET.min, justifyContent: "center" },
  skipText: { fontWeight: "800", fontSize: 13.5, color: C.slateMuted },
});
