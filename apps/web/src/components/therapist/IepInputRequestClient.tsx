"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { CarePage, CarePageHeader, CareSection } from "@/components/care-workspace/CarePage";

export default function IepInputRequestClient({ requestId }: { requestId: string }) {
  const search = useSearchParams();
  const t = useTranslations("d1Routes.iepInput");
  const c = useTranslations("common");
  const learnerId = search.get("learner");
  const [requests, setRequests] = React.useState<api.TaskRequestRecord[] | null>(null);
  const [message, setMessage] = React.useState("");
  const [contributionPending, setContributionPending] = React.useState(false);
  const [readStatus, setReadStatus] = React.useState<"loading" | "ready" | "error" | "denied" | "not_found">("loading");
  const [readErrorCode, setReadErrorCode] = React.useState<string | null>(null);
  const markerKey = `iep-input:${requestId}`;

  const load = React.useCallback(async () => {
    setReadStatus("loading");
    const result = await api.listTaskRequests("received").catch(() => null);
    if (!result || result.status !== "success") {
      const code = result?.error?.code ?? "SERVICE_UNREACHABLE";
      setRequests(null);
      setReadErrorCode(code);
      setReadStatus(code === "SVC_403" ? "denied" : code === "SVC_404" ? "not_found" : "error");
      return;
    }
    setReadErrorCode(null);
    setReadStatus("ready");
    setRequests(result.data ?? []);
    const found = (result.data ?? []).find((item) => String(item.id) === requestId);
    if (found && ["COMPLETED", "WITHDRAWN", "EXPIRED"].includes(found.status)) {
      window.localStorage.removeItem(markerKey);
      setContributionPending(false);
      setMessage("");
    } else {
      const pendingMarker = window.localStorage.getItem(markerKey);
      setContributionPending(Boolean(pendingMarker));
      if (pendingMarker) setMessage(t("savedNotComplete"));
    }
  }, [markerKey, requestId, t]);
  React.useEffect(() => { void load(); }, [load]);

  const request = requests?.find((item) => String(item.id) === requestId && (!learnerId || item.learnerId === learnerId));
  const pageHeader = <CarePageHeader title={t("title")} description={request?.note ?? t("prompt")} />;
  if (readStatus === "loading") {
    return <CarePage width="narrow">{pageHeader}<p>{c("states.loading")}</p></CarePage>;
  }
  if (readStatus === "error") {
    return (
      <CarePage width="narrow">
        {pageHeader}
        <ErrorState
          code={readErrorCode ?? undefined}
          onRetry={() => void load()}
        />
      </CarePage>
    );
  }
  if (readStatus === "denied") {
    return (
      <CarePage width="narrow">
        {pageHeader}
        <section role="alert" className="space-y-3">
          <h2 className="font-heading text-xl font-bold text-ink">{t("accessDenied")}</h2>
          <Link href="/therapist" className="font-bold text-action">{t("backToTherapist")}</Link>
        </section>
      </CarePage>
    );
  }
  if (readStatus === "not_found" || !request) {
    return <CarePage width="narrow">{pageHeader}<EmptyState title={c("states.notFoundTitle")} body={c("states.notFoundBody")} /></CarePage>;
  }
  if (request.status === "WITHDRAWN") return <CarePage width="narrow">{pageHeader}<p>{t("withdrawn")}</p></CarePage>;
  if (request.status === "EXPIRED") return <CarePage width="narrow">{pageHeader}<p>{t("expired")}</p></CarePage>;
  if (request.status === "COMPLETED") return <CarePage width="narrow">{pageHeader}<p role="status">{c("actions.done")}</p></CarePage>;

  const checkStatus = async () => { await load(); };
  return (
    <CarePage width="narrow">
      {pageHeader}
      <CareSection title={t("prompt")}>
      {message && <p role="status" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">{message}</p>}
      {/* Fail closed: the legacy family-svc contribute call posted an empty
          body and minted a goal with no provider content. Until a canonical
          provider-contribution contract exists, nothing is written here. */}
      <p role="status" data-iep-input-unavailable className="rounded border border-default bg-surface p-3 text-sm text-ink-2">
        {t("contributionUnavailable")}
      </p>
      {contributionPending ? (
        <button type="button" onClick={() => void checkStatus()} className="rounded-sm border border-default bg-card px-4 py-2 text-sm font-bold text-ink-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
          {t("checkStatus")}
        </button>
      ) : null}
      </CareSection>
    </CarePage>
  );
}
