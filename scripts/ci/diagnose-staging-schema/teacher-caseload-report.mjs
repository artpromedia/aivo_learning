/**
 * Staging teacher-caseload report. This file is sent to a family-svc pod on
 * stdin, so it intentionally carries its own postgres-driver resolver.
 *
 * It lists, for every teacher whose caseload includes an E2E-managed learner,
 * each relationship path that puts a learner on that caseload (learner_teachers
 * link, learner_access_grants teacher grant, live classroom enrollment). Every
 * query runs in a read-only transaction. Learner names are never printed: each
 * name is reduced to the same classification the e2e-learner-remove guard uses.
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import * as fs from "node:fs";
import * as path from "node:path";

function resolvePostgres() {
  const roots = [...new Set([process.cwd(), "/app"])];
  for (const r of roots) {
    try {
      return createRequire(path.join(r, "package.json")).resolve("postgres");
    } catch {
      /* next strategy */
    }
  }
  for (const r of roots) {
    const store = path.join(r, "node_modules", ".pnpm");
    let entries = [];
    try {
      entries = fs.readdirSync(store);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.startsWith("postgres@")) continue;
      try {
        return createRequire(path.join(store, entry, "node_modules", "_resolve_anchor.js")).resolve("postgres");
      } catch {
        /* keep scanning */
      }
    }
  }
  const queue = roots.slice();
  let visited = 0;
  while (queue.length > 0 && visited < 4000) {
    const dir = queue.shift();
    visited++;
    const direct = path.join(dir, "node_modules", "postgres", "package.json");
    if (fs.existsSync(direct)) {
      return createRequire(path.join(dir, "node_modules", "_resolve_anchor.js")).resolve("postgres");
    }
    let children = [];
    try {
      children = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const child of children) {
      if (child.isDirectory() && !child.isSymbolicLink() && child.name !== ".git" && child.name !== "dist") {
        queue.push(path.join(dir, child.name));
      }
    }
  }
  const hint = (dir) => {
    try {
      return fs.readdirSync(dir).slice(0, 40).join(", ");
    } catch (err) {
      return `<unreadable: ${err?.message ?? err}>`;
    }
  };
  throw new Error(
    `cannot locate the postgres driver.\n  layout hints:\n  cwd=${process.cwd()}\n  /app: ${hint("/app")}\n  /app/node_modules: ${hint("/app/node_modules")}`,
  );
}

const errorMessage = (err) => {
  const message = err && typeof err === "object" && typeof err.message === "string" ? err.message : String(err);
  return message.replace(/postgres(?:ql)?:\/\/\S+/gi, "<redacted-url>");
};

const formatValue = (value) => {
  if (value === null || value === undefined) return "<null>";
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return JSON.stringify(value);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const printRows = (rows, columns) => {
  if (!rows.length) {
    console.log("  (none)");
    return;
  }
  for (const row of rows) {
    console.log(`  ${columns.map((column) => `${column}=${formatValue(row[column])}`).join(" ")}`);
  }
};

const marker = (process.env.E2E_LEARNER_NAME_MARKER || "E2E").trim().toLowerCase();
const LEGACY_PER_RUN_RE = /^(Ext|Ctl)[0-9]+[a-z][0-9]+$/;
const LEGACY_FIRST_NAMES = ["alpha", "beta", "setup"];

const nameClass = (rawName) => {
  const name = String(rawName ?? "").trim();
  const tokens = name.split(/\s+/).filter(Boolean);
  if (tokens.length >= 2 && tokens[tokens.length - 1].toLowerCase() === marker) return "marker-last";
  if (LEGACY_FIRST_NAMES.some((first) => name.toLowerCase() === `${marker} ${first}`)) return "legacy-marker-first";
  if (LEGACY_PER_RUN_RE.test(name)) return "legacy-per-run";
  return "other";
};

const databaseUrl = process.env.DATABASE_URL ?? "";
const seedDatabaseUrl = process.env.SEED_DATABASE_URL ?? "";
const selectedUrl = seedDatabaseUrl || databaseUrl;
console.log(`connection: ${seedDatabaseUrl ? "SEED_DATABASE_URL" : databaseUrl ? "DATABASE_URL" : "<none>"}`);
console.log(`E2E name marker: ${marker}`);

if (!selectedUrl) {
  console.error("ERROR: neither DATABASE_URL nor SEED_DATABASE_URL is set");
  process.exitCode = 1;
} else {
  const { default: postgres } = await import(pathToFileURL(resolvePostgres()).href);
  const sql = postgres(selectedUrl, {
    max: 1,
    connect_timeout: 10,
    idle_timeout: 3,
    connection: {
      default_transaction_read_only: "on",
      statement_timeout: 15000,
      application_name: "aivo-staging-caseload-diagnose",
    },
  });

  try {
    await sql.begin("read only", async (tx) => {
      const [{ grants_table: grantsTable }] = await tx`
        SELECT to_regclass('public.learner_access_grants')::text AS grants_table
      `;
      const links = await tx`
        SELECT teacher_user_id::text AS teacher, learner_id::text AS learner, status, source,
               classroom_id::text AS classroom, invited_at, accepted_at
          FROM public.learner_teachers
         WHERE teacher_user_id IS NOT NULL
           AND status IN ('ACCEPTED', 'SUSPENDED')
      `;
      const grants = grantsTable
        ? await tx`
            SELECT user_id::text AS teacher, learner_id::text AS learner, relationship, status,
                   expires_at, revoked_at
              FROM public.learner_access_grants
             WHERE relationship IN ('parent_invited_teacher', 'district_teacher')
          `
        : [];
      const enrollments = await tx`
        SELECT classroom.teacher_id::text AS teacher, enrollment.learner_id::text AS learner,
               classroom.id::text AS classroom, enrollment.enrolled_at
          FROM public.classroom_enrollments AS enrollment
          JOIN public.classrooms AS classroom ON classroom.id = enrollment.classroom_id
         WHERE classroom.teacher_id IS NOT NULL
           AND enrollment.removed_at IS NULL
      `;
      console.log(`learner_access_grants present: ${grantsTable ? "yes" : "no"}`);
      console.log(`active teacher links=${links.length} teacher grants=${grants.length} live enrollments=${enrollments.length}`);

      const learnerIds = [...new Set([...links, ...grants, ...enrollments].map((row) => row.learner))];
      const learnerRows = learnerIds.length
        ? await tx`
            SELECT id::text AS id, name, tenant_id::text AS tenant, parent_id::text AS parent, created_at
              FROM public.learners
             WHERE id = ANY(${learnerIds}::uuid[])
          `
        : [];
      const parentRows = learnerIds.length
        ? await tx`
            SELECT learner_id::text AS learner, user_id::text AS user_id, status, is_primary
              FROM public.learner_parents
             WHERE learner_id = ANY(${learnerIds}::uuid[])
          `
        : [];

      const learnersById = new Map(learnerRows.map((row) => [row.id, { ...row, nameClass: nameClass(row.name) }]));
      const parentStatus = (learner) => {
        const statuses = parentRows
          .filter((row) => row.learner === learner.id && row.user_id === learner.parent)
          .map((row) => `${row.status}${row.is_primary ? "(primary)" : ""}`);
        return statuses.length ? statuses.join("|") : "<no learner_parents row>";
      };

      const byTeacher = new Map();
      const add = (row, path, detail) => {
        if (!byTeacher.has(row.teacher)) byTeacher.set(row.teacher, new Map());
        const caseload = byTeacher.get(row.teacher);
        if (!caseload.has(row.learner)) caseload.set(row.learner, []);
        caseload.get(row.learner).push(`${path}:${detail}`);
      };
      for (const row of links) add(row, "link", `${row.status}/${row.source}${row.classroom ? "/classroom" : ""}`);
      for (const row of grants) {
        add(row, "grant", `${row.relationship}/${row.status}${row.revoked_at ? "/revoked" : ""}${row.expires_at ? `/expires=${formatValue(row.expires_at)}` : ""}`);
      }
      for (const row of enrollments) add(row, "enrollment", row.classroom);

      let reported = 0;
      for (const [teacher, caseload] of byTeacher) {
        const entries = [...caseload].map(([learnerId, paths]) => ({ learnerId, paths, learner: learnersById.get(learnerId) }));
        const e2e = entries.filter((entry) => entry.learner && entry.learner.nameClass !== "other");
        if (!e2e.length) continue;
        reported++;
        const counts = {};
        for (const entry of entries) {
          const key = entry.learner ? entry.learner.nameClass : "missing-learner-row";
          counts[key] = (counts[key] ?? 0) + 1;
        }
        console.log(`\n== teacher ${teacher} ==`);
        console.log(`  caseload size=${entries.length} by name class: ${JSON.stringify(counts)}`);
        const byParent = {};
        for (const entry of e2e) byParent[entry.learner.parent] = (byParent[entry.learner.parent] ?? 0) + 1;
        console.log(`  E2E learners by parent_id: ${JSON.stringify(byParent)}`);
        printRows(
          e2e
            .sort((a, b) => new Date(a.learner.created_at) - new Date(b.learner.created_at))
            .map((entry) => ({
              learner_id: entry.learnerId,
              name_class: entry.learner.nameClass,
              tenant_id: entry.learner.tenant,
              parent_id: entry.learner.parent,
              parent_link: parentStatus(entry.learner),
              created_at: entry.learner.created_at,
              paths: entry.paths.join(","),
            })),
          ["learner_id", "name_class", "tenant_id", "parent_id", "parent_link", "created_at", "paths"],
        );
      }
      console.log(`\nteachers with an E2E learner on their caseload: ${reported}`);
    });
  } catch (err) {
    console.error(`ERROR: ${errorMessage(err)}`);
    process.exitCode = 1;
  } finally {
    await sql.end({ timeout: 3 });
  }
}
