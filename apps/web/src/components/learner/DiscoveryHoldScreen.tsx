"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { StudioStatusScreen } from "@aivo/studio-slices/web";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";

export function DiscoveryHoldScreen({
  learnerId,
  temporary = false,
  onRetry,
}: {
  learnerId: string;
  temporary?: boolean;
  onRetry?: () => void;
}) {
  const t = useTranslations("discoveryHold");
  const router = useRouter();
  const readiness = useResult(
    () => api.getBaselineReadiness(learnerId),
    [learnerId],
  );
  const loading = !temporary && readiness.status === "loading";
  const state = readiness.status === "success" ? readiness.data?.learnerDiscovery?.state : null;
  const inProgress =
    !temporary &&
    readiness.status === "success" &&
    readiness.data?.canStart === true &&
    (state === "not_started" || state === "in_progress");
  const actions = temporary
    ? [
        { label: t("tryAgain"), onPress: onRetry ?? (() => readiness.reload()), primary: true },
        { label: t("backToToday"), onPress: () => router.push("/learner") },
      ]
    : inProgress
      ? [
          { label: t("keepGoing"), onPress: () => router.push(`/discovery/${encodeURIComponent(learnerId)}`), primary: true },
          { label: t("backToToday"), onPress: () => router.push("/learner") },
        ]
      : [{ label: t("backToToday"), onPress: () => router.push("/learner") }];

  return (
    <StudioStatusScreen
      status={loading ? "loading" : "idle"}
      title={temporary ? t("temporaryTitle") : loading ? t("loadingTitle") : inProgress ? t("inProgressTitle") : t("waitingTitle")}
      message={temporary ? t("temporaryBody") : loading ? t("loadingBody") : inProgress ? t("inProgressBody") : t("waitingBody")}
      messageRole={temporary ? "alert" : "status"}
      focusTitle
      actions={actions}
    />
  );
}
