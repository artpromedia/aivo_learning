import * as React from "react";
import { View, Text, Pressable, Linking, StyleSheet } from "react-native";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";

const webOrigin = () =>
  (process.env.EXPO_PUBLIC_WEB_ORIGIN || "https://aivolearning.com").replace(/\/+$/, "");

const WEB_ROUTE_ALLOWLIST = [
  /^\/teacher\/quizzes\/[^/?#]+\/submissions\/[^/?#]+(?:\?learner=[^/?#]+)?$/,
  /^\/teacher\/access\?learner=[^/?#]+&grant=[^/?#]+$/,
  /^\/therapist\/iep-input\/[^/?#]+\?learner=[^/?#]+$/,
  /^\/teacher\/review-queue(?:\?[^#]*)?$/,
  /^\/teacher\/access(?:\?[^#]*)?$/,
];

export function WebHandoff() {
  const { intent, goBack, canGoBack, navigate } = useApp();
  const t = useTranslations("mobile.pages.webHandoff");
  const quizId = intent?.params.quizId;
  const submissionId = intent?.params.submissionId;
  const requestId = intent?.params.requestId;
  const learnerQuery = intent?.query.learner ?? intent?.params.learnerId ?? intent?.learnerContext;
  const grantId = intent?.query.grant ?? intent?.params.grantId;
  const exactPath =
    quizId && submissionId ? `/teacher/quizzes/${encodeURIComponent(quizId)}/submissions/${encodeURIComponent(submissionId)}${learnerQuery ? `?learner=${encodeURIComponent(learnerQuery)}` : ""}`
      : requestId && learnerQuery ? `/therapist/iep-input/${encodeURIComponent(requestId)}?learner=${encodeURIComponent(learnerQuery)}`
        : grantId && learnerQuery ? `/teacher/access?learner=${encodeURIComponent(learnerQuery)}&grant=${encodeURIComponent(grantId)}`
          : "";
  const path = intent?.params.path ?? intent?.canonicalPath ?? exactPath;
  const learnerId = intent?.params.learnerId ?? intent?.query.learner ?? intent?.learnerContext;
  const allowed = WEB_ROUTE_ALLOWLIST.some((pattern) => pattern.test(path));
  const back = () => canGoBack ? goBack() : navigate("home", { mode: "reset" });
  const open = () => {
    if (allowed) void Linking.openURL(`${webOrigin()}${path}`).catch(() => {});
  };

  return (
    <View style={styles.root} testID="web-handoff">
      <Text style={styles.title}>{t("title")}</Text>
      <Text style={styles.body}>{t("body")}</Text>
      {learnerId ? <Text style={styles.learner}>{t("learner", { learner: learnerId })}</Text> : null}
      {!allowed ? <Text accessibilityRole="alert" style={styles.error}>{t("unavailable")}</Text> : null}
      <Pressable accessibilityRole="button" disabled={!allowed} onPress={open} style={[styles.primary, !allowed && styles.disabled]}>
        <Text style={styles.primaryText}>{t("open")}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={back} style={styles.cancel}>
        <Text style={styles.cancelText}>{t("cancel")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { padding: 24, gap: 14, maxWidth: 640, alignSelf: "center", width: "100%" },
  title: { color: C.ink, fontFamily: FONT.heading, fontSize: 24, fontWeight: "700" },
  body: { color: C.muted, fontFamily: FONT.body, fontSize: 15, lineHeight: 22 },
  learner: { color: C.ink, fontFamily: FONT.body, fontSize: 14, fontWeight: "700" },
  error: { color: C.dangerInk, fontFamily: FONT.body, fontSize: 14 },
  primary: { minHeight: TARGET.min, borderRadius: RADIUS.md, padding: 14, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.5 },
  primaryText: { color: "#fff", fontFamily: FONT.body, fontWeight: "700" },
  cancel: { minHeight: TARGET.min, borderRadius: RADIUS.md, padding: 14, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  cancelText: { color: C.ink, fontFamily: FONT.body, fontWeight: "700" },
});
