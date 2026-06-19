"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { UserPlus } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useToast } from "@/components/primitives/Toast";

const ROLE_TONE: Record<string, string> = {
  teacher: "bg-teal-50 text-teal-700 border-teal-200",
  therapist: "bg-primary/10 text-primary-dark border-primary-light/50",
  caregiver: "bg-emerald-50 text-emerald-700 border-emerald-200",
};
const STATUS_TONE: Record<string, string> = {
  invited: "bg-amber-50 text-amber-700",
  accepted: "bg-primary/10 text-primary-dark",
  contributed: "bg-emerald-50 text-emerald-700",
};

export default function TeamTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.team");
  const tr = useTranslations("team.roles");
  const tst = useTranslations("team.status");
  const tc = useTranslations("common");
  const { toast } = useToast();

  const team = useResult(() => api.listTeamMembers(learnerId), [learnerId]);
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const name = learner.data?.firstName ?? "Your learner";

  if (team.status === "loading") return <Loading label={tc("states.loading")} />;
  if (team.status === "error") {
    return <ErrorState onRetry={team.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />;
  }
  const members = team.data ?? [];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-heading text-[17px] font-bold text-ink">{t("title", { name })}</div>
          <p className="mt-0.5 text-[13px] text-muted">{t("subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => toast(tc("states.savedToast"))}
          className="flex items-center gap-1.5 rounded-[11px] bg-primary px-4 py-2.5 text-[13px] font-extrabold text-white hover:brightness-105"
        >
          <UserPlus className="size-[15px]" aria-hidden /> {t("inviteManage")}
        </button>
      </div>

      {members.length === 0 ? (
        <EmptyState title={t("empty")} illustration="coach" variant="compact" />
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {members.map((m) => (
            <div key={m.id} className="flex flex-col gap-3 rounded-2xl border border-default bg-card p-[18px]">
              <div className="flex flex-wrap gap-2">
                <span className={cn("rounded-full border px-2.5 py-1 text-[11.5px] font-extrabold", ROLE_TONE[m.teamRole])}>
                  {tr(m.teamRole)}
                </span>
                <span className={cn("rounded-full px-2.5 py-1 text-[11.5px] font-extrabold", STATUS_TONE[m.status])}>
                  {tst(m.status)}
                </span>
              </div>
              <div>
                <div className="text-[14.5px] font-extrabold text-ink">{m.name}</div>
                <div className="text-[12.5px] text-muted-faint">{m.email}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
