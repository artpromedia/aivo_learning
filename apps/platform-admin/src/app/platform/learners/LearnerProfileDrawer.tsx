"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/primitives";
import { Drawer, DrawerHeader, DrawerSection } from "@/components/ui/Drawer";
import type { ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { getLearnerProfile, startLearnerImpersonation } from "@/lib/platform-api";
import type { Result, LearnerProfile } from "@/lib/platform-api/types";
import type { StepUpRun } from "@/components/auth/useStepUp";
import { LearnerProfileRevisions } from "./LearnerProfileRevisions";

/**
 * Download the already-loaded, already-authorized learner profile as JSON. The
 * data is the exact field-scoped payload the operator is viewing (fetched
 * through the audited /api/platform/learners/:id/profile route), so this is a
 * real export of on-screen data — no extra fetch, no new PII surface.
 */
function exportLearnerRecord(p: LearnerProfile): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `learner-${p.id}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const LEVELS: Record<number, { name: string; tone: "ok" | "info" | "neutral" | "warn" | "danger" }> = {
  1: { name: "levelStandard", tone: "ok" },
  2: { name: "levelSupported", tone: "info" },
  3: { name: "levelModified", tone: "neutral" },
  4: { name: "levelFoundational", tone: "warn" },
  5: { name: "levelPreSymbolic", tone: "danger" },
};

/**
 * Learner learning-profile drawer — Brain Clone summary, functioning-level
 * ladder (L1–L5), AI tutor progress, IEP goals. Read-only + FERPA/COPPA-logged
 * (the fetch hits the audited /api/platform/learners/:id/profile route). "Log in
 * to learner" is super-admin only, reason-required, and step-up-gated.
 * "Profile revisions" (learner:profile_review holders only) is the platform
 * placement review: a reason-gated raw read plus step-up-gated approve/reject.
 */
export function LearnerProfileDrawer({
  id,
  canImpersonate,
  canReviewProfile = false,
  onClose,
  onConfirm,
  run,
}: {
  id: string;
  canImpersonate: boolean;
  canReviewProfile?: boolean;
  onClose: () => void;
  onConfirm: (c: ConfirmConfig) => void;
  run: StepUpRun;
}) {
  const t = useTranslations("platformB.learners");
  const [profile, setProfile] = useState<Result<LearnerProfile> | null>(null);

  useEffect(() => {
    let alive = true;
    setProfile(null);
    getLearnerProfile(id).then((r) => alive && setProfile(r));
    return () => {
      alive = false;
    };
  }, [id]);

  return (
    <Drawer open onClose={onClose} width={580} label={t("learner")}>
      {!profile ? (
        <div className="p-10 text-center text-sm text-slate-500">{t("loadingAuditedProfile")}</div>
      ) : profile.status !== "success" ? (
        <div className="p-10 text-center text-sm text-red-700">{t("profileFailure", { error: profile.status === "error" ? profile.error : t("emptyProfile") })}</div>
      ) : (
        (() => {
          const p = profile.data;
          const lv = LEVELS[p.level];
          return (
            <>
              <DrawerHeader onClose={onClose}>
                <div className="flex items-start gap-3">
                  <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full text-base font-extrabold" style={{ background: `${p.color}1A`, color: p.color, border: `1px solid ${p.color}33` }}>
                    {p.initials}
                  </span>
                  <div>
                    <div className="font-heading text-lg font-semibold text-ink">{p.name}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone={lv.tone}>L{p.level} {t(lv.name)}</Badge>
                      <span className="text-xs font-semibold text-slate-500">{p.grade} · {p.tenant}</span>
                    </div>
                  </div>
                </div>
              </DrawerHeader>

              <div className="flex flex-col gap-[22px] px-[22px] py-5">
                <div className="flex flex-wrap gap-2.5">
                  <button
                    disabled={!canImpersonate}
                    onClick={() =>
                      onConfirm({
                        operationKey: `learner.impersonation.start:${p.id}`,
                        title: t("loginTitle", { name: p.name }),
                        body: t("loginBody", { name: p.name }),
                        confirmLabel: t("logInToLearner"), tone: "danger", needReason: true,
                        reasonPlaceholder: t("reasonPlaceholder"),
                        onConfirm: (reason) => run("impersonation.start", t("loginAction", { name: p.name }), (stepUpToken) => startLearnerImpersonation(p.id, reason!, stepUpToken)),
                      })
                    }
                    className="inline-flex h-[38px] items-center gap-2 rounded-xl bg-internal px-4 text-sm font-bold text-white shadow-purple disabled:bg-plane-300"
                  >
                    {t("logInToLearner")}</button>
                  <button
                    onClick={() => exportLearnerRecord(p)}
                    className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-4 text-sm font-bold text-slate-600 transition hover:border-plane-300 hover:bg-plane-50"
                  >
                    {t("exportRecord")}</button>
                </div>

                <div className="rounded-2xl bg-gradient-to-br from-[#2E1065] via-violet-900 to-aivo-primary p-5 text-white">
                  <div className="flex items-center gap-2.5"><span aria-hidden className="text-lg">🧠</span><span className="font-heading text-base font-semibold">Brain Clone</span><span className="ml-auto text-xs font-bold opacity-80">{t("livingDigitalTwin")}</span></div>
                  <p className="mt-1.5 text-xs leading-snug opacity-80">{p.brainCloneSummary ?? t("summaryUnavailable")}</p>
                  <div className="mt-4 flex gap-2.5">
                    {([[t("mastery"), p.mastery, true], [t("engagement"), p.engagement, true], [t("dayStreak"), p.streak, false]] as const).map(([l, v, isPct]) => (
                      <div key={l} className="flex-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5">
                        <div className="text-xs font-extrabold opacity-75">{l}</div>
                        <div className="mt-0.5 font-heading text-xl font-semibold">
                          {v == null ? (
                            <span className="opacity-60" title={t("sourceUnavailable")}>—</span>
                          ) : isPct ? (
                            `${v}%`
                          ) : (
                            String(v)
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <DrawerSection title={t("aITutorsProgress")}>
                  <div className="flex flex-col gap-3">
                    {p.unavailable.includes("tutors") ? (
                      <p className="text-xs text-slate-500" title={t("sourceUnavailable")}>{t("tutorDataIsUnavailableRightNow")}</p>
                    ) : p.tutors.length === 0 ? (
                      <p className="text-xs text-slate-500">{t("noTutorSessionsYet")}</p>
                    ) : (
                      p.tutors.map((t) => (
                      <div key={t.name}>
                        <div className="mb-1.5 flex items-center gap-2.5">
                          <span aria-hidden className="text-base">{t.emoji}</span>
                          <span className="text-sm font-bold text-ink">{t.name}</span>
                          <span className="text-xs text-slate-500">{t.subject}</span>
                          <span className="ml-auto text-xs font-bold tabular-nums text-slate-600">{t.progress}%</span>
                        </div>
                        <div className="h-[7px] overflow-hidden rounded-full bg-plane-100">
                          <span className="block h-full rounded-full" style={{ width: `${t.progress}%`, background: `linear-gradient(90deg, ${t.color}aa, ${t.color})` }} />
                        </div>
                      </div>
                      ))
                    )}
                  </div>
                </DrawerSection>

                <DrawerSection title={t("iEPGoals")}>
                  <div className="flex flex-col gap-2.5">
                    {p.unavailable.includes("iepGoals") ? (
                      <p className="text-xs text-slate-500" title={t("sourceUnavailable")}>{t("goalsUnavailable")}</p>
                    ) : p.iepGoals.length === 0 ? (
                      <p className="text-xs text-slate-500">{t("noIEPGoalsOnFile")}</p>
                    ) : (
                      p.iepGoals.map((g) => (
                      <div key={g.area} className="rounded-xl border border-plane-100 p-3.5">
                        <div className="mb-1.5 flex items-center gap-2.5">
                          <span className="flex-1 text-sm font-bold text-ink">{g.area}</span>
                          <Badge tone={g.status === "on track" ? "ok" : g.status === "needs support" ? "warn" : "danger"}>{t(`goalStatus.${g.status.replaceAll(" ", "_")}`)}</Badge>
                        </div>
                        <div className="mb-2 text-xs leading-snug text-slate-500">{g.description}</div>
                        <div className="flex items-center gap-2.5">
                          <div className="h-[7px] flex-1 overflow-hidden rounded-full bg-plane-100"><span className="block h-full rounded-full bg-aivo-primary" style={{ width: `${g.progress}%` }} /></div>
                          <span className="text-xs font-bold tabular-nums text-slate-600">{g.progress}%</span>
                        </div>
                      </div>
                      ))
                    )}
                  </div>
                </DrawerSection>

                {canReviewProfile ? (
                  <DrawerSection title={t("profileRevisions.title")}>
                    <LearnerProfileRevisions learnerId={p.id} learnerName={p.name} onConfirm={onConfirm} run={run} />
                  </DrawerSection>
                ) : null}

                <div className="flex items-start gap-2.5 rounded-xl border border-plane-100 bg-plane-50 px-3.5 py-3">
                  <span className="text-xs leading-snug text-slate-500">{t("privacyNotice")}</span>
                </div>
              </div>
            </>
          );
        })()
      )}
    </Drawer>
  );
}
