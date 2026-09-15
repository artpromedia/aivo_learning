"use client";

/**
 * Therapist gentle roll-up (Adult & Admin Console — therapist lens).
 *
 * Gentle-scored tutors (Echo, Harmony, Vigor) accept every submission: no
 * right/wrong verdict, no timer, half-weight mastery. The therapist lens has
 * to READ like that too — so this card counts accepted attempts, typed
 * fallbacks and check-in chips, and never renders a score, a percentage or a
 * "correct" tally.
 *
 * Every number comes from the durable session ledger
 * (server/services/lesson-shell/adultLedger.ts): `accepted` step outcomes,
 * `voice_fallback_used` events, the verbatim confidence chips the runtime
 * captured, and the verbatim check-in chips. Nothing is inferred.
 *
 * One deliberate difference from the prototype: the prototype shows the
 * practice roll-up INSIDE a single goal card. Nothing in the session data
 * attributes a practice session to a particular goal, so the goals the
 * therapist set are listed as the context they are, and the roll-up says
 * plainly that it is not per-goal attribution.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { HeartHandshake } from "lucide-react";
import * as api from "@/lib/api";
import type { IEPGoal } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { listLessonShellLedger, type ShellLedgerSession } from "@/lib/api/lesson-shell";

export interface GentleRollup {
  tutorSlug: string;
  tutorName: string;
  subject: string;
  sessions: number;
  acceptedAttempts: number;
  voiceFallbacks: number;
  /** Earliest recorded start chip and latest recorded end chip, verbatim. */
  confidenceStart: string | null;
  confidenceEnd: string | null;
  /** Check-in chips with their tallies, most frequent first. Never scored. */
  checkins: Array<{ label: string; count: number }>;
}

/**
 * Roll gentle-scored sessions up per tutor. Graded and unscored-reflective
 * tutors are excluded: their sessions are a different contract and would make
 * "attempts are never marked wrong" untrue.
 */
export function rollUpGentleSessions(sessions: ShellLedgerSession[]): GentleRollup[] {
  const gentle = sessions
    .filter((session) => session.scoringMode === "gentle")
    .sort((a, b) => Date.parse(a.startedAt ?? "") - Date.parse(b.startedAt ?? ""));

  const byTutor = new Map<string, GentleRollup & { checkinCounts: Map<string, number> }>();
  for (const session of gentle) {
    let group = byTutor.get(session.tutorSlug);
    if (!group) {
      group = {
        tutorSlug: session.tutorSlug,
        tutorName: session.tutorName,
        subject: session.subject,
        sessions: 0,
        acceptedAttempts: 0,
        voiceFallbacks: 0,
        confidenceStart: null,
        confidenceEnd: null,
        checkins: [],
        checkinCounts: new Map(),
      };
      byTutor.set(session.tutorSlug, group);
    }
    group.sessions += 1;
    group.acceptedAttempts += session.acceptedAttempts;
    group.voiceFallbacks += session.voiceFallbacks;
    // Ascending order: the first recorded start chip and the last recorded
    // end chip are the two ends of the trend the runtime actually captured.
    if (group.confidenceStart === null && session.confidence.start) {
      group.confidenceStart = session.confidence.start;
    }
    if (session.confidence.end) group.confidenceEnd = session.confidence.end;
    for (const label of session.checkins) {
      group.checkinCounts.set(label, (group.checkinCounts.get(label) ?? 0) + 1);
    }
  }

  return [...byTutor.values()].map(({ checkinCounts, ...group }) => ({
    ...group,
    checkins: [...checkinCounts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  }));
}

export function GentleSessionRollup({ learnerId }: { learnerId: string }) {
  const t = useTranslations("brain.therapist.gentle");
  const ledger = useResult(
    () => listLessonShellLedger(learnerId),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );
  const goals = useResult<IEPGoal[]>(
    () => api.listTherapyGoals(learnerId),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );

  // Quiet surface: no gentle practice recorded (or the read is unavailable)
  // renders nothing — an empty roll-up would read as "no practice happened".
  if (ledger.status !== "success") return null;
  const groups = rollUpGentleSessions(ledger.data?.sessions ?? []);
  if (groups.length === 0) return null;
  const goalRows = goals.status === "success" ? (goals.data ?? []) : [];

  return (
    <section className="rounded-[16px] border border-pink-200 bg-white p-5 shadow-card">
      <h2 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-[0.11em] text-pink-700">
        <HeartHandshake className="h-4 w-4" aria-hidden />
        {t("title")}
      </h2>

      {goalRows.length > 0 && (
        <div className="mt-3">
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            {t("goalsLabel")}
          </div>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {goalRows.map((goal) => (
              <li
                key={goal.id}
                className="rounded-pill border border-pink-100 bg-pink-50 px-3 py-1 text-[11.5px] font-extrabold text-pink-700"
              >
                {goal.title}
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="mt-3 flex flex-col gap-2.5">
        {groups.map((group) => (
          <li key={group.tutorSlug} className="rounded-[14px] border border-pink-100 bg-pink-50/60 p-4">
            <div className="text-[14px] font-extrabold text-ink">
              {t("groupHeading", { tutor: group.tutorName, subject: group.subject })}
            </div>
            <p className="mt-1 text-[13px] font-semibold leading-relaxed text-muted-strong">
              {t("sessionsLine", { count: group.sessions })} {t("acceptedLine", { count: group.acceptedAttempts })}
              {group.voiceFallbacks > 0 ? ` ${t("typedFallbackLine", { count: group.voiceFallbacks })}` : ""}
            </p>

            <div className="mt-3 flex flex-wrap gap-2.5">
              {(group.confidenceStart || group.confidenceEnd) && (
                <div className="min-w-[180px] flex-1 rounded-[12px] border border-pink-100 bg-white px-3.5 py-2.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                    {t("confidenceLabel")}
                  </div>
                  <div className="mt-0.5 text-[13px] font-extrabold text-ink">
                    {group.confidenceStart && group.confidenceEnd
                      ? t("confidenceTrend", {
                          start: group.confidenceStart,
                          end: group.confidenceEnd,
                        })
                      : (group.confidenceEnd ?? group.confidenceStart)}
                  </div>
                </div>
              )}
              {group.checkins.length > 0 && (
                <div className="min-w-[180px] flex-1 rounded-[12px] border border-pink-100 bg-white px-3.5 py-2.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                    {t("checkinsLabel")}
                  </div>
                  <div className="mt-0.5 text-[13px] font-extrabold text-ink">
                    {group.checkins.map((chip) => `${chip.label} ×${chip.count}`).join(" · ")}
                  </div>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-[11.5px] font-bold leading-relaxed text-muted-faint">
        {t("attribution")}
      </p>
    </section>
  );
}
