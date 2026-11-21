"use client";

/**
 * Homework helper — web mirror of the mobile Homework flow.
 * Photo/upload/typed input → POST tutor-svc /api/tutors/homework/upload via
 * api.uploadHomework → on success, hand off to the homework working surface
 * (/learner/homework/[assignmentId]) where a real tutor-svc homework session
 * works through the assignment's adapted problems. Recent assignments come
 * from api.listHomework and open the same surface. No client-side prompts or
 * setTimeout simulations.
 */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Camera, ImageIcon, PenLine, Star, Lock } from "lucide-react";
import type { HomeworkAssignment } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";

const SUBJECT_TUTOR: Record<string, string> = {
  math: "nova",
  ela: "sage",
  reading: "sage",
  writing: "muse",
  science: "spark",
  history: "chrono",
  coding: "pixel",
  social_studies: "atlas",
  arts: "cadence",
  speech: "echo",
  general: "nova",
};

function tutorForSubject(subject?: string): string {
  if (!subject) return "nova";
  return SUBJECT_TUTOR[subject.toLowerCase()] ?? "nova";
}

function readAsBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("read error"));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve({ base64: comma === -1 ? result : result.slice(comma + 1), mimeType: file.type || "image/jpeg" });
    };
    reader.readAsDataURL(file);
  });
}

export function HomeworkHelperClient({ learnerId }: { learnerId: string }) {
  const t = useTranslations("homeworkHelper");
  const router = useRouter();
  // i18n keys marked "new" below aren't in messages/*.json yet (translator-owned);
  // until they land, render the English source honestly instead of a raw key path.
  const msg = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);
  const recent = useResult<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId]);
  // Real star balance (family-svc engagement). Only rendered when it loads —
  // never a made-up number.
  const engagement = useResult(() => api.getLearnerEngagement(learnerId), [learnerId]);
  const cameraRef = React.useRef<HTMLInputElement>(null);
  const galleryRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [typing, setTyping] = React.useState(false);
  const [text, setText] = React.useState("");
  // Subscription gate: tutor-svc returns 403 { locked, requiredSku, detectedSubject }
  // when the learner has no tutor add-on for the detected subject. Surface a
  // friendly "ask a grown-up" prompt instead of the generic upload error.
  const [locked, setLocked] = React.useState<{ subject?: string } | null>(null);
  const [homeworkPaused, setHomeworkPaused] = React.useState<{ resetAt?: string } | null>(null);
  const [askState, setAskState] = React.useState<"idle" | "sending" | "sent" | "error">("idle");

  // Hand off to the homework WORKING surface for the assignment tutor-svc just
  // created — the adapted problems are tutored there. A FAILED assignment (OCR
  // found no problems) gets an honest error instead of a dead-end redirect.
  const handoff = (assignment: HomeworkAssignment | undefined) => {
    if (!assignment?.id || assignment.status === "FAILED") {
      setError(msg("noProblems", "I couldn't find any problems in that one. Try a clearer photo, or type the question instead."));
      return;
    }
    router.push(`/learner/homework/${encodeURIComponent(assignment.id)}`);
  };

  // Opens the upgrade modal when the upload was blocked by the tutor
  // subscription gate, or the child-safe pause banner when Pro's monthly
  // Homework Helper active minutes are exhausted (preserving unfinished work
  // and keeping regular lessons open with zero learner purchase prompts).
  const handleLocked = (res: Awaited<ReturnType<typeof api.uploadHomework>>): boolean => {
    if (res.status !== "error") return false;
    const code = res.error?.code;
    const reason = res.error?.details?.reason;
    if (
      code === "HOMEWORK_MINUTES_EXHAUSTED" ||
      reason === "homework_monthly_minutes_exhausted"
    ) {
      const resetAt = res.error?.details?.resetAt;
      setHomeworkPaused({ resetAt: typeof resetAt === "string" ? resetAt : undefined });
      return true;
    }
    if (code === "SUBSCRIPTION_REQUIRED" || res.error?.details?.locked === true) {
      const detected = res.error?.details?.detectedSubject;
      setAskState("idle");
      setLocked({ subject: typeof detected === "string" ? detected : undefined });
      return true;
    }
    return false;
  };

  const sendImage = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const { base64, mimeType } = await readAsBase64(file);
      const res = await api.uploadHomework(learnerId, { imageBase64: base64, mimeType });
      setBusy(false);
      if (res.status === "success") handoff(res.data);
      else if (!handleLocked(res)) setError(t("uploadError"));
    } catch {
      setBusy(false);
      setError(t("uploadError"));
    }
  };

  const sendText = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    const res = await api.uploadHomework(learnerId, { textInput: text.trim() });
    setBusy(false);
    if (res.status === "success") handoff(res.data);
    else if (!handleLocked(res)) setError(t("uploadError"));
  };

  const askParentToUpgrade = async () => {
    if (askState === "sending") return;
    setAskState("sending");
    // Server resolves the recommended plan and notifies the parent
    // (idempotently). The learner sees a confirmation ONLY when the request
    // actually succeeded — a failed request shows a retryable error instead.
    const res = await api.requestParentUpgrade(learnerId, {
      subjectId: locked?.subject?.toLowerCase(),
      tutorKey: tutorForSubject(locked?.subject),
    });
    setAskState(res.status === "success" ? "sent" : "error");
  };

  return (
    <div>
      <div className="mx-auto flex max-w-[980px] items-center justify-between px-6 sm:px-8">
        <Link href="/learner" className="flex items-center gap-1.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("home")}
        </Link>
        <div className="flex items-center gap-2 font-heading text-base font-semibold text-primary">
          <Camera className="size-5" aria-hidden /> {t("title")}
        </div>
        {engagement.status === "success" && engagement.data ? (
          <div className="flex items-center gap-2 rounded-pill border border-subtle bg-white px-4 py-2 text-sm font-extrabold text-ink">
            <Star className="size-[17px] fill-amber-400 text-amber-400" aria-hidden /> {engagement.data.stars}
          </div>
        ) : (
          // No fabricated numbers: while stars load (or if they can't) show nothing.
          <div aria-hidden className="w-[72px]" />
        )}
      </div>

      <main className="mx-auto max-w-[680px] px-6 pb-16 pt-[18px] sm:px-8">
        <div className="text-center">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto h-[150px] w-auto animate-floaty motion-reduce:animate-none" aria-hidden />
          <h1 className="mt-1.5 font-heading text-3xl font-bold text-ink">{t("start.title")}</h1>
          <p className="mx-auto mb-6 mt-2 max-w-md text-base leading-relaxed text-muted">{t("start.body")}</p>
          {error && <p aria-live="polite" className="mb-3 text-sm font-bold text-error">{error}</p>}
          <div className="mx-auto flex max-w-sm flex-col gap-3">
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void sendImage(f);
                e.target.value = "";
              }}
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void sendImage(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => cameraRef.current?.click()}
              className={cn(
                "flex items-center justify-center gap-2.5 rounded-lg bg-gradient-primary px-4 py-[18px] font-heading text-lg font-semibold text-white shadow-purple",
                busy && "opacity-60",
              )}
            >
              <Camera className="size-[22px]" aria-hidden /> {busy ? t("working") : t("start.takePhoto")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => galleryRef.current?.click()}
              className="flex items-center justify-center gap-2.5  border-[1.5px] border-[#E4DDF4] bg-white px-4 py-[17px] font-heading  font-semibold text-primary disabled:opacity-60"
            >
              <ImageIcon className="size-5" aria-hidden /> {t("start.upload")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setTyping((v) => !v)}
              className="flex items-center justify-center gap-2.5  border-[1.5px] border-[#E4DDF4] bg-white px-4 py-[17px] font-heading  font-semibold text-primary disabled:opacity-60"
            >
              <PenLine className="size-5" aria-hidden /> {t("start.type")}
            </button>

            {typing && (
              <div className="mt-1 flex flex-col gap-2.5 text-left">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  disabled={busy}
                  placeholder={t("typePlaceholder")}
                  className="min-h-[110px]  border border-subtle bg-white p-3  text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
                <button
                  type="button"
                  disabled={busy || !text.trim()}
                  onClick={() => void sendText()}
                  className="flex items-center justify-center gap-2.5  bg-gradient-primary px-4 py-[15px] font-heading  font-semibold text-white shadow-purple disabled:opacity-60"
                >
                  {t("workOnIt")}
                </button>
              </div>
            )}
          </div>

          {recent.status === "success" && (recent.data?.length ?? 0) > 0 && (
            <div className="mt-8 text-left">
              <div className="mb-2.5 font-heading  font-bold text-ink">{t("recentTitle")}</div>
              <ul className="flex flex-col gap-2.5">
                {recent.data!.slice(0, 5).map((a) => {
                  const workable = a.status === "READY" || a.status === "IN_PROGRESS";
                  const row = (
                    <>
                      <LearnerUiIcon name="file" className="size-5" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-ink">
                          {a.detectedSubject || a.subject} · {a.problemCount} {a.problemCount === 1 ? t("problemSingular") : t("problemPlural")}
                        </div>
                        <div className="text-xs text-muted-faint">{new Date(a.createdAt).toLocaleDateString()}</div>
                      </div>
                      <span className={cn("text-xs font-extrabold", a.status === "READY" ? "text-teal-600" : "text-muted-faint")}>{a.status}</span>
                    </>
                  );
                  return (
                    <li key={a.id}>
                      {workable ? (
                        <Link
                          href={`/learner/homework/${encodeURIComponent(a.id)}`}
                          className="flex items-center gap-3  border border-subtle bg-white px-4 py-3 transition-colors hover:border-primary-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {row}
                        </Link>
                      ) : (
                        <div className="flex items-center gap-3  border border-subtle bg-white px-4 py-3">{row}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </main>

      <Modal
        open={!!locked}
        onClose={() => setLocked(null)}
        icon={
          <div className="grid size-12 place-items-center rounded-2xl bg-primary/10">
            <Lock className="size-6 text-primary" aria-hidden />
          </div>
        }
        title={
          askState === "sent"
            ? t("locked.sentTitle")
            : askState === "error"
              ? msg("locked.errorTitle", "That didn't send")
              : t("locked.title")
        }
        description={
          askState === "sent"
            ? t("locked.sentBody")
            : askState === "error"
              ? msg("locked.errorBody", "We couldn't tell your grown-up this time. Want to try again?")
              : t("locked.body")
        }
        footer={
          askState === "sent" ? (
            <Button fullWidth onClick={() => setLocked(null)}>
              {t("locked.ok")}
            </Button>
          ) : (
            <div className="flex w-full flex-col gap-2">
              <Button fullWidth onClick={() => void askParentToUpgrade()} disabled={askState === "sending"}>
                {askState === "sending"
                  ? t("locked.asking")
                  : askState === "error"
                    ? msg("locked.retry", "Try again")
                    : t("locked.ask")}
              </Button>
              <Button variant="ghost" fullWidth onClick={() => setLocked(null)}>
                {t("locked.notNow")}
              </Button>
            </div>
          )
        }
      />
      <Modal
        open={!!homeworkPaused}
        onClose={() => setHomeworkPaused(null)}
        icon={
          <div className="grid size-12 place-items-center rounded-2xl bg-primary/10">
            <Lock className="size-6 text-primary" aria-hidden />
          </div>
        }
        title={msg("paused.title", "Homework Helper is paused for this month")}
        description={
          homeworkPaused?.resetAt
            ? msg(
                "paused.bodyWithDate",
                `Your work is saved, and your regular lessons are still open. Your monthly Homework Helper minutes reset on ${new Date(homeworkPaused.resetAt).toLocaleDateString()}. A parent can check plan details anytime.`,
              )
            : msg(
                "paused.body",
                "Your work is saved, and your regular lessons are still open. A parent can check the monthly reset date or plan options anytime.",
              )
        }
        footer={
          <div className="flex w-full flex-col gap-2">
            <Button fullWidth onClick={() => router.push("/learner/home")}>
              {msg("paused.backToLessons", "Go to regular lessons")}
            </Button>
            <Button variant="ghost" fullWidth onClick={() => setHomeworkPaused(null)}>
              {msg("paused.close", "Keep my notes here")}
            </Button>
          </div>
        }
      />
    </div>
  );
}
