"use client";

import { useEffect, useMemo, useState } from "react";
import { CrossServiceRead } from "@/components/platform-admin-b/CrossServiceRead";
import { useTranslations } from "next-intl";
import { Badge, Card } from "@/components/primitives";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { MutationReceiptPanel } from "@/components/ui/OperationReceipt";
import type { MutationReceipt } from "@/lib/platform-api/mutation-receipt";
import {
  LIFECYCLE_META,
  getProvider,
  listProviders,
  patchProvider,
  preflightProvider,
  publishProvider,
  rollbackProvider,
  testProvider,
  transitionProvider,
  type ProviderPreflight,
  type ProviderRow,
  type ProviderVersionSummary,
  type TestReceipt,
} from "../providers-api";

/**
 * D01 — provider editor: capability table (code-supports vs enabled-here),
 * origins allowlist, WRITE-ONLY secret references, availability, durable
 * test receipts (redacted diagnostics + correlation ID), preflight impact
 * review, active snapshot comparison, and rollback. Every save carries the row
 * version — a 409 refreshes server facts while preserving the edited draft.
 */
export function ProviderEditor({ providerId, operator }: { providerId: string; operator: Operator }) {
  const t = useTranslations("platformB.providerDetail");
  const copy = useTranslations("platformMutations");
  const tr = (key: string, fallback: string, values?: Record<string, string | number>) =>
    t.has(key) ? t(key, values) : fallback;
  const stepUp = useStepUp(operator);
  const [mutationReceipt, setMutationReceipt] = useState<{ value: MutationReceipt | null } | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [provider, setProvider] = useState<ProviderRow | null>(null);
  const [receipts, setReceipts] = useState<TestReceipt[]>([]);
  const [versions, setVersions] = useState<ProviderVersionSummary[]>([]);
  const [preflight, setPreflight] = useState<ProviderPreflight | null>(null);
  const [preflightBusy, setPreflightBusy] = useState(false);
  const [familyCapabilities, setFamilyCapabilities] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [staticModeNote, setStaticModeNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [publishReason, setPublishReason] = useState("");
  const [publishReference, setPublishReference] = useState("");
  const [rollbackTargetVersion, setRollbackTargetVersion] = useState<string>("");
  const [rollbackReason, setRollbackReason] = useState("");
  const [publishImpact, setPublishImpact] = useState<{
    affectedConnections: number;
    scopeDelta: { added: string[]; removed: string[] };
  } | null>(null);

  const [draft, setDraft] = useState<{
    displayName: string;
    capabilities: string[];
    approvedOrigins: string;
    secretRefs: string;
    availabilityMode: "all" | "selected";
    tenantIds: string;
  } | null>(null);

  async function load(opts?: { preserveDraft?: boolean }) {
    const detail = await getProvider(providerId);
    if (detail.status !== "success" || !detail.data.provider) {
      if (detail.status === "error" && detail.httpStatus === 404) {
        setNotFound(true);
        return;
      }
      setError(t("readFailure"));
      return;
    }
    const p = detail.data.provider;
    setProvider(p);
    setReceipts(detail.data.receipts);
    const versionList = detail.data.versions ?? [];
    setVersions(versionList);
    if (!rollbackTargetVersion && versionList.length > 0) {
      const prior = versionList.find((v) => v.version !== p.publishedVersion) ?? versionList[0];
      if (prior) setRollbackTargetVersion(String(prior.version));
    }
    if (!opts?.preserveDraft) {
      setDraft({
        displayName: p.displayName,
        capabilities: p.capabilities,
        approvedOrigins: p.approvedOrigins.join("\n"),
        secretRefs: "",
        availabilityMode: p.availability?.mode ?? "all",
        tenantIds: (p.availability?.tenantIds ?? []).join("\n"),
      });
    }
    // The adapter family's implemented set comes from the built-in row of
    // the same family — the code-registry truth.
    const all = await listProviders();
    if (all.status === "success") {
      const builtin = all.data.find((r) => r.builtin && r.adapterFamily === p.adapterFamily);
      setFamilyCapabilities(builtin?.capabilities ?? p.capabilities);
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerId]);

  const latestReceipt = receipts[0] ?? null;

  const canPublish = useMemo(
    () => provider && ["VALIDATED", "PAUSED", "PUBLISHED"].includes(provider.lifecycle),
    [provider],
  );

  if (notFound) return <Card><p className="py-6 text-center text-sm font-bold text-ink">{t("notFound")}</p></Card>;
  if (error && !provider) return <ReadFailure reason={error} onRetry={() => void load()} />;
  if (!provider || !draft) {
    return <Card><p className="py-6 text-center text-sm text-slate-500">{t("loading")}</p></Card>;
  }
  const meta = LIFECYCLE_META[provider.lifecycle];

  async function refreshPreflight() {
    if (!provider || preflightBusy) return;
    setPreflightBusy(true);
    const res = await preflightProvider(provider.id);
    setPreflightBusy(false);
    if (res.status === "success") {
      setPreflight(res.data);
    }
  }

  async function save() {
    if (!provider || !draft) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await patchProvider(provider.id, {
      version: provider.version,
      displayName: draft.displayName,
      capabilities: draft.capabilities,
      approvedOrigins: draft.approvedOrigins.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      ...(draft.secretRefs.trim() ? { secretRefs: draft.secretRefs.split(/\r?\n/).map((s) => s.trim()).filter(Boolean) } : {}),
      availability: {
        mode: draft.availabilityMode,
        tenantIds: draft.tenantIds.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      },
    });
    setBusy(false);
    if (result.status === "success") {
      setNotice(t("saved"));
      await load();
    } else if (result.status === "error" && (result.httpStatus === 409 || result.code === "version_conflict")) {
      await load({ preserveDraft: true });
      setError(tr("versionConflict", "Someone saved a newer revision while you were editing. Server facts were refreshed and your local draft was kept."));
    } else {
      setError(t("saveFailed"));
    }
  }

  async function runTest() {
    if (!provider) return;
    setBusy(true);
    setError(null);
    const result = await testProvider(provider.id);
    setBusy(false);
    if (result.status === "success") {
      setNotice(result.data.receipt.outcome === "passed" ? t("testPassed") : null);
      if (result.data.mode === "static" || result.data.connectivityProbed === false) {
        setStaticModeNote(true);
      }
      await load();
    } else {
      setError(t("testStartFailed"));
    }
  }

  async function publish() {
    if (!provider || busy) return;
    const idempotencyKey = crypto.randomUUID();
    setBusy(true);
    setError(null);
    setNotice(null);
    setMutationReceipt(null);
    setPublishError(null);
    setPublishImpact(null);
    let failure: string | undefined;
    const note = {
      ...(publishReason.trim() ? { reason: publishReason.trim() } : {}),
      ...(publishReference.trim() ? { reference: publishReference.trim() } : {}),
    };
    const outcome = await stepUp.run("integration.provider.publish", t("publish"), async (token) => {
      const result = await publishProvider(
        provider.id,
        token,
        idempotencyKey,
        Object.keys(note).length > 0 ? note : undefined,
      );
      if (result.status === "success") {
        setMutationReceipt({ value: result.data.receipt });
        setPublishImpact({ affectedConnections: result.data.affectedConnections, scopeDelta: result.data.scopeDelta });
      } else if (result.status === "error" && result.code === "not_validated") {
        failure = copy("errors.not_validated");
      }
      return result;
    });
    setBusy(false);
    if (outcome.status === "succeeded") {
      setPublishReason("");
      setPublishReference("");
      await load();
      await refreshPreflight();
    } else if (outcome.status === "failed") {
      setPublishError(failure ?? outcome.message);
    }
  }

  async function runRollback() {
    const targetVersion = Number(rollbackTargetVersion);
    if (!provider || busy || !Number.isInteger(targetVersion) || targetVersion < 1) return;
    const idempotencyKey = crypto.randomUUID();
    setBusy(true);
    setError(null);
    setNotice(null);
    setMutationReceipt(null);
    setPublishError(null);
    const note = {
      targetVersion,
      ...(rollbackReason.trim() ? { reason: rollbackReason.trim() } : {}),
      ...(publishReference.trim() ? { reference: publishReference.trim() } : {}),
    };
    const outcome = await stepUp.run("integration.provider.publish", tr("rollback", "Rollback"), async (token) => {
      const result = await rollbackProvider(provider.id, note, token, idempotencyKey);
      if (result.status === "success") {
        setMutationReceipt({ value: result.data.receipt });
      }
      return result;
    });
    setBusy(false);
    if (outcome.status === "succeeded") {
      setNotice(tr("rolledBack", `Rolled back active snapshot to v${targetVersion}.`, { version: targetVersion }));
      setRollbackReason("");
      await load();
    } else if (outcome.status === "failed") {
      setError(outcome.message);
    }
  }

  async function transition(action: "pause" | "resume" | "retire") {
    if (!provider) return;
    setBusy(true);
    const result = await transitionProvider(provider.id, action);
    setBusy(false);
    if (result.status === "success") await load();
    else setError(t("transitionRefused"));
  }

  return (
    <div className="space-y-4">
      {stepUp.node}
      {mutationReceipt ? <MutationReceiptPanel receipt={mutationReceipt.value} /> : null}
      {publishError ? <p role="alert" className="text-sm text-internal">{publishError}</p> : null}
      <CrossServiceRead kind="provider" id={providerId} />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">{provider.displayName}</h2>
            <p className="font-mono text-xs text-slate-500">
              {provider.canonicalId} · {t("adapterFamily", { family: provider.adapterFamily })} · v{provider.version}
              {provider.authType ? ` · ${provider.authType}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={meta.tone}>
              {t(`lifecycle.${meta.label}`)}
            </Badge>
            <Badge tone={provider.draftValidated ? "ok" : "neutral"}>
              {provider.draftValidated
                ? tr("draftValidatedYes", "Definition validated")
                : tr("draftValidatedNo", "Draft unvalidated")}
            </Badge>
            {provider.publishedVersion != null ? (
              <Badge tone="ok">
                {tr("activeVersionBadge", `Published v${provider.publishedVersion}`, { version: provider.publishedVersion })}
              </Badge>
            ) : null}
            {provider.draftHasUnpublishedChanges ? (
              <Badge tone="neutral">
                {tr("unpublishedChanges", "Draft ahead of published snapshot")}
              </Badge>
            ) : null}
          </div>
        </div>

        <p className="mt-2 text-xs text-slate-500">
          {tr(
            "policyEffectNote",
            "Publishing rolls the validated snapshot to tenant connections. Pausing stops new enrollments and scheduled syncs; retiring locks the definition permanently.",
          )}
        </p>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input
            aria-label={tr("publishReasonLabel", "Change reason (optional)")}
            placeholder={tr("publishReasonPlaceholder", "Reason for publish or change")}
            value={publishReason}
            onChange={(e) => setPublishReason(e.target.value)}
            className="min-h-[36px] rounded-lg border border-plane-200 px-3 text-xs"
          />
          <input
            aria-label={tr("publishReferenceLabel", "Change reference (optional)")}
            placeholder={tr("publishReferencePlaceholder", "Ticket or RFC reference")}
            value={publishReference}
            onChange={(e) => setPublishReference(e.target.value)}
            className="min-h-[36px] rounded-lg border border-plane-200 px-3 text-xs"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void runTest()} className="min-h-[40px] rounded-lg border border-plane-200 px-4 text-sm font-bold text-ink disabled:opacity-50">
            {t("runTest")}
          </button>
          <button type="button" disabled={busy || preflightBusy} onClick={() => void refreshPreflight()} className="min-h-[40px] rounded-lg border border-plane-200 px-4 text-sm font-bold text-ink disabled:opacity-50">
            {preflightBusy ? tr("checkingPreflight", "Checking impact…") : tr("checkPreflight", "Preview publish impact")}
          </button>
          <button type="button" disabled={busy || !canPublish} onClick={() => void publish()} className="min-h-[40px] rounded-lg bg-aivo-primary px-4 text-sm font-bold text-white disabled:opacity-50">
            {t("publish")}
          </button>
          {provider.lifecycle === "PUBLISHED" && (
            <button type="button" disabled={busy} onClick={() => void transition("pause")} className="min-h-[40px] rounded-lg border border-plane-200 px-4 text-sm font-bold text-ink disabled:opacity-50">
              {t("pause")}
            </button>
          )}
          {provider.lifecycle === "PAUSED" && (
            <button type="button" disabled={busy} onClick={() => void transition("resume")} className="min-h-[40px] rounded-lg border border-plane-200 px-4 text-sm font-bold text-ink disabled:opacity-50">
              {t("resume")}
            </button>
          )}
          {provider.lifecycle !== "RETIRED" && !provider.builtin && (
            <button type="button" disabled={busy} onClick={() => void transition("retire")} className="min-h-[40px] rounded-lg border border-red-200 px-4 text-sm font-bold text-red-700 disabled:opacity-50">
              {t("retire")}
            </button>
          )}
        </div>
        {staticModeNote && (
          <p className="mt-2 text-xs text-slate-600">
            {tr(
              "staticTestNotice",
              "Static validation check: verifies definition shape and adapter capabilities only without probing external vendor endpoints.",
            )}
          </p>
        )}
        {notice && <p role="status" className="mt-2 text-xs font-bold text-emerald-700">{notice}</p>}
        {error && <p role="alert" className="mt-2 text-xs font-bold text-red-700">{error}</p>}
      </Card>

      {preflight && (
        <Card>
          <h3 className="text-sm font-bold text-ink">{tr("preflightTitle", "Publish preflight impact")}</h3>
          <p className="mt-1 text-xs text-slate-600">
            {tr(
              "preflightSummary",
              `Draft v${preflight.currentVersion} → ${preflight.affectedConnections} connection(s) affected, ${preflight.pendingSyncJobs} pending sync job(s).`,
              {
                version: preflight.currentVersion,
                connections: preflight.affectedConnections,
                pendingJobs: preflight.pendingSyncJobs,
              },
            )}
          </p>
          {preflight.reauthorizationRequired ? (
            <p role="status" className="mt-2 text-xs font-bold text-amber-800">
              {tr("reauthorizationWarning", "Added OAuth scopes will require district admins to reauthorize active connections.")}
            </p>
          ) : null}
          <ul className="mt-2 space-y-1 font-mono text-xs text-slate-500">
            {(preflight.scopeDelta?.added ?? []).map((s) => <li key={`ps-a-${s}`}>scope + {s}</li>)}
            {(preflight.scopeDelta?.removed ?? []).map((s) => <li key={`ps-r-${s}`}>scope − {s}</li>)}
            {(preflight.capabilityDelta?.added ?? []).map((c) => <li key={`pc-a-${c}`}>capability + {c}</li>)}
            {(preflight.capabilityDelta?.removed ?? []).map((c) => <li key={`pc-r-${c}`}>capability − {c}</li>)}
            {(preflight.originsDelta?.added ?? []).map((o) => <li key={`po-a-${o}`}>origin + {o}</li>)}
            {(preflight.originsDelta?.removed ?? []).map((o) => <li key={`po-r-${o}`}>origin − {o}</li>)}
          </ul>
        </Card>
      )}

      {provider.activeSnapshot && (
        <Card>
          <h3 className="text-sm font-bold text-ink">
            {tr("activeSnapshotTitle", `Published snapshot v${provider.activeSnapshot.version}`, { version: provider.activeSnapshot.version })}
          </h3>
          <dl className="mt-2 grid gap-2 text-xs text-slate-600 sm:grid-cols-3">
            <div>
              <dt className="font-bold">{t("capabilities")}</dt>
              <dd className="font-mono">{provider.activeSnapshot.capabilities.join(", ") || "—"}</dd>
            </div>
            <div>
              <dt className="font-bold">{t("approvedOrigins")}</dt>
              <dd className="font-mono">{provider.activeSnapshot.approvedOrigins.join(", ") || "—"}</dd>
            </div>
            <div>
              <dt className="font-bold">{t("availability")}</dt>
              <dd>{provider.activeSnapshot.availability?.mode === "selected" ? t("selectedDistricts") : t("allDistricts")}</dd>
            </div>
          </dl>
        </Card>
      )}

      {publishImpact && (
        <Card>
          <h3 className="text-sm font-bold text-ink">{t("publishedImpact")}</h3>
          <p className="mt-1 text-xs text-slate-600">
            {t("publishImpact", { count: publishImpact.affectedConnections })}
          </p>
          <ul className="mt-2 space-y-1 font-mono text-xs text-slate-500">
            {publishImpact.scopeDelta.added.map((s) => (
              <li key={`a-${s}`}>+ {s}</li>
            ))}
            {publishImpact.scopeDelta.removed.map((s) => (
              <li key={`r-${s}`}>− {s}</li>
            ))}
            {publishImpact.scopeDelta.added.length + publishImpact.scopeDelta.removed.length === 0 && (
              <li>{t("noScopeChanges")}</li>
            )}
          </ul>
        </Card>
      )}

      <Card>
        <h3 className="text-sm font-bold text-ink">{t("capabilities")}</h3>
        <p className="mt-1 text-xs text-slate-500">
          {t("capabilitiesHelp")}
        </p>
        <table className="mt-2 w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-slate-500">
              <th className="py-2 font-bold">{t("capability")}</th>
              <th className="py-2 font-bold">{t("codeSupports")}</th>
              <th className="py-2 font-bold">{t("enabledHere")}</th>
            </tr>
          </thead>
          <tbody>
            {familyCapabilities.map((cap) => (
              <tr key={cap} className="border-t border-plane-100">
                <td className="py-2 font-mono text-xs text-ink">{cap}</td>
                <td className="py-2 text-emerald-700">{t("implemented")}</td>
                <td className="py-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-ink">
                    <input
                      type="checkbox"
                      checked={draft.capabilities.includes(cap)}
                      onChange={(e) =>
                        setDraft((d) =>
                          d && {
                            ...d,
                            capabilities: e.target.checked
                              ? [...d.capabilities, cap]
                              : d.capabilities.filter((c) => c !== cap),
                          },
                        )
                      }
                    />
                    {t("enabled")}
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card>
        <h3 className="text-sm font-bold text-ink">{t("configuration")}</h3>
        <div className="mt-2 grid gap-3">
          <label className="block">
            <span className="text-xs font-bold text-slate-500">{t("displayName")}</span>
            <input
              value={draft.displayName}
              onChange={(e) => setDraft((d) => d && { ...d, displayName: e.target.value })}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-plane-200 px-3 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-500">{t("approvedOrigins")}</span>
            <textarea
              rows={3}
              value={draft.approvedOrigins}
              onChange={(e) => setDraft((d) => d && { ...d, approvedOrigins: e.target.value })}
              className="mt-1 w-full rounded-lg border border-plane-200 px-3 py-2 font-mono text-xs"
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-500">
              {t("secretReferences")}
              {provider.secretRefsPresent ? (
                <span className="ml-2 font-normal text-emerald-700">
                  ({tr("secretRefsConfiguredCount", `${provider.secretRefsCount ?? 1} configured`, { count: provider.secretRefsCount ?? 1 })})
                </span>
              ) : null}
            </span>
            <textarea
              rows={2}
              value={draft.secretRefs}
              onChange={(e) => setDraft((d) => d && { ...d, secretRefs: e.target.value })}
              className="mt-1 w-full rounded-lg border border-plane-200 px-3 py-2 font-mono text-xs"
            />
            <span className="mt-1 block text-xs text-slate-500">{t("secretReferencesHelp")}</span>
          </label>
          <div>
            <span className="text-xs font-bold text-slate-500">{t("availability")}</span>
            <div className="mt-1 flex gap-3">
              {(["all", "selected"] as const).map((mode) => (
                <label key={mode} className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                  <input
                    type="radio"
                    checked={draft.availabilityMode === mode}
                    onChange={() => setDraft((d) => d && { ...d, availabilityMode: mode })}
                  />
                  {mode === "all" ? t("allDistricts") : t("selectedDistricts")}
                </label>
              ))}
            </div>
            {draft.availabilityMode === "selected" && (
              <textarea
                rows={2}
                aria-label={t("tenantIds")}
                placeholder={t("tenantIdsPlaceholder")}
                value={draft.tenantIds}
                onChange={(e) => setDraft((d) => d && { ...d, tenantIds: e.target.value })}
                className="mt-2 w-full rounded-lg border border-plane-200 px-3 py-2 font-mono text-xs"
              />
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void save()}
          className="mt-3 min-h-[40px] rounded-lg bg-aivo-primary px-4 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? t("saving") : t("saveVersion", { from: provider.version, to: provider.version + 1 })}
        </button>
      </Card>

      {versions.length > 0 && provider.lifecycle !== "RETIRED" && (
        <Card>
          <h3 className="text-sm font-bold text-ink">{tr("rollbackTitle", "Version history & rollback")}</h3>
          <p className="mt-1 text-xs text-slate-500">
            {tr("rollbackHelp", "Restore a previously published snapshot cleanly. Secret references remain untouched.")}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              aria-label={tr("rollbackTargetLabel", "Target snapshot version")}
              value={rollbackTargetVersion}
              onChange={(e) => setRollbackTargetVersion(e.target.value)}
              className="min-h-[40px] rounded-lg border border-plane-200 px-3 text-xs"
            >
              {versions.map((v) => (
                <option key={v.id} value={String(v.version)}>
                  v{v.version} ({v.capabilities.length} caps)
                </option>
              ))}
            </select>
            <input
              aria-label={tr("rollbackReasonLabel", "Rollback reason")}
              placeholder={tr("rollbackReasonPlaceholder", "Reason for rollback")}
              value={rollbackReason}
              onChange={(e) => setRollbackReason(e.target.value)}
              className="min-h-[40px] flex-1 rounded-lg border border-plane-200 px-3 text-xs"
            />
            <button
              type="button"
              disabled={busy || !rollbackTargetVersion}
              onClick={() => void runRollback()}
              className="min-h-[40px] rounded-lg border border-plane-200 px-4 text-sm font-bold text-ink disabled:opacity-50"
            >
              {tr("rollback", "Roll back snapshot")}
            </button>
          </div>
        </Card>
      )}

      <Card>
        <h3 className="text-sm font-bold text-ink">{t("testReceipts")}</h3>
        {latestReceipt === null ? (
          <p className="mt-1 text-xs text-slate-500">{t("noTestRun")}</p>
        ) : (
          <div className="mt-2 space-y-3">
            {receipts.map((receipt) => (
              <div key={receipt.id} className="rounded-lg border border-plane-100 p-3">
                <p className="text-xs font-bold text-ink">
                  {receipt.outcome === "passed" ? t("passed") : t("failed")} · v{receipt.version} ·{" "}
                  <span className="font-mono text-xs text-slate-500">{t("correlationReference", { id: receipt.correlationId.slice(0, 8) })}</span>
                </p>
                <ul className="mt-1 space-y-0.5">
                  {receipt.checks.map((check) => (
                    <li key={check.key} className="text-xs text-slate-600">
                      {check.ok ? "✓" : "⚠"} <span className="font-mono">{check.key}</span> — {check.detail}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
