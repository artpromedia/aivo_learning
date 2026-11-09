#!/usr/bin/env node
/**
 * reconcile-slo.mjs — drift report + repair for the alerts-proxy SLO
 * persistence migration (packages/db/migrations/0054_slo_normalized.sql,
 * journaled as drizzle/0160_slo_normalized.sql).
 *
 * Compares any RESIDUAL legacy state against the normalized tables:
 *   - the service_runtime_state JSONB snapshot row (service='alerts-proxy-svc')
 *     that the retired src/slo/persistence.ts wrote, and
 *   - the legacy service-local `slos` / `slo_observations` tables
 *     (src/db/migrations/0001_slo_budget.sql sketch),
 * and prints what is missing from slo_definitions / slo_objectives /
 * slo_observed_windows.
 *
 * Usage:
 *   DATABASE_URL=postgres://... node scripts/reconcile-slo.mjs             # report only
 *   DATABASE_URL=postgres://... node scripts/reconcile-slo.mjs --apply    # import missing rows (idempotent)
 *   DATABASE_URL=postgres://... node scripts/reconcile-slo.mjs --export-snapshot out.json
 *       # operator rollback aid: writes the normalized state as the legacy
 *       # serialized JSON shape ({ slos: [...], observed: [...] })
 *
 * Exit codes: 0 = no drift (or drift repaired/exported), 1 = drift found
 * without --apply, 2 = connection/usage error.
 */
import fs from "node:fs";
import process from "node:process";
import postgres from "postgres";

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const exportIdx = args.indexOf("--export-snapshot");
const EXPORT_PATH = exportIdx !== -1 ? args[exportIdx + 1] : null;
if (exportIdx !== -1 && !EXPORT_PATH) {
  console.error("reconcile-slo: --export-snapshot requires a file path");
  process.exit(2);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("reconcile-slo: DATABASE_URL is required");
  process.exit(2);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });

const keyOf = (service, tenantKey) => `${service}|${tenantKey ?? ""}`;

async function regclass(name) {
  const [row] = await sql`SELECT to_regclass(${"public." + name})::text AS reg`;
  return row.reg !== null;
}

async function loadNormalized() {
  if (!(await regclass("slo_definitions"))) {
    console.error(
      "reconcile-slo: slo_definitions does not exist — run the 0054/0160 forward migration first.",
    );
    process.exit(2);
  }
  const definitions = await sql`
    SELECT d.id, d.service, d.tenant_id, d.name, d.indicator_query,
           d.created_at, d.updated_at, o.target, o.window_days
    FROM slo_definitions d
    LEFT JOIN LATERAL (
      SELECT target, window_days FROM slo_objectives o
      WHERE o.slo_id = d.id
      ORDER BY o.effective_from DESC, o.created_at DESC
      LIMIT 1
    ) o ON true
    ORDER BY d.created_at, d.id`;
  const windows = await sql`
    SELECT service, tenant_key, good_events, bad_events
    FROM slo_observed_windows ORDER BY service, tenant_key`;
  return { definitions, windows };
}

async function loadSnapshot() {
  if (!(await regclass("service_runtime_state"))) return null;
  const [row] = await sql`
    SELECT state FROM service_runtime_state WHERE service = 'alerts-proxy-svc'`;
  return row?.state ?? null;
}

async function loadLegacyTables() {
  const out = { slos: [], observations: [] };
  if (await regclass("slos")) {
    out.slos = await sql`
      SELECT id, service, tenant_id, name, target, window_days, indicator_query,
             created_at, updated_at
      FROM slos`;
  }
  if (await regclass("slo_observations")) {
    out.observations = await sql`
      SELECT service, tenant_id, good_events, bad_events FROM slo_observations`;
  }
  return out;
}

/** Collect legacy definitions/windows from both sources, snapshot first
 *  (same precedence as the migration's ON CONFLICT DO NOTHING order). */
function collectLegacy(snapshot, legacy) {
  const defs = new Map(); // id -> {id, service, tenantId, name, target, windowDays, indicatorQuery, createdAt, updatedAt, source}
  const windows = new Map(); // service|tenantKey -> {service, tenantKey, goodEvents, badEvents, source}

  for (const s of snapshot?.slos ?? []) {
    if (!s?.id || !s?.service || !s?.name) continue;
    if (!defs.has(s.id)) {
      defs.set(s.id, {
        id: s.id,
        service: s.service,
        tenantId: s.tenantId ?? null,
        name: s.name,
        target: typeof s.target === "number" ? s.target : null,
        windowDays: s.windowDays ?? 30,
        indicatorQuery: s.indicatorQuery ?? "",
        createdAt: s.createdAt ?? null,
        updatedAt: s.updatedAt ?? null,
        source: "service_runtime_state",
      });
    }
  }
  for (const o of snapshot?.observed ?? []) {
    if (!o?.service) continue;
    const k = keyOf(o.service, o.tenantId ?? "");
    if (!windows.has(k)) {
      windows.set(k, {
        service: o.service,
        tenantKey: o.tenantId ?? "",
        goodEvents: Number(o.goodEvents ?? 0),
        badEvents: Number(o.badEvents ?? 0),
        source: "service_runtime_state",
      });
    }
  }

  for (const s of legacy.slos) {
    if (!defs.has(s.id)) {
      defs.set(s.id, {
        id: s.id,
        service: s.service,
        tenantId: s.tenant_id ?? null,
        name: s.name,
        target: Number(s.target),
        windowDays: s.window_days ?? 30,
        indicatorQuery: s.indicator_query ?? "",
        createdAt: s.created_at,
        updatedAt: s.updated_at,
        source: "legacy slos table",
      });
    }
  }
  for (const o of legacy.observations) {
    const k = keyOf(o.service, o.tenant_id ?? "");
    if (!windows.has(k)) {
      windows.set(k, {
        service: o.service,
        tenantKey: o.tenant_id ?? "",
        goodEvents: Number(o.good_events),
        badEvents: Number(o.bad_events),
        source: "legacy slo_observations table",
      });
    }
  }
  return { defs, windows };
}

async function applyMissingDefinition(def) {
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO slo_definitions (id, service, tenant_id, name, indicator_query, version, created_at, updated_at)
      VALUES (${def.id}, ${def.service}, ${def.tenantId}, ${def.name}, ${def.indicatorQuery}, 1,
              COALESCE(${def.createdAt}::timestamptz, now()),
              COALESCE(${def.updatedAt}::timestamptz, now()))
      ON CONFLICT (id) DO NOTHING`;
    if (typeof def.target === "number" && def.target > 0 && def.target < 1) {
      await tx`
        INSERT INTO slo_objectives (slo_id, target, window_days, effective_from)
        SELECT ${def.id}, ${def.target}, ${def.windowDays}, COALESCE(${def.createdAt}::timestamptz, now())
        WHERE NOT EXISTS (SELECT 1 FROM slo_objectives o WHERE o.slo_id = ${def.id})`;
    }
  });
}

async function applyMissingWindow(w) {
  await sql`
    INSERT INTO slo_observed_windows (service, tenant_key, good_events, bad_events)
    VALUES (${w.service}, ${w.tenantKey}, ${w.goodEvents}, ${w.badEvents})
    ON CONFLICT (service, tenant_key) DO NOTHING`;
}

async function main() {
  const normalized = await loadNormalized();

  if (EXPORT_PATH) {
    const snapshot = {
      slos: normalized.definitions.map((d) => ({
        id: d.id,
        service: d.service,
        tenantId: d.tenant_id ?? null,
        name: d.name,
        target: d.target !== null ? Number(d.target) : 0.999,
        windowDays: d.window_days ?? 30,
        indicatorQuery: d.indicator_query,
        createdAt: new Date(d.created_at).toISOString(),
        updatedAt: new Date(d.updated_at).toISOString(),
      })),
      observed: normalized.windows.map((w) => ({
        service: w.service,
        tenantId: w.tenant_key === "" ? null : w.tenant_key,
        goodEvents: Number(w.good_events),
        badEvents: Number(w.bad_events),
      })),
    };
    fs.writeFileSync(EXPORT_PATH, JSON.stringify(snapshot, null, 2) + "\n");
    console.log(
      `reconcile-slo: exported ${snapshot.slos.length} SLO(s) + ${snapshot.observed.length} window(s) -> ${EXPORT_PATH}`,
    );
    return 0;
  }

  const snapshot = await loadSnapshot();
  const legacy = await loadLegacyTables();
  const { defs, windows } = collectLegacy(snapshot, legacy);

  const normalizedDefIds = new Set(normalized.definitions.map((d) => d.id));
  const normalizedWindowKeys = new Map(
    normalized.windows.map((w) => [keyOf(w.service, w.tenant_key), w]),
  );

  const missingDefs = [...defs.values()].filter((d) => !normalizedDefIds.has(d.id));
  const missingWindows = [...windows.values()].filter(
    (w) => !normalizedWindowKeys.has(keyOf(w.service, w.tenantKey)),
  );
  const countMismatches = [...windows.values()]
    .map((w) => ({ w, n: normalizedWindowKeys.get(keyOf(w.service, w.tenantKey)) }))
    .filter(
      ({ w, n }) =>
        n && (Number(n.good_events) < w.goodEvents || Number(n.bad_events) < w.badEvents),
    );

  console.log("reconcile-slo report");
  console.log(`  normalized: ${normalized.definitions.length} definition(s), ${normalized.windows.length} window(s)`);
  console.log(`  residual snapshot row: ${snapshot ? "PRESENT (should have been deleted by 0054/0160)" : "absent"}`);
  console.log(`  legacy slos table rows: ${legacy.slos.length}; slo_observations rows: ${legacy.observations.length}`);
  console.log(`  missing definitions: ${missingDefs.length}`);
  for (const d of missingDefs) console.log(`    - ${d.id} (${d.service}) from ${d.source}`);
  console.log(`  missing windows: ${missingWindows.length}`);
  for (const w of missingWindows)
    console.log(`    - ${keyOf(w.service, w.tenantKey)} good=${w.goodEvents} bad=${w.badEvents} from ${w.source}`);
  if (countMismatches.length) {
    console.log(`  windows where normalized counters are BEHIND the legacy source: ${countMismatches.length}`);
    for (const { w, n } of countMismatches)
      console.log(
        `    - ${keyOf(w.service, w.tenantKey)} legacy good=${w.goodEvents}/bad=${w.badEvents} vs normalized good=${n.good_events}/bad=${n.bad_events} (manual review — counters may have legitimately advanced elsewhere)`,
      );
  }

  const drift = missingDefs.length + missingWindows.length;
  if (drift === 0) {
    console.log("  no drift — normalized tables cover all residual legacy state.");
    return 0;
  }

  if (!APPLY) {
    console.log("  run with --apply to import the missing rows (idempotent).");
    return 1;
  }

  for (const d of missingDefs) await applyMissingDefinition(d);
  for (const w of missingWindows) await applyMissingWindow(w);
  console.log(`  applied: ${missingDefs.length} definition(s), ${missingWindows.length} window(s).`);
  return 0;
}

main()
  .then(async (code) => {
    await sql.end({ timeout: 5 });
    process.exit(code);
  })
  .catch(async (err) => {
    console.error("reconcile-slo: fatal:", err);
    await sql.end({ timeout: 5 });
    process.exit(2);
  });
