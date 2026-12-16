"use client";

import * as React from "react";
import Link from "next/link";
import { FacilitatorShell } from "./FacilitatorShell";
import { AivoLogo } from "@/components/brand/AivoLogo";

export interface FacilitatorCohort {
  id: string;
  name: string;
  siteLabel: string;
  status: string;
}

export interface FacilitatorRosterLearner {
  learnerId: string;
  displayName: string;
  gradeBand: string;
  gradeLevel: string | null;
  cohortId: string;
  cohortName: string;
  approvedSupportCue: string;
  weeklyCheckins: number;
  needsCalmSupport: boolean;
  lastCheckinAt: string | null;
}

export interface FacilitatorCheckinItem {
  id: string;
  cohortId: string;
  learnerId: string;
  learnerDisplayName: string;
  mode: "in_person_lab" | "assisted_homework" | "device_handoff";
  note: string;
  needsCalmSupport: boolean;
  createdAt: string;
}

export interface FacilitatorWorkspaceData {
  orgName: string;
  facilitatorName: string;
  cohorts: FacilitatorCohort[];
  summary: {
    assignedLearners: number;
    checkinsThisWeek: number;
    learnersNeedingCalmSupport: number;
  };
  roster: FacilitatorRosterLearner[];
  recentCheckins: FacilitatorCheckinItem[];
}

const MODE_LABELS: Record<FacilitatorCheckinItem["mode"], string> = {
  in_person_lab: "In-person community lab",
  assisted_homework: "Assisted homework check-in",
  device_handoff: "Shared device handoff",
};

export function FacilitatorWorkspace({ initialName, educator = false }: { initialName: string; educator?: boolean }) {
  const [data, setData] = React.useState<FacilitatorWorkspaceData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [selectedLearnerId, setSelectedLearnerId] = React.useState("");
  const [mode, setMode] = React.useState<FacilitatorCheckinItem["mode"]>("in_person_lab");
  const [note, setNote] = React.useState("");
  const [needsCalmSupport, setNeedsCalmSupport] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [savedLearner, setSavedLearner] = React.useState<string | null>(null);
  const [submitMessage, setSubmitMessage] = React.useState<string | null>(null);

  const loadWorkspace = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/bff/family/api/family/facilitator/workspace", {
        cache: "no-store",
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.message || errBody?.error || `Unable to load workspace (${res.status})`);
      }
      const json = (await res.json()) as FacilitatorWorkspaceData;
      setData(json);
      if (json.roster.length > 0) {
        setSelectedLearnerId((prev) => prev || json.roster[0].learnerId);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load facilitator workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  function openCheckinFor(learnerId?: string) {
    if (learnerId) setSelectedLearnerId(learnerId);
    else if (data?.roster[0]) setSelectedLearnerId(data.roster[0].learnerId);
    setSubmitMessage(null);
    if (educator) setSavedLearner(null);
    setDrawerOpen(true);
  }

  async function handleSubmitCheckin(e: React.FormEvent) {
    e.preventDefault();
    const target = data?.roster.find((r) => r.learnerId === selectedLearnerId);
    if (!target) return;
    setSubmitting(true);
    setSubmitMessage(null);
    try {
      const res = await fetch("/api/bff/family/api/family/facilitator/checkins", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          cohortId: target.cohortId,
          learnerId: target.learnerId,
          mode,
          note: note.trim(),
          needsCalmSupport,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.message || errBody?.error || "Could not record session check-in.");
      }
      if (educator) setSavedLearner(target.displayName);
      setNote("");
      setNeedsCalmSupport(false);
      setDrawerOpen(false);
      setSubmitMessage(`Check-in recorded for ${target.displayName}.`);
      await loadWorkspace();
    } catch (err) {
      setSubmitMessage(err instanceof Error ? err.message : "Could not record session check-in.");
    } finally {
      setSubmitting(false);
    }
  }

  if (educator) {
    return (
      <FacilitatorShell
        initialName={initialName} data={data} loading={loading} failed={error !== null} retry={loadWorkspace}
        openCheckin={openCheckinFor} open={drawerOpen} close={() => setDrawerOpen(false)}
        learner={selectedLearnerId} setLearner={setSelectedLearnerId} mode={mode} setMode={setMode}
        note={note} setNote={setNote} calm={needsCalmSupport} setCalm={setNeedsCalmSupport}
        submit={handleSubmitCheckin} submitting={submitting} saveFailed={submitMessage !== null && savedLearner === null}
        savedLearner={savedLearner}
      />
    );
  }

  const displayName = data?.facilitatorName || initialName || "Facilitator";
  const primaryCohort = data?.cohorts[0];

  return (
    <div className="min-h-screen bg-[#fbfafe] text-[#1e1b38]">
      <header className="sticky top-0 z-20 border-b border-[#e5e1f2] bg-white px-6 py-4">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AivoLogo className="h-9 w-auto" />
            <span className="inline-flex items-center rounded-full bg-[#f0ecff] px-3 py-1 text-xs font-bold text-[#5b3df5]">
              Community Facilitator
            </span>
          </div>
          <nav aria-label="Facilitator quick actions" className="flex flex-wrap items-center gap-3">
            <Link
              href="/signin/learner"
              className="inline-flex min-h-10 items-center rounded-xl border border-[#e5e1f2] bg-white px-4 py-2 text-sm font-bold text-[#1e1b38] hover:bg-[#f7f4ff]"
            >
              Shared Device Handoff
            </Link>
            <Link
              href="/signout"
              className="inline-flex min-h-10 items-center rounded-xl border border-[#e5e1f2] bg-white px-4 py-2 text-sm font-semibold text-[#5c567a] hover:bg-[#f7f4ff]"
            >
              Sign out
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-[1120px] space-y-5 px-5 py-6 pb-16">
        {loading && (
          <div className="rounded-2xl border border-[#e5e1f2] bg-white p-6 text-sm text-[#5c567a]" role="status">
            Loading assigned sponsor cohort workspace…
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800" role="alert">
            <p className="font-bold">{error}</p>
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="mt-3 rounded-xl bg-[#5b3df5] px-4 py-2 text-xs font-bold text-white"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && data && (
          <>
            <section className="rounded-2xl border border-[#e5e1f2] bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center rounded-full bg-[#e6f7f5] px-3 py-1 text-xs font-bold text-[#0f766e]">
                    {data.orgName}
                    {primaryCohort?.siteLabel ? ` · ${primaryCohort.siteLabel}` : ""}
                  </span>
                  <h1 className="mt-2 text-xl font-extrabold text-[#1e1b38]">
                    Welcome, {displayName}
                  </h1>
                  <p className="mt-1 text-sm text-[#5c567a]">
                    {primaryCohort
                      ? `Cohort: ${primaryCohort.name} · ${data.summary.assignedLearners} assigned learner(s) · Read-only progress & session check-in`
                      : "No active sponsor cohort is currently assigned to your account."}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={data.roster.length === 0}
                  onClick={() => openCheckinFor()}
                  className="inline-flex min-h-11 items-center rounded-xl bg-[#5b3df5] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"
                >
                  + Record Session Check-In
                </button>
              </div>
              {submitMessage && (
                <p role="status" className="mt-3 rounded-xl bg-[#e6f7f5] px-3 py-2 text-sm font-semibold text-[#0f766e]">
                  {submitMessage}
                </p>
              )}
            </section>

            <section aria-label="Cohort summary metrics" className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#e5e1f2] bg-white p-5">
                <p className="text-sm text-[#5c567a]">Assigned Learners</p>
                <div className="mt-1 text-3xl font-extrabold">{data.summary.assignedLearners}</div>
                <span className="mt-2 inline-flex rounded-full bg-[#e6f7f5] px-2.5 py-0.5 text-xs font-bold text-[#0f766e]">
                  Cohort-scoped only
                </span>
              </div>
              <div className="rounded-2xl border border-[#e5e1f2] bg-white p-5">
                <p className="text-sm text-[#5c567a]">Sessions Checked In (This Week)</p>
                <div className="mt-1 text-3xl font-extrabold">{data.summary.checkinsThisWeek}</div>
                <span className="mt-2 inline-flex rounded-full bg-[#f0ecff] px-2.5 py-0.5 text-xs font-bold text-[#5b3df5]">
                  Audited in family-svc
                </span>
              </div>
              <div className="rounded-2xl border border-[#e5e1f2] bg-white p-5">
                <p className="text-sm text-[#5c567a]">Learners Needing Calm Support</p>
                <div className="mt-1 text-3xl font-extrabold">{data.summary.learnersNeedingCalmSupport}</div>
                <span className="mt-2 inline-flex rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-xs font-bold text-[#b45309]">
                  Non-clinical cues only
                </span>
              </div>
            </section>

            {drawerOpen && data.roster.length > 0 && (
              <section
                aria-label="Record Community Session Check-In"
                className="rounded-2xl border-2 border-[#5b3df5] bg-[#f0ecff] p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-extrabold text-[#1e1b38]">
                    Record Community Session Check-In
                  </h2>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-lg border border-[#e5e1f2] bg-white px-3 py-1.5 text-xs font-bold text-[#1e1b38]"
                  >
                    Close
                  </button>
                </div>
                <p className="mt-1 text-xs text-[#5c567a]">
                  Writes an audited, non-clinical attendance and engagement check-in visible to the primary parent and sponsor cohort summary.
                </p>
                <form onSubmit={handleSubmitCheckin} className="mt-4 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-bold text-[#1e1b38]">
                      Learner
                      <select
                        value={selectedLearnerId}
                        onChange={(e) => setSelectedLearnerId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#e5e1f2] bg-white px-3 py-2 text-sm font-medium"
                      >
                        {data.roster.map((r) => (
                          <option key={r.learnerId} value={r.learnerId}>
                            {r.displayName} ({r.gradeBand})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs font-bold text-[#1e1b38]">
                      Session Mode
                      <select
                        value={mode}
                        onChange={(e) => setMode(e.target.value as FacilitatorCheckinItem["mode"])}
                        className="mt-1 w-full rounded-xl border border-[#e5e1f2] bg-white px-3 py-2 text-sm font-medium"
                      >
                        <option value="in_person_lab">In-person community lab</option>
                        <option value="assisted_homework">Assisted homework check-in</option>
                        <option value="device_handoff">Shared device handoff</option>
                      </select>
                    </label>
                  </div>
                  <label className="block text-xs font-bold text-[#1e1b38]">
                    Observational Note (non-clinical, visible to parent)
                    <textarea
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g., Completed 20 min reading practice with visual timer; requested quiet headphones."
                      className="mt-1 w-full rounded-xl border border-[#e5e1f2] bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#1e1b38]">
                    <input
                      type="checkbox"
                      checked={needsCalmSupport}
                      onChange={(e) => setNeedsCalmSupport(e.target.checked)}
                    />
                    Flag learner as benefiting from calm sensory support this week
                  </label>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-[#5b3df5] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {submitting ? "Saving…" : "Save Audited Check-In"}
                  </button>
                </form>
              </section>
            )}

            <section className="rounded-2xl border border-[#e5e1f2] bg-white p-5">
              <h2 className="text-base font-extrabold text-[#1e1b38]">Assigned Cohort Roster</h2>
              <p className="mt-1 text-sm text-[#5c567a]">
                Shows first name, grade band, weekly activity, and parent-approved non-clinical cues only — never billing, COPPA consent controls, or IEP legal records.
              </p>
              {data.roster.length === 0 ? (
                <p className="mt-4 rounded-xl bg-[#fbfafe] p-4 text-sm text-[#5c567a]">
                  No learners are currently assigned to your active sponsor cohorts. Contact your sponsor organization admin to confirm cohort assignment.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#e5e1f2] text-xs uppercase tracking-wide text-[#5c567a]">
                        <th className="px-3 py-2.5">Learner</th>
                        <th className="px-3 py-2.5">Grade Band</th>
                        <th className="px-3 py-2.5">Weekly Activity</th>
                        <th className="px-3 py-2.5">Approved Support Cue</th>
                        <th className="px-3 py-2.5">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.roster.map((r) => (
                        <tr key={`${r.cohortId}:${r.learnerId}`} className="border-b border-[#e5e1f2] last:border-0">
                          <td className="px-3 py-3 font-bold">{r.displayName}</td>
                          <td className="px-3 py-3">
                            {r.gradeBand}
                            {r.gradeLevel ? ` (Grade ${r.gradeLevel})` : ""}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={
                                r.needsCalmSupport
                                  ? "inline-flex rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-xs font-bold text-[#b45309]"
                                  : "inline-flex rounded-full bg-[#e6f7f5] px-2.5 py-0.5 text-xs font-bold text-[#0f766e]"
                              }
                            >
                              {r.weeklyCheckins} check-in{r.weeklyCheckins === 1 ? "" : "s"}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-[#5c567a]">{r.approvedSupportCue}</td>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              onClick={() => openCheckinFor(r.learnerId)}
                              className="rounded-lg border border-[#e5e1f2] bg-white px-3 py-1.5 text-xs font-bold text-[#1e1b38] hover:bg-[#f7f4ff]"
                            >
                              Check in
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {data.recentCheckins.length > 0 && (
              <section className="rounded-2xl border border-[#e5e1f2] bg-white p-5">
                <h2 className="text-base font-extrabold text-[#1e1b38]">Recent Audited Check-Ins</h2>
                <ul className="mt-3 divide-y divide-[#e5e1f2]">
                  {data.recentCheckins.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div>
                        <span className="font-bold">{c.learnerDisplayName}</span>{" "}
                        <span className="text-xs text-[#5c567a]">· {MODE_LABELS[c.mode]}</span>
                        {c.note && <p className="mt-0.5 text-xs text-[#5c567a]">{c.note}</p>}
                      </div>
                      <span className="text-xs text-[#5c567a]" suppressHydrationWarning>
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
