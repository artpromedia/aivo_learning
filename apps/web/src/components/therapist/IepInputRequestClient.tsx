"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";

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
  const markerKey = `iep-input:${requestId}`;

  const load = React.useCallback(async () => {
    const result = await api.listTaskRequests("received");
    setRequests(result.status === "success" ? (result.data ?? []) : []);
    if (result.status !== "success") setMessage(c("states.errorBody"));
    const found = result.status === "success" ? (result.data ?? []).find((item) => String(item.id) === requestId) : null;
    if (found && ["COMPLETED", "WITHDRAWN", "EXPIRED"].includes(found.status)) {
      window.localStorage.removeItem(markerKey);
      setContributionPending(false);
      setMessage("");
    } else {
      const pendingMarker = window.localStorage.getItem(markerKey);
      setContributionPending(Boolean(pendingMarker));
      if (pendingMarker) setMessage(t("savedNotComplete"));
    }
  }, [c, markerKey, requestId, t]);
  React.useEffect(() => { void load(); }, [load]);

  const request = requests?.find((item) => String(item.id) === requestId && (!learnerId || item.learnerId === learnerId));
  if (requests === null) return <p>{c("states.loading")}</p>;
  if (!request) return <p role="alert">{c("states.notFoundBody")}</p>;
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
