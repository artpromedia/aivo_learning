/**
 * BX03 item 5 — `pnpm lessons:promote`: flip candidate generated lesson
 * scripts to 'certified' UNDER A SEALED SCORECARD the existing certification
 * verifier accepts.
 *
 *   pnpm lessons:promote --scorecard <path> [--image-digest sha256:...]
 *     [--certified-by <email>] [--tutor <slug>] [--dry-run]
 *
 * The gate is the SAME code path the boot verifier runs
 * (src/certification/verify-lesson-scorecard.ts): status "certified" (an
 * uncertified-local scorecard certifies nothing, ever), every required gate
 * passing, prompt/model-policy/schema version pins equal to THIS build's,
 * the sha256 self-hash intact, and the scorecard's imageDigest equal to
 * --image-digest / env LESSON_IMAGE_DIGEST. ANY verifier error refuses the
 * whole promotion (exit 1) — this script never re-derives or relaxes a
 * check, and it never seals a scorecard itself.
 *
 * --certified-by must be a REAL operator identity (an email outside
 * example/test/local domains): promotion is an authenticated act, not a
 * build step.
 *
 * What a promotion claims — and what it does not: the scorecard certifies
 * the GENERATOR (model + prompt version + image digest) through the sampled
 * eval; it is not a per-cell proof. Per-cell gate evidence stays on each
 * row's quality_log. Only rows still in status 'candidate' whose
 * prompt_version and model_policy_version match the scorecard's bindings
 * (and whose model is among generation.modelsObserved when the scorecard
 * records any) flip; 'active', 'certified' and retired rows are untouched.
 *
 * Exit codes: 0 promoted (or --dry-run); 2 the scorecard verified but no
 * candidate row matched its bindings; 1 refused.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { and, eq, inArray, sql } from "drizzle-orm";
import { closeDb, createDb, generatedLessonScripts } from "@aivo/db";
import {
  IMAGE_DIGEST_ENV,
  SCORECARD_PATH_ENV,
  collectLessonCertificationErrors,
} from "../src/certification/verify-lesson-scorecard.js";
import { explainerRenderQueueLimit } from "../src/services/explainer-render-jobs.js";
import {
  generatedOverviewPreparationEnabled,
  overviewCatalogTenant,
  prewarmGeneratedOverview,
  type GeneratedOverviewCandidate,
} from "../src/services/lesson-overview-prewarm.js";

/** Same rule the assessment candidate promotion applies to reviewers. */
export const FORBIDDEN_CERTIFIER_DOMAINS = /@(example\.(com|org|net)|.*\.(local|test|invalid|example))$/i;

/** Non-null = the refusal message for this --certified-by value. */
export function certifiedByError(certifiedBy: string | undefined): string | null {
  if (!certifiedBy || !certifiedBy.includes("@") || FORBIDDEN_CERTIFIER_DOMAINS.test(certifiedBy)) {
    return (
      "--certified-by must be the promoting operator's REAL identity (an email outside example/test/local " +
      "domains). Promotion is an authenticated act, not a build step."
    );
  }
  return null;
}

export interface PromotionOptions {
  /** The digest this deployment runs; falls back to env LESSON_IMAGE_DIGEST at the CLI. */
  imageDigest: string | undefined;
  certifiedBy: string | undefined;
  tutor?: string;
  dryRun?: boolean;
  now?: () => Date;
}

export type PromotionResult =
  | { ok: true; promoted: number; scorecardSha256: string; imageDigest: string; dryRun: boolean }
  | { ok: false; errors: string[] };

/**
 * Validate the scorecard with the boot verifier's own logic (fed in-memory),
 * then flip matching candidate rows. Refusal happens before any DB access.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function runPromotion(db: any, scorecard: unknown, opts: PromotionOptions): Promise<PromotionResult> {
  const errors: string[] = [];
  const identityError = certifiedByError(opts.certifiedBy);
  if (identityError) errors.push(identityError);
  errors.push(
    ...collectLessonCertificationErrors(
      { [IMAGE_DIGEST_ENV]: opts.imageDigest, [SCORECARD_PATH_ENV]: "<scorecard argument>" },
      () => JSON.stringify(scorecard),
    ),
  );
  if (errors.length > 0) return { ok: false, errors };

  const card = scorecard as Record<string, unknown>;
  const generation = card.generation as Record<string, unknown> | undefined;
  const modelsObserved = Array.isArray(generation?.modelsObserved)
    ? (generation.modelsObserved as unknown[]).filter((m): m is string => typeof m === "string")
    : [];
  // Only candidate rows under exactly the scorecard's bindings ever flip.
  const conditions = [
    eq(generatedLessonScripts.status, "candidate"),
    eq(generatedLessonScripts.promptVersion, card.promptVersion as string),
    eq(generatedLessonScripts.modelPolicyVersion, card.boundModelPolicy as string),
    ...(modelsObserved.length > 0 ? [inArray(generatedLessonScripts.model, modelsObserved)] : []),
    ...(opts.tutor ? [eq(generatedLessonScripts.tutorSlug, opts.tutor)] : []),
  ];

  const scorecardSha256 = card.sha256 as string;
  const imageDigest = card.imageDigest as string;

  if (opts.dryRun) {
    const rows: Array<{ id: string }> = await db
      .select({ id: generatedLessonScripts.id })
      .from(generatedLessonScripts)
      .where(and(...conditions));
    return { ok: true, promoted: rows.length, scorecardSha256, imageDigest, dryRun: true };
  }

  const rows: Array<GeneratedOverviewCandidate & { scope: string | null; privateContext: string | null }> = await db
    .update(generatedLessonScripts)
    .set({
      status: "certified",
      scorecardSha256,
      scorecardImageDigest: imageDigest,
      certifiedAt: (opts.now ?? (() => new Date()))(),
      certifiedBy: opts.certifiedBy,
    })
    .where(and(...conditions))
    .returning({
      template: generatedLessonScripts.template,
      contentHash: generatedLessonScripts.contentHash,
      deliveryLevel: generatedLessonScripts.deliveryLevel,
      readingDemand: generatedLessonScripts.readingDemand,
      locale: generatedLessonScripts.locale,
      tutorSlug: generatedLessonScripts.tutorSlug,
      scope: sql<string | null>`${generatedLessonScripts.generationInputs} ->> 'authorizationScope'`,
      privateContext: sql<string | null>`${generatedLessonScripts.generationInputs} ->> 'learnerContextFingerprint'`,
    });
  if (rows.length > 0 && generatedOverviewPreparationEnabled()) {
    try {
      const tenantId = await overviewCatalogTenant(db);
      if (tenantId) {
        const eligible = rows.filter((row) => row.scope === "global" && !row.privateContext);
        for (const row of eligible.slice(0, explainerRenderQueueLimit())) {
          const warm = await prewarmGeneratedOverview(db, row, { tenantId, contentScope: "global" });
          if (warm?.status === "unavailable" && ["capacity_exhausted", "render_quota_exhausted"].includes(warm.reasonCode)) break;
        }
      }
    } catch (error) {
      console.warn(JSON.stringify({
        event: "lesson_overview.promotion_prewarm_failed",
        errorType: error instanceof Error ? error.name : "unknown",
      }));
    }
  }
  return { ok: true, promoted: rows.length, scorecardSha256, imageDigest, dryRun: false };
}

interface CliArgs {
  scorecard?: string;
  imageDigest?: string;
  certifiedBy?: string;
  tutor?: string;
  dryRun: boolean;
}

const USAGE =
  "usage: lessons:promote --scorecard <path> [--image-digest sha256:...] [--certified-by <email>] [--tutor <slug>] [--dry-run]";

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--scorecard") args.scorecard = argv[++i]!;
    else if (a === "--image-digest") args.imageDigest = argv[++i]!;
    else if (a === "--certified-by") args.certifiedBy = argv[++i]!;
    else if (a === "--tutor") args.tutor = argv[++i]!;
    else if (a === "--dry-run") args.dryRun = true;
    else throw new Error(`unknown argument "${a}". ${USAGE}`);
  }
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!args.scorecard) {
    console.error(`refusing: --scorecard is required. ${USAGE}`);
    process.exit(1);
  }
  let card: unknown;
  try {
    card = JSON.parse(readFileSync(args.scorecard, "utf8"));
  } catch (err) {
    console.error(`refusing: scorecard at ${args.scorecard} unreadable/invalid JSON: ${(err as Error).message}`);
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error("refusing: DATABASE_URL must be set — promotion flips generated_lesson_scripts rows");
    process.exit(1);
  }

  const db = createDb(process.env.DATABASE_URL);
  let result: PromotionResult;
  try {
    result = await runPromotion(db, card, {
      imageDigest: args.imageDigest ?? process.env[IMAGE_DIGEST_ENV],
      certifiedBy: args.certifiedBy,
      ...(args.tutor ? { tutor: args.tutor } : {}),
      dryRun: args.dryRun,
    });
  } finally {
    await closeDb(db);
  }

  if (!result.ok) {
    console.error(JSON.stringify({ refused: "lesson_promotion_refused", errors: result.errors }, null, 2));
    process.exit(1);
  }
  console.log(
    JSON.stringify(
      {
        promoted: result.promoted,
        scorecardSha256: result.scorecardSha256,
        imageDigest: result.imageDigest,
        dryRun: result.dryRun,
        note:
          "the scorecard certifies the generator (model + prompt version + image digest), not individual graph " +
          "cells — per-cell gate evidence stays on each row's quality_log",
      },
      null,
      2,
    ),
  );
  process.exit(result.dryRun || result.promoted > 0 ? 0 : 2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
