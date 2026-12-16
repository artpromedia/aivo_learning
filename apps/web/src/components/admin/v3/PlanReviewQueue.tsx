"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CountTiles, StatusPill, TableHeader } from "@aivo/admin-ui";
import { getSchoolOverview, type SchoolOverview } from "@/lib/api";
import { getSchoolSpedCaseload, getSchoolSpedQueues, type SchoolCaseloadWire } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import type { Result } from "@/lib/contracts/types";
import { recordPath } from "@/lib/admin-dashboard/navigation";
import {
  schoolEnvelope,
  schoolHeader,
  validSchoolData,
} from "@/lib/admin-dashboard/sources/overview-validation";
import { EscalateIepButton } from "@/components/admin/SpedActions";
import { WORKSPACE_TABS, TAB_ANCHOR } from "@/components/iep-canonical/schoolWorkspaceTabs";
import styles from "./PlanReviewQueue.module.css";

const periods = ["overdue", "due7", "due30", "due120"] as const;
type Period = (typeof periods)[number];
type Filter = Period | "all";
type Review = NonNullable<SchoolOverview["upcomingIepReviews"]>[number];
type QueueData = {
  rows: Review[];
  windows: NonNullable<SchoolOverview["iepWindows"]>;
  source: SchoolOverview["sources"]["schoolIep"];
  roster?: SchoolCaseloadWire;
};
interface Props {
  schoolId: string;
  canonical: boolean;
  legacyAlias: boolean;
  initialFilter?: string;
}

function filterFor(raw?: string): Filter {
  return periods.find((id) => id === raw) ?? "all";
}

function failed(error?: Result<unknown>["error"]): Result<QueueData> {
  return { status: "error", error };
}

async function readReviews({ schoolId, canonical, legacyAlias }: Props): Promise<Result<QueueData>> {
  let roster: SchoolCaseloadWire | undefined;
  if (canonical) {
    // Preserve both school-scoped IEP checks before reading any review names.
    // Do not fall through to a different workspace if either gate refuses.
    const [queues, caseload] = await Promise.all([
      getSchoolSpedQueues(schoolId),
      getSchoolSpedCaseload(schoolId, { limit: 200 }),
    ]);
    if (queues.status !== "success" || !Array.isArray(queues.data)) return failed(queues.error);
    if (caseload.status !== "success" || !Array.isArray(caseload.data?.rows)) return failed(caseload.error);
    roster = caseload.data;
    if (!roster || (!legacyAlias && roster.schoolId !== schoolId)) return failed();
  }
  const overview: Result<SchoolOverview> = await getSchoolOverview(schoolId);
  const data = overview.data;
  if (overview.status !== "success" || !data || !schoolHeader.safeParse(data).success)
    return failed(overview.error);
  if ((!legacyAlias && data.schoolId !== schoolId) || (roster && roster.schoolId !== data.schoolId))
    return failed();
  const source = data.sources.schoolIep;
  if (!schoolEnvelope.safeParse(source).success) return failed();
  if (source.state === "permission_limited" || source.state === "not_configured") {
    return failed({ code: source.state, message: "" });
  }
  const { activeIepGoals, iepWindows: windows, upcomingIepReviews: rows } = data;
  if (
    source.state === "unavailable" ||
    !rows ||
    !windows ||
    windows.windowDays !== 120 ||
    !validSchoolData("schoolIep", { activeIepGoals, windows, upcomingReviews: rows }) ||
    windows.reviewsDue7 > windows.reviewsDue30 ||
    windows.reviewsDue30 > windows.reviewsDue120 ||
    rows.length > windows.reviewsOverdue + windows.reviewsDue120 ||
    (source.state === "empty" && (rows.length || windows.reviewsOverdue || windows.reviewsDue120)) ||
    rows.some(
      (r) =>
        !r.learnerId ||
        !r.learnerName.trim() ||
        typeof r.reviewDate !== "string" ||
        !Number.isFinite(Date.parse(r.reviewDate)),
    )
  )
    return failed();
  return { status: "success", data: { source, rows, windows, roster } };
}

export function PlanReviewQueue(props: Props) {
  const { schoolId, canonical, legacyAlias, initialFilter } = props;
  const locale = useLocale();
  const t = useTranslations("admin.school.pages");
  const dash = useTranslations("admin.dashboard");
  const ws = useTranslations("iep.canonical.schoolWorkspace");
  const common = useTranslations("common");
  const [selected, setSelected] = useState<Filter>(() => filterFor(initialFilter));
  const [query, setQuery] = useState("");
  const result = useResult(() => readReviews(props), [schoolId, canonical, legacyAlias]);
  useEffect(() => {
    setSelected(filterFor(initialFilter));
  }, [initialFilter]);

  function select(id: string) {
    const next = filterFor(id);
    setSelected(next);
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("filter");
    else url.searchParams.set("filter", next);
    // Search is local. A learner name must never enter browser history.
    window.history.replaceState(window.history.state, "", url);
  }

  const heading = (
    <>
      <nav aria-label={ws("tabsLabel")}>
        {WORKSPACE_TABS.map((tab) => (
          <Link
            key={tab}
            prefetch={false}
            aria-current={tab === "deadlines" ? "page" : undefined}
            href={`/admin/school/${encodeURIComponent(schoolId)}/sped?tab=${tab}#${TAB_ANCHOR[tab]}`}
          >
            {ws(`tabs.${tab}`)}
          </Link>
        ))}
      </nav>
      <h1>{dash("action.openReviews")}</h1>
    </>
  );
  const retry = (
    <button type="button" onClick={result.reload} disabled={result.isFetching}>
      {common("actions.tryAgain")}
    </button>
  );
  const data = result.data;
  if (result.status !== "success" || !data || result.isFetching) {
    const code = result.error?.code ?? "";
    const denied = [
      "SVC_401",
      "SVC_403",
      "UNAUTHENTICATED",
      "FORBIDDEN",
      "UNAUTHORIZED",
      "IEP_CAPABILITY_REQUIRED",
      "permission_limited",
    ].includes(code);
    const loading = result.status === "loading" || result.isFetching;
    const unconfigured = code === "not_configured";
    return (
      <section className={styles.queue} id="queue-detail">
        {heading}
        <div className={styles.notice} role={loading ? "status" : "alert"}>
          {loading ? (
            common("states.loading")
          ) : denied ? (
            dash("state.permissionLimited")
          ) : unconfigured ? (
            dash("state.notConfigured")
          ) : (
            <>
              <span>{dash("state.unavailable")}</span>
              {retry}
            </>
          )}
        </div>
      </section>
    );
  }

  const { rows, windows, source, roster } = data;
  const asOf = source.snapshotAt ?? source.readAt;
  const total = windows.reviewsOverdue + windows.reviewsDue120;
  const capped = total > rows.length;
  const number = new Intl.NumberFormat(locale);
  const when = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const labels = {
    overdue: dash("label.overdue"),
    due7: t("reviewWindow", { days: number.format(7) }),
    due30: t("reviewWindow", { days: number.format(30) }),
    due120: t("reviewWindow", { days: number.format(120) }),
  };
  // The service uses half-open time windows. Its rounded daysUntilReview
  // can put a row just inside a boundary on the wrong side of it.
  const delta = (row: Review) => Date.parse(row.reviewDate) - Date.parse(asOf);
  const term = query.trim().toLocaleLowerCase(locale);
  const matching = rows.filter((row) => row.learnerName.toLocaleLowerCase(locale).includes(term));
  function inWindow(key: Filter, records = matching) {
    if (key === "all") return records;
    if (key === "overdue") return records.filter((row) => delta(row) < 0);
    const end = { due7: 7, due30: 30, due120: 120 }[key] * 86_400_000;
    return records.filter((row) => delta(row) >= 0 && delta(row) < end);
  }
  const visible = inWindow(selected);
  const totals = {
    all: total,
    overdue: windows.reviewsOverdue,
    due7: windows.reviewsDue7,
    due30: windows.reviewsDue30,
    due120: windows.reviewsDue120,
  };
  const summary = dash("queue.showing", {
    shown: number.format(visible.length),
    total: number.format(totals[selected]),
  });
  const unavailable = dash("state.unavailable");
  const states = {
    unavailable,
    permission_limited: dash("state.permissionLimited"),
    not_configured: dash("state.notConfigured"),
    empty: dash("state.empty"),
    partial: dash("state.partial"),
    stale: dash("state.stale"),
    estimated: dash("state.estimated"),
    small_group: unavailable,
    protects_other_group: unavailable,
    below_source_threshold: unavailable,
  };
  return (
    <section className={styles.queue} id="queue-detail">
      {heading}
      <p>
        {dash("category.iep_compliance")} ·{" "}
        <time dateTime={asOf}>{dash("freshness.dataFrom", { time: when.format(Date.parse(asOf)) })}</time>
      </p>
      {(source.state === "stale" || source.state === "partial") && (
        <div className={styles.notice} role="status">
          <span>{source.state === "stale" ? dash("state.stale") : dash("state.partial")}</span>
          {retry}
        </div>
      )}
      {capped && (
        <p className={styles.notice}>
          {t("reviewPartial")}{" "}
          {dash("queue.showing", { shown: number.format(rows.length), total: number.format(total) })}
        </p>
      )}
      <CountTiles
        label={ws("tabs.deadlines")}
        selected={selected}
        allId="all"
        onSelect={select}
        states={states}
        format={number.format}
        announcement={`${selected === "all" ? dash("action.openReviews") : labels[selected]} · ${number.format(visible.length)}`}
        items={periods.map((id) => {
          const count = inWindow(id).length;
          // Search is deliberately scoped to loaded records. In a capped
          // window, even an empty preview cannot prove the total is zero.
          const incomplete = source.state === "partial" || (capped && inWindow(id, rows).length < totals[id]);
          return {
            id,
            label: labels[id],
            count: { state: incomplete ? "partial" : "ok", value: count },
            tone: id === "overdue" ? "danger" : id === "due7" ? "warn" : undefined,
          };
        })}
      />
      <div className={styles.panel}>
        <TableHeader
          title={dash("queue.cell.obligationIep")}
          search={
            <input
              type="search"
              aria-label={t("reviewSearch")}
              placeholder={t("reviewSearch")}
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          }
          seeAll={
            <button
              type="button"
              onClick={() => {
                setQuery("");
                select("all");
              }}
            >
              {t("reviewClear")}
            </button>
          }
        />
        <p>{summary}</p>
        {visible.length === 0 ? (
          <p>{total === 0 && source.state !== "partial" ? t("spedReviewsEmpty") : t("reviewNoMatch")}</p>
        ) : (
          <table role="table" aria-label={dash("action.openReviews")}>
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">
                  {t("spedReviewsLearnerCol")}
                </th>
                <th role="columnheader" scope="col">
                  {t("spedReviewsDueCol")}
                </th>
                <th role="columnheader" scope="col">
                  {t("spedReviewsStatusCol")}
                </th>
                <th role="columnheader" scope="col">
                  {canonical ? ws("columns.caseManager") : t("spedReviewsActionsCol")}
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {visible.map((row) => {
                const href = recordPath("/learners", row.learnerId, "/iep");
                const manager = roster?.rows.find((entry) => entry.learnerId === row.learnerId);
                const overdue = delta(row) < 0;
                const label = overdue
                  ? labels.overdue
                  : row.daysUntilReview === 0
                    ? t("spedReviewsDueToday")
                    : t("spedReviewsDueIn", { days: row.daysUntilReview });
                return (
                  <tr key={row.learnerId} role="row">
                    <th scope="row" role="rowheader">
                      {href ? (
                        <Link prefetch={false} href={href}>
                          <bdi>{row.learnerName}</bdi>
                        </Link>
                      ) : (
                        <bdi>{row.learnerName}</bdi>
                      )}
                    </th>
                    <td role="cell">
                      <time dateTime={row.reviewDate}>{date.format(Date.parse(row.reviewDate))}</time>
                    </td>
                    <td role="cell">
                      <StatusPill
                        label={label}
                        tone={overdue ? "danger" : row.daysUntilReview <= 7 ? "warn" : "neutral"}
                      />
                    </td>
                    <td role="cell">
                      {canonical ? (
                        <>
                          <span className={styles.mobileLabel} aria-hidden="true">
                            {ws("columns.caseManager")}
                          </span>
                          {!manager || manager.caseManagerUnavailableReason
                            ? unavailable
                            : manager.caseManager
                              ? ws("caseManagerAssigned")
                              : ws("caseManagerUnassigned")}
                        </>
                      ) : (
                        href && <EscalateIepButton schoolId={schoolId} learnerId={row.learnerId} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
