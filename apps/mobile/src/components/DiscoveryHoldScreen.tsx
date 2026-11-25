import * as React from "react";
import { StudioStatusScreen } from "@aivo/studio-slices/native";
import { api } from "@mobile/shared";
import { useResult } from "@/lib/api/useResult";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";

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
  const { navigate } = useApp();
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
        { label: t("backToToday"), onPress: () => navigate("home") },
      ]
    : inProgress
      ? [
          { label: t("keepGoing"), onPress: () => navigate("baseline"), primary: true },
          { label: t("backToToday"), onPress: () => navigate("home") },
        ]
      : [{ label: t("backToToday"), onPress: () => navigate("home") }];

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
