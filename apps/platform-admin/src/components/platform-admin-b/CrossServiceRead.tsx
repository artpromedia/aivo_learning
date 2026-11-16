"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  getConnectionLogs, getConsent, getRevocations, getTenantIntegrations, getProviderTenants,
  getStatusPreview, getTutorOutcomes, getTutorAudit, retryIntegrationConnection, type ReadState,
  providerTenantsSchema, tenantSchema,
} from "@/lib/platform-api/cross-service-reads";
import type { SupportSession } from "@/lib/platform-api/d05-support-state";
import { ConsentFacts } from "@/app/platform/impersonation/support-view-state/ConsentFacts";
import { CrossServiceEvidence } from "./CrossServiceEvidence";

type Kind = "revocations" | "tenant" | "provider" | "preview" | "outcomes" | "audit" | "connectionLogs";
export function ReadFailure({ title, reason, retryHref, onRetry }: {
  title?: string; reason: string; retryHref?: string; onRetry?: () => void;
}) {
  const t = useTranslations("crossServiceReads");
  return <section role="status" className="rounded-xl border border-plane-200 p-4 text-sm">
    <h2 className="font-bold">{title ?? t("unavailable")}</h2><p>{reason}</p>
    {onRetry ? <button type="button" className="mt-3 min-h-10 rounded border border-plane-200 px-3 text-action" onClick={onRetry}>{t("retry")}</button>
      : retryHref ? <a href={retryHref} className="mt-3 inline-flex min-h-10 items-center text-action underline">{t("retry")}</a> : null}
  </section>;
}
export function CrossServiceRead({
  kind,
  id = "",
  canReadTenants = true,
  canRetry = false,
}: {
  kind: Kind;
  id?: string;
  canReadTenants?: boolean;
  canRetry?: boolean;
}) {
  const t = useTranslations("crossServiceReads");
  const tr = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);
  const [read, setRead] = useState<ReadState<unknown>>({ state: "unavailable" });
  const [attempt, setAttempt] = useState(0);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const retryHref = kind === "revocations" ? "/platform/impersonation/support-view-state"
    : kind === "preview" ? "/platform/status"
    : kind === "provider" || kind === "tenant" || kind === "connectionLogs" ? "/platform/integrations"
    : `/platform/tutor-ops/${encodeURIComponent(id)}`;
  useEffect(() => {
    setCursor(undefined);
  }, [kind, id]);
  useEffect(() => {
    let current = true;
    setRead({ state: "unavailable" });
    const request = kind === "revocations" ? getRevocations()
      : kind === "tenant" ? getTenantIntegrations(id, cursor)
      : kind === "provider" ? getProviderTenants(id, cursor)
      : kind === "connectionLogs" ? getConnectionLogs(id, cursor)
      : kind === "preview" ? getStatusPreview()
      : kind === "outcomes" ? getTutorOutcomes(id) : getTutorAudit(id);
    void request.then((result) => { if (current) setRead(result); });
    return () => { current = false; };
  }, [kind, id, attempt, cursor]);
  const nextCursor =
    read.state === "ok" && read.data && typeof read.data === "object" && "nextCursor" in read.data
      ? (read.data as { nextCursor: string | null }).nextCursor
      : null;
  return (
    <section className="my-4 space-y-3 rounded-xl border border-plane-200 p-4">
      <h2 className="text-sm font-bold">{tr(kind, "Connection run logs")}</h2>
      {read.state === "ok" ? (
        <>
          <CrossServiceEvidence kind={kind} data={read.data} />
          {kind === "provider" && canReadTenants ? (
            <ProviderTenantLinks data={read.data} canRetry={canRetry} />
          ) : kind === "provider" && !canReadTenants ? (
            <p className="text-xs text-slate-500">
              {tr("tenantDrilldownRestricted", "Tenant-level connection inspection requires tenant read permission.")}
            </p>
          ) : null}
          {kind === "tenant" ? (
            <TenantConnectionControls data={read.data} canRetry={canRetry} onRetried={() => setAttempt((v) => v + 1)} />
          ) : null}
        </>
      ) : <p role="status">{t(read.state)}</p>}
      <div className="flex flex-wrap gap-2">
        <a href={retryHref} onClick={(event) => { event.preventDefault(); setCursor(undefined); setAttempt((value) => value + 1); }}
          className="inline-block min-h-6 rounded border border-plane-200 px-3 py-2 text-sm font-bold text-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-action">
          {t("retry")}
        </a>
        {nextCursor ? (
          <button
            type="button"
            onClick={() => setCursor(nextCursor)}
            className="inline-block min-h-6 rounded border border-plane-200 px-3 py-2 text-sm font-bold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
          >
            {tr("nextPage", "Load next page")}
          </button>
        ) : null}
        {cursor ? (
          <button
            type="button"
            onClick={() => setCursor(undefined)}
            className="inline-block min-h-6 rounded border border-plane-200 px-3 py-2 text-sm font-bold text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
          >
            {tr("firstPage", "First page")}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function ProviderTenantLinks({ data, canRetry }: { data: unknown; canRetry: boolean }) {
  const t = useTranslations("crossServiceReads");
  const [tenantId, setTenantId] = useState("");
  const parsed = providerTenantsSchema.safeParse(data);
  if (!parsed.success) return null;
  return (
    <div>
      <label className="block text-sm">{t("tenant")}
        <select value={tenantId} onChange={(event) => setTenantId(event.target.value)}
          className="m-2 min-h-6 rounded border border-plane-200 p-2">
          <option value="">{t("tenant")}</option>
          {parsed.data.items.map((tenant) => <option key={tenant.tenantId} value={tenant.tenantId}>{tenant.tenantName}</option>)}
        </select>
      </label>
      {tenantId ? <CrossServiceRead key={tenantId} kind="tenant" id={tenantId} canRetry={canRetry} /> : null}
    </div>
  );
}

function TenantConnectionControls({
  data,
  canRetry,
  onRetried,
}: {
  data: unknown;
  canRetry: boolean;
  onRetried: () => void;
}) {
  const t = useTranslations("crossServiceReads");
  const tr = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);
  const parsed = tenantSchema.safeParse(data);
  const [connectionId, setConnectionId] = useState("");
  const [syncType, setSyncType] = useState<"delta" | "full">("delta");
  const [reason, setReason] = useState("");
  const [retryStatus, setRetryStatus] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [retrying, setRetrying] = useState(false);

  if (!parsed.success || parsed.data.items.length === 0) return null;
  const selected = parsed.data.items.find((item) => item.connectionId === connectionId) ?? null;

  async function triggerRetry() {
    if (!selected || retrying) return;
    setRetrying(true);
    setRetryStatus(null);
    const res = await retryIntegrationConnection(selected.connectionId, {
      syncType,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    });
    setRetrying(false);
    if (res.status === "success") {
      setRetryStatus({
        tone: "ok",
        text: `${res.data.status} · sync ${res.data.syncId} · receipt ${res.data.receiptId}`,
      });
      setReason("");
      onRetried();
    } else if (res.status === "error") {
      const codeText =
        res.code === "reauthorization_required"
          ? tr("reauthorizationRequiredRetry", "Reauthorization required by the district admin before retrying.")
          : res.code === "retry_unsupported_for_sis"
            ? tr("retryUnsupportedSis", "Automated retry is unsupported for SIS file imports; contact district admin.")
            : `${res.error ?? "Retry refused"}`;
      setRetryStatus({ tone: "err", text: codeText });
    }
  }

  return (
    <div className="space-y-3 border-t border-plane-100 pt-3">
      <label className="block text-sm">
        {tr("fields.connection", "Connection ID")}
        <select
          value={connectionId}
          onChange={(e) => {
            setConnectionId(e.target.value);
            setRetryStatus(null);
          }}
          className="m-2 min-h-6 rounded border border-plane-200 p-2"
        >
          <option value="">{tr("selectConnection", "Select a connection…")}</option>
          {parsed.data.items.map((conn) => (
            <option key={conn.connectionId} value={conn.connectionId}>
              {conn.providerId} · {conn.connectionId.slice(0, 8)} ({conn.status})
            </option>
          ))}
        </select>
      </label>

      {selected ? (
        <div className="space-y-2">
          {selected.reauthRequired ? (
            <p role="status" className="text-xs font-bold text-amber-800">
              {tr("reauthorizationRequiredRetry", "Reauthorization required — district administrator action needed.")}
            </p>
          ) : null}

          {canRetry ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={tr("syncTypeLabel", "Sync mode")}
                value={syncType}
                onChange={(e) => setSyncType(e.target.value as "delta" | "full")}
                className="min-h-8 rounded border border-plane-200 px-2 text-xs"
              >
                <option value="delta">delta</option>
                <option value="full">full</option>
              </select>
              <input
                aria-label={tr("retryReasonLabel", "Retry reason")}
                placeholder={tr("retryReasonPlaceholder", "Reason for manual retry")}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="min-h-8 rounded border border-plane-200 px-2 text-xs"
              />
              <button
                type="button"
                disabled={retrying}
                onClick={() => void triggerRetry()}
                className="min-h-8 rounded bg-aivo-primary px-3 text-xs font-bold text-white disabled:opacity-50"
              >
                {retrying ? tr("retryingConnection", "Queuing…") : tr("retryConnection", "Retry sync")}
              </button>
            </div>
          ) : null}

          {retryStatus ? (
            <p role={retryStatus.tone === "err" ? "alert" : "status"} className={`text-xs font-bold ${retryStatus.tone === "err" ? "text-red-700" : "text-emerald-700"}`}>
              {retryStatus.text}
            </p>
          ) : null}

          <CrossServiceRead key={`logs-${selected.connectionId}`} kind="connectionLogs" id={selected.connectionId} canRetry={canRetry} />
        </div>
      ) : null}
    </div>
  );
}

export function SupportConsentRead({ session }: { session: SupportSession }) {
  const t = useTranslations("crossServiceReads");
  const [read, setRead] = useState<Awaited<ReturnType<typeof getConsent>>>({ state: "unavailable" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setRead({ state: "unavailable" });
    if (session.id) void getConsent(session.id).then((result) => { if (current) setRead(result); });
    return () => { current = false; };
  }, [session.id, attempt]);
  return <div>
    {read.state === "ok"
      ? <ConsentFacts session={session} read={{ state: "ok", data: read.data, readAt: read.data.readAt }} />
      : <>
        <ConsentFacts session={session} read={{ state: read.state === "forbidden" ? "permission_limited" : "unavailable", data: null, readAt: new Date().toISOString() }} />
        <p role="status">{t(read.state)}</p>
      </>}
    <a href="/platform/impersonation/support-view-state" className="inline-block min-h-6 rounded border border-plane-200 px-3 py-2 text-sm text-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
      onClick={(event) => { event.preventDefault(); setAttempt((value) => value + 1); }}>{t("retry")}</a>
  </div>;
}
