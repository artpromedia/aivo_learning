"use client";

/**
 * District curriculum LIBRARY console (GEN-ED Curriculum Alignment, ADR 0013).
 *
 * Three tabs over one page:
 *   Library  — real tenant-scoped lifecycle state: version tiles, the human
 *              review queue (approve/reject with reason), version detail
 *              drawer (units → objectives → standards with validation
 *              verdicts), the two-step publish dialog (district/school scope,
 *              effective dates), and per-version assignments with an explicit
 *              end/rollback action (never auto-resurrect).
 *   Mapping  — the existing DistrictCurriculumConsole (location → framework
 *              policy), mounted unchanged.
 *   Coverage — per-school assigned/override/unmapped truth + expiring list.
 *
 * Every figure comes from identity-svc's tenant-scoped library routes via
 * lib/api/curriculum-admin.ts. No mock data; loading/error/empty states are
 * honest, and every toast names the fact that was persisted.
 */
import * as React from "react";
import { Library, CheckCircle2, XCircle, Rocket, History } from "lucide-react";
import { useTranslations } from "next-intl";
import * as curriculumAdminApi from "@/lib/api/curriculum-admin";
import type {
  CurriculumLibrary,
  CurriculumVersionRow,
  CurriculumVersionDetail,
  CurriculumAssignmentRow,
  CurriculumCoverage,
} from "@/lib/api/curriculum-admin";
import { useResult } from "@/lib/api/useResult";
import { Button, Modal, Tabs, Badge, useToast } from "@/components/primitives";
import type { BadgeTone } from "@/components/primitives/Badge";
import { Loading, ErrorState, EmptyState } from "@/components/states";
import { DistrictCurriculumConsole } from "./DistrictCurriculumConsole";

const fmt = (n: number) => n.toLocaleString();

const STATUS_TONE: Record<string, BadgeTone> = {
  DRAFT: "neutral",
  PARSING: "info",
  NEEDS_REVIEW: "warning",
  APPROVED: "teal",
  PUBLISHED: "success",
  SCHEDULED: "info",
  SUPERSEDED: "neutral",
  ARCHIVED: "neutral",
  REJECTED: "error",
};

const VALIDATION_TONE: Record<string, BadgeTone> = {
  valid: "success",
  invalid: "error",
  pending: "warning",
  unrecognized: "neutral",
};

const INPUT_CLS =
  "mt-1 w-full rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "neutral"}>{status.replace(/_/g, " ").toLowerCase()}</Badge>;
}

export function DistrictCurriculumLibrary() {
  const t = useTranslations("admin.curriculumLibrary");
  const [tab, setTab] = React.useState<"library" | "mapping" | "coverage">("library");

  return (
    <div>
      <div className="mb-4">
        <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
          <Library className="size-7 text-primary" aria-hidden />
          {t("title")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-faint">{t("subtitle")}</p>
        <p className="mt-2 max-w-3xl rounded-[12px] border border-subtle bg-surface px-3.5 py-2.5 text-[12.5px] text-muted-strong">
          {t("distinctions")}
        </p>
      </div>

      <Tabs
        aria-label={t("title")}
        className="mb-5"
        items={[
          { id: "library", label: t("tabs.library") },
          { id: "mapping", label: t("tabs.mapping") },
          { id: "coverage", label: t("tabs.coverage") },
        ]}
        value={tab}
        onValueChange={(id) => setTab(id as typeof tab)}
      />

      {tab === "library" && <LibraryTab />}
      {tab === "mapping" && <DistrictCurriculumConsole />}
      {tab === "coverage" && <CoverageTab />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Library tab
// ---------------------------------------------------------------------------

function LibraryTab() {
  const t = useTranslations("admin.curriculumLibrary");
  const tc = useTranslations("common");
  const { toast } = useToast();

  const [refresh, setRefresh] = React.useState(0);
  const reloadAll = () => setRefresh((n) => n + 1);

  const [page, setPage] = React.useState(1);
  const [statusFilter, setStatusFilter] = React.useState("");

  const libRes = useResult(
    () =>
      curriculumAdminApi.getCurriculumLibrary({
        page,
        pageSize: 10,
        status: statusFilter || undefined,
      }),
    [page, statusFilter, refresh],
  );
  const queueRes = useResult(
    () => curriculumAdminApi.getCurriculumLibrary({ page: 1, pageSize: 10, status: "NEEDS_REVIEW" }),
    [refresh],
  );
  const approvedRes = useResult(
    () => curriculumAdminApi.getCurriculumLibrary({ page: 1, pageSize: 10, status: "APPROVED" }),
    [refresh],
  );

  const [drawerVersionId, setDrawerVersionId] = React.useState<string | null>(null);
  const [publishVersion, setPublishVersion] = React.useState<CurriculumVersionRow | null>(null);
  const [rejectVersion, setRejectVersion] = React.useState<CurriculumVersionRow | null>(null);

  const approve = async (v: CurriculumVersionRow) => {
    const r = await curriculumAdminApi.reviewCurriculumVersion(v.id, { action: "approve" });
    if (r.status === "success") {
      toast(t("approvedToast"), { tone: "success" });
      reloadAll();
    } else {
      toast(r.error?.message ?? tc("states.errorToast"), { tone: "error" });
    }
  };

  if (libRes.status === "loading") return <Loading label={tc("states.loading")} />;
  if (libRes.status === "error" || !libRes.data) {
    return (
      <ErrorState
        onRetry={libRes.reload}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
      />
    );
  }
  const lib: CurriculumLibrary = libRes.data;
  const v = lib.summary.versions;
  const published = (v.byStatus["PUBLISHED"] ?? 0) + (v.byStatus["SCHEDULED"] ?? 0);

  const queueItems = queueRes.status === "success" && queueRes.data ? queueRes.data.versions.items : [];
  const approvedItems =
    approvedRes.status === "success" && approvedRes.data ? approvedRes.data.versions.items : [];

  const totalPages = Math.max(1, Math.ceil(lib.versions.total / lib.versions.pageSize));
  const STATUSES = [
    "DRAFT",
    "NEEDS_REVIEW",
    "APPROVED",
    "PUBLISHED",
    "SCHEDULED",
    "SUPERSEDED",
    "ARCHIVED",
    "REJECTED",
  ];

  return (
    <div className="space-y-5">
      {/* Tiles — real tenant counts */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label={t("versions")} value={fmt(v.total)} />
        <Tile label={t("reviewQueue")} value={fmt(lib.summary.reviewQueue)} tone="text-amber-600" />
        {/* pending key: admin.curriculumLibrary.publishedTile — reusing the Publish action label */}
        <Tile label={t("publish")} value={fmt(published)} tone="text-emerald-600" />
        <Tile
          label={t("coverage.stale", { count: lib.summary.expiringSoon })}
          value={fmt(lib.summary.expiringSoon)}
          tone={lib.summary.expiringSoon > 0 ? "text-amber-600" : undefined}
        />
      </div>

      {/* Review queue: approve / reject */}
      <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 font-heading text-base font-bold text-ink">{t("reviewQueue")}</div>
        {queueRes.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {queueRes.status === "error" && (
          <ErrorState onRetry={queueRes.reload} retryLabel={tc("actions.tryAgain")} />
        )}
        {queueRes.status === "success" &&
          (queueItems.length === 0 ? (
            <EmptyState variant="compact" title={t("emptyLibrary")} />
          ) : (
            <ul className="divide-y divide-subtle">
              {queueItems.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-2.5 py-2.5">
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => setDrawerVersionId(row.id)}
                  >
                    <span className="block truncate text-[13.5px] font-extrabold text-ink">
                      {row.title}
                    </span>
                    <span className="block text-[12px] text-muted-faint">
                      {row.subject}
                      {row.gradeLevel ? ` · ${t("assignScope.grade")} ${row.gradeLevel}` : ""} · v
                      {row.versionNumber}
                    </span>
                  </button>
                  <StatusBadge status={row.status} />
                  <Button size="sm" variant="dark" onClick={() => approve(row)}>
                    <CheckCircle2 className="size-4" aria-hidden /> {t("approve")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRejectVersion(row)}>
                    <XCircle className="size-4" aria-hidden /> {t("reject")}
                  </Button>
                </li>
              ))}
            </ul>
          ))}
      </section>

      {/* Approved, awaiting publish */}
      {approvedItems.length > 0 && (
        <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          {/* pending key: admin.curriculumLibrary.readyToPublish */}
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("publish")}</div>
          <ul className="divide-y divide-subtle">
            {approvedItems.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2.5 py-2.5">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => setDrawerVersionId(row.id)}
                >
                  <span className="block truncate text-[13.5px] font-extrabold text-ink">
                    {row.title}
                  </span>
                  <span className="block text-[12px] text-muted-faint">
                    {row.subject}
                    {row.gradeLevel ? ` · ${t("assignScope.grade")} ${row.gradeLevel}` : ""}
                  </span>
                </button>
                <StatusBadge status={row.status} />
                <Button size="sm" variant="dark" onClick={() => setPublishVersion(row)}>
                  <Rocket className="size-4" aria-hidden /> {t("publish")}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Expiring assignments */}
      {lib.expiringAssignments.length > 0 && (
        <section className="rounded-[18px] border border-amber-200 bg-card p-5 shadow-card">
          <div className="mb-3 font-heading text-base font-bold text-ink">
            {t("coverage.stale", { count: lib.expiringAssignments.length })}
          </div>
          <ul className="divide-y divide-subtle">
            {lib.expiringAssignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2.5 py-2">
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left text-[13px] font-bold text-ink"
                  onClick={() => setDrawerVersionId(a.versionId)}
                >
                  {a.versionTitle}
                </button>
                <span className="text-[12px] text-muted-faint">
                  {a.scopeType === "DISTRICT" ? t("assignScope.district") : t("assignScope.school")} ·{" "}
                  {a.subject}
                </span>
                <span className="text-[12px] font-bold text-amber-700">
                  {t("effectiveTo")}: {a.effectiveTo}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* All versions, paged + status filter */}
      <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="font-heading text-base font-bold text-ink">{t("versions")}</div>
          <select
            aria-label={t("versions")}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-[11px] border border-default bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {/* pending key: admin.curriculumLibrary.allStatuses */}
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, " ").toLowerCase()}
              </option>
            ))}
          </select>
        </div>
        {lib.versions.items.length === 0 ? (
          <EmptyState title={t("emptyLibrary")} />
        ) : (
          <>
            <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>{t("versions")}</span>
              {/* pending keys: admin.curriculumLibrary.columns.subject/status/effective */}
              <span>Subject</span>
              <span>Status</span>
              <span>{t("effectiveFrom")}</span>
            </div>
            {lib.versions.items.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setDrawerVersionId(row.id)}
                className="grid w-full grid-cols-[2fr_1fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-2.5 text-left last:border-0 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="truncate text-[13.5px] font-extrabold text-ink">
                  {row.title}
                  <span className="ml-1.5 text-[11.5px] font-bold text-muted-faint">
                    v{row.versionNumber}
                  </span>
                </span>
                <span className="truncate text-[13px] text-muted-strong">{row.subject}</span>
                <span>
                  <StatusBadge status={row.status} />
                </span>
                <span className="text-[13px] tabular-nums text-muted-strong">
                  {row.effectiveFrom ?? "—"}
                </span>
              </button>
            ))}
            {totalPages > 1 && (
              <div className="mt-3 flex items-center justify-between text-[13px]">
                <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  {tc("actions.prev")}
                </Button>
                <span className="text-muted-faint">
                  {page} / {totalPages}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {tc("actions.next")}
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      {drawerVersionId && (
        <VersionDetailDrawer
          versionId={drawerVersionId}
          onClose={() => setDrawerVersionId(null)}
          onOpenVersion={(id) => setDrawerVersionId(id)}
          onPublish={(row) => setPublishVersion(row)}
          onReject={(row) => setRejectVersion(row)}
          onApprove={approve}
          onChanged={reloadAll}
        />
      )}
      {publishVersion && (
        <PublishDialog
          version={publishVersion}
          onClose={() => setPublishVersion(null)}
          onPublished={(count) => {
            setPublishVersion(null);
            toast(t("publishedToast"), { tone: "success" });
            toast(t("assignedToast", { count }), { tone: "success" });
            reloadAll();
          }}
        />
      )}
      {rejectVersion && (
        <RejectDialog
          version={rejectVersion}
          onClose={() => setRejectVersion(null)}
          onRejected={() => {
            setRejectVersion(null);
            // pending key: admin.curriculumLibrary.rejectedToast
            toast(`Version rejected — ${rejectVersion.title}`, { tone: "success" });
            reloadAll();
          }}
        />
      )}
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
      <div className="truncate text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
        {label}
      </div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${tone ?? "text-ink"}`}>{value}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Version detail drawer
// ---------------------------------------------------------------------------

function VersionDetailDrawer({
  versionId,
  onClose,
  onOpenVersion,
  onPublish,
  onReject,
  onApprove,
  onChanged,
}: {
  versionId: string;
  onClose: () => void;
  onOpenVersion: (id: string) => void;
  onPublish: (row: CurriculumVersionRow) => void;
  onReject: (row: CurriculumVersionRow) => void;
  onApprove: (row: CurriculumVersionRow) => Promise<void>;
  onChanged: () => void;
}) {
  const t = useTranslations("admin.curriculumLibrary");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [refresh, setRefresh] = React.useState(0);
  const res = useResult(() => curriculumAdminApi.getCurriculumVersionDetail(versionId), [versionId, refresh]);
  const [endTarget, setEndTarget] = React.useState<CurriculumAssignmentRow | null>(null);
  const [rollbackHint, setRollbackHint] = React.useState<string | null>(null);

  const detail: CurriculumVersionDetail | undefined =
    res.status === "success" ? res.data : undefined;

  return (
    <Modal open onClose={onClose} size="lg" title={detail?.version.title ?? t("versions")}>
      {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
      {res.status === "error" && <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} />}
      {detail && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={detail.version.status} />
            <Badge tone="neutral">{detail.version.subject}</Badge>
            {detail.version.gradeLevel && (
              <Badge tone="neutral">
                {t("assignScope.grade")} {detail.version.gradeLevel}
                {detail.version.gradeLevelHigh ? `–${detail.version.gradeLevelHigh}` : ""}
              </Badge>
            )}
            <Badge tone="neutral">v{detail.version.versionNumber}</Badge>
            {detail.source && <Badge tone="info">{detail.source.authorityName}</Badge>}
          </div>

          {detail.version.rejectedReason && (
            <p className="rounded-[12px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
              {detail.version.rejectedReason}
            </p>
          )}

          {/* Standards validation summary — never claims more than validated */}
          <div className="flex flex-wrap items-center gap-2">
            {/* pending key: admin.curriculumLibrary.standardsSummary */}
            <span className="text-[12px] font-extrabold uppercase tracking-wide text-muted-faint">
              Standards
            </span>
            {(["valid", "pending", "invalid", "unrecognized"] as const).map((k) =>
              detail.standardsSummary[k] > 0 ? (
                <Badge key={k} tone={VALIDATION_TONE[k]}>
                  {detail.standardsSummary[k]} {k}
                </Badge>
              ) : null,
            )}
            {detail.standardsSummary.total === 0 && <Badge tone="neutral">0</Badge>}
          </div>

          {/* Units → objectives → standards */}
          <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
            {detail.units.map((u) => (
              <details key={u.id} className="rounded-[12px] border border-subtle bg-surface p-3">
                <summary className="cursor-pointer text-[13.5px] font-extrabold text-ink">
                  {u.termNumber > 1 ? `T${u.termNumber} · ` : ""}
                  {u.title}
                  <span className="ml-2 text-[11.5px] font-bold text-muted-faint">
                    {/* pending key: admin.curriculumLibrary.objectivesCount */}
                    {u.objectives.length} objectives
                    {typeof u.confidence === "number" ? ` · ${Math.round(u.confidence * 100)}%` : ""}
                  </span>
                </summary>
                <ul className="mt-2 space-y-1.5">
                  {u.objectives.map((o) => (
                    <li key={o.id} className="text-[12.5px] text-muted-strong">
                      {o.text}
                      <span className="ml-1.5 inline-flex flex-wrap gap-1 align-middle">
                        {o.standards.map((s) => (
                          <Badge key={s.id} tone={VALIDATION_TONE[s.validationStatus] ?? "neutral"}>
                            {s.code}
                          </Badge>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>

          {/* Assignments with End / rollback */}
          <div>
            <div className="mb-2 font-heading text-sm font-bold text-ink">{t("assignments")}</div>
            {detail.assignments.length === 0 ? (
              <EmptyState variant="compact" title={t("emptyLibrary")} />
            ) : (
              <ul className="divide-y divide-subtle">
                {detail.assignments.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
                    <span className="font-bold text-ink">
                      {a.scopeType === "DISTRICT"
                        ? t("assignScope.district")
                        : a.scopeType === "SCHOOL"
                          ? (a.scopeName ?? t("assignScope.school"))
                          : a.scopeType.toLowerCase()}
                    </span>
                    <span className="text-muted-faint">
                      {a.effectiveFrom} → {a.effectiveTo ?? "∞"}
                    </span>
                    <Badge
                      tone={
                        a.status === "active" ? "success" : a.status === "scheduled" ? "info" : "neutral"
                      }
                    >
                      {a.status}
                    </Badge>
                    {(a.status === "active" || a.status === "scheduled") && (
                      <Button size="sm" variant="ghost" onClick={() => setEndTarget(a)}>
                        <History className="size-4" aria-hidden /> {t("rollback")}
                      </Button>
                    )}
                    {a.endedReason && (
                      <span className="w-full text-[12px] text-muted-faint">{a.endedReason}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {rollbackHint && (
            <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-subtle bg-surface px-3.5 py-2.5 text-[13px] text-muted-strong">
              {/* pending key: admin.curriculumLibrary.previousVersionHint */}
              <span>Previous version available — publish it explicitly to roll back.</span>
              <Button size="sm" variant="ghost" onClick={() => onOpenVersion(rollbackHint)}>
                {tc("actions.view")}
              </Button>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-subtle pt-3">
            {detail.version.status === "NEEDS_REVIEW" && (
              <>
                <Button
                  variant="dark"
                  size="sm"
                  onClick={async () => {
                    await onApprove(detail.version);
                    setRefresh((n) => n + 1);
                  }}
                >
                  {t("approve")}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => onReject(detail.version)}>
                  {t("reject")}
                </Button>
              </>
            )}
            {["APPROVED", "PUBLISHED", "SUPERSEDED"].includes(detail.version.status) && (
              <Button variant="dark" size="sm" onClick={() => onPublish(detail.version)}>
                {t("publish")}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={onClose}>
              {tc("actions.close")}
            </Button>
          </div>
        </div>
      )}

      {endTarget && (
        <EndAssignmentDialog
          assignment={endTarget}
          onClose={() => setEndTarget(null)}
          onEnded={(result) => {
            setEndTarget(null);
            if (result.previousVersionId && result.previousVersionHasLiveAssignment) {
              toast(t("rollbackToast"), { tone: "success" });
            } else {
              // pending key: admin.curriculumLibrary.endedToast
              toast("Assignment ended — future lessons stop using this version", {
                tone: "success",
              });
            }
            if (result.previousVersionId) setRollbackHint(result.previousVersionId);
            setRefresh((n) => n + 1);
            onChanged();
          }}
        />
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Reject dialog (reason required)
// ---------------------------------------------------------------------------

function RejectDialog({
  version,
  onClose,
  onRejected,
}: {
  version: CurriculumVersionRow;
  onClose: () => void;
  onRejected: () => void;
}) {
  const t = useTranslations("admin.curriculumLibrary");
  const tc = useTranslations("common");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  return (
    <Modal open onClose={onClose} title={`${t("reject")} — ${version.title}`}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !reason.trim()) return;
          setBusy(true);
          setErr(null);
          const r = await curriculumAdminApi.reviewCurriculumVersion(version.id, {
            action: "reject",
            reason: reason.trim(),
          });
          setBusy(false);
          if (r.status === "success") onRejected();
          else setErr(r.error?.message ?? tc("states.errorToast"));
        }}
        className="space-y-4"
      >
        <label className="block text-[13px] font-bold text-ink">
          {/* pending key: admin.curriculumLibrary.rejectReason */}
          Reason (required — shown to the submitter)
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            required
            className={INPUT_CLS}
          />
        </label>
        {err && <p className="text-[13px] text-red-600">{err}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button type="submit" variant="dark" size="sm" disabled={busy || !reason.trim()}>
            {busy ? tc("states.loading") : t("reject")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Publish dialog (scope + effective dates + two-step ack)
// ---------------------------------------------------------------------------

function PublishDialog({
  version,
  onClose,
  onPublished,
}: {
  version: CurriculumVersionRow;
  onClose: () => void;
  onPublished: (scopeCount: number) => void;
}) {
  const t = useTranslations("admin.curriculumLibrary");
  const tc = useTranslations("common");
  const covRes = useResult(() => curriculumAdminApi.getCurriculumCoverage(), []);
  const coverage: CurriculumCoverage | undefined =
    covRes.status === "success" ? covRes.data : undefined;

  const [scopeType, setScopeType] = React.useState<"DISTRICT" | "SCHOOL">("DISTRICT");
  const [scopeId, setScopeId] = React.useState("");
  const [gradeLevel, setGradeLevel] = React.useState(version.gradeLevel ?? "");
  const [effectiveFrom, setEffectiveFrom] = React.useState(new Date().toISOString().slice(0, 10));
  const [effectiveTo, setEffectiveTo] = React.useState("");
  const [changeSummary, setChangeSummary] = React.useState("");
  const [acceptUnverified, setAcceptUnverified] = React.useState(false);
  const [needsUnverifiedAck, setNeedsUnverifiedAck] = React.useState(false);
  const [secondApproval, setSecondApproval] = React.useState(false);
  const [needsSecondApproval, setNeedsSecondApproval] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  // Default the district scope to the tenant's (usually single) district id.
  React.useEffect(() => {
    if (!coverage) return;
    if (scopeType === "DISTRICT" && !scopeId && coverage.districtIds.length > 0) {
      setScopeId(coverage.districtIds[0].districtId);
    }
  }, [coverage, scopeType, scopeId]);

  const schoolsWithId = (coverage?.schools ?? []).filter((s) => s.schoolId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !scopeId || !effectiveFrom) return;
    setBusy(true);
    setErr(null);
    const r = await curriculumAdminApi.publishCurriculumVersion(version.id, {
      scopeType,
      scopeId,
      gradeLevel: gradeLevel || undefined,
      effectiveFrom,
      effectiveTo: effectiveTo || undefined,
      changeSummary: changeSummary || undefined,
      acceptUnverifiedStandards: acceptUnverified || undefined,
      secondApproval: secondApproval || undefined,
    });
    setBusy(false);
    if (r.status === "success") {
      onPublished(1);
      return;
    }
    const code = (r.error?.details as { code?: string } | undefined)?.code;
    if (code === "second_approval_required") {
      setNeedsSecondApproval(true);
      setErr(r.error?.message ?? null);
      return;
    }
    if (code === "unverified_standards") {
      setNeedsUnverifiedAck(true);
      setErr(r.error?.message ?? null);
      return;
    }
    setErr(r.error?.message ?? tc("states.errorToast"));
  };

  return (
    <Modal open onClose={onClose} size="lg" title={`${t("publish")} — ${version.title}`}>
      {covRes.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
      {covRes.status === "error" && (
        <ErrorState onRetry={covRes.reload} retryLabel={tc("actions.tryAgain")} />
      )}
      {coverage && (
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[13px] font-bold text-ink">
              {t("assign")}
              <select
                value={scopeType}
                onChange={(e) => {
                  setScopeType(e.target.value as "DISTRICT" | "SCHOOL");
                  setScopeId("");
                }}
                className={INPUT_CLS}
              >
                <option value="DISTRICT">{t("assignScope.district")}</option>
                <option value="SCHOOL">{t("assignScope.school")}</option>
              </select>
            </label>
            {scopeType === "SCHOOL" ? (
              <label className="block text-[13px] font-bold text-ink">
                {t("assignScope.school")}
                <select
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  required
                  className={INPUT_CLS}
                >
                  <option value="" disabled>
                    —
                  </option>
                  {schoolsWithId.map((s) => (
                    <option key={s.schoolId!} value={s.schoolId!}>
                      {s.schoolName ?? s.schoolId}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="block text-[13px] font-bold text-ink">
                {t("assignScope.district")}
                <select
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  required
                  className={INPUT_CLS}
                >
                  {coverage.districtIds.length === 0 && (
                    <option value="" disabled>
                      {/* pending key: admin.curriculumLibrary.noDistrictIds */}
                      No learner district ids in this tenant
                    </option>
                  )}
                  {coverage.districtIds.map((d) => (
                    <option key={d.districtId} value={d.districtId}>
                      {d.districtName ?? d.districtId}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-[13px] font-bold text-ink">
              {t("assignScope.grade")}
              <input
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
            <label className="block text-[13px] font-bold text-ink">
              {t("effectiveFrom")}
              <input
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                required
                className={INPUT_CLS}
              />
            </label>
            <label className="block text-[13px] font-bold text-ink">
              {t("effectiveTo")}
              <input
                type="date"
                value={effectiveTo}
                onChange={(e) => setEffectiveTo(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
          </div>

          <label className="block text-[13px] font-bold text-ink">
            {/* pending key: admin.curriculumLibrary.changeSummary */}
            Change summary (optional)
            <textarea
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              rows={2}
              className={INPUT_CLS}
            />
          </label>

          {needsUnverifiedAck && (
            <label className="flex items-start gap-2 rounded-[12px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] font-bold text-amber-800">
              <input
                type="checkbox"
                checked={acceptUnverified}
                onChange={(e) => setAcceptUnverified(e.target.checked)}
                className="mt-0.5"
              />
              {/* pending key: admin.curriculumLibrary.acceptUnverified */}
              <span>
                Some standard codes are not yet verified against the catalogue. Publish without
                verified-standards claims.
              </span>
            </label>
          )}

          {needsSecondApproval && (
            <label className="flex items-start gap-2 rounded-[12px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] font-bold text-amber-800">
              <input
                type="checkbox"
                checked={secondApproval}
                onChange={(e) => setSecondApproval(e.target.checked)}
                className="mt-0.5"
              />
              {/* pending key: admin.curriculumLibrary.secondApprovalAck */}
              <span>
                I approved this version and confirm publishing it myself. This acknowledgement is
                recorded in the audit trail.
              </span>
            </label>
          )}

          <p className="rounded-[12px] border border-subtle bg-surface px-3.5 py-2.5 text-[12.5px] text-muted-strong">
            {t("rollbackConfirm")}
          </p>

          {err && <p className="text-[13px] text-red-600">{err}</p>}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              {tc("actions.cancel")}
            </Button>
            <Button
              type="submit"
              variant="dark"
              size="sm"
              disabled={
                busy ||
                !scopeId ||
                !effectiveFrom ||
                (needsSecondApproval && !secondApproval) ||
                (needsUnverifiedAck && !acceptUnverified)
              }
            >
              {busy ? tc("states.loading") : t("publish")}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// End / rollback dialog (reason required, honest history copy)
// ---------------------------------------------------------------------------

function EndAssignmentDialog({
  assignment,
  onClose,
  onEnded,
}: {
  assignment: CurriculumAssignmentRow;
  onClose: () => void;
  onEnded: (result: curriculumAdminApi.EndAssignmentResult) => void;
}) {
  const t = useTranslations("admin.curriculumLibrary");
  const tc = useTranslations("common");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  return (
    <Modal
      open
      onClose={onClose}
      title={t("rollback")}
      description={t("rollbackConfirm")}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !reason.trim()) return;
          setBusy(true);
          setErr(null);
          const r = await curriculumAdminApi.endCurriculumAssignment(assignment.id, reason.trim());
          setBusy(false);
          if (r.status === "success" && r.data) onEnded(r.data);
          else setErr(r.status === "error" ? (r.error?.message ?? tc("states.errorToast")) : tc("states.errorToast"));
        }}
        className="space-y-4"
      >
        <label className="block text-[13px] font-bold text-ink">
          {/* pending key: admin.curriculumLibrary.endReason */}
          Reason (required — recorded on the assignment)
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            required
            className={INPUT_CLS}
          />
        </label>
        {err && <p className="text-[13px] text-red-600">{err}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button type="submit" variant="danger" size="sm" disabled={busy || !reason.trim()}>
            {busy ? tc("states.loading") : t("rollback")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Coverage tab
// ---------------------------------------------------------------------------

function CoverageTab() {
  const t = useTranslations("admin.curriculumLibrary");
  const tc = useTranslations("common");
  const res = useResult(() => curriculumAdminApi.getCurriculumCoverage(), []);

  if (res.status === "loading") return <Loading label={tc("states.loading")} />;
  if (res.status === "error" || !res.data) {
    return (
      <ErrorState
        onRetry={res.reload}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
      />
    );
  }
  const cov: CurriculumCoverage = res.data;
  const pctTotal =
    cov.totals.learners > 0 ? Math.round((cov.totals.covered / cov.totals.learners) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label={t("coverage.assigned", { pct: pctTotal })} value={fmt(cov.totals.covered)} tone="text-emerald-600" />
        <Tile label={t("coverage.overrides", { count: cov.totals.overridden })} value={fmt(cov.totals.overridden)} />
        <Tile
          label={t("coverage.unmapped", { count: cov.totals.unmapped })}
          value={fmt(cov.totals.unmapped)}
          tone={cov.totals.unmapped > 0 ? "text-amber-600" : undefined}
        />
        <Tile
          label={t("coverage.stale", { count: cov.expiring.length })}
          value={fmt(cov.expiring.length)}
          tone={cov.expiring.length > 0 ? "text-amber-600" : undefined}
        />
      </div>

      <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 font-heading text-base font-bold text-ink">{t("tabs.coverage")}</div>
        {cov.schools.length === 0 ? (
          <EmptyState title={t("emptyLibrary")} />
        ) : (
          <div className="space-y-3.5">
            {cov.schools.map((s) => (
              <div key={s.schoolId ?? "unassigned"}>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span className="font-extrabold text-ink">
                    {/* pending key: admin.curriculumLibrary.unassignedSchool */}
                    {s.schoolName ?? "Unassigned"}
                    <span className="ml-2 font-bold text-muted-faint">{fmt(s.learners)}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-[12px] text-muted-strong">
                    <span className="font-bold text-emerald-700">
                      {t("coverage.assigned", { pct: s.assignedPct })}
                    </span>
                    <span>{t("coverage.overrides", { count: s.overridden })}</span>
                    <span className={s.unmapped > 0 ? "font-bold text-amber-700" : ""}>
                      {t("coverage.unmapped", { count: s.unmapped })}
                    </span>
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-default/30"
                  role="img"
                  aria-label={t("coverage.assigned", { pct: s.assignedPct })}
                >
                  <div className="h-full bg-teal-500" style={{ width: `${s.assignedPct}%` }} aria-hidden />
                </div>
                {(s.schoolSubjects.length > 0 || s.districtSubjects.length > 0) && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {s.districtSubjects.map((sub) => (
                      <Badge key={`d-${sub}`} tone="teal">
                        {t("assignScope.district")}: {sub}
                      </Badge>
                    ))}
                    {s.schoolSubjects.map((sub) => (
                      <Badge key={`s-${sub}`} tone="info">
                        {t("assignScope.school")}: {sub}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 font-heading text-base font-bold text-ink">
          {t("coverage.stale", { count: cov.expiring.length })}
        </div>
        {cov.expiring.length === 0 ? (
          <EmptyState variant="compact" title={t("emptyLibrary")} />
        ) : (
          <ul className="divide-y divide-subtle">
            {cov.expiring.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2.5 py-2 text-[13px]">
                <span className="min-w-0 flex-1 truncate font-bold text-ink">{a.versionTitle}</span>
                <span className="text-muted-faint">
                  {a.scopeType === "DISTRICT" ? t("assignScope.district") : t("assignScope.school")} ·{" "}
                  {a.subject}
                </span>
                <span className="font-bold tabular-nums text-amber-700">
                  {t("effectiveTo")}: {a.effectiveTo}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
