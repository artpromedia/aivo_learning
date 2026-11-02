import * as React from "react";
import { View, Text, Pressable, Linking, Share, StyleSheet, AppState } from "react-native";
import { api } from "@mobile/shared";
import type { WebHandoffReceipt } from "@/lib/api/web-handoffs";
import { HANDOFF_ID } from "@/lib/handoff-destination";
import { useApp } from "@mobile/AppContext";
import { useTranslations, useLocale } from "@mobile/i18n";
import { C, FONT, SPACE, TARGET } from "@mobile/theme";
import { Card } from "@mobile/components/ui";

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
  const allowed = new Set(["learner", "pendingOnly", "handoff"]);
  for (const [key, value] of params) {
    if (key === "handoff") { if (!HANDOFF_ID.test(value) || params.getAll(key).length !== 1) return false; continue; }
    if (!allowed.has(key) || !/^[a-zA-Z0-9_-]{1,128}$/.test(value)) return false;
    if (key === "pendingOnly" && value !== "1") return false;
  }
  return true;
}

function validHandoffPath(path: string): boolean {
  try {
    const url = new URL(path, "https://handoff.invalid");
    const ids = url.searchParams.getAll("handoff");
    if (ids.length > 1 || (ids.length === 1 && !HANDOFF_ID.test(ids[0]))) return false;
    url.searchParams.delete("handoff");
    const plain = url.pathname + url.search;
    return WEB_ROUTE_ALLOWLIST.some((pattern) => pattern.test(plain)) &&
      (url.pathname !== "/teacher/review-queue" || validReviewQueuePath(path));
  } catch { return false; }
}

function withHandoff(destination: string, id: string): string | null {
  if (!HANDOFF_ID.test(id)) return null;
  const url = new URL(destination);
  url.searchParams.set("handoff", id);
  return validHandoffPath(url.pathname + url.search) ? url.href : null;
}

export function WebHandoff() {
  const { currentUser, role, intent } = useApp();
  return <Handoff key={JSON.stringify([currentUser?.userId, role, intent])} />;
}

function Handoff() {
  const { intent, goBack, canGoBack, navigate } = useApp();
  const t = useTranslations("mobile.pages.webHandoff");
  const { locale } = useLocale();
  const [launch, setLaunch] = React.useState<"idle" | "opening" | "failed" | "opened" | "shareFailed">("idle");
  const [sharing, setSharing] = React.useState(false);
  const [receipt, setReceipt] = React.useState<WebHandoffReceipt | null>(null);
  const [confirmationUnavailable, setConfirmationUnavailable] = React.useState(false);
  const [checking, setChecking] = React.useState(false);
  const receiptVersion = React.useRef(0);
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
  const allowedPath = validHandoffPath(path) &&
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
  const refresh = React.useCallback(async () => {
    if (!receipt || busy.current) return;
    const version = ++receiptVersion.current;
    setChecking(true);
    try {
      const result = await api.getWebHandoff(receipt.id);
      if (!mounted.current || version !== receiptVersion.current) return;
      if (result.status === "success" && result.data) { setReceipt(result.data); setConfirmationUnavailable(false); }
      else setConfirmationUnavailable(true);
    } catch {
      if (mounted.current && version === receiptVersion.current) setConfirmationUnavailable(true);
    } finally {
      if (mounted.current && version === receiptVersion.current) setChecking(false);
    }
  }, [receipt]);
  React.useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && receipt?.status === "pending") void refresh();
    });
    return () => subscription.remove();
  }, [receipt?.status, refresh]);
  const back = () => canGoBack ? goBack() : navigate("home", { mode: "reset" });
  const open = async () => {
    if (!destination || busy.current) return;
    busy.current = true;
    ++receiptVersion.current;
    setReceipt(null);
    setChecking(false);
    setConfirmationUnavailable(false);
    setLaunch("opening");
    try {
      let url = destination;
      try {
        const result = await api.createWebHandoff(path);
        if (!mounted.current) return;
        const tracked = result.status === "success" && result.data ? withHandoff(destination, result.data.id) : null;
        if (result.status === "success" && result.data && tracked) { setReceipt(result.data); url = tracked; }
        else setConfirmationUnavailable(true);
      } catch { if (mounted.current) setConfirmationUnavailable(true); }
      if (!mounted.current) return;
      await Linking.openURL(url);
      if (mounted.current) setLaunch("opened");
    } catch {
      if (mounted.current) setLaunch("failed");
    } finally { busy.current = false; }
  };
  const shareLink = async () => {
    if (!destination || busy.current) return;
    busy.current = true;
    setSharing(true);
    try { await Share.share({ message: receipt ? withHandoff(destination, receipt.id) ?? destination : destination }); }
    catch { if (mounted.current) setLaunch("shareFailed"); }
    finally { busy.current = false; if (mounted.current) setSharing(false); }
  };

  return (
    <View style={styles.root} testID="web-handoff">
      <Text accessibilityRole="header" style={styles.title}>{t("title")}</Text>
      <Text style={styles.body}>{t("body")}</Text>
      <Card>
      {learnerId ? <Text style={styles.learner}>{t("learner", { learner: learnerId })}</Text> : null}
      {!allowed ? <Text accessibilityRole="alert" style={styles.error}>{t("unavailable")}</Text> : null}
      {launch === "failed" || launch === "shareFailed" ? <>
        <Text accessibilityRole="alert" style={styles.error}>{t(launch === "shareFailed" ? "shareFailed" : "launchFailed")}</Text>
        <Text selectable style={styles.body}>{destination}</Text>
        <MobileButton label={t(sharing ? "sharing" : "shareLink")} disabled={sharing} loading={sharing} variant="outline" onPress={() => void shareLink()} />
      </> : null}
      {launch === "opened" ? <Text accessibilityLiveRegion="polite" style={styles.body}>{t("opened")}</Text> : null}
      {receipt || confirmationUnavailable ? <View accessibilityLiveRegion="polite" testID="web-handoff-receipt">
        <Text style={styles.body}>{confirmationUnavailable ? t("confirmationUnavailable")
          : receipt?.status === "completed" && receipt.completedAt ? t("confirmed", { time: new Date(receipt.completedAt).toLocaleString(locale) })
            : receipt?.status === "expired" ? t("expired") : t("pending")}</Text>
        {confirmationUnavailable || receipt?.status === "pending" ?
          <MobileButton label={t(checking ? "checking" : confirmationUnavailable ? "confirmationRetry" : "checkAgain")}
            disabled={checking || launch === "opening"} loading={checking} variant="outline"
            onPress={() => void (receipt ? refresh() : open())} /> : null}
      </View> : null}
      <MobileButton label={t(launch === "opening" ? "opening" : launch === "failed" || launch === "shareFailed" ? "retry" : "open")} disabled={!allowed || launch === "opening" || sharing} loading={launch === "opening"} onPress={() => void open()} />
      <MobileButton label={t("cancel")} variant="outline" onPress={back} />
      </Card>
    </View>
  );
}

function MobileButton({ label, onPress, disabled, variant }: {
  label: string; onPress: () => void; disabled?: boolean; loading?: boolean; variant?: "outline";
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={{ minHeight: TARGET.min, marginTop: SPACE.md, padding: SPACE.sm, borderRadius: 8,
      borderWidth: 1, borderColor: C.actionBg, backgroundColor: variant === "outline" ? C.card : C.actionBg, opacity: disabled ? 0.5 : 1 }}>
    <Text style={{ color: variant === "outline" ? C.ink : C.actionFg, fontFamily: FONT.bodyBold, fontSize: 14 }}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  title: { fontFamily: FONT.heading, color: C.ink, fontSize: 22 },
  root: { gap: SPACE.md, maxWidth: 640, alignSelf: "center", width: "100%" },
  body: { color: C.muted, fontFamily: FONT.bodyMd, fontSize: 16, lineHeight: 22 },
  learner: { color: C.ink, fontFamily: FONT.bodyBold, fontSize: 14 },
  error: { color: C.dangerInk, fontFamily: FONT.bodyMd, fontSize: 14 },
});
