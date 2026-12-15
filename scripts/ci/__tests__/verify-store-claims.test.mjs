/**
 * D19 R4 — Unit tests for scripts/ci/verify-store-claims.mjs.
 *
 * Covers every failure mode required by store-release/prompt-devin.md R4:
 *   1. Passes when every store caption/listing line maps to a verified, current
 *      record listing the store surface and containing no Focus claim.
 *   2. Fails on an unmapped caption/listing line.
 *   3. Fails on a record lacking app_store / play_store in surfaces.
 *   4. Fails on a record past its nextReviewAt date (including real records.json
 *      virtual-brain-governance at 2026-12-14).
 *   5. Fails on any Focus claim in a listing body or caption (D17), while
 *      ignoring internal compliance notes above the customer listing header.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyStoreClaims } from "../verify-store-claims.mjs";

const REPO_ROOT = resolve(fileURLToPath(new URL("../../..", import.meta.url)));

const sampleRecords = {
  records: [
    {
      claimId: "pricing-trial",
      status: "verified",
      surfaces: ["marketing_web", "app_store", "play_store"],
      nextReviewAt: "2027-02-22",
      expiresAt: null,
      prohibitedAlternatives: ["free forever pro"],
    },
    {
      claimId: "web-only-claim",
      status: "verified",
      surfaces: ["marketing_web"],
      nextReviewAt: "2027-02-22",
      expiresAt: null,
      prohibitedAlternatives: [],
    },
    {
      claimId: "virtual-brain-governance",
      status: "verified",
      surfaces: ["app_store", "play_store"],
      nextReviewAt: "2026-11-15",
      expiresAt: null,
      prohibitedAlternatives: [],
    },
  ],
};

test("passes when every mapped claim is verified, current, on a store surface, and free of Focus claims", () => {
  const res = verifyStoreClaims({
    recordsDoc: sampleRecords,
    mapDoc: {
      entries: [
        {
          id: "ok-1",
          surface: "app_store",
          source: "LISTING.md",
          claimId: "pricing-trial",
          text: "Optional 30-day family trial with no card required.",
        },
      ],
    },
    listingFiles: [
      {
        path: "apps/mobile/store/appstore/LISTING.md",
        content: "# Header\nAIVO Focus is NOT in this release.\n## App Information\nCalm, adaptive learning.\n",
      },
    ],
    asOf: "2026-12-14",
  });
  assert.equal(res.ok, true);
  assert.equal(res.errors.length, 0);
});

test("fails on unmapped claim, missing store surface, past review date, and Focus claim (D17)", () => {
  const res = verifyStoreClaims({
    recordsDoc: sampleRecords,
    mapDoc: {
      entries: [
        { id: "e-unmapped", surface: "app_store", source: "cap", claimId: null, text: "Unbacked line" },
        { id: "e-surface", surface: "play_store", source: "cap", claimId: "web-only-claim", text: "Web only" },
        { id: "e-stale", surface: "app_store", source: "cap", claimId: "virtual-brain-governance", text: "Virtual Brain" },
        { id: "e-focus", surface: "app_store", source: "cap", claimId: "pricing-trial", text: "Includes Aivo Focus add-on" },
      ],
    },
    listingFiles: [
      {
        path: "apps/mobile/store/playstore/LISTING.md",
        content: "## Product details\nNow with Aivo Focus mode for distraction-free study.\n",
      },
    ],
    asOf: "2026-12-14",
  });
  assert.equal(res.ok, false);
  const codes = res.errors.map((e) => e.code);
  assert.ok(codes.includes("unmapped_claim"));
  assert.ok(codes.includes("missing_store_surface"));
  assert.ok(codes.includes("past_review_date"));
  assert.ok(codes.includes("focus_claim_forbidden"));
});

test("against real repo records.json on 2026-12-14, flags virtual-brain-governance as past_review_date and finds zero Focus claims in shipped LISTING.md files", () => {
  const realRecords = JSON.parse(
    readFileSync(resolve(REPO_ROOT, "packages/public-claims-registry/src/records.json"), "utf8"),
  );
  const realMap = JSON.parse(
    readFileSync(resolve(REPO_ROOT, "apps/mobile/store/store-claims-map.json"), "utf8"),
  );
  const listings = [
    "apps/mobile/store/appstore/LISTING.md",
    "apps/mobile/store/playstore/LISTING.md",
  ].map((p) => ({ path: p, content: readFileSync(resolve(REPO_ROOT, p), "utf8") }));

  const res = verifyStoreClaims({ recordsDoc: realRecords, mapDoc: realMap, listingFiles: listings, asOf: "2026-12-14" });
  assert.equal(res.ok, false, "must fail while store records remain past review or lack store surface");
  assert.ok(
    res.errors.some((e) => e.claimId === "virtual-brain-governance" && e.code === "past_review_date"),
    "virtual-brain-governance must be flagged past_review_date",
  );
  assert.equal(
    res.errors.filter((e) => e.code === "focus_claim_forbidden").length,
    0,
    "neither shipped LISTING.md contains a Focus claim in customer copy",
  );
});
