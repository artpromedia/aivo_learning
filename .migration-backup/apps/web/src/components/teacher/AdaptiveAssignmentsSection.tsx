"use client";

/**
 * D05 teacher surface: the teacher's OWN adaptive assignments (§15) —
 * distinct from the points gradebook on the same page. Lists the server's
 * versioned assignments, expands a row to show priorVersions, Edit PATCHes
 * with a changeReason (server bumps version + writes the immutable versions
 * row), Withdraw is a two-tap confirm (idempotent server-side).
 */
import * as React from "react";
import { TEACHER_INPUT } from "@/components/teacher/ui/TeacherPage";
import { useFormatter, useTranslations } from "next-intl";
import {
  getAssignment,
  listTeacherAssignments,
  patchAssignment,
  withdrawAssignment,
  type AssignmentDetail,
  type LearnerAssignment,
} from "@/lib/api/lesson-shell";
import { useResult } from "@/lib/api/useResult";
import { useToast } from "@/components/primitives/Toast";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

/** Reviewed copy per error code the assignment routes return; generic otherwise. */
function mutationErrorKey(code: string | undefined): string {
  if (code === "SVC_409") return "errors.conflict";
  if (code === "SVC_404") return "errors.notFound";
  return "errors.generic";
}

function Row({
  a,
  onChanged,
}: {
  a: LearnerAssignment;
  onChanged: () => void;
}) {
  const t = useTranslations("teacher.adaptiveAssignments");
  const format = useFormatter();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [detail, setDetail] = React.useState<AssignmentDetail | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [dueAt, setDueAt] = React.useState(a.dueAt?.slice(0, 10) ?? "");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const withdrawn = a.status === "withdrawn";

  const expand = async () => {
    const next = !open;
    setOpen(next);
    if (next && !detail) {
      const res = await getAssignment(a.id);
      if (res.status === "success" && res.data) setDetail(res.data);
    }
  };

  const save = async () => {
    setBusy(true);
    const res = await patchAssignment(a.id, {
      ...(dueAt ? { dueAt: new Date(dueAt).toISOString() } : { dueAt: null }),
      changeReason: reason.trim() || undefined,
    });
    setBusy(false);
    if (res.status === "success") {
      setEditing(false);
      setDetail(null);
      onChanged();
    } else {
      toast(t(mutationErrorKey(res.error?.code)), { tone: "error" });
    }
  };

  const withdraw = async () => {
    if (!confirming) { setConfirming(true); return; }
    setBusy(true);
    const res = await withdrawAssignment(a.id);
    setBusy(false);
    setConfirming(false);
    if (res.status === "success") onChanged();
    else toast(t(mutationErrorKey(res.error?.code)), { tone: "error" });
  };

  return (
    <li data-testid={`teacher-assignment-${a.id}`} className="min-w-0 rounded-md border border-default bg-card">
      <button
        type="button"
        onClick={() => void expand()}
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left ${FOCUS}`}
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold text-ink">
            {a.title} · {a.subject}{" "}
            <span className="font-semibold text-ink-2">{t("version", { v: a.version })}</span>
            {withdrawn ? <span className="ml-2 font-semibold text-amber-700">{t("withdrawn")}</span> : null}
          </span>
          <span className="block text-xs font-semibold text-ink-2">
            {a.dueAt ? format.dateTime(new Date(a.dueAt), { dateStyle: "medium", ...(a.dueTz ? { timeZone: a.dueTz } : {}) }) : ""}
          </span>
        </span>
        <span aria-hidden className="text-ink-2">{open ? "▾" : "▸"}</span>
      </button>
      {open ? (
        <div className="border-t border-default px-4 py-3">
          {detail && detail.priorVersions.length > 0 ? (
            <div className="mb-3">
              <p className="text-xs font-bold uppercase tracking-wide text-ink-2">{t("versions")}</p>
              <ul className="mt-1 flex flex-col gap-1">
                {detail.priorVersions.map((v) => (
                  <li key={v.version} className="text-xs font-semibold text-ink-2">
                    {t("version", { v: v.version })} — {v.changeReason ?? "—"} ·{" "}
                    {format.dateTime(new Date(v.createdAt), { dateStyle: "medium" })}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {!withdrawn ? (
            <div className="flex flex-wrap items-end gap-3">
              {editing ? (
                <>
                  <label className="text-xs font-bold text-ink-2">
                    {t("dueAt")}
                    <input
                      type="date"
                      value={dueAt}
                      onChange={(e) => setDueAt(e.target.value)}
                      className={TEACHER_INPUT}
                    />
                  </label>
                  <label className="text-xs font-bold text-ink-2">
                    {t("changeReason")}
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className={TEACHER_INPUT}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void save()}
                    data-testid={`assignment-save-${a.id}`}
                    className={`rounded-sm bg-action px-4 py-1.5 text-xs font-bold text-white ${FOCUS}`}
                  >
                    {t("save")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className={`rounded-sm px-4 py-1.5 text-xs font-bold text-ink-2 ${FOCUS}`}
                  >
                    {t("cancel")}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    data-testid={`assignment-edit-${a.id}`}
                    className={`rounded-sm border border-slate-300 px-4 py-1.5 text-xs font-bold text-slate-700 ${FOCUS}`}
                  >
                    {t("edit")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void withdraw()}
                    data-testid={`assignment-withdraw-${a.id}`}
                    className={`rounded-sm border border-red-300 px-4 py-1.5 text-xs font-bold text-red-700 ${FOCUS}`}
                  >
                    {confirming ? t("withdrawConfirm") : t("withdraw")}
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function AdaptiveAssignmentsSection() {
  const t = useTranslations("teacher.adaptiveAssignments");
  const list = useResult(() => listTeacherAssignments(), []);
  const items = list.data ?? [];
  if (list.status === "success" && items.length === 0) {
    return (
      <section aria-label={t("section")} className="mt-8">
        <h2 className="text-base font-bold text-ink">{t("section")}</h2>
        <p className="mt-1 text-sm text-ink-2">{t("empty")}</p>
      </section>
    );
  }
  if (items.length === 0) return null;
  return (
    <section aria-label={t("section")} className="mt-8" data-testid="adaptive-assignments">
      <h2 className="text-base font-bold text-ink">{t("section")}</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {items.map((a) => (
          <Row key={a.id} a={a} onChanged={list.reload} />
        ))}
      </ul>
    </section>
  );
}
