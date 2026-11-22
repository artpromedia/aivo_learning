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
  isCanonicalRetired,
  isSupportReasonRequired,
  type SchoolCaseloadRowWire,
  type SchoolCaseloadWire,
  type SchoolSpedQueueRow,
} from "@/lib/api/iepCanonical";
import { fetchSchoolStaffPage } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "./NotEnabledState";
import { WorkQueueTile, QueueTable, type QueueRow } from "./WorkQueueTile";
import { LifecycleStateChip } from "./LifecycleStateChip";
import { Freshness } from "./Freshness";
import { CaseManagerAssignDialog, type CaseManagerCandidate } from "./CaseManagerAssignDialog";
import { TAB_ANCHOR, WORKSPACE_TABS, type WorkspaceTab } from "./schoolWorkspaceTabs";

function isUnauthorizedError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_401" ||
    error.code === "UNAUTHENTICATED" ||
    error.code === "UNAUTHORIZED" ||
    error.ref === "AIVO-IEP-CANONICAL-401"
  );
}

function isForbiddenError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  if (isSupportReasonRequired(error)) return false;
  return (
    error.code === "SVC_403" ||
    error.code === "FORBIDDEN" ||
    error.code === "IEP_CAPABILITY_REQUIRED" ||
    error.ref === "AIVO-IEP-CANONICAL-403"
  );
}

/** School-wide roster page size — the server caps `limit` at 200 regardless. */
const CASELOAD_PAGE_SIZE = 200;

// Tab vocabulary lives in a server-safe module (schoolWorkspaceTabs.ts) so the
// server page can normalize `?tab=` without calling into this client module.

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
  const [submittedSupportReason, setSubmittedSupportReason] = React.useState<string | undefined>(undefined);

  React.useEffect(() => {
    setSubmittedSupportReason(undefined);
  }, [schoolId]);

  const queuesR = useResult(() => getSchoolSpedQueues(schoolId), [schoolId], { identity: schoolId });
  const caseloadR = useResult(
    () =>
      getSchoolSpedCaseload(schoolId, {
        limit: CASELOAD_PAGE_SIZE,
        ...(submittedSupportReason ? { supportReason: submittedSupportReason } : {}),
      }),
    [schoolId, submittedSupportReason],
    { identity: [schoolId, submittedSupportReason ?? ""] },
  );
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
    if (isCanonicalRetired(queuesR.error)) {
      return (
        <div className="mx-auto max-w-lg p-5">
          <div role="alert" className="rounded-lg border border-default bg-card p-5">
            <h1 className="text-sm font-extrabold text-ink">This school SPED workspace route has been retired</h1>
            <p className="mt-1.5 text-xs text-ink-2">
              {queuesR.error?.message || "This canonical school SPED route has been retired."}
            </p>
          </div>
        </div>
      );
    }
    if (isUnauthorizedError(queuesR.error)) {
      return (
        <div className="mx-auto max-w-md p-5">
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-5">
            <h1 className="text-sm font-extrabold text-amber-950">Your session has expired</h1>
            <p className="mt-1.5 text-xs text-amber-900">
              Please log in again to load this school&apos;s SPED queues and caseload.
            </p>
            <Link
              href="/signin"
              className="mt-3 inline-flex min-h-[40px] items-center rounded-pill bg-action px-4 text-xs font-extrabold text-white"
            >
              Log in again
            </Link>
          </div>
        </div>
      );
    }
    if (isForbiddenError(queuesR.error)) {
      return (
        <div className="mx-auto max-w-md p-5">
          <PermissionDenied
            title="You don't have access to this school SPED workspace"
            body="Viewing this school's SPED queues requires a verified school assignment or authorized district role. This access attempt was logged."
          />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg p-5">
        <ErrorState title={t("loadErrorTitle")} onRetry={queuesR.reload} />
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
          <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
          <p className="text-sm text-ink-2">{t("subtitle", { schoolId })}</p>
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
            className={`inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${
              tab === key ? "border-action text-action" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {t(`tabs.${key}`)}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="queues-heading" className="flex flex-col gap-2.5">
        <h2 id="queues-heading" className="font-heading text-base font-bold text-ink">{t("queuesHeading")}</h2>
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

      <CaseloadSection
        schoolId={schoolId}
        caseloadR={caseloadR}
        submittedSupportReason={submittedSupportReason}
        onSubmitSupportReason={(reason) => {
          if (reason === submittedSupportReason) {
            caseloadR.reload();
          } else {
            setSubmittedSupportReason(reason);
          }
        }}
      />
    </div>
  );
}

function CaseloadSection({
  schoolId,
  caseloadR,
  submittedSupportReason,
  onSubmitSupportReason,
}: {
  schoolId: string;
  caseloadR: ReturnType<typeof useResult<SchoolCaseloadWire>>;
  submittedSupportReason: string | undefined;
  onSubmitSupportReason: (reason: string) => void;
}) {
  const t = useTranslations("iep.canonical.schoolWorkspace");
  const tName = useTranslations("iep.canonical");
  const tUnavailable = useTranslations("iep.canonical.queueTable");
  const data = caseloadR.status === "success" ? caseloadR.data : undefined;
  const rows = data?.rows ?? [];
  const truncated = data ? data.total > rows.length : false;
  const unassigned = rows.filter((r) => r.caseManager === null);

  // Purpose-audited support reason form state (sent as x-support-reason).
  const [reasonDraft, setReasonDraft] = React.useState(submittedSupportReason ?? "");
  const [reasonError, setReasonError] = React.useState<string | null>(null);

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

  const handleSupportReasonSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reasonDraft.trim();
    if (!trimmed) {
      setReasonError("Enter a clear operational or audit purpose before continuing.");
      return;
    }
    setReasonError(null);
    onSubmitSupportReason(trimmed);
  };

  return (
    <section aria-labelledby="caseload-heading" className="flex flex-col gap-2.5">
      <h2 id="caseload-heading" className="font-heading text-base font-bold text-ink">{t("caseloadHeading")}</h2>
      <p className="text-xs text-muted-strong">{t("caseloadIntro")}</p>

      {caseloadR.status === "loading" && <TileSkeleton count={2} />}
      {caseloadR.status === "error" && !isCanonicalNotEnabled(caseloadR.error) && (
        isSupportReasonRequired(caseloadR.error) ? (
          <form
            onSubmit={handleSupportReasonSubmit}
            aria-label="Purpose-audited caseload drill-down"
            className="flex flex-col gap-3 rounded-md border border-amber-300 bg-amber-50 p-4"
          >
            <div>
              <h3 className="text-sm font-extrabold text-amber-950">Purpose-audited drill-down required</h3>
              <p className="mt-1 text-xs text-amber-900">
                Accessing this school&apos;s learner-level SPED caseload from a district or support role requires a recorded purpose. Your reason is sent in the <code className="font-mono">x-support-reason</code> header and logged in the immutable audit trail.
              </p>
            </div>
            <label htmlFor="school-support-reason" className="flex flex-col gap-1 text-xs font-bold text-amber-950">
              Support or oversight purpose
              <textarea
                id="school-support-reason"
                value={reasonDraft}
                onChange={(e) => setReasonDraft(e.target.value)}
                rows={2}
                placeholder="e.g. Annual IDEA compliance audit for School s1 — ticket #4182"
                className="rounded-input border border-amber-300 bg-card px-3 py-2 text-sm font-normal text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              />
            </label>
            {reasonError && (
              <p role="alert" className="text-xs font-bold text-red-700">{reasonError}</p>
            )}
            <button
              type="submit"
              className="w-fit rounded-sm bg-action px-4 py-2 text-xs font-bold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              Continue with audited reason
            </button>
          </form>
        ) : isCanonicalRetired(caseloadR.error) ? (
          <div role="alert" className="rounded-md border border-default bg-card p-4 text-xs text-ink-2">
            <div className="font-extrabold text-ink">School caseload route retired</div>
            <p className="mt-1">{caseloadR.error?.message || "This canonical caseload route has been retired."}</p>
          </div>
        ) : isUnauthorizedError(caseloadR.error) ? (
          <div role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <div className="font-extrabold text-amber-950">Your session has expired</div>
            <p className="mt-1">Please log in again to load the school caseload roster.</p>
            <Link href="/signin" className="mt-2 inline-block font-bold text-action underline underline-offset-2">
              Log in again
            </Link>
          </div>
        ) : isForbiddenError(caseloadR.error) ? (
          <PermissionDenied
            title="You don't have access to this school's caseload roster"
            body="Viewing this school's learner-level caseload requires a durable school assignment or authorized district role. This access attempt was logged."
          />
        ) : (
          <ErrorState title={t("caseloadErrorTitle")} onRetry={caseloadR.reload} />
        )
      )}
      {caseloadR.status === "success" && (
        <>
          {submittedSupportReason && (
            <div role="status" className="rounded-md border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs text-sky-950">
              <span className="font-extrabold">Audited drill-down active</span> — recorded purpose: {submittedSupportReason}
            </div>
          )}
          {rows.length === 0 ? (
            <EmptyState variant="compact" title={t("caseloadEmptyTitle")} body={t("caseloadEmptyBody")} />
          ) : (
            <>
              {truncated && (
                <div className="flex items-start gap-2.5 rounded-md border border-default bg-surface px-4 py-3">
                  <Info className="mt-0.5 size-4 shrink-0 text-muted-faint" aria-hidden />
                  <p className="text-xs text-muted-strong">{t("truncatedNote", { shown: rows.length, total: data!.total })}</p>
                </div>
              )}

            {unassigned.length > 0 && (
              <section aria-labelledby="caseload-unassigned" className="flex flex-col gap-2 rounded-md border border-amber-200 bg-amber-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id="caseload-unassigned" className="text-sm font-extrabold text-amber-900">{t("unassignedHeading")}</h3>
                  <span className="rounded-sm bg-card px-2.5 py-0.5 text-xs font-extrabold text-amber-900">{t("unassignedCount", { count: unassigned.length })}</span>
                </div>
                <p className="text-xs text-amber-900">{t("unassignedIntro")}</p>
                <ul className="flex flex-col gap-1.5">
                  {unassigned.map((row) => (
                    <li key={row.learnerId} className="flex flex-wrap items-center gap-3 rounded-md border border-default bg-card px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-ink">{row.learnerName ?? tName("nameUnavailable")}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <LifecycleStateChip state={row.lifecycleState} />
                          <span>{row.caseManagerUnavailableReason ?? t("caseManagerUnassigned")}</span>
                        </div>
                      </div>
                      {assignButton(row, "inline-flex min-h-11 items-center rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action")}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="overflow-x-auto rounded-md border border-default">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="bg-surface text-xs font-semibold text-muted">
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
                            {assignButton(row, "inline-flex min-h-9 items-center rounded-sm border border-action px-3 text-xs font-semibold text-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action")}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2"><LifecycleStateChip state={row.lifecycleState} /></td>
                      <td className="px-3 py-2 text-ink-2">{row.openItems.pendingConsents}</td>
                      <td className="px-3 py-2 text-ink-2">{row.openItems.unsignedRequiredSignatures}</td>
                      <td className="px-3 py-2 text-ink-2">{row.openItems.overdueDeadlines}</td>
                      <td className="px-3 py-2 text-ink-2">{row.evidenceGapCount}</td>
                      <td className="px-3 py-2">
                        <Link href={`/learners/${encodeURIComponent(row.learnerId)}/iep`} className="text-xs font-semibold text-action underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
                          {t("openLink")}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        </>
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
        <div key={i} className="h-[72px] animate-pulse rounded-md border border-default bg-surface" />
      ))}
    </div>
  );
}
