/**
 * GET /api/assessments/baseline/internal/bank-coverage?grade=<grade>
 * (service token only).
 *
 * learning-svc's lesson gate asks this before it answers `baseline_required`
 * (onboarding decision 5): can the bank a NEW /start would serve measure a
 * learner enrolled in this grade? A `measurable: false` answer means /start
 * refuses that grade (`bank_insufficient`), so the gate defers placement
 * instead of parking the child behind a baseline that cannot run.
 *
 * Takes a grade, never a learner: the answer is a property of the bank, so
 * no learner record is read and no identifier crosses the wire. Same
 * service-to-service auth as the neighbouring baseline internal route
 * (relationship-event): x-service-token equal to INTERNAL_SERVICE_TOKEN, and
 * refused when no token is configured — there is no JWT path.
 */
import type { FastifyInstance } from "fastify";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { BASELINE_BANK_ID, loadFrozenBank } from "../services/assessment-bank-db.js";
import { baselineCoverageAnswer, type CoverageSourceItem } from "../services/baseline-coverage.js";

export const BASELINE_BANK_COVERAGE_PATH = "/api/assessments/baseline/internal/bank-coverage";

export interface BaselineCoverageRouteDeps {
  /**
   * The bank a new /start would serve (the unpinned serving rule), or null
   * when none is servable here. Injectable for tests; defaults to
   * `loadFrozenBank` over the app's database.
   */
  loadBank?: () => Promise<{ bankId: string; version: string; items: readonly CoverageSourceItem[] } | null>;
  /** Defaults to NODE_ENV production/staging, as the serving layer decides. */
  prodLike?: () => boolean;
}

function defaultProdLike(): boolean {
  return process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging";
}

export async function registerBaselineCoverageRoutes(
  app: FastifyInstance,
  deps: BaselineCoverageRouteDeps = {},
): Promise<void> {
  const loadBank =
    deps.loadBank ??
    (async () => {
      const bank = await loadFrozenBank((app as any).db, BASELINE_BANK_ID);
      return bank ? { bankId: BASELINE_BANK_ID, version: bank.version, items: bank.items } : null;
    });
  const prodLike = deps.prodLike ?? defaultProdLike;

  app.get(
    BASELINE_BANK_COVERAGE_PATH,
    {
      schema: {
        tags: ["Baseline Readiness"],
        querystring: {
          type: "object",
          required: ["grade"],
          properties: { grade: { type: "string", minLength: 1, maxLength: 32 } },
          additionalProperties: false,
        },
      },
    },
    async (req, reply) => {
      // x-service-token ONLY — no JWT path for this internal surface.
      const internalToken = process.env.INTERNAL_SERVICE_TOKEN;
      const presented = (req.headers as Record<string, unknown>)["x-service-token"];
      if (!matchesLegacyInternalSecret(presented, internalToken)) {
        return reply.status(401).send({ error: "service token required" });
      }
      const { grade } = req.query as { grade: string };
      const bank = await loadBank();
      return baselineCoverageAnswer({ grade, bank, prodLike: prodLike() });
    },
  );
}
