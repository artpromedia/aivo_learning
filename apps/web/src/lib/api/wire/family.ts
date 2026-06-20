/**
 * family-svc ↔ frontend shape reconciliation (M4).
 * `/api/family/activity-feed/{parentId}` returns the parent's own learners (and milestones).
 * Source: services/family-svc/src/routes/parent-dashboard.ts. The endpoint carries {id, name}
 * (name embeds the grade band, e.g. "Mia (K-5)"); the richer Learner fields the service doesn't
 * track (age, functioning level, streak, IEP flag) are defaulted — the fixture fallback and the
 * learner-detail surfaces fill the rest. Real names + ids beat fixtures when a real parent is in.
 */
import type { Learner } from "@/lib/contracts/types";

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
