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
import { useErrorText } from "@/lib/errors/useErrorText";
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
import { EmptyState } from "@/components/states";
import { AdminDataGrid } from "@/components/admin/ui/AdminDataGrid";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { statValue } from "@/lib/admin-dashboard/grid-state";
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

const ASSIGN_STATUS_KEY: Record<string, string> = {
  active: "assignStatus.active",
  scheduled: "assignStatus.scheduled",
  ended: "assignStatus.ended",
};

const INPUT_CLS =
  "mt-1 w-full rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "neutral"}>{status.replace(/_/g, " ").toLowerCase()}</Badge>;
}

export function DistrictCurriculumLibrary() {
  const t = useTranslations("admin.curriculumLibrary");
  const [tab, setTab] = React.useState<"library" | "mapping" | "coverage">("library");

  return (
    <div>
      <div className="mb-4">
        <AdminPageHeader title={t("title")} description={t("subtitle")} />
        <p className="mt-2 max-w-3xl rounded-lg border border-subtle bg-surface px-3.5 py-2.5 text-xs text-muted-strong">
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
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const tdistrict = useTranslations("admin.district.pages");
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
      toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
    }
  };

  if (libRes.status === "loading") {
    return <AdminDataGrid<{ id: string }> heading={t("versions")} columns={[]} state={{ status: "loading" }} rowName={() => t("versions")} sourceId="district-curriculum-library" emptyTitle={t("versions")} />;
  }
  if (libRes.status === "error" || !libRes.data) {
    return <AdminUnavailablePanel onRetry={libRes.reload} />;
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
      <AdminStatStrip
        sourceId="district-curriculum-library"
        label={t("versions")}
        items={[
          { id: "versions", label: t("versions"), value: statValue(v.total, new Intl.NumberFormat()) },
          { id: "review", label: t("reviewQueue"), value: statValue(lib.summary.reviewQueue, new Intl.NumberFormat()), tone: "warn" },
          { id: "published", label: t("publishedTile"), value: statValue(published, new Intl.NumberFormat()), tone: "ok" },
          { id: "expiring", label: t("coverage.stale", { count: lib.summary.expiringSoon }), value: statValue(lib.summary.expiringSoon, new Intl.NumberFormat()), tone: "warn" },
        ]}
      />

      {/* Review queue: approve / reject */}
      <section className="rounded-lg border border-default bg-card p-5 ">
        <AdminDataGrid
          heading={t("reviewQueue")}
          columns={[
            { key: "title", label: t("versions"), cardRole: "title", cell: (row) => `${row.title} · v${row.versionNumber}` },
            { key: "subject", label: t("columns.subject"), cell: (row) => `${row.subject}${row.gradeLevel ? ` · ${t("assignScope.grade")} ${row.gradeLevel}` : ""}` },
            { key: "status", label: t("columns.status"), cardRole: "badge", cell: (row) => <StatusBadge status={row.status} /> },
          ]}
          state={queueRes.status === "loading" ? { status: "loading" } : queueRes.status === "error" ? { status: "error" } : { status: "ready", rows: queueItems }}
          onRetry={queueRes.reload}
          rowName={(row) => row.title}
          emptyTitle={t("emptyLibrary")}
          rowActions={(row) => (
            <>
              <Button size="sm" variant="dark" onClick={() => approve(row)}><CheckCircle2 className="size-4" aria-hidden /> {t("approve")}</Button>
              <Button size="sm" variant="ghost" onClick={() => setRejectVersion(row)}><XCircle className="size-4" aria-hidden /> {t("reject")}</Button>
            </>
          )}
        />
      </section>

      {/* Approved, awaiting publish */}
      <section className="rounded-lg border border-default bg-card p-5 ">
        <AdminDataGrid
          heading={t("readyToPublish")}
          columns={[
            { key: "title", label: t("versions"), cardRole: "title", cell: (row) => row.title },
            { key: "subject", label: t("columns.subject"), cell: (row) => `${row.subject}${row.gradeLevel ? ` · ${t("assignScope.grade")} ${row.gradeLevel}` : ""}` },
            { key: "status", label: t("columns.status"), cardRole: "badge", cell: (row) => <StatusBadge status={row.status} /> },
          ]}
          state={approvedRes.status === "loading" ? { status: "loading" } : approvedRes.status === "error" ? { status: "error" } : { status: "ready", rows: approvedItems }}
          onRetry={approvedRes.reload}
          rowName={(row) => row.title}
          emptyTitle={t("emptyLibrary")}
          rowActions={(row) => <Button size="sm" variant="dark" onClick={() => setPublishVersion(row)}><Rocket className="size-4" aria-hidden /> {t("publish")}</Button>}
        />
      </section>

      {/* Expiring assignments */}
      <section className="rounded-lg border border-amber-200 bg-card p-5 ">
        <AdminDataGrid
          heading={t("coverage.stale", { count: lib.expiringAssignments.length })}
          columns={[
            { key: "title", label: t("versions"), cardRole: "title", cell: (row) => row.versionTitle },
            { key: "scope", label: t("assignScope.district"), cell: (row) => row.scopeType === "DISTRICT" ? t("assignScope.district") : t("assignScope.school") },
            { key: "subject", label: t("columns.subject"), cell: (row) => row.subject },
            { key: "effectiveTo", label: t("effectiveTo"), cell: (row) => row.effectiveTo ?? tdistrict("notRecorded") },
          ]}
          state={{ status: "ready", rows: lib.expiringAssignments }}
          rowName={(row) => row.versionTitle}
          emptyTitle={t("emptyLibrary")}
          rowActions={(row) => <Button size="sm" variant="ghost" onClick={() => setDrawerVersionId(row.versionId)}>{t("versions")}</Button>}
        />
      </section>

      {/* All versions, paged + status filter */}
      <section className="rounded-lg border border-default bg-card p-5 ">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="font-heading  font-bold text-ink">{t("versions")}</div>
          <select
            aria-label={t("versions")}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-sm border border-default bg-card px-3 py-2  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <option value="">{t("allStatuses")}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, " ").toLowerCase()}
              </option>
            ))}
          </select>
        </div>
        <AdminDataGrid
          heading={t("versions")}
          sourceId="district-curriculum-library"
          columns={[
            { key: "title", label: t("versions"), cardRole: "title", cell: (row) => `${row.title} · v${row.versionNumber}` },
            { key: "subject", label: t("columns.subject"), cell: (row) => row.subject },
            { key: "status", label: t("columns.status"), cardRole: "badge", cell: (row) => <StatusBadge status={row.status} /> },
            { key: "effective", label: t("effectiveFrom"), cell: (row) => row.effectiveFrom ?? tdistrict("notRecorded") },
          ]}
          state={{ status: "ready", rows: lib.versions.items, total: lib.versions.total }}
          rowName={(row) => row.title}
          emptyTitle={t("emptyLibrary")}
          rowActions={(row) => <Button size="sm" variant="ghost" onClick={() => setDrawerVersionId(row.id)}>{t("versions")}</Button>}
          footer={totalPages > 1 ? (
            <div className="flex items-center justify-between p-3 text-sm">
              <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{tc("actions.prev")}</Button>
              <span className="text-muted-faint">{page} / {totalPages}</span>
              <Button variant="ghost" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>{tc("actions.next")}</Button>
            </div>
          ) : null}
        />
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
            toast(t("rejectedToast"), { tone: "success" });
            reloadAll();
          }}
        />
      )}
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-subtle bg-surface p-3.5">
      <div className="truncate  font-extrabold uppercase tracking-wide text-muted-faint">
        {label}
      </div>
      <div className={`mt-1  font-bold tabular-nums ${tone ?? "text-ink"}`}>{value}</div>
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
  const tdistrict = useTranslations("admin.district.pages");
  const { toast } = useToast();
  const [refresh, setRefresh] = React.useState(0);
  const res = useResult(() => curriculumAdminApi.getCurriculumVersionDetail(versionId), [versionId, refresh]);
  const [endTarget, setEndTarget] = React.useState<CurriculumAssignmentRow | null>(null);
  const [rollbackHint, setRollbackHint] = React.useState<string | null>(null);

  const detail: CurriculumVersionDetail | undefined =
    res.status === "success" ? res.data : undefined;

  return (
    <Modal open onClose={onClose} size="lg" title={detail?.version.title ?? t("versions")}>
      {res.status === "loading" && <AdminDataGrid<{ id: string }> heading={t("versions")} columns={[]} state={{ status: "loading" }} rowName={() => t("versions")} emptyTitle={t("versions")} />}
      {res.status === "error" && <AdminUnavailablePanel onRetry={res.reload} />}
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
            <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5  text-red-700">
              {detail.version.rejectedReason}
            </p>
          )}

          {/* Standards validation summary — never claims more than validated */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">
              {t("standardsSummary", {
                valid: detail.standardsSummary.valid,
                invalid: detail.standardsSummary.invalid,
                pending: detail.standardsSummary.pending + detail.standardsSummary.unrecognized,
              })}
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
              <details key={u.id} className="rounded-lg border border-subtle bg-surface p-3">
                <summary className="cursor-pointer  font-extrabold text-ink">
                  {u.termNumber > 1 ? `T${u.termNumber} · ` : ""}
                  {u.title}
                  <span className="ml-2  font-bold text-muted-faint">
                    {t("objectivesCount", { count: u.objectives.length })}
                    {typeof u.confidence === "number" ? ` · ${Math.round(u.confidence * 100)}%` : ""}
                  </span>
                </summary>
                <ul className="mt-2 space-y-1.5">
                  {u.objectives.map((o) => (
                    <li key={o.id} className="text-xs text-muted-strong">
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
            <div className="mb-2 font-heading  font-bold text-ink">{t("assignments")}</div>
            <AdminDataGrid
              heading={t("assignments")}
              columns={[
                { key: "scope", label: t("assignments"), cardRole: "title", cell: (assignment) => assignment.scopeType === "DISTRICT" ? t("assignScope.district") : assignment.scopeType === "SCHOOL" ? (assignment.scopeName ?? t("assignScope.school")) : assignment.scopeType.toLowerCase() },
                { key: "dates", label: t("effectiveFrom"), cell: (assignment) => `${assignment.effectiveFrom ?? tdistrict("notRecorded")} → ${assignment.effectiveTo ?? "∞"}` },
                { key: "status", label: t("columns.status"), cardRole: "badge", cell: (assignment) => <Badge tone={assignment.status === "active" ? "success" : assignment.status === "scheduled" ? "info" : "neutral"}>{t(ASSIGN_STATUS_KEY[assignment.status] ?? "assignStatus.unknown")}</Badge> },
                { key: "reason", label: t("rollback"), cell: (assignment) => assignment.endedReason ?? "" },
              ]}
              state={{ status: "ready", rows: detail.assignments }}
              rowName={(assignment) => assignment.scopeName ?? assignment.scopeType}
              emptyTitle={t("emptyLibrary")}
              rowActions={(assignment) => assignment.status === "active" || assignment.status === "scheduled" ? <Button size="sm" variant="ghost" onClick={() => setEndTarget(assignment)}><History className="size-4" aria-hidden /> {t("rollback")}</Button> : null}
            />
          </div>

          {rollbackHint && (
            <PreviousVersionHint versionId={rollbackHint} onOpen={() => onOpenVersion(rollbackHint)} />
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
              toast(t("endedToast"), { tone: "success" });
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

/**
 * Rollback offer after ending an assignment: names the supersedes-chain
 * previous version and lets the admin open it — re-publishing stays an
 * explicit act, nothing is auto-resurrected.
 */
function PreviousVersionHint({ versionId, onOpen }: { versionId: string; onOpen: () => void }) {
  const t = useTranslations("admin.curriculumLibrary");
  const tc = useTranslations("common");
  const res = useResult(() => curriculumAdminApi.getCurriculumVersionDetail(versionId), [versionId]);
  const title =
    res.status === "success" && res.data ? res.data.version.title : versionId.slice(0, 8);
  return (
    <div className="flex flex-wrap items-center gap-2  border border-subtle bg-surface px-3.5 py-2.5  text-muted-strong">
      <span>{t("previousVersionHint", { title })}</span>
      <Button size="sm" variant="ghost" onClick={onOpen}>
        {tc("actions.view")}
      </Button>
    </div>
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
  const errorText = useErrorText();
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
          else setErr(errorText(r.error, tc("states.errorToast")));
        }}
        className="space-y-4"
      >
        <label className="block  font-bold text-ink">
          {t("rejectReason")}
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            required
            className={INPUT_CLS}
          />
        </label>
        {err && <p className="text-sm text-red-600">{err}</p>}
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
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const tdistrict = useTranslations("admin.district.pages");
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
    setErr(errorText(r.error, tc("states.errorToast")));
  };

  return (
    <Modal open onClose={onClose} size="lg" title={`${t("publish")} — ${version.title}`}>
      {covRes.status === "loading" && <AdminDataGrid<{ id: string }> heading={t("tabs.coverage")} columns={[]} state={{ status: "loading" }} rowName={() => t("tabs.coverage")} emptyTitle={t("tabs.coverage")} />}
      {covRes.status === "error" && <AdminUnavailablePanel onRetry={covRes.reload} />}
      {coverage && (
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-bold text-ink">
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
              <label className="block text-sm font-bold text-ink">
                {t("assignScope.school")}
                <select
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  required
                  className={INPUT_CLS}
                >
                  <option value="" disabled>
                    {tdistrict("notRecorded")}
                  </option>
                  {schoolsWithId.map((s) => (
                    <option key={s.schoolId!} value={s.schoolId!}>
                      {s.schoolName ?? s.schoolId}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="block text-sm font-bold text-ink">
                {t("assignScope.district")}
                <select
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  required
                  className={INPUT_CLS}
                >
                  {coverage.districtIds.length === 0 && (
                    <option value="" disabled>
                      {t("noDistrictIds")}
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
            <label className="block text-sm font-bold text-ink">
              {t("assignScope.grade")}
              <input
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
            <label className="block text-sm font-bold text-ink">
              {t("effectiveFrom")}
              <input
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                required
                className={INPUT_CLS}
              />
            </label>
            <label className="block text-sm font-bold text-ink">
              {t("effectiveTo")}
              <input
                type="date"
                value={effectiveTo}
                onChange={(e) => setEffectiveTo(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
          </div>

          <label className="block text-sm font-bold text-ink">
            {t("changeSummary")}
            <textarea
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              rows={2}
              className={INPUT_CLS}
            />
          </label>

          {needsUnverifiedAck && (
            <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-bold text-amber-800">
              <input
                type="checkbox"
                checked={acceptUnverified}
                onChange={(e) => setAcceptUnverified(e.target.checked)}
                className="mt-0.5"
              />
              <span>{t("acceptUnverified")}</span>
            </label>
          )}

          {needsSecondApproval && (
            <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-bold text-amber-800">
              <input
                type="checkbox"
                checked={secondApproval}
                onChange={(e) => setSecondApproval(e.target.checked)}
                className="mt-0.5"
              />
              <span>{t("secondApprovalAck")}</span>
            </label>
          )}

          <p className="rounded-lg border border-subtle bg-surface px-3.5 py-2.5 text-xs text-muted-strong">
            {t("rollbackConfirm")}
          </p>

          {err && <p className="text-sm text-red-600">{err}</p>}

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
  const errorText = useErrorText();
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
          else setErr(r.status === "error" ? (errorText(r.error, tc("states.errorToast"))) : tc("states.errorToast"));
        }}
        className="space-y-4"
      >
        <label className="block text-sm font-bold text-ink">
          {t("endReason")}
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            required
            className={INPUT_CLS}
          />
        </label>
        {err && <p className="text-sm text-red-600">{err}</p>}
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
  const tdistrict = useTranslations("admin.district.pages");
  const res = useResult(() => curriculumAdminApi.getCurriculumCoverage(), []);

  if (res.status === "loading") return <AdminDataGrid<{ id: string }> heading={t("tabs.coverage")} columns={[]} state={{ status: "loading" }} rowName={() => t("tabs.coverage")} emptyTitle={t("tabs.coverage")} sourceId="district-curriculum-coverage" />;
  if (res.status === "error" || !res.data) {
    return <AdminUnavailablePanel onRetry={res.reload} />;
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

      <AdminDataGrid
        heading={t("tabs.coverage")}
        sourceId="district-curriculum-coverage"
        columns={[
          { key: "school", label: t("tabs.coverage"), cardRole: "title", cell: (school) => school.schoolName ?? t("unassignedSchool") },
          { key: "learners", label: t("coverage.assigned", { pct: 0 }), align: "end", cell: (school) => fmt(school.learners) },
          { key: "status", label: t("coverage.unmapped", { count: 0 }), cell: (school) => (
            <div className="space-y-1.5">
              <span>{t("coverage.assigned", { pct: school.assignedPct })} · {t("coverage.overrides", { count: school.overridden })} · {t("coverage.unmapped", { count: school.unmapped })}</span>
              <div className="h-2 w-full overflow-hidden rounded-chip bg-default/30" role="img" aria-label={t("coverage.assigned", { pct: school.assignedPct })}>
                <div className="h-full rounded-chip bg-teal-500" style={{ width: `${school.assignedPct}%` }} aria-hidden />
              </div>
            </div>
          ) },
          { key: "subjects", label: t("columns.subject"), cell: (school) => (
            <span className="flex flex-wrap gap-1.5">
              {school.districtSubjects.map((subject) => <Badge key={`d-${subject}`} tone="teal">{t("assignScope.district")}: {subject}</Badge>)}
              {school.schoolSubjects.map((subject) => <Badge key={`s-${subject}`} tone="info">{t("assignScope.school")}: {subject}</Badge>)}
            </span>
          ) },
        ]}
        state={{ status: "ready", rows: cov.schools.map((school) => ({ ...school, id: school.schoolId ?? "unassigned" })) }}
        rowName={(school) => school.schoolName ?? t("unassignedSchool")}
        emptyTitle={t("emptyLibrary")}
      />

      <section className="rounded-lg border border-default bg-card p-5 ">
        <div className="mb-3 font-heading text-base font-bold text-ink">
          {t("coverage.stale", { count: cov.expiring.length })}
        </div>
        <AdminDataGrid
          heading={t("coverage.stale", { count: cov.expiring.length })}
          columns={[
            { key: "version", label: t("versions"), cardRole: "title", cell: (assignment) => assignment.versionTitle },
            { key: "scope", label: t("assignScope.district"), cell: (assignment) => assignment.scopeType === "DISTRICT" ? t("assignScope.district") : t("assignScope.school") },
            { key: "subject", label: t("columns.subject"), cell: (assignment) => assignment.subject },
            { key: "end", label: t("effectiveTo"), cell: (assignment) => assignment.effectiveTo ?? tdistrict("notRecorded") },
          ]}
          state={{ status: "ready", rows: cov.expiring }}
          rowName={(assignment) => assignment.versionTitle}
          emptyTitle={t("emptyLibrary")}
        />
      </section>
    </div>
  );
}
