"use client";

/**
 * School SPED workspace (canonical) — the ONE school SPED route
 * `/admin/school/[schoolId]/sped` (design handoff 2026-09, Surface B;
 * red-team P0-04 / P1-11 / P1-12). The retired static `/admin/school/sped/*`
 * tree now 308-redirects here (`lib/admin/sped-redirect.ts`), carrying
 * `?tab=overview|deadlines|caseload` so legacy deep links land on the right
 * section. Reads `getIepSchoolSpedQueues` and `getIepSchoolSpedCaseload`
 * from services/iep-svc, flag-gated by `iep_canonical_cutover`; every read
 * is re-scoped server-side against the caller's DURABLE school assignment.
 *
 * IRON RULES enforced here (see the co-located test file):
 *   1. Every queue key renders as a `WorkQueueTile`; `count === null` shows
 *      its `unavailableReason` verbatim, never 0.
 *   2. All-clear renders only when EVERY queue resolved to a real `0` — a
 *      queue that is merely unavailable can never be mistaken for "empty".
 *   3. `LifecycleStateChip` renders the ADR 0010 15-state vocabulary
 *      verbatim; an unrecognized state string is shown as-is, never coerced.
 *   4. The caseload roster reads the school-WIDE `getIepSchoolSpedCaseload`
 *      route (every learner at the school with an IEP plan), never the
 *      signed-in staffer's own personal `staff/me/caseload`. The server caps
 *      a page at 200 rows; when the school's `total` exceeds what was
 *      fetched, the honest truncation note says so.
 *   5. "Assign case manager" (ann. 8) renders ONLY for rows the server
 *      reports with no active case manager; the dialog submits
 *      `team.bootstrap_case_manager` and renders the server's receipt. It
 *      never pre-empts the server's authorization — a caller without a
 *      durable assignment gets the stable denial from the service.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import {
  getSchoolSpedQueues,
  getSchoolSpedCaseload,
  isCanonicalNotEnabled,
  type SchoolCaseloadRowWire,
  type SchoolCaseloadWire,
  type SchoolSpedQueueRow,
} from "@/lib/api/iepCanonical";
import { fetchSchoolStaffPage } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "./NotEnabledState";
import { WorkQueueTile, QueueTable, type QueueRow } from "./WorkQueueTile";
import { LifecycleStateChip } from "./LifecycleStateChip";
import { Freshness } from "./Freshness";
import { CaseManagerAssignDialog, type CaseManagerCandidate } from "./CaseManagerAssignDialog";

/** School-wide roster page size — the server caps `limit` at 200 regardless. */
const CASELOAD_PAGE_SIZE = 200;

export const WORKSPACE_TABS = ["overview", "deadlines", "caseload"] as const;
export type WorkspaceTab = (typeof WORKSPACE_TABS)[number];
const TAB_ANCHOR: Record<WorkspaceTab, string> = {
  overview: "queues-heading",
  deadlines: "queue-detail",
  caseload: "caseload-heading",
};

export function normalizeWorkspaceTab(raw: string | string[] | null | undefined): WorkspaceTab {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return (WORKSPACE_TABS as readonly string[]).includes(v ?? "") ? (v as WorkspaceTab) : "overview";
}

const QUEUE_KEYS = [
  "meetings-this-week",
  "overdue-deadlines",
  "missing-consents",
  "unsigned-versions",
  "progress-reports-due",
  "unlinked-evidence",
  "transfers-pending",
] as const;
/** Maps a queue's wire `key` to its message key under `schoolWorkspace.queue.*`. */
const QUEUE_MESSAGE_KEY: Record<(typeof QUEUE_KEYS)[number], string> = {
  "meetings-this-week": "meetingsThisWeek",
  "overdue-deadlines": "overdueDeadlines",
  "missing-consents": "missingConsents",
  "unsigned-versions": "unsignedVersions",
  "progress-reports-due": "progressReportsDue",
  "unlinked-evidence": "unlinkedEvidence",
  "transfers-pending": "transfersPending",
};

function humanizeKey(key: string): string {
  const words = key.replace(/-/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

function toQueueRow(row: SchoolSpedQueueRow, t: (key: string) => string): QueueRow {
  const messageKey = QUEUE_MESSAGE_KEY[row.key as (typeof QUEUE_KEYS)[number]];
  return {
    key: row.key,
    label: messageKey ? t(`queue.${messageKey}.label`) : humanizeKey(row.key),
    count: row.count,
    unavailableReason: row.unavailableReason,
    detail: messageKey ? t(`queue.${messageKey}.detail`) : undefined,
  };
}

export function SchoolSpedWorkspaceCanonical({ schoolId, initialTab = "overview" }: { schoolId: string; initialTab?: WorkspaceTab }) {
  const t = useTranslations("iep.canonical.schoolWorkspace");
  const queuesR = useResult(() => getSchoolSpedQueues(schoolId), [schoolId]);
  const caseloadR = useResult(() => getSchoolSpedCaseload(schoolId, { limit: CASELOAD_PAGE_SIZE }), [schoolId]);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  const [tab, setTab] = React.useState<WorkspaceTab>(initialTab);

  React.useEffect(() => {
    if (queuesR.status === "success") setFetchedAt(Date.now());
  }, [queuesR.status]);

  // A legacy deep link (`?tab=`) lands on its section once the queues render.
  React.useEffect(() => {
    if (queuesR.status !== "success" || initialTab === "overview") return;
    document.getElementById(TAB_ANCHOR[initialTab])?.scrollIntoView?.({ block: "start" });
  }, [queuesR.status, initialTab]);

  if (queuesR.status === "loading") {
    return (
      <div className="mx-auto max-w-[1040px] p-5">
        <TileSkeleton count={7} />
      </div>
    );
  }

  if (queuesR.status === "error") {
    if (isCanonicalNotEnabled(queuesR.error)) return <NotEnabledState />;
    return (
      <div className="mx-auto max-w-lg p-5">
        <ErrorState title={t("loadErrorTitle")} body={queuesR.error?.message} onRetry={queuesR.reload} />
      </div>
    );
  }

  const queues = queuesR.data ?? [];
  const rows = queues.map((q) => toQueueRow(q, t));
  // All-clear requires every queue to have resolved to a REAL zero. A queue
  // that is merely unavailable (null count) can never count toward "clear" —
  // that would silently upgrade "we don't know" into "there is nothing".
  const allClear = rows.length > 0 && rows.every((r) => r.count === 0);

  return (
    <div className="mx-auto flex max-w-[1040px] flex-col gap-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <p className="text-[13px] text-muted-faint">{t("subtitle", { schoolId })}</p>
        </div>
        <Freshness fetchedAt={fetchedAt} onRefresh={queuesR.reload} />
      </div>

      <nav aria-label={t("tabsLabel")} className="flex flex-wrap gap-1 border-b border-default">
        {WORKSPACE_TABS.map((key) => (
          <Link
            key={key}
            href={`/admin/school/${encodeURIComponent(schoolId)}/sped?tab=${key}#${TAB_ANCHOR[key]}`}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => setTab(key)}
            className={`inline-flex min-h-[40px] items-center border-b-2 px-3 text-[12.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              tab === key ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {t(`tabs.${key}`)}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="queues-heading" className="flex flex-col gap-2.5">
        <h2 id="queues-heading" className="text-[14px] font-extrabold text-ink">{t("queuesHeading")}</h2>
        {allClear ? (
          <EmptyState variant="compact" title={t("allClearTitle")} body={t("allClearBody")} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {rows.map((r) => (
              <WorkQueueTile key={r.key} label={r.label} count={r.count} unavailableReason={r.unavailableReason} deepLink="#queue-detail" tone={r.count !== null && r.count > 0 ? "amber" : "neutral"} />
            ))}
          </div>
        )}
        <QueueTable id="queue-detail" rows={rows} caption={t("queueDetailCaption")} />
      </section>

      <CaseloadSection schoolId={schoolId} caseloadR={caseloadR} />
    </div>
  );
}

function CaseloadSection({
  schoolId,
  caseloadR,
}: {
  schoolId: string;
  caseloadR: ReturnType<typeof useResult<SchoolCaseloadWire>>;
}) {
  const t = useTranslations("iep.canonical.schoolWorkspace");
  const tName = useTranslations("iep.canonical");
  const tUnavailable = useTranslations("iep.canonical.queueTable");
  const data = caseloadR.status === "success" ? caseloadR.data : undefined;
  const rows = data?.rows ?? [];
  const truncated = data ? data.total > rows.length : false;
  const unassigned = rows.filter((r) => r.caseManager === null);

  // Assign dialog state — the invoking control is remembered so focus
  // returns to it after the dialog closes (design QA checklist).
  const [assigning, setAssigning] = React.useState<SchoolCaseloadRowWire | null>(null);
  const [candidates, setCandidates] = React.useState<CaseManagerCandidate[] | null>(null);
  const invoker = React.useRef<HTMLElement | null>(null);
  const reload = caseloadR.reload;

  const openAssign = (row: SchoolCaseloadRowWire, el: HTMLElement) => {
    invoker.current = el;
    setAssigning(row);
    if (candidates !== null) return;
    void fetchSchoolStaffPage(schoolId, { limit: 200 }).then((res) => {
      if (res.status !== "success" || !res.data) {
        setCandidates([]);
        return;
      }
      setCandidates(
        res.data.rows
          .filter((s) => !s.deactivatedAt)
          .map((s) => ({ id: s.id, name: s.name ?? s.email ?? s.id, role: "teacher" })),
      );
    });
  };
  const closeAssign = React.useCallback(() => {
    setAssigning(null);
    invoker.current?.focus();
  }, []);

  const assignButton = (row: SchoolCaseloadRowWire, className: string) => (
    <button
      type="button"
      onClick={(e) => openAssign(row, e.currentTarget)}
      className={className}
    >
      {t("assignCta")}
    </button>
  );

  return (
    <section aria-labelledby="caseload-heading" className="flex flex-col gap-2.5">
      <h2 id="caseload-heading" className="text-[14px] font-extrabold text-ink">{t("caseloadHeading")}</h2>
      <p className="text-[12.5px] text-muted-strong">{t("caseloadIntro")}</p>

      {caseloadR.status === "loading" && <TileSkeleton count={2} />}
      {caseloadR.status === "error" && !isCanonicalNotEnabled(caseloadR.error) && (
        <ErrorState title={t("caseloadErrorTitle")} body={caseloadR.error?.message} onRetry={caseloadR.reload} />
      )}
      {caseloadR.status === "success" && (
        rows.length === 0 ? (
          <EmptyState variant="compact" title={t("caseloadEmptyTitle")} body={t("caseloadEmptyBody")} />
        ) : (
          <>
            {truncated && (
              <div className="flex items-start gap-2.5 rounded-[14px] border border-dashed border-default bg-surface px-4 py-3">
                <Info className="mt-0.5 size-4 shrink-0 text-muted-faint" aria-hidden />
                <p className="text-[12.5px] text-muted-strong">{t("truncatedNote", { shown: rows.length, total: data!.total })}</p>
              </div>
            )}

            {unassigned.length > 0 && (
              <section aria-labelledby="caseload-unassigned" className="flex flex-col gap-2 rounded-[16px] border border-amber-200 bg-amber-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id="caseload-unassigned" className="text-[13px] font-extrabold text-amber-900">{t("unassignedHeading")}</h3>
                  <span className="rounded-pill bg-card px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">{t("unassignedCount", { count: unassigned.length })}</span>
                </div>
                <p className="text-[12px] text-amber-900">{t("unassignedIntro")}</p>
                <ul className="flex flex-col gap-1.5">
                  {unassigned.map((row) => (
                    <li key={row.learnerId} className="flex flex-wrap items-center gap-3 rounded-[12px] border border-default bg-card px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-[12.5px] font-extrabold text-ink">{row.learnerName ?? tName("nameUnavailable")}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                          <LifecycleStateChip state={row.lifecycleState} />
                          <span>{row.caseManagerUnavailableReason ?? t("caseManagerUnassigned")}</span>
                        </div>
                      </div>
                      {assignButton(row, "inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-[12px] font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2")}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="overflow-x-auto rounded-input border border-default">
              <table className="w-full min-w-[760px] text-left text-[12.5px]">
                <thead className="bg-surface text-[11px] font-extrabold uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-3 py-2">{t("columns.learner")}</th>
                    <th className="px-3 py-2">{t("columns.caseManager")}</th>
                    <th className="px-3 py-2">{t("columns.lifecycle")}</th>
                    <th className="px-3 py-2">{t("columns.pendingConsents")}</th>
                    <th className="px-3 py-2">{t("columns.unsignedSignatures")}</th>
                    <th className="px-3 py-2">{t("columns.overdueDeadlines")}</th>
                    <th className="px-3 py-2">{t("columns.evidenceGaps")}</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.learnerId} className="border-t border-default">
                      <td className="px-3 py-2 font-bold text-ink-2">{row.learnerName ?? tName("nameUnavailable")}</td>
                      <td className="px-3 py-2 text-ink-2">
                        {row.caseManager ? (
                          t("caseManagerAssigned")
                        ) : (
                          <span className="flex flex-wrap items-center gap-2">
                            <span>{row.caseManagerUnavailableReason ?? tUnavailable("unavailable")}</span>
                            {assignButton(row, "inline-flex min-h-[32px] items-center rounded-pill border border-primary px-3 text-[11.5px] font-extrabold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary")}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2"><LifecycleStateChip state={row.lifecycleState} /></td>
                      <td className="px-3 py-2 text-ink-2">{row.openItems.pendingConsents}</td>
                      <td className="px-3 py-2 text-ink-2">{row.openItems.unsignedRequiredSignatures}</td>
                      <td className="px-3 py-2 text-ink-2">{row.openItems.overdueDeadlines}</td>
                      <td className="px-3 py-2 text-ink-2">{row.evidenceGapCount}</td>
                      <td className="px-3 py-2">
                        <Link href={`/learners/${encodeURIComponent(row.learnerId)}/iep`} className="text-[11.5px] font-extrabold text-primary underline underline-offset-2">
                          {t("openLink")}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      )}

      {assigning && (
        <CaseManagerAssignDialog
          learnerId={assigning.learnerId}
          learnerName={assigning.learnerName ?? tName("nameUnavailable")}
          candidates={candidates}
          currentPersonId={assigning.caseManager?.personId ?? null}
          onClose={closeAssign}
          onAssigned={() => reload()}
        />
      )}
    </section>
  );
}

function TileSkeleton({ count }: { count: number }) {
  return (
    <div aria-hidden className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-[72px] animate-pulse rounded-[16px] bg-slate-100" />
      ))}
    </div>
  );
}
