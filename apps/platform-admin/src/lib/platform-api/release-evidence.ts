import { z } from "zod";
const at = z.string().datetime({ offset: true });
const identity = z.string().min(1);
const digests = z.record(identity, identity);
export const releaseKinds = [
  "certification",
  "reviewed_coverage",
  "browser_device",
  "external_decision",
] as const;
export const releaseCandidatesSchema = z
  .object({
    contract: z.literal("release-candidates/v1"),
    candidates: z.array(
      z.object({ id: identity, gitSha: identity, createdAt: at, digests }),
    ),
    asOf: at,
  })
  .superRefine((value, ctx) => {
    if (
      new Set(value.candidates.map((item) => item.id)).size !==
      value.candidates.length
    )
      ctx.addIssue({ code: "custom", message: "duplicate_candidates" });
  });
export const releaseBlockersSchema = z
  .object({
    contract: z.literal("release-blockers/v1"),
    candidateId: identity,
    gitSha: identity,
    digests: digests.optional(),
    stages: z.array(
      z.object({
        stage: z.enum(["staging", "production"]),
        decision: z.enum(["blocked", "ready", "unknown"]),
        blockers: z.array(
          z.object({
            id: identity,
            kind: z.enum(releaseKinds),
            status: z.enum(["blocked", "satisfied", "stale", "unknown"]),
            candidateId: identity,
            digests: digests.optional(),
            source: z.object({
              system: identity,
              ref: identity,
              url: z.string().url().nullable(),
            }),
            scope: identity,
            observedAt: at,
            expiresAt: at.nullable(),
            owner: z.string().nullable(),
            detail: z.string(),
          }),
        ),
      }),
    ),
    asOf: at,
  })
  .superRefine((value, ctx) => {
    if (
      new Set(value.stages.map((stage) => stage.stage)).size !==
      value.stages.length
    )
      ctx.addIssue({ code: "custom", message: "duplicate_stages" });
  });
export type ReleaseCandidates = z.infer<typeof releaseCandidatesSchema>;
export type ReleaseCandidate = ReleaseCandidates["candidates"][number];
export type ReleaseBlockers = z.infer<typeof releaseBlockersSchema>;
const digestMatch = (
  expected: Record<string, string>,
  actual?: Record<string, string>,
) =>
  actual === undefined ||
  (Object.keys(expected).length === Object.keys(actual).length &&
    Object.entries(expected).every(([key, value]) => actual[key] === value));
export function releaseStage(
  candidate: ReleaseCandidate,
  evidence: ReleaseBlockers,
  stage: "staging" | "production",
  readAt: string,
) {
  const row = evidence.stages.find((value) => value.stage === stage);
  const now = Date.parse(readAt);
  const envelopeMatches =
    evidence.candidateId === candidate.id &&
    evidence.gitSha === candidate.gitSha &&
    digestMatch(candidate.digests, evidence.digests);
  const validTime =
    Number.isFinite(now) &&
    Date.parse(evidence.asOf) <= now &&
    Date.parse(candidate.createdAt) <= now;
  const blockers = (row?.blockers ?? []).map((blocker) => ({
    ...blocker,
    assessment:
      !envelopeMatches ||
      blocker.candidateId !== candidate.id ||
      !digestMatch(candidate.digests, blocker.digests)
        ? "candidateMismatch"
        : blocker.status === "stale" ||
            (blocker.expiresAt !== null && Date.parse(blocker.expiresAt) <= now)
          ? "stale"
          : !validTime ||
              Date.parse(blocker.observedAt) > now ||
              Date.parse(blocker.observedAt) < Date.parse(candidate.createdAt)
            ? "unknown"
            : blocker.status,
  }));
  const missing = releaseKinds.filter(
    (kind) =>
      !blockers.some(
        (item) => item.kind === kind && item.assessment !== "candidateMismatch",
      ),
  );
  const ready =
    validTime &&
    envelopeMatches &&
    row?.decision === "ready" &&
    missing.length === 0 &&
    blockers.every((blocker) => blocker.assessment === "satisfied");
  return {
    state: ready
      ? "ready"
      : row?.decision === "blocked" ||
          blockers.some((blocker) => blocker.assessment === "blocked")
        ? "blocked"
        : "unknown",
    blockers,
    missing,
  };
}
