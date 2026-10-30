import { z } from "zod";

const timestamp = z.string().datetime({ offset: true });
const text = z.string().min(1);
const resolution = z.enum([
  "covered_exact",
  "covered_band_group",
  "starter_only",
  "unresolvable",
]);
const stage = z.enum([
  "absent",
  "declared_only",
  "implemented",
  "wired",
  "training_data_insufficient",
  "trained",
  "evaluated",
  "shadow",
  "canary",
  "production",
  "degraded",
  "disabled",
  "unsupported",
]);

export const tutorCertificationSchema = z
  .object({
    state: z.enum(["blocked", "certified_for_agentic"]),
    rolloutFlagOn: z.boolean(),
    gate: z
      .object({
        enabled: z.boolean(),
        reason: text,
        scorecardSha: z
          .string()
          .regex(/^[0-9a-f]{64}$/)
          .nullable(),
        generatedAt: timestamp.nullable(),
      })
      .strict(),
    lifecycles: z.array(
      z
        .object({
          tutorKey: text,
          stage,
          rolloutPercent: z.number().finite().min(0).max(100),
          recertRequired: z.boolean(),
          reason: z.string(),
          updatedAt: timestamp.nullable(),
        })
        .strict(),
    ),
    authority: text,
    asOf: timestamp,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      (value.state === "certified_for_agentic") !==
        (value.rolloutFlagOn && value.gate.enabled) ||
      (!value.rolloutFlagOn && value.gate.enabled) ||
      (value.gate.enabled &&
        (!value.gate.scorecardSha || !value.gate.generatedAt))
    ) {
      ctx.addIssue({ code: "custom", message: "inconsistent_gate_state" });
    }
  });

export const tutorCoverageSchema = z
  .object({
    generatedAt: timestamp,
    includesCmsCatalog: z.boolean(),
    cells: z.array(
      z
        .object({
          tutorKey: text,
          subject: text,
          gradeBand: z.enum([
            "K",
            "1",
            "2",
            "3",
            "4",
            "5",
            "6",
            "7",
            "8",
            "9",
            "10",
            "11",
            "12",
          ]),
          declared: z.enum(["authored", "scaffold", "missing", "not_declared"]),
          resolution,
          candidateSources: z.array(z.string()),
        })
        .strict(),
    ),
    summary: z
      .object({
        covered_exact: z.number().int().nonnegative(),
        covered_band_group: z.number().int().nonnegative(),
        starter_only: z.number().int().nonnegative(),
        unresolvable: z.number().int().nonnegative(),
        total: z.number().int().nonnegative(),
      })
      .strict(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.summary.total !== value.cells.length ||
      resolution.options.some(
        (key) =>
          value.summary[key] !==
          value.cells.filter((cell) => cell.resolution === key).length,
      )
    )
      ctx.addIssue({ code: "custom", message: "coverage_summary_mismatch" });
  });

export type TutorCertification = z.infer<typeof tutorCertificationSchema>;
export type TutorCoverage = z.infer<typeof tutorCoverageSchema>;
export type TutorEvidenceRead<T> = {
  source: string;
  readAt: string;
} & (
  | { state: "ok" | "empty"; data: T }
  | {
      state:
        "unauthorized" | "permission_limited" | "unavailable" | "unreadable";
      data: null;
      reasonCode: string;
      retryable: boolean;
    }
);
