"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Plus, Trash2, Pencil } from "lucide-react";
import type { GradeAssignment, GradeScoreRow } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { masteryColor } from "@/lib/grade";
import { formatDate } from "@/lib/time";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { TeacherStateRegion } from "@/components/states/TeacherStateRegion";
import { CategoryEditorRow } from "@/components/teacher/CategoryEditorRow";
import {
  WeightTotalBar,
  effectiveShares,
  percentBlocked,
  type WeightDraft,
} from "@/components/teacher/WeightTotalBar";
import { AssignmentEditModal } from "@/components/teacher/AssignmentEditModal";
import { AdaptiveAssignmentsSection } from "@/components/teacher/AdaptiveAssignmentsSection";
import { useUnsavedGuard } from "@/components/hooks/useUnsavedGuard";
import { UnsavedGuardDialog } from "@/components/hooks/UnsavedGuardDialog";

export default function TeacherAssignmentsPage() {
  const t = useTranslations("teacher.assignments");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const categories = useResult(() => api.listGradeCategories(), []);
  const assignments = useResult(() => api.listGradeAssignments(), []);
  const grades = useResult(() => api.getPointsGradebook(), []);
  const policy = useResult(() => api.getGradePolicy(), []);
  const [newOpen, setNewOpen] = React.useState(false);
  const [scoreFor, setScoreFor] = React.useState<GradeAssignment | null>(null);
  const [editFor, setEditFor] = React.useState<GradeAssignment | null>(null);

  const cats = categories.data ?? [];
  const asgs = assignments.data ?? [];
  const catName = (id?: string | null) =>
    cats.find((c) => c.id === id)?.name ?? t("uncategorized");
  const reloadAll = () => {
    categories.reload();
    assignments.reload();
    grades.reload();
  };

  // ── categories: one row edits at a time; drafted weight feeds the live bar ──
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [rowDirty, setRowDirty] = React.useState(false);
  const [draftWeight, setDraftWeight] = React.useState<number | null>(null);
  const rowGuard = useUnsavedGuard(rowDirty);
  const weightMode = policy.data?.weightMode ?? "relative";
  const draft: WeightDraft | null = editingId
    ? { id: editingId, weight: draftWeight }
    : null;
  const shares = effectiveShares(cats, draft);
  const blocked = percentBlocked(weightMode, cats, draft);
  const barId = React.useId();

  const openEdit = (id: string) => {
    // Opening another row while the active one is dirty prompts the guard.
    rowGuard.request(() => {
      setRowDirty(false);
      setDraftWeight(null);
      setEditingId(id);
    });
  };
  const closeEdit = () => {
    setEditingId(null);
    setRowDirty(false);
    setDraftWeight(null);
  };

  // category add form
  const [catName2, setCatName] = React.useState("");
  const [catWeight, setCatWeight] = React.useState("1");
  const addCategory = async () => {
    if (!catName2.trim()) return;
    const r = await api.createGradeCategory({
      name: catName2.trim(),
      weight: Number(catWeight) || 1,
    });
    if (r.status === "success") {
      setCatName("");
      setCatWeight("1");
      categories.reload();
      grades.reload();
    } else toast(tc("validation.saveFailed"), { tone: "error" });
  };
  const removeAssignment = async (id: string) => {
    const r = await api.deleteGradeAssignment(id);
    if (r.status === "success") reloadAll();
    else toast(tc("validation.saveFailed"), { tone: "error" });
  };

  const pg = grades.data ?? { categories: [], learners: [] };

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">
        {t("title")}
      </h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-5">
        <TeacherStateRegion
          area="assignments"
          status={assignments.status}
          errorCode={assignments.error?.code}
          empty={false}
          loading={<Loading label={tc("states.loading")} />}
          unavailable={
            <ErrorState
              title={tc("states.errorTitle")}
              onRetry={reloadAll}
              retryLabel={tc("actions.tryAgain")}
              helpLabel={tc("actions.getHelp")}
              retryTestId="teacher-assignments-retry"
            />
          }
          emptyView={null}
        >
          <div className="grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
            {/* categories */}
            <div className="rounded-[18px] border border-default bg-card p-[18px] shadow-card">
              <div className="mb-3 font-heading text-base font-bold text-ink">
                {t("categories")}
              </div>
              {policy.status === "error" && (
                <ErrorState
                  className="mb-2 px-4 py-5"
                  title={tc("states.errorTitle")}
                  onRetry={policy.reload}
                  retryLabel={tc("actions.tryAgain")}
                  helpLabel={tc("actions.getHelp")}
                />
              )}
              <div className="flex flex-col gap-2">
                {cats.map((c) => (
                  <CategoryEditorRow
                    key={c.id}
                    category={c}
                    effectiveShare={
                      weightMode === "relative"
                        ? (shares.get(c.id) ?? null)
                        : null
                    }
                    editing={editingId === c.id}
                    onRequestEdit={() => openEdit(c.id)}
                    onCloseEdit={closeEdit}
                    onDirtyChange={setRowDirty}
                    onDraftWeightChange={setDraftWeight}
                    saveBlocked={blocked}
                    saveBlockedDescribedBy={barId}
                    onSaved={() => {
                      categories.reload();
                      grades.reload();
                    }}
                    onDeleted={reloadAll}
                  />
                ))}
                {cats.length === 0 && (
                  <p className="text-[13px] text-muted">
                    {t("categoriesEmpty")}
                  </p>
                )}
              </div>
              {cats.length > 0 && policy.status === "success" && (
                <WeightTotalBar
                  id={barId}
                  className="mt-3"
                  weightMode={weightMode}
                  rows={cats}
                  draft={draft}
                />
              )}
              <div className="mt-3 flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Label htmlFor="cat-name">{t("addCategory")}</Label>
                  <Input
                    id="cat-name"
                    value={catName2}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder={t("categoryPlaceholder")}
                  />
                </div>
                <div className="w-16">
                  <Label htmlFor="cat-weight">{t("weight")}</Label>
                  <Input
                    id="cat-weight"
                    type="number"
                    value={catWeight}
                    onChange={(e) => setCatWeight(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  onClick={addCategory}
                  aria-label={t("addCategory")}
                  className="mb-px grid size-[48px] shrink-0 place-items-center rounded-input bg-gradient-primary text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Plus className="size-5" aria-hidden />
                </button>
              </div>
            </div>

            {/* assignments */}
            <div className="rounded-[18px] border border-default bg-card p-[18px] shadow-card">
              <div className="mb-3 flex items-center justify-between">
                <div className="font-heading text-base font-bold text-ink">
                  {t("panelAssignments")}
                </div>
                <button
                  type="button"
                  onClick={() => setNewOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-primary px-3.5 py-2 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Plus className="size-4" aria-hidden /> {t("newAssignment")}
                </button>
              </div>
              {assignments.status === "loading" && (
                <Loading label={tc("states.loading")} card={false} />
              )}
              {assignments.status === "error" && (
                <ErrorState
                  title={tc("states.errorTitle")}
                  onRetry={assignments.reload}
                  retryLabel={tc("actions.tryAgain")}
                  helpLabel={tc("actions.getHelp")}
                />
              )}
              {assignments.status === "success" && asgs.length === 0 && (
                <EmptyState title={t("noAssignments")} variant="compact" />
              )}
              {asgs.length > 0 && (
                <div className="flex flex-col gap-2">
                  {asgs.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center gap-3 rounded-[13px] border border-subtle px-3.5 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13.5px] font-extrabold text-ink">
                            {a.title}
                          </span>
                          {a.status === "closed" && (
                            <span className="shrink-0 rounded-pill bg-slate-100 px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide text-muted-strong">
                              {t("closedChip")}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted">
                          {catName(a.categoryId)} · {a.maxPoints} pts
                          {a.dueDate ? ` · ${formatDate(a.dueDate)}` : ""} ·{" "}
                          {t("gradedCount", { count: a.scoredCount ?? 0 })}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setScoreFor(a)}
                        className="shrink-0 rounded-[9px] border border-subtle bg-card px-3 py-1.5 text-[12.5px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {t("enterScores")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditFor(a)}
                        aria-label={t("editAssignmentA11y", { title: a.title })}
                        className="shrink-0 text-muted-faint hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Pencil className="size-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeAssignment(a.id)}
                        aria-label={t("deleteAssignmentA11y", {
                          title: a.title,
                        })}
                        className="shrink-0 text-muted-faint hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* computed grades */}
              <div className="mb-3 mt-6 font-heading text-base font-bold text-ink">
                {t("gradesTitle")}
              </div>
              {grades.status === "success" &&
              pg.learners.length > 0 &&
              pg.learners.some((l) => l.scoredCount > 0) ? (
                <div className="overflow-x-auto rounded-[14px] border border-subtle">
                  <table className="w-full border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-subtle bg-surface/50 text-left text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                        <th className="px-3 py-2">{t("student")}</th>
                        {pg.categories.map((c) => (
                          <th key={c.id} className="px-3 py-2">
                            {c.name}
                          </th>
                        ))}
                        <th className="px-3 py-2">{t("grade")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pg.learners.map((l) => (
                        <tr
                          key={l.learnerId}
                          className="border-b border-subtle last:border-0"
                        >
                          <td className="px-3 py-2 font-extrabold text-ink">
                            {l.name}
                          </td>
                          {pg.categories.map((c) => (
                            <td
                              key={c.id}
                              className="px-3 py-2 font-bold"
                              style={{
                                color:
                                  l.categoryAverages[c.name] != null
                                    ? masteryColor(l.categoryAverages[c.name])
                                    : undefined,
                              }}
                            >
                              {l.categoryAverages[c.name] != null
                                ? `${l.categoryAverages[c.name]}%`
                                : "—"}
                            </td>
                          ))}
                          <td
                            className="px-3 py-2 font-extrabold"
                            style={{
                              color:
                                l.scoredCount > 0
                                  ? masteryColor(l.weightedGrade)
                                  : undefined,
                            }}
                          >
                            {l.scoredCount > 0
                              ? `${l.weightedGrade}% ${l.letterGrade}`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : grades.status === "success" ? (
                <p className="text-[13px] text-muted">{t("noGrades")}</p>
              ) : grades.status === "error" ? (
                <ErrorState
                  title={tc("states.errorTitle")}
                  onRetry={grades.reload}
                  retryLabel={tc("actions.tryAgain")}
                  helpLabel={tc("actions.getHelp")}
                />
              ) : null}
            </div>
          </div>
        </TeacherStateRegion>
        {/* D05: versioned adaptive assignments (teacher_lesson_assignments) —
            separate feature from the points gradebook above. */}
        <AdaptiveAssignmentsSection />
      </div>

      {newOpen && (
        <NewAssignmentModal
          onClose={() => setNewOpen(false)}
          onCreated={reloadAll}
          categories={cats}
        />
      )}
      {scoreFor && (
        <ScoreModal
          assignment={scoreFor}
          onClose={() => setScoreFor(null)}
          onSaved={reloadAll}
        />
      )}
      {editFor && (
        <AssignmentEditModal
          assignment={editFor}
          categories={cats}
          onClose={() => setEditFor(null)}
          onSaved={reloadAll}
        />
      )}
      <UnsavedGuardDialog guard={rowGuard} />
    </div>
  );
}

function NewAssignmentModal({
  onClose,
  onCreated,
  categories,
}: {
  onClose: () => void;
  onCreated: () => void;
  categories: { id: string; name: string }[];
}) {
  const t = useTranslations("teacher.assignments");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [title, setTitle] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [maxPoints, setMaxPoints] = React.useState("100");
  const [dueDate, setDueDate] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const submit = async () => {
    if (!title.trim()) {
      toast(tc("validation.required"), { tone: "error" });
      return;
    }
    setSaving(true);
    const r = await api.createGradeAssignment({
      title: title.trim(),
      categoryId: categoryId || null,
      maxPoints: Number(maxPoints) || 100,
      dueDate: dueDate || null,
    });
    setSaving(false);
    if (r.status === "success") {
      onCreated();
      onClose();
    } else toast(tc("validation.saveFailed"), { tone: "error" });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t("newAssignment")}
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={submit}
            disabled={saving}
            className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {saving ? tc("states.loading") : tc("actions.save")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {tc("actions.cancel")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div>
          <Label htmlFor="a-title">{t("titleLabel")}</Label>
          <Input
            id="a-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("titlePlaceholder")}
          />
        </div>
        <div>
          <Label htmlFor="a-cat">{t("category")}</Label>
          <select
            id="a-cat"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3.5 text-[15px] font-semibold text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
          >
            <option value="">{t("uncategorized")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <Label htmlFor="a-max">{t("maxPoints")}</Label>
            <Input
              id="a-max"
              type="number"
              value={maxPoints}
              onChange={(e) => setMaxPoints(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="a-due">{t("dueDate")}</Label>
            <Input
              id="a-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}

function ScoreModal({
  assignment,
  onClose,
  onSaved,
}: {
  assignment: GradeAssignment;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("teacher.assignments");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const data = useResult(
    () => api.getAssignmentScores(assignment.id),
    [assignment.id],
  );
  const [draft, setDraft] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (data.status === "success" && data.data) {
      const init: Record<string, string> = {};
      for (const s of data.data.scores)
        init[s.learnerId] =
          s.pointsEarned == null ? "" : String(s.pointsEarned);
      setDraft(init);
    }
  }, [data.status, data.data]);

  const rows: GradeScoreRow[] = data.data?.scores ?? [];
  const max = data.data?.assignment.maxPoints ?? assignment.maxPoints;

  const save = async () => {
    setSaving(true);
    const scores = rows.map((r) => ({
      learnerId: r.learnerId,
      pointsEarned:
        draft[r.learnerId] === "" || draft[r.learnerId] == null
          ? null
          : Number(draft[r.learnerId]),
    }));
    const r = await api.saveAssignmentScores(assignment.id, scores);
    setSaving(false);
    if (r.status === "success") {
      // Success only inside the server envelope — the draft is gone only now.
      toast(tc("validation.looksGood"), { tone: "success" });
      onSaved();
      onClose();
      return;
    }
    // A closed assignment refuses scores server-side (403 assignment_closed):
    // say why; the draft stays byte-identical either way.
    const closed =
      (r.error?.details as { error?: string } | undefined)?.error ===
      "assignment_closed";
    toast(closed ? t("scoreClosedError") : tc("validation.saveFailed"), {
      tone: "error",
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={assignment.title}
      description={`${t("maxPoints")}: ${max}`}
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={save}
            disabled={saving || data.status !== "success"}
            className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {saving ? tc("states.loading") : t("saveScores")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {tc("actions.cancel")}
          </button>
        </>
      }
    >
      {data.status === "loading" && (
        <Loading label={tc("states.loading")} card={false} />
      )}
      {data.status === "success" && rows.length === 0 && (
        <p className="py-3 text-center text-[14px] text-muted">
          {t("noRoster")}
        </p>
      )}
      {data.status === "success" && rows.length > 0 && (
        <div className="flex flex-col gap-2">
          {rows.map((r) => (
            <div key={r.learnerId} className="flex items-center gap-3">
              <span className="flex-1 truncate text-[13.5px] font-extrabold text-ink">
                {r.name}
              </span>
              <Input
                type="number"
                value={draft[r.learnerId] ?? ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [r.learnerId]: e.target.value }))
                }
                className="w-24 text-right"
                placeholder="—"
                aria-label={t("pointsFor", { name: r.name })}
              />
              <span className="w-12 text-[12.5px] text-muted">/ {max}</span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
