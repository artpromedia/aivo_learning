/**
 * DV11 wiring (audit I3): the pass that sends each class's objective status
 * to recommendation-svc, so parents and teachers get `class_objective_update`
 * cards. Devin's producer, `produceClassObjectiveStatusSignals`
 * (routes/teacher-objective-coverage.ts), does the work for one class and
 * week; this module chooses the classes and runs it.
 *
 * A class is swept when, on `today`, it has a READY weekly plan or an active
 * class curriculum assignment, the two sources the producer reads objectives
 * from. The pass runs daily rather than weekly so a teacher who changes this
 * week's objectives is picked up by the next day's run without a
 * cross-service trigger. A repeat run in the same week sends nothing new:
 * each signal's idempotency key is learner, subject, objective and week, and
 * recommendation-svc drops a candidate while a matching card is still open.
 *
 * Off unless `LEARNING_CLASS_OBJECTIVE_SIGNALS` is `on` (deployment env). The
 * cards are user-visible and the parent and teacher clients render them only
 * after AG8, so the owner turns this on.
 */
import { sql } from "drizzle-orm";
import { produceClassObjectiveStatusSignals } from "../routes/teacher-objective-coverage.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

export const CLASS_OBJECTIVE_SIGNALS_ENV = "LEARNING_CLASS_OBJECTIVE_SIGNALS";
export const CLASS_OBJECTIVE_SIGNAL_SWEEP_JOB = "class-objective-signal-sweep";

export function classObjectiveSignalsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env[CLASS_OBJECTIVE_SIGNALS_ENV] ?? "").trim().toLowerCase() === "on";
}

export interface ClassObjectiveSignalSweepStats {
  classrooms: number;
  emittedSignals: number;
  failedClassrooms: number;
  failedLearners: number;
}

type Produce = typeof produceClassObjectiveStatusSignals;

/**
 * Classes with a READY weekly plan covering `today` or an active class
 * assignment in effect on `today`. Assignment scope ids are free text, so
 * only UUIDs (classroom ids) are kept. Ordered by a hash of the id and the date,
 * so when `limit` cuts the list a different set is left out each day.
 */
export async function classroomsWithObjectivesOn(db: DbLike, today: string, limit: number): Promise<string[]> {
  const result = await db.execute(sql`
    select scope_id as id from (
      select wp.scope_id::text as scope_id
        from weekly_plans wp
       where wp.scope_type = 'CLASSROOM'
         and wp.state = 'READY'
         and wp.week_start <= ${today}::date
         and wp.week_end >= ${today}::date
      union
      select ca.scope_id::text as scope_id
        from curriculum_assignments ca
       where ca.scope_type = 'CLASSROOM'
         and ca.status = 'active'
         and ca.effective_from <= ${today}::date
         and (ca.effective_to is null or ca.effective_to >= ${today}::date)
    ) scopes
    where scope_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    order by md5(scope_id || ${today})
    limit ${limit}
  `);
  const rows = (Array.isArray(result) ? result : result?.rows ?? []) as Array<{ id: string }>;
  return rows.map((row) => String(row.id));
}

export async function sweepClassObjectiveSignalsOnce(
  db: DbLike,
  opts: {
    today?: string;
    limit?: number;
    produce?: Produce;
    log?: { warn: (obj: unknown, msg?: string) => void };
  } = {},
): Promise<ClassObjectiveSignalSweepStats> {
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const produce = opts.produce ?? produceClassObjectiveStatusSignals;
  const ids = await classroomsWithObjectivesOn(db, today, opts.limit ?? 2000);
  const stats: ClassObjectiveSignalSweepStats = { classrooms: ids.length, emittedSignals: 0, failedClassrooms: 0, failedLearners: 0 };
  for (const classroomId of ids) {
    try {
      const result = await produce(db, { classroomId, weekOf: today });
      stats.emittedSignals += result.emittedSignals;
      stats.failedLearners += result.failedLearners.length;
    } catch (err) {
      stats.failedClassrooms += 1;
      opts.log?.warn({ classroomId, err: (err as Error).message }, "class objective signal sweep failed for a class");
    }
  }
  return stats;
}
