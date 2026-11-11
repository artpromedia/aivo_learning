/**
 * Drift gate for the generated `@aivo/api-client/iep-svc` module.
 *
 * `openapi/iep-svc.json` (and the `src/iep-svc.ts` types generated from it)
 * are produced by `pnpm --filter @aivo/api-client run api:generate`
 * (`scripts/dump-openapi.mjs` boots iep-svc's real `buildApp()` in-process
 * and calls `app.swagger()`, then `openapi-typescript` turns the spec into
 * types — see the package README's "Pipeline" section). `api:check` re-runs
 * that pipeline and fails on any `git diff`, which is the authoritative CI
 * gate; this test is the FAST, no-Postgres-no-build-step companion that
 * runs in the normal `vitest run` pass and catches the same class of drift
 * without needing iep-svc's `dist/` to exist:
 *
 *   - every operationId iep-svc's `routes/schemas.ts` currently exports
 *     — as a schema, or on its `inlineRouteOperations` list for routes whose
 *     schemas are declared beside their handlers — must appear in the
 *     COMMITTED `openapi/iep-svc.json` (a new/renamed route whose doc was
 *     never regenerated);
 *   - every operationId in the committed spec must trace back to a schema
 *     iep-svc still exports (a route the client advertises that iep-svc no
 *     longer ships).
 *
 * A failure here means someone edited `services/iep-svc/src/routes/
 * schemas.ts` without re-running `pnpm --filter @aivo/api-client run
 * api:generate` and committing the result.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Workspace-resolved import of the upstream Fastify schemas — same pattern
// `schema-pinning.test.ts` uses for learning-svc.
import * as upstream from "../../../../services/iep-svc/src/routes/schemas.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SPEC_PATH = path.resolve(HERE, "..", "..", "openapi", "iep-svc.json");

interface FastifySchemaLike {
  operationId?: string;
}

function upstreamOperationIds(): Set<string> {
  const ids = new Set<string>();
  const take = (entry: unknown) => {
    if (entry && typeof entry === "object" && typeof (entry as FastifySchemaLike).operationId === "string") {
      ids.add((entry as FastifySchemaLike).operationId!);
    }
  };
  for (const entry of Object.values(upstream) as unknown[]) {
    take(entry);
    // `inlineRouteOperations`: the operations whose schemas are declared
    // beside their handlers, listed in schemas.ts as an array of `{ operationId }`.
    if (Array.isArray(entry)) entry.forEach(take);
  }
  return ids;
}

function specOperationIds(): Set<string> {
  const spec = JSON.parse(readFileSync(SPEC_PATH, "utf8")) as {
    paths?: Record<string, Record<string, { operationId?: string }>>;
  };
  const ids = new Set<string>();
  for (const methods of Object.values(spec.paths ?? {})) {
    for (const op of Object.values(methods)) {
      if (op && typeof op.operationId === "string") ids.add(op.operationId);
    }
  }
  return ids;
}

describe("iep-svc OpenAPI drift gate", () => {
  it("every operationId iep-svc's schemas.ts exports is present in the committed openapi/iep-svc.json", () => {
    const upstreamIds = upstreamOperationIds();
    const specIds = specOperationIds();
    const missing = [...upstreamIds].filter((id) => !specIds.has(id));
    expect(missing, `operationId(s) missing from openapi/iep-svc.json — run 'pnpm --filter @aivo/api-client run api:generate': ${missing.join(", ")}`).toEqual([]);
  });

  it("never advertises an operationId iep-svc no longer ships", () => {
    const upstreamIds = upstreamOperationIds();
    const specIds = specOperationIds();
    const stale = [...specIds].filter((id) => !upstreamIds.has(id));
    expect(stale, `stale operationId(s) in openapi/iep-svc.json no longer in schemas.ts — regenerate: ${stale.join(", ")}`).toEqual([]);
  });

  it("carries the wave-2 IDEA-event and read-model routes", () => {
    const specIds = specOperationIds();
    for (const id of [
      "createIepIdeaEvent",
      "listIepLearnerIdeaEvents",
      "getIepLearnerTimeline",
      "getIepEvidenceReadiness",
      "getIepSchoolSpedQueues",
      "getIepStaffCaseloadActions",
      "getIepDistrictRecommendationPipeline",
    ]) {
      expect(specIds.has(id), `${id} missing from openapi/iep-svc.json`).toBe(true);
    }
  });
});
