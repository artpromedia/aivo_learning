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

function NoAccessSplash() {
  const t = useTranslations("caregiver");
  return (
    <div className="rounded-[18px] border border-default bg-card p-6 shadow-card">
      <div className="text-[14px] font-extrabold text-ink">{t("noAccessTitle")}</div>
      <p className="mt-1 text-[13px] text-muted">{t("noAccessBody")}</p>
    </div>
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
  if (status === "loading" || selectionLoading) {
    return <Loading label={tc("states.loading")} card />;
  }
  if (status === "error") {
    return <ErrorState title={tc("states.errorTitle")} onRetry={reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  if (selectionUnavailable) {
    return (
      <div>
        <LearnerSwitcher onSelect={onLearnerSelect} />
        <h1 className="font-heading text-[28px] font-bold text-ink">
          {title} · {nameFor(learnerId ?? "") ?? tc("nameUnavailable")}
        </h1>
        <EmptyState title={tc("states.notFoundTitle")} body={tc("states.notFoundBody")} />
      </div>
    );
  }
  if (status === "no-access") return <NoAccessSplash />;
  const learnerName = learnerId ? nameFor(learnerId) ?? tc("nameUnavailable") : null;
  return (
    <div>
      <CaregiverAccessBanner learnerLabel={learnerId ? (nameFor(learnerId) ?? tc("aLearner")) : activeLearner?.learnerId} />
      <LearnerSwitcher onSelect={onLearnerSelect} />
      <h1 className="font-heading text-[28px] font-bold text-ink">
        {learnerName ? `${title} · ${learnerName}` : title}
      </h1>
      {subtitle && <p className="mt-1 text-[14px] text-muted">{subtitle}</p>}
      <div className="mt-5">{children}</div>
    </div>
  );
}

/** Helper that wires a `useResult` query against the active learner id. */
function useActiveLearnerResult<T>(
  fn: (id: string) => Promise<{ status: string; data?: T; error?: any }>,
  requestedLearnerId?: string | null,
): { status: string; data?: T; error?: any; reload: () => void } {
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
  return useResult(
    () => (id ? (fn(id) as any) : Promise.resolve({ status: "success" as const, data: undefined })),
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
  const mastery = useActiveLearnerResult((id) => api.getMasteryMap(id) as any);
  if (mastery.status === "loading") return <Loading label={tc("states.loading")} card={false} />;
  if (mastery.status === "error") return <ErrorState title={t("errorTitle")} onRetry={mastery.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  if (!mastery.data) return <EmptyState title={t("empty")} body="" />;
  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-3 font-heading text-base font-bold text-ink">{t("masteryTitle")}</div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {(mastery.data as any).bySubject?.map((s: any) => (
          <div key={s.subject} className="rounded-[12px] border border-default bg-surface px-4 py-3">
            <div className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-muted">{s.subject}</div>
            <div className="mt-1 text-[20px] font-bold text-primary">{s.pct}%</div>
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
  const hw = useActiveLearnerResult((id) => api.listHomework(id) as any, requestedLearnerId);
  if (hw.status === "loading") return <Loading label={tc("states.loading")} card={false} />;
  if (hw.status === "error") return <ErrorState title={t("errorTitle")} onRetry={hw.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  const list = (hw.data as any[]) ?? [];
  const exact = requestedAssignmentId ? list.filter((assignment) => assignment.id === requestedAssignmentId) : list;
  if (requestedAssignmentId && exact.length === 0) {
    return <EmptyState title={tc("states.notFoundTitle")} body={tc("states.notFoundBody")} />;
  }
  if (exact.length === 0) return <EmptyState title={t("empty")} body="" />;
  return (
    <ul className="space-y-3">
      {exact.map((a: any) => (
        <li key={a.id} className="rounded-[14px] border border-default bg-card p-4">
          <div className="text-[13.5px] font-bold text-ink">{a.title}</div>
          <div className="text-[12.5px] text-muted">{a.subject} · due {a.dueDate}</div>
        </li>
      ))}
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
  const goals = useActiveLearnerResult((id) => api.getIEPForLearner(id) as any);
  if (goals.status === "loading") return <Loading label={tc("states.loading")} card={false} />;
  const list = (goals.data as any)?.goals ?? [];
  if (list.length === 0) return <EmptyState title={t("empty")} body="" />;
  return (
    <ul className="space-y-3">
      {list.map((g: any) => (
        <li key={g.id} className="rounded-[14px] border border-default bg-card p-4">
          <div className="text-[13.5px] font-bold text-ink">{g.title}</div>
          <div className="text-[12.5px] text-muted">{g.area} · {g.progressPct}%</div>
        </li>
      ))}
    </ul>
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
  const sessions = useActiveLearnerResult((id) => api.listSessions(id) as any, requestedLearnerId);
  if (sessions.status === "loading") return <Loading label={tc("states.loading")} card={false} />;
  if (sessions.status === "error") return <ErrorState title={t("errorTitle")} onRetry={sessions.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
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
          <li key={s.id} className="rounded-[14px] border border-default bg-card p-4">
            <div className="text-[13.5px] font-bold text-ink">{s.title}</div>
            <div className="text-[12.5px] text-muted">{s.kind} · {s.startsAt}</div>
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
  const reports = useActiveLearnerResult((id) => api.listReports(id) as any);
  const canDownload = useCaregiverScope().has("caregiver.reports.download");
  // The PDF carries the learner's REAL mastery snapshot (scope-checked read),
  // not just the report row's title/period metadata.
  const { activeLearnerId } = useCaregiverScope();
  const downloadReport = async (r: any) => {
    const lines: string[] = [r.periodLabel ?? "", r.generatedAt ? `Generated: ${formatDate(r.generatedAt)}` : ""].filter(Boolean);
    if (activeLearnerId) {
      const m = await api.getMasteryMap(activeLearnerId);
      if (m.status === "success" && m.data) {
        lines.push("", `Overall mastery: ${m.data.overallPct}%`);
        for (const subj of m.data.bySubject) lines.push(`- ${subj.subject}: ${subj.pct}%`);
      }
    }
    downloadPdf(
      `${String(r.title ?? "report").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf`,
      String(r.title ?? "Report"),
      lines,
    );
  };
  if (reports.status === "loading") return <Loading label={tc("states.loading")} card={false} />;
  const list = (reports.data as any[]) ?? [];
  if (list.length === 0) return <EmptyState title={t("empty")} body="" />;
  return (
    <ul className="space-y-3">
      {list.map((r: any) => (
        <li key={r.id} className="flex items-center gap-3 rounded-[14px] border border-default bg-card p-4">
          <div className="flex-1">
            <div className="text-[13.5px] font-bold text-ink">{r.title}</div>
            <div className="text-[12.5px] text-muted">{r.periodLabel}</div>
          </div>
          <button
            disabled={!canDownload}
            onClick={() => void downloadReport(r)}
            className="rounded-[10px] border border-default bg-surface px-3 py-1.5 text-[13px] font-bold text-ink enabled:hover:bg-card disabled:opacity-50"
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
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("preferences")}</div>
          {has("caregiver.notifications.manage") ? (
            <NotificationPreferencesEditor userId={userId} />
          ) : (
            <p className="text-[13px] text-muted">{t("managedByParent")}</p>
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
    return <ErrorState title={tc("states.errorTitle")} onRetry={remote.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  if (!prefs) return null;

  const email = prefs.email ?? {};
  const push = prefs.push ?? {};
  const setEmail = (patch: NonNullable<api.NotificationPreferences["email"]>) =>
    setPrefs((p) => ({ ...(p ?? {}), email: { ...(p?.email ?? {}), ...patch } }));
  const setPush = (patch: NonNullable<api.NotificationPreferences["push"]>) =>
    setPrefs((p) => ({ ...(p ?? {}), push: { ...(p?.push ?? {}), ...patch } }));

  const Row = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) => (
    <label className="flex items-center justify-between border-b border-subtle py-3 text-[14px] text-ink last:border-0">
      {label}
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="size-4" />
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
        className="mt-4 rounded-[10px] bg-primary px-4 py-2 text-[13px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-60"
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
    <div>
      <CaregiverAccessBanner />
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[14px] text-muted">{t("subtitle")}</p>
      <ul className="mt-5 space-y-3">
        {learners.map((l) => (
          <li
            key={l.learnerId}
            className={
              "rounded-[14px] border transition " +
              (l.learnerId === activeLearnerId ? "border-primary bg-primary/5" : "border-default bg-card")
            }
          >
            <button
              type="button"
              className="w-full px-4 py-3 text-left"
              onClick={() => setActiveLearnerId(l.learnerId)}
            >
              <div className="text-[13.5px] font-bold text-ink">{nameFor(l.learnerId) ?? t("nameUnavailable")}</div>
              <div className="text-[12.5px] text-muted">{l.relationship} · {l.status}</div>
            </button>
            {l.status === "ACCEPTED" && (
              <div className="border-t border-default px-4 py-2.5">
                <Link
                  href={`/assessment/${encodeURIComponent(l.learnerId)}`}
                  className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-primary hover:underline"
                >
                  <ClipboardCheck className="size-3.5" aria-hidden /> {t("completeAssessment")}
                </Link>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
