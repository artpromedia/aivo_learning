"use client";

/**
 * D05 teacher surface: the teacher's OWN adaptive assignments (§15) —
 * distinct from the points gradebook on the same page. Lists the server's
 * versioned assignments, expands a row to show priorVersions, Edit PATCHes
 * with a changeReason (server bumps version + writes the immutable versions
 * row), Withdraw is a two-tap confirm (idempotent server-side).
 */
import * as React from "react";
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
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2";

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
      toast(res.error?.message ?? "error", { tone: "error" });
    }
  };

  const withdraw = async () => {
    if (!confirming) { setConfirming(true); return; }
    setBusy(true);
    const res = await withdrawAssignment(a.id);
    setBusy(false);
    setConfirming(false);
    if (res.status === "success") onChanged();
    else toast(res.error?.message ?? "error", { tone: "error" });
  };

  return (
    <li data-testid={`teacher-assignment-${a.id}`} className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => void expand()}
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left ${FOCUS}`}
      >
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-bold text-slate-900">
            {a.title} · {a.subject}{" "}
            <span className="font-semibold text-slate-500">{t("version", { v: a.version })}</span>
            {withdrawn ? <span className="ml-2 font-semibold text-amber-700">{t("withdrawn")}</span> : null}
          </span>
          <span className="block text-[12px] font-semibold text-slate-500">
            {a.dueAt ? format.dateTime(new Date(a.dueAt), { dateStyle: "medium", ...(a.dueTz ? { timeZone: a.dueTz } : {}) }) : ""}
          </span>
        </span>
        <span aria-hidden className="text-slate-400">{open ? "▾" : "▸"}</span>
      </button>
      {open ? (
        <div className="border-t border-slate-100 px-4 py-3">
          {detail && detail.priorVersions.length > 0 ? (
            <div className="mb-3">
              <p className="text-[12px] font-bold uppercase tracking-wide text-slate-500">{t("versions")}</p>
              <ul className="mt-1 flex flex-col gap-1">
                {detail.priorVersions.map((v) => (
                  <li key={v.version} className="text-[12px] font-semibold text-slate-600">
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
                  <label className="text-[12px] font-bold text-slate-600">
                    {t("dueAt")}
                    <input
                      type="date"
                      value={dueAt}
                      onChange={(e) => setDueAt(e.target.value)}
                      className="ml-2 rounded-md border border-slate-300 px-2 py-1 text-[13px]"
                    />
                  </label>
                  <label className="text-[12px] font-bold text-slate-600">
                    {t("changeReason")}
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="ml-2 rounded-md border border-slate-300 px-2 py-1 text-[13px]"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void save()}
                    data-testid={`assignment-save-${a.id}`}
                    className={`rounded-full bg-indigo-600 px-4 py-1.5 text-[12px] font-bold text-white ${FOCUS}`}
                  >
                    {t("save")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className={`rounded-full px-4 py-1.5 text-[12px] font-bold text-slate-600 ${FOCUS}`}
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
                    className={`rounded-full border border-slate-300 px-4 py-1.5 text-[12px] font-bold text-slate-700 ${FOCUS}`}
                  >
                    {t("edit")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void withdraw()}
                    data-testid={`assignment-withdraw-${a.id}`}
                    className={`rounded-full border border-red-300 px-4 py-1.5 text-[12px] font-bold text-red-700 ${FOCUS}`}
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
        <h2 className="text-[15px] font-bold text-slate-900">{t("section")}</h2>
        <p className="mt-1 text-[13px] text-slate-500">{t("empty")}</p>
      </section>
    );
  }
  if (items.length === 0) return null;
  return (
    <section aria-label={t("section")} className="mt-8" data-testid="adaptive-assignments">
      <h2 className="text-[15px] font-bold text-slate-900">{t("section")}</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {items.map((a) => (
          <Row key={a.id} a={a} onChanged={list.reload} />
        ))}
      </ul>
    </section>
  );
}
