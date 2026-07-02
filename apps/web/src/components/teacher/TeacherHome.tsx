"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ClipboardCheck, Upload, MessageSquare, UserPlus, ChevronRight, type LucideIcon } from "lucide-react";
import type { RosterStudent } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { TUTORS } from "@/lib/tutors";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { kpiLabel } from "@/lib/kpi-i18n";
import { ErrorState } from "@/components/states/ErrorState";

const KPI_COLOR = ["text-teal-600", "text-primary", "text-amber-600", "text-sky-500"];
const FLAG_TONE: Record<string, string> = {
  warn: "bg-amber-50 text-amber-700",
  info: "bg-sky-50 text-sky-600",
  ok: "bg-emerald-50 text-emerald-600",
};

export function TeacherHome({ name }: { name: string }) {
  const t = useTranslations("teacher.home");
  const tc = useTranslations("common");
  const kpis = useResult(() => api.getTeacherKpis(), []);
  const students = useResult(() => api.listStudentsForTeacher(), []);
  // Real syllabus alignment from family-svc — surfaces the upload pipeline's outcome
  // beyond the upload page. Only rendered when at least one subject actually matched.
  const syllabus = useResult(() => api.listSyllabusUploads(), []);
  const [inviteOpen, setInviteOpen] = React.useState(false);

  const attention = (students.data ?? []).filter((s) => s.flag);
  const openInviteParent = () => setInviteOpen(true);
  const quick: { key: string; href?: string; onClick?: () => void; icon: LucideIcon; tint: string }[] = [
    { key: "developIep", href: "/teacher/iep", icon: ClipboardCheck, tint: "bg-teal-50 text-teal-600" },
    { key: "uploadSyllabus", href: "/teacher/syllabus", icon: Upload, tint: "bg-primary/10 text-primary" },
    { key: "messageFamily", href: "/teacher/messages", icon: MessageSquare, tint: "bg-sky-50 text-sky-600" },
    { key: "inviteParent", onClick: openInviteParent, icon: UserPlus, tint: "bg-teal-50 text-teal-600" },
  ];

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("greeting", { name })}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      {/* KPI strip */}
      <div className="mt-5 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {kpis.status === "success" &&
          kpis.data!.map((k, i) => (
            <div key={k.label} className="rounded-[16px] border border-default bg-card p-[18px]">
              <div className="text-xs font-extrabold text-muted">{kpiLabel(t, k.label)}</div>
              <div className={cn("mt-1 font-heading text-[28px] font-bold", KPI_COLOR[i % 4])}>{k.value}</div>
            </div>
          ))}
        {kpis.status === "loading" && [0, 1, 2, 3].map((i) => <div key={i} className="h-[88px] rounded-[16px] border border-default bg-card" />)}
        {kpis.status === "error" && (
          <div className="col-span-2 flex items-center justify-between gap-3 rounded-[16px] border border-default bg-card p-[18px] xl:col-span-4">
            <span className="text-[13px] font-bold text-muted">{t("errorTitle")}</span>
            <button type="button" onClick={kpis.reload} className="rounded-[10px] border border-subtle bg-surface px-3 py-1.5 text-[12.5px] font-extrabold text-primary hover:bg-card">{tc("actions.tryAgain")}</button>
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        {/* needs attention */}
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3 flex items-center justify-between">
            <div className="font-heading text-base font-bold text-ink">{t("attentionTitle")}</div>
            <Link href="/teacher/students" className="text-[13px] font-extrabold text-primary hover:underline">{t("allStudents")} →</Link>
          </div>
          {students.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
          {students.status === "error" && (
            <ErrorState title={t("errorTitle")} onRetry={students.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
          )}
          {students.status === "success" && attention.length === 0 && <p className="py-6 text-center text-[14px] text-muted">{t("emptyAttention")}</p>}
          {students.status === "success" && attention.length > 0 && (
            <div className="flex flex-col gap-2.5">
              {attention.map((s) => (
                <AttentionRow key={s.id} student={s} />
              ))}
            </div>
          )}
        </div>

        {/* quick actions */}
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("quickActions")}</div>
          <div className="flex flex-col gap-2.5">
            {quick.map(({ key, href, onClick, icon: Icon, tint }) => {
              const cls =
                "flex items-center gap-3 rounded-xl border border-default bg-surface px-3.5 py-3 text-left text-[13.5px] font-extrabold text-ink hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
              const inner = (
                <>
                  <span className={cn("grid size-[30px] shrink-0 place-items-center rounded-[9px]", tint)}>
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="flex-1">{t(key)}</span>
                  <ChevronRight className="size-4 text-muted-faint" aria-hidden />
                </>
              );
              return href ? (
                <Link key={key} href={href} className={cls}>
                  {inner}
                </Link>
              ) : (
                <button key={key} type="button" onClick={onClick} className={cls}>
                  {inner}
                </button>
              );
            })}
          </div>
          {/* Downstream surface of the syllabus pipeline: the subjects the teacher's uploads
              actually matched (subject → tutor via the lib/tutors.ts registry). English
              source-of-truth copy; pending key teacher.home.syllabusMatched. */}
          {syllabus.status === "success" && syllabus.data!.alignedSubjects.length > 0 && (
            <p className="mt-3 text-xs font-semibold text-muted">
              Syllabus matched:{" "}
              {syllabus
                .data!.alignedSubjects.map((subject) => {
                  const tutor = TUTORS.find((tu) => tu.subject === subject);
                  return tutor ? `${subject} · ${tutor.name}` : subject;
                })
                .join(", ")}
            </p>
          )}
        </div>
      </div>

      <InviteParentModal open={inviteOpen} onClose={() => setInviteOpen(false)} students={students.data ?? []} />
    </div>
  );
}

function InviteParentModal({
  open,
  onClose,
  students,
}: {
  open: boolean;
  onClose: () => void;
  students: RosterStudent[];
}) {
  const t = useTranslations("teacher.invite");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [parentName, setParentName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [learnerId, setLearnerId] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const reset = () => {
    setParentName("");
    setEmail("");
    setLearnerId("");
  };
  const close = () => {
    reset();
    onClose();
  };

  const invite = async () => {
    const value = email.trim();
    if (!value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast(tc("validation.email"), { tone: "error" });
      return;
    }
    // family-svc invite-parent is learner-scoped: the teacher must say whose parent this is.
    if (!learnerId) {
      toast(tc("validation.required"), { tone: "error" });
      return;
    }
    setSending(true);
    const r = await api.inviteParent({
      learnerId,
      parentEmail: value,
      notes: parentName.trim() ? `Parent name: ${parentName.trim()}` : undefined,
    });
    setSending(false);
    if (r.status === "success") {
      // The invite row exists either way; when comms-svc couldn't deliver the
      // email, say so instead of implying the parent received it.
      if (r.data?.emailDelivery === "failed") toast(t("sentNoEmail", { email: value }), { tone: "error" });
      else toast(t("sent", { email: value }), { tone: "success" });
      close();
    } else {
      toast(tc("validation.saveFailed"), { tone: "error" });
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={t("title")}
      description={t("subtitle")}
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={invite}
            disabled={sending}
            className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("send")}
          </button>
          <button
            type="button"
            onClick={close}
            className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("cancel")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div>
          <Label htmlFor="invite-parent-name">{t("parentName")}</Label>
          <Input
            id="invite-parent-name"
            type="text"
            placeholder={t("parentNamePlaceholder")}
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="invite-parent-email">{t("email")}</Label>
          <Input
            id="invite-parent-email"
            type="email"
            placeholder={t("emailPlaceholder")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="invite-parent-learner">{t("learner")}</Label>
          {students.length > 0 ? (
            <select
              id="invite-parent-learner"
              value={learnerId}
              onChange={(e) => setLearnerId(e.target.value)}
              className="h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3.5 text-[15px] font-semibold text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
            >
              <option value="">—</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : (
            // The invite is learner-scoped; without a roster there is nothing
            // to attach the parent to — say so instead of hiding the field and
            // letting the submit fail with a generic validation error.
            <p id="invite-parent-learner" className="rounded-input border-[1.5px] border-dashed border-default bg-surface px-3.5 py-3 text-[13px] font-semibold text-muted">
              {t("noStudents")}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}

function AttentionRow({ student }: { student: RosterStudent }) {
  const t = useTranslations("teacher.home");
  // Known flag kinds are translated; unknown kinds fall back to the backend's
  // English tag/note rather than a raw key path.
  const kind = student.flag!.kind;
  const known = kind === "not_started" || kind === "low_mastery";
  const tag = known ? t(`flags.${kind}.tag`) : student.flag!.tag;
  const note = known ? t(`flags.${kind}.note`) : student.flag!.note;
  return (
    <div className="flex items-center gap-3.5 rounded-[13px] border border-subtle px-3.5 py-3">
      <span className="grid size-[38px] shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: student.avatarColor }}>
        {student.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-extrabold text-ink">{student.name}</div>
        <div className="text-xs text-muted">{note}</div>
      </div>
      <span className={cn("shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold", FLAG_TONE[student.flag!.tone])}>
        {tag}
      </span>
    </div>
  );
}
