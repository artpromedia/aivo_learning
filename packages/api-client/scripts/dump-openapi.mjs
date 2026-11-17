#!/usr/bin/env node
/**
 * Boot each registered service's Fastify app IN-PROCESS (no listening
 * socket, no real Postgres) and write its `@fastify/swagger`-emitted
 * OpenAPI document to `packages/api-client/openapi/<svc>.json`.
 *
 * This is the SAME pipeline `packages/api-client/README.md` documents
 * (`pnpm api:dump` -> `openapi/<svc>.json` -> `pnpm api:generate` ->
 * `openapi-typescript` -> `src/<svc>.ts`) — `learning-svc`'s
 * `scripts/dump-openapi.mjs` (referenced from `services/learning-svc/src/
 * index.ts`'s own doc comment) is the prior art this file follows, kept
 * here under this package (which this agent owns) rather than at the repo
 * root. `SERVICES` lists every service whose document is generated; onboarding another
 * service is exactly the README's "Onboarding a new service" checklist —
 * export a `buildApp()`, register `@fastify/swagger`, add an entry below.
 *
 * Stub env: `NODE_ENV=test` short-circuits iep-svc's background workers
 * (outbox-drain cron, realtime-bus subscription — see `src/index.ts`'s
 * `NODE_ENV !== "test"` guard) and a syntactically-valid but unreachable
 * `DATABASE_URL` satisfies `createDb()`'s lazy `postgres()` client
 * constructor, which never connects until a query actually runs —
 * `buildApp()` issues none at boot, only route handlers do (see
 * `packages/api-client/README.md` "Risks / things that bit us").
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.NODE_ENV = "test";
// billing-svc registers its e2e test-helper routes only with
// BILLING_TEST_MODE=1; they are not part of the client contract, and the
// document must not depend on the caller's shell.
delete process.env.BILLING_TEST_MODE;
process.env.DATABASE_URL ??= "postgresql://stub:stub@127.0.0.1:5432/stub";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OPENAPI_DIR = path.resolve(HERE, "..", "openapi");
const REPO_ROOT = path.resolve(HERE, "..", "..", "..");

const SERVICES = [
  {
    name: "learning-svc",
    modulePath: path.join(REPO_ROOT, "services", "learning-svc", "dist", "index.js"),
  },
  {
    name: "iep-svc",
    // Imports the BUILT service (tsc output) — `pnpm --filter @aivo/iep-svc
    // build` must have run first, same precondition the README states for
    // every onboarded service ("Booting a service for the dump pulls in
    // real plugins").
    modulePath: path.join(REPO_ROOT, "services", "iep-svc", "dist", "index.js"),
  },
  // Onboarded with the language-preference workstream, so the documents that back
  // `src/identity-svc.ts` / `src/family-svc.ts` are GENERATED from the routes rather than
  // hand-edited to match them. A hand-edited spec is one that can silently disagree with the
  // service it claims to describe — which is precisely what a generated client must not do.
  {
    name: "identity-svc",
    modulePath: path.join(REPO_ROOT, "services", "identity-svc", "dist", "index.js"),
  },
  {
    name: "family-svc",
    modulePath: path.join(REPO_ROOT, "services", "family-svc", "dist", "index.js"),
  },
  // Onboarded with the redesign backend handoff (B1-B3): their committed
  // documents were one-off snapshots that no command could reproduce, so new
  // routes (platform learning-evidence, receipt index) never reached them.
  {
    name: "admin-svc",
    modulePath: path.join(REPO_ROOT, "services", "admin-svc", "dist", "index.js"),
  },
  {
    name: "tutor-svc",
    modulePath: path.join(REPO_ROOT, "services", "tutor-svc", "dist", "index.js"),
  },
  // T4: the committed billing-svc document was a 2026-08-31 snapshot no
  // command reproduced, so the plan-change 404/409/503 refusals never
  // reached it or src/billing-svc.ts.
  {
    name: "billing-svc",
    modulePath: path.join(REPO_ROOT, "services", "billing-svc", "dist", "index.js"),
  },
  // The committed comms-svc document was a hand snapshot no command
  // reproduced: POST /api/comms/push still read "currently a stub" and listed
  // a 404 the route stopped sending in X28, and most routes were missing.
  {
    name: "comms-svc",
    modulePath: path.join(REPO_ROOT, "services", "comms-svc", "dist", "index.js"),
  },
];

/**
 * `--only a,b` dumps just those services (each must be in SERVICES), so one
 * service's document can be regenerated without rebuilding every other
 * service's dist/. With no flag every service is dumped, as before.
 */
function selectedServices(argv) {
  const i = argv.indexOf("--only");
  if (i === -1) return SERVICES;
  const names = String(argv[i + 1] ?? "").split(",").map((n) => n.trim()).filter(Boolean);
  const unknown = names.filter((n) => !SERVICES.some((s) => s.name === n));
  if (names.length === 0 || unknown.length > 0) {
    throw new Error(`--only needs known service names (unknown: ${unknown.join(", ") || "none given"})`);
  }
  return SERVICES.filter((s) => names.includes(s.name));
}

async function main() {
  mkdirSync(OPENAPI_DIR, { recursive: true });
  for (const svc of selectedServices(process.argv.slice(2))) {
    const mod = await import(`file://${svc.modulePath}`);
    if (typeof mod.buildApp !== "function") {
      throw new Error(`${svc.name}: dist/index.js does not export buildApp() — cannot dump its OpenAPI document.`);
    }
    const app = await mod.buildApp();
    await app.ready();
    const spec = app.swagger();
    const outPath = path.join(OPENAPI_DIR, `${svc.name}.json`);
    writeFileSync(outPath, JSON.stringify(spec, null, 2) + "\n");
    await app.close();
    console.log(`[dump-openapi] wrote ${path.relative(REPO_ROOT, outPath)} (${Object.keys(spec.paths ?? {}).length} paths)`);
  }
}

main().catch((err) => {
  console.error("[dump-openapi] failed:", err);
  process.exit(1);
});
