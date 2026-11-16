"use client";

import { useEffect, useMemo, useState } from "react";
import { CrossServiceRead } from "@/components/platform-admin-b/CrossServiceRead";
import { useTranslations } from "next-intl";
import { Badge, Card } from "@/components/primitives";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";
import { cn } from "@/lib/cn";
import type { Operator } from "@/components/auth/useStepUp";
import {
  createLtiPlatform,
  deleteLtiPlatform,
  getIntegrationPosture,
  getLtiToolConfiguration,
  integrationPostureSchema,
  listLtiPlatforms,
  mintLtiDynamicRegistrationToken,
  type LtiPlatformSummary,
  type ReadState,
} from "@/lib/platform-api/cross-service-reads";
import type { z } from "zod";
import type { FleetHealth, FleetProviderRow, OverviewSourceResult } from "@/lib/platform-api/types";

/**
 * Fleet health table (D01/CC-01, fixes R10) + multi-authority posture
 * summary (LTI, SSO, SCIM, SIS Import, Ed-Fi SEDM) + tenant LTI setup
 * panel when authorized (`integrations:manage`).
 */

const HEALTH_META: Record<FleetHealth, { label: string; tone: "ok" | "neutral" | "danger" | "warn" }> = {
  connected: { label: "health.connected", tone: "ok" },
  degraded: { label: "health.degraded", tone: "warn" },
  stale: { label: "health.stale", tone: "warn" },
  disconnected: { label: "health.disconnected", tone: "neutral" },
  error: { label: "health.error", tone: "danger" },
  unknown: { label: "health.unknown", tone: "warn" },
};

const KINDS = ["all", "lms", "rostering", "sis", "sso"] as const;
type IntegrationPosture = z.infer<typeof integrationPostureSchema>;

export function IntegrationsClient({
  fleet,
  canManageProviders = false,
  canReadTenants = false,
  canRetryJobs = false,
}: {
  fleet: OverviewSourceResult<FleetProviderRow[]>;
  canManageProviders?: boolean;
  canReadTenants?: boolean;
  canRetryJobs?: boolean;
  operator?: Operator;
}) {
  const t = useTranslations("platformB.integrations");
  const tr = (key: string, fallback: string, values?: Record<string, string | number>) =>
    t.has(key) ? t(key, values) : fallback;
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");
  const [expandedProviders, setExpandedProviders] = useState<Record<string, boolean>>({});
  const [posture, setPosture] = useState<ReadState<IntegrationPosture> | null>(null);

  // LTI 1.3 tenant-scoped installation & dynamic registration panel state
  const [ltiTenantId, setLtiTenantId] = useState("");
  const [ltiPlatforms, setLtiPlatforms] = useState<LtiPlatformSummary[] | null>(null);
  const [ltiToolConfig, setLtiToolConfig] = useState<Record<string, unknown> | null>(null);
  const [ltiError, setLtiError] = useState<string | null>(null);
  const [ltiBusy, setLtiBusy] = useState(false);
  const [ltiDynReg, setLtiDynReg] = useState<{ registrationUrl: string; expiresAt: string } | null>(null);
  const [ltiForm, setLtiForm] = useState({
    issuer: "",
    clientId: "",
    jwksUrl: "",
    authTokenUrl: "",
    authLoginUrl: "",
    label: "",
    deploymentId: "",
  });

  useEffect(() => {
    let alive = true;
    void getIntegrationPosture().then((res) => {
      if (alive) setPosture(res);
    });
    return () => {
      alive = false;
    };
  }, []);

  const rows = useMemo<FleetProviderRow[]>(
    () => (fleet.data ?? []).filter((row) => kind === "all" || row.kind === kind),
    [fleet.data, kind],
  );

  async function loadTenantLti() {
    const tid = ltiTenantId.trim();
    if (!tid) return;
    setLtiBusy(true);
    setLtiError(null);
    const [pRes, cfgRes] = await Promise.all([
      listLtiPlatforms(tid),
      getLtiToolConfiguration(),
    ]);
    setLtiBusy(false);
    if (pRes.status === "success" && pRes.data) {
      setLtiPlatforms(pRes.data.platforms ?? []);
    } else {
      setLtiPlatforms(null);
      setLtiError(tr("ltiLoadFailed", "Could not load LTI platforms for that tenant ID."));
    }
    if (cfgRes.status === "success" && cfgRes.data) {
      setLtiToolConfig(cfgRes.data);
    }
  }

  async function registerLti() {
    const tid = ltiTenantId.trim();
    if (!tid || ltiBusy) return;
    setLtiBusy(true);
    setLtiError(null);
    const res = await createLtiPlatform({
      tenantId: tid,
      issuer: ltiForm.issuer.trim(),
      clientId: ltiForm.clientId.trim(),
      jwksUrl: ltiForm.jwksUrl.trim(),
      authTokenUrl: ltiForm.authTokenUrl.trim(),
      authLoginUrl: ltiForm.authLoginUrl.trim(),
      ...(ltiForm.label.trim() ? { label: ltiForm.label.trim() } : {}),
      ...(ltiForm.deploymentId.trim() ? { deployments: [{ deploymentId: ltiForm.deploymentId.trim() }] } : {}),
    });
    setLtiBusy(false);
    if (res.status === "success") {
      setLtiForm({ issuer: "", clientId: "", jwksUrl: "", authTokenUrl: "", authLoginUrl: "", label: "", deploymentId: "" });
      await loadTenantLti();
    } else {
      setLtiError(res.status === "error" ? (res.error ?? tr("ltiCreateFailed", "Could not register LTI platform.")) : tr("ltiCreateFailed", "Could not register LTI platform."));
    }
  }

  async function mintDynReg() {
    const tid = ltiTenantId.trim();
    if (!tid || ltiBusy) return;
    setLtiBusy(true);
    setLtiError(null);
    setLtiDynReg(null);
    const res = await mintLtiDynamicRegistrationToken({
      tenantId: tid,
      ...(ltiForm.label.trim() ? { label: ltiForm.label.trim() } : {}),
    });
    setLtiBusy(false);
    if (res.status === "success") {
      setLtiDynReg({ registrationUrl: res.data.registrationUrl, expiresAt: res.data.expiresAt });
    } else {
      setLtiError(tr("ltiDynRegFailed", "Could not mint dynamic registration link."));
    }
  }

  async function removeLtiPlatform(id: string) {
    const tid = ltiTenantId.trim();
    if (!tid || ltiBusy) return;
    setLtiBusy(true);
    setLtiError(null);
    const res = await deleteLtiPlatform(id, tid);
    setLtiBusy(false);
    if (res.status === "success") {
      await loadTenantLti();
    } else {
      setLtiError(tr("ltiDeleteFailed", "Could not remove LTI platform."));
    }
  }

  if (fleet.state !== "ok" && fleet.state !== "empty") {
    // A service outage is an OUTAGE view — not an empty healthy fleet.
    return (
      <ReadFailure
        title={t("failure.title")}
        reason={t(`failure.${fleet.state}`)}
        retryHref="/platform/integrations"
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1" role="group" aria-label={t("filterLabel")}>
        {KINDS.map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
            className={cn(
              "rounded-md border px-3 py-1.5 text-xs font-bold capitalize transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
              kind === k ? "border-aivo-primary text-aivo-primary" : "border-plane-200 text-slate-500 hover:text-ink",
            )}>
            {t(`kinds.${k}`)}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-sm text-slate-500">
            {t("empty")}
          </p>
        </Card>
      ) : (
        <Card className="!p-0">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="px-5 py-3 font-bold">{t("columns.provider")}</th>
                <th className="px-4 py-3 font-bold">{t("columns.kind")}</th>
                <th className="px-4 py-3 font-bold">{t("columns.connections")}</th>
                <th className="px-4 py-3 font-bold">{t("columns.health")}</th>
                <th className="px-4 py-3 font-bold">{t("columns.freshness")}</th>
                <th className="px-4 py-3 font-bold">{t("columns.lastSync")}</th>
                <th className="px-4 py-3 font-bold"><span className="sr-only">{t("details")}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const meta = HEALTH_META[row.health] ?? HEALTH_META.unknown;
                const isExpanded = Boolean(expandedProviders[row.providerId]);
                return (
                  <tr key={row.providerId} className="border-t border-plane-100 align-top">
                    <td className="px-5 py-3 font-semibold text-ink">{row.provider}</td>
                    <td className="px-4 py-3 text-slate-500">{t(`kinds.${row.kind}`)}</td>
                    {/* True count — 12 connections show 12. */}
                    <td className="px-4 py-3 text-ink">{row.connections}</td>
                    <td className="px-4 py-3">
                      {/* Symbol + word — never color alone. */}
                      <Badge tone={meta.tone === "warn" ? "neutral" : meta.tone}>
                        {t(meta.label)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {/* B16: per-connection truth — one fresh peer never
                          hides stale or never-synced siblings. */}
                      <span className="space-x-1.5">
                          {row.freshCount == null ? (
                            <span className="text-slate-500">{t("freshCountUnavailable")}</span>
                          ) : (
                            <span className="text-emerald-700">{t("freshCount", { count: row.freshCount })}</span>
                          )}
                          {row.staleCount == null ? (
                            <span className="text-slate-500">{t("staleCountUnavailable")}</span>
                          ) : row.staleCount > 0 ? (
                            <span className="text-amber-700">{t("staleCount", { count: row.staleCount })}</span>
                          ) : null}
                          {row.neverSyncedCount == null ? (
                            <span className="text-slate-500">{t("neverSyncedUnavailable")}</span>
                          ) : row.neverSyncedCount > 0 ? (
                            <span className="text-amber-700">{t("neverSyncedCount", { count: row.neverSyncedCount })}</span>
                          ) : null}
                          {row.instructional && row.instructional.enabledConnections > 0 && (
                            <span className="block text-xs text-slate-500">
                              {t("classworkCounts", {
                                fresh: row.instructional.freshCount,
                                stale: row.instructional.staleCount,
                                neverSynced: row.instructional.neverSyncedCount,
                              })}
                            </span>
                          )}
                        </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{row.lastSuccessfulSync ?? t("never")}</td>
                    <td className="px-4 py-3">
                      {/* Correlation-grade breakdown stays behind the disclosure. */}
                      <details
                        onToggle={(e) => {
                          const open = e.currentTarget.open;
                          setExpandedProviders((prev) => ({ ...prev, [row.providerId]: open }));
                        }}
                      >
                        <summary className="cursor-pointer text-xs font-bold text-slate-500 hover:text-ink">{t("details")}</summary>
                        <ul className="mt-1.5 space-y-1">
                          {Object.entries(row.statusCounts).map(([status, count]) => (
                            <li key={status} className="font-mono text-xs text-slate-500">
                              {status}: {count}
                            </li>
                          ))}
                        </ul>
                        {isExpanded ? (
                          <CrossServiceRead
                            kind="provider"
                            id={row.providerId}
                            canReadTenants={canReadTenants}
                            canRetry={canRetryJobs}
                          />
                        ) : null}
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {posture && posture.state === "ok" ? (
        <Card>
          <h2 className="text-sm font-bold text-ink">{tr("postureTitle", "Multi-authority integration posture")}</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {tr("postureSubtitle", "Live summaries owned by integration-svc, identity-svc, and admin-svc.")}
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-plane-100 p-3 text-xs">
              <div className="font-bold text-ink">{tr("postureLti", "LTI 1.3")}</div>
              <div className="mt-1 text-slate-600">Platforms: {posture.data.lti.platforms} · Deployments: {posture.data.lti.registeredDeployments}/{posture.data.lti.deployments}</div>
              <div className="text-slate-500">Passback: {posture.data.lti.passbackAttempts.posted} posted, {posture.data.lti.passbackAttempts.failed} failed</div>
            </div>
            <div className="rounded-lg border border-plane-100 p-3 text-xs">
              <div className="font-bold text-ink">{tr("postureSsoScim", "SSO & SCIM")}</div>
              <div className="mt-1 text-slate-600">SAML: {posture.data.sso.samlEnabledTenants} · OIDC: {posture.data.sso.oidcEnabledTenants} · Enforced: {posture.data.sso.enforcedTenants}</div>
              <div className="text-slate-500">SCIM tokens: {posture.data.scim.activeTokens} · Unmapped groups: {posture.data.scim.unresolvedGroups}</div>
            </div>
            <div className="rounded-lg border border-plane-100 p-3 text-xs">
              <div className="font-bold text-ink">{tr("postureSisImport", "SIS & CSV Imports")}</div>
              <div className="mt-1 text-slate-600">Jobs: {posture.data.sisImport.totalJobs} · Succeeded: {posture.data.sisImport.succeeded}</div>
              <div className="text-slate-500">With errors/conflicts: {posture.data.sisImport.withErrors}</div>
            </div>
            <div className="rounded-lg border border-plane-100 p-3 text-xs">
              <div className="font-bold text-ink">{tr("postureEdfi", "Ed-Fi / SEDM")}</div>
              <div className="mt-1 text-slate-600">Status: {posture.data.edfiSedm.availability}</div>
              <div className="text-slate-500">Exports: {posture.data.edfiSedm.completedRuns}/{posture.data.edfiSedm.exportRuns}</div>
            </div>
          </div>
        </Card>
      ) : null}

      {canManageProviders ? (
        <Card>
          <h2 className="text-sm font-bold text-ink">{tr("ltiSetupTitle", "Tenant LTI 1.3 setup & dynamic registration")}</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {tr("ltiSetupSubtitle", "Inspect registered LTI platforms, configure manual registrations, or mint a short-lived dynamic registration link for a tenant administrator.")}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              aria-label={tr("ltiTenantIdLabel", "Tenant UUID")}
              placeholder="00000000-0000-0000-0000-000000000000"
              value={ltiTenantId}
              onChange={(e) => setLtiTenantId(e.target.value)}
              className="min-h-[38px] min-w-[280px] rounded-lg border border-plane-200 px-3 font-mono text-xs"
            />
            <button
              type="button"
              disabled={ltiBusy || !ltiTenantId.trim()}
              onClick={() => void loadTenantLti()}
              className="min-h-[38px] rounded-lg border border-plane-200 px-3 text-xs font-bold text-ink disabled:opacity-50"
            >
              {tr("ltiLoadButton", "Load tenant LTI setup")}
            </button>
            <button
              type="button"
              disabled={ltiBusy || !ltiTenantId.trim()}
              onClick={() => void mintDynReg()}
              className="min-h-[38px] rounded-lg bg-aivo-primary px-3 text-xs font-bold text-white disabled:opacity-50"
            >
              {tr("ltiMintDynReg", "Mint dynamic registration link")}
            </button>
          </div>

          {ltiError ? <p role="alert" className="mt-2 text-xs font-bold text-red-700">{ltiError}</p> : null}

          {ltiDynReg ? (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="font-bold">{tr("ltiDynRegCreated", "Short-lived registration link (expires at " + ltiDynReg.expiresAt + "):")}</div>
              <code className="mt-1 block break-all font-mono">{ltiDynReg.registrationUrl}</code>
            </div>
          ) : null}

          {ltiToolConfig ? (
            <details className="mt-3 text-xs text-slate-600">
              <summary className="cursor-pointer font-bold text-ink">{tr("ltiToolConfigLabel", "Tool configuration endpoints")}</summary>
              <pre className="mt-2 overflow-x-auto rounded bg-plane-50 p-2 font-mono text-xs">{JSON.stringify(ltiToolConfig, null, 2)}</pre>
            </details>
          ) : null}

          {ltiPlatforms !== null ? (
            <div className="mt-3 space-y-2">
              <h3 className="text-xs font-bold text-ink">{tr("ltiRegisteredPlatforms", "Registered platforms")} ({ltiPlatforms.length})</h3>
              {ltiPlatforms.length === 0 ? (
                <p className="text-xs text-slate-500">{tr("ltiNoPlatforms", "No LTI 1.3 platforms registered for this tenant.")}</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {ltiPlatforms.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-plane-100 px-3 py-2">
                      <div>
                        <span className="font-bold text-ink">{p.label || p.issuer}</span>
                        <span className="ml-2 font-mono text-slate-500">{p.clientId}</span>
                      </div>
                      <button
                        type="button"
                        disabled={ltiBusy}
                        onClick={() => void removeLtiPlatform(p.id)}
                        className="text-xs font-bold text-red-700 hover:underline disabled:opacity-50"
                      >
                        {tr("ltiRemove", "Remove")}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-3 grid gap-2 border-t border-plane-100 pt-3 sm:grid-cols-2">
                <input aria-label="LTI Issuer" placeholder="https://canvas.instructure.com" value={ltiForm.issuer} onChange={(e) => setLtiForm((f) => ({ ...f, issuer: e.target.value }))} className="min-h-[36px] rounded border border-plane-200 px-2 text-xs" />
                <input aria-label="LTI Client ID" placeholder="client_id" value={ltiForm.clientId} onChange={(e) => setLtiForm((f) => ({ ...f, clientId: e.target.value }))} className="min-h-[36px] rounded border border-plane-200 px-2 text-xs" />
                <input aria-label="LTI JWKS URL" placeholder="https://lms.example/jwks" value={ltiForm.jwksUrl} onChange={(e) => setLtiForm((f) => ({ ...f, jwksUrl: e.target.value }))} className="min-h-[36px] rounded border border-plane-200 px-2 text-xs" />
                <input aria-label="LTI Auth Token URL" placeholder="https://lms.example/oauth2/token" value={ltiForm.authTokenUrl} onChange={(e) => setLtiForm((f) => ({ ...f, authTokenUrl: e.target.value }))} className="min-h-[36px] rounded border border-plane-200 px-2 text-xs" />
                <input aria-label="LTI Auth Login URL" placeholder="https://lms.example/oidc/auth" value={ltiForm.authLoginUrl} onChange={(e) => setLtiForm((f) => ({ ...f, authLoginUrl: e.target.value }))} className="min-h-[36px] rounded border border-plane-200 px-2 text-xs" />
                <input aria-label="LTI Deployment ID" placeholder="Deployment ID (optional)" value={ltiForm.deploymentId} onChange={(e) => setLtiForm((f) => ({ ...f, deploymentId: e.target.value }))} className="min-h-[36px] rounded border border-plane-200 px-2 text-xs" />
              </div>
              <button
                type="button"
                disabled={ltiBusy || !ltiForm.issuer || !ltiForm.clientId || !ltiForm.jwksUrl || !ltiForm.authTokenUrl || !ltiForm.authLoginUrl}
                onClick={() => void registerLti()}
                className="mt-2 min-h-[36px] rounded-lg border border-plane-200 px-3 text-xs font-bold text-ink disabled:opacity-50"
              >
                {tr("ltiRegisterButton", "Register LTI platform")}
              </button>
            </div>
          ) : null}
        </Card>
      ) : null}

      <p className="text-xs text-slate-500">
        {t("footer")}
      </p>
    </div>
  );
}
