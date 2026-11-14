/**
 * OpenAPI coverage gate for family-svc (Phase 2/3 — "OpenAPI completeness").
 *
 * Boots the Fastify app in-process (no network, no DB queries — only the generated spec is read),
 * then fails if the number of routes WITHOUT a response schema regresses past the committed
 * baseline. This is a ratchet toward full coverage: as routes get a `{ schema }`, lower BASELINE
 * to lock in the gain. It mirrors the spirit of `packages/db` `check:schema-drift` — converting a
 * convention ("every parent-flow route should have a typed envelope") into an enforced invariant.
 *
 * Run:  pnpm --filter @aivo/family-svc check:openapi-coverage
 */

// A real connection string is never opened here (buildApp only registers routes; no query runs),
// but createDb()/postgres() want a parseable URL, so provide a placeholder when unset.
process.env.DATABASE_URL ??= "postgres://placeholder:placeholder@127.0.0.1:5432/placeholder";

/**
 * Max routes allowed WITHOUT a response schema. Ratchet DOWN as coverage improves; the gate fails
 * if a change pushes the count above this, so new routes must ship with a schema.
 *
 * 2026-06 starting point: the full parent learner-read surface (engagement, mastery, brain,
 * lesson-runs, dashboard, reports, recommendations, sessions, detail, calendar, assessment,
 * activity, tutors) is covered; the remaining ones are teacher/therapist/gradebook/quiz +
 * access-grant routes to ratchet down over time.
 */
// 2026-07: teacher syllabus POST gained a schema (+ the new GET shipped with one) → 66.
// 2026-08: the five learner-language/cascade routes gained response schemas → 65.
// 2026-11 (PreK-12 adaptive audit B01/B15): the learner take/submit/own-submission routes and
// the question builder (create/edit/reorder/duplicate/delete) ship with schemas → 61.
const BASELINE = 61;

const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete", "head", "options"]);

function hasResponseSchema(operation: unknown): boolean {
  const responses = (operation as { responses?: Record<string, unknown> })?.responses ?? {};
  return Object.values(responses).some((r) => {
    const content = (r as { content?: Record<string, unknown> })?.content;
    return !!content && Object.keys(content).length > 0;
  });
}

async function main(): Promise<void> {
  const { buildApp } = await import("../src/index.js");
  const app = await buildApp();
  await app.ready();
  const spec = app.swagger() as { paths?: Record<string, Record<string, unknown>> };
  await app.close();

  const uncovered: string[] = [];
  let total = 0;
  for (const [path, methods] of Object.entries(spec.paths ?? {})) {
    for (const [method, operation] of Object.entries(methods)) {
      if (!HTTP_METHODS.has(method)) continue;
      total += 1;
      if (!hasResponseSchema(operation)) uncovered.push(`${method.toUpperCase()} ${path}`);
    }
  }

  const covered = total - uncovered.length;
  console.log(
    `[check:openapi-coverage] family-svc: ${covered}/${total} routes have a response schema ` +
      `(baseline allows ${BASELINE} uncovered).`,
  );

  if (uncovered.length > BASELINE) {
    console.error(
      `[check:openapi-coverage] FAIL — ${uncovered.length} route(s) lack a response schema, ` +
        `above the baseline of ${BASELINE}:`,
    );
    for (const route of uncovered.sort()) console.error(`  - ${route}`);
    console.error(
      "\nAttach a `schema` (params + response) to the route(s) — follow the pattern in " +
        "services/family-svc/src/routes/schemas.ts — or, if you intentionally reduced coverage " +
        "elsewhere, adjust BASELINE in this script.",
    );
    process.exit(1);
  }

  if (uncovered.length < BASELINE) {
    console.log(
      `[check:openapi-coverage] coverage improved — ${uncovered.length} uncovered, below the ` +
        `baseline of ${BASELINE}. Lower BASELINE to ${uncovered.length} to lock it in.`,
    );
  }
}

// Safety net: booting a full Fastify service leaves handles open (DB pool, sockets), so the pass
// path MUST force an exit — otherwise the gate hangs on success. The watchdog covers a boot that
// never settles (e.g. a reachable-but-wrong Postgres on :5432). unref() so it can't itself hold
// the process open.
const watchdog = setTimeout(() => {
  console.error("[check:openapi-coverage] timed out after 60s while booting/closing family-svc.");
  process.exit(1);
}, 60_000);
watchdog.unref();

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[check:openapi-coverage] error while booting family-svc:", err);
    process.exit(1);
  });
