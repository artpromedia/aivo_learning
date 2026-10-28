"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";

export default function IepInputRequestClient({ requestId }: { requestId: string }) {
  const search = useSearchParams();
  const t = useTranslations("d1Routes.iepInput");
  const c = useTranslations("common");
  const learnerId = search.get("learner");
  const [requests, setRequests] = React.useState<api.TaskRequestRecord[] | null>(null);
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submitted = React.useRef(false);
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
  if (readStatus === "loading") return <p>{c("states.loading")}</p>;
  if (readStatus === "error") {
    return (
      <ErrorState
        code={readErrorCode ?? undefined}
        onRetry={() => void load()}
      />
    );
  }
  if (readStatus === "denied") {
    return (
      <section role="alert" className="space-y-3">
        <h1 className="font-heading text-xl font-bold text-ink">{t("accessDenied")}</h1>
        <Link href="/therapist" className="font-bold text-primary">{t("backToTherapist")}</Link>
      </section>
    );
  }
  if (readStatus === "not_found" || !request) {
    return <EmptyState title={c("states.notFoundTitle")} body={c("states.notFoundBody")} />;
  }
  if (request.status === "WITHDRAWN") return <p>{t("withdrawn")}</p>;
  if (request.status === "EXPIRED") return <p>{t("expired")}</p>;
  if (request.status === "COMPLETED") return <p role="status">{c("actions.done")}</p>;

  const checkStatus = async () => { await load(); };
  const submit = async () => {
    if (busy || submitted.current || contributionPending) return;
    submitted.current = true;
    setBusy(true);
    const saved = await api.contributeToIep(request.learnerId);
    if (saved.status !== "success") {
      setMessage(c("validation.saveFailed"));
    } else if (!saved.data?.goalId) {
      window.localStorage.setItem(markerKey, JSON.stringify({ learnerId: request.learnerId, at: new Date().toISOString() }));
      setContributionPending(true);
      setMessage(t("savedNotComplete"));
    } else {
      const completed = await api.completeTaskRequest(request.id, { kind: "iep_goal", id: saved.data.goalId });
      setMessage(completed.status === "success" ? c("states.savedToast") : t("savedNotComplete"));
      if (completed.status === "success") window.dispatchEvent(new Event("aivo:role-task-feed-reload"));
      await load();
    }
    submitted.current = false;
    setBusy(false);
  };

  return (
    <section className="mx-auto max-w-xl space-y-4">
      <h1 className="font-heading text-2xl font-bold">{t("title")}</h1>
      <p className="text-sm text-muted">{request.note ?? t("prompt")}</p>
      {message && <p role="status" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">{message}</p>}
      {!contributionPending ? (
        <button type="button" disabled={busy} onClick={() => void submit()} className="rounded bg-primary px-4 py-2 font-bold text-white disabled:opacity-50">
          {busy ? c("states.loading") : c("actions.save")}
        </button>
      ) : null}
      {contributionPending ? (
        <button type="button" onClick={() => void checkStatus()} className="rounded border px-4 py-2 font-bold">
          {t("checkStatus")}
        </button>
      ) : null}
    </section>
  );
}
