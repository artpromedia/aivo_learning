import { sql, type SQL } from "drizzle-orm";
import { parseDiscoveryResultsReport } from "@aivo/aivo-intelligence-contracts";
import { BASELINE_EVIDENCE_MAX_AGE_DAYS, gradeBandIndex, normalizeExtendedGradeBand } from "@aivo/scoring";
import { CANONICAL_SCHEMA_VERSION } from "./canonical-assessment.js";
import type { BaselineAccessContext } from "./baseline-access-context.js";
import type { FirstActivityByDomain } from "./discovery-first-activity.js";
import { eligibleFor, preparationPorts, type Child } from "./prelearner-authority.js";

const domains = ["math", "reading", "writing"] as const;
type Domain = typeof domains[number];
type Database = { execute(query: SQL): PromiseLike<unknown> };
type Access = Pick<BaselineAccessContext, "availability"> & { sources: Pick<BaselineAccessContext["sources"], "canonicalAssessmentIds"> };
type Profile = { theta: number; estimates: unknown; completed: Date | string };
type Report = { id: string; author: string; relationship: string; completed: Date | string;
  math: unknown; reading: unknown; writing: unknown };
type Studio = { id: string; report_id: string; profile_version: number; report: unknown; completed: Date | string };

async function query<T>(db: Database, statement: SQL): Promise<T[]> {
  const result = await db.execute(statement);
  return (Array.isArray(result) ? result : (result as { rows: T[] }).rows) as T[];
}

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const current = (date: Date | string, now: number) => {
  const age = now - new Date(date).getTime();
  return age >= 0 && age < BASELINE_EVIDENCE_MAX_AGE_DAYS * 86_400_000;
};

/** Only the operational band of a server-estimated subject with independent
 * evidence is usable. No guessed conversion of theta or projection of SEL. */
function priorLevel(estimates: unknown, subject: Domain): number | undefined {
  const m = record(estimates) ? estimates[subject] : null;
  if (!record(m) || m.subjectKey !== subject || m.basis !== "estimated" || !Number.isFinite(m.theta) ||
      !Number.isSafeInteger(m.independentCount) || Number(m.independentCount) < 1 ||
      !record(m.sufficiency) || (m.sufficiency.level !== "sufficient" && m.sufficiency.level !== "provisional") ||
      !record(m.operational)) return undefined;
  const band = m.operational.band;
  return band === "K" ? 0 : typeof band === "string" && /^(?:[1-9]|1[0-2])$/.test(band) ? Number(band) : undefined;
}

/** The same grade-relative vocabulary as the canonical parent assessment.
 * General comfort, free text, interests, supports and participation are not
 * statements about a subject's grade level. Never infer one from those. */
function reportedLevel(value: unknown, enrolled: number): number | undefined {
  switch (value) {
    case "approaching": return Math.max(0, enrolled - 1);
    case "ongrade": case "on_grade": return enrolled;
    case "above_grade": return Math.min(12, enrolled + 1);
    default: return undefined;
  }
}

async function currentReports(db: Database, child: Child, access: Access, now: number) {
  const allowed = new Set(access.sources.canonicalAssessmentIds);
  if (!allowed.size || (access.availability && !["current","known_empty"].includes(access.availability.state))) return [];
  // Rank before considering the answers. An omitted field on the latest
  // report must not cause an older opinion to resurface. Bind the result to
  // exactly the adult sources already resolved for this start.
  const records = await query<Report>(db, sql`
    WITH current_reports AS (
      SELECT DISTINCT ON (submitted_by) id, submitted_by AS author, submitter_relationship AS relationship,
             completed_at AS completed, responses
        FROM parent_assessments
       WHERE tenant_id=${child.tenantId} AND learner_id=${child.id}
         AND submitted_by IS NOT NULL AND completed_at IS NOT NULL
       ORDER BY submitted_by, completed_at DESC, created_at DESC, id DESC
    )
    SELECT id, author, relationship, completed,
           responses #>> '{sections,math,comfort}' AS math,
           responses #>> '{sections,reading,comfort}' AS reading,
           responses #>> '{sections,writing,comfort}' AS writing
      FROM current_reports
     WHERE responses->>'schemaVersion'=${CANONICAL_SCHEMA_VERSION}
       AND NOT EXISTS (SELECT 1 FROM prelearner_cycles
         WHERE tenant_id=${child.tenantId} AND learner_id=${child.id} AND archived_at IS NULL)
     ORDER BY author`);
  const accepted: Report[] = [];
  for (const row of records) {
    if (!allowed.has(row.id) || !current(row.completed, now)) continue;
    const role = row.relationship === "caregiver" ? "caregiver"
      : row.relationship === "parent" || row.relationship === "guardian"
        ? row.author === child.parentId ? "primary" : "second" : null;
    if (role && await eligibleFor(db, child, row.author, role, "family", preparationPorts)) accepted.push(row);
  }
  return accepted;
}

/** Called only on a new run after consent, readiness and access checks.
 * The report map is private to selection. Resume uses the pinned decision. */
export async function loadDiscoveryOpening(
  db: Database, child: Child, access: Access, roundSelected: boolean, now = Date.now(),
) {
  const band = normalizeExtendedGradeBand(child.gradeLevel);
  if (band === "PRE_K" || band === "ADULT") return {};
  const enrolled = band ? gradeBandIndex(band) : undefined;
  const [profile] = await query<Profile>(db, sql`
    SELECT theta_placement AS theta, subject_estimates AS estimates, baseline_completed_at AS completed
      FROM learner_profiles WHERE tenant_id=${child.tenantId} AND learner_id=${child.id} LIMIT 1`);
  const prior = profile && current(profile.completed, now) ? profile : undefined;
  const [studio] = await query<Studio>(db, sql`
    SELECT id, report_id, profile_version, report, completed_at AS completed FROM discovery_player_runs
     WHERE tenant_id=${child.tenantId} AND learner_id=${child.id}
       AND phase='approved' AND completed_at IS NOT NULL
     ORDER BY completed_at DESC, id DESC LIMIT 1`);
  const studioLevels = new Map<Domain, number | undefined>();
  if (studio && current(studio.completed, now)) {
    try {
      const report = parseDiscoveryResultsReport(studio.report);
      if (report.learnerId === child.id && report.sessionId === studio.id && report.id === studio.report_id &&
          report.profileVersion === studio.profile_version && Date.parse(report.completedAt) === new Date(studio.completed).getTime()) {
        for (const row of report.rows) {
          const m = row.measurement;
          if (m && row.sourceRefs.length && (row.status === "measured_point" || row.status === "measured_range")) {
            // Matches the reviewed Studio instructional projection for a range.
            studioLevels.set(m.subjectKey, studioLevels.has(m.subjectKey) ? undefined : m.gradeLow);
          }
        }
      }
    } catch {
      // An incompatible archived report cannot be treated as a measurement.
    }
  }
  // No signed preparation question currently asks for a subject grade.
  // Never borrow child-wide, draft or other-sponsor answers for such a run.
  const adults = roundSelected || enrolled === undefined ? [] : await currentReports(db, child, access, now);
  const firstActivityByDomain: FirstActivityByDomain = {};
  for (const domain of domains) {
    const baseline = priorLevel(prior?.estimates, domain);
    const previous = studioLevels.get(domain);
    const measuredLevel = studio && previous !== undefined && (!prior || baseline === undefined ||
      new Date(studio.completed).getTime() > new Date(prior.completed).getTime()) ? previous : baseline;
    if (enrolled === undefined && measuredLevel === undefined) continue;
    const reports = enrolled === undefined ? [] :
      adults.map(row => reportedLevel(row[domain], enrolled)).filter((v): v is number => v !== undefined);
    firstActivityByDomain[domain] = {
      ...(enrolled !== undefined ? { enrolledLevel: enrolled } : {}),
      ...(measuredLevel !== undefined ? { measuredLevel } : {}),
      reports,
    };
  }
  // These are the existing server-only global seeds. Adult reports, even
  // a teacher's grade label, never enter the estimator or its prior.
  return {
    firstActivityByDomain: Object.keys(firstActivityByDomain).length ? firstActivityByDomain : undefined,
    enrolled,
    priorTheta: prior && Number.isFinite(prior.theta) ? prior.theta : undefined,
  };
}
