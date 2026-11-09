"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  getConsent, getRevocations, getTenantIntegrations, getProviderTenants,
  getStatusPreview, getTutorOutcomes, getTutorAudit, type ReadState,
  providerTenantsSchema,
} from "@/lib/platform-api/cross-service-reads";
import type { SupportSession } from "@/lib/platform-api/d05-support-state";
import { ConsentFacts } from "@/app/platform/impersonation/support-view-state/ConsentFacts";
import { CrossServiceEvidence } from "./CrossServiceEvidence";

type Kind = "revocations" | "tenant" | "provider" | "preview" | "outcomes" | "audit";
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
export function CrossServiceRead({ kind, id = "" }: { kind: Kind; id?: string }) {
  const t = useTranslations("crossServiceReads");
  const [read, setRead] = useState<ReadState<unknown>>({ state: "unavailable" });
  const [attempt, setAttempt] = useState(0);
  const retryHref = kind === "revocations" ? "/platform/impersonation/support-view-state"
    : kind === "preview" ? "/platform/status"
    : kind === "provider" || kind === "tenant" ? "/platform/integrations"
    : `/platform/tutor-ops/${encodeURIComponent(id)}`;
  useEffect(() => {
    let current = true;
    setRead({ state: "unavailable" });
    const request = kind === "revocations" ? getRevocations()
      : kind === "tenant" ? getTenantIntegrations(id)
      : kind === "provider" ? getProviderTenants(id)
      : kind === "preview" ? getStatusPreview()
      : kind === "outcomes" ? getTutorOutcomes(id) : getTutorAudit(id);
    void request.then((result) => { if (current) setRead(result); });
    return () => { current = false; };
  }, [kind, id, attempt]);
  return (
    <section className="my-4 space-y-3 rounded-xl border border-plane-200 p-4">
      <h2 className="text-sm font-bold">{t(kind)}</h2>
      {read.state === "ok" ? (
        <>
          <CrossServiceEvidence kind={kind} data={read.data} />
          {kind === "provider" ? <ProviderTenantLinks data={read.data} /> : null}
        </>
      ) : <p role="status">{t(read.state)}</p>}
      <a href={retryHref} onClick={(event) => { event.preventDefault(); setAttempt((value) => value + 1); }}
        className="inline-block min-h-6 rounded border border-plane-200 px-3 py-2 text-sm font-bold text-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-action">
        {t("retry")}
      </a>
    </section>
  );
}

function ProviderTenantLinks({ data }: { data: unknown }) {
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
      {tenantId ? <CrossServiceRead key={tenantId} kind="tenant" id={tenantId} /> : null}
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
