/**
 * Day-One Workstream 4 — migration up/down proof for
 * `learner_misconception_hypotheses` + companion evidence/event tables
 * (0239_learner_misconception_hypotheses).
 *
 * Boots a real Postgres (testcontainer, or AIVO_TEST_DATABASE_URL when CI
 * provisions one), applies the FULL migration set (`src/migrate.ts`, the
 * real forward runner), exercises the identity unique constraint + the FK
 * to curriculum_misconceptions, then rolls back through the real
 * `src/migrate-down.ts` CLI (same tool operators run) and proves the
 * tables are gone — then re-applies forward and proves they're back, so
 * this migration is a clean round trip, not just a one-way drop. Skips
 * cleanly when no Docker/Postgres is reachable — same convention as the
 * RLS backstop suite (rls-policies.test.ts).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { sql } from "drizzle-orm";
import * as schema from "../schema/index.js";
import { learnerMisconceptionEvidence, learnerMisconceptionHypotheses } from "../schema/adaptive.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DB_ROOT = path.resolve(HERE, "..", "..");

let db: ReturnType<typeof drizzle<typeof schema>> | null = null;
let client: ReturnType<typeof postgres> | null = null;
let stopContainer: (() => Promise<void>) | null = null;
let skipReason = "";
let dbUrl = "";

async function resolveUrl(): Promise<string | null> {
  if (process.env.AIVO_TEST_DATABASE_URL) return process.env.AIVO_TEST_DATABASE_URL;
  try {
    const { PostgreSqlContainer } = await import("@testcontainers/postgresql");
    const container = await new PostgreSqlContainer("postgres:16").start();
    stopContainer = async () => {
      await container.stop();
    };
    return container.getConnectionUri();
  } catch {
    return null;
  }
}

function runCli(scriptRelPath: string, args: string[]): { status: number | null; output: string } {
  const result = spawnSync("npx", ["tsx", scriptRelPath, ...args], {
    cwd: DB_ROOT,
    env: { ...process.env, DATABASE_URL: dbUrl, MIGRATE_ENV: "test" },
    encoding: "utf8",
  });
  return {
    status: result.status,
    output: `${result.stdout ?? ""}\n${result.stderr ?? ""}`,
  };
}

beforeAll(async () => {
  const url = await resolveUrl();
  if (!url) {
    skipReason = "no Docker/Postgres reachable (set AIVO_TEST_DATABASE_URL or start Docker)";
    return;
  }
  dbUrl = url;
  client = postgres(url, { max: 1 });
  const here = path.dirname(fileURLToPath(import.meta.url));
  await migrate(drizzle(client), { migrationsFolder: path.resolve(here, "..", "..", "drizzle") });
  db = drizzle(client, { schema });
}, 180_000);

afterAll(async () => {
  await client?.end({ timeout: 5 });
  await stopContainer?.();
});

describe("0239_learner_misconception_hypotheses — schema + constraints", () => {
  it("seeds the 3 math curriculum_misconceptions rows the topic-match wiring depends on", async (ctx) => {
    if (!db || !client) return ctx.skip(skipReason);
    const rows = await client!<{ id: string }[]>`
      SELECT id FROM curriculum_misconceptions
      WHERE id IN ('perimeter_for_area', 'radius_diameter_swap', 'denominator_addition')
      ORDER BY id
    `;
    expect(rows.map((r) => r.id)).toEqual([
      "denominator_addition",
      "perimeter_for_area",
      "radius_diameter_swap",
    ]);
  });

  it("creates the identity unique constraint and the curriculum_misconceptions FK", async (ctx) => {
    if (!db) return ctx.skip(skipReason);

    const tenantId = "11111111-1111-1111-1111-111111111111";
    const learnerId = "22222222-2222-2222-2222-222222222222";

    await db!.execute(sql`
      INSERT INTO curriculum_misconceptions (id, subject, label)
      VALUES ('mis.math.test-fixture', 'math', 'Test fixture misconception')
      ON CONFLICT (id) DO NOTHING
    `);

    const [row] = await db!
      .insert(learnerMisconceptionHypotheses)
      .values({
        tenantId,
        learnerId,
        subjectId: "math",
        skillId: "skill.area.rectangle",
        misconceptionId: "mis.math.test-fixture",
        status: "considered",
      })
      .returning();
    expect(row.status).toBe("considered");
    expect(row.confidence).toBeNull();

    // Same identity tuple -> unique violation.
    await expect(
      db!.insert(learnerMisconceptionHypotheses).values({
        tenantId,
        learnerId,
        subjectId: "math",
        skillId: "skill.area.rectangle",
        misconceptionId: "mis.math.test-fixture",
        status: "considered",
      }),
    ).rejects.toThrow();

    // Unknown misconception id -> FK violation.
    await expect(
      db!.insert(learnerMisconceptionHypotheses).values({
        tenantId,
        learnerId,
        subjectId: "math",
        skillId: "skill.other",
        misconceptionId: "mis.math.does-not-exist",
        status: "considered",
      }),
    ).rejects.toThrow();

    // Evidence row dedupes on (hypothesisId, evidenceId).
    await db!.insert(learnerMisconceptionEvidence).values({
      tenantId,
      learnerId,
      hypothesisId: row.id,
      misconceptionId: "mis.math.test-fixture",
      skillId: "skill.area.rectangle",
      evidenceId: "ev-1",
      specificity: "high",
    });
    await expect(
      db!.insert(learnerMisconceptionEvidence).values({
        tenantId,
        learnerId,
        hypothesisId: row.id,
        misconceptionId: "mis.math.test-fixture",
        skillId: "skill.area.rectangle",
        evidenceId: "ev-1",
        specificity: "high",
      }),
    ).rejects.toThrow();
  });
});

describe("0239_learner_misconception_hypotheses — up/down round trip (real CLI runners)", () => {
  it("db:migrate:down through 0239 drops the three tables; db:migrate restores them", async (ctx) => {
    if (!db || !client) return ctx.skip(skipReason);

    // Steps are computed from the journal so migrations landing AFTER 0239
    // (e.g. 0240_learner_skill_memory) don't silently turn this into a
    // round trip of the wrong migration.
    const journal = JSON.parse(
      readFileSync(
        path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "drizzle", "meta", "_journal.json"),
        "utf8",
      ),
    ) as { entries: { tag: string }[] };
    const idx = journal.entries.findIndex((e) => e.tag === "0239_learner_misconception_hypotheses");
    expect(idx, "0239 must be journaled").toBeGreaterThanOrEqual(0);
    const steps = journal.entries.length - idx;

    const down = runCli("src/migrate-down.ts", ["--steps", String(steps), "--yes"]);
    expect(down.status, down.output).toBe(0);

    const afterDown = await client!<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN (
          'learner_misconception_hypotheses',
          'learner_misconception_evidence',
          'learner_misconception_hypothesis_events'
        )
    `;
    expect(afterDown).toEqual([]);

    const up = runCli("src/migrate.ts", []);
    expect(up.status, up.output).toBe(0);

    const afterUp = await client!<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN (
          'learner_misconception_hypotheses',
          'learner_misconception_evidence',
          'learner_misconception_hypothesis_events'
        )
      ORDER BY table_name
    `;
    expect(afterUp.map((r) => r.table_name)).toEqual([
      "learner_misconception_evidence",
      "learner_misconception_hypotheses",
      "learner_misconception_hypothesis_events",
    ]);
  }, 60_000);
});
