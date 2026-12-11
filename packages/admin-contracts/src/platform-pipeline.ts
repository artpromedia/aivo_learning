/** B7. Keep all ten stages ordered. Incomplete dependencies cannot certify clear risk or total alerts. */
import { z } from "zod";
import { platformEnvelope, quantity } from "./platform-source.js";

export const platformPipelineQuerySchema = z.object({}).strict();
export const platformPipelineStageSchema = z.enum([
  "sources",
  "sync",
  "review",
  "licenses",
  "datasets",
  "campaigns",
  "evals",
  "deployments",
  "policy",
  "alerts",
]);
const StageValue = z
  .object({
    count: quantity,
    worst: z.enum(["critical", "high", "medium", "info", "clear"]).nullable(),
  })
  .strict()
  .refine((v) => (v.count === 0) === (v.worst === null));
export const platformPipelineResponseSchema = z
  .object({
    stages: z
      .array(
        z
          .object({
            stage: platformPipelineStageSchema,
            result: platformEnvelope(StageValue, (v) => v.count === 0).refine(
              (v) => v.state !== "partial" || v.data?.worst !== "clear",
            ),
          })
          .strict()
          .refine((v) => v.stage !== "alerts" || v.result.state !== "partial"),
      )
      .length(10)
      .refine((rows) => rows.every((row, i) => row.stage === platformPipelineStageSchema.options[i])),
  })
  .strict();

export type PlatformPipelineQuery = z.infer<typeof platformPipelineQuerySchema>;
export type PlatformPipelineStage = z.infer<typeof platformPipelineStageSchema>;
export type PlatformPipelineResponse = z.infer<typeof platformPipelineResponseSchema>;
