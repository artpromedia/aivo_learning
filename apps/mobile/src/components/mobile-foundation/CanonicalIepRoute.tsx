import * as React from "react";
import { View } from "react-native";
import { useApp, useLearnerApiId } from "@mobile/AppContext";
import { api, useResult } from "@mobile/shared";
import {
  getCanonicalFamilyOverview, getCanonicalLearnerOverview,
  type CanonicalFamilyOverview, type CanonicalLearnerOverview,
} from "@mobile/lib/api/iepCanonical";
import { iepCanonicalCache } from "@mobile/lib/offline";
import { useTranslations } from "@mobile/i18n";
import { MobileHeader, MobileListRow, MobileState } from ".";

type Overview = CanonicalFamilyOverview | CanonicalLearnerOverview;
type Snapshot = { payload: Overview; cachedAt: number; scope: string };

export function CanonicalIepRoute({ audience, render }: {
  audience: "family" | "learner";
  render: (data: { learnerId: string; overview: Overview; reload: () => void; offline?: boolean; dataAsOfMs?: number }) => React.ReactNode;
}) {
  const { detail, currentUser, setDetail, setActiveLearnerId } = useApp();
  const activeLearnerId = useLearnerApiId();
  const t = useTranslations("mobileFoundation");
  const detailLearner = detail?.kind === "learner" ? detail : null;
  const learnerId = detailLearner?.id ?? (audience === "family" ? activeLearnerId : null);
  const actorId = currentUser?.userId;
  const scope = JSON.stringify([actorId, currentUser?.tenantId, currentUser?.role, learnerId, audience]);
  const kind = audience === "family" ? "family_overview" : "learner_overview";
  const result = useResult<Overview>(
    () => audience === "family" ? getCanonicalFamilyOverview(learnerId!) : getCanonicalLearnerOverview(learnerId!),
    [learnerId, audience, actorId], { enabled: !!learnerId && !!actorId, identity: scope },
  );
  const roster = useResult(() => api.listLearnersForParent(actorId!), [actorId], {
    enabled: audience === "family" && !detailLearner && !!actorId, identity: actorId,
  });
  const activeLearner = roster.data?.find((learner) => learner.id === activeLearnerId);
  const learnerName = audience === "family" && learnerId
    ? detailLearner
      ? detailLearner.title.trim()
      : `${activeLearner?.firstName ?? ""} ${activeLearner?.lastName ?? ""}`.trim()
    : "";
  const offline = result.status === "error" && result.error?.code === "SERVICE_UNREACHABLE";
  const [cached, setCached] = React.useState<Snapshot | null>(null);
  const [checkingCache, setCheckingCache] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    setCached(null);
    if (offline && learnerId && actorId) {
      setCheckingCache(scope);
      void iepCanonicalCache.get<Overview>(learnerId, kind, scope).then((entry) => {
        if (live && entry) setCached({ ...entry, scope });
      }).catch(() => undefined).finally(() => { if (live) setCheckingCache(null); });
    } else setCheckingCache(null);
    return () => { live = false; };
  }, [offline, learnerId, actorId, kind, scope]);
  React.useEffect(() => {
    if (result.status === "success" && result.data && learnerId && actorId) {
      void iepCanonicalCache.put({ learnerId, kind, scope, payload: result.data }).catch(() => undefined);
    }
  }, [result.status, result.data, learnerId, actorId, kind, scope]);

  let content: React.ReactNode;
  if (!actorId) content = <MobileState kind="permission" />;
  else if (!learnerId) {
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
  else if (offline && cached?.scope === scope) content = render({ learnerId, overview: cached.payload, offline: true, dataAsOfMs: cached.cachedAt, reload: result.reload });
  else if (result.status === "error") {
    const code = result.error?.code ?? "";
    const denied = ["FORBIDDEN", "UNAUTHORIZED", "SVC_401", "SVC_403", "access_revoked", "learner_not_permitted"].includes(code);
    const reason = code === "IEP_CANONICAL_NOT_ENABLED" ? t("canonicalNotEnabled")
      : code === "IEP_CANONICAL_NO_PLAN" ? t("noPlan") : offline ? t("cacheUnavailable") : undefined;
    content = <MobileState kind={denied ? "permission" : "unavailable"} reason={reason} onRetry={result.reload} />;
  } else if (!result.data) content = <MobileState kind="unavailable" onRetry={result.reload} />;
  else content = render({ learnerId, overview: result.data, reload: result.reload });
  return audience === "family" ? (
    <View testID="iep-review-root">
      {learnerName ? <MobileHeader title={learnerName} /> : null}
      {content}
    </View>
  ) : <View testID="iep-living-root">{content}</View>;
}
