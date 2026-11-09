import { z } from "zod";

const text = z.string().min(1);
const at = z.string().datetime({ offset: true });
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const count = z.number().int().nonnegative();
const blocked = z
  .object({ state: z.literal("blocked"), reason: text })
  .strict();
const summary = z
  .object({
    total: count,
    covered_exact: count,
    covered_band_group: count,
    starter_only: count,
    unresolvable: count,
  })
  .strict();
const sectionNames = [
  "integration",
  "migrations",
  "corpus",
  "certification",
  "coverage",
] as const;
const sections = z
  .object({
    integration: z.union([
      blocked,
      z
        .object({
          state: z.literal("evidence"),
          sha: z.string().regex(/^[0-9a-f]{40}$/),
          dirtyWorkingTree: z.boolean(),
        })
        .strict(),
    ]),
    migrations: z.union([
      blocked,
      z
        .object({
          state: z.literal("evidence"),
          latestTag: text,
          journalCount: count,
          latestDownMigrationPresent: z.boolean(),
        })
        .strict(),
    ]),
    corpus: z.union([
      blocked,
      z
        .object({
          state: z.literal("evidence"),
          corpusSha256: sha256,
          scenarioSha256: sha256,
          orchestratorSha256: sha256,
          promptVersions: z.record(text),
          evalTutors: z.array(text),
          passThreshold: z.number().finite(),
        })
        .strict(),
    ]),
    certification: z.union([
      blocked,
      z
        .object({
          state: z.literal("evidence"),
          executionMode: z.literal("post-image-http"),
          servedModel: text.nullable(),
          imageDigest: text.nullable(),
          corpusSha256: sha256.nullable(),
          verdict: z.union([z.string(), z.boolean(), z.null()]),
        })
        .strict(),
    ]),
    coverage: z.union([
      blocked.extend({ summary: summary.optional() }).strict(),
      z
        .object({
          state: z.literal("evidence"),
          generatedAt: at.optional(),
          summary,
          openGapCells: count,
        })
        .strict(),
    ]),
  })
  .strict();

export const releaseManifestSchema = z
  .object({
    schema: z.literal("aivo.release-evidence-manifest/v1"),
    generatedAt: at,
    sections,
    blockers: z.array(
      z.object({ section: z.enum(sectionNames), reason: text }).strict(),
    ),
    verdict: z.enum(["blocked", "evidence_complete"]),
  })
  .strict()
  .superRefine((manifest, ctx) => {
    const expected = sectionNames.flatMap((section) => {
      const value = manifest.sections[section];
      return value.state === "blocked"
        ? [{ section, reason: value.reason }]
        : [];
    });
    const coverage = manifest.sections.coverage;
    if (coverage.summary) {
      const value = coverage.summary;
      if (
        value.total !==
        value.covered_exact +
          value.covered_band_group +
          value.starter_only +
          value.unresolvable
      )
        ctx.addIssue({ code: "custom", message: "coverage_summary_mismatch" });
    }
    if (coverage.state === "evidence") {
      if (
        coverage.openGapCells !==
        coverage.summary.unresolvable + coverage.summary.starter_only
      )
        ctx.addIssue({ code: "custom", message: "coverage_gap_mismatch" });
      if (coverage.openGapCells > 0)
        expected.push({
          section: "coverage",
          reason: `${coverage.openGapCells} promised cells lack objective coverage`,
        });
    }
    if (
      JSON.stringify(expected) !==
      JSON.stringify(
        manifest.blockers.map(({ section, reason }) => ({ section, reason })),
      )
    )
      ctx.addIssue({ code: "custom", message: "blockers_mismatch" });
    if (
      manifest.verdict !== (expected.length ? "blocked" : "evidence_complete")
    )
      ctx.addIssue({ code: "custom", message: "verdict_mismatch" });
    const { corpus, certification } = manifest.sections;
    if (
      corpus.state === "evidence" &&
      certification.state === "evidence" &&
      certification.corpusSha256 !== null &&
      certification.corpusSha256 !== corpus.corpusSha256
    )
      ctx.addIssue({ code: "custom", message: "corpus_digest_mismatch" });
  });
export type ReleaseManifest = z.infer<typeof releaseManifestSchema>;
export const RELEASE_MANIFEST_COMMAND =
  "pnpm release:evidence-manifest --scorecard <sealed-scorecard.json> --coverage <coverage-matrix.json> --out <manifest.json>";
export const MAX_MANIFEST_BYTES = 1024 * 1024;
export async function readReleaseManifestFile(
  file: Pick<File, "size" | "text">,
): Promise<ReleaseManifest> {
  if (file.size > MAX_MANIFEST_BYTES) throw new Error("manifest_too_large");
  return releaseManifestSchema.parse(JSON.parse(await file.text()));
}
