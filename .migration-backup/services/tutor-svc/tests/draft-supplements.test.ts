/**
 * Draft (pending human review) content supplements.
 *
 * Proves the honesty contract, not just that the files exist:
 *   - every supplement is structurally valid and clears the publish floor's
 *     per-activity rules on the merged pack — the ONLY floor findings left
 *     are the review chain and unreviewed skills, which is exactly what
 *     "draft pending review" means;
 *   - the sealed packs are untouched and the merged pack keeps the base
 *     review block (it attests only the base content);
 *   - the serving policy (AIVO_DRAFT_TUTOR_CONTENT) defaults to deny in
 *     production and treats a misconfiguration as deny;
 *   - supplements apply only to the exact pack version they target;
 *   - a pinned plan re-applies exactly its pinned supplement, or nothing.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeContentDigest,
  getSeededPack,
  validateAuthoredPackFloor,
  validateContentPack,
  type ContentPack,
} from "@aivo/content-pack";
import { SEED_GRAPHS } from "@aivo/skill-graphs";
import { getStarterContentPack, STARTER_CONTENT_PACKS } from "../src/content-packs/index.js";
import {
  DRAFT_ACTIVITY_ID_PREFIX,
  DRAFT_PACK_SUPPLEMENTS,
  DRAFT_TUTOR_CONTENT_ENV,
  draftSupplementIssues,
  draftTutorContentDecision,
  findDraftSupplement,
  resolvePinnedDraftSupplement,
  supplementDigest,
  withDraftSupplements,
  type DraftPackSupplement,
} from "../src/content-packs/draft-supplements.js";
import { resolvePinnedContentPack, resolvePlanContentPacks } from "../src/routes/learningPlan.js";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { composeLearningPlan } from "../src/agent/planner.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { getTutorDefinition, listTutorDefinitions } from "../src/modes/registry.js";

/** Floor findings that ARE the definition of draft content. */
const DRAFT_ONLY_FLOOR_CODES = new Set([
  "review_digest_mismatch",
  "unreviewed_skill",
  "missing_review",
  "incomplete_review",
  "review_version_mismatch",
]);
const NOW = () => new Date("2026-10-19T12:00:00Z");

function basePackFor(supplement: DraftPackSupplement): ContentPack | undefined {
  const seeded = getSeededPack(supplement.packId);
  if (seeded) return seeded;
  return Object.values(STARTER_CONTENT_PACKS).find((p) => p.id === supplement.packId);
}

function tutorForPack(packId: string): string {
  for (const [key, def] of listTutorDefinitions()) {
    if ((def.defaultContentPackRefs ?? []).includes(packId)) return key;
    if (getStarterContentPack(key)?.id === packId) return key;
  }
  throw new Error(`no tutor serves ${packId}`);
}

describe("draft supplements — content validity", () => {
  it("every supplement targets an existing pack at its exact version", () => {
    assert.ok(DRAFT_PACK_SUPPLEMENTS.length > 0);
    const targets = new Set<string>();
    for (const s of DRAFT_PACK_SUPPLEMENTS) {
      const base = basePackFor(s);
      assert.ok(base, `supplement targets unknown pack ${s.packId}`);
      assert.equal(base!.version, s.packVersion, `${s.packId}: supplement version ${s.packVersion} ≠ pack ${base!.version}`);
      assert.equal(s.status, "draft_pending_review");
      assert.equal(s.authoredBy, "agent");
      assert.ok(s.rationale.trim().length > 0);
      const key = `${s.packId}@${s.packVersion}`;
      assert.ok(!targets.has(key), `two supplements target ${key}`);
      targets.add(key);
    }
  });

  it("activity ids are draft-prefixed, unique, and never collide with reviewed ids", () => {
    const seen = new Set<string>();
    for (const s of DRAFT_PACK_SUPPLEMENTS) {
      assert.deepEqual(draftSupplementIssues(basePackFor(s)!, s), [], `${s.packId}`);
      for (const a of s.activities) {
        assert.ok(a.id.startsWith(DRAFT_ACTIVITY_ID_PREFIX), a.id);
        assert.ok(!seen.has(a.id), `duplicate draft id ${a.id}`);
        seen.add(a.id);
      }
    }
  });

  it("the merged pack passes validateContentPack and every per-activity publish-floor rule", () => {
    for (const s of DRAFT_PACK_SUPPLEMENTS) {
      const { pack, draft } = withDraftSupplements(basePackFor(s)!, { serve: true });
      assert.ok(draft, `${s.packId}: supplement did not apply`);
      assert.deepEqual(validateContentPack(pack), [], `${s.packId}: structural issues`);
      const floor = validateAuthoredPackFloor(pack, { now: NOW() }).filter((i) => !DRAFT_ONLY_FLOOR_CODES.has(i.code));
      assert.deepEqual(floor, [], `${s.packId}: floor issues beyond the review chain:\n${JSON.stringify(floor, null, 2)}`);
    }
  });

  it("every draft activity declares phase + levels, authors its low-communication variants, and teaches a graph skill", () => {
    const skillIds = new Map(SEED_GRAPHS.map((g) => [g.id, new Set(g.skills.map((x) => x.id))]));
    for (const s of DRAFT_PACK_SUPPLEMENTS) {
      const base = basePackFor(s)!;
      const def = getTutorDefinition(tutorForPack(s.packId))!;
      const packSkills = new Set(base.skillGraphRefs.flatMap((ref) => [...(skillIds.get(ref) ?? [])]));
      const tutorSkills = new Set(def.skillGraphRefs.flatMap((ref) => [...(skillIds.get(ref) ?? [])]));
      for (const a of s.activities) {
        assert.ok(a.phase, `${a.id} has no phase`);
        const lv = a.adaptations?.functioningLevels ?? [];
        assert.ok(lv.length > 0, `${a.id} declares no functioning levels`);
        for (const level of lv) assert.ok(def.functioningLevels.includes(level), `${a.id} claims ${level}, which ${def.id} does not declare`);
        for (const level of ["LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const) {
          if (!lv.includes(level)) continue;
          const v = a.adaptations?.variants?.[level];
          assert.ok(v && v.prompt.trim() && v.supports.length > 0, `${a.id} lacks an authored ${level} variant`);
          if (level !== "LOW_VERBAL") assert.ok(!["verbal", "single_word", "text"].includes(v!.responseMode), `${a.id} ${level} variant is verbal`);
        }
        if (a.phase === "summative" || a.freeForm === true || a.type === "draw") assert.ok(a.rubric, `${a.id} needs a rubric`);
        assert.ok(packSkills.has(a.skillId), `${a.id}: ${a.skillId} is not in ${base.id}'s skill graphs`);
        assert.ok(tutorSkills.has(a.skillId), `${a.id}: ${a.skillId} is not in ${def.id}'s skill graphs`);
      }
    }
  });

  it("carries no scaffold or placeholder wording", () => {
    const banned = /\b(todo|tbd|lorem|placeholder|sample|demo|dummy|fake)\b/i;
    for (const s of DRAFT_PACK_SUPPLEMENTS) {
      const text = JSON.stringify(s);
      assert.ok(!banned.test(text), `${s.packId}: banned wording ${text.match(banned)?.[0]}`);
    }
  });

  it("leaves every sealed pack untouched and keeps the base review on the merged pack", () => {
    for (const s of DRAFT_PACK_SUPPLEMENTS) {
      const base = basePackFor(s)!;
      assert.equal(base.review!.contentDigest, computeContentDigest(base), `${s.packId} base digest drifted`);
      const { pack } = withDraftSupplements(base, { serve: true });
      assert.equal(pack.id, base.id);
      assert.equal(pack.version, base.version);
      assert.strictEqual(pack.review, base.review, "the base attestation is carried, never recomputed");
      assert.notEqual(computeContentDigest(pack), pack.review!.contentDigest, "the review must NOT attest the draft content");
      assert.equal(pack.activities.length, base.activities.length + s.activities.length);
      assert.ok(!base.activities.some((a) => a.id.startsWith(DRAFT_ACTIVITY_ID_PREFIX)));
    }
  });
});

describe("draft supplements — serving policy (AIVO_DRAFT_TUTOR_CONTENT)", () => {
  it("denies by default in production and allows by default elsewhere", () => {
    assert.deepEqual(draftTutorContentDecision({ NODE_ENV: "production" }), { serve: false, reason: "draft_denied" });
    assert.deepEqual(draftTutorContentDecision({}), { serve: true, reason: "draft_allowed" });
    assert.deepEqual(draftTutorContentDecision({ NODE_ENV: "development" }), { serve: true, reason: "draft_allowed" });
  });

  it("honours explicit allow / deny (case- and whitespace-insensitive)", () => {
    assert.deepEqual(
      draftTutorContentDecision({ NODE_ENV: "production", [DRAFT_TUTOR_CONTENT_ENV]: " Allow " }),
      { serve: true, reason: "draft_allowed" },
    );
    assert.deepEqual(draftTutorContentDecision({ [DRAFT_TUTOR_CONTENT_ENV]: "deny" }), { serve: false, reason: "draft_denied" });
  });

  it("treats any other value as a misconfiguration and denies", () => {
    for (const value of ["yes", "true", "1", "allow-all"]) {
      assert.deepEqual(
        draftTutorContentDecision({ [DRAFT_TUTOR_CONTENT_ENV]: value }),
        { serve: false, reason: "draft_policy_invalid" },
        value,
      );
    }
  });
});

describe("withDraftSupplements", () => {
  const supplement = findDraftSupplement("chrono-history-k2-starter", "2.0.0")!;
  const base = getStarterContentPack("chrono")!;

  it("is a no-op when drafts are not served", () => {
    const res = withDraftSupplements(base, { serve: false });
    assert.strictEqual(res.pack, base);
    assert.equal(res.draft, null);
  });

  it("is a no-op when the pack version does not match the supplement", () => {
    const bumped = { ...base, version: "2.0.1" };
    const res = withDraftSupplements(bumped, { serve: true });
    assert.strictEqual(res.pack, bumped);
    assert.equal(res.draft, null);
    const retargeted = { ...supplement, packVersion: "9.9.9" };
    const res2 = withDraftSupplements(base, { serve: true }, [retargeted]);
    assert.strictEqual(res2.pack, base);
    assert.equal(res2.draft, null);
  });

  it("refuses a supplement whose ids collide with reviewed activities", () => {
    const colliding: DraftPackSupplement = {
      ...supplement,
      activities: [{ ...supplement.activities[0]!, id: base.activities[0]!.id }],
    };
    const res = withDraftSupplements(base, { serve: true }, [colliding]);
    assert.strictEqual(res.pack, base);
    assert.equal(res.draft, null);
  });

  it("appends the activities and reports the supplement digest", () => {
    const res = withDraftSupplements(base, { serve: true });
    assert.ok(res.draft);
    assert.equal(res.draft!.status, "draft_pending_review");
    assert.equal(res.draft!.digest, supplementDigest(supplement));
    assert.match(res.draft!.digest, /^sha256:[0-9a-f]{64}$/);
    assert.deepEqual(res.draft!.activityIds, supplement.activities.map((a) => a.id));
    assert.deepEqual(res.pack.activities.slice(base.activities.length), supplement.activities);
  });

  it("supplementDigest is canonical (key order) and content-sensitive", () => {
    const reordered = JSON.parse(JSON.stringify(supplement)) as DraftPackSupplement;
    const flipped = Object.fromEntries(Object.entries(reordered).reverse()) as unknown as DraftPackSupplement;
    assert.equal(supplementDigest(flipped), supplementDigest(supplement));
    const edited = { ...reordered, rationale: `${reordered.rationale} (edited)` };
    assert.notEqual(supplementDigest(edited), supplementDigest(supplement));
  });
});

describe("pinned-plan re-resolution", () => {
  const ALLOW = { [DRAFT_TUTOR_CONTENT_ENV]: "allow" };
  const DENY = { [DRAFT_TUTOR_CONTENT_ENV]: "deny" };

  function chronoDraftPlan() {
    const def = getTutorDefinition("chrono")!;
    const candidates = resolvePlanContentPacks("chrono", undefined, "K", ALLOW);
    const starter = candidates.find((c) => c.source === "starter")!;
    assert.ok(starter.draft, "drafts layered when allowed");
    const state = buildAdaptiveStateV2({
      brainContext: { grade_band: "K", functioning_level_profile: { level: "STANDARD" } },
      functioningLevel: "STANDARD",
      def,
      aiPersonalizationConsent: false,
      now: NOW,
    });
    return composeLearningPlan({
      tutorKey: "chrono",
      def,
      pedagogyPack: getPedagogyPack("chrono")!,
      contentPack: starter.pack,
      adaptiveState: state,
      tenantId: "t",
      learnerId: "l",
      tutorProfileVersion: "1.0.0",
      objectiveSkillIds: ["c3.k2.D2.Civ.1"],
      draftSupplement: starter.draft,
      now: NOW,
    });
  }

  it("resolvePlanContentPacks layers drafts only when the policy allows", () => {
    const allowed = resolvePlanContentPacks("chrono", undefined, "K", ALLOW);
    const denied = resolvePlanContentPacks("chrono", undefined, "K", DENY);
    assert.ok(allowed.some((c) => c.draft));
    assert.ok(denied.every((c) => c.draft === null));
    assert.ok(denied.every((c) => !c.pack.activities.some((a) => a.id.startsWith(DRAFT_ACTIVITY_ID_PREFIX))));
  });

  it("re-applies exactly the pinned supplement when the digest matches and drafts are still allowed", () => {
    const plan = chronoDraftPlan();
    const ref = plan.provenance.contentPackRefs[0]!;
    assert.ok(ref.draftSupplement, "a plan citing draft activities pins the supplement");
    const pack = resolvePinnedContentPack("chrono", ref, ALLOW);
    assert.ok(pack);
    for (const id of ref.draftSupplement!.activityIds) assert.ok(pack!.activities.some((a) => a.id === id), id);
    for (const segment of plan.segments) {
      for (const id of segment.activityRefs) assert.ok(pack!.activities.some((a) => a.id === id), `${id} resolves`);
    }
  });

  it("returns null (explicit recovery) when the pinned digest no longer matches", () => {
    const plan = chronoDraftPlan();
    const ref = structuredClone(plan.provenance.contentPackRefs[0]!);
    ref.draftSupplement!.digest = `sha256:${"0".repeat(64)}`;
    assert.equal(resolvePinnedContentPack("chrono", ref, ALLOW), null);
  });

  it("returns null when the policy now denies drafts — never silently drops them", () => {
    const plan = chronoDraftPlan();
    assert.equal(resolvePinnedContentPack("chrono", plan.provenance.contentPackRefs[0], DENY), null);
    assert.equal(resolvePinnedContentPack("chrono", plan.provenance.contentPackRefs[0], { NODE_ENV: "production" }), null);
  });

  it("returns null when a pinned activity is no longer in the supplement", () => {
    const base = getStarterContentPack("chrono")!;
    const supplement = findDraftSupplement(base.id, base.version)!;
    const pinned = { digest: supplementDigest(supplement), activityIds: ["draft-chrono-withdrawn"], status: "draft_pending_review" as const };
    assert.equal(resolvePinnedDraftSupplement(base, pinned, { serve: true }), null);
  });

  it("a pin WITHOUT draft provenance resolves to the reviewed base pack only", () => {
    const base = getStarterContentPack("chrono")!;
    const pack = resolvePinnedContentPack(
      "chrono",
      { packId: base.id, version: base.version, contentDigest: base.review!.contentDigest },
      ALLOW,
    );
    assert.strictEqual(pack, base);
  });
});
