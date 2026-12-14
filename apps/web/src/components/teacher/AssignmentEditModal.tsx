"use client";

import * as React from "react";
import { TEACHER_PRIMARY_BUTTON, TEACHER_SECONDARY_BUTTON, TEACHER_INPUT, TEACHER_FIELD, TEACHER_LABEL, TEACHER_MODAL } from "@/components/teacher/ui/TeacherPage";
import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTeacherCount } from "@/components/teacher/useTeacherCount";
import type { GradeAssignment } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { FieldError } from "@/components/states/FieldError";
import { ConflictResolver, type ConflictField } from "@/components/shared/ConflictResolver";
import { useUnsavedGuard } from "@/components/hooks/useUnsavedGuard";
import { UnsavedGuardDialog } from "@/components/hooks/UnsavedGuardDialog";

/**
 * Assignment edit modal (design board 1d, F3). Seeded from the current
 * record + its version token (updatedAt); every save sends If-Match.
 *
 *   • Fields: title, category, status (Open=published / Closed=closed — the
 *     existing status column; closed blocks score saving server-side), max
 *     points, due date. NO instructions field: the column does not exist
 *     this wave and nothing here renders what the server can't store.
 *   • MaxPointsWarning: the moment the drafted max differs from the original
 *     AND scores exist, Save requires the explicit ack — entered points are
 *     NEVER auto-scaled (AC-09/AC-12); reverting the value clears the ack.
 *   • Cmd/Ctrl+Enter saves; Enter in a text field does not.
 *   • 412 → ConflictResolver replaces the footer; Take theirs reseeds
 *     (dirty resets), Apply anyway re-sends ONCE with the fresh version.
 *   • Esc/backdrop/Cancel/route-away while dirty → Keep editing / Discard.
 *   • Success closes ONLY inside the server success envelope; failure keeps
 *     the draft byte-identical and Save doubles as Retry.
 */
export interface AssignmentEditModalProps {
  assignment: GradeAssignment;
  categories: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}

const toDateInput = (iso?: string | null): string => (iso ? String(iso).slice(0, 10) : "");
const STATUS_VALUES = ["published", "closed"] as const;

export function AssignmentEditModal({ assignment, categories, onClose, onSaved }: AssignmentEditModalProps) {
  const count = useTeacherCount();
  const t = useTranslations("teacher.assignments");
  const tc = useTranslations("common");
  const [title, setTitle] = React.useState(assignment.title);
  const [categoryId, setCategoryId] = React.useState(assignment.categoryId ?? "");
  const [status, setStatus] = React.useState<string>(
    STATUS_VALUES.includes(assignment.status as (typeof STATUS_VALUES)[number]) ? assignment.status : "published",
  );
  const [maxPoints, setMaxPoints] = React.useState(String(assignment.maxPoints));
  const [dueDate, setDueDate] = React.useState(toDateInput(assignment.dueDate));
  const [version, setVersion] = React.useState(assignment.updatedAt);
  const [seed, setSeed] = React.useState(assignment);
  const [ack, setAck] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [titleErr, setTitleErr] = React.useState<string | null>(null);
  const [maxErr, setMaxErr] = React.useState<string | null>(null);
  const [conflict, setConflict] = React.useState<{ theirs: GradeAssignment; serverUpdatedAt?: string; serverUpdatedBy?: string } | null>(null);
  const [applied, setApplied] = React.useState(false);
  const ackId = React.useId();

  const maxNum = maxPoints.trim() === "" ? NaN : Number(maxPoints);
  const maxValid = Number.isFinite(maxNum) && maxNum > 0;
  const scored = seed.scoredCount;
  const maxChanged = maxValid && maxNum !== seed.maxPoints;
  // An absent count cannot establish that changing the denominator is harmless.
  const needsAck = maxChanged && (scored == null || scored > 0);

  const reseedFrom = React.useCallback((record: GradeAssignment, freshVersion?: string) => {
    setSeed(record);
    setTitle(record.title);
    setCategoryId(record.categoryId ?? "");
    setStatus(STATUS_VALUES.includes(record.status as (typeof STATUS_VALUES)[number]) ? record.status : "published");
    setMaxPoints(String(record.maxPoints));
    setDueDate(toDateInput(record.dueDate));
    setVersion(freshVersion ?? record.updatedAt);
    setAck(false);
    setConflict(null);
    setApplied(false);
  }, []);

  // Reverting max points to the original clears the ack (interactions 1d).
  React.useEffect(() => {
    if (!needsAck) setAck(false);
  }, [needsAck]);

  const changes = React.useMemo(() => {
    const patch: { title?: string; categoryId?: string | null; maxPoints?: number; dueDate?: string | null; status?: "published" | "closed" } = {};
    if (title.trim() !== seed.title) patch.title = title.trim();
    if ((categoryId || null) !== (seed.categoryId ?? null)) patch.categoryId = categoryId || null;
    if (maxValid && maxNum !== seed.maxPoints) patch.maxPoints = maxNum;
    if (dueDate !== toDateInput(seed.dueDate)) patch.dueDate = dueDate || null;
    const seedStatus = STATUS_VALUES.includes(seed.status as (typeof STATUS_VALUES)[number]) ? seed.status : "published";
    if (status !== seedStatus) patch.status = status as "published" | "closed";
    return patch;
  }, [title, categoryId, maxValid, maxNum, dueDate, status, seed]);

  const dirty = Object.keys(changes).length > 0 || (!maxValid && maxPoints !== String(seed.maxPoints));
  const guard = useUnsavedGuard(dirty);

  const validate = (): boolean => {
    let ok = true;
    if (!title.trim()) { setTitleErr(t("titleRequired")); ok = false; } else setTitleErr(null);
    if (!maxValid) { setMaxErr(t("maxPointsInvalid")); ok = false; } else setMaxErr(null);
    return ok;
  };

  const save = async (ifMatchOverride?: string) => {
    if (saving) return;
    if (!validate()) return;
    if (needsAck && !ack) return; // button carries the visible reason
    if (Object.keys(changes).length === 0) { onClose(); return; }
    setSaving(true);
    setSaveError(null);
    const r = await api.updateGradeAssignment(assignment.id, changes, { ifMatch: ifMatchOverride ?? version });
    setSaving(false);
    if (r.status === "success") {
      // Success ONLY inside the server envelope: close + panels re-read.
      onSaved();
      onClose();
      return;
    }
    if (r.error?.code === "VERSION_CONFLICT") {
      const details = (r.error.details ?? {}) as { serverRecord?: { assignment?: GradeAssignment }; serverUpdatedAt?: string; serverUpdatedBy?: string };
      const theirs = details.serverRecord?.assignment;
      if (theirs) {
        setConflict({ theirs, serverUpdatedAt: details.serverUpdatedAt, serverUpdatedBy: details.serverUpdatedBy });
        setApplied(false);
        return;
      }
    }
    setSaveError(r.error?.message && r.error.message !== "version_conflict" ? r.error.message : tc("validation.saveFailed"));
  };

  const requestClose = () => guard.request(onClose);

  const conflictFields: ConflictField[] = [
    { key: "title", label: t("titleLabel") },
    { key: "categoryId", label: t("category"), format: (v) => (v ? (categories.find((c) => c.id === v)?.name ?? String(v)) : t("uncategorized")) },
    { key: "maxPoints", label: t("maxPoints") },
    { key: "dueDate", label: t("dueDate"), format: (v) => (v ? String(v).slice(0, 10) : "—") },
    { key: "status", label: t("statusLabel"), format: (v) => (v === "closed" ? t("statusClosed") : t("statusOpen")) },
  ];

  const theirsRecord = (r: GradeAssignment): Record<string, unknown> => ({
    title: r.title,
    categoryId: r.categoryId ?? null,
    maxPoints: r.maxPoints,
    dueDate: toDateInput(r.dueDate) || null,
    status: STATUS_VALUES.includes(r.status as (typeof STATUS_VALUES)[number]) ? r.status : "published",
  });

  return (
    <>
      <Modal
        open
        onClose={requestClose}
        title={t("editAssignmentTitle")}
        size="md"
        className={TEACHER_MODAL + " max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:max-h-[92dvh] max-md:max-w-none max-md:overflow-y-auto max-md:rounded-b-none"}
        footer={
          conflict ? undefined : (
            <>
              <Button
                className={TEACHER_PRIMARY_BUTTON + " [&]:bg-none [&]:bg-action [&]:shadow-none [&]:rounded-sm [&:hover]:translate-y-0 [&:focus-visible]:ring-0"}
                variant="primary"
                shape="rounded"
                loading={saving}
                disabled={saving || (needsAck && !ack)}
                onClick={() => void save()}
                aria-describedby={needsAck && !ack ? `${ackId}-warning` : undefined}
              >
                {saving ? t("rowSaving") : tc("actions.save")}
              </Button>
              <Button className={TEACHER_SECONDARY_BUTTON} variant="ghost" shape="rounded" onClick={requestClose} disabled={saving}>
                {tc("actions.cancel")}
              </Button>
            </>
          )
        }
      >
        <div
          className="flex flex-col gap-3.5"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void save();
            }
          }}
        >
          <div>
            <Label className={TEACHER_LABEL} htmlFor="ae-title">{t("titleLabel")}</Label>
            <Input containerClassName={TEACHER_FIELD} id="ae-title" value={title} disabled={saving} onChange={(e) => setTitle(e.target.value)} state={titleErr ? "error" : "default"} />
            {titleErr && <FieldError>{titleErr}</FieldError>}
          </div>
          <div>
            <Label className={TEACHER_LABEL} htmlFor="ae-cat">{t("category")}</Label>
            <select
              id="ae-cat"
              value={categoryId}
              disabled={saving}
              onChange={(e) => setCategoryId(e.target.value)}
              className={TEACHER_INPUT}
            >
              <option value="">{t("uncategorized")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <Label className={TEACHER_LABEL} htmlFor="ae-status">{t("statusLabel")}</Label>
            <select
              id="ae-status"
              value={status}
              disabled={saving}
              onChange={(e) => setStatus(e.target.value)}
              className={TEACHER_INPUT}
            >
              <option value="published">{t("statusOpen")}</option>
              <option value="closed">{t("statusClosed")}</option>
            </select>
            {status === "closed" && <p className="mt-1 text-xs text-ink-2">{t("statusClosedHelp")}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3.5 max-md:grid-cols-1">
            <div>
              <Label className={TEACHER_LABEL} htmlFor="ae-max">{t("maxPoints")}</Label>
              <Input containerClassName={TEACHER_FIELD}
                id="ae-max"
                type="number"
                inputMode="decimal"
                value={maxPoints}
                disabled={saving}
                onChange={(e) => setMaxPoints(e.target.value)}
                onBlur={() => setMaxErr(maxValid ? null : t("maxPointsInvalid"))}
                state={maxErr ? "error" : "default"}
              />
              {maxErr && <FieldError>{maxErr}</FieldError>}
            </div>
            <div>
              <Label className={TEACHER_LABEL} htmlFor="ae-due">{t("dueDate")}</Label>
              <Input containerClassName={TEACHER_FIELD} id="ae-due" type="date" value={dueDate} disabled={saving} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>

          {needsAck && (
            <div id={`${ackId}-warning`} className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3.5" data-testid="max-points-warning">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-800">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                {t("maxPointsWarningTitle")}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-amber-800">
                {scored == null
                  ? count("graded")
                  : t("maxPointsWarningBody", { count: scored, from: seed.maxPoints, to: maxNum })}
              </p>
              <label className="mt-2 flex cursor-pointer items-start gap-2 text-xs font-bold text-amber-900">
                <input
                  id={ackId}
                  type="checkbox"
                  checked={ack}
                  disabled={saving}
                  onChange={(e) => setAck(e.target.checked)}
                  className="mt-0.5 size-4 accent-amber-600"
                />
                {t("maxPointsAck")}
              </label>
            </div>
          )}

          {saveError && (
            <p role="alert" aria-live="assertive" className="text-sm font-bold text-red-600">{saveError}</p>
          )}

          {conflict && (
            <ConflictResolver
              fields={conflictFields}
              yours={changes as Record<string, unknown>}
              theirs={theirsRecord(conflict.theirs)}
              serverUpdatedAt={conflict.serverUpdatedAt}
              serverUpdatedBy={conflict.serverUpdatedBy}
              pending={saving}
              onTakeTheirs={() => reseedFrom(conflict.theirs, conflict.serverUpdatedAt)}
              onApplyAnyway={() => {
                if (applied) return; // exactly one explicit overwrite per conflict
                setApplied(true);
                void save(conflict.serverUpdatedAt ?? conflict.theirs.updatedAt);
              }}
            />
          )}
        </div>
      </Modal>
      <UnsavedGuardDialog guard={guard} />
    </>
  );
}
