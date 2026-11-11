"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import * as canonical from "@/lib/api/iepCanonical";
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

  return (
    <CarePage width="narrow">
      {pageHeader}
      <CareSection title={t("prompt")}>
        {message && <p role="status" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">{message}</p>}
        <ContributionForm requestId={requestId} learnerId={request.learnerId} onCompleted={() => void load()} />
        {contributionPending ? (
          <button type="button" onClick={() => void load()} className="rounded-sm border border-default bg-card px-4 py-2 text-sm font-bold text-ink-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
            {t("checkStatus")}
          </button>
        ) : null}
      </CareSection>
    </CarePage>
  );
}

type FormStatus = "loading" | "ready" | "unavailable" | "error";

/**
 * The provider's own contribution for this request, on the canonical record.
 *
 * Save writes a draft the IEP team cannot see; Send submits it, and the
 * server completes the task request in the same step — this page never
 * marks the request complete itself. Every write is read back from the
 * server's answer: what is shown as saved is what the server returned.
 * Nothing is ever sent without text the provider typed.
 */
function ContributionForm({ requestId, learnerId, onCompleted }: { requestId: string; learnerId: string; onCompleted: () => void }) {
  const t = useTranslations("d1Routes.iepInput");
  const c = useTranslations("common");
  const [status, setStatus] = React.useState<FormStatus>("loading");
  const [saved, setSaved] = React.useState<canonical.ProviderContributionWire | null>(null);
  const [kind, setKind] = React.useState<canonical.ProviderContributionKind>("present_levels");
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState<null | "save" | "send">(null);
  const [notice, setNotice] = React.useState<{ tone: "ok" | "problem"; text: string } | null>(null);
  // One id per logical write, kept across retries so a retry is the same write.
  const createKey = React.useRef(canonical.newClientRequestId("pc"));
  const submitKey = React.useRef(canonical.newClientRequestId("pcs"));

  const adopt = React.useCallback((row: canonical.ProviderContributionWire) => {
    setSaved(row);
    setKind(row.kind);
    setText(row.body);
  }, []);

  const read = React.useCallback(async () => {
    setStatus("loading");
    const res = await canonical.listProviderContributions(learnerId, requestId).catch(() => null);
    if (!res || res.status !== "success") {
      setStatus(canonical.isCanonicalNotEnabled(res?.error) ? "unavailable" : "error");
      return;
    }
    const mine = res.data?.contributions ?? [];
    const current = mine.find((row) => row.state === "draft") ?? mine[0];
    if (current) adopt(current);
    setStatus("ready");
  }, [adopt, learnerId, requestId]);
  React.useEffect(() => { void read(); }, [read]);

  const problem = (error: { code: string; details?: Record<string, unknown> } | undefined) => {
    const current = canonical.contributionFromConflict(error);
    if (current) adopt(current);
    setNotice({ tone: "problem", text: error?.code === "stale_version" ? t("changedElsewhere") : error?.code === "task_request_closed" ? t("requestClosed") : t("notSaved") });
  };

  /** Create or update the draft; returns the row the server holds, or null. */
  const saveDraft = async (): Promise<canonical.ProviderContributionWire | null> => {
    const body = text.trim();
    if (!body) {
      setNotice({ tone: "problem", text: t("textRequired") });
      return null;
    }
    const res = saved
      ? await canonical.updateProviderContribution(saved.id, { expectedVersion: saved.version, body, kind }).catch(() => null)
      : await canonical.createProviderContribution(learnerId, { clientRequestId: createKey.current, taskRequestId: requestId, kind, body }).catch(() => null);
    if (!res || res.status !== "success" || !res.data) {
      problem(res?.error);
      return null;
    }
    adopt(res.data.contribution);
    return res.data.contribution;
  };

  const onSave = async () => {
    setBusy("save");
    setNotice(null);
    const row = await saveDraft();
    if (row) setNotice({ tone: "ok", text: t("draftSaved") });
    setBusy(null);
  };

  const onSend = async () => {
    setBusy("send");
    setNotice(null);
    // Send exactly what is on the screen: save it first, then submit that version.
    const unchanged = saved && saved.body === text.trim() && saved.kind === kind;
    const row = unchanged ? saved : await saveDraft();
    if (row) {
      const res = await canonical.submitProviderContribution(row.id, { expectedVersion: row.version, clientRequestId: submitKey.current }).catch(() => null);
      if (!res || res.status !== "success" || !res.data) {
        problem(res?.error);
      } else {
        adopt(res.data.contribution);
        setNotice({ tone: "ok", text: res.data.taskRequest && !res.data.taskRequest.completed ? t("savedNotComplete") : t("sent") });
        onCompleted();
      }
    }
    setBusy(null);
  };

  if (status === "loading") return <p>{c("states.loading")}</p>;
  if (status === "unavailable") {
    return <p role="status" data-iep-input-unavailable className="rounded border border-default bg-surface p-3 text-sm text-ink-2">{t("contributionUnavailable")}</p>;
  }
  if (status === "error") return <ErrorState onRetry={() => void read()} />;

  const locked = saved !== null && saved.state !== "draft";
  const buttonClass = "rounded-sm px-4 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-60";
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void onSend(); }} noValidate>
      <div>
        <label htmlFor="iep-input-kind" className="block text-sm font-bold text-ink">{t("kindLabel")}</label>
        <select id="iep-input-kind" value={kind} disabled={locked || busy !== null} onChange={(e) => setKind(e.target.value as canonical.ProviderContributionKind)} className="mt-1 w-full rounded-sm border border-default bg-card p-2 text-sm">
          {canonical.PROVIDER_CONTRIBUTION_KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="iep-input-body" className="block text-sm font-bold text-ink">{t("bodyLabel")}</label>
        <textarea id="iep-input-body" value={text} readOnly={locked} disabled={busy !== null} maxLength={8000} rows={8} aria-describedby="iep-input-help" onChange={(e) => setText(e.target.value)} className="mt-1 w-full rounded-sm border border-default bg-card p-2 text-sm" />
        <p id="iep-input-help" className="mt-1 text-sm text-ink-2">{locked ? t(`state.${saved!.state}`) : t("bodyHelp")}</p>
      </div>
      {notice && <p role={notice.tone === "problem" ? "alert" : "status"} className="rounded border border-default bg-surface p-3 text-sm">{notice.text}</p>}
      {!locked && (
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={busy !== null} onClick={() => void onSave()} className={`${buttonClass} border border-default bg-card text-ink-2`}>{c("actions.save")}</button>
          <button type="submit" disabled={busy !== null} className={`${buttonClass} bg-action text-white`}>{t("send")}</button>
        </div>
      )}
    </form>
  );
}
