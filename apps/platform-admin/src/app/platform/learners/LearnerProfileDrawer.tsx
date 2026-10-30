"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/primitives";
import { Drawer, DrawerHeader, DrawerSection } from "@/components/ui/Drawer";
import type { ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { getLearnerProfile, startLearnerImpersonation } from "@/lib/platform-api";
import type { Result, LearnerProfile } from "@/lib/platform-api/types";
import type { StepUpRun } from "@/components/auth/useStepUp";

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
  1: { name: "Standard", tone: "ok" },
  2: { name: "Supported", tone: "info" },
  3: { name: "Modified", tone: "neutral" },
  4: { name: "Foundational", tone: "warn" },
  5: { name: "Pre-symbolic", tone: "danger" },
};

/**
 * Learner learning-profile drawer — Brain Clone summary, functioning-level
 * ladder (L1–L5), AI tutor progress, IEP goals. Read-only + FERPA/COPPA-logged
 * (the fetch hits the audited /api/platform/learners/:id/profile route). "Log in
 * to learner" is super-admin only, reason-required, and step-up-gated.
 */
export function LearnerProfileDrawer({
  id,
  canImpersonate,
  onClose,
  onConfirm,
  run,
}: {
  id: string;
  canImpersonate: boolean;
  onClose: () => void;
  onConfirm: (c: ConfirmConfig) => void;
  run: StepUpRun;
}) {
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
    <Drawer open onClose={onClose} width={580}>
      {!profile ? (
        <div className="p-10 text-center text-[13px] text-slate-400">Loading audited profile…</div>
      ) : profile.status !== "success" ? (
        <div className="p-10 text-center text-[13px] text-red-600">Could not load profile ({profile.status === "error" ? profile.error : "empty"}).</div>
      ) : (
        (() => {
          const p = profile.data;
          const lv = LEVELS[p.level];
          return (
            <>
              <DrawerHeader onClose={onClose}>
                <div className="flex items-start gap-3">
                  <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full text-[16px] font-extrabold" style={{ background: `${p.color}1A`, color: p.color, border: `1px solid ${p.color}33` }}>
                    {p.initials}
                  </span>
                  <div>
                    <div className="font-heading text-lg font-semibold text-ink">{p.name}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone={lv.tone}>L{p.level} {lv.name}</Badge>
                      <span className="text-[12px] font-semibold text-slate-400">{p.grade} · {p.tenant}</span>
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
                        title: `Log in to ${p.name}'s account?`,
                        body: `Opens the learner experience as ${p.name}. FERPA-logged; every action is recorded against you and requires a fresh step-up.`,
                        confirmLabel: "Log in to learner", tone: "danger", needReason: true,
                        reasonPlaceholder: "Reason + ticket (e.g. SUP-2240 — reproduce tutor issue)",
                        onConfirm: (reason) => run("impersonation.start", `Log in to ${p.name}'s account`, (stepUpToken) => startLearnerImpersonation(p.id, reason!, stepUpToken)),
                      })
                    }
                    className="inline-flex h-[38px] items-center gap-2 rounded-xl bg-internal px-4 text-[13px] font-bold text-white shadow-purple disabled:bg-plane-300"
                  >
                    Log in to learner
                  </button>
                  <button
                    onClick={() => exportLearnerRecord(p)}
                    className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-4 text-[13px] font-bold text-slate-600 transition hover:border-plane-300 hover:bg-plane-50"
                  >
                    Export record
                  </button>
                </div>

                <div className="rounded-2xl bg-gradient-to-br from-[#2E1065] via-violet-900 to-aivo-primary p-5 text-white">
                  <div className="flex items-center gap-2.5"><span aria-hidden className="text-lg">🧠</span><span className="font-heading text-[15px] font-semibold">Brain Clone</span><span className="ml-auto text-[11px] font-bold opacity-80">Living digital twin</span></div>
                  <p className="mt-1.5 text-[12.5px] leading-snug opacity-80">{p.brainCloneSummary ?? "Brain Clone summary is unavailable right now — the upstream read failed."}</p>
                  <div className="mt-4 flex gap-2.5">
                    {([["Mastery", p.mastery, true], ["Engagement", p.engagement, true], ["Day streak", p.streak, false]] as const).map(([l, v, isPct]) => (
                      <div key={l} className="flex-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5">
                        <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] opacity-75">{l}</div>
                        <div className="mt-0.5 font-heading text-[21px] font-semibold">
                          {v == null ? (
                            <span className="opacity-60" title="Source unavailable — the upstream read failed">—</span>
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

                <DrawerSection title="AI tutors & progress">
                  <div className="flex flex-col gap-3">
                    {p.unavailable.includes("tutors") ? (
                      <p className="text-[12.5px] text-slate-400" title="Source unavailable — the upstream read failed">Tutor data is unavailable right now.</p>
                    ) : p.tutors.length === 0 ? (
                      <p className="text-[12.5px] text-slate-400">No tutor sessions yet.</p>
                    ) : (
                      p.tutors.map((t) => (
                      <div key={t.name}>
                        <div className="mb-1.5 flex items-center gap-2.5">
                          <span aria-hidden className="text-[15px]">{t.emoji}</span>
                          <span className="text-[13.5px] font-bold text-ink">{t.name}</span>
                          <span className="text-[12px] text-slate-400">{t.subject}</span>
                          <span className="ml-auto text-[12.5px] font-bold tabular-nums text-slate-600">{t.progress}%</span>
                        </div>
                        <div className="h-[7px] overflow-hidden rounded-full bg-plane-100">
                          <span className="block h-full rounded-full" style={{ width: `${t.progress}%`, background: `linear-gradient(90deg, ${t.color}aa, ${t.color})` }} />
                        </div>
                      </div>
                      ))
                    )}
                  </div>
                </DrawerSection>

                <DrawerSection title="IEP goals">
                  <div className="flex flex-col gap-2.5">
                    {p.unavailable.includes("iepGoals") ? (
                      <p className="text-[12.5px] text-slate-400" title="Source unavailable — the upstream read failed">IEP goal data is unavailable right now.</p>
                    ) : p.iepGoals.length === 0 ? (
                      <p className="text-[12.5px] text-slate-400">No IEP goals on file.</p>
                    ) : (
                      p.iepGoals.map((g) => (
                      <div key={g.area} className="rounded-xl border border-plane-100 p-3.5">
                        <div className="mb-1.5 flex items-center gap-2.5">
                          <span className="flex-1 text-[13px] font-bold text-ink">{g.area}</span>
                          <Badge tone={g.status === "on track" ? "ok" : g.status === "needs support" ? "warn" : "danger"}>{g.status}</Badge>
                        </div>
                        <div className="mb-2 text-[12.5px] leading-snug text-slate-500">{g.description}</div>
                        <div className="flex items-center gap-2.5">
                          <div className="h-[7px] flex-1 overflow-hidden rounded-full bg-plane-100"><span className="block h-full rounded-full bg-aivo-primary" style={{ width: `${g.progress}%` }} /></div>
                          <span className="text-[12px] font-bold tabular-nums text-slate-600">{g.progress}%</span>
                        </div>
                      </div>
                      ))
                    )}
                  </div>
                </DrawerSection>

                <div className="flex items-start gap-2.5 rounded-xl border border-plane-100 bg-plane-50 px-3.5 py-3">
                  <span className="text-[12px] leading-snug text-slate-500">Learner PII is FERPA/COPPA-protected. This view is read-only and every access is recorded in the audit log.</span>
                </div>
              </div>
            </>
          );
        })()
      )}
    </Drawer>
  );
}
