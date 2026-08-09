"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, Play, Lock, ArrowRight } from "lucide-react";
import { getTutorShell } from "@aivo/lesson-shell";
import type { Tutor } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { listLessonShellTutors } from "@/lib/api/lesson-shell";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";

/**
 * The server-declared shell registry decides which tutors exist and in what
 * order; entitlements decide unlocked state. Without a registry (degraded
 * fallback) the entitlement list renders as-is.
 */
function orderByShellRegistry(
  tutors: Tutor[],
  registry: Array<{ slug: string }> | undefined,
): Tutor[] {
  if (!registry || registry.length === 0) return tutors;
  const bySlug = new Map(tutors.map((t) => [t.id as string, t]));
  const ordered = registry
    .map((entry) => bySlug.get(entry.slug))
    .filter((t): t is Tutor => t !== undefined);
  return ordered.length > 0 ? ordered : tutors;
}

export function StagesClient({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.stages");
  const tt = useTranslations("tutors");
  const tc = useTranslations("common");
  const th = useTranslations("learner.lesson.homework");
  const tutors = useResult(() => api.listTutorsForLearner(learnerId), [learnerId]);
  // Backend-authoritative shell registry: which tutor shells exist is decided
  // by the server (GET /api/lesson-shell/tutors, mirroring learning-svc). The
  // entitlement list above decides which of them are unlocked. If the registry
  // call degrades we render the entitlement list unfiltered rather than hiding
  // the hub.
  const shellRegistry = useResult(() => listLessonShellTutors(), []);
  const usage = useResult(() => api.getLearnerUsage(learnerId), [learnerId]);
  // Each card carries the tutor's promise line (design shelf). The
  // backend-authoritative registry wins; the shared shell registry is the
  // deterministic fallback when that call degrades.
  const promiseFor = (id: string): string =>
    (shellRegistry.status === "success"
      ? shellRegistry.data?.tutors.find((entry) => entry.slug === id)?.promise
      : undefined) ??
    getTutorShell(id)?.promise ??
    "";
  const [locked, setLocked] = React.useState<Tutor | null>(null);
  const [askState, setAskState] = React.useState<"idle" | "sending" | "sent" | "error">("idle");
  // i18n keys marked "new" below aren't in messages/*.json yet (translator-owned);
  // until they land, render the English source honestly instead of a raw key path.
  const msg = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);

  const remainingMinutes =
    usage.status === "success" && usage.data?.usageLimited && usage.data.remainingSeconds != null
      ? Math.max(0, Math.floor(usage.data.remainingSeconds / 60))
      : null;

  function openLocked(tutor: Tutor) {
    setAskState("idle");
    setLocked(tutor);
  }

  async function askParentToUpgrade() {
    if (!locked || askState === "sending") return;
    setAskState("sending");
    // Server resolves the reason + recommended plan and emails the parent
    // (idempotently). The learner sees the confirmation ONLY when the request
    // actually succeeded — a failed request shows a retryable error instead.
    const res = await api.requestParentUpgrade(learnerId, { tutorKey: locked.id });
    setAskState(res.status === "success" ? "sent" : "error");
  }

  return (
    <div className="mx-auto max-w-[1200px] px-6 pb-14 pt-2 sm:px-8">
      <div className="mb-5 flex items-center gap-3.5">
        <Link href="/learner" className="flex items-center gap-1.5 rounded-pill border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("back")}
        </Link>
        <div className="hidden items-center gap-3 sm:flex">
          <img src="/assets/cloud-coach.png" alt="" className="h-12 w-auto" aria-hidden />
          <div className="rounded-[14px_14px_14px_2px] border border-subtle bg-white px-4 py-2.5 text-[14.5px] font-semibold text-muted">
            {t("coach")}
          </div>
        </div>
      </div>

      {remainingMinutes != null && (
        <div
          className="mb-4 flex items-center justify-between rounded-2xl border border-subtle bg-white px-4 py-3 text-sm"
          role="status"
        >
          <span className="font-semibold text-ink">
            {remainingMinutes > 0
              ? `${remainingMinutes} min of learning time left this week`
              : "Weekly learning time reached"}
          </span>
          {usage.data?.resetsAt && (
            <span className="text-[12.5px] text-muted-faint">
              Resets {new Date(usage.data.resetsAt).toLocaleDateString()}
            </span>
          )}
        </div>
      )}

      {/* Homework help — an always-present mode entry, never entitlement-gated
          (homework is a desk frame, not a 15th tutor). */}
      <Link
        href="/learner/homework"
        className="mb-5 flex items-center gap-4 rounded-[24px] border border-[#99F6E4] bg-[#F0FDFA] px-5 py-4 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <span aria-hidden className="grid size-[54px] shrink-0 place-items-center rounded-[18px] border border-[#99F6E4] bg-white text-[28px]">
          🎒
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-heading text-[19px] font-semibold text-[#0F766E]">{th("title")}</span>
          <span className="block text-[14px] font-semibold text-[#115E59]">{th("promise")}</span>
        </span>
        <span className="hidden shrink-0 items-center gap-1 rounded-pill bg-[#CCFBF1] px-3.5 py-1.5 text-[13px] font-extrabold text-[#0F766E] sm:flex">
          {t("anySubject")} <ArrowRight className="size-3.5" aria-hidden />
        </span>
      </Link>

      {tutors.status === "loading" && <Loading label={tc("states.loading")} />}
      {tutors.status === "error" && (
        <ErrorState onRetry={tutors.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      )}
      {tutors.status === "success" && (tutors.data?.length ?? 0) === 0 && (
        <EmptyState title={t("empty")} body={t("emptyBody")} illustration="coach" />
      )}

      {tutors.status === "success" && (tutors.data?.length ?? 0) > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {orderByShellRegistry(
              tutors.data!,
              shellRegistry.status === "success" ? shellRegistry.data?.tutors : undefined,
            ).map((tutor) => {
              const isLocked = !tutor.unlocked;
              const card = (
                <>
                  <div
                    className="flex items-center justify-between p-4"
                    style={{
                      background: isLocked
                        ? "linear-gradient(135deg,#A8B0C0,#8A93A6)"
                        : `linear-gradient(135deg,${tutor.color},color-mix(in srgb,${tutor.color} 80%,transparent))`,
                    }}
                  >
                    <span className="text-[30px]" style={isLocked ? { filter: "grayscale(0.4)", opacity: 0.8 } : undefined}>
                      {tutor.emoji}
                    </span>
                    <span className="rounded-pill bg-white/25 px-2.5 py-1 text-[11px] font-extrabold text-white">
                      {t(`surface.${tutor.surface}`)}
                    </span>
                  </div>
                  <div className="p-4">
                    <div className="font-heading text-[17px] font-semibold text-ink">{tt(tutor.id)}</div>
                    <div className="text-[12.5px] leading-snug text-muted-faint">
                      {tt(`subjects.${tutor.subject}`)}
                    </div>
                    <div className="mb-2.5 mt-1 min-h-[36px] text-[12.5px] leading-snug text-muted">
                      {promiseFor(tutor.id)}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={isLocked ? "text-xs font-bold text-slate-400" : "text-xs font-bold text-muted"}>
                        {isLocked ? t("askGrownup") : t("start")}
                      </span>
                      <span
                        className="grid size-[30px] place-items-center rounded-full"
                        style={{ background: isLocked ? "#94A3B8" : tutor.color }}
                      >
                        {isLocked ? <Lock className="size-3.5 text-white" aria-hidden /> : <Play className="size-3.5 fill-white text-white" aria-hidden />}
                      </span>
                    </div>
                  </div>
                </>
              );
              const cls = "overflow-hidden rounded-[20px] bg-white text-left shadow-[0_8px_22px_rgba(60,40,110,0.07)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";
              return isLocked ? (
                <button key={tutor.id} type="button" onClick={() => openLocked(tutor)} className={`${cls} opacity-95`}>
                  {card}
                </button>
              ) : (
                <Link key={tutor.id} href={`/learner/stage/${tutor.id}`} className={`${cls} block transition-transform hover:-translate-y-0.5`}>
                  {card}
                </Link>
              );
            })}
          </div>
          <p className="mt-5 text-center text-[13.5px] text-muted-faint">{t("unlockNote")}</p>
        </>
      )}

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
            ? "We told your grown-up!"
            : askState === "error"
              ? msg("lockedErrorTitle", "That didn't send")
              : locked
                ? t("lockedTitle", { tutor: tt(locked.id) })
                : ""
        }
        description={
          askState === "sent"
            ? "We sent your grown-up a note. They can add this for you. Great job asking!"
            : askState === "error"
              ? msg("lockedErrorBody", "We couldn't tell your grown-up this time. Want to try again?")
              : locked
                ? t("lockedBody", { tutor: tt(locked.id) })
                : ""
        }
        footer={
          askState === "sent" ? (
            <Button fullWidth onClick={() => setLocked(null)}>
              {t("lockedOk")}
            </Button>
          ) : (
            <div className="flex w-full flex-col gap-2">
              <Button fullWidth onClick={askParentToUpgrade} disabled={askState === "sending"}>
                {askState === "sending"
                  ? "Asking…"
                  : askState === "error"
                    ? msg("lockedRetry", "Try again")
                    : "Ask my parent to upgrade"}
              </Button>
              <Button variant="ghost" fullWidth onClick={() => setLocked(null)}>
                {t("lockedOk")}
              </Button>
            </div>
          )
        }
      />
    </div>
  );
}
