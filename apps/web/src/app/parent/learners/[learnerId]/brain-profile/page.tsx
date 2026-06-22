"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { BrainCircuit } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { useToast } from "@/components/primitives/Toast";

const SUBJ_TONE: Record<string, string> = {
  ela: "bg-sky-50 text-sky-600", math: "bg-emerald-50 text-emerald-600",
  science: "bg-emerald-50 text-emerald-600", creative: "bg-amber-50 text-amber-700",
};

function ProfileCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card padding="md">
      <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{title}</div>
      {children}
    </Card>
  );
}
function Row({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className="flex justify-between text-[13px]">
      <span className="text-muted">{k}</span>
      <span className={accent ? "font-bold text-emerald-500" : "font-bold text-ink"}>{v}</span>
    </div>
  );
}

export default function BrainProfileTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.brain");
  const ts = useTranslations("tutors.subjects");
  const tm = useTranslations("common.mastery");
  const tc = useTranslations("common");
  const { toast } = useToast();

  const brain = useResult(() => api.getBrainProfile(learnerId), [learnerId]);
  const mastery = useResult(() => api.getMasteryMap(learnerId), [learnerId]);
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const clone = useResult(() => api.getBrainCloneState(learnerId), [learnerId]);
  const [regenOpen, setRegenOpen] = React.useState(false);
  const [regenBusy, setRegenBusy] = React.useState(false);
  const inReview = clone.data?.inReview ?? false;

  // Regenerate rebuilds the clone and RETURNS IT TO REVIEW — it never silently applies; a human
  // must re-approve before it can teach again (real teach-gate flip on the app server).
  async function regenerate() {
    setRegenBusy(true);
    const res = await api.regenerateBrainClone(learnerId);
    setRegenBusy(false);
    setRegenOpen(false);
    if (res.status === "success") {
      toast(t("regenToast"), { tone: "success" });
      clone.reload();
    } else {
      toast(t("regenError"), { tone: "error" });
    }
  }

  if (brain.status === "loading" || mastery.status === "loading") return <Loading label={tc("states.loading")} />;
  if (brain.status === "error" || !brain.data || !mastery.data) {
    return <ErrorState onRetry={() => { brain.reload(); mastery.reload(); }} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />;
  }
  const b = brain.data;
  const name = learner.data?.firstName ?? "Your learner";

  return (
    <div className="space-y-4">
      {/* persona */}
      <div className="flex flex-wrap items-start gap-4 rounded-[18px] border border-[var(--parent-hero-border)] bg-gradient-to-br from-[#F3EEFE] to-[#FBF4EA] p-[22px]">
        <span className="grid size-[50px] shrink-0 place-items-center rounded-[14px] bg-white shadow-card">
          <BrainCircuit className="size-[26px] text-primary" aria-hidden />
        </span>
        <div className="min-w-[240px] flex-1">
          <div className="font-heading text-lg font-bold text-ink">{t("persona", { persona: b.tutorPersona })}</div>
          <p className="mb-2.5 mt-1 text-[13.5px] leading-relaxed text-muted">{t("personaBody", { name })}</p>
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-extrabold text-primary-dark">{t("aiGenerated")}</span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-600">{t("assessmentOk")}</span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-600">{t("iepOk")}</span>
            {inReview ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-700">{t("inReview")}</span>
            ) : (
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-600">{t("approved")}</span>
            )}
          </div>
          {inReview && (
            <p className="mt-2 text-[12.5px] font-semibold text-amber-700">{t("inReviewNote", { name })}</p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Button size="sm" shape="rounded" onClick={() => api.exportLearnerData(learnerId).then((res) => { const url = res.status === "success" ? (res.data as { url?: string } | null)?.url : undefined; if (url) window.open(url, "_blank", "noopener"); else toast(tc("states.downloadToast")); })}>{t("reviewAdjust")}</Button>
          <Button size="sm" shape="rounded" variant="ghost" onClick={() => setRegenOpen(true)}>{t("regenerate")}</Button>
        </div>
      </div>

      {/* learning profile */}
      <div className="font-heading text-[15px] font-bold text-ink">{t("learningProfile")}</div>
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        <ProfileCard title={t("sensory")}>
          <Row k={t("pattern")} v={b.sensory.pattern} />
          <div className="mb-1.5 mt-1.5 text-[13px] text-muted">{t("sensitivities")}</div>
          <div className="flex flex-wrap gap-1.5">
            {b.sensory.sensitivities.map((s) => (
              <span key={s} className="rounded-md bg-[#F4EFE6] px-2 py-1 text-[11px] font-extrabold text-muted-strong">{s}</span>
            ))}
          </div>
        </ProfileCard>
        <ProfileCard title={t("attention")}>
          <div className="flex flex-col gap-1.5">
            <Row k={t("focusWindow")} v={t("minutes", { count: b.attention.focusWindowMin })} />
            <Row k={t("breaks")} v={b.attention.breakStyle} />
            <Row k={t("movementHelps")} v={t("yes")} accent={b.attention.movementHelps} />
          </div>
        </ProfileCard>
        <ProfileCard title={t("comfort")}>
          <div className="flex flex-col gap-1.5">
            <Row k={t("reading")} v={tm(b.comfort.reading)} />
            <Row k={t("math")} v={tm(b.comfort.math)} />
          </div>
        </ProfileCard>
        <ProfileCard title={t("modalities")}>
          <div className="flex flex-wrap gap-1.5">
            {b.modalities.map((mod) => (
              <span key={mod} className="rounded-full bg-primary/10 px-2.5 py-1 text-[11.5px] font-extrabold text-primary-dark">{mod}</span>
            ))}
          </div>
        </ProfileCard>
        <ProfileCard title={t("supportDefaults")}>
          <div className="flex flex-col gap-1.5 text-[12.5px] text-ink">
            {b.supports.map((s) => (
              <div key={s}>{s} · <b className="text-emerald-500">{t("on")}</b></div>
            ))}
          </div>
        </ProfileCard>
        <ProfileCard title={t("motivation")}>
          <div className="text-[12.5px] text-muted">{t("rewardsHelp")}</div>
          <div className="mb-2 text-[13px] font-semibold text-ink">{b.motivators.join(" · ")}</div>
          <div className="text-[12.5px] text-muted">{t("avoid")}</div>
          <div className="text-[13px] font-semibold text-ink">{t("avoidValue")}</div>
        </ProfileCard>
      </div>

      {/* subjects at a glance */}
      <div className="font-heading text-[15px] font-bold text-ink">{t("subjectsGlance")}</div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {mastery.data.bySubject.map((x) => (
          <Card key={x.subject} padding="md">
            <div className="text-sm font-extrabold text-ink">{ts(x.subject)}</div>
            <span className={`mt-1.5 inline-block rounded-full px-2.5 py-1 text-[11px] font-extrabold ${SUBJ_TONE[x.subject] ?? "bg-slate-100 text-muted-strong"}`}>
              {tm(x.level)}
            </span>
          </Card>
        ))}
      </div>

      <ConfirmDialog
        open={regenOpen}
        onClose={() => setRegenOpen(false)}
        onConfirm={regenerate}
        tone="primary"
        title={t("regenTitle", { name })}
        body={t("regenBody")}
        confirmLabel={regenBusy ? tc("states.loading") : t("regenNow")}
        cancelLabel={t("cancel")}
      />
    </div>
  );
}
