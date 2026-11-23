import * as React from "react";
import { View, StyleSheet, Linking } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT, TARGET } from "@mobile/theme";
import { api, useResult } from "@mobile/shared";
import { useTranslations } from "@mobile/i18n";
import { ParentPressable as Pressable } from "@mobile/components/mobile-parent";

/**
 * Native mirror of web `WholeLearnerConsentSection` — per-topic parent choices
 * for sensitive health & SEL topics (docs/redesign/whole-learner-district-policy.md).
 * Same shared api client and the same `parent.privacy.wholeLearner` copy.
 * Until the routes ship (WHOLE_LEARNER_POLICY_API_SHIPPED) or whenever the
 * API answers not-live, the section renders nothing: the topics stay off.
 */
/** Reviewed copy per consent state; an unrecognised wire value renders the
 * localized unknown label, never the code itself (gate UI-STR-03). */
const STATE_KEYS: Record<string, string> = {
  granted: "state.granted",
  not_granted: "state.not_granted",
  included_unless_opted_out: "state.included_unless_opted_out",
  opted_out: "state.opted_out",
  rights_transferred: "state.rights_transferred",
};

export function WholeLearnerConsentSection(props: { learnerId: string; learnerName: string }) {
  return api.WHOLE_LEARNER_POLICY_API_SHIPPED ? <WholeLearnerConsentControls {...props} /> : null;
}

function WholeLearnerConsentControls({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const t = useTranslations("parent.privacy.wholeLearner");
  const r = useResult(() => api.getWholeLearnerConsents(learnerId), [learnerId]);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const notLive = api.isWholeLearnerPolicyNotLive(r as never);
  const topics = r.status === "success" ? r.data ?? [] : [];
  const offered = topics.filter((c) => c.offered);
  const notOffered = topics.filter((c) => !c.offered);

  const decide = async (c: api.WholeLearnerTopicConsent, granted: boolean) => {
    if (busy || !c.policyVersion) return;
    setBusy(c.topic);
    setNotice(null);
    const w = await api.setWholeLearnerConsent(learnerId, c.topic, granted, c.policyVersion);
    setBusy(null);
    setNotice(w.status === "success" ? t("saved") : t("saveFailed"));
    if (w.status === "success") r.reload();
  };

  if (notLive) return null;
  return (
    <View style={s.box} testID={`wl-consent-${learnerId}`}>
      <Text style={s.title} accessibilityRole="header">{t("title")}</Text>
      <Text style={s.body}>{t("intro", { name: learnerName })}</Text>
      {r.status === "loading" ? <Text style={s.body}>{t("loading")}</Text> : null}
      {r.status === "error" ? (
        <View style={s.row}>
          <Text style={[s.body, { flex: 1 }]}>{t("error")}</Text>
          <Pressable accessibilityRole="button" onPress={() => r.reload()} style={s.btn}>
            <Text style={s.btnText}>{t("retry")}</Text>
          </Pressable>
        </View>
      ) : null}
      {r.status === "success" && offered.length === 0 ? <Text style={s.body}>{t("noneOffered", { name: learnerName })}</Text> : null}
      {offered.map((c) => {
        const optIn = c.consentMode === "parent_opt_in_written" || c.consentMode === "parent_opt_in_separate";
        const on = c.state === "granted" || c.state === "included_unless_opted_out";
        const label = on ? (optIn ? t("withdraw") : t("optOut")) : optIn ? t("allow") : t("optBackIn");
        return (
          <View key={c.topic} style={[s.row, s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.topic}>{t(`topic.${c.topic}`)}</Text>
              <Text style={s.body}>{t(STATE_KEYS[c.state ?? ""] ?? "state.unknown", { name: learnerName })}</Text>
              {c.materialsHref ? (
                <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(c.materialsHref!)} style={s.link}>
                  <Text style={s.linkText}>{t("materials", { name: learnerName })}</Text>
                </Pressable>
              ) : null}
            </View>
            {c.state === "rights_transferred" || !c.policyVersion ? null : (
              <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${t(`topic.${c.topic}`)}`} disabled={busy !== null} onPress={() => void decide(c, !on)} style={s.btn}>
                <Text style={s.btnText}>{label}</Text>
              </Pressable>
            )}
          </View>
        );
      })}
      {notOffered.length > 0 ? (
        <Text style={s.body}>{t("notOffered", { name: learnerName, topics: notOffered.map((c) => t(`topic.${c.topic}`)).join(", ") })}</Text>
      ) : null}
      {notice ? <Text style={s.notice} accessibilityLiveRegion="polite">{notice}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: { marginTop: 10, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 12, backgroundColor: C.card },
  title: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  topic: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.ink },
  body: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 },
  divider: { borderTopWidth: 1, borderTopColor: C.border },
  btn: { minHeight: TARGET.min, minWidth: TARGET.min, borderWidth: 1, borderColor: C.border, borderRadius: 6, paddingHorizontal: 12, alignItems: "center", justifyContent: "center", backgroundColor: C.card },
  btnText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.ink },
  link: { minHeight: TARGET.min, justifyContent: "center" },
  linkText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.actionBg },
  notice: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.ink, marginTop: 6 },
});
