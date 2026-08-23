"use client";

import { useCallback, useEffect, useState } from "react";
import { History, RotateCcw, RotateCw, ShieldCheck } from "lucide-react";
import type { ReceiptDiffEntry } from "@aivo/admin-contracts/receipt";
import { DiffViewer } from "@/components/ui/OperationReceipt";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { bffGet, bffMutate } from "@/lib/platform-api/client";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

/**
 * Platform-configuration client (doc 05 §C; board 2b).
 *
 * Six config domains, each versioned. The change flow the board draws:
 * pick a domain → edit typed fields in a DRAFT → server-validate → review the
 * before/after diff → justification + change ref (both required) → apply
 * (step-up gated by the backend, surfaced through useStepUp) → version bump +
 * receipt; history lists every version with rollback-to-version.
 *
 * Wire (admin-svc platform namespace — packet A5/C backend requirement,
 * flagged not invented):
 *   GET  admin/api/admin-svc/platform-config            → { domains: ConfigDomain[] }
 *   POST admin/api/admin-svc/platform-config/:domain/validate → { ok, errors? }
 *   POST admin/api/admin-svc/platform-config/:domain/apply    → { version } (step-up)
 *   POST admin/api/admin-svc/platform-config/:domain/rollback → { version } (step-up)
 *
 * Until those land this console renders its honest error state with retry —
 * never a form that pretends to save.
 */

interface ConfigDomain {
  key: string;
  label: string;
  version: number;
  values: Record<string, string>;
  history: { version: number; appliedAt: string; appliedBy: string; changeRef: string }[];
}

const CONFIG_PATH = "admin/api/admin-svc/platform-config";

export function ConfigClient({ canManage, operator }: { canManage: boolean; operator: Operator }) {
  const [domains, setDomains] = useState<ConfigDomain[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [validated, setValidated] = useState<"idle" | "validating" | "ok" | "failed">("idle");
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [justification, setJustification] = useState("");
  const [changeRef, setChangeRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { run, node } = useStepUp(operator);

  const load = useCallback(async () => {
    setFailed(false);
    const res = await bffGet<ConfigDomain[]>(
      CONFIG_PATH,
      () => [],
      (wire) => ((wire as { domains?: ConfigDomain[] })?.domains ?? []),
    );
    if (res.status === "error") setFailed(true);
    else setDomains(res.status === "success" ? res.data : []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const domain = domains?.find((d) => d.key === active) ?? null;
  const diff: ReceiptDiffEntry[] = domain
    ? Object.keys(domain.values)
        .filter((field) => field in draft && draft[field] !== domain.values[field])
        .map((field) => ({ field, before: domain.values[field], after: draft[field] }))
    : [];

  const openDomain = (d: ConfigDomain) => {
    setActive(d.key);
    setDraft({ ...d.values });
    setValidated("idle");
    setValidationErrors([]);
    setJustification("");
    setChangeRef("");
    setError(null);
  };

  const validate = async () => {
    if (!domain) return;
    setValidated("validating");
    const res = await bffMutate<{ ok?: boolean; errors?: string[] }>(
      "POST", `${CONFIG_PATH}/${encodeURIComponent(domain.key)}/validate`, { values: draft },
    );
    if (res.status === "success" && res.data?.ok) {
      setValidated("ok");
      setValidationErrors([]);
    } else {
      setValidated("failed");
      setValidationErrors(res.status === "success" ? res.data?.errors ?? ["Validation failed"] : ["The validation service did not respond"]);
    }
  };

  // Registered operation "config.write" (round 10): admin-svc's apply/
  // rollback routes gate on SecurityWrite + a fresh config:update step-up.
  // The old code passed the human-readable dialog label as the operation
  // key, which the exchange rejected as unknown_operation — config changes
  // could never elevate. The label is now a separate display-only argument.
  const apply = () =>
    run("config.write", `Apply ${domain?.label} v${(domain?.version ?? 0) + 1}`, async (stepUpToken) => {
      const res = await bffMutate(
        "POST",
        `${CONFIG_PATH}/${encodeURIComponent(domain!.key)}/apply`,
        { values: draft, justification: justification.trim(), changeRef: changeRef.trim() },
        stepUpToken,
      );
      // Dialog/panel stays open on failure with entries preserved (doc 12).
      if (res.status === "error" && res.error !== "step_up_required") setError(COPY.lifecycle.failed);
      else if (res.status === "success") { setActive(null); void load(); }
      return res;
    });

  const rollback = (d: ConfigDomain, toVersion: number) =>
    run("config.write", `Roll back ${d.label} to v${toVersion}`, async (stepUpToken) => {
      const res = await bffMutate(
        "POST",
        `${CONFIG_PATH}/${encodeURIComponent(d.key)}/rollback`,
        { toVersion },
        stepUpToken,
      );
      if (res.status === "success") void load();
      return res;
    });

  if (failed) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-plane-200 bg-white p-10 text-center">
        <p className="text-[13.5px] font-bold text-slate-600">{COPY.grid.errorTitle}</p>
        <p className="max-w-md text-[12.5px] text-slate-400">
          The configuration service did not respond. No configuration was changed.
        </p>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 rounded-full border border-plane-200 px-3.5 py-1.5 text-[12.5px] font-bold text-slate-600 hover:bg-plane-50">
          <RotateCw className="h-3.5 w-3.5" aria-hidden /> {COPY.data.retry}
        </button>
      </div>
    );
  }

  if (domains === null) {
    return (
      <div role="status" aria-label={COPY.grid.loading} className="space-y-2">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-plane-100" />)}
      </div>
    );
  }

  if (domains.length === 0) {
    return (
      <div className="rounded-2xl border border-plane-200 bg-white p-10 text-center">
        <p className="text-[13.5px] font-bold text-slate-600">No configuration domains published</p>
        <p className="mt-1 text-[12.5px] text-slate-400">
          admin-svc has not published its platform-config registry yet (packet A5 backend requirement). Nothing can be edited until it does — this console never edits raw JSON.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {domains.map((d) => (
        <section key={d.key} className="rounded-2xl border border-plane-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13.5px] font-extrabold text-ink">{d.label}</h2>
            <span className="rounded-full bg-perm-narrowed-bg px-2 py-0.5 font-mono text-[10.5px] font-bold text-perm-narrowed-fg">v{d.version}</span>
            {canManage && active !== d.key ? (
              <button type="button" onClick={() => openDomain(d)} className="ml-auto rounded-full border border-plane-200 px-3 py-1 text-[12px] font-bold text-slate-600 hover:bg-plane-50">
                Draft a change
              </button>
            ) : null}
          </div>

          {active === d.key ? (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Object.entries(d.values).map(([field, value]) => (
                  <label key={field} className="block">
                    <span className="mb-1 block font-mono text-[11px] font-bold text-slate-500">{field}</span>
                    <input
                      value={draft[field] ?? value}
                      onChange={(e) => { setDraft((dr) => ({ ...dr, [field]: e.target.value })); setValidated("idle"); }}
                      className="w-full rounded-lg border border-plane-200 px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-aivo-primary-light"
                    />
                  </label>
                ))}
              </div>

              {diff.length > 0 ? <DiffViewer diff={diff} /> : (
                <p className="text-[12px] text-slate-400">No fields changed yet.</p>
              )}

              {validated === "failed" && validationErrors.length ? (
                <ul role="alert" className="list-disc rounded-lg bg-danger-wash py-2 pl-7 pr-3 text-[12px] font-bold text-audit-failed">
                  {validationErrors.map((e) => <li key={e}>{e}</li>)}
                </ul>
              ) : null}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-bold text-slate-500">Justification (required)</span>
                  <input value={justification} onChange={(e) => setJustification(e.target.value)}
                    className="w-full rounded-lg border border-plane-200 px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-aivo-primary-light" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-bold text-slate-500">Change reference (required)</span>
                  <input value={changeRef} onChange={(e) => setChangeRef(e.target.value)} placeholder="CHG-…"
                    className="w-full rounded-lg border border-plane-200 px-2.5 py-1.5 font-mono text-[12.5px] text-ink outline-none focus:border-aivo-primary-light" />
                </label>
              </div>

              {error ? <p role="alert" className="rounded-lg bg-danger-wash px-3 py-2 text-[12.5px] font-bold text-audit-failed">{error}</p> : null}

              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setActive(null)} className="text-[12.5px] font-bold text-slate-400 underline-offset-2 hover:underline">
                  {COPY.destructive.cancel}
                </button>
                <button
                  type="button"
                  disabled={diff.length === 0 || validated === "validating"}
                  onClick={validate}
                  className="ml-auto rounded-full border border-plane-200 px-3.5 py-1.5 text-[12.5px] font-bold text-slate-600 disabled:opacity-40"
                >
                  {validated === "validating" ? COPY.lifecycle.validating : validated === "ok" ? "Validated ✓" : "Validate"}
                </button>
                <button
                  type="button"
                  disabled={validated !== "ok" || justification.trim().length < 5 || !changeRef.trim()}
                  onClick={apply}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full bg-aivo-primary px-4 py-1.5 text-[12.5px] font-bold text-white shadow-purple disabled:opacity-40",
                  )}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  Apply v{d.version + 1} (step-up)
                </button>
              </div>
            </div>
          ) : null}

          {d.history.length > 0 ? (
            <details className="mt-3">
              <summary className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] font-extrabold text-slate-500 underline-offset-2 hover:underline">
                <History className="h-3.5 w-3.5" aria-hidden /> Version history
              </summary>
              <ul className="mt-2 space-y-1">
                {d.history.map((h) => (
                  <li key={h.version} className="flex items-center gap-2 rounded-lg border border-plane-100 px-3 py-1.5 text-[12px] text-slate-600">
                    <span className="font-mono font-bold">v{h.version}</span>
                    <span>{h.appliedAt}</span>
                    <span>{h.appliedBy}</span>
                    <span className="font-mono text-[11px] text-slate-400">{h.changeRef}</span>
                    {canManage && h.version !== d.version ? (
                      <button
                        type="button"
                        onClick={() => rollback(d, h.version)}
                        className="ml-auto inline-flex items-center gap-1 rounded-full border border-plane-200 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-600 hover:bg-plane-50"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden /> Roll back to v{h.version}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      ))}
      {node}
    </div>
  );
}
