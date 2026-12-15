#!/usr/bin/env node
/**
 * D19 R4 — Store listing & caption claims verification script (CI-runnable).
 *
 * Verifies every mapped store caption and listing claim line against
 * packages/public-claims-registry/src/records.json:
 *   1. Every entry maps to an existing record with status === "verified".
 *   2. The record lists the target store surface ("app_store" or "play_store").
 *   3. The record is not past its nextReviewAt date (or expiresAt) on --as-of.
 *   4. No caption or listing body text uses a prohibitedAlternative.
 *   5. No store listing body or caption contains an Aivo Focus claim (D17).
 *
 * Usage:
 *   node scripts/ci/verify-store-claims.mjs [--as-of YYYY-MM-DD] [--map <path>] [--records <path>] [--json]
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const DEFAULT_RECORDS = resolve(REPO_ROOT, "packages/public-claims-registry/src/records.json");
const DEFAULT_MAP = resolve(REPO_ROOT, "apps/mobile/store/store-claims-map.json");
const DEFAULT_LISTINGS = [
  resolve(REPO_ROOT, "apps/mobile/store/appstore/LISTING.md"),
  resolve(REPO_ROOT, "apps/mobile/store/playstore/LISTING.md"),
];

const FOCUS_CLAIM_PATTERNS = [
  /\bAivo\s+Focus\b/i,
  /\bFocus\s+add-?on\b/i,
  /\bFocus\s+subscription\b/i,
  /\bAivo\s+Focus\s+mode\b/i,
];

/**
 * Extract only the customer-facing listing body from a LISTING.md file so
 * internal compliance notes above `## App Information` / `## Product details`
 * (which document that Focus is excluded) are not misread as customer copy.
 */
export function extractCustomerListingCopy(markdown) {
  const startMatch = markdown.match(/^##\s+(App Information|Product details)/m);
  const body = startMatch ? markdown.slice(startMatch.index) : markdown;
  return body;
}

export function verifyStoreClaims({
  recordsDoc,
  mapDoc,
  listingFiles = [],
  asOf = new Date().toISOString().slice(0, 10),
}) {
  const errors = [];
  const byId = new Map((recordsDoc?.records ?? []).map((r) => [r.claimId, r]));

  for (const entry of mapDoc?.entries ?? []) {
    const label = `${entry.surface}:${entry.source}:${entry.id}`;
    const text = String(entry.text ?? "");

    for (const pat of FOCUS_CLAIM_PATTERNS) {
      if (pat.test(text)) {
        errors.push({
          code: "focus_claim_forbidden",
          entry: label,
          detail: `Store copy mentions Focus (forbidden in this release per D17): "${text}"`,
        });
      }
    }

    if (!entry.claimId) {
      errors.push({
        code: "unmapped_claim",
        entry: label,
        detail: `No registry claimId mapped for "${text}"`,
      });
      continue;
    }

    const record = byId.get(entry.claimId);
    if (!record) {
      errors.push({
        code: "unknown_claim_id",
        entry: label,
        claimId: entry.claimId,
        detail: `claimId "${entry.claimId}" does not exist in records.json`,
      });
      continue;
    }

    if (record.status !== "verified") {
      errors.push({
        code: "claim_not_verified",
        entry: label,
        claimId: entry.claimId,
        detail: `claimId "${entry.claimId}" has status "${record.status}" (must be "verified")`,
      });
    }

    const surfaces = Array.isArray(record.surfaces) ? record.surfaces : [];
    if (!surfaces.includes(entry.surface)) {
      errors.push({
        code: "missing_store_surface",
        entry: label,
        claimId: entry.claimId,
        detail: `claimId "${entry.claimId}" does not list surface "${entry.surface}" (has: ${surfaces.join(", ") || "none"})`,
      });
    }

    if (!record.nextReviewAt || record.nextReviewAt < asOf) {
      errors.push({
        code: "past_review_date",
        entry: label,
        claimId: entry.claimId,
        detail: `claimId "${entry.claimId}" nextReviewAt=${record.nextReviewAt ?? "none"} is past asOf=${asOf}`,
      });
    }

    if (record.expiresAt && record.expiresAt.slice(0, 10) < asOf) {
      errors.push({
        code: "claim_expired",
        entry: label,
        claimId: entry.claimId,
        detail: `claimId "${entry.claimId}" expired at ${record.expiresAt} (asOf=${asOf})`,
      });
    }

    for (const alt of record.prohibitedAlternatives ?? []) {
      if (alt && text.toLowerCase().includes(String(alt).toLowerCase())) {
        errors.push({
          code: "prohibited_alternative",
          entry: label,
          claimId: entry.claimId,
          detail: `Store copy uses prohibited alternative "${alt}" for claimId "${entry.claimId}"`,
        });
      }
    }
  }

  for (const file of listingFiles) {
    const customerCopy = extractCustomerListingCopy(file.content);
    for (const pat of FOCUS_CLAIM_PATTERNS) {
      const m = customerCopy.match(pat);
      if (m) {
        errors.push({
          code: "focus_claim_forbidden",
          entry: file.path,
          detail: `Listing customer copy mentions Focus ("${m[0]}") — forbidden in this release per D17`,
        });
      }
    }
  }

  return {
    ok: errors.length === 0,
    asOf,
    checkedEntries: (mapDoc?.entries ?? []).length,
    checkedListings: listingFiles.length,
    errors,
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const recordsPath = resolve(arg("records", DEFAULT_RECORDS));
  const mapPath = resolve(arg("map", DEFAULT_MAP));
  const asOf = arg("as-of", new Date().toISOString().slice(0, 10));
  const jsonOut = process.argv.includes("--json");

  const recordsDoc = JSON.parse(readFileSync(recordsPath, "utf8"));
  const mapDoc = JSON.parse(readFileSync(mapPath, "utf8"));
  const listingFiles = DEFAULT_LISTINGS.filter((p) => existsSync(p)).map((p) => ({
    path: p,
    content: readFileSync(p, "utf8"),
  }));

  const result = verifyStoreClaims({ recordsDoc, mapDoc, listingFiles, asOf });
  if (jsonOut) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(
      `[verify-store-claims] asOf=${result.asOf} entries=${result.checkedEntries} listings=${result.checkedListings} status=${result.ok ? "PASS" : "FAIL"} (${result.errors.length} error(s))`,
    );
    for (const err of result.errors) {
      console.error(`  - [${err.code}] ${err.entry}: ${err.detail}`);
    }
  }
  process.exit(result.ok ? 0 : 1);
}
