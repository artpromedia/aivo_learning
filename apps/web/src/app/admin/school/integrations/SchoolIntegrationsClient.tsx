"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  BadgeCheck,
  Circle,
  CircleAlert,
  CircleDashed,
  GraduationCap,
  Info,
  PencilLine,
  RefreshCw,
  Search,
} from "lucide-react";
import * as api from "@/lib/api";
import type { ClassroomLearnerMember, SchoolClassroomRow, SchoolStaffResponse, SchoolTeacherRow } from "@/lib/api";
// Classroom Sync calls ride their own module (the admin-scim pattern): the
// prod-surface-contract checker classifies api.* call sites against defs
// written in lib/api/index.ts itself, so split-module functions are imported
// directly rather than through the barrel.
import {
  confirmCourseMapping,
  getClassroomCourses,
  getClassroomSyncProviders,
  getConnectionHealth,
  ignoreCourseMapping,
  isClassroomSyncDisabled,
  linkSchoolPerson,
  listSchoolPeople,
  unlinkSchoolPerson,
  type ConnectionHealth,
  type ExternalCourse,
  type SchoolPeopleFilter,
  type SchoolPerson,
} from "@/lib/api/classroom-sync";
import type { Result, RosterConnection } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { Loading } from "@/components/states/Loading";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminEmptyPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { Skeleton } from "@/components/states/Skeleton";
import { StaleChip } from "@/components/states/SyncStates";
import {
  ConfidenceBar, MappingStatusChip, ProviderChip, providerLabel,
} from "@/components/classroom-sync/bits";

/**
 * ★School Classroom Sync console (design handoff S1–S4, ADR 0044) — the
 * school-scoped sibling of the district console, reusing its patterns:
 *
 *   Overview (S1)  — read-only connection cards: provider, status truth
 *                    ("Connected" needs a live grant AND ≥1 confirmed
 *                    mapping), mapped-course count, freshness + StaleChip.
 *   Courses (S2/S4)— per-connection course table with mapping chips,
 *                    confidence, last-seen freshness and per-course cursor
 *                    status; confirm/ignore with the school's class picker.
 *   People (S3)    — the unlinked-people queue: link provider identities to
 *                    AIVO learners/teachers, unlink mistakes.
 *
 * Deliberately ABSENT (district-only surface, backend-enforced): connect/
 * reconnect, discovery, bulk-accept, sync policy, history triggers, and data
 * deletion — the hint line says so instead of rendering dead buttons.
 */

const TABS = ["overview", "courses", "people"] as const;
type PageTab = (typeof TABS)[number];

type HealthEntry = { status: "loading" | "error" | "success"; data?: ConnectionHealth };

export function SchoolIntegrationsClient({ schoolId }: { schoolId: string | null }) {
  const t = useTranslations("admin.schoolIntegrations");
  const [tab, setTab] = React.useState<PageTab>("overview");
  const [featureDisabled, setFeatureDisabled] = React.useState(false);
  const markFeatureDisabled = React.useCallback(() => setFeatureDisabled(true), []);

  const integrations = useResult(() => api.getIntegrations(), []);
  const providers = useResult(() => getClassroomSyncProviders(), []);

  const aliveRef = React.useRef(true);
  React.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const rows = integrations.data?.rostering ?? [];
  const instructionalIds = React.useMemo(
    () => new Set((providers.data ?? []).filter((p) => p.instructional).map((p) => p.id)),
    [providers.data],
  );
  const classroomRows = rows.filter((r) => r.provider && instructionalIds.has(r.provider));
  const connectedRows = classroomRows.filter((r) => r.connected && r.remoteConnectionId);

  // Health per connected connection — drives status truth, freshness, and the
  // Courses tab's per-course cursor read. Individual failures render honestly.
  const [health, setHealth] = React.useState<Record<string, HealthEntry>>({});
  const loadHealth = React.useCallback((id: string) => {
    setHealth((prev) => ({ ...prev, [id]: { status: "loading" } }));
    void getConnectionHealth(id).then((res) => {
      if (!aliveRef.current) return;
      if (res.status === "success" && res.data) {
        setHealth((prev) => ({ ...prev, [id]: { status: "success", data: res.data! } }));
      } else {
        if (isClassroomSyncDisabled(res)) setFeatureDisabled(true);
        setHealth((prev) => ({ ...prev, [id]: { status: "error" } }));
      }
    });
  }, []);
  React.useEffect(() => {
    for (const row of connectedRows) {
      const id = row.remoteConnectionId;
      if (!id || health[id] !== undefined) continue;
      loadHealth(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectedRows.map((r) => `${r.id}:${r.connected}`).join(",")]);

  if (integrations.status === "loading" || providers.status === "loading") {
    return <Loading label={t("title")} />;
  }
  if (integrations.status === "error") {
    return (
      <div>
        <AdminPageHeader title={t("title")} lede={t("subtitle")} />
        <AdminUnavailablePanel reference={integrations.error?.ref} onRetry={integrations.reload} />
      </div>
    );
  }

  const tabs: Array<[PageTab, string]> = [
    ["overview", t("tabOverview")], ["courses", t("tabCourses")], ["people", t("tabPeople")],
  ];

  return (
    <div>
      <AdminPageHeader title={t("title")} lede={t("subtitle")} className="mb-0" />

      {/* District-only controls live elsewhere — say so instead of hiding it. */}
      <p className="mt-3 flex max-w-2xl items-start gap-2 rounded-card border border-default bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-muted">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{t("districtHint")}</span>
      </p>

      <div role="tablist" aria-label={t("title")} className="mt-4 flex flex-wrap gap-1 border-b border-default">
        {tabs.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-extrabold",
              tab === key ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink-2")}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {featureDisabled ? (
          <div className="max-w-xl">
            <AdminEmptyPanel title={t("disabledTitle")} body={t("disabledBody")} />
          </div>
        ) : tab === "overview" ? (
          <OverviewTab t={t} classroomRows={classroomRows} health={health} onRetryHealth={loadHealth} />
        ) : tab === "courses" ? (
          <CoursesTab t={t} schoolId={schoolId} connectedRows={connectedRows}
            health={health} onHealthChanged={loadHealth}
            onFeatureDisabled={markFeatureDisabled} />
        ) : (
          <PeopleTab t={t} schoolId={schoolId}
            onFeatureDisabled={markFeatureDisabled} />
        )}
      </div>
    </div>
  );
}

// ── Overview (S1) ───────────────────────────────────────────────────────────

function OverviewTab({
  t, classroomRows, health, onRetryHealth,
}: {
  t: ReturnType<typeof useTranslations>;
  classroomRows: RosterConnection[];
  health: Record<string, HealthEntry>;
  onRetryHealth: (id: string) => void;
}) {
  if (classroomRows.length === 0) {
    return (
      <div className="max-w-xl">
        <AdminEmptyPanel title={t("noConnectionsTitle")} body={t("noConnectionsBody")} />
      </div>
    );
  }
  return (
    <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
      {classroomRows.map((row) => {
        const id = row.remoteConnectionId ?? null;
        const entry = row.connected && id ? health[id] : undefined;
        const h = entry?.data;
        // "Connected" requires a live grant AND ≥1 confirmed mapping — the
        // same truth rule the district console renders.
        const status: "connected" | "finishSetup" | "notConnected" =
          !row.connected || !id ? "notConnected"
          : (h?.mappedCourses ?? 0) >= 1 ? "connected"
          : "finishSetup";
        const stale = h != null && h.staleHours !== null && h.staleHours > 48;
        const needsReauth = Boolean(h && ["reauth_required", "expired", "revoked"].includes(h.status));
        const classworkEnabled = h?.syncMode === "classwork" || h?.syncMode === "classwork_submissions";
        const submissionsEnabled = h?.syncMode === "classwork_submissions";
        return (
          <article key={row.id} aria-label={providerLabel(row.provider)}
            className={cn(
              "rounded-card border border-default bg-card p-4",
              status === "connected" && !needsReauth && "bg-emerald-50/40",
            )}>
            <div className="flex items-center gap-2.5">
              <ProviderChip provider={row.provider} className="size-9 text-base" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-extrabold text-ink">{providerLabel(row.provider)}</div>
                <div className="text-xs font-bold text-muted">
                  {status === "connected" ? <><BadgeCheck className="me-1 inline size-3.5" aria-hidden="true" />{t("statusConnected")}</>
                    : status === "finishSetup" ? <><CircleDashed className="me-1 inline size-3.5" aria-hidden="true" />{t("statusFinishSetup")}</>
                    : <><Circle className="me-1 inline size-3.5" aria-hidden="true" />{t("statusNotConnected")}</>}
                </div>
              </div>
            </div>
            {row.connected && id ? (
              entry?.status === "success" && h ? (
                <div className="mt-3 space-y-1.5 text-xs text-muted">
                  {needsReauth ? (
                    <div
                      role="status"
                      data-testid={`school-reauth-guidance-${row.provider}`}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-amber-900"
                    >
                      <div className="font-extrabold">
                        {t.has("reauthRequiredTitle") ? t("reauthRequiredTitle") : "Reauthorization required"}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-amber-800">
                        {t.has("reauthDistrictOwnerBody")
                          ? t("reauthDistrictOwnerBody")
                          : "Your district administrator owns provider credentials — ask your district administrator to reconnect this integration."}
                      </div>
                    </div>
                  ) : null}
                  <div className="font-bold text-ink-2">
                    {t("mappedCount", { mapped: h.mappedCourses, courses: h.courses })}
                  </div>
                  <div>{t("itemsCount", { count: h.items })}</div>
                  <div className="flex flex-wrap gap-1 pt-0.5 text-[11px]" data-testid={`school-sync-eligibility-${row.provider}`}>
                    <span className="rounded-chip border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-700">
                      {t.has("eligibilityRosterOn") ? t("eligibilityRosterOn") : "Roster: Enabled"}
                    </span>
                    <span className={cn(
                      "rounded-chip border px-1.5 py-0.5 font-bold",
                      classworkEnabled
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-default bg-surface text-muted",
                    )}>
                      {classworkEnabled
                        ? (t.has("eligibilityClassworkOn") ? t("eligibilityClassworkOn") : "Classwork: Enabled")
                        : (t.has("eligibilityClassworkOff") ? t("eligibilityClassworkOff") : "Classwork: District off")}
                    </span>
                    <span className={cn(
                      "rounded-chip border px-1.5 py-0.5 font-bold",
                      submissionsEnabled
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-default bg-surface text-muted",
                    )}>
                      {submissionsEnabled
                        ? (t.has("eligibilitySubmissionsOn") ? t("eligibilitySubmissionsOn") : "Submissions: Enabled")
                        : (t.has("eligibilitySubmissionsOff") ? t("eligibilitySubmissionsOff") : "Submissions: District off")}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{t("lastSuccess")}</span>
                    <span>{h.lastSuccessAt ? new Date(h.lastSuccessAt).toLocaleString() : t("neverSynced")}</span>
                    {stale && h.lastSuccessAt ? <StaleChip updatedAt={h.lastSuccessAt} /> : null}
                  </div>
                </div>
              ) : entry?.status === "error" ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  <span>{t("healthUnavailable")}</span>
                  <button type="button" onClick={() => onRetryHealth(id)}
                    className="font-extrabold text-primary underline-offset-2 hover:underline">
                    {t("retry")}
                  </button>
                </div>
              ) : (
                <div className="mt-3 space-y-2" aria-hidden>
                  <Skeleton className="w-[60%]" />
                  <Skeleton className="w-[45%]" />
                </div>
              )
            ) : (
              <p className="mt-3 text-xs text-muted">{t("notConnectedBody")}</p>
            )}
          </article>
        );
      })}
    </div>
  );
}

// ── Courses (S2 + S4) ───────────────────────────────────────────────────────

function CoursesTab({
  t, schoolId, connectedRows, health, onHealthChanged, onFeatureDisabled,
}: {
  t: ReturnType<typeof useTranslations>;
  schoolId: string | null;
  connectedRows: RosterConnection[];
  health: Record<string, HealthEntry>;
  onHealthChanged: (id: string) => void;
  onFeatureDisabled: () => void;
}) {
  const [picked, setPicked] = React.useState<string | null>(null);
  const connectionId = picked ?? connectedRows[0]?.remoteConnectionId ?? null;

  if (connectedRows.length === 0 || !connectionId) {
    return (
      <div className="max-w-xl">
        <AdminEmptyPanel title={t("noConnectionsTitle")} body={t("noConnectionsBody")} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {connectedRows.length > 1 ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("connectionPicker")}>
          {connectedRows.map((row) => (
            <button key={row.id} type="button" aria-pressed={row.remoteConnectionId === connectionId}
              onClick={() => setPicked(row.remoteConnectionId!)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-extrabold",
                row.remoteConnectionId === connectionId
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-default bg-card text-ink-2 hover:bg-surface",
              )}>
              <ProviderChip provider={row.provider} className="size-5 text-xs" />
              {providerLabel(row.provider)}
            </button>
          ))}
        </div>
      ) : null}
      <CoursesPanel key={connectionId} t={t} schoolId={schoolId} connectionId={connectionId}
        health={health[connectionId]} onHealthChanged={() => onHealthChanged(connectionId)}
        onFeatureDisabled={onFeatureDisabled} />
    </div>
  );
}

function CoursesPanel({
  t, schoolId, connectionId, health, onHealthChanged, onFeatureDisabled,
}: {
  t: ReturnType<typeof useTranslations>;
  schoolId: string | null;
  connectionId: string;
  health: HealthEntry | undefined;
  onHealthChanged: () => void;
  onFeatureDisabled: () => void;
}) {
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [q, setQ] = React.useState("");
  const [query, setQuery] = React.useState("");
  const courses = useResult(() => getClassroomCourses(connectionId, { q: query || undefined }), [connectionId, query]);
  // The school's own classes feed the confirm picker (the district console
  // uses the district-wide list; school admins are pinned to their school).
  const classes = useResult<SchoolClassroomRow[]>(
    () =>
      schoolId
        ? api.listSchoolClassrooms(schoolId)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No school context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<SchoolClassroomRow[]>),
    [schoolId],
  );

  const coursesDisabled = isClassroomSyncDisabled(courses);
  React.useEffect(() => {
    if (coursesDisabled) onFeatureDisabled();
  }, [coursesDisabled, onFeatureDisabled]);

  const act = async (kind: "confirm" | "ignore", mappingId: string, aivoClassId?: string) => {
    const res = kind === "confirm"
      ? await confirmCourseMapping(mappingId, aivoClassId)
      : await ignoreCourseMapping(mappingId);
    if (res.status === "success" && res.data) {
      toast(kind === "confirm" ? t("mappingConfirmed") : t("mappingIgnored"), { tone: "success" });
      courses.reload();
      onHealthChanged();
    } else if (isClassroomSyncDisabled(res)) {
      onFeatureDisabled();
    } else {
      toast(t("actionFailed"), { tone: "error" });
    }
  };

  const cursors = health?.data?.cursors ?? [];

  return (
    <div className="space-y-3">
      <form className="relative" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
        <label className="sr-only" htmlFor="school-csync-course-search">{t("searchCourses")}</label>
        <input id="school-csync-course-search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={t("searchCourses")}
          className="w-56 rounded-sm border border-default bg-card py-1.5 pl-8 pr-3 text-xs text-ink outline-none focus:border-primary" />
      </form>

      {courses.status === "loading" ? (
        <div className="space-y-2" role="status" aria-label={t("tabCourses")}>
          <span className="sr-only">{t("tabCourses")}</span>
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-card border border-default bg-card p-3.5">
              <Skeleton className="w-[40%]" />
              <Skeleton className="mt-2.5 w-[65%]" />
            </div>
          ))}
        </div>
      ) : courses.status === "error" ? (
        <AdminUnavailablePanel onRetry={courses.reload} />
      ) : (courses.data ?? []).length === 0 ? (
        <AdminEmptyPanel title={t("noCourses")} body={t("noCoursesBody")} />
      ) : (
        <ul className="space-y-2">
          {(courses.data ?? []).map((course) => (
            <CourseRow key={course.id} t={t} tc={tc} course={course}
              cursor={cursors.find((c) => c.resourceType === "COURSEWORK" && c.courseKey === course.externalId) ?? null}
              classes={(classes.data ?? []).map((c) => ({ id: c.id, name: c.name }))}
              onConfirm={(mappingId, classId) => void act("confirm", mappingId, classId)}
              onIgnore={(mappingId) => void act("ignore", mappingId)} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** Per-course item-sync cursor state (S4) — symbol + word, never color alone. */
function CourseCursorChip({
  t, cursor,
}: {
  t: ReturnType<typeof useTranslations>;
  cursor: ConnectionHealth["cursors"][number] | null;
}) {
  const chip = "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5  font-extrabold";
  if (!cursor) {
    return (
      <span className={cn(chip, "border-default bg-card text-muted-strong")}>
        <Circle className="size-3.5" aria-hidden="true" />{t("cursorNone")}
      </span>
    );
  }
  const Icon =
    cursor.status === "IDLE" ? BadgeCheck
      : cursor.status === "SYNCING" ? RefreshCw
        : cursor.status === "ERROR" ? CircleAlert
          : Circle;
  const tone =
    cursor.status === "IDLE" ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : cursor.status === "SYNCING" ? "border-sky-200 bg-sky-50 text-sky-800"
    : cursor.status === "ERROR" ? "border-amber-200 bg-amber-50 text-amber-800"
    : "border-default bg-card text-muted-strong";
  const label =
    cursor.status === "IDLE" ? t("cursorIdle")
    : cursor.status === "SYNCING" ? t("cursorSyncing")
    : cursor.status === "ERROR" ? t("cursorError")
    : cursor.status;
  return (
    <span className={cn(chip, tone)}>
      <Icon className="size-3.5" aria-hidden="true" />{label}
    </span>
  );
}

function CourseRow({
  t, tc, course, cursor, classes, onConfirm, onIgnore,
}: {
  t: ReturnType<typeof useTranslations>;
  tc: ReturnType<typeof useTranslations>;
  course: ExternalCourse;
  cursor: ConnectionHealth["cursors"][number] | null;
  classes: Array<{ id: string; name: string }>;
  onConfirm: (mappingId: string, aivoClassId?: string) => void;
  onIgnore: (mappingId: string) => void;
}) {
  const [pickFor, setPickFor] = React.useState<string | null>(null);
  const [classId, setClassId] = React.useState("");
  const active = course.mappings.filter((m) => m.mappingStatus !== "IGNORED");
  return (
    <li className="rounded-card border border-default bg-card p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-extrabold text-ink">{course.name}</span>
        {course.section ? <span className="text-xs text-muted">{course.section}</span> : null}
        <span className="rounded-sm bg-surface px-2 py-0.5  font-bold uppercase text-muted">{course.state}</span>
        <CourseCursorChip t={t} cursor={cursor} />
        <span className="ms-auto  text-muted">
          {course.lastSeenAt
            ? t("seenAt", { date: new Date(course.lastSeenAt).toLocaleDateString() })
            : t("seenNever")}
        </span>
      </div>
      {cursor?.lastError ? (
        <details className="mt-1.5  text-muted">
          <summary className="cursor-pointer font-extrabold text-amber-800">{t("cursorWhy")}</summary>
          <p className="mt-1 font-mono text-xs">{cursor.lastError}</p>
        </details>
      ) : null}
      {active.length === 0 ? (
        <p className="mt-1.5  text-muted">{t("noSuggestion")}</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {active.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-surface px-3 py-2">
              <MappingStatusChip status={m.mappingStatus} />
              <ConfidenceBar confidence={m.confidence} />
              {m.matchReason?.rules?.length ? (
                <details className="text-xs text-muted">
                  <summary className="cursor-pointer font-extrabold">{t("why")}</summary>
                  <ul className="mt-1 list-disc pl-4">
                    {m.matchReason.rules.map((rule, i) => (
                      <li key={i}>{rule.kind}{rule.detail ? ` — ${rule.detail}` : ""}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
              {m.mappingStatus !== "CONFIRMED" ? (
                <span className="ms-auto flex flex-wrap items-center gap-1.5">
                  {pickFor === m.id ? (
                    <>
                      {classes.length === 0 ? (
                        // Nothing to pick — say why instead of an empty select.
                        <span className="text-xs text-muted">{t("noClassesHint")}</span>
                      ) : (
                        <>
                          <label className="sr-only" htmlFor={`school-pick-${m.id}`}>{t("pickClass")}</label>
                          <select id={`school-pick-${m.id}`} value={classId} onChange={(e) => setClassId(e.target.value)}
                            className="rounded-xl border border-default bg-card px-2 py-1  font-bold text-ink">
                            <option value="">{t("pickClass")}</option>
                            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        </>
                      )}
                      <button type="button" disabled={!classId && !m.aivoClassId}
                        onClick={() => onConfirm(m.id, classId || undefined)}
                        className="rounded-sm bg-primary px-2.5 py-1  font-extrabold text-white disabled:opacity-40">
                        {t("confirm")}
                      </button>
                      <button type="button" onClick={() => setPickFor(null)}
                        className="rounded-sm border border-default px-2.5 py-1  font-extrabold text-ink-2">
                        {tc("actions.cancel")}
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button"
                        onClick={() => (m.aivoClassId ? onConfirm(m.id) : setPickFor(m.id))}
                        className="rounded-sm bg-primary px-2.5 py-1  font-extrabold text-white hover:bg-primary-dark">
                        {t("confirm")}
                      </button>
                      <button type="button" onClick={() => onIgnore(m.id)}
                        className="rounded-sm border border-default px-2.5 py-1  font-extrabold text-ink-2 hover:bg-surface">
                        {t("ignore")}
                      </button>
                    </>
                  )}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

// ── People (S3) ─────────────────────────────────────────────────────────────

const FILTERS: SchoolPeopleFilter[] = ["unlinked", "linked", "all"];

function PeopleTab({
  t, schoolId, onFeatureDisabled,
}: {
  t: ReturnType<typeof useTranslations>;
  schoolId: string | null;
  onFeatureDisabled: () => void;
}) {
  const { toast } = useToast();
  const tc = useTranslations("common");
  const [filter, setFilter] = React.useState<SchoolPeopleFilter>("unlinked");
  const people = useResult(() => listSchoolPeople(filter), [filter]);
  const [linkFor, setLinkFor] = React.useState<string | null>(null);
  const [unlinkFor, setUnlinkFor] = React.useState<SchoolPerson | null>(null);
  const [unlinkBusy, setUnlinkBusy] = React.useState(false);

  const peopleDisabled = isClassroomSyncDisabled(people);
  React.useEffect(() => {
    if (peopleDisabled) onFeatureDisabled();
  }, [peopleDisabled, onFeatureDisabled]);

  // Pickers for the link flow — the school's own rosters, loaded once.
  const classes = useResult<SchoolClassroomRow[]>(
    () =>
      schoolId
        ? api.listSchoolClassrooms(schoolId)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No school context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<SchoolClassroomRow[]>),
    [schoolId],
  );
  const teachers = useResult<SchoolStaffResponse>(
    () =>
      schoolId
        ? api.listSchoolTeachers(schoolId)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No school context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<SchoolStaffResponse>),
    [schoolId],
  );

  const doLink = async (person: SchoolPerson, aivoId: string) => {
    const res = await linkSchoolPerson(person.id, aivoId);
    if (res.status === "success" && res.data) {
      toast(t("linkSaved"), { tone: "success" });
      setLinkFor(null);
      people.reload();
      return true;
    }
    if (isClassroomSyncDisabled(res)) {
      onFeatureDisabled();
    } else if (res.status === "error" && res.error?.code === "SVC_404") {
      // The backend 404s a learner id outside this school's tenant.
      toast(t("linkNotFound"), { tone: "error" });
    } else {
      toast(t("actionFailed"), { tone: "error" });
    }
    return false;
  };

  const doUnlink = async () => {
    if (!unlinkFor) return;
    setUnlinkBusy(true);
    const res = await unlinkSchoolPerson(unlinkFor.id);
    setUnlinkBusy(false);
    if (res.status === "success" && res.data) {
      toast(t("unlinkSaved"), { tone: "success" });
      setUnlinkFor(null);
      people.reload();
    } else if (isClassroomSyncDisabled(res)) {
      setUnlinkFor(null);
      onFeatureDisabled();
    } else {
      toast(t("actionFailed"), { tone: "error" });
    }
  };

  const filterLabel = (f: SchoolPeopleFilter) =>
    f === "unlinked" ? t("filterUnlinked") : f === "linked" ? t("filterLinked") : t("filterAll");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("tabPeople")}>
        {FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={cn(
              "rounded-sm border px-3 py-1.5 text-xs font-extrabold",
              filter === f
                ? "border-primary bg-primary/10 text-primary"
                : "border-default bg-card text-ink-2 hover:bg-surface",
            )}>
            {filterLabel(f)}
          </button>
        ))}
      </div>

      {people.status === "loading" ? (
        <div className="space-y-2" role="status" aria-label={t("tabPeople")}>
          <span className="sr-only">{t("tabPeople")}</span>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 rounded-card border border-default bg-card px-4 py-3">
              <div className="size-6 shrink-0 rounded-full bg-surface" aria-hidden />
              <div className="flex-1 space-y-2">
                <Skeleton className="w-[35%]" />
                <Skeleton className="h-2.5 w-[50%]" />
              </div>
            </div>
          ))}
        </div>
      ) : people.status === "error" ? (
        <AdminUnavailablePanel onRetry={people.reload} />
      ) : (people.data ?? []).length === 0 ? (
        filter === "unlinked" ? (
          <AdminEmptyPanel title={t("allLinked")} body={t("allLinkedBody")} />
        ) : (
          <AdminEmptyPanel title={t("noPeople")} body={t("noPeopleBody")} />
        )
      ) : (
        <ul className="space-y-2">
          {(people.data ?? []).map((person) => (
            <PersonRow key={person.id} t={t} person={person}
              linkOpen={linkFor === person.id}
              onLink={() => setLinkFor(linkFor === person.id ? null : person.id)}
              onCancelLink={() => setLinkFor(null)}
              onSubmitLink={(aivoId) => doLink(person, aivoId)}
              onUnlink={() => setUnlinkFor(person)}
              schoolId={schoolId}
              classes={classes.data ?? null}
              teachers={teachers.data?.teachers ?? null} />
          ))}
        </ul>
      )}

      {/* Reassurance the design handoff requires under the queue. */}
      <p className="text-xs text-muted">{t("peopleNote")}</p>

      <ConfirmDialog
        open={unlinkFor !== null}
        onClose={() => setUnlinkFor(null)}
        onConfirm={() => void doUnlink()}
        title={t("unlinkTitle")}
        body={t("unlinkBody")}
        confirmLabel={t("unlink")}
        cancelLabel={tc("actions.cancel")}
        loading={unlinkBusy}
      />
    </div>
  );
}

function PersonRow({
  t, person, linkOpen, onLink, onCancelLink, onSubmitLink, onUnlink, schoolId, classes, teachers,
}: {
  t: ReturnType<typeof useTranslations>;
  person: SchoolPerson;
  linkOpen: boolean;
  onLink: () => void;
  onCancelLink: () => void;
  onSubmitLink: (aivoId: string) => Promise<boolean>;
  onUnlink: () => void;
  schoolId: string | null;
  classes: SchoolClassroomRow[] | null;
  teachers: SchoolTeacherRow[] | null;
}) {
  const student = person.externalType === "student";
  return (
    <li className="rounded-card border border-default bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <ProviderChip provider={person.provider} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-extrabold text-ink">
            {person.name ?? person.externalId}
          </div>
          <div className="truncate  text-muted">
            {person.email ?? person.externalId}
            {person.lastSyncedAt
              ? ` · ${t("syncedAt", { date: new Date(person.lastSyncedAt).toLocaleDateString() })}`
              : ""}
          </div>
        </div>
        {/* Type badge — symbol + word, never color alone. */}
        <span className={cn(
          "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5  font-extrabold",
          student ? "border-sky-200 bg-sky-50 text-sky-800" : "border-indigo-200 bg-indigo-50 text-indigo-800",
        )}>
          {student
            ? <GraduationCap className="size-3.5" aria-hidden="true" />
            : <PencilLine className="size-3.5" aria-hidden="true" />}
          {student ? t("typeStudent") : t("typeTeacher")}
        </span>
        <span className={cn(
          "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5  font-extrabold",
          person.linked
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-amber-200 bg-amber-50 text-amber-800",
        )}>
          {person.linked
            ? <BadgeCheck className="size-3.5" aria-hidden="true" />
            : <Circle className="size-3.5" aria-hidden="true" />}
          {person.linked ? t("linkedChip") : t("unlinkedChip")}
        </span>
        {person.linked ? (
          <button type="button" onClick={onUnlink}
            className="rounded-sm border border-default px-3 py-1.5  font-extrabold text-ink-2 hover:bg-surface">
            {t("unlink")}
          </button>
        ) : (
          <button type="button" onClick={onLink} aria-expanded={linkOpen}
            className="rounded-sm bg-primary px-3 py-1.5  font-extrabold text-white hover:bg-primary-dark">
            {t("link")}
          </button>
        )}
      </div>
      {linkOpen && !person.linked ? (
        <LinkPanel t={t} person={person} schoolId={schoolId} classes={classes} teachers={teachers}
          onCancel={onCancelLink} onSubmit={onSubmitLink} />
      ) : null}
    </li>
  );
}

/**
 * Inline link dialog: a real picker from the school's own rosters (classroom →
 * learner for students, staff directory for teachers) with a paste-an-ID
 * fallback for accounts that aren't in a classroom yet. The Save button posts
 * exactly one aivoId; success is only ever claimed after the server's 2xx.
 */
function LinkPanel({
  t, person, schoolId, classes, teachers, onCancel, onSubmit,
}: {
  t: ReturnType<typeof useTranslations>;
  person: SchoolPerson;
  schoolId: string | null;
  classes: SchoolClassroomRow[] | null;
  teachers: SchoolTeacherRow[] | null;
  onCancel: () => void;
  onSubmit: (aivoId: string) => Promise<boolean>;
}) {
  const tc = useTranslations("common");
  const student = person.externalType === "student";
  const [classroomId, setClassroomId] = React.useState("");
  const [pickedId, setPickedId] = React.useState("");
  const [manualId, setManualId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [roster, setRoster] = React.useState<
    { status: "idle" | "loading" | "error" } | { status: "success"; learners: ClassroomLearnerMember[] }
  >({ status: "idle" });

  React.useEffect(() => {
    if (!student || !classroomId || !schoolId) return;
    let alive = true;
    setRoster({ status: "loading" });
    setPickedId("");
    void api.getSchoolClassroomRoster(schoolId, classroomId).then((res) => {
      if (!alive) return;
      if (res.status === "success" && res.data) {
        setRoster({ status: "success", learners: res.data.learners ?? [] });
      } else {
        setRoster({ status: "error" });
      }
    });
    return () => { alive = false; };
  }, [student, classroomId, schoolId]);

  // Manual entry wins when present (it is the visible, last-touched field).
  const aivoId = manualId.trim() || pickedId;
  const pickerAvailable = schoolId !== null && (student ? classes !== null : teachers !== null);

  const save = async () => {
    if (!aivoId) return;
    setBusy(true);
    const done = await onSubmit(aivoId);
    if (!done) setBusy(false);
  };

  return (
    <div className="mt-3 space-y-2.5 rounded-xl bg-surface p-3.5">
      <div className="text-xs font-extrabold text-ink">
        {student ? t("linkStudentTitle") : t("linkTeacherTitle")}
      </div>
      {pickerAvailable ? (
        student ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor={`link-class-${person.id}`}>{t("pickClassroom")}</label>
            <select id={`link-class-${person.id}`} value={classroomId}
              onChange={(e) => setClassroomId(e.target.value)}
              className="rounded-xl border border-default bg-card px-2 py-1.5 text-xs font-bold text-ink">
              <option value="">{t("pickClassroom")}</option>
              {(classes ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}{c.grade ? ` · ${c.grade}` : ""}</option>
              ))}
            </select>
            {classroomId ? (
              roster.status === "loading" ? (
                <span className="text-xs text-muted">{t("rosterLoading")}</span>
              ) : roster.status === "error" ? (
                <span className="inline-flex items-center gap-1 text-xs text-muted"><AlertTriangle className="size-3.5" aria-hidden="true" />{t("rosterFailed")}</span>
              ) : roster.status === "success" && roster.learners.length === 0 ? (
                <span className="text-xs text-muted">{t("rosterEmpty")}</span>
              ) : roster.status === "success" ? (
                <>
                  <label className="sr-only" htmlFor={`link-learner-${person.id}`}>{t("pickLearner")}</label>
                  <select id={`link-learner-${person.id}`} value={pickedId}
                    onChange={(e) => setPickedId(e.target.value)}
                    className="rounded-xl border border-default bg-card px-2 py-1.5 text-xs font-bold text-ink">
                    <option value="">{t("pickLearner")}</option>
                    {roster.learners.map((l) => (
                      <option key={l.id} value={l.id}>{l.name ?? l.id}{l.gradeLevel ? ` · ${l.gradeLevel}` : ""}</option>
                    ))}
                  </select>
                </>
              ) : null
            ) : null}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor={`link-teacher-${person.id}`}>{t("pickTeacher")}</label>
            <select id={`link-teacher-${person.id}`} value={pickedId}
              onChange={(e) => setPickedId(e.target.value)}
              className="rounded-xl border border-default bg-card px-2 py-1.5 text-xs font-bold text-ink">
              <option value="">{t("pickTeacher")}</option>
              {(teachers ?? []).map((u) => (
                <option key={u.id} value={u.id}>{u.name ?? u.email ?? u.id}</option>
              ))}
            </select>
          </div>
        )
      ) : (
        <p className="text-xs text-muted">{t("noPickerBody")}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs font-bold text-muted" htmlFor={`link-manual-${person.id}`}>
          {pickerAvailable ? t("manualIdOr") : t("manualId")}
        </label>
        <input id={`link-manual-${person.id}`} value={manualId} onChange={(e) => setManualId(e.target.value)}
          placeholder={t("manualIdPlaceholder")}
          className="w-64 rounded-xl border border-default bg-card px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-primary" />
      </div>
      <p className="text-xs leading-relaxed text-muted">
        {student ? t("manualIdHelpStudent") : t("manualIdHelpTeacher")}
      </p>
      <div className="flex gap-2">
        <button type="button" disabled={!aivoId || busy} onClick={() => void save()}
          className="rounded-sm bg-primary px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-primary-dark disabled:opacity-40">
          {t("saveLink")}
        </button>
        <button type="button" disabled={busy} onClick={onCancel}
          className="rounded-sm border border-default px-3.5 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface disabled:opacity-40">
          {tc("actions.cancel")}
        </button>
      </div>
    </div>
  );
}
