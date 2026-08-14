"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { CheckCheck, Pin, PinOff } from "lucide-react";
import {
  bulkReviewAlignments,
  getTeacherSyncCourses,
  getTeacherSyncItem,
  getTeacherSyncItems,
  getTeacherItemLearners,
  isClassroomSyncDisabled,
  reviewItemAlignment,
  type AlignmentReviewAction,
  type ClassworkItem,
  type TeacherItemFilter,
  type TeacherSyncCourse,
} from "@/lib/api/classroom-sync";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { ErrorState } from "@/components/states/ErrorState";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import {
  AttachmentRow, ConfidenceBar, DueDateChip, PracticeChip, ProviderChip, SourceStatusChip, providerLabel,
} from "@/components/classroom-sync/bits";

/**
 * ★Teacher Classroom Sync (design handoff T1–T9, ADR 0044).
 *
 * Course cards (pending-review counts) → split-pane review inbox: filterable
 * item list with checkboxes + bulk approve on the left, the selected item's
 * source preview + alignment suggestion card on the right. The detail pane is
 * an aria-live region; list rows are buttons (↑/↓ moves selection). Approval
 * creates an AIVO practice mapping — the provider item is never modified.
 */

const FILTERS: TeacherItemFilter[] = ["pending", "approved", "supplemental", "deleted"];

export default function TeacherClassroomSyncPage() {
  const t = useTranslations("teacher.classroomSync");
  const courses = useResult(() => getTeacherSyncCourses(), []);
  const [courseId, setCourseId] = React.useState<string | null>(null);

  if (courses.status === "loading") return <Loading label={t("title")} />;
  if (courses.status === "error") {
    if (isClassroomSyncDisabled(courses)) {
      return (
        <div className="mx-auto max-w-xl py-8">
          <EmptyState title={t("disabledTitle")} body={t("disabledBody")} />
        </div>
      );
    }
    return (
      <div>
        <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
        <div className="mt-6 max-w-xl"><ErrorState onRetry={courses.reload} /></div>
      </div>
    );
  }

  const list = courses.data ?? [];
  if (list.length === 0) {
    // No provider connected / no mapped courses → explainer + ask-your-admin.
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState title={t("noCoursesTitle")} body={t("noCoursesBody")} />
      </div>
    );
  }

  const selectedCourse = list.find((c) => c.id === courseId) ?? null;

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-0.5 text-sm text-muted">{t("subtitle")}</p>

      <div className="mt-4 flex flex-wrap gap-3">
        {list.map((course) => (
          <CourseCard key={course.id} t={t} course={course}
            selected={course.id === courseId}
            onSelect={() => setCourseId(course.id === courseId ? null : course.id)} />
        ))}
      </div>

      {selectedCourse ? <ReviewInbox key={selectedCourse.id} course={selectedCourse} /> : (
        <p className="mt-5 text-[13px] text-muted">{t("pickCourse")}</p>
      )}
    </div>
  );
}

function CourseCard({
  t, course, selected, onSelect,
}: {
  t: ReturnType<typeof useTranslations>;
  course: TeacherSyncCourse;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button type="button" onClick={onSelect} aria-pressed={selected}
      className={cn(
        "flex min-w-[240px] items-center gap-3 rounded-card border bg-card p-3.5 text-left shadow-card",
        selected ? "border-primary ring-1 ring-primary" : "border-default hover:bg-surface",
      )}>
      <ProviderChip provider={course.provider} className="size-9 text-[15px]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-extrabold text-ink">{course.name}</span>
        <span className="block truncate text-[11.5px] text-muted">
          {course.aivoClassName ? t("mappedTo", { name: course.aivoClassName }) : t("notMapped")}
        </span>
      </span>
      {course.pendingReview > 0 ? (
        <span className="rounded-pill bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
          {t("pendingCount", { count: course.pendingReview })}
        </span>
      ) : (
        <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700" aria-hidden>✓</span>
      )}
    </button>
  );
}

// ── Split-pane inbox ────────────────────────────────────────────────────────

function ReviewInbox({ course }: { course: TeacherSyncCourse }) {
  const t = useTranslations("teacher.classroomSync");
  const { toast } = useToast();
  const [filter, setFilter] = React.useState<TeacherItemFilter>("pending");
  const items = useResult(() => getTeacherSyncItems({ courseId: course.id, filter }), [course.id, filter]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [checked, setChecked] = React.useState<Set<string>>(new Set());
  const listRef = React.useRef<HTMLUListElement>(null);

  React.useEffect(() => { setChecked(new Set()); setSelectedId(null); }, [filter, course.id]);

  const rows = items.data ?? [];
  const selected = rows.find((i) => i.id === selectedId) ?? null;
  // Bulk partial-failure state PERSISTS (F22): failed alignment ids drive a
  // banner + per-row markers + a retry that re-runs ONLY the failures. The
  // toast is secondary — it may fade, this record doesn't.
  const [bulkFailed, setBulkFailed] = React.useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = React.useState(false);
  const [bulkSummary, setBulkSummary] = React.useState<{ done: number; failed: number } | null>(null);

  const toggleCheck = (item: ClassworkItem) => {
    const alignmentId = item.alignment?.id;
    if (!alignmentId) return;
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(alignmentId)) next.delete(alignmentId);
      else next.add(alignmentId);
      return next;
    });
  };

  const runBulk = async (ids: string[]) => {
    if (ids.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    const res = await bulkReviewAlignments(ids, "approve");
    setBulkBusy(false);
    if (res.status === "success" && res.data) {
      const { succeeded, failed } = res.data;
      setBulkFailed(new Set(failed.map((f) => (typeof f === "string" ? f : f.id))));
      setBulkSummary(failed.length > 0 ? { done: succeeded.length, failed: failed.length } : null);
      toast(
        failed.length > 0
          ? t("bulkPartial", { done: succeeded.length, failed: failed.length })
          : t("bulkApproved", { count: succeeded.length }),
        { tone: failed.length > 0 ? "default" : "success" },
      );
      setChecked(new Set());
      items.reload();
    } else {
      // Whole call failed: every requested item is still pending — mark them
      // all failed so the retry affordance covers the batch.
      setBulkFailed(new Set(ids));
      setBulkSummary({ done: 0, failed: ids.length });
      toast(t("actionFailed"), { tone: "error" });
    }
  };

  const bulkApprove = () => runBulk([...checked]);
  const retryFailed = () => runBulk([...bulkFailed]);

  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    if (rows.length === 0) return;
    const index = rows.findIndex((r) => r.id === selectedId);
    const next = e.key === "ArrowDown" ? Math.min(rows.length - 1, index + 1) : Math.max(0, index <= 0 ? 0 : index - 1);
    setSelectedId(rows[next].id);
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>("button[data-row]");
    buttons?.[next]?.focus();
  };

  return (
    <section className="mt-5" aria-label={t("inboxLabel", { name: course.name })}>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("filtersLabel")} className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
              className={cn("rounded-pill border px-3 py-1.5 text-[12.5px] font-extrabold",
                filter === f ? "border-primary bg-primary/10 text-primary" : "border-default text-muted hover:text-ink-2")}>
              {t(`filter.${f}`)}
            </button>
          ))}
        </div>
        <button type="button" disabled={checked.size === 0 || bulkBusy} onClick={() => void bulkApprove()}
          className="ms-auto inline-flex items-center gap-1.5 rounded-pill bg-primary px-3.5 py-1.5 text-[12.5px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-40">
          <CheckCheck className="size-4" aria-hidden /> {bulkBusy ? t("bulkWorking") : t("bulkApproveCta", { count: checked.size })}
        </button>
      </div>

      {/* Persistent partial-failure record (F22): survives the toast, names
          both counts, and retries ONLY the failed items. */}
      {bulkSummary ? (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-card border border-warning/40 bg-warning/10 px-4 py-2.5 text-[13px] font-bold text-ink">
          {t("bulkPartialBanner", { done: bulkSummary.done, failed: bulkSummary.failed })}
          <span className="flex gap-2">
            <button type="button" disabled={bulkBusy} onClick={() => void retryFailed()}
              className="rounded-pill border border-warning/60 px-3 py-1 text-[12px] font-extrabold disabled:opacity-50">
              {bulkBusy ? t("bulkWorking") : t("bulkRetryFailed", { count: bulkSummary.failed })}
            </button>
            <button type="button" onClick={() => { setBulkSummary(null); setBulkFailed(new Set()); }}
              className="rounded-pill px-2 py-1 text-[12px] font-extrabold" aria-label={t("dismiss")}>
              ✕
            </button>
          </span>
        </div>
      ) : null}

      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(280px,2fr)_3fr]">
        {/* Left: item list */}
        <div>
          {items.status === "loading" ? (
            <Loading label={t("title")} />
          ) : items.status === "error" ? (
            <ErrorState onRetry={items.reload} />
          ) : rows.length === 0 ? (
            <EmptyState variant="compact" title={t("allCaughtUp")} body={t("allCaughtUpBody")} />
          ) : (
            <ul ref={listRef} className="space-y-1.5" onKeyDown={onListKeyDown}>
              {rows.map((item) => {
                const alignmentId = item.alignment?.id;
                return (
                  <li key={item.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      aria-label={t("selectItem", { title: item.title })}
                      checked={alignmentId ? checked.has(alignmentId) : false}
                      disabled={!alignmentId}
                      onChange={() => toggleCheck(item)}
                      className="size-4 shrink-0 accent-primary"
                    />
                    <button type="button" data-row aria-current={item.id === selectedId}
                      onClick={() => setSelectedId(item.id)}
                      className={cn(
                        "min-w-0 flex-1 rounded-xl border px-3 py-2 text-left",
                        item.id === selectedId
                          ? "border-primary border-l-4 bg-primary/5"
                          : "border-default bg-card hover:bg-surface",
                      )}>
                      <span className="block truncate text-[13px] font-extrabold text-ink">{item.title}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-pill bg-surface px-1.5 py-0.5 text-[10px] font-bold uppercase text-muted">{item.itemKind}</span>
                        <DueDateChip dueAt={item.dueAt} />
                        {item.deletedAt ? (
                          <span className="rounded-pill bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-extrabold text-muted-strong">
                            ⊘ {t("removedAtSource")}
                          </span>
                        ) : null}
                        {/* Per-item failure marker (F22): a failed bulk item
                            stays visibly failed after the toast fades. */}
                        {alignmentId && bulkFailed.has(alignmentId) ? (
                          <span className="rounded-pill border border-error/40 bg-error/10 px-1.5 py-0.5 text-[10.5px] font-extrabold text-error">
                            {t("bulkItemFailed")}
                          </span>
                        ) : null}
                        {item.alignment ? <ConfidenceBar confidence={item.alignment.confidence} /> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right: detail pane — announces the selected item politely. */}
        <div aria-live="polite">
          {selected ? (
            <ItemDetail key={selected.id} itemId={selected.id} onChanged={items.reload} />
          ) : (
            <div className="rounded-card border border-dashed border-default bg-surface px-5 py-8 text-center text-[13px] font-bold text-muted">
              {t("pickItem")}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ── Item detail + suggestion card ───────────────────────────────────────────

function ItemDetail({ itemId, onChanged }: { itemId: string; onChanged: () => void }) {
  const t = useTranslations("teacher.classroomSync");
  const { toast } = useToast();
  const detail = useResult(() => getTeacherSyncItem(itemId), [itemId]);
  const learners = useResult(() => getTeacherItemLearners(itemId), [itemId]);
  const [editing, setEditing] = React.useState(false);
  // Inline single-action failure (F23): the ITEM shows what failed and offers
  // retry; the toast is a secondary echo, not the record.
  const [failedAction, setFailedAction] = React.useState<{
    action: AlignmentReviewAction;
    edit?: { unitId?: string; objectiveIds?: string[]; subject?: string };
  } | null>(null);
  const [reviewBusy, setReviewBusy] = React.useState(false);

  if (detail.status === "loading") return <Loading label={t("title")} />;
  if (detail.status === "error" || !detail.data) return <ErrorState onRetry={detail.reload} />;
  const item = detail.data;
  const alignment = item.alignment;

  const review = async (action: AlignmentReviewAction, edit?: { unitId?: string; objectiveIds?: string[]; subject?: string }) => {
    if (!alignment || reviewBusy) return;
    setReviewBusy(true);
    setFailedAction(null);
    const res = await reviewItemAlignment(alignment.id, { action, edit });
    setReviewBusy(false);
    if (res.status === "success" && res.data) {
      toast(t(`reviewed.${action}`), { tone: "success" });
      setEditing(false);
      detail.reload();
      onChanged();
    } else {
      setFailedAction({ action, edit });
      toast(t("actionFailed"), { tone: "error" });
    }
  };

  return (
    <article className="rounded-card border border-default bg-card p-4 shadow-card">
      {failedAction ? (
        <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-card border border-error/40 bg-error/10 px-3.5 py-2 text-[13px] font-bold text-error">
          {t("itemActionFailed", { action: t(`actionName.${failedAction.action}`) })}
          <button
            type="button"
            disabled={reviewBusy}
            onClick={() => void review(failedAction.action, failedAction.edit)}
            className="rounded-pill border border-error/50 px-3 py-1 text-[12px] font-extrabold disabled:opacity-50"
          >
            {t("retry")}
          </button>
        </div>
      ) : null}
      <div className="flex flex-wrap items-start gap-2">
        <ProviderChip provider={item.provider} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-extrabold text-ink">{item.title}</h3>
          <p className="text-[12px] text-muted">
            {item.course?.name}
            {item.maxPoints != null ? ` · ${t("points", { points: item.maxPoints })}` : ""}
            {item.sourceUpdatedAt ? ` · ${t("syncedAt", { when: new Date(item.sourceUpdatedAt).toLocaleString() })}` : ""}
          </p>
        </div>
        {item.alternateUrl ? (
          <a href={item.alternateUrl} target="_blank" rel="noopener noreferrer"
            className="rounded-pill border border-default px-3 py-1.5 text-[12px] font-extrabold text-ink-2 hover:bg-surface">
            {t("openIn", { provider: providerLabel(item.provider) })} ↗
          </a>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <DueDateChip dueAt={item.dueAt} />
        {item.deletedAt ? (
          <span className="rounded-pill bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-muted-strong">
            ⊘ {t("removedAtSource")}
          </span>
        ) : null}
      </div>

      {item.description ? (
        <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-2">{item.description}</p>
      ) : null}

      {(item.attachments?.length ?? 0) > 0 ? (
        <div className="mt-3 space-y-1.5">
          <h4 className="text-[12.5px] font-extrabold text-ink">{t("attachments")}</h4>
          {item.attachments!.map((att) => (
            <AttachmentRow key={att.id} title={att.title} url={att.url} accessState={att.accessState}
              mimeType={att.mimeType} provider={item.provider} />
          ))}
        </div>
      ) : null}

      {/* Suggestion card — approval maps to AIVO practice; the source item is untouched. */}
      {alignment ? (
        <div className="mt-4 rounded-card border border-primary/30 bg-primary/5 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-[13px] font-extrabold text-primary">{t("suggestionTitle")}</h4>
            <span className="rounded-pill bg-card px-2 py-0.5 text-[11px] font-extrabold text-ink-2">
              {alignment.reviewStatus}
            </span>
            <ConfidenceBar confidence={alignment.confidence} className="ms-auto" />
          </div>
          <dl className="mt-2 grid gap-x-4 gap-y-1 text-[12.5px] sm:grid-cols-2">
            <div><dt className="inline font-extrabold text-ink-2">{t("subject")}: </dt><dd className="inline text-ink-2">{alignment.subject ?? "—"}</dd></div>
            <div><dt className="inline font-extrabold text-ink-2">{t("unit")}: </dt><dd className="inline text-ink-2">{alignment.unitId ?? "—"}</dd></div>
            <div className="sm:col-span-2">
              <dt className="inline font-extrabold text-ink-2">{t("objectives")}: </dt>
              <dd className="inline text-ink-2">{alignment.objectiveIds?.length ? alignment.objectiveIds.join(", ") : "—"}</dd>
            </div>
          </dl>
          {alignment.rationale ? (
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{t("why")}: {alignment.rationale}</p>
          ) : null}

          {editing ? (
            <EditAlignmentForm
              t={t}
              initial={{ subject: alignment.subject ?? "", unitId: alignment.unitId ?? "", objectives: alignment.objectiveIds?.join(", ") ?? "" }}
              onCancel={() => setEditing(false)}
              onSave={(edit) => void review("edit", edit)}
            />
          ) : (
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => void review("approve")}
                className="rounded-pill bg-primary px-3.5 py-1.5 text-[12.5px] font-extrabold text-white hover:bg-primary-dark">
                {t("approve")}
              </button>
              <button type="button" onClick={() => setEditing(true)}
                className="rounded-pill border border-default px-3.5 py-1.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface">
                {t("editMapping")}
              </button>
              <button type="button" onClick={() => void review("supplemental")}
                className="rounded-pill border border-default px-3.5 py-1.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface">
                {t("supplemental")}
              </button>
              <button type="button" onClick={() => void review("ignore")}
                className="rounded-pill border border-default px-3.5 py-1.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface">
                {t("ignore")}
              </button>
              <button type="button" onClick={() => void review(alignment.pinnedAt ? "unpin" : "pin")}
                aria-label={alignment.pinnedAt ? t("unpin") : t("pin")}
                className="inline-flex items-center gap-1 rounded-pill border border-default px-3 py-1.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface">
                {alignment.pinnedAt ? <PinOff className="size-3.5" aria-hidden /> : <Pin className="size-3.5" aria-hidden />}
                {alignment.pinnedAt ? t("unpin") : t("pin")}
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-4 text-[12.5px] text-muted">{t("noSuggestion")}</p>
      )}

      {/* Per-item learner visibility (T7). */}
      {learners.status === "success" && (learners.data?.length ?? 0) > 0 ? (
        <details className="mt-4">
          <summary className="cursor-pointer text-[12.5px] font-extrabold text-ink-2">
            {t("learnersTitle", { count: learners.data!.length })}
          </summary>
          <ul className="mt-2 space-y-1">
            {learners.data!.map((l) => (
              <li key={l.learnerId} className="flex flex-wrap items-center gap-2 rounded-xl bg-surface px-3 py-1.5 text-[12.5px]">
                <span className="font-bold text-ink">{l.name}</span>
                <DueDateChip dueAt={l.dueAt} />
                <span className="ms-auto flex items-center gap-1.5">
                  {/* Source truth and AIVO practice stay separate; no scope → no chip. */}
                  {l.sourceStatus ? <SourceStatusChip status={l.sourceStatus} /> : (
                    <span className="text-[11.5px] font-bold text-muted">{t("noSubmissionScope")}</span>
                  )}
                  <PracticeChip status={l.practiceStatus === "ACTIVE" || l.practiceStatus === "SELECTED"
                    ? (l.practiceStatus === "SELECTED" ? "IN_PROGRESS" : "NOT_STARTED")
                    : l.practiceStatus === "COMPLETED" ? "COMPLETE" : l.practiceStatus} />
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </article>
  );
}

function EditAlignmentForm({
  t, initial, onCancel, onSave,
}: {
  t: ReturnType<typeof useTranslations>;
  initial: { subject: string; unitId: string; objectives: string };
  onCancel: () => void;
  onSave: (edit: { subject?: string; unitId?: string; objectiveIds?: string[] }) => void;
}) {
  const [subject, setSubject] = React.useState(initial.subject);
  const [unitId, setUnitId] = React.useState(initial.unitId);
  const [objectives, setObjectives] = React.useState(initial.objectives);
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          subject: subject.trim() || undefined,
          unitId: unitId.trim() || undefined,
          objectiveIds: objectives.split(",").map((s) => s.trim()).filter(Boolean),
        });
      }}
    >
      <label className="block">
        <span className="mb-0.5 block text-[12px] font-extrabold text-ink-2">{t("subject")}</span>
        <input value={subject} onChange={(e) => setSubject(e.target.value)}
          className="w-full rounded-xl border border-default px-3 py-1.5 text-[13px] text-ink outline-none focus:border-primary" />
      </label>
      <label className="block">
        <span className="mb-0.5 block text-[12px] font-extrabold text-ink-2">{t("unit")}</span>
        <input value={unitId} onChange={(e) => setUnitId(e.target.value)}
          className="w-full rounded-xl border border-default px-3 py-1.5 text-[13px] text-ink outline-none focus:border-primary" />
      </label>
      <label className="block">
        <span className="mb-0.5 block text-[12px] font-extrabold text-ink-2">{t("objectivesHint")}</span>
        <input value={objectives} onChange={(e) => setObjectives(e.target.value)}
          className="w-full rounded-xl border border-default px-3 py-1.5 text-[13px] text-ink outline-none focus:border-primary" />
      </label>
      <div className="flex gap-2">
        <button type="submit"
          className="rounded-pill bg-primary px-3.5 py-1.5 text-[12.5px] font-extrabold text-white hover:bg-primary-dark">
          {t("saveMapping")}
        </button>
        <button type="button" onClick={onCancel}
          className="rounded-pill border border-default px-3.5 py-1.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface">
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}
