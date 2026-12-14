import * as React from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { apiUrl } from "@/lib/api/wire/base";
import { useApp, useLearnerApiId } from "@mobile/AppContext";
import { api, useResult } from "@mobile/shared";
import {
  getCanonicalFamilyOverview,
  getCanonicalLearnerOverview,
  onCanonicalAccessDenied,
  type CanonicalFamilyOverview,
  type CanonicalLearnerOverview,
} from "@mobile/lib/api/iepCanonical";
import { DEFAULT_IEP_CACHE_TTL_MS } from "@mobile/lib/iepCanonicalCache";
import { iepCanonicalCache } from "@mobile/lib/offline";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { MobileButton, MobileHeader, MobileListRow, MobileState } from ".";

type Overview = CanonicalFamilyOverview | CanonicalLearnerOverview;
type Snapshot = { payload: Overview; cachedAt: number; expiresAt: number; scope: string };

const DENIED_CODES = new Set([
  "FORBIDDEN",
  "UNAUTHORIZED",
  "SVC_401",
  "SVC_403",
  "access_revoked",
  "learner_not_permitted",
]);

function formatShortTimestamp(ms: number): string {
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return new Date(ms).toISOString();
  }
}

export function CanonicalIepRoute({ audience, render }: {
  audience: "family" | "learner";
  render: (data: {
    learnerId: string;
    overview: Overview;
    reload: () => void;
    offline?: boolean;
    dataAsOfMs?: number;
    expiresAtMs?: number;
  }) => React.ReactNode;
}) {
  const { detail, currentUser, setDetail, setActiveLearnerId, setScreen, goBack, canGoBack } = useApp();
  const activeLearnerId = useLearnerApiId();
  const t = useTranslations("mobileFoundation");
  const ti = useTranslations("mobileAccessAndIep");
  const detailLearner = detail?.kind === "learner" ? detail : null;
  const learnerId = detailLearner?.id ?? (audience === "family" ? activeLearnerId : null);
  const actorId = currentUser?.userId;
  const scope = JSON.stringify([actorId, currentUser?.tenantId, currentUser?.role, learnerId, audience]);
  const kind = audience === "family" ? "family_overview" : "learner_overview";

  const [deniedWrongChild, setDeniedWrongChild] = React.useState<{ learnerId: string; title: string } | null>(null);

  const result = useResult<Overview>(
    () => (audience === "family" ? getCanonicalFamilyOverview(learnerId!) : getCanonicalLearnerOverview(learnerId!)),
    [learnerId, audience, actorId],
    { enabled: !!learnerId && !!actorId && !deniedWrongChild, identity: scope },
  );
  const roster = useResult(() => api.listLearnersForParent(actorId!), [actorId], {
    enabled: audience === "family" && !detailLearner && !!actorId,
    identity: actorId,
  });
  const activeLearner = roster.data?.find((learner) => learner.id === activeLearnerId);
  const learnerName = audience === "family" && learnerId && !deniedWrongChild
    ? detailLearner
      ? detailLearner.title.trim()
      : `${activeLearner?.firstName ?? ""} ${activeLearner?.lastName ?? ""}`.trim()
    : "";
  const offline = result.status === "error" && result.error?.code === "SERVICE_UNREACHABLE";
  const denied = result.status === "error" && DENIED_CODES.has(result.error?.code ?? "");

  const [cached, setCached] = React.useState<Snapshot | null>(null);
  const [checkingCache, setCheckingCache] = React.useState<string | null>(null);

  // Immediately purge canonical cache if any canonical endpoint returns 401/403.
  React.useEffect(() => {
    if (typeof onCanonicalAccessDenied !== "function") return;
    return onCanonicalAccessDenied(() => {
      setCached(null);
      void iepCanonicalCache?.clear?.().catch(() => undefined);
    });
  }, []);

  // Revalidate active canonical routes automatically when returning to foreground.
  const reloadRef = React.useRef(result.reload);
  reloadRef.current = result.reload;
  React.useEffect(() => {
    if (!learnerId || !actorId || deniedWrongChild) return;
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        reloadRef.current();
      }
    });
    return () => sub.remove();
  }, [learnerId, actorId, deniedWrongChild]);

  // Immediately purge cache on 401/403/access_revoked/learner_not_permitted,
  // and on a denied wrong-child detail context clear that invalid detail target.
  React.useEffect(() => {
    if (!denied) return;
    setCached(null);
    void iepCanonicalCache?.clear?.().catch(() => undefined);
    if (detailLearner) {
      setDeniedWrongChild({ learnerId: detailLearner.id, title: detailLearner.title });
      setDetail(null);
      if (activeLearnerId === detailLearner.id) {
        setActiveLearnerId(null);
      }
    }
  }, [denied, detailLearner, activeLearnerId, setDetail, setActiveLearnerId]);

  // Clear wrong-child denial state if the caller explicitly switches to a new valid detail target.
  React.useEffect(() => {
    if (deniedWrongChild && detailLearner && detailLearner.id !== deniedWrongChild.learnerId) {
      setDeniedWrongChild(null);
    }
  }, [deniedWrongChild, detailLearner]);

  React.useEffect(() => {
    let live = true;
    setCached(null);
    if (offline && learnerId && actorId && !deniedWrongChild) {
      setCheckingCache(scope);
      void iepCanonicalCache.get<Overview>(learnerId, kind, scope).then((entry) => {
        if (live && entry) {
          const expiresAt = typeof entry.expiresAt === "number" && Number.isFinite(entry.expiresAt)
            ? entry.expiresAt
            : entry.cachedAt + DEFAULT_IEP_CACHE_TTL_MS;
          setCached({ payload: entry.payload, cachedAt: entry.cachedAt, expiresAt, scope });
        }
      }).catch(() => undefined).finally(() => { if (live) setCheckingCache(null); });
    } else setCheckingCache(null);
    return () => { live = false; };
  }, [offline, learnerId, actorId, kind, scope, deniedWrongChild]);

  React.useEffect(() => {
    if (result.status === "success" && result.data && learnerId && actorId) {
      void iepCanonicalCache.put({ learnerId, kind, scope, payload: result.data }).catch(() => undefined);
    }
  }, [result.status, result.data, learnerId, actorId, kind, scope]);

  const returnToChildren = React.useCallback(() => {
    setDeniedWrongChild(null);
    setDetail(null);
    if (audience === "family") {
      setScreen("learners");
    } else if (canGoBack) {
      goBack();
    } else {
      setScreen("home");
    }
  }, [audience, canGoBack, goBack, setDetail, setScreen]);

  let content: React.ReactNode;
  if (!actorId) content = <MobileState kind="permission" />;
  else if (deniedWrongChild) {
    content = (
      <View testID="canonical-wrong-child-denied" style={s.deniedWrap}>
        <MobileState
          kind="permission"
          title={ti("wrongChildTitle")}
          reason={ti("wrongChildReason")}
        />
        <View style={s.deniedAction}>
          <MobileButton
            label={ti(audience === "family" ? "returnChildren" : "returnCaseload")}
            onPress={returnToChildren}
            testID="canonical-return-to-children"
          />
        </View>
      </View>
    );
  } else if (!learnerId) {
    if (audience !== "family") content = <MobileState kind="unavailable" reason={t("noLearner")} />;
    else if (roster.status === "loading") content = <MobileState kind="loading" />;
    else if (roster.status === "error") content = <MobileState kind="unavailable" onRetry={roster.reload} />;
    else if (!roster.data?.length) content = <MobileState kind="unavailable" reason={t("noLearner")} onRetry={roster.reload} />;
    else content = <View><MobileState kind="unavailable" title={t("selectLearner")} reason={t("noLearner")} />{roster.data.map((learner) => (
      <MobileListRow key={learner.id} title={`${learner.firstName} ${learner.lastName}`} onPress={() => {
        setActiveLearnerId(learner.id);
        setDetail({ kind: "learner", id: learner.id, title: `${learner.firstName} ${learner.lastName}` });
      }} />
    ))}</View>;
  } else if (result.status === "loading" || (offline && checkingCache === scope)) content = <MobileState kind="loading" />;
  else if (offline && cached?.scope === scope) {
    content = (
      <View>
        <View style={s.freshnessBar} testID="canonical-offline-freshness" accessibilityRole="text">
          <Text style={s.freshnessText}>
            {ti("cacheFreshness", { updated: formatShortTimestamp(cached.cachedAt), expires: formatShortTimestamp(cached.expiresAt) })}
          </Text>
        </View>
        {render({
          learnerId,
          overview: cached.payload,
          offline: true,
          dataAsOfMs: cached.cachedAt,
          expiresAtMs: cached.expiresAt,
          reload: result.reload,
        })}
      </View>
    );
  } else if (result.status === "error") {
    const code = result.error?.code ?? "";
    const reason = code === "IEP_CANONICAL_NOT_ENABLED" ? t("canonicalNotEnabled")
      : code === "IEP_CANONICAL_NO_PLAN" ? t("noPlan") : offline ? t("cacheUnavailable") : undefined;
    const webIepPath = audience === "family" ? `/parent/learners/${learnerId}/iep` : `/learners/${learnerId}/iep`;
    content = denied ? (
      <MobileState kind="permission" reason={reason} />
    ) : code === "IEP_CANONICAL_NOT_ENABLED" ? (
      <View style={s.webFallbackStack}>
        <MobileState kind="unavailable" reason={reason} onRetry={result.reload} />
        <MobileButton
          testID="canonical-open-web-iep"
          label={t("openPlanOnWeb")}
          onPress={() => void WebBrowser.openBrowserAsync(apiUrl(webIepPath)).catch(() => {})}
        />
      </View>
    ) : (
      <MobileState kind="unavailable" reason={reason} onRetry={result.reload} />
    );
  } else if (!result.data) content = <MobileState kind="unavailable" onRetry={result.reload} />;
  else content = render({ learnerId, overview: result.data, reload: result.reload });

  return audience === "family" ? (
    <View testID="iep-review-root">
      {learnerName ? <MobileHeader title={learnerName} /> : null}
      {content}
    </View>
  ) : <View testID="iep-living-root">{content}</View>;
}

const s = StyleSheet.create({
  webFallbackStack: {
    gap: 12,
  },
  freshnessBar: {
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  freshnessText: {
    fontFamily: FONT.adultRegular,
    fontSize: 12,
    color: C.muted,
  },
  deniedWrap: {
    gap: 12,
  },
  deniedAction: {
    alignSelf: "flex-start",
    paddingHorizontal: 16,
  },
});
