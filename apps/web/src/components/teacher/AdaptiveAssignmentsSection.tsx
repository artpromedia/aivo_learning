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
  createAssignment,
  getAssignment,
  listSkillsForAssignmentPicker,
  listAssignmentClasses,
  listAssignmentRecipients,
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

function CreateAdaptiveAssignmentForm({
  onCreated,
  onCancel,
}: {
  onCreated: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("teacher.adaptiveAssignments");
  const { toast } = useToast();
  const [subject, setSubject] = React.useState("math");
  const [query, setQuery] = React.useState("");
  const [skillId, setSkillId] = React.useState("");
  const [standard, setStandard] = React.useState("");
  const [classroomId, setClassroomId] = React.useState("");
  const [target, setTarget] = React.useState<"class" | "group" | "learner">("class");
  const [groupId, setGroupId] = React.useState("");
  const [memberIds, setMemberIds] = React.useState<string[]>([]);
  const [title, setTitle] = React.useState("");
  const [dueAt, setDueAt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const classes = useResult(() => listAssignmentClasses(), []);
  const skills = useResult(
    () => listSkillsForAssignmentPicker({ subject, q: query, limit: 50 }),
    [subject, query],
    { identity: [subject, query] },
  );
  const recipients = useResult(() => listAssignmentRecipients(classroomId), [classroomId], {
    enabled: Boolean(classroomId),
    identity: classroomId,
  });
  const chosen = skills.data?.skills.find((s) => s.skillCode === skillId);
  const learners = recipients.data?.learners ?? [];
  const groups = recipients.data?.groups ?? [];
  const validMembers = memberIds.filter((id) => learners.some((learner) => learner.id === id));
  const validTarget =
    target === "class"
      ? learners.length > 0
      : target === "learner"
        ? validMembers.length === 1
        : groupId
          ? groups.some((group) => group.id === groupId)
          : validMembers.length > 1;
  const resetTarget = () => {
    setGroupId("");
    setMemberIds([]);
  };
  const resetSkill = () => {
    setSkillId("");
    setStandard("");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (
      busy ||
      !chosen ||
      !classroomId ||
      !validTarget ||
      recipients.status !== "success" ||
      skills.status !== "success"
    )
      return;
    setBusy(true);
    try {
      const result = await createAssignment({
        title: title.trim() || chosen.label,
        subject,
        skillCode: chosen.skillCode,
        standardCode: standard || undefined,
        priorityObjective: true,
        classroomId,
        targetType: target,
        groupId: target === "group" && groupId ? groupId : undefined,
        learnerIds:
          target === "learner" || (target === "group" && !groupId) ? validMembers : undefined,
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
      });
      if (result.status === "success") {
        toast(t("create.success"), { tone: "success" });
        onCreated();
      } else toast(t(mutationErrorKey(result.error?.code)), { tone: "error" });
    } catch {
      toast(t(mutationErrorKey(undefined)), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      data-testid="create-adaptive-assignment-form"
      className="mt-3 grid gap-3 rounded-md border border-default bg-card p-4 sm:grid-cols-2"
    >
      <label>
        {t("create.subject")}
        <select
          data-testid="adaptive-subject"
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            resetSkill();
          }}
          className={TEACHER_INPUT}
        >
          {[
            ["math", "math"],
            ["ela", "ela"],
            ["science", "science"],
            ["social_studies", "socialStudies"],
          ].map(([id, key]) => (
            <option key={id} value={id}>
              {t(`create.${key}`)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("create.search")}
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            resetSkill();
          }}
          className={TEACHER_INPUT}
        />
      </label>
      <label>
        {t("create.skill")}
        <select
          required
          data-testid="adaptive-skill"
          value={skillId}
          onChange={(e) => {
            setSkillId(e.target.value);
            setStandard("");
          }}
          className={TEACHER_INPUT}
        >
          <option value="">{t("create.chooseSkill")}</option>
          {(skills.data?.skills ?? []).map((skill) => (
            <option key={skill.skillCode} value={skill.skillCode}>
              {skill.label} · {skill.skillCode}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("create.standard")}
        <select
          data-testid="adaptive-standard"
          value={standard}
          onChange={(e) => setStandard(e.target.value)}
          disabled={!chosen}
          className={TEACHER_INPUT}
        >
          <option value="">{t("create.skillOnly")}</option>
          {chosen?.frameworkRefs.map((ref) => (
            <option key={ref} value={ref}>
              {ref}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("create.classroom")}
        <select
          required
          data-testid="adaptive-classroom"
          value={classroomId}
          onChange={(e) => {
            setClassroomId(e.target.value);
            resetTarget();
          }}
          className={TEACHER_INPUT}
        >
          <option value="">{t("create.chooseClass")}</option>
          {classes.data?.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("create.target")}
        <select
          data-testid="adaptive-target-type"
          value={target}
          onChange={(e) => {
            setTarget(e.target.value as typeof target);
            resetTarget();
          }}
          className={TEACHER_INPUT}
        >
          {(["class", "group", "learner"] as const).map((kind) => (
            <option key={kind} value={kind}>
              {t(`create.${kind}`)}
            </option>
          ))}
        </select>
      </label>
      {target === "learner" && (
        <label>
          {t("create.learner")}
          <select
            required
            data-testid="adaptive-learner"
            value={memberIds[0] ?? ""}
            onChange={(e) => setMemberIds([e.target.value])}
            className={TEACHER_INPUT}
          >
            <option value="">{t("create.chooseLearner")}</option>
            {learners.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {target === "group" && (
        <label>
          {t("create.group")}
          <select
            data-testid="adaptive-group"
            value={groupId}
            onChange={(e) => {
              setGroupId(e.target.value);
              setMemberIds([]);
            }}
            className={TEACHER_INPUT}
          >
            <option value="">{t("create.selectMembers")}</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {target === "group" && !groupId && (
        <fieldset>
          <legend>{t("create.selectMembers")}</legend>
          {learners.map((l) => (
            <label key={l.id} className="block">
              <input
                type="checkbox"
                checked={memberIds.includes(l.id)}
                onChange={(e) => {
                  const checked = e.currentTarget.checked;
                  setMemberIds((previous) =>
                    checked ? [...previous, l.id] : previous.filter((id) => id !== l.id),
                  );
                }}
              />{" "}
              {l.name}
            </label>
          ))}
        </fieldset>
      )}
      <label>
        {t("create.title")}
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={TEACHER_INPUT} />
      </label>
      <label>
        {t("create.due")}
        <input
          type="date"
          value={dueAt}
          onChange={(e) => setDueAt(e.target.value)}
          className={TEACHER_INPUT}
        />
      </label>
      {(classes.status === "error" ||
        skills.status === "error" ||
        (classroomId && recipients.status === "error")) && (
        <p role="alert">{t("create.loadError")}</p>
      )}
      {skills.status === "success" && !skills.data?.skills.length && (
        <p role="status">{t("create.noSkills")}</p>
      )}
      {classroomId && recipients.status === "success" && !learners.length && (
        <p role="status">{t("create.emptyTargets")}</p>
      )}
      <div className="flex items-center gap-2 sm:col-span-2">
        <button
          type="submit"
          disabled={
            busy ||
            !chosen ||
            !validTarget ||
            !classroomId ||
            recipients.status !== "success" ||
            skills.status !== "success"
          }
          data-testid="submit-adaptive-assignment"
          className={`rounded-sm bg-action px-4 py-2 text-sm font-bold text-white disabled:opacity-50 ${FOCUS}`}
        >
          {t("create.submit")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className={`rounded-sm px-3 py-2 text-sm font-bold ${FOCUS}`}
        >
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}

export function AdaptiveAssignmentsSection() {
  const t = useTranslations("teacher.adaptiveAssignments");
  const list = useResult(() => listTeacherAssignments(), []);
  const [creating, setCreating] = React.useState(false);
  const items = list.data ?? [];

  return (
    <section aria-label={t("section")} className="mt-8" data-testid="adaptive-assignments">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">{t("section")}</h2>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          data-testid="open-create-adaptive-assignment"
          className={`rounded-sm bg-action px-3 py-1.5 text-xs font-bold text-white ${FOCUS}`}
        >
          {creating ? t("create.close") : t("create.open")}
        </button>
      </div>
      {creating ? (
        <CreateAdaptiveAssignmentForm
          onCreated={() => {
            setCreating(false);
            list.reload();
          }}
          onCancel={() => setCreating(false)}
        />
      ) : null}
      {items.length === 0 ? (
        list.status === "success" ? <p className="mt-2 text-sm text-ink-2">{t("empty")}</p> : null
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {items.map((a) => (
            <Row key={a.id} a={a} onChanged={list.reload} />
          ))}
        </ul>
      )}
    </section>
  );
}
