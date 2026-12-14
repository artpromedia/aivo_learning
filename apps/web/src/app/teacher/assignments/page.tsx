"use client";

import * as React from "react";
import { TEACHER_SECONDARY_BUTTON, TeacherPage, TeacherPageHeader, TeacherSection, TeacherStateFrame, TeacherStatePanel, TeacherSkeleton, TEACHER_PRIMARY_BUTTON, TEACHER_ICON_BUTTON, TEACHER_INPUT, TEACHER_FIELD, TEACHER_LABEL, TEACHER_ROW, TEACHER_MODAL, TEACHER_TABLE_WRAP, TEACHER_TH, TEACHER_TD, teacherMasteryTone } from "@/components/teacher/ui/TeacherPage";
import { useTranslations } from "next-intl";
import { useTeacherCount } from "@/components/teacher/useTeacherCount";
import { Plus, Trash2, Pencil } from "lucide-react";
import type { GradeAssignment, GradeScoreRow } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";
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
  const count = useTeacherCount();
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
    <TeacherPage>
      <TeacherPageHeader title={t("title")} description={t("subtitle")} />

      <AdaptiveAssignmentsSection />

      <TeacherStateFrame>
        <TeacherStateRegion
          area="assignments"
          status={assignments.status}
          errorCode={assignments.error?.code}
          empty={false}
          loading={<TeacherSkeleton label={tc("states.loading")} />}
          unavailable={
            <TeacherStateFrame><ErrorState
              title={tc("states.errorTitle")}
              onRetry={reloadAll}
              retryLabel={tc("actions.tryAgain")}
              helpLabel={tc("actions.getHelp")}
              retryTestId="teacher-assignments-retry"
            /></TeacherStateFrame>
          }
          emptyView={null}
        >
          <div className="grid items-start gap-4 min-[1100px]:grid-cols-[340px_minmax(0,1fr)]">
            {/* categories */}
            <TeacherSection>
              <div className="mb-3 font-heading text-base font-bold text-ink">
                {t("categories")}
              </div>
              {policy.status === "error" && (
                <TeacherStateFrame><ErrorState
                  className="mb-2 px-4 py-5"
                  title={tc("states.errorTitle")}
                  onRetry={policy.reload}
                  retryLabel={tc("actions.tryAgain")}
                  helpLabel={tc("actions.getHelp")}
                /></TeacherStateFrame>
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
                  <p className="text-sm text-ink-2">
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
                <div className="min-w-0 flex-1 basis-32">
                  <Label className={TEACHER_LABEL} htmlFor="cat-name">{t("addCategory")}</Label>
                  <Input containerClassName={TEACHER_FIELD}
                    id="cat-name"
                    value={catName2}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder={t("categoryPlaceholder")}
                  />
                </div>
                <div className="w-16">
                  <Label className={TEACHER_LABEL} htmlFor="cat-weight">{t("weight")}</Label>
                  <Input containerClassName={TEACHER_FIELD}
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
                  className={TEACHER_ICON_BUTTON}
                >
                  <Plus className="size-5" aria-hidden />
                </button>
              </div>
            </TeacherSection>

            {/* assignments */}
            <TeacherSection>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="font-heading text-base font-bold text-ink">
                  {t("panelAssignments")}
                </div>
                <button
                  type="button"
                  onClick={() => setNewOpen(true)}
                  className={TEACHER_PRIMARY_BUTTON}
                >
                  <Plus className="size-4" aria-hidden /> {t("newAssignment")}
                </button>
              </div>
              {assignments.status === "loading" && (
                <TeacherSkeleton label={tc("states.loading")} />
              )}
              {assignments.status === "error" && (
                <TeacherStateFrame><ErrorState
                  title={tc("states.errorTitle")}
                  onRetry={assignments.reload}
                  retryLabel={tc("actions.tryAgain")}
                  helpLabel={tc("actions.getHelp")}
                /></TeacherStateFrame>
              )}
              {assignments.status === "success" && asgs.length === 0 && (
                <TeacherStatePanel kind="empty" title={t("noAssignments")} />
              )}
              {asgs.length > 0 && (
                <div className="flex flex-col gap-2">
                  {asgs.map((a) => (
                    <div
                      key={a.id}
                      className={cn(TEACHER_ROW, "flex flex-wrap items-center gap-3")}
                    >
                      <div className="min-w-0 basis-full min-[834px]:flex-1 min-[834px]:basis-32">
                        <div className="flex items-center gap-2">
                          <span className="break-words text-sm font-bold text-ink">
                            {a.title}
                          </span>
                          {a.status === "closed" && (
                            <span className="shrink-0 rounded-sm bg-slate-100 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-ink-2">
                              {t("closedChip")}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-ink-2">
                          {catName(a.categoryId)} · {t("pointsValue", { points: a.maxPoints })}
                          {a.dueDate ? ` · ${formatDate(a.dueDate)}` : ""} ·{" "}
                          {a.scoredCount == null ? count("graded") : t("gradedCount", { count: a.scoredCount })}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setScoreFor(a)}
                        className="shrink-0 rounded-md border border-default bg-card px-3 py-1.5 text-xs font-bold text-ink hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                      >
                        {t("enterScores")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditFor(a)}
                        aria-label={t("editAssignmentA11y", { title: a.title })}
                        className={TEACHER_ICON_BUTTON}
                      >
                        <Pencil className="size-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeAssignment(a.id)}
                        aria-label={t("deleteAssignmentA11y", {
                          title: a.title,
                        })}
                        className={TEACHER_ICON_BUTTON}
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
                <div className={TEACHER_TABLE_WRAP + " focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"} tabIndex={0} role="region" aria-label={t("gradesTitle")}>
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-default bg-surface/50 text-left text-xs font-bold uppercase tracking-wide text-ink-2">
                        <th className={TEACHER_TH}>{t("student")}</th>
                        {pg.categories.map((c) => (
                          <th key={c.id} className={TEACHER_TH}>
                            {c.name}
                          </th>
                        ))}
                        <th className={TEACHER_TH}>{t("grade")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pg.learners.map((l) => (
                        <tr
                          key={l.learnerId}
                          className="border-b border-default last:border-0"
                        >
                          <td className={TEACHER_TD}>
                            {l.name}
                          </td>
                          {pg.categories.map((c) => (
                            <td
                              key={c.id}
                              className={cn(TEACHER_TD, "font-bold", l.categoryAverages[c.name] != null && teacherMasteryTone(l.categoryAverages[c.name]))}
                            >
                              {l.categoryAverages[c.name] != null
                                ? `${l.categoryAverages[c.name]}%`
                                : "—"}
                            </td>
                          ))}
                          <td
                            className={cn(TEACHER_TD, "font-bold", l.scoredCount > 0 && teacherMasteryTone(l.weightedGrade))}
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
                <p className="text-sm text-ink-2">{t("noGrades")}</p>
              ) : grades.status === "error" ? (
                <TeacherStateFrame><ErrorState
                  title={tc("states.errorTitle")}
                  onRetry={grades.reload}
                  retryLabel={tc("actions.tryAgain")}
                  helpLabel={tc("actions.getHelp")}
                /></TeacherStateFrame>
              ) : null}
            </TeacherSection>
          </div>
        </TeacherStateRegion>
      </TeacherStateFrame>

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
    </TeacherPage>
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
      className={TEACHER_MODAL}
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
            className={TEACHER_PRIMARY_BUTTON}
          >
            {saving ? tc("states.loading") : tc("actions.save")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className={TEACHER_SECONDARY_BUTTON}
          >
            {tc("actions.cancel")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div>
          <Label className={TEACHER_LABEL} htmlFor="a-title">{t("titleLabel")}</Label>
          <Input containerClassName={TEACHER_FIELD}
            id="a-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("titlePlaceholder")}
          />
        </div>
        <div>
          <Label className={TEACHER_LABEL} htmlFor="a-cat">{t("category")}</Label>
          <select
            id="a-cat"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className={TEACHER_INPUT}
          >
            <option value="">{t("uncategorized")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-1 gap-3.5 min-[834px]:grid-cols-2">
          <div>
            <Label className={TEACHER_LABEL} htmlFor="a-max">{t("maxPoints")}</Label>
            <Input containerClassName={TEACHER_FIELD}
              id="a-max"
              type="number"
              value={maxPoints}
              onChange={(e) => setMaxPoints(e.target.value)}
            />
          </div>
          <div>
            <Label className={TEACHER_LABEL} htmlFor="a-due">{t("dueDate")}</Label>
            <Input containerClassName={TEACHER_FIELD}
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
    if (saving || data.status !== "success" || !rows.length || rows.some((row) => draft[row.learnerId] == null)) return;
    setSaving(true);
    const scores = rows.map((r) => ({
      learnerId: r.learnerId,
      pointsEarned:
        draft[r.learnerId] === "" || draft[r.learnerId] == null
          ? null
          : Number(draft[r.learnerId]),
    }));
    const r = await api.saveAssignmentScores(assignment.id, scores, {
      ifMatch: data.data?.assignment.scoreVersion,
    });
    setSaving(false);
    if (r.status === "success" && r.data?.saved === scores.length) {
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
      className={TEACHER_MODAL}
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
            disabled={saving || data.status !== "success" || !rows.length}
            className={TEACHER_PRIMARY_BUTTON}
          >
            {saving ? tc("states.loading") : t("saveScores")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className={TEACHER_SECONDARY_BUTTON}
          >
            {tc("actions.cancel")}
          </button>
        </>
      }
    >
      {data.status === "loading" && (
        <TeacherSkeleton label={tc("states.loading")} />
      )}
      {data.status === "success" && rows.length === 0 && (
        <p className="py-3 text-center text-sm text-ink-2">
          {t("noRoster")}
        </p>
      )}
      {data.status === "success" && rows.length > 0 && (
        <div className="flex flex-col gap-2">
          {rows.map((r) => (
            <div key={r.learnerId} className="flex items-center gap-3">
              <span className="flex-1 truncate text-sm font-bold text-ink">
                {r.name}
              </span>
              <Input containerClassName={TEACHER_FIELD}
                type="number"
                value={draft[r.learnerId] ?? ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [r.learnerId]: e.target.value }))
                }
                className="min-w-0 w-full text-right text-sm placeholder:text-ink-2"
                placeholder="—"
                aria-label={t("pointsFor", { name: r.name })}
              />
              <span className="w-12 text-xs text-ink-2">/ {max}</span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
