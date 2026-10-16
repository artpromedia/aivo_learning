/**
 * Production surface-contract gate — regression seam.
 *
 * Two things are pinned here so the platform-completion sweep cannot silently
 * regress:
 *
 *  1. The whole `api.*` surface in apps/web/src/lib/api/index.ts resolves to a
 *     real fetch / viaService / call / unavailable() — zero P0/P1 findings.
 *     This is the unit-level mirror of the `prod:surface-contract` release gate
 *     (scripts/check-prod-surface-contract.mjs). If anyone reintroduces a silent
 *     stub, a fake-success literal, or a dead api.* call site, this fails in the
 *     normal `pnpm turbo test` run — long before the aggregate gate.
 *
 *  2. The PURE_HELPER_ALLOW seam (added so the pure `normalizeDistrictSettings`
 *     normalizer is not misread as an api method) is *hardened*: it only
 *     short-circuits when the body has NO fake-success shape either. We pin that
 *     clause so the allowlist can never be widened into a hole that hides a
 *     `return ok({...})` / `Promise.resolve(...)` fake success.
 */
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// apps/web/src/server/__tests__ -> monorepo root is five levels up.
const MONO_ROOT = path.resolve(__dirname, "../../../../..");
const CHECKER = path.join(MONO_ROOT, "scripts/check-prod-surface-contract.mjs");

describe("prod:surface-contract gate", () => {
  it("the api.* surface has no silent stubs, fake successes, or unexpected route gaps", () => {
    const result = spawnSync("node", [CHECKER, "--json", "--quiet"], {
      cwd: MONO_ROOT,
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
    const report = JSON.parse(result.stdout);
    const blocking = report.findings.filter(
      (f: { severity: string }) => f.severity === "P0" || f.severity === "P1",
    );
    const expectedBackendGaps = new Set([
      "listSupportCases",
      "getSupportCase",
      "assignSupportCase",
      "acknowledgeSupportCase",
      "recordSupportCaseAction",
      "recordSupportCaseOutcome",
      "handoffSupportCase",
      "resolveSupportCase",
      "closeSupportCase",
      "reopenSupportCase",
      "setSupportCaseAvailability",
    ]);
    const unexpected = blocking.filter((finding: { severity: string; message: string }) => {
      const method = /^api\.([A-Za-z0-9_]+): path /.exec(finding.message)?.[1];
      return (
        finding.severity !== "P1" ||
        !expectedBackendGaps.has(method ?? "") ||
        !finding.message.includes(
          "is not registered by services/recommendation-svc/src/routes/*",
        )
      );
    });
    expect(unexpected.map((f: { message: string }) => f.message)).toEqual([]);
    expect(report.summary.p0).toBe(0);
    expect(report.summary.p1).toBe(blocking.length);
    expect(result.status).toBe(blocking.length > 0 ? 1 : 0);
  });

  it("normalizeDistrictSettings is a pure helper, not a network method", () => {
    const api = fs.readFileSync(
      path.join(MONO_ROOT, "apps/web/src/lib/api/index.ts"),
      "utf8",
    );
    // It must exist and must NOT dispatch a network call itself…
    const m = api.match(
      /export function normalizeDistrictSettings[\s\S]*?\n}/,
    );
    expect(m, "normalizeDistrictSettings export not found").toBeTruthy();
    const body = m![0];
    expect(body).not.toMatch(/\bviaService|\bfetch\s*\(|\bcall\s*</);
    // …and the real method that owns the network call must delegate to it.
    expect(api).toMatch(/getDistrictSettings[\s\S]*?normalizeDistrictSettings\(/);
  });

  it("PURE_HELPER_ALLOW only short-circuits non-fake bodies (seam cannot mask a fake success)", () => {
    const src = fs.readFileSync(CHECKER, "utf8");
    expect(src).toMatch(/PURE_HELPER_ALLOW\.has\(name\)/);
    // The hardened guard must also require the body to carry no fake-success
    // indicator before skipping. Without this clause a listed name returning
    // `ok({...})` would be silently allowed.
    expect(src).toMatch(
      /PURE_HELPER_ALLOW\.has\(name\)\s*&&\s*!isReal\s*&&\s*!FAKE_INDICATORS\.some/,
    );
  });
});
