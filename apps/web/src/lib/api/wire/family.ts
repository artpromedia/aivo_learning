/**
 * family-svc ↔ frontend shape reconciliation (M4).
 * `/api/family/activity-feed/{parentId}` returns the parent's own learners (and milestones).
 * Source: services/family-svc/src/routes/parent-dashboard.ts. The endpoint carries {id, name}
 * (name embeds the grade band, e.g. "Mia (K-5)"); the richer Learner fields the service doesn't
 * track (age, functioning level, streak, IEP flag) are defaulted — the fixture fallback and the
 * learner-detail surfaces fill the rest. Real names + ids beat fixtures when a real parent is in.
 */
import type { Learner, IEP, IEPGoal } from "@/lib/contracts/types";

export interface ParentDashboardWire {
  learners: { id: string; name: string }[];
  activities: unknown[];
}

export function adaptLearners(w: ParentDashboardWire, parentId: string): Learner[] {
  return (w.learners ?? []).map((l) => {
    const m = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(l.name ?? "");
    const display = (m ? m[1] : (l.name ?? "")).trim();
    const gradeBand = m ? m[2].trim() : "";
    const [firstName, ...rest] = display.split(/\s+/);
    return {
      id: l.id,
      firstName: firstName || display || "Learner",
      lastName: rest.join(" "),
      age: 0,
      gradeBand,
      functioningLevel: 1,
      status: "active",
      streakDays: 0,
      hasIep: false,
      guardianIds: parentId ? [parentId] : [],
    };
  });
}

// ── IEP (getIEPForLearner) — family-svc /api/family/iep/{learnerId}/{progress,profile} ──
export interface IepProgressWire {
  goals?: { goalId: string; goalText: string; domain: string; baseline: string; targetCriteria: string; progressPercent: number; status: string }[];
}
export interface IepProfileWire {
  accommodations?: string[];
  acceptedAccommodations?: string[];
  updatedAt?: string;
}

function mapGoalStatus(status: string, pct: number): IEPGoal["status"] {
  if (pct >= 100) return "completed";
  if (status === "review" || status === "review_due") return "review_due";
  return "on_track";
}

function adaptIepGoals(w: IepProgressWire, learnerId: string): IEPGoal[] {
  return (w.goals ?? []).map((g) => ({
    id: g.goalId,
    learnerId,
    title: g.goalText,
    description: `${g.baseline ? `Baseline: ${g.baseline}. ` : ""}Target: ${g.targetCriteria ?? "—"}`,
    area: g.domain || "General",
    progressPct: Math.round(g.progressPercent ?? 0),
    sessionsDone: 0,
    sessionsTotal: 0,
    nextReview: "",
    evidenceCount: { sessions: 0, docs: 0, media: 0 },
    status: mapGoalStatus(g.status, g.progressPercent ?? 0),
  }));
}

/** Combine the progress (goals) + profile (accommodations) endpoints into the frontend IEP. */
export function buildIep(learnerId: string, progress: IepProgressWire | null, profile: IepProfileWire | null): IEP {
  return {
    learnerId,
    updatedAt: profile?.updatedAt ?? new Date().toISOString(),
    goals: progress ? adaptIepGoals(progress, learnerId) : [],
    accommodations: profile?.accommodations ?? [],
    acceptedAccommodations: profile?.acceptedAccommodations ?? [],
  };
}
