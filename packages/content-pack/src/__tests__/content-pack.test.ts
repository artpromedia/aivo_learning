// NOTE: deep imports (not "../index.js") — the package index loads the seed
// registry, which fails loudly when ANY seed is below the floor. Validator
// unit tests must stay runnable independent of seed-authoring state; the
// registry gate itself is exercised by seeds.test.ts.
import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import {
  FUNCTIONING_LEVELS,
  validateAuthoredPackFloor,
  verifyAssetChecksums,
} from "../validate-floor.js";
import { isContentPackValid, validateContentPack } from "../validate.js";
import {
  canonicalJson,
  computeContentDigest,
  sealAuthoredPack,
  sha256Hex,
  sha256HexPortable,
} from "../digest.js";
import { compareSemver, isSemverGreater, isValidSemver } from "../semver.js";
import type { ContentPack, ContentPackIssue } from "../types.js";

function codes(issues: ContentPackIssue[]): string[] {
  return issues.map((i) => i.code);
}

function basePack(overrides: Partial<ContentPack> = {}): ContentPack {
  return {
    id: "k-math-fall-2026",
    title: "K Math (Fall 2026)",
    version: "1.0.0",
    schemaVersion: 1,
    subject: "math",
    gradeBand: "K",
    skillGraphRefs: ["ccss-math-k"],
    publisher: { name: "AIVO Curriculum Team" },
    license: "CC-BY-4.0",
    publishedAt: "2026-09-01T00:00:00Z",
    assets: [
      { id: "img-apple", kind: "image", src: "https://cdn.example/apple.png", alt: "A red apple" },
    ],
    activities: [
      {
        id: "a1",
        title: "Count the apples",
        skillId: "ccss-math.K.CC.B.5",
        type: "multiple_choice",
        prompt: "How many apples?",
        difficulty: "intro",
        assetRefs: ["img-apple"],
        choices: [
          { id: "c1", label: "2", correct: false },
          { id: "c2", label: "3", correct: true },
          { id: "c3", label: "4", correct: false },
        ],
      },
    ],
    ...overrides,
  };
}

describe("validateContentPack", () => {
  it("accepts a well-formed pack", () => {
    expect(validateContentPack(basePack())).toEqual([]);
    expect(isContentPackValid(basePack())).toBe(true);
  });

  it("rejects a pack with no activities", () => {
    const issues = validateContentPack(basePack({ activities: [] }));
    expect(issues.some((i) => i.code === "empty_pack")).toBe(true);
  });

  it("rejects unsupported schemaVersion", () => {
    const issues = validateContentPack(basePack({ schemaVersion: 2 as 1 }));
    expect(issues.some((i) => i.code === "unsupported_schema_version")).toBe(true);
  });

  it("rejects missing required pack fields", () => {
    const issues = validateContentPack(basePack({ license: "" }));
    expect(
      issues.some((i) => i.code === "missing_required_field" && i.detail.includes("license")),
    ).toBe(true);
  });

  it("rejects duplicate activity ids", () => {
    const pack = basePack({
      activities: [
        ...basePack().activities,
        { ...basePack().activities[0] }, // identical id "a1"
      ],
    });
    expect(validateContentPack(pack).some((i) => i.code === "duplicate_activity_id")).toBe(true);
  });

  it("rejects duplicate asset ids", () => {
    const pack = basePack({
      assets: [
        { id: "img-apple", kind: "image", src: "https://x", alt: "a" },
        { id: "img-apple", kind: "image", src: "https://y", alt: "b" },
      ],
    });
    expect(validateContentPack(pack).some((i) => i.code === "duplicate_asset_id")).toBe(true);
  });

  it("rejects unknown asset references", () => {
    const pack = basePack({
      activities: [{ ...basePack().activities[0], assetRefs: ["does-not-exist"] }],
    });
    expect(validateContentPack(pack).some((i) => i.code === "unknown_asset_ref")).toBe(true);
  });

  it("requires alt text on image assets (WCAG)", () => {
    const pack = basePack({
      assets: [{ id: "img-apple", kind: "image", src: "https://x" }],
    });
    expect(validateContentPack(pack).some((i) => i.code === "missing_asset_alt")).toBe(true);
  });

  it("does not require alt text on audio assets", () => {
    const pack = basePack({
      assets: [{ id: "snd", kind: "audio", src: "https://x.mp3" }],
      activities: [{ ...basePack().activities[0], assetRefs: ["snd"] }],
    });
    expect(validateContentPack(pack).some((i) => i.code === "missing_asset_alt")).toBe(false);
  });

  it("flags multiple_choice with no correct answer", () => {
    const pack = basePack({
      activities: [
        {
          ...basePack().activities[0],
          choices: [
            { id: "c1", label: "2", correct: false },
            { id: "c2", label: "3", correct: false },
          ],
        },
      ],
    });
    expect(validateContentPack(pack).some((i) => i.code === "no_correct_choice")).toBe(true);
  });

  it("flags multiple_choice with multiple correct answers", () => {
    const pack = basePack({
      activities: [
        {
          ...basePack().activities[0],
          choices: [
            { id: "c1", label: "2", correct: true },
            { id: "c2", label: "3", correct: true },
          ],
        },
      ],
    });
    expect(
      validateContentPack(pack).some((i) => i.code === "multiple_correct_in_single_choice"),
    ).toBe(true);
  });

  it("voice activity must define a NON-EMPTY expectedAnswer when assessed", () => {
    const missing = basePack({
      activities: [
        {
          id: "v1",
          title: "Say it",
          skillId: "ccss-math.K.CC.A.1",
          type: "voice",
          prompt: "Say a number you know",
          difficulty: "intro",
        },
      ],
    });
    expect(validateContentPack(missing).some((i) => i.code === "voice_missing_expected")).toBe(
      true,
    );

    // The old "empty string means talking practice" convention is rejected:
    // an assessed voice activity may not ship an empty expected answer.
    const empty = basePack({
      activities: [
        {
          id: "v2",
          title: "Say it",
          skillId: "ccss-math.K.CC.A.1",
          type: "voice",
          prompt: "Say a number you know",
          difficulty: "intro",
          expectedAnswer: "",
        },
      ],
    });
    expect(codes(validateContentPack(empty))).toContain("voice_expected_answer_empty");

    const answered = basePack({
      activities: [
        {
          id: "v3",
          title: "Say it",
          skillId: "ccss-math.K.CC.A.1",
          type: "voice",
          prompt: "Say a number you know",
          difficulty: "intro",
          expectedAnswer: "five|5",
        },
      ],
    });
    expect(validateContentPack(answered)).toEqual([]);
  });

  it("freeForm: true is the explicit escape hatch for non-assessed voice practice", () => {
    const freeForm = basePack({
      activities: [
        {
          id: "v4",
          title: "Tell me about it",
          skillId: "ccss-math.K.CC.A.1",
          type: "voice",
          prompt: "Tell me about your favorite number.",
          difficulty: "intro",
          freeForm: true,
        },
      ],
    });
    const issues = validateContentPack(freeForm);
    expect(codes(issues)).not.toContain("voice_missing_expected");
    expect(codes(issues)).not.toContain("voice_expected_answer_empty");
  });

  it("rejects non-semver pack versions and accepts prerelease semver", () => {
    expect(codes(validateContentPack(basePack({ version: "1.0" })))).toContain("invalid_version");
    expect(codes(validateContentPack(basePack({ version: "v1.0.0" })))).toContain(
      "invalid_version",
    );
    expect(codes(validateContentPack(basePack({ version: "1.0.0.1" })))).toContain(
      "invalid_version",
    );
    expect(validateContentPack(basePack({ version: "1.0.0" }))).toEqual([]);
    expect(validateContentPack(basePack({ version: "2.3.4-rc.1" }))).toEqual([]);
  });

  it("requires a non-empty publisher.name", () => {
    const issues = validateContentPack(basePack({ publisher: { name: "  " } }));
    expect(
      issues.some(
        (i) => i.code === "missing_required_field" && i.detail.includes("publisher.name"),
      ),
    ).toBe(true);
  });

  it("rejects duplicate activity prompts (normalized text compare)", () => {
    const a1 = basePack().activities[0];
    const pack = basePack({
      activities: [
        a1,
        {
          ...a1,
          id: "a2",
          // Same text modulo case/whitespace — still a duplicate.
          prompt: "  how many APPLES?  ",
          choices: [
            { id: "c1", label: "1", correct: false },
            { id: "c2", label: "3", correct: true },
            { id: "c3", label: "5", correct: false },
          ],
        },
      ],
    });
    const issues = validateContentPack(pack);
    expect(codes(issues)).toContain("duplicate_activity_prompt");
    expect(issues.find((i) => i.code === "duplicate_activity_prompt")?.refId).toBe("a2");
  });

  it("rejects the retired authoring-scaffold choice strings", () => {
    const pack = basePack({
      activities: [
        {
          ...basePack().activities[0],
          choices: [
            { id: "c1", label: "Observe, explain, then choose", correct: true },
            { id: "c2", label: "Guess without checking", correct: false },
            { id: "c3", label: "Skip every step", correct: false },
          ],
        },
      ],
    });
    const issues = validateContentPack(pack).filter((i) => i.code === "template_distractors");
    expect(issues).toHaveLength(3); // one per scaffold string
  });

  it("rejects two activities sharing an identical full distractor set", () => {
    const a1 = basePack().activities[0];
    const pack = basePack({
      activities: [
        a1,
        {
          ...a1,
          id: "a2",
          prompt: "How many pears are in the basket?",
          choices: [
            // Same distractors {2, 4} as a1 even though the correct answer moved.
            { id: "c1", label: "4", correct: false },
            { id: "c2", label: "3", correct: true },
            { id: "c3", label: "2", correct: false },
          ],
        },
      ],
    });
    const issues = validateContentPack(pack);
    expect(codes(issues)).toContain("template_distractors");
    expect(issues.find((i) => i.code === "template_distractors")?.refId).toBe("a2");
  });

  it("does not flag drag_drop/match label overlap as template distractors", () => {
    const pack = basePack({
      activities: [
        basePack().activities[0],
        {
          id: "d1",
          title: "Sort shapes",
          skillId: "ccss-math.K.G.B.4",
          type: "drag_drop",
          prompt: "Drag each shape to its bin.",
          difficulty: "core",
          choices: [
            { id: "s", label: "Square", value: "bin-1" },
            { id: "t", label: "Triangle", value: "bin-2" },
          ],
        },
        {
          id: "d2",
          title: "Sort shapes again",
          skillId: "ccss-math.K.G.B.4",
          type: "drag_drop",
          prompt: "Drag each shape to the matching outline.",
          difficulty: "stretch",
          choices: [
            { id: "s", label: "Square", value: "outline-1" },
            { id: "t", label: "Triangle", value: "outline-2" },
          ],
        },
      ],
    });
    expect(codes(validateContentPack(pack))).not.toContain("template_distractors");
  });

  it("requires captions assets for video/audio activities", () => {
    const videoMissingCaptions = basePack({
      assets: [{ id: "vid", kind: "video", src: "https://x/video.mp4", alt: "Video lesson" }],
      activities: [
        {
          id: "video-1",
          title: "Watch this",
          skillId: "ccss-math.K.CC.A.1",
          type: "video",
          prompt: "Watch and answer.",
          difficulty: "intro",
          assetRefs: ["vid"],
        },
      ],
    });
    expect(
      validateContentPack(videoMissingCaptions).some((i) => i.code === "missing_captions_asset"),
    ).toBe(true);

    const audioWithCaptions = basePack({
      assets: [
        { id: "aud", kind: "audio", src: "https://x/audio.mp3" },
        {
          id: "cap-en",
          kind: "captions",
          src: "https://x/audio.en.vtt",
          lang: "en",
          default: true,
        },
      ],
      activities: [
        {
          id: "audio-1",
          title: "Listen",
          skillId: "ccss-math.K.CC.A.1",
          type: "audio",
          prompt: "Listen and follow captions.",
          difficulty: "intro",
          assetRefs: ["aud", "cap-en"],
        },
      ],
    });
    expect(
      validateContentPack(audioWithCaptions).some((i) => i.code === "missing_captions_asset"),
    ).toBe(false);
  });
});

describe("digest + canonical serialization", () => {
  it("sha256Hex matches node:crypto on strings and bytes", () => {
    for (const sample of ["", "abc", "The quick brown fox jumps over the lazy dog", "π≠🍎"]) {
      expect(sha256Hex(sample)).toBe(createHash("sha256").update(sample, "utf8").digest("hex"));
    }
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252]);
    expect(sha256Hex(bytes)).toBe(createHash("sha256").update(bytes).digest("hex"));
    // A >64-byte input exercises multi-block hashing.
    const long = "x".repeat(1000);
    expect(sha256Hex(long)).toBe(createHash("sha256").update(long).digest("hex"));
  });

  it("the dependency-free port matches node:crypto on strings and bytes", () => {
    for (const sample of ["", "abc", "The quick brown fox jumps over the lazy dog", "π≠🍎"]) {
      expect(sha256HexPortable(sample)).toBe(createHash("sha256").update(sample, "utf8").digest("hex"));
    }
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252]);
    expect(sha256HexPortable(bytes)).toBe(createHash("sha256").update(bytes).digest("hex"));
    // A >64-byte input exercises multi-block hashing.
    const long = "x".repeat(1000);
    expect(sha256HexPortable(long)).toBe(createHash("sha256").update(long).digest("hex"));
  });

  it("sha256Hex and the port agree on a lone surrogate and on an empty input", () => {
    for (const sample of ["", "\ud800", "a\udc00b"]) expect(sha256Hex(sample)).toBe(sha256HexPortable(sample));
  });

  it("canonicalJson is key-order independent and drops undefined entries", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
      canonicalJson({ a: { c: 3, d: 2 }, b: 1 }),
    );
    expect(canonicalJson({ a: 1, gone: undefined })).toBe(canonicalJson({ a: 1 }));
    expect(canonicalJson([1, "two", null])).toBe('[1,"two",null]');
  });

  it("computeContentDigest ignores the review block and key order, but not content", () => {
    const pack = basePack();
    const digest = computeContentDigest(pack);
    const reviewed: ContentPack = {
      ...pack,
      review: {
        reviewerId: "r",
        reviewerName: "R",
        reviewedAt: "2026-01-01T00:00:00Z",
        packVersion: pack.version,
        standards: ["s"],
        releaseNotes: "n",
        contentDigest: digest,
      },
    };
    expect(computeContentDigest(reviewed)).toBe(digest);

    const edited = { ...pack, title: "K Math (Fall 2026) v2" };
    expect(computeContentDigest(edited)).not.toBe(digest);
  });
});

describe("semver helpers", () => {
  it("validates strict x.y.z with optional prerelease", () => {
    for (const good of ["0.0.1", "1.2.3", "10.20.30", "1.0.0-rc.1", "2.0.0-alpha"]) {
      expect(isValidSemver(good), good).toBe(true);
    }
    for (const bad of ["1.0", "1", "v1.0.0", "1.0.0+build", "01.0.0", "1.0.0-", ""]) {
      expect(isValidSemver(bad), bad).toBe(false);
    }
  });

  it("orders versions correctly (prerelease below release)", () => {
    expect(isSemverGreater("1.0.1", "1.0.0")).toBe(true);
    expect(isSemverGreater("1.1.0", "1.0.9")).toBe(true);
    expect(isSemverGreater("2.0.0", "1.99.99")).toBe(true);
    expect(isSemverGreater("1.0.0", "1.0.0")).toBe(false);
    expect(isSemverGreater("1.0.0-rc.1", "1.0.0")).toBe(false);
    expect(isSemverGreater("1.0.0", "1.0.0-rc.1")).toBe(true);
    expect(compareSemver("1.0.0-rc.2", "1.0.0-rc.1")).toBeGreaterThan(0);
  });
});

// ─────────────────────────── publish floor ───────────────────────────

import { mathKFall2026 } from "../seeds/math-k-fall-2026.js";
import {
  INSTRUCTIONAL_PHASES,
  MIN_ACTIVITIES_PER_LEVEL,
  MIN_ACTIVITIES_WITH_ASSETS,
  MIN_ASSETS,
  MIN_DISTINCT_MODALITIES,
  PHASE_MINIMUMS,
  isProductionIdentity,
} from "../validate-floor.js";

const INLINE_SVG = "<svg xmlns='http://www.w3.org/2000/svg'><rect width='1' height='1'/></svg>";

/**
 * A small sealed fixture for NEGATIVE floor tests. It is intentionally far
 * below the production-authoring floor (two activities, one asset, no
 * phases) — tests assert the presence of specific issue codes, never that
 * this fixture passes. The fully-compliant reference is `mathKFall2026`.
 */
function floorDraft(overrides: Partial<ContentPack> = {}): Omit<ContentPack, "review"> {
  return {
    id: "floor-math-k",
    title: "Floor Fixture — Math K",
    version: "1.0.0",
    schemaVersion: 1,
    subject: "math",
    gradeBand: "K",
    skillGraphRefs: ["ccss-math-k"],
    publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
    license: "CC-BY-4.0",
    publishedAt: "2026-07-01T00:00:00Z",
    assets: [{ id: "img-dot", kind: "inline_svg", src: INLINE_SVG, alt: "One dot." }],
    activities: [
      {
        id: "f1",
        title: "Count to three",
        skillId: "ccss-math.K.CC.A.1",
        type: "multiple_choice",
        prompt: "What number comes after 2?",
        difficulty: "intro",
        assetRefs: ["img-dot"],
        choices: [
          { id: "c1", label: "3", correct: true },
          { id: "c2", label: "1", correct: false },
          { id: "c3", label: "5", correct: false },
        ],
      },
      {
        id: "f2",
        title: "Count the dots",
        skillId: "ccss-math.K.CC.B.5",
        type: "voice",
        prompt: "Count the dots out loud.",
        expectedAnswer: "one|1",
        difficulty: "core",
      },
    ],
    ...overrides,
  };
}

function sealedFloorPack(overrides: Partial<ContentPack> = {}): ContentPack {
  return sealAuthoredPack(floorDraft(overrides), {
    reviewerId: "curriculum-review@aivolearning.com",
    reviewerName: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-01T00:00:00Z",
    standards: ["ccss-math.K.CC.A.1", "ccss-math.K.CC.B.5"],
    releaseNotes: "Floor fixture release.",
  });
}

describe("validateAuthoredPackFloor", () => {
  it("accepts the fully-compliant exemplar pack (math-k-fall-2026)", () => {
    expect(validateAuthoredPackFloor(mathKFall2026)).toEqual([]);
  });

  it("rejects a pack with no review block", () => {
    const pack = { ...sealedFloorPack(), review: undefined };
    expect(codes(validateAuthoredPackFloor(pack))).toContain("missing_review");
  });

  it("rejects an incomplete review block (field-by-field)", () => {
    const sealed = sealedFloorPack();
    const incomplete: ContentPack = {
      ...sealed,
      review: { ...sealed.review!, reviewerId: "", standards: [], releaseNotes: " " },
    };
    const issues = validateAuthoredPackFloor(incomplete).filter(
      (i) => i.code === "incomplete_review",
    );
    expect(issues.some((i) => i.detail.includes("reviewerId"))).toBe(true);
    expect(issues.some((i) => i.detail.includes("standards"))).toBe(true);
    expect(issues.some((i) => i.detail.includes("releaseNotes"))).toBe(true);
  });

  it("rejects a stale review digest (content changed after review)", () => {
    const sealed = sealedFloorPack();
    const edited: ContentPack = { ...sealed, title: "Edited after review" };
    expect(codes(validateAuthoredPackFloor(edited))).toContain("review_digest_mismatch");
  });

  it("rejects review.packVersion that does not match pack.version", () => {
    const sealed = sealedFloorPack();
    const bumped: ContentPack = sealAuthoredPack(floorDraft({ version: "1.1.0" }), {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "AIVO Curriculum Review Board",
      reviewedAt: "2026-07-01T00:00:00Z",
      packVersion: sealed.version, // review still pinned to 1.0.0
      standards: ["ccss-math.K.CC.A.1"],
      releaseNotes: "Version bump without re-review.",
    });
    expect(codes(validateAuthoredPackFloor(bumped))).toContain("review_version_mismatch");
  });

  it("rejects unknown skill-graph refs", () => {
    const pack = sealAuthoredPack(floorDraft({ skillGraphRefs: ["no-such-graph"] }), {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "R",
      reviewedAt: "2026-07-01T00:00:00Z",
      standards: ["s"],
      releaseNotes: "n",
    });
    expect(codes(validateAuthoredPackFloor(pack))).toContain("unknown_skill_graph_ref");
  });

  it("rejects activities whose skillId is not in the declared graphs", () => {
    const draft = floorDraft();
    draft.activities = [
      { ...draft.activities[0], skillId: "ccss-math.K.CC.A.1" },
      { ...draft.activities[1], skillId: "ccss-math.K.ZZ.9" },
    ];
    const pack = sealAuthoredPack(draft, {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "R",
      reviewedAt: "2026-07-01T00:00:00Z",
      standards: ["ccss-math.K.CC.A.1"],
      releaseNotes: "n",
    });
    const issues = validateAuthoredPackFloor(pack);
    expect(codes(issues)).toContain("unknown_skill_id");
    expect(issues.find((i) => i.code === "unknown_skill_id")?.refId).toBe("f2");
  });

  it("rejects a graph whose subject does not match the pack", () => {
    const pack = sealAuthoredPack(floorDraft({ subject: "ela" }), {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "R",
      reviewedAt: "2026-07-01T00:00:00Z",
      standards: ["s"],
      releaseNotes: "n",
    });
    expect(codes(validateAuthoredPackFloor(pack))).toContain("graph_subject_mismatch");
  });

  it("rejects a graph whose grade band does not cover the pack", () => {
    const pack = sealAuthoredPack(floorDraft({ gradeBand: "9" }), {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "R",
      reviewedAt: "2026-07-01T00:00:00Z",
      standards: ["s"],
      releaseNotes: "n",
    });
    expect(codes(validateAuthoredPackFloor(pack))).toContain("graph_grade_band_mismatch");
  });

  it("requires a checksum for every asset", () => {
    const stripped: ContentPack = sealAuthoredPack(
      {
        ...floorDraft(),
        assets: [{ id: "img-remote", kind: "image", src: "https://cdn.x/a.png", alt: "A" }],
        activities: floorDraft().activities.map((a) => ({ ...a, assetRefs: undefined })),
      },
      {
        reviewerId: "curriculum-review@aivolearning.com",
        reviewerName: "R",
        reviewedAt: "2026-07-01T00:00:00Z",
        standards: ["s"],
        releaseNotes: "n",
      },
    );
    expect(codes(validateAuthoredPackFloor(stripped))).toContain("missing_asset_checksum");
    // The compliant exemplar has verified checksums on every asset.
    expect(codes(validateAuthoredPackFloor(mathKFall2026))).not.toContain(
      "missing_asset_checksum",
    );
  });

  it("rejects malformed checksums and drifted inline assets", () => {
    const badFormat = sealAuthoredPack(
      {
        ...floorDraft(),
        assets: [
          { id: "img-dot", kind: "inline_svg", src: INLINE_SVG, alt: "Dot", checksum: "abc123" },
        ],
      },
      {
        reviewerId: "curriculum-review@aivolearning.com",
        reviewerName: "R",
        reviewedAt: "2026-07-01T00:00:00Z",
        standards: ["s"],
        releaseNotes: "n",
      },
    );
    expect(codes(validateAuthoredPackFloor(badFormat))).toContain("invalid_asset_checksum");

    const drifted = sealAuthoredPack(
      {
        ...floorDraft(),
        assets: [
          {
            id: "img-dot",
            kind: "inline_svg",
            src: INLINE_SVG,
            alt: "Dot",
            checksum: sha256Hex("something else entirely"),
          },
        ],
      },
      {
        reviewerId: "curriculum-review@aivolearning.com",
        reviewerName: "R",
        reviewedAt: "2026-07-01T00:00:00Z",
        standards: ["s"],
        releaseNotes: "n",
      },
    );
    expect(codes(validateAuthoredPackFloor(drifted))).toContain("asset_checksum_mismatch");
  });

  it("verifyAssetChecksums verifies fetched bytes and reports unverifiable assets", async () => {
    const remoteBytes = new TextEncoder().encode("remote asset bytes");
    const pack = sealAuthoredPack(
      {
        ...floorDraft(),
        assets: [
          {
            id: "img-remote",
            kind: "image",
            src: "https://cdn.x/a.png",
            alt: "A",
            checksum: sha256Hex(remoteBytes),
          },
        ],
        activities: floorDraft().activities.map((a) => ({ ...a, assetRefs: undefined })),
      },
      {
        reviewerId: "curriculum-review@aivolearning.com",
        reviewerName: "R",
        reviewedAt: "2026-07-01T00:00:00Z",
        standards: ["s"],
        releaseNotes: "n",
      },
    );

    expect(await verifyAssetChecksums(pack, async () => remoteBytes)).toEqual([]);
    expect(
      codes(await verifyAssetChecksums(pack, async () => new Uint8Array([1, 2, 3]))),
    ).toContain("asset_checksum_mismatch");
    expect(codes(await verifyAssetChecksums(pack, async () => null))).toContain(
      "asset_checksum_unverifiable",
    );
  });
});

describe("production-authoring floor — identities and dates", () => {
  it("isProductionIdentity rejects reserved domains and accepts production emails", () => {
    for (const bad of [
      "curriculum@aivo.local",
      "reviewer@example.com",
      "someone@foo.test",
      "x@localhost",
      "not-an-email",
      "",
    ]) {
      expect(isProductionIdentity(bad), bad).toBe(false);
    }
    for (const good of ["curriculum-review@aivolearning.com", "jane.doe@district.k12.tx.us"]) {
      expect(isProductionIdentity(good), good).toBe(true);
    }
  });

  it("rejects .local reviewer identities", () => {
    const sealed = sealAuthoredPack(floorDraft(), {
      reviewerId: "curriculum@aivo.local",
      reviewerName: "AIVO Curriculum Team",
      reviewedAt: "2026-07-01T00:00:00Z",
      standards: ["ccss-math.K.CC.A.1"],
      releaseNotes: "n",
    });
    expect(codes(validateAuthoredPackFloor(sealed))).toContain("invalid_reviewer_identity");
  });

  it("rejects missing or reserved publisher emails", () => {
    const noEmail = sealedFloorPack({ publisher: { name: "AIVO Curriculum Team" } });
    expect(codes(validateAuthoredPackFloor(noEmail))).toContain("invalid_publisher_identity");

    const reserved = sealedFloorPack({
      publisher: { name: "AIVO Curriculum Team", email: "team@example.com" },
    });
    expect(codes(validateAuthoredPackFloor(reserved))).toContain("invalid_publisher_identity");
  });

  it("rejects future publish dates (never publishable or servable early)", () => {
    const future = sealedFloorPack({ publishedAt: "2033-01-01T00:00:00Z" });
    expect(codes(validateAuthoredPackFloor(future))).toContain("not_yet_published");
    // ...unless "now" has actually reached the publish date.
    expect(
      codes(validateAuthoredPackFloor(future, { now: Date.parse("2033-06-01T00:00:00Z") })),
    ).not.toContain("not_yet_published");
  });

  it("rejects future review timestamps", () => {
    const sealed = sealAuthoredPack(floorDraft(), {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "AIVO Curriculum Review Board",
      reviewedAt: "2033-01-01T00:00:00Z",
      standards: ["ccss-math.K.CC.A.1"],
      releaseNotes: "n",
    });
    expect(codes(validateAuthoredPackFloor(sealed))).toContain("future_review_timestamp");
  });
});

describe("production-authoring floor — instructional sequence", () => {
  it("requires a phase on every activity", () => {
    const issues = validateAuthoredPackFloor(sealedFloorPack());
    expect(codes(issues)).toContain("missing_instructional_phase");
  });

  it("enforces per-phase minimums (a question bank is not a sequence)", () => {
    const issues = validateAuthoredPackFloor(sealedFloorPack());
    const phases = issues.filter((i) => i.code === "insufficient_phase_coverage");
    expect(phases.length).toBe(INSTRUCTIONAL_PHASES.length); // fixture has none of them
    const total = Object.values(PHASE_MINIMUMS).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(19);
  });

  it("the exemplar satisfies every phase minimum", () => {
    for (const phase of INSTRUCTIONAL_PHASES) {
      const count = mathKFall2026.activities.filter((a) => a.phase === phase).length;
      expect(count, phase).toBeGreaterThanOrEqual(PHASE_MINIMUMS[phase]);
    }
  });

  it("rejects packs that do not open with instruction or assess before practice", () => {
    // Move a summative activity to the front of the exemplar's sequence.
    const reordered = {
      ...mathKFall2026,
      activities: [
        mathKFall2026.activities.find((a) => a.phase === "summative")!,
        ...mathKFall2026.activities.filter((a) => a.phase !== "summative"),
        ...mathKFall2026.activities.filter((a) => a.phase === "summative").slice(1),
      ],
    };
    const issues = validateAuthoredPackFloor(reordered);
    expect(codes(issues)).toContain("invalid_sequence_order");
  });
});

describe("production-authoring floor — rubrics", () => {
  it("requires a rubric on summative activities", () => {
    const noRubric = {
      ...mathKFall2026,
      activities: mathKFall2026.activities.map((a) =>
        a.phase === "summative" ? { ...a, rubric: undefined } : a,
      ),
    };
    expect(codes(validateAuthoredPackFloor(noRubric))).toContain("missing_rubric");
  });

  it("rejects rubrics with too few criteria or levels", () => {
    const thin = {
      ...mathKFall2026,
      activities: mathKFall2026.activities.map((a) =>
        a.phase === "summative"
          ? {
              ...a,
              rubric: {
                criteria: [
                  {
                    id: "only",
                    description: "One criterion is not a rubric",
                    levels: [
                      { score: 1, label: "A", descriptor: "a" },
                      { score: 2, label: "B", descriptor: "b" },
                      { score: 3, label: "C", descriptor: "c" },
                    ],
                  },
                ],
              },
            }
          : a,
      ),
    };
    expect(codes(validateAuthoredPackFloor(thin))).toContain("invalid_rubric");
  });
});

describe("production-authoring floor — explicit adaptations", () => {
  it("absence of level metadata does NOT imply universal support", () => {
    const issues = validateAuthoredPackFloor(sealedFloorPack());
    expect(codes(issues)).toContain("missing_level_declaration");
    // With no declarations at all, every level is unserved.
    const missing = issues.filter((i) => i.code === "missing_functioning_level");
    expect(missing).toHaveLength(FUNCTIONING_LEVELS.length);
  });

  it("requires MIN_ACTIVITIES_PER_LEVEL activities per level", () => {
    // Strip PRE_SYMBOLIC down to fewer activities than the minimum.
    let remaining = 1;
    const reduced = {
      ...mathKFall2026,
      activities: mathKFall2026.activities.map((a) => {
        const levels = a.adaptations?.functioningLevels ?? [];
        if (!levels.includes("PRE_SYMBOLIC")) return a;
        if (remaining > 0) {
          remaining -= 1;
          return a;
        }
        return {
          ...a,
          adaptations: {
            ...a.adaptations,
            functioningLevels: levels.filter((l) => l !== "PRE_SYMBOLIC"),
          },
        };
      }),
    };
    const issues = validateAuthoredPackFloor(reduced);
    expect(
      issues.some(
        (i) => i.code === "insufficient_level_coverage" && i.detail.includes("PRE_SYMBOLIC"),
      ),
    ).toBe(true);
    expect(MIN_ACTIVITIES_PER_LEVEL).toBeGreaterThanOrEqual(3);
  });

  it("requires authored variants for LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC claims", () => {
    const stripped = {
      ...mathKFall2026,
      activities: mathKFall2026.activities.map((a) =>
        a.adaptations?.variants
          ? { ...a, adaptations: { ...a.adaptations, variants: undefined } }
          : a,
      ),
    };
    expect(codes(validateAuthoredPackFloor(stripped))).toContain("missing_level_variant");
  });

  it("rejects verbal response modes on NON_VERBAL variants", () => {
    const bad = {
      ...mathKFall2026,
      activities: mathKFall2026.activities.map((a) => {
        const variant = a.adaptations?.variants?.NON_VERBAL;
        if (!variant) return a;
        return {
          ...a,
          adaptations: {
            ...a.adaptations!,
            variants: {
              ...a.adaptations!.variants!,
              NON_VERBAL: { ...variant, responseMode: "verbal" as const },
            },
          },
        };
      }),
    };
    expect(codes(validateAuthoredPackFloor(bad))).toContain("incompatible_response_mode");
  });

  it("requires complete pack-level adaptation statements for all five levels", () => {
    const missing = { ...mathKFall2026, levelAdaptations: undefined };
    const issues = validateAuthoredPackFloor(missing).filter(
      (i) => i.code === "missing_level_adaptation",
    );
    expect(issues).toHaveLength(FUNCTIONING_LEVELS.length);
  });
});

describe("production-authoring floor — assets and modalities", () => {
  it("an empty asset list cannot satisfy the contract", () => {
    const noAssets = {
      ...mathKFall2026,
      assets: [],
      activities: mathKFall2026.activities.map((a) => ({ ...a, assetRefs: undefined })),
    };
    const issues = validateAuthoredPackFloor(noAssets);
    expect(codes(issues)).toContain("insufficient_assets");
    expect(codes(issues)).toContain("insufficient_visual_support");
    expect(MIN_ASSETS).toBeGreaterThanOrEqual(4);
    expect(MIN_ACTIVITIES_WITH_ASSETS).toBeGreaterThanOrEqual(6);
  });

  it("requires accessibility descriptions on inline SVGs", () => {
    const stripped = {
      ...mathKFall2026,
      assets: mathKFall2026.assets.map((a) => ({ ...a, alt: undefined })),
    };
    expect(codes(validateAuthoredPackFloor(stripped))).toContain("missing_asset_alt");
  });

  it("requires at least MIN_DISTINCT_MODALITIES activity types", () => {
    const monotone = {
      ...mathKFall2026,
      activities: mathKFall2026.activities.map((a) => ({
        ...a,
        type: "multiple_choice" as const,
      })),
    };
    expect(codes(validateAuthoredPackFloor(monotone))).toContain("insufficient_modalities");
    expect(MIN_DISTINCT_MODALITIES).toBeGreaterThanOrEqual(4);
  });
});

describe("production-authoring floor — standards alignment", () => {
  it("rejects standards entries that resolve to nothing in the declared graphs", () => {
    const sealed = sealAuthoredPack(floorDraft(), {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "AIVO Curriculum Review Board",
      reviewedAt: "2026-07-01T00:00:00Z",
      standards: ["ccss-math.K.CC.A.1", "made-up-standard-9.9"],
      releaseNotes: "n",
    });
    expect(codes(validateAuthoredPackFloor(sealed))).toContain("unknown_standard");
  });

  it("rejects activities teaching skills absent from review.standards", () => {
    const sealed = sealAuthoredPack(floorDraft(), {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "AIVO Curriculum Review Board",
      reviewedAt: "2026-07-01T00:00:00Z",
      standards: ["ccss-math.K.CC.A.1"], // f2 teaches K.CC.B.5 — unreviewed
      releaseNotes: "n",
    });
    const issues = validateAuthoredPackFloor(sealed);
    expect(codes(issues)).toContain("unreviewed_skill");
    expect(issues.find((i) => i.code === "unreviewed_skill")?.refId).toBe("f2");
  });

  it("accepts framework codes (e.g. K.CC.A.1) as standards entries", () => {
    const sealed = sealAuthoredPack(floorDraft(), {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "AIVO Curriculum Review Board",
      reviewedAt: "2026-07-01T00:00:00Z",
      standards: ["K.CC.A.1", "K.CC.B.5"],
      releaseNotes: "n",
    });
    const issues = validateAuthoredPackFloor(sealed);
    expect(codes(issues)).not.toContain("unknown_standard");
    expect(codes(issues)).not.toContain("unreviewed_skill");
  });
});

/**
 * K12-7 open item A11: a pack may declare a low-communication level it does
 * not claim, with a construct reason, instead of authoring filler to reach
 * the per-level activity count. Built from the compliant exemplar so every
 * other floor rule still holds.
 */
describe("validateAuthoredPackFloor — unclaimed levels", () => {
  const REASON =
    "Counting aloud and numeral recognition use number words and numerals as symbols, so no pre-symbolic performance evidences these skills.";

  /** The exemplar with PRE_SYMBOLIC removed from every activity, resealed. */
  function withoutLevel(level: "PRE_SYMBOLIC", extra: Partial<ContentPack> = {}): ContentPack {
    const { review, ...draft } = structuredClone(mathKFall2026);
    for (const activity of draft.activities) {
      const levels = activity.adaptations?.functioningLevels;
      if (!levels) continue;
      activity.adaptations!.functioningLevels = levels.filter((l) => l !== level);
      if (activity.adaptations!.variants) delete activity.adaptations!.variants[level];
    }
    return sealAuthoredPack({ ...draft, ...extra }, {
      reviewerId: review!.reviewerId,
      reviewerName: review!.reviewerName,
      reviewedAt: review!.reviewedAt,
      standards: review!.standards,
      releaseNotes: review!.releaseNotes,
    });
  }

  it("without a declaration, a level no activity serves fails the floor", () => {
    expect(codes(validateAuthoredPackFloor(withoutLevel("PRE_SYMBOLIC")))).toContain("missing_functioning_level");
  });

  it("a declared unclaimed level with a construct reason is exempt from activity coverage", () => {
    const issues = validateAuthoredPackFloor(withoutLevel("PRE_SYMBOLIC", { unclaimedLevels: { PRE_SYMBOLIC: REASON } }));
    expect(codes(issues)).not.toContain("missing_functioning_level");
    expect(codes(issues)).not.toContain("insufficient_level_coverage");
    expect(issues).toEqual([]);
  });

  it("the pack must still state what a learner at that level is offered", () => {
    const pack = withoutLevel("PRE_SYMBOLIC", { unclaimedLevels: { PRE_SYMBOLIC: REASON } });
    const { review, ...draft } = pack;
    const levelAdaptations = { ...draft.levelAdaptations };
    delete levelAdaptations.PRE_SYMBOLIC;
    const resealed = sealAuthoredPack({ ...draft, levelAdaptations }, {
      reviewerId: review!.reviewerId, reviewerName: review!.reviewerName, reviewedAt: review!.reviewedAt,
      standards: review!.standards, releaseNotes: review!.releaseNotes,
    });
    expect(codes(validateAuthoredPackFloor(resealed))).toContain("missing_level_adaptation");
  });

  it("STANDARD and SUPPORTED can never be unclaimed, and a reason must be a reason", () => {
    const standard = withoutLevel("PRE_SYMBOLIC", { unclaimedLevels: { PRE_SYMBOLIC: REASON, STANDARD: REASON } as never });
    expect(codes(validateAuthoredPackFloor(standard))).toContain("unclaimed_level_invalid");
    const terse = withoutLevel("PRE_SYMBOLIC", { unclaimedLevels: { PRE_SYMBOLIC: "Not applicable." } });
    const issues = validateAuthoredPackFloor(terse);
    expect(codes(issues)).toContain("unclaimed_level_invalid");
    expect(codes(issues)).toContain("missing_functioning_level");
  });

  it("a scored activity may not declare a level the pack leaves unclaimed", () => {
    const issues = validateAuthoredPackFloor({ ...mathKFall2026, unclaimedLevels: { PRE_SYMBOLIC: REASON } });
    const scored = issues.filter((i) => i.code === "unclaimed_level_scored");
    expect(scored.length).toBeGreaterThan(0);
    const phases = new Map(mathKFall2026.activities.map((a) => [a.id, a.phase]));
    for (const issue of scored) expect(["instruction", "reteach"]).not.toContain(phases.get(issue.refId!));
  });
});
