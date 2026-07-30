"use client";

/**
 * "Ask a teacher for the class plan" — the curriculum request composer.
 * Sends a REAL family-svc curriculum request (seat-checked, rate-limited,
 * idempotent server-side). Honesty rules mirrored from TeamView's invite
 * flow: the success toast only fires when the write persisted AND the
 * email went out; a saved-but-undelivered request shows the explicit
 * delivery warning instead of celebrating.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Send, AlertTriangle, ArrowRight } from "lucide-react";
import Link from "next/link";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import { Button, Input, Label, Modal, useToast } from "@/components/primitives";
import { FieldError } from "@/components/states/FieldError";
import { RateLimited } from "@/components/states/SyncStates";
import { formatDate } from "@/lib/time";

const GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
const YEARS = ["2025-2026", "2026-2027", "2027-2028"] as const;
const TERMS = ["1", "2", "3", "4"] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Canonical subject key → parent.adaptationExplainability label key. */
const SUBJECT_LABEL_KEY: Record<string, string> = {
  math: "subjectMath",
  reading: "subjectReading",
  writing: "subjectWriting",
  science: "subjectScience",
  social_studies: "subjectSocialStudies",
  "social-studies": "subjectSocialStudies",
  coding: "subjectCoding",
  geography: "subjectGeography",
  music: "subjectMusic",
  art: "subjectArt",
  speech: "subjectSpeech",
};

export function useSubjectLabel() {
  const ts = useTranslations("parent.adaptationExplainability");
  return React.useCallback(
    (subject: string) => {
      const key = SUBJECT_LABEL_KEY[subject];
      return key ? ts(key) : subject.replace(/_/g, " ");
    },
    [ts],
  );
}

export interface CurriculumRequestComposerProps {
  learnerId: string;
  learnerName: string;
  open: boolean;
  onClose: () => void;
  /** Subjects offered in the picker (hub's canonical rows). */
  subjects: string[];
  defaultSubject?: string;
  defaultGrade?: string | null;
  defaultYear?: string | null;
  /** Called after any persisted change so the hub reloads. */
  onChanged: () => void;
}

export function CurriculumRequestComposer({
  learnerId,
  learnerName,
  open,
  onClose,
  subjects,
  defaultSubject,
  defaultGrade,
  defaultYear,
  onChanged,
}: CurriculumRequestComposerProps) {
  const t = useTranslations("parent.curriculum");
  const tc = useTranslations("common");
  const subjectLabel = useSubjectLabel();
  const { toast } = useToast();

  const team = useResult(() => api.listTeamMembers(learnerId), [learnerId]);
  const teachers = (team.data ?? []).filter(
    (m) => m.teamRole === "teacher" && (m.status === "accepted" || m.status === "contributed") && m.email,
  );

  const [useExisting, setUseExisting] = React.useState(true);
  const [teacherPick, setTeacherPick] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [subject, setSubject] = React.useState(defaultSubject ?? subjects[0] ?? "math");
  const [grade, setGrade] = React.useState(defaultGrade ?? "");
  const [course, setCourse] = React.useState("");
  const [year, setYear] = React.useState(defaultYear ?? "2026-2027");
  const [term, setTerm] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<null | "generic" | "seatLimit" | "rateLimited">(null);
  const [deliveryFailed, setDeliveryFailed] = React.useState(false);

  // Each open starts from the row that launched it — stale picks and old
  // error banners must not leak between opens.
  React.useEffect(() => {
    if (!open) return;
    setSubject(defaultSubject ?? subjects[0] ?? "math");
    setError(null);
    setDeliveryFailed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultSubject]);

  const idp = React.useId();
  const existingMode = useExisting && teachers.length > 0;
  const targetEmail = existingMode ? (teacherPick || teachers[0]?.email || "") : email.trim().toLowerCase();
  const canSend = !!subject && !!targetEmail && EMAIL_RE.test(targetEmail) && !sending;

  const submit = async () => {
    if (!canSend) return;
    setSending(true);
    setError(null);
    setDeliveryFailed(false);
    const res = await api.createCurriculumRequest(learnerId, {
      subject,
      teacherEmail: targetEmail,
      ...(grade ? { gradeLevel: grade } : {}),
      ...(course.trim() ? { courseName: course.trim() } : {}),
      academicYear: year,
      ...(term ? { term } : {}),
      ...(message.trim() ? { message: message.trim() } : {}),
    });
    setSending(false);
    if (res.status === "success" && res.data?.request) {
      onChanged();
      if (res.data.emailDelivery?.status === "failed") {
        // Persisted, but the email did NOT go out — warn, never celebrate.
        setDeliveryFailed(true);
        return;
      }
      if (res.data.idempotent) {
        toast(t("composer.duplicate"));
      } else {
        toast(
          t("requestSentToast", {
            teacher: res.data.request.teacherEmail ?? targetEmail,
            date: res.data.request.expiresAt ? formatDate(res.data.request.expiresAt) : "—",
          }),
          { tone: "success" },
        );
      }
      onClose();
      return;
    }
    const code = res.status === "error" ? res.error?.code : null;
    const details = res.status === "error" ? res.error?.details : undefined;
    if (code === "SVC_409" && details && "entitlement" in details) setError("seatLimit");
    else if (code === "SVC_429") setError("rateLimited");
    else setError("generic");
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("composer.title")}
      description={t("composer.subtitle", { name: learnerName })}
      size="lg"
    >
      <div className="space-y-4">
        {teachers.length > 0 && (
          <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("composer.title")}>
            <button
              type="button"
              aria-pressed={existingMode}
              onClick={() => setUseExisting(true)}
              className={cn(
                "min-h-[44px] rounded-xl border-[1.5px] px-3 py-2 text-[13px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                existingMode ? "border-primary bg-primary/5 text-primary" : "border-default bg-card text-muted-strong",
              )}
            >
              {t("composer.existingTeacher")}
            </button>
            <button
              type="button"
              aria-pressed={!existingMode}
              onClick={() => setUseExisting(false)}
              className={cn(
                "min-h-[44px] rounded-xl border-[1.5px] px-3 py-2 text-[13px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                !existingMode ? "border-primary bg-primary/5 text-primary" : "border-default bg-card text-muted-strong",
              )}
            >
              {t("composer.byEmail")}
            </button>
          </div>
        )}

        {existingMode ? (
          <div>
            <Label htmlFor={`${idp}-teacher`}>{t("composer.existingTeacher")}</Label>
            <select
              id={`${idp}-teacher`}
              value={teacherPick || teachers[0]?.email || ""}
              onChange={(e) => setTeacherPick(e.target.value)}
              className="min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {teachers.map((m) => (
                <option key={m.id} value={m.email}>
                  {m.name} — {m.email}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <Label htmlFor={`${idp}-email`}>{t("composer.emailLabel")}</Label>
            <Input
              id={`${idp}-email`}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor={`${idp}-subject`}>{t("composer.subjectLabel")}</Label>
            <select
              id={`${idp}-subject`}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {subjectLabel(s)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor={`${idp}-grade`}>{t("composer.gradeLabel")}</Label>
            <select
              id={`${idp}-grade`}
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">—</option>
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor={`${idp}-year`}>{t("composer.yearLabel")}</Label>
            <select
              id={`${idp}-year`}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor={`${idp}-term`}>{t("composer.termLabel")}</Label>
            <select
              id={`${idp}-term`}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              className="min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">—</option>
              {TERMS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <Label htmlFor={`${idp}-course`}>{t("composer.courseLabel")}</Label>
          <Input id={`${idp}-course`} value={course} onChange={(e) => setCourse(e.target.value)} />
        </div>

        <div>
          <Label htmlFor={`${idp}-message`}>{t("composer.messageLabel")}</Label>
          <textarea
            id={`${idp}-message`}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={t("composer.messagePlaceholder")}
            rows={3}
            className="w-full rounded-input border-[1.5px] border-default bg-card px-3.5 py-2.5 text-[14px] text-ink placeholder:text-muted-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>

        {deliveryFailed && (
          <div role="alert" className="flex items-start gap-2.5 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3">
            <AlertTriangle className="mt-0.5 size-[18px] shrink-0 text-amber-700" aria-hidden />
            <p className="text-[13px] font-bold leading-relaxed text-amber-900">{t("composer.deliveryFailed")}</p>
          </div>
        )}

        {error === "seatLimit" && (
          <div role="alert" className="rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-[13px] font-bold leading-relaxed text-amber-900">{t("composer.seatLimit")}</p>
            <Link
              href={`/parent/learners/${learnerId}/team`}
              className="mt-1.5 inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-extrabold text-primary hover:underline"
            >
              {t("composer.manageTeam")}
              <ArrowRight className="size-[14px]" aria-hidden />
            </Link>
          </div>
        )}
        {error === "rateLimited" && <RateLimited seconds={60} onExpire={() => setError(null)} />}
        {error === "generic" && <FieldError>{tc("states.errorBody")}</FieldError>}

        <div className="flex justify-end gap-2.5">
          <Button variant="ghost" shape="rounded" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button
            shape="rounded"
            disabled={!canSend}
            loading={sending}
            leftIcon={<Send className="size-4" aria-hidden />}
            onClick={() => void submit()}
          >
            {t("composer.send")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
