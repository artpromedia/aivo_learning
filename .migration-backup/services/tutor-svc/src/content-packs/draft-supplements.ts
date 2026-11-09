/**
 * Draft content supplements — agent-authored activities that are PENDING
 * HUMAN REVIEW, layered on top of a sealed, reviewed content pack.
 *
 * Why a separate mechanism: every starter/seed pack is sealed in source with
 * `sealAuthoredPack(...)`, which recomputes the review digest at build time.
 * Adding an activity INSIDE a sealed pack would therefore silently carry the
 * curriculum board's review attestation for content no human reviewed. Draft
 * supplements never touch the sealed pack:
 *
 *   - a supplement names the exact `packId` + `packVersion` it extends and is
 *     applied ONLY to that version (a re-sealed pack drops its drafts until
 *     they are re-targeted and re-reviewed);
 *   - the merged pack keeps the base pack's id, version and ORIGINAL review
 *     block — that attestation still covers only the reviewed base content;
 *   - the supplement is pinned by its own digest (`supplementDigest`), and a
 *     learning plan that cites any draft activity records that digest in
 *     `provenance.contentPackRefs[].draftSupplement` (status
 *     `draft_pending_review`), so a replay re-applies exactly this draft
 *     content or refuses (`resolvePinnedDraftSupplement`);
 *   - serving is env-gated by `AIVO_DRAFT_TUTOR_CONTENT` (allow | deny); when
 *     unset, production denies and every other environment allows — the same
 *     shape as learning-svc's draft explanation policy.
 *
 * Promotion path: once Curriculum Review approves a supplement, its
 * activities move into the sealed pack source (new pack version, new review
 * block) and the supplement is deleted. Nothing here is ever reported as
 * reviewed coverage.
 */
import { createHash } from "node:crypto";
import { canonicalJson, type Activity, type ContentPack } from "@aivo/content-pack/authoring";
import type { TutorPlanDraftSupplementRef } from "@aivo/aivo-intelligence-contracts";
import { ATLAS_DRAFT_SUPPLEMENTS } from "./drafts/atlas.draft.js";
import { CADENCE_DRAFT_SUPPLEMENTS } from "./drafts/cadence.draft.js";
import { CHRONO_DRAFT_SUPPLEMENTS } from "./drafts/chrono.draft.js";
import { COMPASS_DRAFT_SUPPLEMENTS } from "./drafts/compass.draft.js";
import { ECHO_DRAFT_SUPPLEMENTS } from "./drafts/echo.draft.js";
import { FORGE_DRAFT_SUPPLEMENTS } from "./drafts/forge.draft.js";
import { HARMONY_DRAFT_SUPPLEMENTS } from "./drafts/harmony.draft.js";
import { LINGUA_DRAFT_SUPPLEMENTS } from "./drafts/lingua.draft.js";
import { MUSE_DRAFT_SUPPLEMENTS } from "./drafts/muse.draft.js";
import { NOVA_DRAFT_SUPPLEMENTS } from "./drafts/nova.draft.js";
import { PIXEL_DRAFT_SUPPLEMENTS } from "./drafts/pixel.draft.js";
import { SAGE_DRAFT_SUPPLEMENTS } from "./drafts/sage.draft.js";
import { SPARK_DRAFT_SUPPLEMENTS } from "./drafts/spark.draft.js";
import { VIGOR_DRAFT_SUPPLEMENTS } from "./drafts/vigor.draft.js";

/** Env var that decides whether draft (pending-review) tutor content is served. */
export const DRAFT_TUTOR_CONTENT_ENV = "AIVO_DRAFT_TUTOR_CONTENT";

/** Every supplement activity id carries this prefix, so it can never collide
 *  with (or be mistaken for) a reviewed base-pack activity. */
export const DRAFT_ACTIVITY_ID_PREFIX = "draft-";

export const DRAFT_SUPPLEMENT_STATUS = "draft_pending_review" as const;

/** Agent-authored activities for ONE exact pack version, pending human review. */
export interface DraftPackSupplement {
  packId: string;
  packVersion: string;
  status: "draft_pending_review";
  authoredBy: "agent";
  /** Why these activities exist (which objective loops they close). */
  rationale: string;
  activities: Activity[];
}

/** What a merged pack / a plan records about the draft content it carries. */
export type DraftSupplementProvenance = TutorPlanDraftSupplementRef;

type EnvSource = Record<string, string | undefined>;

export type DraftTutorContentReason = "draft_allowed" | "draft_denied" | "draft_policy_invalid";

export interface DraftTutorContentDecision {
  serve: boolean;
  reason: DraftTutorContentReason;
}

/**
 * Serving policy for draft tutor content. `allow` / `deny` are explicit;
 * any other non-empty value is a misconfiguration and denies
 * (`draft_policy_invalid`); unset denies in production and allows elsewhere.
 */
export function draftTutorContentDecision(env: EnvSource = process.env): DraftTutorContentDecision {
  const raw = String(env[DRAFT_TUTOR_CONTENT_ENV] ?? "").trim().toLowerCase();
  if (raw === "allow") return { serve: true, reason: "draft_allowed" };
  if (raw === "deny") return { serve: false, reason: "draft_denied" };
  if (raw !== "") return { serve: false, reason: "draft_policy_invalid" };
  return env.NODE_ENV === "production"
    ? { serve: false, reason: "draft_denied" }
    : { serve: true, reason: "draft_allowed" };
}

const digestCache = new WeakMap<DraftPackSupplement, string>();

/** `sha256:<hex>` over the canonical (key-sorted) JSON of the whole supplement. */
export function supplementDigest(supplement: DraftPackSupplement): string {
  const cached = digestCache.get(supplement);
  if (cached) return cached;
  const digest = `sha256:${createHash("sha256").update(canonicalJson(supplement)).digest("hex")}`;
  digestCache.set(supplement, digest);
  return digest;
}

/** Every draft supplement, across all tutors. */
export const DRAFT_PACK_SUPPLEMENTS: readonly DraftPackSupplement[] = [
  ...NOVA_DRAFT_SUPPLEMENTS,
  ...SAGE_DRAFT_SUPPLEMENTS,
  ...SPARK_DRAFT_SUPPLEMENTS,
  ...CHRONO_DRAFT_SUPPLEMENTS,
  ...PIXEL_DRAFT_SUPPLEMENTS,
  ...ECHO_DRAFT_SUPPLEMENTS,
  ...HARMONY_DRAFT_SUPPLEMENTS,
  ...ATLAS_DRAFT_SUPPLEMENTS,
  ...CADENCE_DRAFT_SUPPLEMENTS,
  ...VIGOR_DRAFT_SUPPLEMENTS,
  ...LINGUA_DRAFT_SUPPLEMENTS,
  ...FORGE_DRAFT_SUPPLEMENTS,
  ...COMPASS_DRAFT_SUPPLEMENTS,
  ...MUSE_DRAFT_SUPPLEMENTS,
];

/** The supplement for EXACTLY this pack id + version, if any. */
export function findDraftSupplement(
  packId: string,
  packVersion: string,
  supplements: readonly DraftPackSupplement[] = DRAFT_PACK_SUPPLEMENTS,
): DraftPackSupplement | undefined {
  return supplements.find((s) => s.packId === packId && s.packVersion === packVersion);
}

/**
 * Structural problems that make a supplement unsafe to layer on `pack`
 * (wrong target, unprefixed / duplicate / colliding ids, wrong status).
 * Content-quality validation lives in the test suite (structural validator +
 * the publish floor's per-activity rules on the merged pack).
 */
export function draftSupplementIssues(pack: ContentPack, supplement: DraftPackSupplement): string[] {
  const issues: string[] = [];
  if (supplement.packId !== pack.id || supplement.packVersion !== pack.version) {
    issues.push(`supplement targets ${supplement.packId}@${supplement.packVersion}, not ${pack.id}@${pack.version}`);
  }
  if (supplement.status !== DRAFT_SUPPLEMENT_STATUS) issues.push(`status must be ${DRAFT_SUPPLEMENT_STATUS}`);
  if (supplement.authoredBy !== "agent") issues.push("authoredBy must be agent");
  if (supplement.activities.length === 0) issues.push("supplement has no activities");
  const base = new Set(pack.activities.map((a) => a.id));
  const seen = new Set<string>();
  for (const activity of supplement.activities) {
    if (!activity.id.startsWith(DRAFT_ACTIVITY_ID_PREFIX)) {
      issues.push(`activity "${activity.id}" is missing the "${DRAFT_ACTIVITY_ID_PREFIX}" prefix`);
    }
    if (base.has(activity.id)) issues.push(`activity "${activity.id}" collides with a reviewed base activity`);
    if (seen.has(activity.id)) issues.push(`activity "${activity.id}" appears twice`);
    seen.add(activity.id);
  }
  return issues;
}

export interface DraftSupplementResult {
  pack: ContentPack;
  draft: DraftSupplementProvenance | null;
}

function provenanceOf(supplement: DraftPackSupplement): DraftSupplementProvenance {
  return {
    digest: supplementDigest(supplement),
    activityIds: supplement.activities.map((a) => a.id),
    status: DRAFT_SUPPLEMENT_STATUS,
  };
}

function merge(pack: ContentPack, supplement: DraftPackSupplement): ContentPack {
  // id, version and the ORIGINAL review block are kept on purpose: the
  // review attests the base content only; the draft is identified by its
  // own digest wherever it is cited.
  return { ...pack, activities: [...pack.activities, ...supplement.activities] };
}

/**
 * Layer the draft supplement for this exact pack version on top of it when
 * the policy allows drafts. Returns the base pack untouched (and
 * `draft: null`) when drafts are not served, no supplement targets this
 * version, or the supplement is structurally unsafe for this pack.
 */
export function withDraftSupplements(
  pack: ContentPack,
  decision: Pick<DraftTutorContentDecision, "serve">,
  supplements: readonly DraftPackSupplement[] = DRAFT_PACK_SUPPLEMENTS,
): DraftSupplementResult {
  if (!decision.serve) return { pack, draft: null };
  const supplement = findDraftSupplement(pack.id, pack.version, supplements);
  if (!supplement || draftSupplementIssues(pack, supplement).length > 0) return { pack, draft: null };
  return { pack: merge(pack, supplement), draft: provenanceOf(supplement) };
}

/**
 * Re-apply EXACTLY the supplement a plan pinned. No pin → the reviewed base
 * pack (the plan cited no draft content). A pin re-applies only when drafts
 * are still served AND the current supplement for this pack version has the
 * pinned digest and still carries every pinned activity; otherwise `null`,
 * so the caller takes its explicit recovery path instead of silently
 * dropping or swapping draft content under an old plan.
 */
export function resolvePinnedDraftSupplement(
  pack: ContentPack,
  pinned: DraftSupplementProvenance | undefined,
  decision: Pick<DraftTutorContentDecision, "serve">,
  supplements: readonly DraftPackSupplement[] = DRAFT_PACK_SUPPLEMENTS,
): ContentPack | null {
  if (!pinned) return pack;
  if (!decision.serve || pinned.status !== DRAFT_SUPPLEMENT_STATUS) return null;
  const supplement = findDraftSupplement(pack.id, pack.version, supplements);
  if (!supplement || draftSupplementIssues(pack, supplement).length > 0) return null;
  if (supplementDigest(supplement) !== pinned.digest) return null;
  const ids = new Set(supplement.activities.map((a) => a.id));
  if (!pinned.activityIds.every((id) => ids.has(id))) return null;
  return merge(pack, supplement);
}

/** Draft activity ids among `activityIds` (order kept, de-duplicated). */
export function citedDraftActivityIds(
  activityIds: Iterable<string>,
  draft: DraftSupplementProvenance | null | undefined,
): string[] {
  if (!draft) return [];
  const drafts = new Set(draft.activityIds);
  const out: string[] = [];
  for (const id of activityIds) if (drafts.has(id) && !out.includes(id)) out.push(id);
  return out;
}
