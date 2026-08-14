"use client";

/**
 * School SPED workspace (canonical) —
 * design_handoff_iep_agent/01-information-architecture.md
 * `/admin/school/:schoolId/sped`. Distinct from the pre-existing legacy
 * `/admin/school/sped` workspace (components/admin/SchoolSpedWorkspace.tsx),
 * which reads a different, non-canonical data model — this screen reads
 * `getIepSchoolSpedQueues` and `getIepSchoolSpedCaseload` from
 * services/iep-svc, flag-gated by `iep_canonical_cutover`.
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
 *      signed-in staffer's own personal `staff/me/caseload` — a personal
 *      list presented as "the school's" roster would understate who else
 *      has open items. The server caps a page at 200 rows; when the
 *      school's `total` exceeds what was fetched, the honest truncation
 *      note says so rather than silently showing a partial roster as
 *      complete.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import {
  getSchoolSpedQueues,
  getSchoolSpedCaseload,
  isCanonicalNotEnabled,
  type SchoolCaseloadWire,
  type SchoolSpedQueueRow,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "./NotEnabledState";
import { WorkQueueTile, QueueTable, type QueueRow } from "./WorkQueueTile";
import { LifecycleStateChip } from "./LifecycleStateChip";
import { Freshness } from "./Freshness";

/** School-wide roster page size — the server caps `limit` at 200 regardless. */
const CASELOAD_PAGE_SIZE = 200;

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

export function SchoolSpedWorkspaceCanonical({ schoolId }: { schoolId: string }) {
  const t = useTranslations("iep.canonical.schoolWorkspace");
  const queuesR = useResult(() => getSchoolSpedQueues(schoolId), [schoolId]);
  const caseloadR = useResult(() => getSchoolSpedCaseload(schoolId, { limit: CASELOAD_PAGE_SIZE }), [schoolId]);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (queuesR.status === "success") setFetchedAt(Date.now());
  }, [queuesR.status]);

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

      <CaseloadSection caseloadR={caseloadR} />
    </div>
  );
}

function CaseloadSection({
  caseloadR,
}: {
  caseloadR: ReturnType<typeof useResult<SchoolCaseloadWire>>;
}) {
  const t = useTranslations("iep.canonical.schoolWorkspace");
  const tName = useTranslations("iep.canonical");
  const tUnavailable = useTranslations("iep.canonical.queueTable");
  const data = caseloadR.status === "success" ? caseloadR.data : undefined;
  const rows = data?.rows ?? [];
  const truncated = data ? data.total > rows.length : false;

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
                      <td className="px-3 py-2 text-ink-2">{row.caseManager ? t("caseManagerAssigned") : (row.caseManagerUnavailableReason ?? tUnavailable("unavailable"))}</td>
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
