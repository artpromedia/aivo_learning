"use client";

/**
 * Homework working surface — works through ONE uploaded assignment.
 *
 * Opens a REAL tutor-svc homework session (POST /api/tutors/homework/session/start)
 * for the assignment created by the upload flow, renders the assignment's own
 * adapted problems, and drives a guided chat through
 * /api/tutors/homework/session/:id/message (ai-svc receives the adapted problems
 * as homework_context, so hints are about THIS worksheet). "I'm all done" calls
 * the real complete endpoint. No fabricated problems, no fake success states.
 */

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, Send, CheckCircle2 } from "lucide-react";
import type { HomeworkChatMessage, HomeworkProblem } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Button } from "@/components/primitives/Button";

function problemText(p: HomeworkProblem): string {
  // tutor-svc falls back to RAW OCR problems (plain strings) when adaptation
  // fails — a string row is a real problem, not an empty one.
  if (typeof p === "string") return p;
  return p.adapted || p.problem_text || p.original || p.text || "";
}
function problemNumber(p: HomeworkProblem, index: number): number {
  if (typeof p === "string") return index + 1;
  return p.problem_number ?? p.number ?? index + 1;
}
function problemChoices(p: HomeworkProblem): string[] {
  if (typeof p === "string") return [];
  const choices = p.choices?.length ? p.choices : p.extracted_choices;
  return Array.isArray(choices) ? choices.filter((c) => typeof c === "string" && c.trim()) : [];
}

export function HomeworkSessionClient({
  learnerId,
  assignmentId,
}: {
  learnerId: string;
  assignmentId: string;
}) {
  const t = useTranslations("homeworkHelper");
  const tc = useTranslations("common");
  const locale = useLocale();
  // i18n keys under homeworkHelper.session.* are new (messages/*.json is
  // translator-owned); until they land, render the English source honestly.
  const msg = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);

  const session = useResult(
    () => api.startHomeworkSession(learnerId, assignmentId),
    [learnerId, assignmentId],
  );
  const [messages, setMessages] = React.useState<HomeworkChatMessage[]>([]);
  const [composer, setComposer] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  const [chatError, setChatError] = React.useState(false);
  const [finishing, setFinishing] = React.useState(false);
  const [finishError, setFinishError] = React.useState(false);
  const [finished, setFinished] = React.useState<{ xpEarned?: number } | null>(null);

  const problems = React.useMemo(
    () => (session.status === "success" ? (session.data?.adaptedProblems ?? []) : []).filter((p) => problemText(p)),
    [session.status, session.data],
  );

  const send = async () => {
    const text = composer.trim();
    if (!text || thinking || !session.data?.sessionId) return;
    setChatError(false);
    setThinking(true);
    setMessages((m) => [...m, { role: "user", content: text }]);
    setComposer("");
    const res = await api.sendHomeworkMessage(session.data.sessionId, text, locale);
    setThinking(false);
    if (res.status === "success" && res.data?.response) {
      setMessages((m) => [...m, { role: "assistant", content: res.data!.response }]);
    } else {
      // Honest failure: put the question back in the composer so nothing is lost.
      setMessages((m) => m.slice(0, -1));
      setComposer(text);
      setChatError(true);
    }
  };

  const finish = async () => {
    if (finishing || !session.data?.sessionId) return;
    setFinishError(false);
    setFinishing(true);
    const res = await api.completeHomeworkSession(session.data.sessionId, {
      problemsAttempted: problems.length,
    });
    setFinishing(false);
    if (res.status === "success") setFinished({ xpEarned: res.data?.xpEarned });
    else setFinishError(true);
  };

  return (
    <div
      className="mx-auto max-w-[760px] px-6 pb-16 pt-2 sm:px-8"
      data-testid="homework-session-root"
      data-record={assignmentId}
    >
      <div className="mb-5 flex items-center justify-between">
        <Link href="/learner/homework" className="flex items-center gap-1.5 rounded-pill border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("title")}
        </Link>
        {session.status === "success" && session.data && (
          <span className="rounded-pill border border-subtle bg-white px-4 py-2 text-[12.5px] font-extrabold uppercase tracking-wide text-muted">
            {session.data.subject}
          </span>
        )}
      </div>

      {session.status === "loading" && <Loading label={tc("states.loading")} />}
      {session.status === "error" && (
        <div className="mx-auto max-w-md py-10">
          <ErrorState onRetry={session.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        </div>
      )}

      {session.status === "success" && problems.length === 0 && (
        <EmptyState
          title={msg("session.emptyTitle", "I couldn't read any problems from this homework")}
          body={msg("session.emptyBody", "Let's try again with a clearer photo, or type the question instead.")}
          illustration="coach"
          action={
            <Button href="/learner/homework">{msg("session.backToUpload", "Try another upload")}</Button>
          }
        />
      )}

      {session.status === "success" && problems.length > 0 && !finished && (
        <>
          <div className="mb-5 flex gap-3">
            <img src="/assets/cloud-coach.png" alt="" className="size-[46px] shrink-0 self-start" aria-hidden />
            <div className="rounded-[4px_18px_18px_18px] border border-subtle bg-white px-5 py-4 text-[15px] font-semibold leading-relaxed text-ink shadow-[0_8px_22px_rgba(60,40,110,0.06)]">
              {msg("session.intro", "Here's your homework! Ask me about any problem — I'll help you figure it out, not just give answers.")}
            </div>
          </div>

          <ol className="mb-6 flex flex-col gap-3" data-testid="homework-session-problems">
            {problems.map((p, i) => {
              const choices = problemChoices(p);
              return (
                <li key={`${problemNumber(p, i)}-${i}`} className="rounded-[18px] border border-subtle bg-white px-5 py-4 shadow-[0_8px_22px_rgba(60,40,110,0.05)]">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-[13px] font-extrabold text-primary">
                      {problemNumber(p, i)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[15.5px] font-semibold leading-relaxed text-ink">{problemText(p)}</div>
                      {choices.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {choices.map((c) => (
                            <span key={c} className="rounded-pill border border-[#E4DDF4] bg-[#F8F6FE] px-3 py-1.5 text-[13px] font-bold text-primary-dark">
                              {c}
                            </span>
                          ))}
                        </div>
                      )}
                      {p.scaffolding && (
                        <div className="mt-2 rounded-[12px] bg-[#FEF7E6] px-3.5 py-2.5 text-[13px] font-semibold text-[#9A6A1F]">
                          💡 {p.scaffolding}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          {messages.length > 0 && (
            <div className="mb-4 flex flex-col gap-3">
              {messages.map((m, i) => (
                <div key={i} className={cn("flex gap-3", m.role === "user" && "justify-end")}>
                  {m.role === "assistant" && (
                    <img src="/assets/cloud-coach.png" alt="" className="size-9 shrink-0 self-start" aria-hidden />
                  )}
                  <div
                    className={cn(
                      "max-w-[520px] px-4 py-3 text-[14.5px] font-semibold leading-relaxed",
                      m.role === "assistant"
                        ? "rounded-[4px_16px_16px_16px] border border-[#E6DFF6] bg-[#F6F1FE] text-[#3A2E5E]"
                        : "rounded-[16px_16px_4px_16px] bg-gradient-primary text-white",
                    )}
                  >
                    {m.content}
                  </div>
                </div>
              ))}
              {thinking && (
                <div className="flex gap-3">
                  <img src="/assets/cloud-coach.png" alt="" className="size-9 shrink-0 self-start" aria-hidden />
                  <div className="rounded-[4px_16px_16px_16px] border border-[#E6DFF6] bg-[#F6F1FE] px-4 py-3 text-[14.5px] font-semibold text-[#3A2E5E]">
                    …
                  </div>
                </div>
              )}
            </div>
          )}

          {chatError && (
            <p aria-live="polite" className="mb-3 text-[13.5px] font-bold text-error">
              {msg("session.chatError", "Hmm, I couldn't answer that one — let's try sending it again.")}
            </p>
          )}

          <div className="mb-5 flex items-center gap-2 rounded-pill border border-subtle bg-white py-1.5 pl-[18px] pr-1.5">
            <input
              value={composer}
              onChange={(e) => setComposer(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void send(); } }}
              placeholder={msg("session.composer", "Ask about a problem, or share your answer…")}
              className="h-[38px] flex-1 border-none bg-transparent font-rounded text-[15px] text-ink outline-none placeholder:text-muted-faint"
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={thinking || !composer.trim()}
              aria-label={tc("actions.send")}
              className="grid size-10 place-items-center rounded-full bg-gradient-primary disabled:opacity-60"
            >
              <Send className="size-[18px] text-white" aria-hidden />
            </button>
          </div>

          {finishError && (
            <p aria-live="polite" className="mb-3 text-center text-[13.5px] font-bold text-error">
              {msg("session.finishError", "We couldn't save your session just now — please try again.")}
            </p>
          )}
          <div className="flex justify-center">
            <Button
              data-testid="homework-session-save-exit"
              onClick={() => void finish()}
              disabled={finishing}
              leftIcon={<CheckCircle2 className="size-5" aria-hidden />}
            >
              {finishing
                ? msg("session.finishing", "Saving…")
                : msg("session.finish", "I'm all done!")}
            </Button>
          </div>
        </>
      )}

      {finished && (
        <div className="mx-auto max-w-md rounded-[20px] border border-subtle bg-white px-6 py-8 text-center shadow-card">
          <div className="text-[40px]">🎉</div>
          <h2 className="mt-2 font-heading text-2xl font-bold text-ink">
            {msg("session.doneTitle", "Homework session saved!")}
          </h2>
          <p className="mt-2 text-[14.5px] leading-relaxed text-muted">
            {msg("session.doneBody", "Great work today — everything you did here was saved.")}
            {typeof finished.xpEarned === "number" && finished.xpEarned > 0 && (
              <span className="mt-1 block font-extrabold text-teal-600">+{finished.xpEarned} XP</span>
            )}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Button fullWidth href="/learner/homework">
              {msg("session.more", "Help with more homework")}
            </Button>
            <Button variant="ghost" fullWidth href="/learner">
              {t("home")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
