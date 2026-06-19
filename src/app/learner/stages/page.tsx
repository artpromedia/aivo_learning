"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Play, Lock } from "lucide-react";
import type { Tutor } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";

const LEARNER_ID = "noah";

export default function StagesPage() {
  const t = useTranslations("learner.stages");
  const tt = useTranslations("tutors");
  const tc = useTranslations("common");
  const router = useRouter();
  const tutors = useResult(() => api.listTutorsForLearner(LEARNER_ID), [LEARNER_ID]);
  const [locked, setLocked] = React.useState<Tutor | null>(null);

  return (
    <div className="mx-auto max-w-[1200px] px-6 pb-14 pt-2 sm:px-8">
      <div className="mb-5 flex items-center gap-3.5">
        <Link href="/learner" className="flex items-center gap-1.5 rounded-pill border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("back")}
        </Link>
        <div className="hidden items-center gap-3 sm:flex">
          <img src="/assets/mascot-coach.png" alt="" className="h-12 w-auto" aria-hidden />
          <div className="rounded-[14px_14px_14px_2px] border border-subtle bg-white px-4 py-2.5 text-[14.5px] font-semibold text-muted">
            {t("coach")}
          </div>
        </div>
      </div>

      {tutors.status === "loading" && <Loading label={tc("states.loading")} />}
      {tutors.status === "error" && (
        <ErrorState onRetry={tutors.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />
      )}
      {tutors.status === "success" && (tutors.data?.length ?? 0) === 0 && (
        <EmptyState title={t("empty")} body={t("emptyBody")} illustration="coach" />
      )}

      {tutors.status === "success" && (tutors.data?.length ?? 0) > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {tutors.data!.map((tutor) => {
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
                    <div className="mb-2.5 h-[33px] text-[12.5px] leading-snug text-muted-faint">
                      {tt(`subjects.${tutor.subject}`)}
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
                <button key={tutor.id} type="button" onClick={() => setLocked(tutor)} className={`${cls} opacity-95`}>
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

      {/* Locked tutor → permission copy */}
      <Modal
        open={!!locked}
        onClose={() => setLocked(null)}
        icon={
          <div className="grid size-12 place-items-center rounded-2xl bg-primary/10">
            <Lock className="size-6 text-primary" aria-hidden />
          </div>
        }
        title={locked ? t("lockedTitle", { tutor: tt(locked.id) }) : ""}
        description={locked ? t("lockedBody", { tutor: tt(locked.id) }) : ""}
        footer={
          <Button fullWidth onClick={() => setLocked(null)}>
            {t("lockedOk")}
          </Button>
        }
      />
    </div>
  );
}
