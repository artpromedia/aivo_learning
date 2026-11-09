"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { BadgeCheck, Check, CircleAlert, Clock3, Download, FileDown, Hourglass, Lock, RotateCw, ShieldCheck, XCircle } from "lucide-react";
import {
  DOWNLOAD_LINK_TTL_MINUTES, EXPORT_POLICIES, exportPolicyFor,
  type ExportDatasetId, type ExportJob,
} from "@aivo/admin-contracts/export-policy";
import type { AdminStateId } from "@aivo/state-contract";
import {
  cancelOrgExport, createOrgExport, estimateOrgExport, listOrgExports,
  retryOrgExport, signOrgExportDownload,
} from "@/lib/api/admin-exports";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";
import { AdminDataGrid, type AdminGridColumn, type AdminGridState } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";

/**
 * ★Reports & exports — district console (admin design docs 06 + 10; packet
 * A6; journey DA-07). Every export is an asynchronous, policy-checked,
 * audited job: the wizard walks dataset → scope → fields (policy-removed
 * fields named) → filters → server estimate → reason → reference → handling
 * ack → fresh `data:export` step-up → submit; the job history below carries
 * status, expiry and the download record. Downloads are short-lived signed
 * links, minted per click, each click recorded.
 */
export default function DistrictExportsPage() {
  const t = useTranslations("admin.export");
  const [jobs, setJobs] = React.useState<ExportJob[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [wizard, setWizard] = React.useState(false);

  const load = React.useCallback(async () => {
    setFailed(false);
    const res = await listOrgExports();
    if (res.status === "success") setJobs(res.data ?? []);
    else setFailed(true);
  }, []);
  React.useEffect(() => { void load(); }, [load]);

  const jobsState: AdminGridState<ExportJob> = failed
    ? { status: "error" }
    : jobs === null
      ? { status: "loading" }
      : { status: "ready", rows: jobs };
  const columns: AdminGridColumn<ExportJob>[] = [
    {
      key: "job",
      label: t("historyTitle"),
      cell: (job) => <OrgExportJobCard job={job} onChanged={() => void load()} />,
      cardRole: "title",
    },
  ];

  const datasets = EXPORT_POLICIES
    .filter((p) => p.surface === "customer" && p.roles.includes("district_admin"))
    .map((p) => p.dataset);

  return (
    <div>
      <AdminPageHeader
        title={t("consoleTitle")}
        description={t("consoleSubtitle")}
        actions={
          <button
            type="button"
            onClick={() => setWizard(true)}
            className="inline-flex items-center gap-2 rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover"
          >
            <FileDown className="size-4" aria-hidden />
            {t("open")}
          </button>
        }
      />
      <AdminDataGrid
        heading={t("historyTitle")}
        columns={columns}
        state={jobsState}
        rowName={(job) => job.dataset}
        onRetry={() => void load()}
        emptyTitle={t("historyEmpty")}
      />

      {wizard ? (
        <OrgExportWizard
          datasets={datasets}
          onClose={() => setWizard(false)}
          onSubmitted={() => void load()}
        />
      ) : null}
    </div>
  );
}

// ── job card ────────────────────────────────────────────────────────────────

const STATE_FOR: Record<ExportJob["status"], AdminStateId> = {
  queued: "job.queued",
  generating: "job.running",
  ready: "job.ready",
  failed: "job.failed",
  expired: "job.expired",
  cancelled: "job.cancelled",
  "awaiting-review": "job.awaitingReview",
};

function OrgExportJobCard({ job, onChanged }: { job: ExportJob; onChanged: () => void }) {
  const t = useTranslations("admin.export");
  const status = {
    queued: { icon: Clock3, cls: "bg-surface text-muted", label: t("jobQueued") },
    generating: { icon: Hourglass, cls: "bg-primary/10 text-primary", label: t("jobGenerating") },
    ready: { icon: BadgeCheck, cls: "bg-emerald-50 text-emerald-700", label: t("jobReady") },
    failed: { icon: CircleAlert, cls: "bg-red-50 text-error", label: t("jobFailed") },
    expired: { icon: Clock3, cls: "bg-surface text-muted", label: t("jobExpired") },
    cancelled: { icon: XCircle, cls: "bg-surface text-muted", label: t("jobCancelled") },
    "awaiting-review": { icon: Hourglass, cls: "bg-amber-50 text-amber-700", label: t("jobAwaitingReview") },
  }[job.status];
  const Icon = status.icon;

  return (
    <article className="rounded-card border border-default bg-card p-4 " aria-label={`${job.dataset} — ${status.label}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-extrabold text-ink">{job.dataset}</span>
        <span
          data-state-id={STATE_FOR[job.status]}
          className={cn("inline-flex items-center gap-1 rounded-chip px-2 py-0.5 text-xs font-extrabold", status.cls)}
          {...(job.status === "generating" ? { role: "progressbar", "aria-label": status.label } : {})}
        >
          <Icon className="size-3" aria-hidden />
          {status.label}
        </span>
        <span className="ml-auto text-xs font-semibold text-muted">{job.requestedAt}</span>
      </div>
      <p className="mt-1 text-xs text-muted">
        <span className="font-bold">{job.scopeSummary}</span> · {t("requestedBy", { name: job.requestedBy })} · {job.reason}
      </p>
      {job.status === "ready" ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-xs text-ink-2">
          {job.rowCount != null ? <span>{t("rows", { count: job.rowCount })}</span> : null}
          {job.expiresAt ? <span className="text-amber-800">{job.expiresAt}</span> : null}
        </p>
      ) : null}
      {job.downloads.length > 0 ? (
        <ul className="mt-2 space-y-0.5 border-t border-subtle pt-2 text-xs text-muted">
          {job.downloads.map((d, i) => <li key={i}>{d.at} · {d.by}</li>)}
        </ul>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {job.status === "ready" ? (
          <button
            type="button"
            title={`${t("downloadExpires", { minutes: DOWNLOAD_LINK_TTL_MINUTES })} · ${t("downloadAudited")}`}
            onClick={async () => {
              const res = await signOrgExportDownload(job.id);
              if (res.status === "success") window.open(res.data, "_blank", "noopener");
              onChanged();
            }}
            className="inline-flex items-center gap-1.5 rounded-sm bg-action px-3.5 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover"
          >
            <Download className="size-3.5" aria-hidden /> {t("download")}
          </button>
        ) : null}
        {job.status === "queued" || job.status === "generating" ? (
          <button type="button" onClick={async () => { await cancelOrgExport(job.id); onChanged(); }}
            className="rounded-sm border border-default px-3 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface">
            {t("cancel")}
          </button>
        ) : null}
        {job.status === "failed" ? (
          <button type="button" onClick={async () => { await retryOrgExport(job.id); onChanged(); }}
            className="inline-flex items-center gap-1.5 rounded-sm border border-default px-3 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface">
            <RotateCw className="size-3.5" aria-hidden /> {t("retryJob")}
          </button>
        ) : null}
      </div>
    </article>
  );
}

// ── wizard ──────────────────────────────────────────────────────────────────

const ORG_FIELDS: Partial<Record<ExportDatasetId, { key: string; labelKey: string }[]>> = {
  "org.learners": [
    { key: "name", labelKey: "name" }, { key: "school", labelKey: "school" },
    { key: "grade", labelKey: "grade" }, { key: "status", labelKey: "status" },
    { key: "enrollment", labelKey: "enrollment" },
  ],
  "org.staff": [
    { key: "name", labelKey: "name" }, { key: "email", labelKey: "email" },
    { key: "role", labelKey: "role" }, { key: "school", labelKey: "school" },
    { key: "lastActive", labelKey: "lastActive" },
  ],
  "org.audit": [
    { key: "actor", labelKey: "actor" }, { key: "action", labelKey: "action" },
    { key: "resource", labelKey: "resource" }, { key: "timestamp", labelKey: "timestamp" },
  ],
  "org.compliance": [
    { key: "control", labelKey: "control" }, { key: "status", labelKey: "status" },
    { key: "evidenceDate", labelKey: "evidenceDate" },
  ],
  // Mirrors the generator's honest column set (data-governance-svc
  // TABLE_DATASETS["sped.caseload"]). Consent is absent on both sides until a
  // learner-resolvable consent source exists — an unproducible checkbox is an
  // inert control.
  "sped.caseload": [
    { key: "learner", labelKey: "name" }, { key: "grade", labelKey: "grade" },
    { key: "school", labelKey: "school" }, { key: "reviewDue", labelKey: "reviewDue" },
    { key: "team", labelKey: "team" },
  ],
};

function OrgExportWizard({
  datasets,
  onClose,
  onSubmitted,
}: {
  datasets: readonly ExportDatasetId[];
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const t = useTranslations("admin.export");
  const steps = [
    t("stepDataset"), t("stepScope"), t("stepFields"), t("stepFilters"), t("stepEstimate"),
    t("stepReason"), t("stepReference"), t("stepHandling"), t("stepVerify"), t("stepSubmit"),
  ];
  const [step, setStep] = React.useState(0);
  const [dataset, setDataset] = React.useState<ExportDatasetId | null>(datasets[0] ?? null);
  const [fields, setFields] = React.useState<Record<string, boolean>>({});
  const [filters, setFilters] = React.useState("");
  const [estimate, setEstimate] = React.useState<number | null>(null);
  const [estimateFailed, setEstimateFailed] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [ack, setAck] = React.useState(false);
  const [stepUpToken, setStepUpToken] = React.useState<string | null>(null);
  const [stepUpOpen, setStepUpOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [jobId, setJobId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const policy = dataset ? exportPolicyFor(dataset) : null;
  const chosen = Object.keys(fields).filter((k) => fields[k]);
  const needsRef = policy ? policy.requiresReference !== "none" : false;
  const overThreshold = policy?.reviewThreshold != null && estimate != null && estimate > policy.reviewThreshold;

  const canAdvance = () => {
    switch (step) {
      case 0: return dataset !== null;
      case 2: return chosen.length > 0;
      case 4: return estimate !== null || estimateFailed;
      case 5: return reason.trim().length >= 5;
      case 6: return !needsRef || reference.trim().length > 0;
      case 7: return !policy?.retentionNotice || ack;
      case 8: return !policy?.requiresStepUp || stepUpToken !== null;
      default: return true;
    }
  };

  const advance = () => {
    setError(null);
    if (step === 3 && dataset) {
      setEstimate(null);
      setEstimateFailed(false);
      estimateOrgExport({ dataset, fields: chosen, filters }).then(
        (res) => {
          if (res.status === "success" && typeof res.data === "number") setEstimate(res.data);
          else setEstimateFailed(true);
        },
        () => setEstimateFailed(true),
      );
    }
    setStep((s) => Math.min(s + 1, steps.length - 1));
  };

  const submit = async () => {
    if (!dataset) return;
    setSubmitting(true);
    setError(null);
    const res = await createOrgExport({
      dataset, fields: chosen, filters,
      reason: reason.trim(),
      reference: needsRef ? reference.trim() : null,
    });
    setSubmitting(false);
    if (res.status === "success" && res.data) {
      setJobId(res.data);
      onSubmitted();
    } else {
      // Failure keeps the wizard open with everything preserved (doc 12).
      setError(res.status === "error" && res.error?.code ? t("blockedBy", { policy: res.error.code }) : t("jobFailed"));
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={t("title")} className="fixed inset-0 z-[120] flex items-center justify-center">
      {/* Escape follows the backdrop rule: dismissable only once the job is queued. */}
      <DialogTrap onClose={() => { if (jobId) onClose(); }} />
      <div className="absolute inset-0 bg-ink/40" onClick={jobId ? onClose : undefined} />
      <div className="relative m-4 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-card border border-default bg-card shadow-modal">
        <header className="border-b border-subtle px-5 py-3.5">
          <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
          <ol className="mt-2 flex flex-wrap gap-1" aria-label={t("title")}>
            {steps.map((label, i) => (
              <li key={label} aria-current={i === step ? "step" : undefined}
                className={cn("rounded-chip px-2 py-0.5 text-xs font-extrabold",
                  i === step ? "bg-primary text-white" : i < step ? "bg-primary/10 text-primary" : "bg-surface text-muted")}>
                {i + 1} {label}
              </li>
            ))}
          </ol>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {jobId ? (
            <div aria-live="polite" className="flex flex-col items-center gap-2 py-6 text-center">
              <p className="text-base font-extrabold text-ink">{t("submitted")}</p>
              <p className="rounded-card border border-default bg-surface px-3 py-1 font-mono text-xs font-bold text-ink-2">{jobId}</p>
              <p className="text-xs text-muted">{t("downloadAudited")}</p>
            </div>
          ) : (
            <>
              {step === 0 ? (
                <div className="space-y-2">
                  {datasets.map((id) => (
                    <label key={id} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5",
                      dataset === id ? "border-primary bg-primary/5" : "border-default hover:bg-surface")}>
                      <input type="radio" name="org-dataset" checked={dataset === id}
                        onChange={() => { setDataset(id); setFields({}); setStepUpToken(null); }}
                        className="size-4 accent-[var(--aivo-primary)]" />
                      <span className="text-sm font-bold text-ink">{id}</span>
                      {exportPolicyFor(id).requiresStepUp ? (
                        <span className="ml-auto inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700">
                          <ShieldCheck className="size-3" aria-hidden /> {t("stepVerify")}
                        </span>
                      ) : null}
                    </label>
                  ))}
                </div>
              ) : null}

              {step === 1 ? (
                <p className="text-sm text-ink-2">
                  {t("consoleSubtitle")}
                </p>
              ) : null}

              {step === 2 && policy && dataset ? (
                <div className="space-y-1.5">
                  {(ORG_FIELDS[dataset] ?? []).map((f) => (
                    <label key={f.key} className="flex items-center gap-2.5 text-sm text-ink-2">
                      <input type="checkbox" checked={!!fields[f.key]}
                        onChange={() => setFields((x) => ({ ...x, [f.key]: !x[f.key] }))}
                        className="size-4 accent-[var(--aivo-primary)]" />
                      {f.key}
                    </label>
                  ))}
                  {policy.removedFields.map((r) => (
                    <div key={r.field} className="flex items-center gap-2.5 text-sm text-muted">
                      <Lock className="size-4 shrink-0" aria-hidden />
                      <span className="line-through">{r.field}</span>
                      <span className="rounded-chip bg-surface px-2 py-0.5 text-xs font-extrabold">{t("fieldRemoved", { policy: r.policy })}</span>
                    </div>
                  ))}
                </div>
              ) : null}

              {step === 3 ? (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-extrabold text-ink-2">{t("stepFilters")}</span>
                  <input value={filters} onChange={(e) => setFilters(e.target.value)}
                    className="w-full rounded-sm border border-default px-3.5 py-2.5 text-sm text-ink outline-none focus:border-primary" />
                </label>
              ) : null}

              {step === 4 ? (
                <div aria-live="polite">
                  {estimateFailed ? (
                    <p className="text-sm font-bold text-amber-800">{t("jobFailed")}</p>
                  ) : estimate === null ? (
                    <p className="text-sm text-muted">…</p>
                  ) : (
                    <>
                      <p className="font-heading text-xl font-bold text-ink">{t("estimate", { rows: estimate })}</p>
                      {overThreshold && policy?.reviewThreshold != null ? (
                        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
                          {t("estimateOverThreshold", { threshold: policy.reviewThreshold })}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}

              {step === 5 ? (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-extrabold text-ink-2">{t("reasonRequired")}</span>
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
                    className="w-full resize-y rounded-sm border border-default px-3.5 py-2.5 text-sm text-ink outline-none focus:border-primary" />
                </label>
              ) : null}

              {step === 6 ? (
                needsRef ? (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-extrabold text-ink-2">{t("referenceRequired")}</span>
                    <input value={reference} onChange={(e) => setReference(e.target.value)}
                      className="w-full rounded-sm border border-default px-3.5 py-2.5 font-mono text-sm text-ink outline-none focus:border-primary" />
                  </label>
                ) : (
                  <p className="text-sm text-muted">—</p>
                )
              ) : null}

              {step === 7 ? (
                policy?.retentionNotice ? (
                  <label className="flex items-start gap-2.5 text-sm text-ink-2">
                    <input type="checkbox" checked={ack} onChange={() => setAck((a) => !a)} className="mt-0.5 size-4 accent-[var(--aivo-primary)]" />
                    {t("retentionAck")}
                  </label>
                ) : (
                  <p className="text-sm text-muted">—</p>
                )
              ) : null}

              {step === 8 ? (
                policy?.requiresStepUp ? (
                  <div className="flex flex-col items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStepUpOpen(true)}
                      className={cn("inline-flex items-center gap-2 rounded-sm px-4 py-2 text-sm font-extrabold",
                        stepUpToken ? "bg-emerald-50 text-emerald-700" : "bg-action text-action-fg hover:bg-action-hover")}
                    >
                      <ShieldCheck className="size-4" aria-hidden />
                      {stepUpToken ? <Check className="size-4" aria-hidden="true" /> : t("stepVerify")}
                    </button>
                  </div>
                ) : (
                  <p className="text-sm text-muted">—</p>
                )
              ) : null}

              {step === 9 ? (
                <div className="space-y-1.5 text-sm text-ink-2">
                  <p><b>{dataset}</b> · {chosen.length} · {filters || "—"}</p>
                  <p className="text-muted">{reason}</p>
                  <p className="text-xs text-muted">{t("downloadAudited")}</p>
                </div>
              ) : null}
            </>
          )}

          {error ? <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-error">{error}</p> : null}
        </div>

        <footer className="flex items-center gap-2 border-t border-subtle px-5 py-3">
          <button type="button" onClick={onClose} className="text-xs font-extrabold text-muted underline-offset-2 hover:underline">
            {jobId ? <><Check className="me-1 inline size-4" aria-hidden="true" />{t("back")}</> : t("back")}
          </button>
          {!jobId ? (
            <div className="ml-auto flex items-center gap-2">
              <button type="button" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="rounded-sm border border-default px-3.5 py-1.5 text-xs font-extrabold text-ink-2 disabled:opacity-40">
                {t("back")}
              </button>
              {step < steps.length - 1 ? (
                <button type="button" disabled={!canAdvance()} onClick={advance}
                  className="rounded-sm bg-action px-4 py-1.5 text-xs font-extrabold text-action-fg disabled:opacity-40">
                  {t("next")}
                </button>
              ) : (
                <button type="button" disabled={!canAdvance() || submitting} onClick={() => void submit()}
                  className="rounded-sm bg-action px-4 py-1.5 text-xs font-extrabold text-action-fg disabled:opacity-40">
                  {t("submit")}
                </button>
              )}
            </div>
          ) : null}
        </footer>
      </div>

      {stepUpOpen ? (
        <StepUpDialog
          action={t("title")}
          scope="data:export"
          onClose={() => setStepUpOpen(false)}
          onVerified={(token) => { setStepUpToken(token); setStepUpOpen(false); }}
        />
      ) : null}
    </div>
  );
}
