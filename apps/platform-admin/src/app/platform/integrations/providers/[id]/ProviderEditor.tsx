"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge, Card } from "@/components/primitives";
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
export function ProviderEditor({ providerId }: { providerId: string }) {
  const [provider, setProvider] = useState<ProviderRow | null>(null);
  const [receipts, setReceipts] = useState<TestReceipt[]>([]);
  const [familyCapabilities, setFamilyCapabilities] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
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
      setError("The provider couldn't be read.");
      return;
    }
    const p = detail.data.provider;
    setProvider(p);
    setReceipts(detail.data.receipts);
    setDraft({
      displayName: p.displayName,
      capabilities: p.capabilities,
      approvedOrigins: p.approvedOrigins.join("\n"),
      secretRefs: p.secretRefs.join("\n"),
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

  if (error) {
    return <Card><p className="py-6 text-center text-sm font-bold text-ink">◌ {error}</p></Card>;
  }
  if (!provider || !draft) {
    return <Card><p className="py-6 text-center text-sm text-slate-400">Loading…</p></Card>;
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
      secretRefs: draft.secretRefs.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      availability: {
        mode: draft.availabilityMode,
        tenantIds: draft.tenantIds.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      },
    });
    setBusy(false);
    if (result.status === "success") {
      setNotice("Saved. Run the test to validate this version.");
      await load();
    } else {
      setError(result.status === "error" ? result.error : "The save didn't go through — nothing changed.");
    }
  }

  async function runTest() {
    if (!provider) return;
    setBusy(true);
    setError(null);
    const result = await testProvider(provider.id);
    setBusy(false);
    if (result.status === "success") {
      setNotice(result.data.receipt.outcome === "passed" ? "Test passed — this version is validated." : null);
      await load();
    } else {
      setError("The test run couldn't start.");
    }
  }

  async function publish() {
    if (!provider) return;
    setBusy(true);
    setError(null);
    const result = await publishProvider(provider.id);
    setBusy(false);
    if (result.status === "success") {
      setPublishImpact({ affectedConnections: result.data.affectedConnections, scopeDelta: result.data.scopeDelta });
      await load();
    } else {
      setError(result.status === "error" ? result.error : "Publish was refused.");
    }
  }

  async function transition(action: "pause" | "resume" | "retire") {
    if (!provider) return;
    setBusy(true);
    const result = await transitionProvider(provider.id, action);
    setBusy(false);
    if (result.status === "success") await load();
    else setError(`The ${action} was refused.`);
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-bold text-ink">{provider.displayName}</h2>
            <p className="font-mono text-[12px] text-slate-500">
              {provider.canonicalId} · adapter {provider.adapterFamily} · v{provider.version}
            </p>
          </div>
          <Badge tone={meta.tone}>
            <span aria-hidden>{meta.glyph}</span> {meta.label}
          </Badge>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void runTest()} className="min-h-[40px] rounded-lg border border-plane-200 px-4 text-[13px] font-bold text-ink disabled:opacity-50">
            Run test
          </button>
          <button type="button" disabled={busy || !canPublish} onClick={() => void publish()} className="min-h-[40px] rounded-lg bg-aivo-primary px-4 text-[13px] font-bold text-white disabled:opacity-50">
            Publish
          </button>
          {provider.lifecycle === "PUBLISHED" && (
            <button type="button" disabled={busy} onClick={() => void transition("pause")} className="min-h-[40px] rounded-lg border border-plane-200 px-4 text-[13px] font-bold text-ink disabled:opacity-50">
              Pause
            </button>
          )}
          {provider.lifecycle === "PAUSED" && (
            <button type="button" disabled={busy} onClick={() => void transition("resume")} className="min-h-[40px] rounded-lg border border-plane-200 px-4 text-[13px] font-bold text-ink disabled:opacity-50">
              Resume
            </button>
          )}
          {provider.lifecycle !== "RETIRED" && !provider.builtin && (
            <button type="button" disabled={busy} onClick={() => void transition("retire")} className="min-h-[40px] rounded-lg border border-red-200 px-4 text-[13px] font-bold text-red-700 disabled:opacity-50">
              Retire
            </button>
          )}
        </div>
        {notice && <p role="status" className="mt-2 text-[12px] font-bold text-emerald-700">{notice}</p>}
        {error && <p role="alert" className="mt-2 text-[12px] font-bold text-red-700">{error}</p>}
      </Card>

      {publishImpact && (
        <Card>
          <h3 className="text-[14px] font-bold text-ink">Published — rollout impact</h3>
          <p className="mt-1 text-[12.5px] text-slate-600">
            {publishImpact.affectedConnections} existing connection(s) reference this canonical ID and pick up the
            new published version on their next sync. Districts re-consent only when scopes grow.
          </p>
          <ul className="mt-2 space-y-1 font-mono text-[11.5px] text-slate-500">
            {publishImpact.scopeDelta.added.map((s) => (
              <li key={`a-${s}`}>+ {s}</li>
            ))}
            {publishImpact.scopeDelta.removed.map((s) => (
              <li key={`r-${s}`}>− {s}</li>
            ))}
            {publishImpact.scopeDelta.added.length + publishImpact.scopeDelta.removed.length === 0 && (
              <li>no scope changes</li>
            )}
          </ul>
        </Card>
      )}

      <Card>
        <h3 className="text-[14px] font-bold text-ink">Capabilities</h3>
        <p className="mt-1 text-[12px] text-slate-500">
          Code-supports comes from the installed adapter; only a subset can be enabled here, and districts still
          grant access on their side. Write-back stays separate from read.
        </p>
        <table className="mt-2 w-full text-left text-[13px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-slate-400">
              <th className="py-2 font-bold">Capability</th>
              <th className="py-2 font-bold">Code supports</th>
              <th className="py-2 font-bold">Enabled here</th>
            </tr>
          </thead>
          <tbody>
            {familyCapabilities.map((cap) => (
              <tr key={cap} className="border-t border-plane-100">
                <td className="py-2 font-mono text-[12px] text-ink">{cap}</td>
                <td className="py-2 text-emerald-700">✓ implemented</td>
                <td className="py-2">
                  <label className="inline-flex items-center gap-2 text-[12px] font-bold text-ink">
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
                    enabled
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card>
        <h3 className="text-[14px] font-bold text-ink">Configuration</h3>
        <div className="mt-2 grid gap-3">
          <label className="block">
            <span className="text-[12px] font-bold text-slate-500">Display name</span>
            <input
              value={draft.displayName}
              onChange={(e) => setDraft((d) => d && { ...d, displayName: e.target.value })}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-plane-200 px-3 text-[13px]"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-bold text-slate-500">Approved https origins (one per line)</span>
            <textarea
              rows={3}
              value={draft.approvedOrigins}
              onChange={(e) => setDraft((d) => d && { ...d, approvedOrigins: e.target.value })}
              className="mt-1 w-full rounded-lg border border-plane-200 px-3 py-2 font-mono text-[12px]"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-bold text-slate-500">Secret references (names only — values live in the secret store and are never shown back)</span>
            <textarea
              rows={2}
              value={draft.secretRefs}
              onChange={(e) => setDraft((d) => d && { ...d, secretRefs: e.target.value })}
              className="mt-1 w-full rounded-lg border border-plane-200 px-3 py-2 font-mono text-[12px]"
            />
          </label>
          <div>
            <span className="text-[12px] font-bold text-slate-500">Availability</span>
            <div className="mt-1 flex gap-3">
              {(["all", "selected"] as const).map((mode) => (
                <label key={mode} className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-ink">
                  <input
                    type="radio"
                    checked={draft.availabilityMode === mode}
                    onChange={() => setDraft((d) => d && { ...d, availabilityMode: mode })}
                  />
                  {mode === "all" ? "All districts" : "Selected districts"}
                </label>
              ))}
            </div>
            {draft.availabilityMode === "selected" && (
              <textarea
                rows={2}
                aria-label="Tenant IDs (one per line)"
                placeholder="tenant id per line"
                value={draft.tenantIds}
                onChange={(e) => setDraft((d) => d && { ...d, tenantIds: e.target.value })}
                className="mt-2 w-full rounded-lg border border-plane-200 px-3 py-2 font-mono text-[12px]"
              />
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void save()}
          className="mt-3 min-h-[40px] rounded-lg bg-aivo-primary px-4 text-[13px] font-bold text-white disabled:opacity-50"
        >
          {busy ? "Saving…" : `Save (v${provider.version} → v${provider.version + 1})`}
        </button>
      </Card>

      <Card>
        <h3 className="text-[14px] font-bold text-ink">Test receipts</h3>
        {latestReceipt === null ? (
          <p className="mt-1 text-[12.5px] text-slate-500">No test has run yet — publish requires a passing test.</p>
        ) : (
          <div className="mt-2 space-y-3">
            {receipts.map((receipt) => (
              <div key={receipt.id} className="rounded-lg border border-plane-100 p-3">
                <p className="text-[12.5px] font-bold text-ink">
                  {receipt.outcome === "passed" ? "✓ Passed" : "⚠ Failed"} · v{receipt.version} ·{" "}
                  <span className="font-mono text-[11px] text-slate-400">corr {receipt.correlationId.slice(0, 8)}</span>
                </p>
                <ul className="mt-1 space-y-0.5">
                  {receipt.checks.map((check) => (
                    <li key={check.key} className="text-[12px] text-slate-600">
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
