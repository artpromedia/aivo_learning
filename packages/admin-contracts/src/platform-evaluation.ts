/** B10i. Registry evidence excludes examples, traces and holdout contents. */
import { z } from "zod";
import { instant, pageEnvelope, pageLimit, pageCursor } from "./platform-source.js";

export const platformEvaluationSectionSchema = z.enum(["suites", "holdouts", "checks"]);
export const platformEvaluationQuerySchema = z
  .object({
    section: platformEvaluationSectionSchema,
    cursor: pageCursor.optional(),
    limit: pageLimit(25, 50),
  })
  .strict();
const EvalCode = z.string().regex(/^[A-Za-z0-9_.-]{1,96}$/);
export const platformEvaluationResponseSchema = z
  .object({
    section: platformEvaluationSectionSchema,
    result: pageEnvelope(
      z
        .object({
          ref: EvalCode,
          version: EvalCode.nullable(),
          state: EvalCode,
          signed: z.boolean().nullable(),
          checkedAt: instant.nullable(),
        })
        .strict(),
      50,
    ),
  })
  .strict();

export type PlatformEvaluationSection = z.infer<typeof platformEvaluationSectionSchema>;
export type PlatformEvaluationQuery = z.infer<typeof platformEvaluationQuerySchema>;
export type PlatformEvaluationResponse = z.infer<typeof platformEvaluationResponseSchema>;

export function platformEvaluationResponseFor(query: PlatformEvaluationQuery) {
  return platformEvaluationResponseSchema.refine(
    (v) => v.section === query.section && (v.result.data?.items.length ?? 0) <= query.limit,
  );
}
