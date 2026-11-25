"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmDialog, type ConfirmConfig, type ConfirmOutcome } from "@/components/ui/ConfirmDialog";
import { History, KeyRound, RotateCcw, RotateCw, ShieldCheck } from "lucide-react";
import type { ReceiptDiffEntry } from "@aivo/admin-contracts/receipt";
import type {
  StaffConfigChangeReceipt,
  StaffConfigChangeRequest,
  StaffConfigChangeResponse,
} from "@aivo/admin-contracts/staff-config-change";
import { DiffViewer } from "@/components/ui/OperationReceipt";
import { useSectionSource } from "@/components/ui/SectionState";
import { cn } from "@/lib/cn";
import { hash, verifyAction, type Me } from "@/components/workforce/api";
import {
  ConfigChangeRefused,
  applyApprovedConfigChange,
  loadMyProposals,
  loadRegistry,
  loadWorkforceMe,
  mayChangeConfig,
  proposalStatus,
  proposeConfigChange,
  requestFromTerms,
  validateDraft,
  type ConfigDomain,
  type ConfigProposal,
} from "./config-api";

/**
 * Platform-configuration client (doc 05 §C; board 2b), on workforce authority.
 *
 * Six versioned config domains. The change flow: pick a domain → edit typed fields in a
 * DRAFT → server dry-run validate → review the before/after diff → justification + change
 * ref → submit for independent review (API064 proposal) → a second system administrator
 * approves in the approval queue → the maker verifies a fresh factor bound to the exact
 * terms and applies them → version bump + receipt. History lists every version; a rollback
 * is a governed change that writes a NEW version restoring the selected one.
 *
 * The retired legacy apply/rollback routes are never called. A console session without a
 * workforce sign-in renders the sign-in state; nothing on this page is synthesized.
 */
type Phase =
  | { kind: "loading" }
  | { kind: "signin" }
  | { kind: "refused" }
  | { kind: "failed" }
  | { kind: "ready"; me: Me; domains: ConfigDomain[] };

type Notice =
  | { kind: "pending"; approvalId: string; expiresAt: string; replayed: boolean }
  | { kind: "receipt"; receipt: StaffConfigChangeReceipt; replayed: boolean }
  | { kind: "stepUp"; retry: () => Promise<void> }
  | { kind: "error"; message: string; errors?: string[] };

const inputClass = "w-full rounded-lg border border-plane-200 px-2.5 py-1.5 text-xs text-ink outline-none focus:border-aivo-primary-light";

export function ConfigClient({ me: given }: { me?: Me }) {
  const t = useTranslations("platformB.configWork");
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const when = (iso: string) => (Number.isFinite(Date.parse(iso)) ? dateTime.format(new Date(iso)) : t("unavailable"));
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [proposals, setProposals] = useState<ConfigProposal[] | "failed">([]);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [validated, setValidated] = useState<"idle" | "validating" | "ok" | "failed">("idle");
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [justification, setJustification] = useState("");
  const [changeRef, setChangeRef] = useState("");
  const [rollback, setRollback] = useState<{ domain: string; toVersion: number } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setPhase({ kind: "loading" });
    let me: Me | null;
    try {
      me = given ?? (await loadWorkforceMe());
    } catch {
      setPhase({ kind: "failed" });
      return;
    }
    if (!me) return setPhase({ kind: "signin" });
    if (!Array.isArray(me.permissions) || !Array.isArray(me.scopeKeys) || typeof me.staffId !== "string")
      return setPhase({ kind: "failed" });
    if (!me.permissions.includes("settings.view")) return setPhase({ kind: "refused" });
    const registry = await loadRegistry();
    if (registry.status === "failed") return setPhase({ kind: "failed" });
    setPhase({ kind: "ready", me, domains: registry.domains });
    if (mayChangeConfig(me)) setProposals(await loadMyProposals(me).catch(() => "failed" as const));
  }, [given]);
  useEffect(() => { void load(); }, [load]);
  useSectionSource("admin-svc · platform-config", {
    kind: "summary",
    status: phase.kind === "failed" ? "failed" : phase.kind === "loading" ? "loading" : "ready",
    freshness: phase.kind === "failed" ? "unavailable" : "live",
  }, load);

  const me = phase.kind === "ready" ? phase.me : null;
  const domains = phase.kind === "ready" ? phase.domains : [];
  const canManage = !!me && mayChangeConfig(me);
  const domain = domains.find((d) => d.key === active) ?? null;
  const diff: ReceiptDiffEntry[] = domain
    ? Object.keys(domain.values)
        .filter((field) => field in draft && draft[field] !== domain.values[field])
        .map((field) => ({ field, before: domain.values[field], after: draft[field] }))
    : [];

  const openDomain = (d: ConfigDomain) => {
    setActive(d.key);
    setRollback(null);
    setDraft({ ...d.values });
    setValidated("idle");
    setValidationErrors([]);
    setJustification("");
    setChangeRef("");
    setNotice(null);
  };

  const validate = async () => {
    if (!domain) return;
    setValidated("validating");
    const res = await validateDraft(domain.key, Object.fromEntries(diff.map((d) => [d.field, String(d.after)])));
    if (res?.ok) {
      setValidated("ok");
      setValidationErrors([]);
    } else {
      setValidated("failed");
      setValidationErrors(res ? (res.errors.length ? res.errors : [t("validationFailed")]) : [t("validationUnavailable")]);
    }
  };

  /** One typed outcome per owner answer; nothing is shown as saved unless the owner says so. */
  async function submit(run: () => Promise<StaffConfigChangeResponse>, terms: unknown): Promise<ConfirmOutcome> {
    setBusy(true);
    try {
      const res = await run();
      if (res.state === "pending_review") {
        setNotice({ kind: "pending", approvalId: res.approvalId, expiresAt: res.expiresAt, replayed: !!res.replayed });
        setActive(null);
        setRollback(null);
      } else {
        setNotice({ kind: "receipt", receipt: res.receipt, replayed: !!res.replayed });
      }
      await load();
      return { status: "succeeded" };
    } catch (e) {
      const refused = e instanceof ConfigChangeRefused ? e : null;
      if (refused?.status === 401) {
        setPhase({ kind: "signin" });
      } else if (refused?.code === "step_up_required") {
        setNotice({ kind: "stepUp", retry: async () => {
          await verifyAction(hash(terms, true));
          await submit(run, terms);
        } });
      } else if (refused?.code === "version_changed" || refused?.code === "version_conflict") {
        setNotice({ kind: "error", message: t("versionChanged") });
        setActive(null);
        await load();
      } else if (refused && refused.status < 500) {
        setNotice({ kind: "error", message: t("refusedAction", { code: refused.code.replaceAll("_", " ") }) });
      } else {
        setNotice({ kind: "error", message: e instanceof Error && e.message === "Verification cancelled." ? t("verificationCancelled") : t("unavailableAction") });
      }
      return { status: "failed", message: t("saveFailed") };
    } finally {
      setBusy(false);
    }
  }

  const proposeApply = (d: ConfigDomain) => {
    const body: StaffConfigChangeRequest = {
      operation: "apply", domain: d.key, baseVersion: d.version,
      values: Object.fromEntries(diff.map((entry) => [entry.field, String(entry.after)])),
      justification: justification.trim(), changeRef: changeRef.trim(),
    };
    setConfirm({
      operationKey: "config.review", title: t("proposeTitle"),
      body: t("proposeBody", { domain: d.label, version: d.version, reference: body.changeRef }) + "\n" +
        diff.map((entry) => `${entry.field}: ${entry.before} → ${entry.after}`).join("; ") + "\n" + body.justification,
      confirmLabel: t("proposeLabel"), tone: "neutral",
      onConfirm: async () => { setConfirm(null); return submit(() => proposeConfigChange(body), body); },
    });
  };

  const proposeRollback = (d: ConfigDomain, toVersion: number) => {
    const body: StaffConfigChangeRequest = {
      operation: "rollback", domain: d.key, baseVersion: d.version, toVersion, justification: justification.trim(),
    };
    setConfirm({
      operationKey: "config.rollback.review", title: t("rollbackLabel"),
      body: t("rollbackProposeBody", { domain: d.label, version: toVersion }) + "\n" + body.justification,
      confirmLabel: t("rollbackSubmit"), tone: "neutral",
      onConfirm: async () => { setConfirm(null); return submit(() => proposeConfigChange(body), body); },
    });
  };

  const applyApproved = (p: ConfigProposal) => {
    const body = requestFromTerms(p.terms);
    return submit(() => applyApprovedConfigChange(body, p.approvalId, p.actionHash), body);
  };

  if (phase.kind === "signin") {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-plane-200 bg-white p-10 text-center">
        <KeyRound className="h-5 w-5 text-slate-500" aria-hidden />
        <p className="text-sm font-bold text-slate-600">{t("signInTitle")}</p>
        <p className="max-w-md text-xs text-slate-500">{t("signInBody")}</p>
        <a href="/login" className="rounded-md bg-aivo-primary px-4 py-1.5 text-xs font-bold text-white">{t("signIn")}</a>
      </div>
    );
  }
  if (phase.kind === "refused") {
    return (
      <div role="alert" className="rounded-xl border border-plane-200 bg-white p-10 text-center">
        <p className="text-sm font-bold text-slate-600">{t("refusedTitle")}</p>
        <p className="mt-1 text-xs text-slate-500">{t("refusedBody")}</p>
      </div>
    );
  }
  if (phase.kind === "failed") {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-plane-200 bg-white p-10 text-center">
        <p className="text-sm font-bold text-slate-600">{t("loadFailedTitle")}</p>
        <p className="max-w-md text-xs text-slate-500">{t("loadFailedBody")}</p>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 rounded-md border border-plane-200 px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-plane-50">
          <RotateCw className="h-3.5 w-3.5" aria-hidden /> {t("retry")}
        </button>
      </div>
    );
  }
  if (phase.kind === "loading") {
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
        <p className="mt-1 text-xs text-slate-500">{t("emptyBody")}</p>
      </div>
    );
  }

  const statusLabel = {
    pending: t("statusPending"), approved: t("statusApproved"), denied: t("statusDenied"),
    expired: t("statusExpired"), applied: t("statusApplied"),
  } as const;

  return (
    <div className="space-y-3">
      {!canManage ? <p className="rounded-lg bg-plane-50 px-3 py-2 text-xs text-slate-600">{t("readOnly")}</p> : null}

      {notice?.kind === "pending" ? (
        <p role="status" className="rounded-lg bg-plane-50 px-3 py-2 text-xs font-bold text-slate-700">
          {notice.replayed ? t("replayed") + " " : ""}{t("pendingNotice", { approvalId: notice.approvalId, expires: when(notice.expiresAt) })}
        </p>
      ) : null}
      {notice?.kind === "stepUp" ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-danger-wash px-3 py-2 text-xs text-audit-failed">
          <span className="font-bold">{t("stepUpTitle")}</span>
          <span>{t("stepUpBody")}</span>
          <button type="button" disabled={busy} onClick={() => void notice.retry().catch(() => setNotice({ kind: "error", message: t("verificationCancelled") }))}
            className="ml-auto rounded-md border border-plane-200 bg-white px-3 py-1 font-bold text-slate-600">
            {t("verifyAndRetry")}
          </button>
        </div>
      ) : null}
      {notice?.kind === "error" ? (
        <div role="alert" className="rounded-lg bg-danger-wash px-3 py-2 text-xs font-bold text-audit-failed">
          <p>{notice.message}</p>
          {notice.errors?.length ? <ul className="list-disc pl-5">{notice.errors.map((e) => <li key={e}>{e}</li>)}</ul> : null}
        </div>
      ) : null}
      {notice?.kind === "receipt" ? (
        <section aria-label={t("receiptTitle")} className="rounded-xl border border-plane-200 bg-white p-4">
          <h2 className="text-sm font-extrabold text-ink">{t("receiptTitle")}</h2>
          <p className="mt-1 text-xs text-slate-600">
            {notice.replayed ? t("replayed") + " " : ""}
            {notice.receipt.operation === "rollback"
              ? t("receiptRollback", { target: notice.receipt.rolledBackTo ?? 0, version: notice.receipt.version, previous: notice.receipt.previousVersion })
              : t("receiptApply", { version: notice.receipt.version, previous: notice.receipt.previousVersion, reference: notice.receipt.changeRef })}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500">{t("auditRef", { event: notice.receipt.auditEventId })}</p>
          <div className="mt-2">
            <DiffViewer diff={notice.receipt.diff.map((d) => ({ field: d.field, before: d.masked ? t("maskedValue") : d.before, after: d.masked ? t("maskedValue") : d.after }))} />
          </div>
        </section>
      ) : null}

      {canManage ? (
        <section aria-label={t("proposalsTitle")} className="rounded-xl border border-plane-200 bg-white p-4">
          <h2 className="text-sm font-extrabold text-ink">{t("proposalsTitle")}</h2>
          {proposals === "failed" ? (
            <p role="alert" className="mt-2 text-xs text-audit-failed">{t("proposalsUnavailable")}</p>
          ) : proposals.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">{t("proposalsEmpty")}</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {proposals.map((p) => {
                const status = proposalStatus(p);
                return (
                  <li key={p.approvalId} className="flex flex-wrap items-center gap-2 rounded-lg border border-plane-100 px-3 py-1.5 text-xs text-slate-600">
                    <span className="font-bold">{domains.find((d) => d.key === p.terms.domain)?.label ?? p.terms.domain}</span>
                    <span className="font-mono">
                      {p.terms.operation === "rollback"
                        ? t("restoresVersion", { version: p.terms.toVersion ?? 0 })
                        : Object.entries(p.terms.values ?? {}).map(([k, v]) => `${k} = ${String(v)}`).join("; ")}
                    </span>
                    <span className="font-mono text-slate-500">{p.terms.changeRef}</span>
                    <span>{statusLabel[status]}</span>
                    {status === "approved" ? (
                      <button type="button" disabled={busy} onClick={() => void applyApproved(p)}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-aivo-primary px-3 py-1 font-bold text-white disabled:opacity-40">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> {t("applyApproved")}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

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
          {d.maskedFields.length ? (
            <p className="mt-1 text-xs text-slate-500">{t("maskedFields", { fields: d.maskedFields.join(", ") })}</p>
          ) : null}

          {active === d.key && !rollback ? (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Object.entries(d.values).map(([field, value]) => (
                  <label key={field} className="block">
                    <span className="mb-1 block font-mono text-xs font-bold text-slate-500">{field}</span>
                    <input
                      value={draft[field] ?? value}
                      onChange={(e) => { setDraft((dr) => ({ ...dr, [field]: e.target.value })); setValidated("idle"); }}
                      className={cn(inputClass, "font-mono")}
                    />
                  </label>
                ))}
              </div>

              {diff.length > 0 ? <DiffViewer diff={diff} /> : <p className="text-xs text-slate-500">{t("noChanges")}</p>}

              {validated === "failed" && validationErrors.length ? (
                <ul role="alert" className="list-disc rounded-lg bg-danger-wash py-2 pl-7 pr-3 text-xs font-bold text-audit-failed">
                  {validationErrors.map((e) => <li key={e}>{e}</li>)}
                </ul>
              ) : null}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-500">{t("justificationLabel")}</span>
                  <input value={justification} maxLength={500} onChange={(e) => setJustification(e.target.value)} className={inputClass} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-500">{t("referenceLabel")}</span>
                  <input value={changeRef} maxLength={64} onChange={(e) => setChangeRef(e.target.value)} placeholder={t("referencePlaceholder")} className={cn(inputClass, "font-mono")} />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setActive(null)} className="text-xs font-bold text-slate-500 underline-offset-2 hover:underline">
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
                  disabled={busy || validated !== "ok" || justification.trim().length < 5 || !changeRef.trim()}
                  onClick={() => proposeApply(d)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-aivo-primary px-4 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  {t("proposeLabel")}
                </button>
              </div>
            </div>
          ) : null}

          {rollback?.domain === d.key ? (
            <div className="mt-3 space-y-2 rounded-lg border border-plane-100 p-3">
              <p className="text-xs font-bold text-slate-600">{t("rollbackVersion", { version: number.format(rollback.toVersion) })}</p>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-500">{t("justificationLabel")}</span>
                <input value={justification} maxLength={500} onChange={(e) => setJustification(e.target.value)} className={inputClass} />
              </label>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setRollback(null)} className="text-xs font-bold text-slate-500 underline-offset-2 hover:underline">
                  {t("cancel")}
                </button>
                <button type="button" disabled={busy || justification.trim().length < 5} onClick={() => proposeRollback(d, rollback.toVersion)}
                  className="ml-auto inline-flex items-center gap-1 rounded-md bg-aivo-primary px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-40">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> {t("rollbackSubmit")}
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
                    <span>{when(h.appliedAt)}</span>
                    {h.rolledBackTo ? <span className="font-mono text-xs text-slate-500">{t("restoresVersion", { version: h.rolledBackTo })}</span> : null}
                    {canManage && h.version !== d.version ? (
                      <button
                        type="button"
                        onClick={() => { setActive(d.key); setRollback({ domain: d.key, toVersion: h.version }); setJustification(""); setNotice(null); }}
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
    </div>
  );
}
