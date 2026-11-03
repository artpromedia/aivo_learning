"use client";

import { useEffect, useMemo, useState } from "react";
import { CrossServiceRead } from "@/components/platform-admin-b/CrossServiceRead";
import { useTranslations } from "next-intl";
import { Badge, Card } from "@/components/primitives";
import { ReadFailure } from "@/components/platform-admin-b/CrossServiceRead";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { MutationReceiptPanel } from "@/components/ui/OperationReceipt";
import type { MutationReceipt } from "@/lib/platform-api/mutation-receipt";
import {
  LIFECYCLE_META,
  getProvider,
  listProviders,
  patchProvider,
  publishProvider,
  testProvider,
  transitionProvider,
  type ProviderRow,
  type TestReceipt,
} from "../providers-api";

/**
 * D01 — provider editor: capability table (code-supports vs enabled-here),
 * origins allowlist, WRITE-ONLY secret references, availability, durable
 * test receipts (redacted diagnostics + correlation ID) and the publish
 * impact review ({affectedConnections, scopeDelta}). Every save carries the
 * row version — a stale edit is a 409 the operator sees, not a silent
 * overwrite.
 */
export function ProviderEditor({ providerId, operator }: { providerId: string; operator: Operator }) {
  const t = useTranslations("platformB.providerDetail");
  const copy = useTranslations("platformMutations");
  const stepUp = useStepUp(operator);
  const [mutationReceipt, setMutationReceipt] = useState<{ value: MutationReceipt | null } | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [provider, setProvider] = useState<ProviderRow | null>(null);
  const [receipts, setReceipts] = useState<TestReceipt[]>([]);
  const [familyCapabilities, setFamilyCapabilities] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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

  async function load() {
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
    setDraft({
      displayName: p.displayName,
      capabilities: p.capabilities,
      approvedOrigins: p.approvedOrigins.join("\n"),
      secretRefs: "",
      availabilityMode: p.availability?.mode ?? "all",
      tenantIds: (p.availability?.tenantIds ?? []).join("\n"),
    });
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
  if (error) return <ReadFailure reason={error} onRetry={() => void load()} />;
  if (!provider || !draft) {
    return <Card><p className="py-6 text-center text-sm text-slate-500">{t("loading")}</p></Card>;
  }
  const meta = LIFECYCLE_META[provider.lifecycle];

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
    const outcome = await stepUp.run("integration.provider.publish", t("publish"), async (token) => {
      const result = await publishProvider(provider.id, token, idempotencyKey);
      if (result.status === "success") {
        setMutationReceipt({ value: result.data.receipt });
        setPublishImpact({ affectedConnections: result.data.affectedConnections, scopeDelta: result.data.scopeDelta });
      } else if (result.status === "error" && result.code === "not_validated") failure = copy("errors.not_validated");
      return result;
    });
    setBusy(false);
    if (outcome.status === "succeeded") {
      await load();
    } else if (outcome.status === "failed") {
      setPublishError(failure ?? outcome.message);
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
            </p>
          </div>
          <Badge tone={meta.tone}>
            {t(`lifecycle.${meta.label}`)}
          </Badge>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void runTest()} className="min-h-[40px] rounded-lg border border-plane-200 px-4 text-sm font-bold text-ink disabled:opacity-50">
            {t("runTest")}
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
        {notice && <p role="status" className="mt-2 text-xs font-bold text-emerald-700">{notice}</p>}
        {error && <p role="alert" className="mt-2 text-xs font-bold text-red-700">{error}</p>}
      </Card>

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
            <span className="text-xs font-bold text-slate-500">{t("secretReferences")}</span>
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
