import { z } from "zod";
import { overviewSourceEnvelopeSchema } from "@aivo/admin-contracts";
import type { SchoolSourceKey } from "./keys";

const count = z.number().int().safe().nonnegative();
const percentage = z.number().finite().min(0).max(100);
const timestamp = z.string().datetime({ offset: true });
const name = z.string().nullable();
const lesson = z.object({ sessions: count, completionRate: percentage.nullable() })
  .refine(({ sessions, completionRate }) => (sessions === 0) === (completionRate === null));

// A section must fail independently. Validate only the selected projection,
// never unrelated or inaccessible fields in the school's wire payload.
const schoolData = {
  schoolSummary: z.object({ name }),
  learners: z.object({
    total: count, new30d: count,
    supportBreakdown: z.array(z.object({ label: z.string(), count })).nullable(),
  }),
  staff: z.object({ total: count }),
  classes: z.object({ total: count, new30d: count }),
  lessonActivity: z.object({
    sessionsInWindow: count, completionRate: percentage.nullable(),
    hasLessonActivity: z.boolean(), windowDays: count.positive(),
    termTrend: z.array(lesson.and(z.object({ day: z.string() }))),
  }).refine((d) => d.hasLessonActivity === (d.sessionsInWindow > 0)
      && d.hasLessonActivity === (d.completionRate !== null)),
  classHealth: z.array(z.object({
    id: z.string(), name: z.string(), status: z.enum(["on_track", "at_risk", "needs_support", "no_data"]),
    learners: count, iepLearners: count, avgMastery: percentage.nullable(),
  })),
  rosterHealth: z.object({ total: count, complete: count, unassigned: count }),
  imports: z.array(z.object({ jobId: z.string(), status: z.string(), total: count, errors: count })),
  schoolIep: z.object({
    activeIepGoals: count,
    windows: z.object({
      activeIeps: count, reviewsOverdue: count, reviewsDue7: count,
      reviewsDue30: count, reviewsDue120: count, windowDays: count,
    }),
    upcomingReviews: z.array(z.object({
      learnerId: z.string(), learnerName: z.string(), daysUntilReview: z.number().int(), overdue: z.boolean(),
    })),
  }),
  caseload: z.object({
    totalActive: count, scanned: count, truncated: z.boolean(),
    byTherapist: z.array(z.object({
      therapistUserId: z.string(), therapistName: name, activeLearnerCount: count,
      sampleLearners: z.array(z.object({ id: z.string(), name: z.string() })),
    })),
  }),
  interventions: z.object({
    activeTotal: count, byTier: z.array(z.object({ tier: z.number(), count })),
    recent: z.array(z.object({ id: z.string(), learnerId: z.string(), learnerName: z.string() })),
  }),
  consent: z.object({
    activeTotal: count, revokedTotal: count, consentGapCount: count,
    byType: z.array(z.object({ consentType: z.string(), count })),
    recent: z.array(z.object({ id: z.string(), learnerId: z.string(), learnerName: z.string() })),
  }),
  auditActivity: z.array(z.object({ id: z.string(), action: z.string(), createdAt: timestamp })),
} satisfies Record<SchoolSourceKey, z.ZodTypeAny>;

export const schoolHeader = z.object({
  schoolId: z.string().trim().min(1),
  sources: z.object({}),
  periodResolution: z.object({
    requested: z.string(), resolved: z.boolean(), windowDays: count.positive(),
    source: z.enum(["fixed", "school_calendar_terms"]),
    termStart: z.string().optional(), termEnd: z.string().optional(),
    academicYear: z.string().nullable().optional(), reasonCode: z.string().optional(),
  }).optional(),
});

export const schoolEnvelope = overviewSourceEnvelopeSchema.extend({
  readAt: timestamp,
  snapshotAt: timestamp.optional(),
}).refine((e) => e.state !== "stale" || !!e.snapshotAt);

export function validSchoolData(key: SchoolSourceKey, value: unknown): boolean {
  return schoolData[key].safeParse(value).success;
}

// A missing lifecycle group is valid for an empty district. Missing top-level
// aggregates or an unsuppressed small cell violate the existing wire contract.
const cohort = z.object({ count: count.refine((n) => n === 0 || n >= 10).nullable() });
export const canonicalDistrictSummary = z.object({
  districtId: z.string(),
  byLifecycle: z.record(cohort),
  overdueAnnualReviews: cohort,
  reviewsDueIn30Days: cohort,
  unsignedActiveVersions: cohort,
});
