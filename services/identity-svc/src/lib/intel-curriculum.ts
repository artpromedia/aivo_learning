import { sql, type SQL } from "drizzle-orm";
import { REFRESH_CADENCE_HOURS } from "@aivo/curriculum-source-contract";

type Execute = (query:SQL) => Promise<unknown>;
type Risk = "critical"|"high"|"info"|"clear";
type Metric = {count:number;worst:Risk|null};
type CountRow = Record<string,unknown>;

async function aggregate(execute:Execute, query:SQL, fields:string[]) {
  try {
    const raw = await execute(query);
    const rows = Array.isArray(raw) ? raw : (raw as {rows:CountRow[]}).rows;
    if (rows.length !== 1) return null;
    const result: Record<string,number> = {};
    for (const field of fields) {
      const n = rows[0][field];
      if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) return null;
      result[field] = n;
    }
    return result;
  } catch { return null; }
}
function metric(count:number,worst:Risk):Metric {
  return {count,worst:count ? worst : null};
}

/** Independent whole-population SQL aggregates. Count each connector at most
 * once per distinct condition, with repeated failures preceding staleness. */
export async function curriculumMetrics(execute:Execute, compliance:boolean) {
  const cadence = sql.join(Object.entries(REFRESH_CADENCE_HOURS).map(([key,hours]) =>
    sql`when ${key} then ${hours}::numeric`),sql` `);
  const [sources,runs,diffs,licenses] = await Promise.all([
    aggregate(execute,sql`
      with connectors as (
        select c.id, s.verification_status = 'revoked' as revoked,
          c.consecutive_failures >= 3 as failing,
          c.schedule_enabled and not c.paused and c.refresh_cadence <> 'manual' and
            (c.last_checked_at is null or extract(epoch from current_timestamp - c.last_checked_at) >
              5400 * (case c.refresh_cadence ${cadence} end)) as stale,
          c.refresh_cadence not in (${sql.join(Object.keys(REFRESH_CADENCE_HOURS).map(v=>sql`${v}`),sql`,`)}) as invalid
        from curriculum_source_connectors c
        left join curriculum_sources s on s.id = c.alignment_source_id
      )
      select count(*)::int as n, count(*) filter (where revoked or failing)::int as critical,
        count(*) filter (where failing or stale)::int as alerts,
        count(*) filter (where failing)::int as failing,
        count(*) filter (where invalid)::int as invalid from connectors
    `,["n","critical","alerts","failing","invalid"]),
    aggregate(execute,sql`
      select count(*)::int as n, count(*) filter (where status='dead_letter')::int as dead,
        count(*) filter (where status in ('blocked','failed'))::int as failed
      from curriculum_source_sync_runs where status in ('pending','running','blocked','failed','dead_letter')
    `,["n","dead","failed"]),
    aggregate(execute,sql`select count(*)::int as n from curriculum_source_diffs where review_state='pending'`,["n"]),
    !compliance ? null : aggregate(execute,sql`
      with rights as (
        select descriptor->'license'->>'licenseIdentifier' as code,
          (descriptor->'license'->>'licenseEffectiveFrom')::date as starts,
          (descriptor->'license'->>'licenseEffectiveUntil')::date as expires,
          (current_timestamp at time zone 'UTC')::date as today
        from curriculum_source_connectors
      )
      select count(*) filter (where code='rights-not-established' or expires<=today+30 or starts>today)::int as n,
        count(*) filter (where code<>'rights-not-established' and expires<today)::int as expired,
        count(*) filter (where code is null or starts is null)::int as invalid from rights
    `,["n","expired","invalid"]),
  ]);
  return {
    sources:sources && !sources.invalid ? metric(sources.n,sources.critical?"critical":sources.alerts?"high":"clear") : null,
    sync:runs ? metric(runs.n,runs.dead?"critical":runs.failed?"high":"info") : null,
    review:diffs ? metric(diffs.n,"info") : null,
    licenses:licenses && !licenses.invalid ? metric(licenses.n,licenses.expired?"critical":"high") : null,
    alerts:sources && !sources.invalid && runs && licenses && !licenses.invalid
      ? metric(sources.alerts+runs.dead+licenses.n,sources.failing||runs.dead||licenses.expired?"critical":"high") : null,
  };
}
