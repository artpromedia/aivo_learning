import * as React from "react";
import { Text, Pressable, Linking, Share, StyleSheet, ScrollView } from "react-native";
import { useApp } from "@mobile/AppContext";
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

function validReviewQueuePath(path: string): boolean {
  const [pathname, queryString = ""] = path.split("?", 2);
  if (pathname !== "/teacher/review-queue") return false;
  const params = new URLSearchParams(queryString);
  const allowed = new Set(["learner", "pendingOnly"]);
  for (const [key, value] of params) {
    if (!allowed.has(key) || !/^[a-zA-Z0-9_-]{1,128}$/.test(value)) return false;
    if (key === "pendingOnly" && value !== "1") return false;
  }
  return true;
}

export function WebHandoff() {
  const { currentUser, role, intent } = useApp();
  return <Handoff key={JSON.stringify([currentUser?.userId, role, intent])} />;
}

function Handoff() {
  const { intent, goBack, canGoBack, navigate } = useApp();
  const t = useTranslations("mobile.pages.webHandoff");
  const [launch, setLaunch] = React.useState<"idle" | "opening" | "failed" | "opened" | "shareFailed">("idle");
  const [sharing, setSharing] = React.useState(false);
  const busy = React.useRef(false);
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const quizId = intent?.params.quizId ?? intent?.params.id;
  const submissionId = intent?.params.submissionId;
  const requestId = intent?.params.requestId;
  const learnerQuery = intent?.query.learner ?? intent?.params.learnerId ?? intent?.learnerContext;
  const grantId = intent?.query.grant ?? intent?.params.grantId;
  const reviewQueueSourcePath = intent?.params.path?.startsWith("/teacher/review-queue")
    ? intent.params.path
    : intent?.canonicalPath?.startsWith("/teacher/review-queue")
      ? intent.canonicalPath
      : undefined;
  const [, reviewQueueSourceQuery = ""] = (reviewQueueSourcePath ?? "").split("?", 2);
  const reviewQueueSource = new URLSearchParams(reviewQueueSourceQuery);
  const unsupportedReviewQueueFilter = reviewQueueSource.has("filter") || reviewQueueSource.has("status") ||
    reviewQueueSource.has("pendingOnly") ||
    intent?.query.filter !== undefined ||
    intent?.query.status !== undefined ||
    intent?.query.pendingOnly === "1";
  const invalidReviewQueueParams = (reviewQueueSourcePath !== undefined &&
    (reviewQueueSourcePath.split("?")[0] !== "/teacher/review-queue" || reviewQueueSourcePath.includes("#"))) || [...reviewQueueSource.keys()]
    .some((key) => !["learner", "filter", "status", "pendingOnly"].includes(key)) ||
    (reviewQueueSource.has("pendingOnly") && reviewQueueSource.get("pendingOnly") !== "1");
  const reviewQueueQuery = new URLSearchParams();
  const requestedQueueLearner = reviewQueueSource.get("learner") ?? intent?.query.learner;
  if (requestedQueueLearner && /^[a-zA-Z0-9_-]{1,128}$/.test(requestedQueueLearner)) reviewQueueQuery.set("learner", requestedQueueLearner);
  if (unsupportedReviewQueueFilter) reviewQueueQuery.set("pendingOnly", "1");
  const reviewQueueQueryString = reviewQueueQuery.toString();
  const reviewQueuePath = `/teacher/review-queue${reviewQueueQueryString ? `?${reviewQueueQueryString}` : ""}`;
  const exactPath =
    quizId && submissionId ? `/teacher/quizzes/${encodeURIComponent(quizId)}/submissions/${encodeURIComponent(submissionId)}${learnerQuery ? `?learner=${encodeURIComponent(learnerQuery)}` : ""}`
      : requestId && learnerQuery ? `/therapist/iep-input/${encodeURIComponent(requestId)}?learner=${encodeURIComponent(learnerQuery)}`
        : grantId && learnerQuery ? `/teacher/access?learner=${encodeURIComponent(learnerQuery)}&grant=${encodeURIComponent(grantId)}`
          : "";
  const path = reviewQueueSourcePath ? reviewQueuePath : intent?.params.path ?? (
    intent?.canonicalPath === "/teacher/review-queue" ? reviewQueuePath : intent?.canonicalPath
  ) ?? exactPath;
  const learnerId = intent?.params.learnerId ?? intent?.query.learner ?? intent?.learnerContext;
  const allowedPath = WEB_ROUTE_ALLOWLIST.some((pattern) => pattern.test(path)) &&
    (!path.startsWith("/teacher/review-queue") || (validReviewQueuePath(path) && !invalidReviewQueueParams));
  let destination: string | null = null;
  try {
    const origin = new URL(webOrigin());
    const url = new URL(path, origin);
    if (allowedPath && origin.protocol === "https:" && !origin.username && !origin.password &&
      origin.pathname === "/" && !origin.search && !origin.hash && url.origin === origin.origin &&
      `${url.pathname}${url.search}` === path && !url.hash) destination = url.href;
  } catch { /* Invalid deployment origin or path: keep the handoff closed. */ }
  const allowed = destination !== null;
  const back = () => canGoBack ? goBack() : navigate("home", { mode: "reset" });
  const open = async () => {
    if (!destination || busy.current) return;
    busy.current = true;
    setLaunch("opening");
    try {
      await Linking.openURL(destination);
      if (mounted.current) setLaunch("opened");
    } catch {
      if (mounted.current) setLaunch("failed");
    } finally { busy.current = false; }
  };
  const shareLink = async () => {
    if (!destination || busy.current) return;
    busy.current = true;
    setSharing(true);
    try { await Share.share({ message: destination }); }
    catch { if (mounted.current) setLaunch("shareFailed"); }
    finally { busy.current = false; if (mounted.current) setSharing(false); }
  };

  return (
    <ScrollView contentContainerStyle={styles.root} testID="web-handoff">
      <Text style={styles.title}>{t("title")}</Text>
      <Text style={styles.body}>{t("body")}</Text>
      {learnerId ? <Text style={styles.learner}>{t("learner", { learner: learnerId })}</Text> : null}
      {!allowed ? <Text accessibilityRole="alert" style={styles.error}>{t("unavailable")}</Text> : null}
      {launch === "failed" || launch === "shareFailed" ? <>
        <Text accessibilityRole="alert" style={styles.error}>{t(launch === "shareFailed" ? "shareFailed" : "launchFailed")}</Text>
        <Text selectable style={styles.body}>{destination}</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: sharing, busy: sharing }} disabled={sharing} onPress={() => void shareLink()} style={[styles.cancel, sharing && styles.disabled]}><Text style={styles.cancelText}>{t(sharing ? "sharing" : "shareLink")}</Text></Pressable>
      </> : null}
      {launch === "opened" ? <Text accessibilityLiveRegion="polite" style={styles.body}>{t("opened")}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !allowed || launch === "opening" || sharing, busy: launch === "opening" }} disabled={!allowed || launch === "opening" || sharing} onPress={() => void open()} style={[styles.primary, (!allowed || launch === "opening" || sharing) && styles.disabled]}>
        <Text style={styles.primaryText}>{t(launch === "opening" ? "opening" : launch === "failed" || launch === "shareFailed" ? "retry" : "open")}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={back} style={styles.cancel}>
        <Text style={styles.cancelText}>{t("cancel")}</Text>
      </Pressable>
    </ScrollView>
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
  primaryText: { color: C.white, fontFamily: FONT.body, fontWeight: "700" },
  cancel: { minHeight: TARGET.min, borderRadius: RADIUS.md, padding: 14, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  cancelText: { color: C.ink, fontFamily: FONT.body, fontWeight: "700" },
});
