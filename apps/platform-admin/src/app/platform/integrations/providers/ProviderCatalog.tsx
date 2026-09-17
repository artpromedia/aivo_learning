"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Badge, Card } from "@/components/primitives";
import {
  LIFECYCLE_META,
  createProvider,
  listProviders,
  type ProviderRow,
} from "./providers-api";

/**
 * D01 — provider catalog: every registry definition with its glyph+word
 * lifecycle chip. "New instance" configures another instance of an
 * INSTALLED adapter family (picked from the families the code registry
 * actually ships) — the copy states plainly that adapters are installed by
 * engineering; a name or URL never installs a vendor. A failed read
 * renders the failure — never an invented catalog.
 */
export function ProviderCatalog() {
  const [state, setState] = useState<
    { kind: "loading" } | { kind: "error" } | { kind: "ready"; rows: ProviderRow[] }
  >({ kind: "loading" });
  const [form, setForm] = useState({ canonicalId: "", displayName: "", adapterFamily: "" });
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function load() {
    const result = await listProviders();
    if (result.status === "success" || result.status === "empty") {
      setState({ kind: "ready", rows: result.status === "success" ? result.data : [] });
    } else {
      setState({ kind: "error" });
    }
  }
  useEffect(() => {
    void load();
  }, []);

  const families = useMemo(
    () =>
      state.kind === "ready"
        ? [...new Set(state.rows.filter((r) => r.builtin).map((r) => r.adapterFamily))]
        : [],
    [state],
  );

  async function submit() {
    setCreating(true);
    setCreateError(null);
    const result = await createProvider({
      canonicalId: form.canonicalId.trim(),
      displayName: form.displayName.trim(),
      adapterFamily: form.adapterFamily,
    });
    setCreating(false);
    if (result.status === "success") {
      setForm({ canonicalId: "", displayName: "", adapterFamily: "" });
      await load();
    } else {
      setCreateError(result.status === "error" ? result.error : "The provider couldn't be created.");
    }
  }

  if (state.kind === "loading") {
    return <Card><p className="py-6 text-center text-sm text-slate-400">Loading the registry…</p></Card>;
  }
  if (state.kind === "error") {
    return (
      <Card>
        <p className="py-6 text-center text-sm font-bold text-ink">◌ The provider registry couldn&apos;t be read</p>
        <p className="pb-4 text-center text-[12.5px] text-slate-500">
          Registry state is unknown right now — nothing here is assumed healthy.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="!p-0">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-slate-400">
              <th className="px-5 py-3 font-bold">Provider</th>
              <th className="px-4 py-3 font-bold">Canonical ID</th>
              <th className="px-4 py-3 font-bold">Adapter family</th>
              <th className="px-4 py-3 font-bold">Lifecycle</th>
              <th className="px-4 py-3 font-bold">Version</th>
              <th className="px-4 py-3 font-bold"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((row) => {
              const meta = LIFECYCLE_META[row.lifecycle];
              return (
                <tr key={row.id} className="border-t border-plane-100">
                  <td className="px-5 py-3 font-semibold text-ink">
                    {row.displayName}
                    {row.builtin && <span className="ml-2 text-[10px] font-bold uppercase text-slate-400">built-in</span>}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] text-slate-500">{row.canonicalId}</td>
                  <td className="px-4 py-3 text-slate-500">{row.adapterFamily}</td>
                  <td className="px-4 py-3">
                    <Badge tone={meta.tone}>
                      <span aria-hidden>{meta.glyph}</span> {meta.label}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-500">v{row.version}</td>
                  <td className="px-4 py-3">
                    <Link
                      className="text-[12px] font-bold text-aivo-primary hover:underline"
                      href={`/platform/integrations/providers/${row.id}`}
                    >
                      open
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Card>
        <h2 className="text-[14px] font-bold text-ink">Configure another instance</h2>
        <p className="mt-1 text-[12px] text-slate-500">
          Instances are configured from adapters engineering has installed and contract-tested.
          Publishing a name or URL never installs a vendor.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <input
            aria-label="Canonical ID"
            placeholder="canvas-east"
            value={form.canonicalId}
            onChange={(e) => setForm((f) => ({ ...f, canonicalId: e.target.value }))}
            className="min-h-[40px] rounded-lg border border-plane-200 px-3 text-[13px]"
          />
          <input
            aria-label="Display name"
            placeholder="Canvas (East District)"
            value={form.displayName}
            onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
            className="min-h-[40px] rounded-lg border border-plane-200 px-3 text-[13px]"
          />
          <select
            aria-label="Adapter family"
            value={form.adapterFamily}
            onChange={(e) => setForm((f) => ({ ...f, adapterFamily: e.target.value }))}
            className="min-h-[40px] rounded-lg border border-plane-200 px-3 text-[13px]"
          >
            <option value="">Installed adapter…</option>
            {families.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={creating || !form.canonicalId || !form.displayName || !form.adapterFamily}
          onClick={() => void submit()}
          className="mt-3 min-h-[40px] rounded-lg bg-aivo-primary px-4 text-[13px] font-bold text-white disabled:opacity-50"
        >
          {creating ? "Creating…" : "Create draft"}
        </button>
        {createError && (
          <p role="alert" className="mt-2 text-[12px] font-bold text-red-700">
            {createError}
          </p>
        )}
      </Card>
    </div>
  );
}
