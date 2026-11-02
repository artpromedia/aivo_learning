"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Badge, Card } from "@/components/primitives";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";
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
  const t = useTranslations("platformB.providerCatalog");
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
      setCreateError(t("createFailed"));
    }
  }

  if (state.kind === "loading") {
    return <Card><p className="py-6 text-center text-sm text-slate-500">{t("loading")}</p></Card>;
  }
  if (state.kind === "error") {
    return <ReadFailure reason={t("readFailure")} onRetry={() => void load()} />;
  }

  return (
    <div className="space-y-4">
      <Card className="!p-0">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-slate-500">
              <th className="px-5 py-3 font-bold">{t("columns.provider")}</th>
              <th className="px-4 py-3 font-bold">{t("columns.canonicalId")}</th>
              <th className="px-4 py-3 font-bold">{t("columns.adapterFamily")}</th>
              <th className="px-4 py-3 font-bold">{t("columns.lifecycle")}</th>
              <th className="px-4 py-3 font-bold">{t("columns.version")}</th>
              <th className="px-4 py-3 font-bold"><span className="sr-only">{t("open")}</span></th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((row) => {
              const meta = LIFECYCLE_META[row.lifecycle];
              return (
                <tr key={row.id} className="border-t border-plane-100">
                  <td className="px-5 py-3 font-semibold text-ink">
                    {row.displayName}
                    {row.builtin && <span className="ml-2 text-xs font-bold text-slate-500">{t("builtIn")}</span>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{row.canonicalId}</td>
                  <td className="px-4 py-3 text-slate-500">{row.adapterFamily}</td>
                  <td className="px-4 py-3">
                    <Badge tone={meta.tone}>
                      {t(`lifecycle.${meta.label}`)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-500">v{row.version}</td>
                  <td className="px-4 py-3">
                    <Link
                      className="text-xs font-bold text-aivo-primary hover:underline"
                      href={`/platform/integrations/providers/${row.id}`}
                    >
                      {t("open")}
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Card>
        <h2 className="text-sm font-bold text-ink">{t("configureAnother")}</h2>
        <p className="mt-1 text-xs text-slate-500">
          {t("configureDescription")}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <input
            aria-label={t("canonicalId")}
            placeholder="canvas-east"
            value={form.canonicalId}
            onChange={(e) => setForm((f) => ({ ...f, canonicalId: e.target.value }))}
            className="min-h-[40px] rounded-lg border border-plane-200 px-3 text-sm"
          />
          <input
            aria-label={t("displayName")}
            placeholder="Canvas (East District)"
            value={form.displayName}
            onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
            className="min-h-[40px] rounded-lg border border-plane-200 px-3 text-sm"
          />
          <select
            aria-label={t("adapterFamily")}
            value={form.adapterFamily}
            onChange={(e) => setForm((f) => ({ ...f, adapterFamily: e.target.value }))}
            className="min-h-[40px] rounded-lg border border-plane-200 px-3 text-sm"
          >
            <option value="">{t("installedAdapter")}</option>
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
          className="mt-3 min-h-[40px] rounded-lg bg-aivo-primary px-4 text-sm font-bold text-white disabled:opacity-50"
        >
          {creating ? t("creating") : t("createDraft")}
        </button>
        {createError && (
          <p role="alert" className="mt-2 text-xs font-bold text-red-700">
            {createError}
          </p>
        )}
      </Card>
    </div>
  );
}
