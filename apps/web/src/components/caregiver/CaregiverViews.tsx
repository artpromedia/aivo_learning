"use client";

/**
 * Caregiver views — parity surfaces with the parent app, gated by the
 * effective learner-scoped permission set.
 *
 * Why one file: each view is a thin permission-gated wrapper around the
 * parent app's data hooks. Co-locating them keeps the imports and shared
 * patterns (loading state, access banner, learner switcher) consistent
 * and is easier to audit than 10 separate route files.
 */

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { Result } from "@/lib/contracts/types";
import { useToast } from "@/components/primitives/Toast";
import { downloadPdf } from "@/lib/download";
import { formatDate } from "@/lib/time";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { CaregiverAccessBanner } from "./CaregiverAccessBanner";
import { LearnerSwitcher } from "./LearnerSwitcher";
import { PermissionGuarded } from "./PermissionGuarded";
import { useCaregiverScope } from "./CaregiverScope";
import { LessonShellSummariesSection } from "@/components/parent/views/LessonShellSummaryCard";
import { CarePage, CarePageHeader, CareSection, CareState } from "@/components/care-workspace/CarePage";

function NoAccessSplash() {
  const t = useTranslations("caregiver");
  return (
    <CareState kind="denied" title={t("noAccessTitle")} body={t("noAccessBody")} />
  );
}

function ReadUnavailable({ code, retry }: { code?: string; retry: () => void }) {
  const t = useTranslations();
  return (
    <CareState
      kind="unavailable"
      code={code}
      title={t("errors.unavailable")}
      onRetry={retry}
      retryLabel={t("common.actions.tryAgain")}
    />
  );
}

const EXACT_RECORD_QUERY_KEYS = ["learner", "assignment", "session", "goal", "grant"] as const;

function useCaregiverExactRoute(recordKey: "assignment" | "session") {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const queryString = search.toString();
  const scope = useCaregiverScope();
  const [unpinned, setUnpinned] = React.useState(false);
  const [attemptedLearnerId, setAttemptedLearnerId] = React.useState<string | null>(null);
  const [selectionFailureId, setSelectionFailureId] = React.useState<string | null>(null);
  const lastAppliedRequestedLearnerId = React.useRef<string | null>(null);
  const requestedFromUrl = search.get("learner");
  const requestedLearnerId = unpinned ? null : requestedFromUrl;
  const requestedGranted = Boolean(
    requestedFromUrl &&
      scope.learners.some((learner) => learner.learnerId === requestedFromUrl),
  );

  React.useEffect(() => {
    if (unpinned) return;
    if (!requestedFromUrl) {
      lastAppliedRequestedLearnerId.current = null;
      setAttemptedLearnerId(null);
      setSelectionFailureId(null);
      return;
    }
    if (
      scope.status !== "ready" ||
      lastAppliedRequestedLearnerId.current === requestedFromUrl
    ) {
      return;
    }
    lastAppliedRequestedLearnerId.current = requestedFromUrl;
    setAttemptedLearnerId(requestedFromUrl);
    if (!requestedGranted) {
      setSelectionFailureId(requestedFromUrl);
      return;
    }
    setSelectionFailureId(null);
    if (scope.activeLearnerId !== requestedFromUrl) {
      scope.setActiveLearnerId(requestedFromUrl);
    }
  }, [
    unpinned,
    requestedFromUrl,
    requestedGranted,
    scope.status,
    scope.activeLearnerId,
    scope.learners,
    scope,
    scope.setActiveLearnerId,
  ]);

  React.useEffect(() => {
    if (
      unpinned &&
      !EXACT_RECORD_QUERY_KEYS.some((key) => search.has(key))
    ) {
      setUnpinned(false);
    }
  }, [unpinned, queryString, search]);

  const selectionUnavailable = Boolean(
    requestedLearnerId &&
      scope.status === "ready" &&
      (!requestedGranted ||
        selectionFailureId === requestedLearnerId ||
        (attemptedLearnerId === requestedLearnerId &&
          scope.activeLearnerId !== requestedLearnerId)),
  );
  const selectionLoading = Boolean(
    requestedLearnerId &&
      requestedGranted &&
      scope.activeLearnerId !== requestedLearnerId &&
      attemptedLearnerId !== requestedLearnerId,
  );
  const attemptedSelectionFailed = Boolean(
    unpinned &&
      attemptedLearnerId &&
      scope.status === "ready" &&
      scope.activeLearnerId !== attemptedLearnerId,
  );

  const selectLearner = React.useCallback(
    (learnerId: string) => {
      setUnpinned(true);
      setAttemptedLearnerId(learnerId);
      setSelectionFailureId(null);
      scope.setActiveLearnerId(learnerId);
      const params = new URLSearchParams(queryString);
      for (const key of EXACT_RECORD_QUERY_KEYS) params.delete(key);
      const query = params.toString();
      router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
    },
    [pathname, queryString, router, scope],
  );

  return {
    requestedLearnerId,
    requestedRecordId: unpinned ? null : search.get(recordKey),
    selectionLoading,
    selectionUnavailable: selectionUnavailable || attemptedSelectionFailed,
    selectionLabelId: requestedLearnerId ?? (attemptedSelectionFailed ? attemptedLearnerId : null),
    selectLearner,
  };
}

function PageFrame({
  title,
  subtitle,
  learnerId,
  selectionLoading = false,
  selectionUnavailable = false,
  onLearnerSelect,
  children,
}: {
  title: string;
  subtitle?: string;
  learnerId?: string | null;
  selectionLoading?: boolean;
  selectionUnavailable?: boolean;
  onLearnerSelect?: (learnerId: string) => void;
  children: React.ReactNode;
}) {
  const tc = useTranslations("common");
  const {
    status,
    activeLearner,
    nameFor,
    reload,
  } = useCaregiverScope();
  const learnerName = learnerId ? nameFor(learnerId) ?? tc("nameUnavailable") : null;
  return (
    <CarePage>
      <CarePageHeader
        title={
          selectionUnavailable
            ? `${title} · ${nameFor(learnerId ?? "") ?? tc("nameUnavailable")}`
            : learnerName
              ? `${title} · ${learnerName}`
              : title
        }
        description={subtitle}
      />
      {status === "loading" || selectionLoading ? (
        <Loading label={tc("states.loading")} card />
      ) : status === "error" ? (
        <ErrorState title={tc("states.errorTitle")} onRetry={reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      ) : selectionUnavailable ? (
        <>
          <LearnerSwitcher onSelect={onLearnerSelect} />
          <EmptyState title={tc("states.notFoundTitle")} body={tc("states.notFoundBody")} />
        </>
      ) : status === "no-access" ? (
        <NoAccessSplash />
      ) : (
        <>
          <CaregiverAccessBanner learnerLabel={learnerId ? (nameFor(learnerId) ?? tc("aLearner")) : activeLearner?.learnerId} />
          <LearnerSwitcher onSelect={onLearnerSelect} />
          <div>{children}</div>
        </>
      )}
    </CarePage>
  );
}

/** Helper that wires a `useResult` query against the active learner id. */
function useActiveLearnerResult<T>(
  fn: (id: string) => Promise<Result<T>>,
  requestedLearnerId?: string | null,
) {
  const { status, activeLearnerId, learners } = useCaregiverScope();
  const requestedGranted = requestedLearnerId
    ? learners.some((learner) => learner.learnerId === requestedLearnerId)
    : true;
  const id = requestedLearnerId
    ? (requestedGranted ? requestedLearnerId : "")
    : (activeLearnerId ?? "");
  // Stay pending only while the scope itself is resolving (firing with an
  // empty id would 404 at family-svc, e.g. `/api/family/learners//mastery`).
  // Once the scope settles with no learner, resolve empty so each view's real
  // empty state renders instead of a spinner that never ends.
  return useResult<T>(
    () => (id ? fn(id) : Promise.resolve({ status: "success" as const, data: undefined })),
    [id, status],
    // GL-F10: no request while the scope resolves (nothing to fetch yet), and
    // the learner is the request's identity, so a caregiver switching between
    // learners can never be shown the previous learner's data.
    { enabled: Boolean(id) || status !== "loading", identity: id },
  );
}

/** Real learner/inviter labels for page subtitles — never canned English,
 *  and never a learner id dressed up as a name. */
function useScopeNames(requestedLearnerId?: string | null) {
  const tc = useTranslations("common");
  const { activeLearner, invitingParentName, nameFor } = useCaregiverScope();
  const learner = requestedLearnerId
    ? nameFor(requestedLearnerId)
    : (activeLearner ? nameFor(activeLearner.learnerId) : null);
  return {
    learner: learner ?? tc("aLearner"),
    inviter: invitingParentName ?? tc("theParent"),
  };
}

// ── progress ─────────────────────────────────────────────────────────────
export function CaregiverProgressView() {
  const t = useTranslations("caregiver.progress");
  return (
    <PageFrame title={t("title")} subtitle={t("subtitle", useScopeNames())}>
      <PermissionGuarded permission="caregiver.progress.view">
        <ProgressContent />
      </PermissionGuarded>
    </PageFrame>
  );
}

function ProgressContent() {
  const tc = useTranslations("common");
  const t = useTranslations("caregiver.progress");
  const mastery = useActiveLearnerResult((id) => api.getMasteryMap(id));
  if (mastery.status === "loading") return <Loading label={tc("states.loading")} card={false} />;
  if (mastery.status === "error") return <ErrorState code={mastery.error?.code} title={t("errorTitle")} onRetry={mastery.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  if (!mastery.data) return <EmptyState title={t("empty")} body="" />;
  return (
    <div className="rounded-lg border border-default bg-card p-5 ">
      <div className="mb-3 font-heading text-base font-bold text-ink">{t("masteryTitle")}</div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {(mastery.data as any).bySubject?.map((s: any) => (
          <div key={s.subject} className="rounded-lg border border-default bg-card px-4 py-3">
            <div className="text-xs font-extrabold uppercase tracking-[0.08em] text-muted">{s.subject}</div>
            <div className="mt-1 text-xl font-bold text-action">{s.pct}%</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── assignments ──────────────────────────────────────────────────────────
export function CaregiverAssignmentsView() {
  const t = useTranslations("caregiver.assignments");
  const route = useCaregiverExactRoute("assignment");
  const requestedLearnerId = route.requestedLearnerId;
  const requestedAssignmentId = route.requestedRecordId;
  return (
    <PageFrame
      title={t("title")}
      subtitle={t("subtitle", useScopeNames(requestedLearnerId))}
      learnerId={route.selectionLabelId ?? requestedLearnerId}
      selectionLoading={route.selectionLoading}
      selectionUnavailable={route.selectionUnavailable}
      onLearnerSelect={route.selectLearner}
    >
      <PermissionGuarded permission="caregiver.assignments.view" requestedLearnerId={requestedLearnerId}>
        <AssignmentsContent requestedLearnerId={requestedLearnerId} requestedAssignmentId={requestedAssignmentId} />
      </PermissionGuarded>
    </PageFrame>
  );
}

function AssignmentsContent({ requestedLearnerId, requestedAssignmentId }: { requestedLearnerId: string | null; requestedAssignmentId: string | null }) {
  const tc = useTranslations("common");
  const t = useTranslations("caregiver.assignments");
  const hw = useActiveLearnerResult((id) => api.listHomework(id), requestedLearnerId);
  if (hw.status === "loading") return <Loading label={tc("states.loading")} card={false} />;
  if (hw.status === "error") return <ErrorState code={hw.error?.code} title={t("errorTitle")} onRetry={hw.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  const list = (hw.data as any[]) ?? [];
  const exact = requestedAssignmentId ? list.filter((assignment) => assignment.id === requestedAssignmentId) : list;
  if (requestedAssignmentId && exact.length === 0) {
    return <EmptyState title={tc("states.notFoundTitle")} body={tc("states.notFoundBody")} />;
  }
  if (exact.length === 0) return <EmptyState title={t("empty")} body="" />;
  return (
    <ul className="space-y-3">
      {exact.map((a: any) => {
        const status = String(a.status ?? "").replaceAll("_", " ");
        const details = Number.isFinite(a.problemCount)
          ? `${a.problemCount} problems${a.adaptedCount != null ? ` · ${a.adaptedCount} adapted` : ""}`
          : [a.subject, a.dueDate ? `due ${a.dueDate}` : ""].filter(Boolean).join(" · ");
        return (
          <li
            key={a.id}
            className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-default bg-card p-4"
          >
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink">{a.title || a.subject}</h2>
              <p className="mt-1 text-xs text-ink-2">{details}</p>
            </div>
            {status ? (
              <span className="inline-flex shrink-0 items-center rounded-sm border border-default bg-surface px-2 py-1 text-xs font-semibold capitalize text-ink-2">
                {status}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

// ── goals ────────────────────────────────────────────────────────────────
export function CaregiverGoalsView() {
  const t = useTranslations("caregiver.goals");
  return (
    <PageFrame title={t("title")} subtitle={t("subtitle", useScopeNames())}>
      <PermissionGuarded permission="caregiver.goals.view">
        <GoalsContent />
      </PermissionGuarded>
    </PageFrame>
  );
}

function GoalsContent() {
  const tc = useTranslations("common");
  const t = useTranslations("caregiver.goals");
  const goals = useActiveLearnerResult((id) => api.getIEPForLearner(id));
  if (goals.status === "loading") return <Loading label={tc("states.loading")} card={false} />;
  if (goals.status !== "success" || goals.data?.degraded || !Array.isArray(goals.data?.goals)) {
    return <ReadUnavailable code={goals.error?.code} retry={goals.reload} />;
  }
  const list = goals.data.goals;
  if (list.length === 0) return <EmptyState title={t("empty")} body="" />;
  return (
    <CareSection title={t("sectionTitle")}>
      <ul className="space-y-2">
        {list.map((g) => {
          const hasNumericProgress = typeof g.progressPct === "number";
          const status = String(g.status ?? "unknown").replaceAll("_", " ");
          return (
            <li key={g.id} className="rounded-md border border-default bg-card p-4">
              <div className="text-sm font-bold text-ink">{g.title}</div>
              <div className="mt-1 text-xs text-ink-2">{g.area}</div>
              {hasNumericProgress ? (
                <div className="mt-3 flex items-center gap-2.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface" aria-hidden="true">
                    <div className="h-full rounded-full bg-action" style={{ width: `${g.progressPct}%` }} />
                  </div>
                  <span className="text-xs font-bold text-ink-2">{g.progressPct}%</span>
                </div>
              ) : status.toLowerCase() === "unknown" ? (
                <span className="mt-2 inline-flex rounded-sm border border-default bg-surface px-2 py-1 text-xs font-semibold text-ink-2">
                  {t("statusUnknown")}
                </span>
              ) : (
                <div className="mt-1 text-xs text-ink-2">{status}</div>
              )}
            </li>
          );
        })}
      </ul>
    </CareSection>
  );
}

// ── sessions ────────────────────────────────────────────────────────────
export function CaregiverSessionsView() {
  const t = useTranslations("caregiver.sessions");
  const route = useCaregiverExactRoute("session");
  const requestedLearnerId = route.requestedLearnerId;
  const requestedSessionId = route.requestedRecordId;
  return (
    <PageFrame
      title={t("title")}
      subtitle={t("subtitle", useScopeNames(requestedLearnerId))}
      learnerId={route.selectionLabelId ?? requestedLearnerId}
      selectionLoading={route.selectionLoading}
      selectionUnavailable={route.selectionUnavailable}
      onLearnerSelect={route.selectLearner}
    >
      <PermissionGuarded permission="caregiver.schedule.view" requestedLearnerId={requestedLearnerId}>
        <SessionsContent requestedLearnerId={requestedLearnerId} requestedSessionId={requestedSessionId} />
      </PermissionGuarded>
    </PageFrame>
  );
}

function SessionsContent({ requestedLearnerId, requestedSessionId }: { requestedLearnerId: string | null; requestedSessionId: string | null }) {
  const tc = useTranslations("common");
  const t = useTranslations("caregiver.sessions");
  const { activeLearnerId } = useCaregiverScope();
  const sessions = useActiveLearnerResult((id) => api.listSessions(id), requestedLearnerId);
  if (sessions.status === "loading") return <Loading label={tc("states.loading")} card={false} />;
  if (sessions.status === "error") return <ErrorState code={sessions.error?.code} title={t("errorTitle")} onRetry={sessions.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  const list = (sessions.data as any[]) ?? [];
  const exact = requestedSessionId ? list.filter((session) => session.id === requestedSessionId) : list;
  if (requestedSessionId && exact.length === 0) {
    return <EmptyState title={tc("states.notFoundTitle")} body={tc("states.notFoundBody")} />;
  }
  // Completed adaptive-lesson summaries render even when no upcoming sessions
  // exist — a caregiver's most common view the morning after a lesson.
  const summaries = !requestedSessionId && (requestedLearnerId ?? activeLearnerId)
    ? <LessonShellSummariesSection learnerId={requestedLearnerId ?? activeLearnerId!} />
    : null;
  if (exact.length === 0) return <div><EmptyState title={t("empty")} body="" />{summaries}</div>;
  return (
    <div>
      <ul className="space-y-3">
        {exact.map((s: any) => (
          <li key={s.id} className="rounded-lg border border-default bg-card p-4">
            <div className="text-sm font-bold text-ink">{s.title}</div>
            <div className="text-xs text-muted">{s.kind} · {s.startsAt}</div>
          </li>
        ))}
      </ul>
      {summaries}
    </div>
  );
}

// ── reports ─────────────────────────────────────────────────────────────
export function CaregiverReportsView() {
  const t = useTranslations("caregiver.reports");
  return (
    <PageFrame title={t("title")} subtitle={t("subtitle", useScopeNames())}>
      <PermissionGuarded permission="caregiver.reports.view">
        <ReportsContent />
      </PermissionGuarded>
    </PageFrame>
  );
}

function ReportsContent() {
  const tc = useTranslations("common");
  const t = useTranslations("caregiver.reports");
  const reports = useActiveLearnerResult((id) => api.listReports(id));
  const canDownload = useCaregiverScope().has("caregiver.reports.download");
  // The PDF carries the learner's REAL mastery snapshot (scope-checked read),
  // not just the report row's title/period metadata.
  const { activeLearnerId } = useCaregiverScope();
  const downloadReport = async (r: any) => {
    const asOf = r.sourceAsOf ?? r.generatedAt;
    const lines: string[] = [
      r.periodLabel ?? "",
      asOf ? `${r.derivedLive ? "Data as of" : "Generated"}: ${formatDate(asOf)}` : "",
      r.datasetVersion ? `Snapshot version: ${r.datasetVersion}` : "",
      r.summary ?? "",
    ].filter(Boolean);
    if (Array.isArray(r.domainLines) && r.domainLines.length > 0) {
      lines.push("", "Report evidence:", ...r.domainLines.map((line: string) => `- ${line}`));
    }
    if (activeLearnerId) {
      const m = await api.getMasteryMap(activeLearnerId);
      if (m.status === "success" && m.data) {
        const masteryWatermark = m.data.sourceAsOf ? ` (as of ${formatDate(m.data.sourceAsOf)})` : "";
        lines.push("", `Overall mastery${masteryWatermark}: ${m.data.overallPct}%`);
        for (const subj of m.data.bySubject) lines.push(`- ${subj.subject}: ${subj.pct}%`);
      } else {
        lines.push("", "Live mastery detail unavailable at export time.");
      }
    }
    downloadPdf(
      `${String(r.title ?? "report").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf`,
      String(r.title ?? "Report"),
      lines,
    );
  };
  if (reports.status === "loading") return <Loading label={tc("states.loading")} card={false} />;
  if (reports.status !== "success" || !Array.isArray(reports.data)) {
    return <ReadUnavailable code={reports.error?.code} retry={reports.reload} />;
  }
  const list = reports.data;
  if (list.length === 0) return <EmptyState title={t("empty")} body="" />;
  return (
    <ul className="space-y-3">
      {list.map((r: any) => (
        <li key={r.id} className="flex items-center gap-3 rounded-lg border border-default bg-card p-4">
          <div className="flex-1">
            <div className="text-sm font-bold text-ink">{r.title}</div>
            <div className="text-xs text-muted">{r.periodLabel}</div>
          </div>
          <button
            disabled={!canDownload}
            onClick={() => void downloadReport(r)}
            className="rounded-md border border-default bg-card px-3 py-1.5 text-sm font-bold text-ink enabled:hover:bg-surface disabled:opacity-50"
          >
            {tc("actions.download")}
          </button>
        </li>
      ))}
    </ul>
  );
}

// ── notifications ────────────────────────────────────────────────────────
export function CaregiverNotificationsView({ userId }: { userId: string }) {
  const t = useTranslations("caregiver.notifications");
  const { has } = useCaregiverScope();
  return (
    <PageFrame title={t("title")} subtitle={t("subtitle", useScopeNames())}>
      <PermissionGuarded permission="caregiver.notifications.receive">
        <div className="rounded-lg border border-default bg-card p-5 ">
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("preferences")}</div>
          {has("caregiver.notifications.manage") ? (
            <NotificationPreferencesEditor userId={userId} />
          ) : (
            <p className="text-sm text-muted">{t("managedByParent")}</p>
          )}
        </div>
      </PermissionGuarded>
    </PageFrame>
  );
}

function NotificationPreferencesEditor({ userId }: { userId: string }) {
  const t = useTranslations("caregiver.notifications");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const remote = useResult(() => api.getNotificationPreferences(userId), [userId]);
  const [prefs, setPrefs] = React.useState<api.NotificationPreferences | null>(null);
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => {
    if (remote.status === "success" && remote.data) setPrefs(remote.data);
  }, [remote.status, remote.data]);

  if (remote.status === "loading" && !prefs) return <Loading label={tc("states.loading")} card={false} />;
  if (remote.status === "error" && !prefs) {
    return <ErrorState code={remote.error?.code} title={tc("states.errorTitle")} onRetry={remote.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  if (!prefs) return null;

  const email = prefs.email ?? {};
  const push = prefs.push ?? {};
  const setEmail = (patch: NonNullable<api.NotificationPreferences["email"]>) =>
    setPrefs((p) => ({ ...(p ?? {}), email: { ...(p?.email ?? {}), ...patch } }));
  const setPush = (patch: NonNullable<api.NotificationPreferences["push"]>) =>
    setPrefs((p) => ({ ...(p ?? {}), push: { ...(p?.push ?? {}), ...patch } }));

  const Row = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) => (
    <label className="flex items-center justify-between gap-3 rounded-md border border-default bg-card px-4 py-3 text-sm text-ink">
      <span className="min-w-0">{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full border border-default bg-card after:absolute after:start-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:transition-all peer-checked:bg-action peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action" />
    </label>
  );

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const r = await api.updateNotificationPreferences(userId, prefs);
    setSaving(false);
    if (r.status === "success") {
      toast(t("saved"), { tone: "success" });
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  return (
    <div>
      <Row label={`${t("categoryAcademic")} — ${t("channelEmail")}`} value={email.enabled !== false}
        onChange={(v) => setEmail({ enabled: v })} />
      <Row label={`${t("categoryAcademic")} — ${t("channelPush")}`} value={push.progressUpdates !== false}
        onChange={(v) => setPush({ progressUpdates: v })} />
      <Row label={t("categorySchedule")} value={push.sessionReminders !== false}
        onChange={(v) => setPush({ sessionReminders: v })} />
      <Row label={t("categoryMessages")} value={push.enabled !== false}
        onChange={(v) => setPush({ enabled: v })} />
      <button
        type="button"
        disabled={saving}
        onClick={() => void save()}
        className="mt-4 rounded-md bg-action px-4 py-2 text-sm font-extrabold text-white hover:bg-action-hover disabled:opacity-60"
      >
        {saving ? t("saving") : t("save")}
      </button>
    </div>
  );
}

// ── learners list (multi-learner caregivers) ────────────────────────────
export function CaregiverLearnersView() {
  const tc = useTranslations("common");
  const t = useTranslations("caregiver.learnersPicker");
  const { learners, setActiveLearnerId, activeLearnerId, status, nameFor } = useCaregiverScope();
  if (status === "loading") return <Loading label={tc("states.loading")} card />;
  if (status === "no-access") return <NoAccessSplash />;
  return (
    <CarePage>
      <CaregiverAccessBanner />
      <CarePageHeader title={t("title")} description={t("subtitle")} />
      <ul className="mt-5 space-y-3">
        {learners.map((l) => (
          <li
            key={l.learnerId}
            className={
              "rounded-lg border transition " +
              (l.learnerId === activeLearnerId ? "border-action bg-surface" : "border-default bg-card")
            }
          >
            <button
              type="button"
              className="w-full px-4 py-3 text-left"
              onClick={() => setActiveLearnerId(l.learnerId)}
            >
              <div className="text-sm font-bold text-ink">{nameFor(l.learnerId) ?? t("nameUnavailable")}</div>
              <div className="text-xs text-muted">{l.relationship} · {l.status}</div>
            </button>
            {l.status === "ACCEPTED" && (
              <div className="border-t border-default px-4 py-2.5">
                <Link
                  href={`/assessment/${encodeURIComponent(l.learnerId)}`}
                  className="inline-flex items-center gap-1.5 text-sm font-extrabold text-action hover:underline"
                >
                  <ClipboardCheck className="size-3.5" aria-hidden /> {t("completeAssessment")}
                </Link>
              </div>
            )}
          </li>
        ))}
      </ul>
    </CarePage>
  );
}
