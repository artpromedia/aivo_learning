"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { AlertTriangle, History, RotateCcw, RotateCw, ShieldCheck } from "lucide-react";
import type { ReceiptDiffEntry } from "@aivo/admin-contracts/receipt";
import { DiffViewer } from "@/components/ui/OperationReceipt";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { bffGet, bffMutate } from "@/lib/platform-api/client";
import { useSectionSource } from "@/components/ui/SectionState";
import { ConsoleReadAccessState, consoleReadFailure, type ConsoleReadFailure } from "@/components/ui/PermissionStates";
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
  const t = useTranslations("platformB.configWork");
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [domains, setDomains] = useState<ConfigDomain[] | null>(null);
  const [failure, setFailure] = useState<ConsoleReadFailure | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [validated, setValidated] = useState<"idle" | "validating" | "ok" | "failed">("idle");
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [justification, setJustification] = useState("");
  const [changeRef, setChangeRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { run, node } = useStepUp(operator);

  const load = useCallback(async () => {
    setFailure(null);
    const res = await bffGet<ConfigDomain[]>(
      CONFIG_PATH,
      () => null,
      (wire) => {
        const list = (wire as { domains?: unknown })?.domains;
        if (!Array.isArray(list) || !list.every((d) => d && typeof d.key === "string" && typeof d.label === "string" && Number.isInteger(d.version) && d.values && typeof d.values === "object" && !Array.isArray(d.values) && Object.values(d.values).every((v) => typeof v === "string") && Array.isArray(d.history))) throw new Error("invalid_config_registry");
        return list as ConfigDomain[];
      },
    );
    if (res.status === "error") {
      setDomains(null);
      setActive(null);
      setConfirm(null);
      setFailure(consoleReadFailure(res.error));
    } else setDomains(res.status === "success" ? res.data : []);
  }, []);
  useEffect(() => { void load(); }, [load]);
  useSectionSource("admin-svc · platform-config", { kind: "summary", status: failure ? "failed" : domains === null ? "loading" : "ready", freshness: failure ? "unavailable" : "live" }, load);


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
      setValidationErrors(res.status === "success" ? res.data?.errors ?? [t("validationFailed")] : [t("validationUnavailable")]);
    }
  };

  // Registered operation "config.write" (round 10): admin-svc's apply/
  // rollback routes gate on SecurityWrite + a fresh config:update step-up.
  // The old code passed the human-readable dialog label as the operation
  // key, which the exchange rejected as unknown_operation — config changes
  // could never elevate. The label is now a separate display-only argument.
  const apply = () =>
    run("config.write", t("confirmTitle"), async (stepUpToken) => {
      const res = await bffMutate(
        "POST",
        `${CONFIG_PATH}/${encodeURIComponent(domain!.key)}/apply`,
        { values: draft, justification: justification.trim(), changeRef: changeRef.trim() },
        stepUpToken,
      );
      // Dialog/panel stays open on failure with entries preserved (doc 12).
      if (res.status === "error" && res.error !== "step_up_required") setError(t("saveFailed"));
      else if (res.status === "success") { setActive(null); void load(); }
      return res;
    });

  const rollback = (d: ConfigDomain, toVersion: number) =>
    run("config.write", t("rollbackLabel"), async (stepUpToken) => {
      const res = await bffMutate(
        "POST",
        `${CONFIG_PATH}/${encodeURIComponent(d.key)}/rollback`,
        { toVersion },
        stepUpToken,
      );
      if (res.status === "success") void load();
      return res;
    });

  if (failure === "denied" || failure === "expired") {
    return <ConsoleReadAccessState expired={failure === "expired"} />;
  }

  if (failure === "unavailable") {
    return (
      <div className="platform-config-warning flex flex-col items-center gap-3 rounded-xl border border-ws-border bg-white p-8 text-center">
        <div role="alert" className="flex flex-col items-center gap-2">
          <AlertTriangle className="h-6 w-6 text-freshness-stale" aria-hidden />
          <p className="text-sm font-bold text-ink">{t("loadFailedTitle")}</p>
          <p className="max-w-md text-sm text-slate-500">{t("loadFailedBody")}</p>
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex min-h-8 items-center gap-1.5 rounded-action border border-plane-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-plane-50">
          <RotateCw className="h-3.5 w-3.5" aria-hidden /> {t("retry")}
        </button>
      </div>
    );
  }

  if (domains === null) {
    return (
      <div role="status" aria-label={t("loading")} className="space-y-2">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-plane-100" />)}
      </div>
    );
  }

  if (domains.length === 0) {
    return (
      <div className="rounded-xl border border-plane-200 bg-white p-10 text-center">
        <p className="text-sm font-bold text-slate-600">{t("emptyTitle")}</p>
        <p className="mt-1 text-xs text-slate-500">
          {t("emptyBody")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {domains.map((d) => (
        <section key={d.key} className="rounded-xl border border-plane-200 bg-white p-4 ">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-extrabold text-ink">{d.label}</h2>
            <span className="rounded-md bg-perm-narrowed-bg px-2 py-0.5 font-mono text-xs font-bold text-perm-narrowed-fg">v{number.format(d.version)}</span>
            {canManage && active !== d.key ? (
              <button type="button" onClick={() => openDomain(d)} className="ml-auto rounded-md border border-plane-200 px-3 py-1 text-xs font-bold text-slate-600 hover:bg-plane-50">
                {t("draftChange")}
              </button>
            ) : null}
          </div>

          {active === d.key ? (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Object.entries(d.values).map(([field, value]) => (
                  <label key={field} className="block">
                    <span className="mb-1 block break-words font-mono text-xs font-bold text-slate-500">{field}</span>
                    <input
                      value={draft[field] ?? value}
                      onChange={(e) => { setDraft((dr) => ({ ...dr, [field]: e.target.value })); setValidated("idle"); }}
                      className="platform-field w-full rounded-lg border border-plane-200 px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-aivo-primary-light"
                    />
                  </label>
                ))}
              </div>

              {diff.length > 0 ? <DiffViewer diff={diff} /> : (
                <p className="text-xs text-slate-500">{t("noChanges")}</p>
              )}

              {validated === "failed" && validationErrors.length ? (
                <ul role="alert" className="list-disc rounded-lg bg-danger-wash py-2 pl-7 pr-3 text-xs font-bold text-audit-failed">
                  {validationErrors.map((e) => <li key={e}>{e}</li>)}
                </ul>
              ) : null}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-500">{t("justificationLabel")}</span>
                  <input value={justification} onChange={(e) => setJustification(e.target.value)}
                    className="platform-field w-full rounded-lg border border-plane-200 px-2.5 py-1.5 text-xs text-ink outline-none focus:border-aivo-primary-light" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-500">{t("referenceLabel")}</span>
                  <input value={changeRef} onChange={(e) => setChangeRef(e.target.value)} placeholder={t("referencePlaceholder")}
                    className="platform-field w-full rounded-lg border border-plane-200 px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-aivo-primary-light" />
                </label>
              </div>

              {error ? <p role="alert" className="rounded-lg bg-danger-wash px-3 py-2 text-xs font-bold text-audit-failed">{error}</p> : null}

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setActive(null)} className="min-h-6 text-xs font-bold text-slate-500 underline-offset-2 hover:underline">
                  {t("cancel")}
                </button>
                <button
                  type="button"
                  disabled={diff.length === 0 || validated === "validating"}
                  onClick={validate}
                  className="ml-auto rounded-md border border-plane-200 px-3.5 py-1.5 text-xs font-bold text-slate-600 disabled:opacity-40"
                >
                  {validated === "validating" ? t("validating") : validated === "ok" ? t("validated") : t("validate")}
                </button>
                <button
                  type="button"
                  disabled={validated !== "ok" || justification.trim().length < 5 || !changeRef.trim()}
                  onClick={() => setConfirm({ operationKey: "config.review", title: t("confirmTitle"), body: t("confirmBody", { domain: d.label, version: d.version + 1, reference: changeRef }) + "\n" + diff.map((entry) => `${entry.field}: ${entry.before} → ${entry.after}`).join("; ") + "\n" + justification, confirmLabel: t("confirmLabel"), tone: "neutral", onConfirm: async () => { setConfirm(null); return apply(); } })}
                  className={cn(
                    "platform-primary inline-flex items-center gap-1.5 rounded-md bg-aivo-primary px-4 py-1.5 text-xs font-bold text-white disabled:opacity-40",
                  )}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  {t("applyVersion", { version: number.format(d.version + 1) })}
                </button>
              </div>
            </div>
          ) : null}

          {d.history.length > 0 ? (
            <details className="mt-3">
              <summary className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-extrabold text-slate-500 underline-offset-2 hover:underline">
                <History className="h-3.5 w-3.5" aria-hidden /> {t("versionHistory")}
              </summary>
              <ul className="mt-2 space-y-1">
                {d.history.map((h) => (
                  <li key={h.version} className="flex items-center gap-2 rounded-lg border border-plane-100 px-3 py-1.5 text-xs text-slate-600">
                    <span className="font-mono font-bold">v{number.format(h.version)}</span>
                    <span>{Number.isFinite(Date.parse(h.appliedAt)) ? dateTime.format(new Date(h.appliedAt)) : t("unavailable")}</span>
                    <span>{h.appliedBy}</span>
                    <span className="font-mono text-xs text-slate-500">{h.changeRef}</span>
                    {canManage && h.version !== d.version ? (
                      <button
                        type="button"
                        onClick={() => setConfirm({ operationKey: "config.rollback.review", title: t("rollbackLabel"), body: t("rollbackBody", { domain: d.label, version: h.version }), confirmLabel: t("rollbackLabel"), tone: "neutral", onConfirm: async () => { setConfirm(null); return rollback(d, h.version); } })}
                        className="ml-auto inline-flex items-center gap-1 rounded-md border border-plane-200 px-2.5 py-0.5 text-xs font-extrabold text-slate-600 hover:bg-plane-50"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden /> {t("rollbackVersion", { version: number.format(h.version) })}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      ))}
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </div>
  );
}
