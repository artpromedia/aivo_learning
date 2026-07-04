/**
 * Evaluation routes (Sprint 7).
 *   GET  /api/responsible-ai/evals?modelId=...        list runs
 *   POST /api/responsible-ai/evals/:modelId/run       kick harness (platform only)
 *   GET  /api/responsible-ai/evals/:runId             run results w/ per-metric breakdown
 *
 * Contract notes (honest-harness migration):
 *   - Route paths and response envelopes ({ runs }, { run }) are unchanged.
 *   - POST body gains an optional `samples` array of captured model outputs;
 *     the harness only measures what those samples contain. With no samples
 *     the run completes as "not_evaluated" — it never fabricates a pass.
 *   - run.metrics values may be null (= not evaluated, see EvalMetricBreakdown)
 *     and run.cases carry `outcome` / `score: number|null` / `measured`.
 */
import type { FastifyInstance } from "fastify";
import { getRegistryRepository } from "../registry/repository.js";
import type { EvalHarness, EvalSample } from "../registry/types.js";
import { runEvalHarness } from "../registry/eval-harness.js";
import { actorOf, canRunEvals, deny } from "../registry/rbac.js";
import { emitRegistryAudit } from "../lib/registry-audit.js";

const VALID_HARNESSES: EvalHarness[] = [
  "safety-suite",
  "accuracy-suite",
  "bias-suite",
  "full-suite",
];

/** Upper bound on samples per run to keep request bodies sane. */
const MAX_SAMPLES = 200;

export function registerEvalRoutes(app: FastifyInstance): void {
  const base = "/api/responsible-ai/evals";

  app.get<{ Querystring: { modelId?: string } }>(base, async (request) => {
    const repo = getRegistryRepository();
    const runs = await repo.listEvalRuns(request.query.modelId);
    runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    // Summary view omits per-case detail.
    return { runs: runs.map(({ cases, ...rest }) => ({ ...rest, caseCount: cases.length })) };
  });

  app.post<{
    Params: { modelId: string };
    Body: { harness?: EvalHarness; samples?: EvalSample[] };
  }>(
    `${base}/:modelId/run`,
    async (request, reply) => {
      const actor = actorOf(request);
      if (!canRunEvals(actor)) return deny(reply);
      const repo = getRegistryRepository();
      const model = await repo.getModel(request.params.modelId);
      if (!model) return reply.code(404).send({ error: "Model not found" });
      const harness = request.body?.harness ?? "full-suite";
      if (!VALID_HARNESSES.includes(harness)) {
        return reply
          .code(400)
          .send({ error: `harness must be one of ${VALID_HARNESSES.join(", ")}` });
      }
      const samples = request.body?.samples ?? [];
      if (!Array.isArray(samples) || samples.length > MAX_SAMPLES) {
        return reply
          .code(400)
          .send({ error: `samples must be an array of at most ${MAX_SAMPLES} entries` });
      }
      for (const sample of samples) {
        const outputOk =
          sample !== null &&
          typeof sample === "object" &&
          (typeof sample.output === "string" ||
            (typeof sample.output === "object" && sample.output !== null));
        if (!outputOk) {
          return reply
            .code(400)
            .send({ error: "each sample must include an output (string or JSON object)" });
        }
      }
      const run = runEvalHarness(model.id, harness, actor.actorId ?? "platform_admin", samples);
      await repo.upsertEvalRun(run);
      await emitRegistryAudit(request, "RAI_EVAL_RUN", run.id, {
        modelId: model.id,
        harness,
        status: run.status,
        sampleCount: samples.length,
      });
      return reply.code(201).send({ run });
    },
  );

  app.get<{ Params: { runId: string } }>(`${base}/:runId`, async (request, reply) => {
    const repo = getRegistryRepository();
    const run = await repo.getEvalRun(request.params.runId);
    if (!run) return reply.code(404).send({ error: "Run not found" });
    return { run };
  });
}
